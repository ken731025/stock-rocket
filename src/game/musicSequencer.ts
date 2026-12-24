import type { GamePhase, MarketEventType } from './types';

export interface MusicProfile {
  bpm: number;
  filterFreq: number;
  targetGain: number;
  playDrums: boolean;
  halfTimeDrums: boolean;
  playBass: boolean;
  sixteenthBass: boolean;
  playArp: boolean;
  playLead: boolean;
  playPad: boolean;
  useCrashHarmony: boolean;
  openHatBoost: boolean;
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * 依據當前遊戲階段與股市行情狀態，決定 Synthwave 配樂的 BPM、濾波與分軌編排
 */
export function getMusicProfile(
  phase: GamePhase,
  eventType: MarketEventType,
  awaitingLaunch: boolean
): MusicProfile {
  if (phase === 'menu') {
    return {
      bpm: 108,
      filterFreq: 1100,
      targetGain: 0.42,
      playDrums: false,
      halfTimeDrums: false,
      playBass: true,
      sixteenthBass: false,
      playArp: true,
      playLead: false,
      playPad: true,
      useCrashHarmony: false,
      openHatBoost: false,
    };
  }

  if (phase === 'paused') {
    return {
      bpm: 108,
      filterFreq: 420,
      targetGain: 0.24,
      playDrums: false,
      halfTimeDrums: false,
      playBass: true,
      sixteenthBass: false,
      playArp: false,
      playLead: false,
      playPad: true,
      useCrashHarmony: false,
      openHatBoost: false,
    };
  }

  if (phase === 'gameover') {
    return {
      bpm: 96,
      filterFreq: 380,
      targetGain: 0.22,
      playDrums: false,
      halfTimeDrums: false,
      playBass: false,
      sixteenthBass: false,
      playArp: false,
      playLead: false,
      playPad: true,
      useCrashHarmony: true,
      openHatBoost: false,
    };
  }

  if (awaitingLaunch) {
    return {
      bpm: 112,
      filterFreq: 1650,
      targetGain: 0.5,
      playDrums: false,
      halfTimeDrums: false,
      playBass: true,
      sixteenthBass: false,
      playArp: true,
      playLead: false,
      playPad: true,
      useCrashHarmony: false,
      openHatBoost: false,
    };
  }

  // 正式飛行中：依市場行情即時變奏
  switch (eventType) {
    case 'BULL_RUN':
      return {
        bpm: 126,
        filterFreq: 15000,
        targetGain: 0.72,
        playDrums: true,
        halfTimeDrums: false,
        playBass: true,
        sixteenthBass: true,
        playArp: true,
        playLead: true,
        playPad: true,
        useCrashHarmony: false,
        openHatBoost: true,
      };

    case 'FLASH_CRASH':
      return {
        bpm: 122,
        filterFreq: 11500,
        targetGain: 0.74,
        playDrums: true,
        halfTimeDrums: false,
        playBass: true,
        sixteenthBass: true,
        playArp: true,
        playLead: false,
        playPad: true,
        useCrashHarmony: true,
        openHatBoost: false,
      };

    case 'WHIPSAW':
      return {
        bpm: 128,
        filterFreq: 14500,
        targetGain: 0.72,
        playDrums: true,
        halfTimeDrums: false,
        playBass: true,
        sixteenthBass: true,
        playArp: true,
        playLead: true,
        playPad: false,
        useCrashHarmony: false,
        openHatBoost: true,
      };

    case 'SQUEEZE':
      return {
        bpm: 114,
        filterFreq: 6800,
        targetGain: 0.62,
        playDrums: true,
        halfTimeDrums: true,
        playBass: true,
        sixteenthBass: false,
        playArp: true,
        playLead: false,
        playPad: true,
        useCrashHarmony: false,
        openHatBoost: false,
      };

    case 'NORMAL':
    default:
      return {
        bpm: 116,
        filterFreq: 12500,
        targetGain: 0.66,
        playDrums: true,
        halfTimeDrums: false,
        playBass: true,
        sixteenthBass: false,
        playArp: true,
        playLead: false,
        playPad: true,
        useCrashHarmony: false,
        openHatBoost: false,
      };
  }
}

interface ChordBar {
  bass: number;
  arp: readonly number[];
  pad: readonly number[];
  lead: readonly (number | null)[];
}

// 經典賽博 Synthwave A 小調四小節進行：Am -> F -> C -> G
const HERO_PROGRESSION: readonly ChordBar[] = [
  {
    bass: 45, // A2
    arp: [57, 60, 64, 69, 64, 60, 64, 72],
    pad: [57, 60, 64],
    lead: [76, null, 72, null, 74, null, 76, null, 79, null, 76, null, 72, null, null, null],
  },
  {
    bass: 41, // F2
    arp: [53, 57, 60, 65, 60, 57, 60, 69],
    pad: [53, 57, 60],
    lead: [77, null, 76, null, 72, null, 69, null, 72, null, 76, null, 77, null, null, null],
  },
  {
    bass: 48, // C3
    arp: [60, 64, 67, 72, 67, 64, 67, 76],
    pad: [60, 64, 67],
    lead: [79, null, 76, null, 72, null, 74, null, 76, null, 79, null, 84, null, null, null],
  },
  {
    bass: 43, // G2
    arp: [55, 59, 62, 67, 62, 59, 62, 71],
    pad: [55, 59, 62],
    lead: [83, null, 79, null, 74, null, 76, null, 79, null, 76, null, 74, null, null, null],
  },
];

// 大盤閃崩暗黑張力進行（A Phrygian）：Am -> Bb -> F -> E
const CRASH_PROGRESSION: readonly ChordBar[] = [
  {
    bass: 45, // A2
    arp: [57, 60, 64, 69, 64, 60, 58, 60],
    pad: [57, 60, 64],
    lead: [null],
  },
  {
    bass: 46, // Bb2
    arp: [58, 62, 65, 70, 65, 62, 60, 58],
    pad: [58, 62, 65],
    lead: [null],
  },
  {
    bass: 41, // F2
    arp: [53, 57, 60, 65, 60, 57, 58, 57],
    pad: [53, 57, 60],
    lead: [null],
  },
  {
    bass: 40, // E2
    arp: [52, 56, 59, 64, 59, 56, 59, 68],
    pad: [52, 56, 59],
    lead: [null],
  },
];

/**
 * 基於 Web Audio Lookahead 排程器的賽博 Synthwave 動態背景音樂引擎
 */
export class SynthwaveSequencer {
  private ctx: AudioContext;
  private bgmFilter: BiquadFilterNode;
  private bgmGain: GainNode;
  private delaySend: GainNode;
  private noiseBuffer: AudioBuffer;

