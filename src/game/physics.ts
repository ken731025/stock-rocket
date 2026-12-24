import { GAME_CONFIG } from './config';
import { getGateRect, getMineCurrentY } from './obstacles';
import type {
  CollisionResult,
  HitCause,
  Obstacle,
  PlayerState,
  PowerupItem,
  TrackSample,
} from './types';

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
 * 計算多人連線開局時的垂直錯位編隊偏移量（確保 2~6 人不重疊且遠離通道邊緣）
 */
export function getMultiplayerSpawnOffsetY(
  memberIndex: number,
  totalMembers: number,
  halfWidth: number
): number {
  if (totalMembers <= 1) return 0;
  const clampedIdx = Math.max(0, Math.min(totalMembers - 1, memberIndex));
  const safeMaxSpread = Math.min(46, Math.max(16, halfWidth * 0.42));
  const spread = totalMembers === 2 ? Math.min(30, safeMaxSpread) : safeMaxSpread;
  const t = clampedIdx / (totalMembers - 1);
  return Math.round(((t * 2 - 1) * spread) * 10) / 10;
}

/**
 * 更新火箭噴射與緩慢降落物理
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

  const targetAngle = Math.max(
    -0.46,
    Math.min(0.42, Math.atan2(player.vy, Math.max(180, scrollSpeed)) * 0.85)
  );
  player.angle += (targetAngle - player.angle) * Math.min(1, dt * 12);
}

/**
 * 檢查角色是否碰觸股票布林通道上緣或下緣，並計算近邊危險度與精準跟單狀態
 * @param corridorScale 量化寬鬆 QE 啟動時 > 1.0（預設 1.0）
 */
export function evaluateTrackCollision(
  player: PlayerState,
  sample: TrackSample,
  corridorScale = 1.0
): CollisionResult {
  const effectiveHalfWidth = sample.halfWidth * corridorScale;
  const upperY = sample.centerY - effectiveHalfWidth;
  const lowerY = sample.centerY + effectiveHalfWidth;
  const usableHalf = Math.max(1, effectiveHalfWidth - player.hitboxRadius);
  const offset = player.y - sample.centerY;
  const normalizedOffset = offset / usableHalf;

  if (player.y - player.hitboxRadius <= upperY) {
    return {
      collided: true,
      hitCause: 'top',
      normalizedOffset: -1,
      dangerTop: 1,
      dangerBottom: 0,
      inAlphaZone: false,
    };
  }

  if (player.y + player.hitboxRadius >= lowerY) {
    return {
      collided: true,
      hitCause: 'bottom',
      normalizedOffset: 1,
      dangerTop: 0,
      dangerBottom: 1,
      inAlphaZone: false,
    };
  }

  const dangerTop =
    normalizedOffset < -0.55 ? Math.min(1, (-normalizedOffset - 0.55) / 0.45) : 0;
  const dangerBottom =
    normalizedOffset > 0.55 ? Math.min(1, (normalizedOffset - 0.55) / 0.45) : 0;

  const inAlphaZone =
    Math.abs(offset) <= effectiveHalfWidth * GAME_CONFIG.alphaZoneThreshold;

  return {
    collided: false,
    hitCause: null,
    normalizedOffset,
    dangerTop,
    dangerBottom,
    inAlphaZone,
  };
}

/**
 * 找出與角色碰撞的華爾街極限障礙物（供護盾／加速撞碎使用）
 */
export function findCollidingObstacle(
  player: PlayerState,
  obstacles: readonly Obstacle[],
  elapsedSec: number
): { cause: 'obstacle_gate' | 'obstacle_mine'; obstacle: Obstacle } | null {
  const pr = Math.max(8, player.hitboxRadius - 1.5);

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (Math.abs(obs.x - player.x) > 48) continue;

    if (obs.kind === 'CIRCUIT_BREAKER') {
      const rect = getGateRect(obs);
      const closestX = Math.max(rect.left, Math.min(player.x, rect.right));
      const closestY = Math.max(rect.top, Math.min(player.y, rect.bottom));
      const dx = player.x - closestX;
      const dy = player.y - closestY;
      if (dx * dx + dy * dy <= pr * pr) {
        return { cause: 'obstacle_gate', obstacle: obs };
      }
    } else if (obs.kind === 'BEAR_MINE') {
      const mineY = getMineCurrentY(obs, elapsedSec);
      const dx = player.x - obs.x;
      const dy = player.y - mineY;
      const minDist = pr + obs.hitboxRadius;
      if (dx * dx + dy * dy <= minDist * minDist) {
        return { cause: 'obstacle_mine', obstacle: obs };
      }
    }
  }

  return null;
}

/**
 * 檢查角色是否撞擊華爾街極限障礙物（熔斷雷射閘 / 空頭黑天鵝地雷）
 */
export function evaluateObstacleCollision(
  player: PlayerState,
  obstacles: readonly Obstacle[],
  elapsedSec: number
): HitCause {
  const hit = findCollidingObstacle(player, obstacles, elapsedSec);
  return hit ? hit.cause : null;
}

/**
 * 檢測並拾取與玩家接觸的小道具與股息金幣（採用友善大拾取半徑）
 */
export function collectTouchingPowerups(
  player: PlayerState,
  items: PowerupItem[]
): PowerupItem[] {
  const collected: PowerupItem[] = [];
  const bonusR = GAME_CONFIG.powerups.pickupBonusRadius;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.collected) continue;
    const dx = player.x - item.x;
    const dy = player.y - item.y;
    const pickR = player.hitboxRadius + item.radius + bonusR;
    if (dx * dx + dy * dy <= pickR * pickR) {
      item.collected = true;
      collected.push(item);
    }
  }

  return collected;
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
