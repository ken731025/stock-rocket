import { GAME_CONFIG } from './config';
import type { CollisionResult, PlayerState, TrackSample } from './types';

export function createInitialPlayer(): PlayerState {
  return {
    x: 0,
    y: 0,
    vy: 0,
    angle: 0,
    thrusting: false,
    hitboxRadius: GAME_CONFIG.playerHitboxRadius,
    combo: 1.0,
    comboCharge: 0,
    maxCombo: 1.0,
    inAlphaZone: false,
    dangerTop: 0,
    dangerBottom: 0,
    trail: [],
  };
}

/**
 * 更新火箭噴射與緩慢降落物理
 * - 按住噴氣：火箭點火向上加速（下墜中點火有額外拉升響應），受 maxUpSpeed 限制
 * - 放開按鍵：阻尼柔化向上慣性後，依溫和重力緩慢降落至 maxFallSpeed
 */
export function stepPlayerPhysics(
  player: PlayerState,
  thrusting: boolean,
  scrollSpeed: number,
  dt: number
): void {
  player.thrusting = thrusting;

  if (thrusting) {
    const netAccel =
      player.vy > 0
        ? (GAME_CONFIG.thrustAccel - GAME_CONFIG.gravity) * GAME_CONFIG.recoveryBoost
        : GAME_CONFIG.thrustAccel - GAME_CONFIG.gravity;
    player.vy -= netAccel * dt;
    if (player.vy < -GAME_CONFIG.maxUpSpeed) {
      player.vy = -GAME_CONFIG.maxUpSpeed;
    }
  } else {
    // 若仍在向上飛行時放開空白鍵，柔和削減剩餘上衝速度以提升微操精準度
    if (player.vy < 0) {
      player.vy *= Math.max(0, 1 - GAME_CONFIG.releaseUpDamping * dt);
    }
    player.vy += GAME_CONFIG.gravity * dt;
    if (player.vy > GAME_CONFIG.maxFallSpeed) {
      player.vy = GAME_CONFIG.maxFallSpeed;
    }
  }

  player.x += scrollSpeed * dt;
  player.y += player.vy * dt;

  // 依據飛行速度向量平滑調整角色姿態傾角
  const targetAngle = Math.max(
    -0.46,
    Math.min(0.42, Math.atan2(player.vy, Math.max(180, scrollSpeed)) * 0.85)
  );
  player.angle += (targetAngle - player.angle) * Math.min(1, dt * 12);
}

/**
 * 檢查角色是否碰觸股票布林通道上緣或下緣，並計算近邊危險度與精準跟單狀態
 */
export function evaluateTrackCollision(
  player: PlayerState,
  sample: TrackSample
): CollisionResult {
  const usableHalf = Math.max(1, sample.halfWidth - player.hitboxRadius);
  const offset = player.y - sample.centerY; // 負值偏上、正值偏下
  const normalizedOffset = offset / usableHalf;

  if (player.y - player.hitboxRadius <= sample.upperY) {
    return {
      collided: true,
      hitSide: 'top',
      normalizedOffset: -1,
      dangerTop: 1,
      dangerBottom: 0,
      inAlphaZone: false,
    };
  }

  if (player.y + player.hitboxRadius >= sample.lowerY) {
    return {
      collided: true,
      hitSide: 'bottom',
      normalizedOffset: 1,
      dangerTop: 0,
      dangerBottom: 1,
      inAlphaZone: false,
    };
  }

  // 當偏移超過通道 55% 時開始顯示近邊警示光暈
  const dangerTop =
    normalizedOffset < -0.55 ? Math.min(1, (-normalizedOffset - 0.55) / 0.45) : 0;
  const dangerBottom =
    normalizedOffset > 0.55 ? Math.min(1, (normalizedOffset - 0.55) / 0.45) : 0;

  const inAlphaZone =
    Math.abs(offset) <= sample.halfWidth * GAME_CONFIG.alphaZoneThreshold;

  return {
    collided: false,
    hitSide: null,
    normalizedOffset,
    dangerTop,
    dangerBottom,
    inAlphaZone,
  };
}

/**
 * 更新「精準跟單」連擊倍率 (x1.0 ~ x5.0)
 */
export function updateAlphaCombo(
  player: PlayerState,
  inAlphaZone: boolean,
  dt: number
): boolean {
  player.inAlphaZone = inAlphaZone;
  let leveledUp = false;

  if (inAlphaZone) {
    player.comboCharge += GAME_CONFIG.comboChargeRate * dt;
    if (player.comboCharge >= 1) {
      if (player.combo < GAME_CONFIG.maxCombo) {
        player.combo = Math.min(
          GAME_CONFIG.maxCombo,
          Math.round((player.combo + 0.5) * 10) / 10
        );
        player.maxCombo = Math.max(player.maxCombo, player.combo);
        player.comboCharge = player.combo >= GAME_CONFIG.maxCombo ? 1 : 0;
        leveledUp = true;
      } else {
        player.comboCharge = 1;
      }
    }
  } else {
    player.comboCharge -= GAME_CONFIG.comboDecayRate * dt;
    if (player.comboCharge < 0) {
      if (player.combo > 1.0) {
        player.combo = Math.max(1.0, Math.round((player.combo - 0.5) * 10) / 10);
        player.comboCharge = 0.7;
      } else {
        player.comboCharge = 0;
      }
    }
  }

  return leveledUp;
}