  private timerId: number | null = null;
  private running = false;
  private enabled = true;
  private currentStep = 0;
  private nextNoteTime = 0;

  private profile: MusicProfile = getMusicProfile('menu', 'NORMAL', true);
  private bpmDelta = 0;
  private filterScale = 1.0;

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;

    // BGM 專屬低通濾波器（用於選單／暫停柔化，飛行時釋放全頻能量）
    this.bgmFilter = ctx.createBiquadFilter();
    this.bgmFilter.type = 'lowpass';
    this.bgmFilter.frequency.value = this.profile.filterFreq;
    this.bgmFilter.Q.value = 0.8;

    this.bgmGain = ctx.createGain();
    this.bgmGain.gain.value = 0.0001;

    // 輕量立體迴響 Delay（賦予合成器琶音與主旋律 80s 霓虹空間感）
    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = 0.28;

    const delayNode = ctx.createDelay(1.0);
    delayNode.delayTime.value = 0.24;

    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.26;

    const delayTone = ctx.createBiquadFilter();
    delayTone.type = 'lowpass';
    delayTone.frequency.value = 2200;

    this.delaySend.connect(delayNode);
    delayNode.connect(delayTone);
    delayTone.connect(delayFeedback);
    delayFeedback.connect(delayNode);
    delayTone.connect(this.bgmFilter);

    this.bgmFilter.connect(this.bgmGain);
    this.bgmGain.connect(destination);

    // 預先產生共用鼓組噪音緩衝
    const len = Math.floor(ctx.sampleRate * 0.5);
    this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    const now = this.ctx.currentTime;
    this.bgmGain.gain.cancelScheduledValues(now);
    if (!enabled) {
      this.bgmGain.gain.setTargetAtTime(0.0001, now, 0.06);
      this.stop();
    } else {
      this.applyProfileEnvelope();
      this.start();
    }
  }

