import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../game/config';
import {
  createInitialPlayer,
  evaluateTrackCollision,
  stepPlayerPhysics,
  updateAlphaCombo,
} from '../game/physics';
import type { TrackSample } from '../game/types';

function makeSample(centerY = 0, halfWidth = 100): TrackSample {
  return {
    x: 200,
    centerY,
    upperY: centerY - halfWidth,
    lowerY: centerY + halfWidth,
    halfWidth,
    price: 100,
    trend: 'up',
    eventType: 'NORMAL',
    slope: 0,
  };
}

describe('火箭物理與通道碰撞系統', () => {
  it('按住空白鍵噴氣時向上加速且速度受 maxUpSpeed 限制', () => {
    const player = createInitialPlayer();
    for (let i = 0; i < 60; i++) {
      stepPlayerPhysics(player, true, 275, 1 / 60);
    }

    expect(player.vy).toBeLessThan(0);
    expect(player.vy).toBeGreaterThanOrEqual(-GAME_CONFIG.maxUpSpeed);
    expect(player.y).toBeLessThan(0);
    expect(player.x).toBeCloseTo(275, 1);
  });

  it('未按空白鍵時緩慢降落且終端速度受 maxFallSpeed 限制', () => {
    const player = createInitialPlayer();
    for (let i = 0; i < 120; i++) {
      stepPlayerPhysics(player, false, 275, 1 / 60);
    }

    expect(player.vy).toBeGreaterThan(0);
    expect(player.vy).toBeLessThanOrEqual(GAME_CONFIG.maxFallSpeed);
    expect(player.y).toBeGreaterThan(0);
  });

  it('碰觸通道上緣或下緣時精確回報失敗與撞擊側', () => {
    const sample = makeSample(0, 100);

    // 位於通道中央：安全且處於精準跟單帶
    const centerPlayer = createInitialPlayer();
    centerPlayer.y = 5;
    const centerRes = evaluateTrackCollision(centerPlayer, sample);
    expect(centerRes.collided).toBe(false);
    expect(centerRes.inAlphaZone).toBe(true);

    // 碰到上緣 (upperY = -100, hitboxRadius = 12 => y <= -88)
    const topPlayer = createInitialPlayer();
    topPlayer.y = -88;
    const topRes = evaluateTrackCollision(topPlayer, sample);
    expect(topRes.collided).toBe(true);
    expect(topRes.hitCause).toBe('top');

    // 碰到下緣 (lowerY = +100, hitboxRadius = 12 => y >= +88)
    const bottomPlayer = createInitialPlayer();
    bottomPlayer.y = 89;
    const bottomRes = evaluateTrackCollision(bottomPlayer, sample);
    expect(bottomRes.collided).toBe(true);
    expect(bottomRes.hitCause).toBe('bottom');
  });

  it('緊貼中心股票線時會穩定累積精準跟單倍率，離開後會緩降', () => {
    const player = createInitialPlayer();
    let leveledUpCount = 0;

    for (let i = 0; i < 180; i++) {
      if (updateAlphaCombo(player, true, 1 / 60)) {
        leveledUpCount++;
      }
    }

    expect(leveledUpCount).toBeGreaterThan(0);
    expect(player.combo).toBeGreaterThan(1.0);
    expect(player.combo).toBeLessThanOrEqual(GAME_CONFIG.maxCombo);

    const peakedCombo = player.combo;
    for (let i = 0; i < 240; i++) {
      updateAlphaCombo(player, false, 1 / 60);
    }
    expect(player.combo).toBeLessThan(peakedCombo);
    expect(player.combo).toBeGreaterThanOrEqual(1.0);
  });
});
