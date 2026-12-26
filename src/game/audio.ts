import { SynthwaveSequencer, midiToFreq } from './musicSequencer';
import type { GamePhase, MarketEventType, PowerupKind } from './types';
import type { EngineSoundStyleId } from './v3/tycoonHq';

const BGM_STORAGE_KEY = 'stock_rocket_bgm_enabled_v1';
const SFX_STORAGE_KEY = 'stock_rocket_sfx_enabled_v1';

/**
 * 原生 Web Audio API 混音音效與動態配樂引擎
 * - 獨立 BGM / SFX 匯流排 + 主壓縮防爆音保護
 * - 內建賽博 Synthwave 動態背景音樂
 * - 全套火箭噴氣、點火、起飛、雷達預警、跟單連擊、事件、爆倉、破紀錄與 UI 音效
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private sequencer: SynthwaveSequencer | null = null;

  private bgmEnabled: boolean;
  private sfxEnabled: boolean;

  // 火箭噴氣雙層常駐節點（白噪音氣流 + 低頻引擎共振）
  private thrustNoiseGain: GainNode | null = null;
  private thrustFilter: BiquadFilterNode | null = null;
  private thrustHumGain: GainNode | null = null;
  private thrustHumOsc: OscillatorNode | null = null;
  private isThrustAudioActive = false;
  private engineSoundStyle: EngineSoundStyleId = 'default';

  // 當前音樂狀態（即使尚未 unlock 也先暫存，解鎖時立即套用）
  private currentPhase: GamePhase = 'menu';
  private currentEvent: MarketEventType = 'NORMAL';
  private currentAwaitingLaunch = true;

  // 近邊危險雷達冷卻計時器
  private dangerBeepTimer = 0;

  constructor() {
    this.bgmEnabled = this.loadBoolPref(BGM_STORAGE_KEY, true);
    this.sfxEnabled = this.loadBoolPref(SFX_STORAGE_KEY, true);
  }

  public isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  public isSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  public isMuted(): boolean {
    return !this.bgmEnabled && !this.sfxEnabled;
  }

  public setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled;
    this.saveBoolPref(BGM_STORAGE_KEY, enabled);
    if (this.sequencer) {
      this.sequencer.setEnabled(enabled);
    }
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    this.saveBoolPref(SFX_STORAGE_KEY, enabled);
    if (this.ctx && this.sfxGain) {
      const now = this.ctx.currentTime;
      this.sfxGain.gain.cancelScheduledValues(now);
      this.sfxGain.gain.setTargetAtTime(enabled ? 0.85 : 0.0001, now, 0.03);
    }
    if (!enabled) {
      this.setThrusting(false);
    }
  }

  public toggleBgm(): boolean {
    this.unlock();
    this.setBgmEnabled(!this.bgmEnabled);
    return this.bgmEnabled;
  }

  public toggleSfx(): boolean {
    this.unlock();
    this.setSfxEnabled(!this.sfxEnabled);
    return this.sfxEnabled;
  }

  public toggleMute(): boolean {
    const nextMuted = !this.isMuted();
    this.setBgmEnabled(!nextMuted);
    this.setSfxEnabled(!nextMuted);
    return nextMuted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.setupAudioGraph();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (this.sequencer) {
      this.sequencer.syncState(
        this.currentPhase,
        this.currentEvent,
        this.currentAwaitingLaunch
      );
      if (this.bgmEnabled) {
        this.sequencer.start();
      }
    }
  }

  public syncMusicState(
    phase: GamePhase,
    eventType: MarketEventType,
    awaitingLaunch: boolean
  ): void {
    this.currentPhase = phase;
    this.currentEvent = eventType;
    this.currentAwaitingLaunch = awaitingLaunch;
    if (this.sequencer) {
      this.sequencer.syncState(phase, eventType, awaitingLaunch);
      if (this.bgmEnabled && this.ctx && this.ctx.state === 'running') {
        this.sequencer.start();
      }
    }
  }

  public resetMusicMeasure(): void {
    this.sequencer?.resetMeasure();
  }

  public setMusicTempoModifier(bpmDelta: number, filterScale = 1.0): void {
    this.sequencer?.setTempoModifier(bpmDelta, filterScale);
  }

  public setEngineSoundStyle(style: EngineSoundStyleId): void {
    this.engineSoundStyle = style;
    if (this.thrustHumOsc) {
      this.thrustHumOsc.type = this.getEngineOscType();
    }
  }

  public getEngineSoundStyle(): EngineSoundStyleId {
    return this.engineSoundStyle;
  }

  private getEngineOscType(): OscillatorType {
    switch (this.engineSoundStyle) {
      case 'v8_roar':
        return 'sawtooth';
      case 'chiptune_8bit':
        return 'square';
      case 'space_plasma':
        return 'sine';
      case 'default':
      default:
        return 'sawtooth';
    }
  }

  public dispose(): void {
    this.setThrusting(false);
    this.sequencer?.stop();
  }

  /**
   * 火箭持續噴射聲（白噪音氣流 + 低頻渦輪共鳴）
   * @param active 是否正在噴氣
   * @param climbIntensity 上升速率強度 (0 ~ 1)，用來動態微調噴射音色
   */
  public setThrusting(active: boolean, climbIntensity = 0.5): void {
    if (
      !this.ctx ||
      !this.thrustNoiseGain ||
      !this.thrustFilter ||
      !this.thrustHumGain ||
      !this.thrustHumOsc
    ) {
      return;
    }

    const shouldPlay = active && this.sfxEnabled;
    const now = this.ctx.currentTime;
    const clampedClimb = Math.max(0, Math.min(1, climbIntensity));

    if (shouldPlay) {
      if (!this.isThrustAudioActive) {
        this.isThrustAudioActive = true;
        this.thrustNoiseGain.gain.cancelScheduledValues(now);
        this.thrustHumGain.gain.cancelScheduledValues(now);
        this.thrustNoiseGain.gain.setTargetAtTime(0.11, now, 0.03);
        this.thrustHumGain.gain.setTargetAtTime(0.055, now, 0.035);
      }
      const styleTuning =
        this.engineSoundStyle === 'v8_roar'
          ? { filterBase: 360, filterSpan: 240, humBase: 48, humSpan: 28 }
          : this.engineSoundStyle === 'chiptune_8bit'
            ? { filterBase: 760, filterSpan: 420, humBase: 148, humSpan: 64 }
            : this.engineSoundStyle === 'space_plasma'
              ? { filterBase: 920, filterSpan: 540, humBase: 196, humSpan: 95 }
              : { filterBase: 520, filterSpan: 340, humBase: 76, humSpan: 32 };
      this.thrustHumOsc.type = this.getEngineOscType();
      this.thrustFilter.frequency.setTargetAtTime(
        styleTuning.filterBase + clampedClimb * styleTuning.filterSpan,
        now,
        0.06
      );
      this.thrustHumOsc.frequency.setTargetAtTime(
        styleTuning.humBase + clampedClimb * styleTuning.humSpan,
        now,
        0.06
      );
    } else if (this.isThrustAudioActive) {
      this.isThrustAudioActive = false;
      this.thrustNoiseGain.gain.cancelScheduledValues(now);
      this.thrustFilter.frequency.cancelScheduledValues(now);
      this.thrustHumGain.gain.cancelScheduledValues(now);
      this.thrustNoiseGain.gain.setTargetAtTime(0.0001, now, 0.045);
      this.thrustFilter.frequency.setTargetAtTime(210, now, 0.05);
      this.thrustHumGain.gain.setTargetAtTime(0.0001, now, 0.045);
    }
  }

  /**
   * 每次剛按下空白鍵點火瞬間的短促推力衝擊音
   */
  public playThrustIgnite(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = this.engineSoundStyle === 'chiptune_8bit' ? 'square' : 'triangle';
    const startFreq =
      this.engineSoundStyle === 'v8_roar'
        ? 110
        : this.engineSoundStyle === 'space_plasma'
          ? 280
          : 165;
    const endFreq =
      this.engineSoundStyle === 'v8_roar'
        ? 52
        : this.engineSoundStyle === 'space_plasma'
          ? 440
          : 72;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.08);

    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /**
   * 首次起飛發射音效
   */
  public playLaunch(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const sweep = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(150, now);
    sweep.frequency.exponentialRampToValueAtTime(640, now + 0.24);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1800, now);

    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.12, now + 0.04);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    sweep.connect(lp);
    lp.connect(sGain);
    sGain.connect(this.sfxGain);
    sweep.start(now);
    sweep.stop(now + 0.3);

    // 清亮啟動雙音確認
    [587.33, 880.0].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + i * 0.06;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  /**
   * 進入中心精準跟單黃金帶的晶亮提示音
   */
  public playAlphaEnter(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(987.77, now + 0.09);

    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /**
   * 精準跟單倍率升級（雙音和聲隨倍率漸升）
   */
  public playComboUp(combo: number): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const stepIndex = Math.min(8, Math.round((combo - 1) * 2));
    const baseMidi = 64 + stepIndex * 2;
    const freqs = [midiToFreq(baseMidi), midiToFreq(baseMidi + 4)];

    freqs.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.14);

      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  /**
   * 倍率降階時的輕柔提示
   */
  public playComboDrop(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(300, now + 0.11);

    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /**
   * 切換／裝備人物皮膚時的清脆霓虹鎖定音效
   */
  public playSkinEquip(): void {
    this.unlock();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [587.33, 880, 1174.66];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const start = now + idx * 0.042;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  /**
   * 多人發送表情彈幕時的俏皮氣泡彈出音
   */
  public playEmotePop(): void {
    this.unlock();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.085);
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  /**
   * 成就解鎖／段位晉升榮耀和弦
   */
  public playAchievementUnlock(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const start = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx >= 3 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.085, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.25);
    });
  }

  /**
   * 多人大亂鬥：遭到對手投放假利空新聞干擾的緊張雙蜂鳴警報
   */
  public playFudAlert(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [0, 0.14].forEach((offset) => {
      if (!this.ctx || !this.sfxGain) return;
      const start = now + offset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(440, start);
      osc.frequency.exponentialRampToValueAtTime(280, start + 0.11);
      gain.gain.setValueAtTime(0.075, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.13);
    });
  }

  /**
   * 靠近通道上下邊緣的雷達警示音（越貼近邊界，節奏越急促）
   */
  public updateDangerProximity(dangerLevel: number, dt: number): void {
    if (dangerLevel <= 0.35 || !this.canPlaySfx()) {
      this.dangerBeepTimer = Math.min(this.dangerBeepTimer, 0.04);
      return;
    }

    this.dangerBeepTimer -= dt;
    if (this.dangerBeepTimer <= 0) {
      const normalized = Math.min(1, (dangerLevel - 0.35) / 0.65);
      this.playRadarBeep(normalized);
      // 間隔由 0.40 秒隨危險度縮短至 0.14 秒
      this.dangerBeepTimer = 0.4 - normalized * 0.26;
    }
  }

  /**
   * 市場事件快訊專屬提示音
   */
  public playEventAlert(eventType: MarketEventType): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain || eventType === 'NORMAL') return;
    const now = this.ctx.currentTime;

    const pattern: { notes: number[]; wave: OscillatorType; step: number; amp: number } =
      eventType === 'BULL_RUN'
        ? { notes: [523.25, 659.25, 783.99, 1046.5], wave: 'triangle', step: 0.065, amp: 0.09 }
        : eventType === 'FLASH_CRASH'
          ? { notes: [523.25, 466.16, 392.0, 311.13], wave: 'sawtooth', step: 0.075, amp: 0.08 }
          : eventType === 'SQUEEZE'
            ? { notes: [659.25, 987.77, 659.25], wave: 'sine', step: 0.085, amp: 0.08 }
            : { notes: [440.0, 587.33, 440.0, 659.25], wave: 'square', step: 0.06, amp: 0.06 };

    pattern.notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const start = now + idx * pattern.step;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2600;

      osc.type = pattern.wave;
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(pattern.amp, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  /**
   * 撞牆爆倉三層衝擊音效（Sub-bass 重擊 + 爆裂噪音 + 系統斷電降頻）
   */
  public playCrash(): void {
    this.setThrusting(false);
    this.dangerBeepTimer = 0;
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;

    // 1. Sub-bass 衝擊波
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + 0.42);
    subGain.gain.setValueAtTime(0.32, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.47);

    // 2. 系統斷電降頻（Power-down saw）
    const pwr = this.ctx.createOscillator();
    const pwrFilter = this.ctx.createBiquadFilter();
    const pwrGain = this.ctx.createGain();
    pwr.type = 'sawtooth';
    pwr.frequency.setValueAtTime(320, now);
    pwr.frequency.exponentialRampToValueAtTime(52, now + 0.36);
    pwrFilter.type = 'lowpass';
    pwrFilter.frequency.setValueAtTime(1600, now);
    pwrFilter.frequency.exponentialRampToValueAtTime(180, now + 0.35);
    pwrGain.gain.setValueAtTime(0.16, now);
    pwrGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    pwr.connect(pwrFilter);
    pwrFilter.connect(pwrGain);
    pwrGain.connect(this.sfxGain);
    pwr.start(now);
    pwr.stop(now + 0.4);

    // 3. 金屬碎裂濾波噪音
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.4);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.3);
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.36);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.24, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.sfxGain);
    noise.start(now);
  }

  /**
   * 刷新歷史最高紀錄的勝利賽博琶音
   */
  public playNewRecord(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime + 0.18;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];

    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      const dur = idx === notes.length - 1 ? 0.52 : 0.22;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  }

  /**
   * 科幻終端按鈕點擊回饋音效
   */
  public playUiClick(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.045);

    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /**
   * 💰 股息金幣拾取清脆叮噹音
   */
  public playCoinPickup(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [987.77, 1318.51]; // B5 -> E6 經典金幣雙音
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.045;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.085, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  /**
   * 6 種功能道具專屬拾取音效
   */
  public playPowerupPickup(kind: PowerupKind): void {
    if (kind === 'DIVIDEND') {
      this.playCoinPickup();
      return;
    }
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    if (kind === 'TURBO') {
      // 超音速加速上升掃頻 + 明亮三連音
      const sweep = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      sweep.type = 'sawtooth';
      sweep.frequency.setValueAtTime(220, now);
      sweep.frequency.exponentialRampToValueAtTime(1180, now + 0.28);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2600;
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      sweep.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain);
      sweep.start(now);
      sweep.stop(now + 0.32);
      return;
    }

    if (kind === 'SLOW_MO') {
      // 子彈時間緩降掃頻
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(740, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.3);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.34);
      return;
    }

    const chord =
      kind === 'SHIELD'
        ? [440, 554.37, 659.25] // A 大三充能護盾
        : kind === 'QE_EXPAND'
          ? [392, 493.88, 587.33, 783.99] // 寬鬆展開和弦
          : [587.33, 740, 880]; // 磁鐵吸引

    chord.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.05;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.095, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.21);
    });
  }

  /**
   * 🛡️ 護盾免死觸發：能量罩碎裂＋安全反彈保護音
   */
  public playShieldBreak(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // 高頻水晶碎裂
    [1320, 990, 740].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.035;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, t + 0.14);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.17);
    });

    // 安全彈回低頻脈衝
    const bounce = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    bounce.type = 'triangle';
    bounce.frequency.setValueAtTime(210, now);
    bounce.frequency.exponentialRampToValueAtTime(420, now + 0.14);
    bGain.gain.setValueAtTime(0.15, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    bounce.connect(bGain);
    bGain.connect(this.sfxGain);
    bounce.start(now);
    bounce.stop(now + 0.19);
  }

  /**
   * ⚡ 槓桿無敵衝刺撞碎障礙物爽快爆碎音
   */
  public playObstacleSmash(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.16);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);

    // 爽快加分高音叮
    const ping = this.ctx.createOscillator();
    const pGain = this.ctx.createGain();
    ping.type = 'triangle';
    ping.frequency.setValueAtTime(1046.5, now + 0.03);
    pGain.gain.setValueAtTime(0.09, now + 0.03);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    ping.connect(pGain);
    pGain.connect(this.sfxGain);
    ping.start(now + 0.03);
    ping.stop(now + 0.17);
  }

  /**
   * 🧠 股票知識答對＆復活充能歡樂和弦
   */
  public playQuizCorrect(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.06;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  /**
   * 🧠 股票知識答錯柔和提示音
   */
  public playQuizWrong(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [330, 261.63];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.09;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  /**
   * 多人同步起飛倒數提示音（3, 2, 1 與 GO!）
   */
  public playCountdownTick(isGo: boolean): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = isGo ? 'triangle' : 'sine';
    const freq = isGo ? 880 : 520;
    osc.frequency.setValueAtTime(freq, now);
    if (isGo) {
      osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.16);
    }

    const dur = isGo ? 0.24 : 0.12;
    gain.gain.setValueAtTime(isGo ? 0.14 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  /**
   * 暫停／繼續音效
   */
  public playPauseToggle(paused: boolean): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = paused ? [620, 440] : [440, 620];

    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.075, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.1);
    });
  }

  private playRadarBeep(intensity: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    const freq = 860 + intensity * 380;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.06, now + 0.045);

    gain.gain.setValueAtTime(0.048 + intensity * 0.042, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  private canPlaySfx(): boolean {
    return this.sfxEnabled && this.ctx !== null && this.sfxGain !== null;
  }

  private setupAudioGraph(): void {
    if (!this.ctx) return;

    // 主壓縮器防止多重音效疊加爆音
    const compressor = this.ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.16;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.9;

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxEnabled ? 0.85 : 0.0001;

    this.sfxGain.connect(compressor);
    compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // 連接 Synthwave 動態背景音樂音序器至主壓縮匯流排
    this.sequencer = new SynthwaveSequencer(this.ctx, compressor);
    this.sequencer.setEnabled(this.bgmEnabled);
    this.sequencer.syncState(
      this.currentPhase,
      this.currentEvent,
      this.currentAwaitingLaunch
    );

    this.setupThrustNodes();
  }

  private setupThrustNodes(): void {
    if (!this.ctx || !this.sfxGain) return;

    // 1. 濾波白噪音氣流
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 0.78;

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.value = 0.0001;

    source.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.sfxGain);
    source.start();

    this.thrustFilter = filter;
    this.thrustNoiseGain = noiseGain;

    // 2. 低頻火箭引擎共振低鳴
    const humOsc = this.ctx.createOscillator();
    humOsc.type = 'sawtooth';
    humOsc.frequency.value = 82;

    const humLp = this.ctx.createBiquadFilter();
    humLp.type = 'lowpass';
    humLp.frequency.value = 210;

    const humGain = this.ctx.createGain();
    humGain.gain.value = 0.0001;

    humOsc.connect(humLp);
    humLp.connect(humGain);
    humGain.connect(this.sfxGain);
    humOsc.start();

    this.thrustHumOsc = humOsc;
    this.thrustHumGain = humGain;
  }

  private loadBoolPref(key: string, fallback: boolean): boolean {
    try {
      if (typeof localStorage === 'undefined') return fallback;
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return raw === '1';
    } catch {
      return fallback;
    }
  }

  private saveBoolPref(key: string, value: boolean): void {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(key, value ? '1' : '0');
    } catch {
      // 忽略私密瀏覽限制
    }
  }
}