  public syncState(
    phase: GamePhase,
    eventType: MarketEventType,
    awaitingLaunch: boolean
  ): void {
    this.profile = getMusicProfile(phase, eventType, awaitingLaunch);
    this.applyProfileEnvelope();
  }

  public start(): void {
    if (!this.enabled || this.running) return;
    this.running = true;
    this.nextNoteTime = this.ctx.currentTime + 0.06;
    this.applyProfileEnvelope();

    this.timerId = window.setInterval(() => {
      this.scheduleAhead();
    }, 25);
  }

  public stop(): void {
    this.running = false;
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  public resetMeasure(): void {
    this.currentStep = 0;
  }

  /**
   * 道具動態變速（例如 ⚡ 槓桿加速 +14 BPM / 🐢 慢動作 -18 BPM）
   */
  public setTempoModifier(bpmDelta: number, filterScale = 1.0): void {
    if (this.bpmDelta === bpmDelta && this.filterScale === filterScale) return;
    this.bpmDelta = bpmDelta;
    this.filterScale = filterScale;
    this.applyProfileEnvelope();
  }

  private applyProfileEnvelope(): void {
    const now = this.ctx.currentTime;
    const freq = Math.max(320, Math.min(18000, this.profile.filterFreq * this.filterScale));
    this.bgmFilter.frequency.cancelScheduledValues(now);
    this.bgmFilter.frequency.setTargetAtTime(freq, now, 0.14);

    this.bgmGain.gain.cancelScheduledValues(now);
    const gainTarget = this.enabled ? this.profile.targetGain : 0.0001;
    this.bgmGain.gain.setTargetAtTime(gainTarget, now, 0.14);
  }

  private getEffectiveBpm(): number {
    return Math.max(78, Math.min(156, this.profile.bpm + this.bpmDelta));
  }

  private scheduleAhead(): void {
    if (!this.running || !this.enabled || this.ctx.state !== 'running') return;

    const lookAheadSec = 0.11;
    // 若系統休眠造成排程時間過期，直接追上目前時間防止音符爆發
    if (this.nextNoteTime < this.ctx.currentTime - 0.25) {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
    }

    while (this.nextNoteTime < this.ctx.currentTime + lookAheadSec) {
      this.scheduleStep(this.currentStep, this.nextNoteTime);
      const sixteenthDur = 60 / this.getEffectiveBpm() / 4;
      this.nextNoteTime += sixteenthDur;
      this.currentStep = (this.currentStep + 1) % 64;
    }
  }

  private scheduleStep(step: number, time: number): void {
    const p = this.profile;
    const barIdx = Math.floor(step / 16) % 4;
    const stepInBar = step % 16;
    const sixteenthDur = 60 / this.getEffectiveBpm() / 4;

    const progression = p.useCrashHarmony ? CRASH_PROGRESSION : HERO_PROGRESSION;
    const bar = progression[barIdx];

    // 1. 電子鼓軌
    if (p.playDrums) {
      if (p.halfTimeDrums) {
        if (stepInBar === 0 || stepInBar === 6 || stepInBar === 10) {
          this.triggerKick(time, 0.34);
        }
        if (stepInBar === 8) {
          this.triggerSnare(time, 0.17);
        }
        if (stepInBar % 2 === 0) {
          this.triggerHiHat(time, stepInBar % 4 === 2 ? 0.06 : 0.04, false);
        }
      } else {
        // 經典四四拍 Synthwave Kick & Gated Snare
        if (stepInBar % 4 === 0) {
          this.triggerKick(time, 0.36);
        }
        if (stepInBar === 4 || stepInBar === 12) {
          this.triggerSnare(time, 0.2);
        }
        // Hi-Hat 律動
        if (stepInBar % 2 === 0) {
          const isOpen = p.openHatBoost && (stepInBar === 2 || stepInBar === 10);
          this.triggerHiHat(time, isOpen ? 0.075 : 0.055, isOpen);
        } else if (p.openHatBoost) {
          this.triggerHiHat(time, 0.032, false);
        }
      }
    }

    // 2. 滾動 Outrun 合成器貝斯
    if (p.playBass) {
      const shouldPlay = p.sixteenthBass || stepInBar % 2 === 0;
      if (shouldPlay) {
        const octaveJump = p.sixteenthBass && stepInBar % 4 === 2 ? 12 : 0;
        const accent = stepInBar % 4 === 0 ? 1.0 : 0.72;
        this.triggerBass(
          time,
          midiToFreq(bar.bass + octaveJump),
          sixteenthDur * (p.sixteenthBass ? 0.86 : 1.65),
          0.19 * accent
        );
      }
    }

    // 3. 霓虹合成器琶音
    if (p.playArp) {
      const arpActive = p.playDrums ? true : stepInBar % 2 === 0;
      if (arpActive) {
        const arpIdx = (stepInBar + (p.openHatBoost ? barIdx : 0)) % bar.arp.length;
        const note = bar.arp[arpIdx];
        const amp = p.playDrums ? 0.075 : 0.055;
        this.triggerArp(time, midiToFreq(note), sixteenthDur * 0.92, amp);
      }
    }

    // 4. 多頭 / 震盪高亮旋律 Lead
    if (p.playLead && !p.useCrashHarmony) {
      const leadMidi = bar.lead[stepInBar];
      if (leadMidi !== null && leadMidi !== undefined) {
        this.triggerLead(time, midiToFreq(leadMidi), sixteenthDur * 1.85, 0.095);
      }
    }

    // 5. 柔和背景和聲 Pad（每小節第 0 步長鳴）
    if (p.playPad && stepInBar === 0) {
      const barDur = sixteenthDur * 16;
      this.triggerPad(time, bar.pad, barDur, p.playDrums ? 0.038 : 0.055);
    }
  }

  private triggerKick(time: number, gainPeak: number): void {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(142, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.09);

    gain.gain.setValueAtTime(gainPeak, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

    osc.connect(gain);
    gain.connect(this.bgmFilter);
    osc.start(time);
    osc.stop(time + 0.17);
  }

  private triggerSnare(time: number, gainPeak: number): void {
    // 濾波噪音層
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1550;
    filter.Q.value = 0.7;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(gainPeak, time);
    nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.17);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.bgmFilter);
    noise.start(time);
    noise.stop(time + 0.18);

    // 鼓肚共鳴層
    const body = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(210, time);
    body.frequency.exponentialRampToValueAtTime(115, time + 0.08);
    bGain.gain.setValueAtTime(gainPeak * 0.6, time);
    bGain.gain.exponentialRampToValueAtTime(0.001, time + 0.09);

    body.connect(bGain);
    bGain.connect(this.bgmFilter);
    body.start(time);
    body.stop(time + 0.1);
  }

