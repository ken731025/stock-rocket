import { describe, expect, it } from 'vitest';
import { SoundEngine } from '../game/audio';
import { getMusicProfile, midiToFreq } from '../game/musicSequencer';

describe('賽博 Synthwave 動態配樂與音效引擎', () => {
  it('midiToFreq 正確換算標準音高（A4 = 440Hz、C4 ≈ 261.63Hz）', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 4);
    expect(midiToFreq(57)).toBeCloseTo(220, 4);
    expect(midiToFreq(60)).toBeCloseTo(261.6256, 3);
  });

  it('getMusicProfile 根據遊戲階段與市場行情動態調整 BPM、濾波與編曲', () => {
    const menu = getMusicProfile('menu', 'NORMAL', true);
    const normal = getMusicProfile('playing', 'NORMAL', false);
    const bull = getMusicProfile('playing', 'BULL_RUN', false);
    const crash = getMusicProfile('playing', 'FLASH_CRASH', false);
    const squeeze = getMusicProfile('playing', 'SQUEEZE', false);
    const paused = getMusicProfile('paused', 'BULL_RUN', false);

    // 選單柔化且無重鼓；正式飛行開啟全頻與鼓點
    expect(menu.playDrums).toBe(false);
    expect(menu.filterFreq).toBeLessThan(normal.filterFreq);
    expect(normal.playDrums).toBe(true);

    // 牛市加速並啟用高八度主旋律
    expect(bull.bpm).toBeGreaterThan(normal.bpm);
    expect(bull.playLead).toBe(true);
    expect(bull.useCrashHarmony).toBe(false);

    // 閃崩切換至暗黑張力和聲
    expect(crash.useCrashHarmony).toBe(true);
    expect(crash.sixteenthBass).toBe(true);

    // 布林收斂切為精簡 half-time 鼓組
    expect(squeeze.halfTimeDrums).toBe(true);

    // 暫停時低通柔化並降音量
    expect(paused.filterFreq).toBeLessThan(600);
    expect(paused.targetGain).toBeLessThan(normal.targetGain);
  });

  it('SoundEngine 在無瀏覽器環境下安全運作且獨立管理 BGM / SFX 狀態', () => {
    const sound = new SoundEngine();
    expect(sound.isBgmEnabled()).toBe(true);
    expect(sound.isSfxEnabled()).toBe(true);
    expect(sound.isMuted()).toBe(false);

    // 獨立關閉 BGM 不應影響 SFX
    expect(sound.toggleBgm()).toBe(false);
    expect(sound.isBgmEnabled()).toBe(false);
    expect(sound.isSfxEnabled()).toBe(true);
    expect(sound.isMuted()).toBe(false);

    // 再關閉 SFX 則整體呈靜音
    expect(sound.toggleSfx()).toBe(false);
    expect(sound.isSfxEnabled()).toBe(false);
    expect(sound.isMuted()).toBe(true);

    // 呼叫所有事件音效與同步函式皆不應拋錯
    expect(() => {
      sound.unlock();
      sound.syncMusicState('playing', 'BULL_RUN', false);
      sound.playLaunch();
      sound.playThrustIgnite();
      sound.setThrusting(true, 0.8);
      sound.playAlphaEnter();
      sound.playComboUp(3.0);
      sound.playComboDrop();
      sound.updateDangerProximity(0.9, 0.2);
      sound.playEventAlert('FLASH_CRASH');
      sound.playCrash();
      sound.playNewRecord();
      sound.playUiClick();
      sound.playPauseToggle(true);
      sound.dispose();
    }).not.toThrow();
  });
});