  private triggerHiHat(time: number, gainPeak: number, open: boolean): void {
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6800;

    const gain = this.ctx.createGain();
    const dur = open ? 0.14 : 0.045;
    gain.gain.setValueAtTime(gainPeak, time);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    noise.connect(hp);
    hp.connect(gain);
    gain.connect(this.bgmFilter);
    noise.start(time);
    noise.stop(time + dur + 0.01);
  }

  private triggerBass(time: number, freq: number, dur: number, gainPeak: number): void {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq, time);
    osc1.detune.value = -5;
    osc2.detune.value = 5;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 2.0;
    filter.frequency.setValueAtTime(1300, time);
    filter.frequency.exponentialRampToValueAtTime(260, time + Math.min(0.14, dur));

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(gainPeak, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmFilter);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.02);
    osc2.stop(time + dur + 0.02);
  }

  private triggerArp(time: number, freq: number, dur: number, gainPeak: number): void {
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(gainPeak, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    osc.connect(gain);
    gain.connect(this.bgmFilter);
    gain.connect(this.delaySend);

    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private triggerLead(time: number, freq: number, dur: number, gainPeak: number): void {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 1.003, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, time);
    filter.frequency.exponentialRampToValueAtTime(1100, time + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(gainPeak, time + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmFilter);
    gain.connect(this.delaySend);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.02);
    osc2.stop(time + dur + 0.02);
  }

  private triggerPad(
    time: number,
    notes: readonly number[],
    dur: number,
    gainPerNote: number
  ): void {
    notes.forEach((midi) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(midi), time);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0008, time);
      gain.gain.linearRampToValueAtTime(gainPerNote, time + 0.25);
      gain.gain.setValueAtTime(gainPerNote, time + Math.max(0.3, dur - 0.35));
      gain.gain.exponentialRampToValueAtTime(0.0008, time + dur);

      osc.connect(gain);
      gain.connect(this.bgmFilter);

      osc.start(time);
      osc.stop(time + dur + 0.04);
    });
  }
}
