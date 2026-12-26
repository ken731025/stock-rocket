import { GAME_CONFIG } from '../config';

export type EtfShipRole = 'BOND' | 'BLUECHIP' | 'MEME';

export interface EtfShipSpec {
  role: EtfShipRole;
  icon: string;
  name: string;
  shortLabel: string;
  color: string;
  accentColor: string;
  gravityScale: number;
  thrustScale: number;
  maxUpSpeedScale: number;
  maxFallSpeedScale: number;
  hitboxScale: number;
  scoreWeight: number;
  deathQuip: string;
}

export const ETF_SHIP_SPECS: Record<EtfShipRole, EtfShipSpec> = {
  BOND: {
    role: 'BOND',
    icon: '🐢',
    name: '美債電信號',
    shortLabel: '美債',
    color: '#38bdf8',
    accentColor: '#bae6fd',
    gravityScale: 0.72,
    thrustScale: 0.68,
    maxUpSpeedScale: 0.65,
    maxFallSpeedScale: 0.68,
    hitboxScale: 1.05,
    scoreWeight: 0.35,
    deathQuip: '🐢 美債殖利率倒掛！穩健艙爆炸了！',
  },
  BLUECHIP: {
    role: 'BLUECHIP',
    icon: '💎',
    name: '權值龍頭號',
    shortLabel: '權值',
    color: '#2dd4bf',
    accentColor: '#99f6e4',
    gravityScale: 1.0,
    thrustScale: 1.0,
    maxUpSpeedScale: 1.0,
    maxFallSpeedScale: 1.0,
    hitboxScale: 1.0,
    scoreWeight: 0.5,
    deathQuip: '💎 權值護國神山失守！龍頭號墜毀！',
  },
  MEME: {
    role: 'MEME',
    icon: '⚡',
    name: '妖股迷因幣號',
    shortLabel: '迷因',
    color: '#f472b6',
    accentColor: '#fbcfe8',
    gravityScale: 1.28,
    thrustScale: 1.42,
    maxUpSpeedScale: 1.4,
    maxFallSpeedScale: 1.32,
    hitboxScale: 0.9,
    scoreWeight: 0.65,
    deathQuip: '⚡ 迷因幣號 Rug Pull 歸零成煙火！',
  },
};

export interface EtfShipState {
  id: number;
  role: EtfShipRole;
  icon: string;
  name: string;
  shortLabel: string;
  color: string;
  accentColor: string;
  x: number;
  y: number;
  vy: number;
  angle: number;
  alive: boolean;
  hitboxRadius: number;
  trail: { x: number; y: number }[];
  deathReason: string | null;
  explosionTimerSec: number;
}

export interface EtfFleetUpdateParams {
  dt: number;
  thrusting: boolean;
  scrollSpeed: number;
  corridorScale?: number;
  gravitySign?: 1 | -1;
  sampleAt: (worldX: number) => { centerY: number; halfWidth: number };
}

export interface EtfFleetUpdateResult {
  active: boolean;
  aliveCount: number;
  allDestroyed: boolean;
  newlyDestroyed: EtfShipState[];
  scoreMultiplier: number;
  shieldChargeDelta: number;
  floatingTexts: string[];
}

const FLEET_ROLES: readonly EtfShipRole[] = ['BOND', 'BLUECHIP', 'MEME'];

/**
 * 「ETF 多火箭分身編隊」管理器
 * - 啟動後分裂為 3 艘不同物理性格分身（🐢 美債重穩、💎 權值平衡、⚡ 迷因超輕快）同鍵操控
 * - 各自獨立碰撞判定，只要仍有 >= 1 艘存活就不算爆倉
 * - 提供 rebalanceRevive() 把已炸毀的分身重新平衡復活回編隊
 */
export class EtfFleetManager {
  private active = false;
  private ships: EtfShipState[] = [];
  private nextId = 1;

  public reset(): void {
    this.active = false;
    this.ships = [];
    this.nextId = 1;
  }

  public isActive(): boolean {
    return this.active;
  }

  public deactivate(): void {
    this.active = false;
    this.ships = [];
  }

  public activateFleet(anchorX: number, anchorY: number, halfWidth: number): void {
    this.active = true;
    this.ships = [];
    const spread = Math.min(34, Math.max(14, halfWidth * 0.34));
    const offsets = [spread, 0, -spread];

    FLEET_ROLES.forEach((role, idx) => {
      const spec = ETF_SHIP_SPECS[role];
      this.ships.push({
        id: this.nextId++,
        role,
        icon: spec.icon,
        name: spec.name,
        shortLabel: spec.shortLabel,
        color: spec.color,
        accentColor: spec.accentColor,
        x: anchorX - idx * 14,
        y: anchorY + offsets[idx],
        vy: 0,
        angle: 0,
        alive: true,
        hitboxRadius: GAME_CONFIG.playerHitboxRadius * spec.hitboxScale,
        trail: [],
        deathReason: null,
        explosionTimerSec: 0,
      });
    });
  }

  public getShips(): readonly EtfShipState[] {
    return this.ships;
  }

  public getAliveCount(): number {
    let count = 0;
    for (const s of this.ships) {
      if (s.alive) count++;
    }
    return count;
  }

  /**
   * 取得目前存活的領航主力艦（優先順序：權值 > 美債 > 迷因）
   */
  public getPrimaryShip(): EtfShipState | null {
    const priority: readonly EtfShipRole[] = ['BLUECHIP', 'BOND', 'MEME'];
    for (const role of priority) {
      const found = this.ships.find((s) => s.role === role && s.alive);
      if (found) return found;
    }
    return null;
  }

  /**
   * 吃到「再平衡 Rebalance」道具時復活所有已陣亡分身，回傳復活數量
   */
  public rebalanceRevive(anchorX: number, anchorY: number, halfWidth: number): number {
    if (!this.active) return 0;
    const spread = Math.min(28, Math.max(12, halfWidth * 0.28));
    let revived = 0;

    this.ships.forEach((ship, idx) => {
      if (!ship.alive) {
        ship.alive = true;
        ship.x = anchorX - idx * 12;
        ship.y = anchorY + (idx - 1) * spread;
        ship.vy = 0;
        ship.angle = 0;
        ship.deathReason = null;
        ship.explosionTimerSec = 0;
        ship.trail = [];
        revived += 1;
      }
    });
    return revived;
  }

  public update(params: EtfFleetUpdateParams): EtfFleetUpdateResult {
    const {
      dt,
      thrusting,
      scrollSpeed,
      corridorScale = 1.0,
      gravitySign = 1,
      sampleAt,
    } = params;

    if (!this.active || this.ships.length === 0) {
      return {
        active: false,
        aliveCount: 0,
        allDestroyed: false,
        newlyDestroyed: [],
        scoreMultiplier: 1.0,
        shieldChargeDelta: 0,
        floatingTexts: [],
      };
    }

    const newlyDestroyed: EtfShipState[] = [];
    const floatingTexts: string[] = [];
    let shieldChargeDelta = 0;

    for (const ship of this.ships) {
      if (!ship.alive) {
        ship.explosionTimerSec = Math.max(0, ship.explosionTimerSec - dt);
        continue;
      }

      const spec = ETF_SHIP_SPECS[ship.role];
      const gravity = GAME_CONFIG.gravity * spec.gravityScale * gravitySign;
      const thrustAccel = GAME_CONFIG.thrustAccel * spec.thrustScale;
      const maxUp = GAME_CONFIG.maxUpSpeed * spec.maxUpSpeedScale;
      const maxFall = GAME_CONFIG.maxFallSpeed * spec.maxFallSpeedScale;

      if (thrusting) {
        const net = (thrustAccel - Math.abs(gravity)) * gravitySign;
        const recovering = gravitySign * ship.vy > 0;
        ship.vy -= net * (recovering ? GAME_CONFIG.recoveryBoost : 1) * dt;
      } else {
        if (gravitySign * ship.vy < 0) {
          ship.vy *= Math.max(0, 1 - GAME_CONFIG.releaseUpDamping * dt);
        }
        ship.vy += gravity * dt;
      }

      // 依重力方向夾住上下終端速度
      const minVy = gravitySign === 1 ? -maxUp : -maxFall;
      const maxVy = gravitySign === 1 ? maxFall : maxUp;
      ship.vy = Math.max(minVy, Math.min(maxVy, ship.vy));

      ship.x += scrollSpeed * dt;
      ship.y += ship.vy * dt;

      const targetAngle = Math.max(
        -0.5,
        Math.min(0.46, Math.atan2(ship.vy, Math.max(180, scrollSpeed)) * 0.85)
      );
      ship.angle += (targetAngle - ship.angle) * Math.min(1, dt * 12);

      ship.trail.push({ x: ship.x, y: ship.y });
      if (ship.trail.length > 24) {
        ship.trail.shift();
      }

      // 各自獨立布林通道碰撞判定
      const sample = sampleAt(ship.x);
      const effHalf = sample.halfWidth * corridorScale;
      const upperY = sample.centerY - effHalf;
      const lowerY = sample.centerY + effHalf;

      if (ship.y - ship.hitboxRadius <= upperY || ship.y + ship.hitboxRadius >= lowerY) {
        ship.alive = false;
        ship.deathReason = spec.deathQuip;
        ship.explosionTimerSec = 0.85;
        newlyDestroyed.push(ship);
        floatingTexts.push(spec.deathQuip);
      } else if (
        ship.role === 'BLUECHIP' &&
        Math.abs(ship.y - sample.centerY) <= effHalf * GAME_CONFIG.alphaZoneThreshold
      ) {
        // 權值龍頭號貼中線幫全隊充能護盾
        shieldChargeDelta += dt * 0.25;
      }
    }

    const aliveCount = this.getAliveCount();
    let scoreMultiplier = 1.0;
    for (const s of this.ships) {
      if (s.alive) {
        scoreMultiplier += ETF_SHIP_SPECS[s.role].scoreWeight;
      }
    }

    if (newlyDestroyed.length > 0 && aliveCount > 0) {
      floatingTexts.push(`🛡️ 編隊剩餘 ${aliveCount} 艘存活！分散投資救了你！`);
    }

    return {
      active: this.active,
      aliveCount,
      allDestroyed: aliveCount === 0,
      newlyDestroyed,
      scoreMultiplier: Math.round(scoreMultiplier * 100) / 100,
      shieldChargeDelta,
      floatingTexts,
    };
  }
}

/**
 * 繪製 ETF 多火箭分身編隊、尾跡、陣亡殘影與迷你標籤
 */
export function drawEtfFleet(
  ctx: CanvasRenderingContext2D,
  ships: readonly EtfShipState[],
  toSX: (worldX: number) => number,
  toSY: (worldY: number) => number,
  timeSec: number
): void {
  if (ships.length === 0) return;

  ctx.save();
  try {
    for (const ship of ships) {
      const sx = toSX(ship.x);
      const sy = toSY(ship.y);

      if (!ship.alive) {
        if (ship.explosionTimerSec > 0) {
          const progress = 1 - ship.explosionTimerSec / 0.85;
          ctx.save();
          ctx.strokeStyle = ship.color;
          ctx.globalAlpha = Math.max(0, 1 - progress);
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(sx, sy, 12 + progress * 44, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        continue;
      }

      // 尾跡
      if (ship.trail.length > 1) {
        ctx.save();
        ctx.strokeStyle = ship.color;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let i = 0; i < ship.trail.length; i++) {
          const pt = ship.trail[i];
          const tx = toSX(pt.x);
          const ty = toSY(pt.y);
          if (i === 0) ctx.moveTo(tx, ty);
          else ctx.lineTo(tx, ty);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 艦體
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ship.angle);

      // 尾焰
      const flameLen = 10 + Math.sin(timeSec * 30 + ship.id) * 4;
      ctx.fillStyle = ship.accentColor;
      ctx.beginPath();
      ctx.moveTo(-10, -4);
      ctx.lineTo(-10 - flameLen, 0);
      ctx.lineTo(-10, 4);
      ctx.closePath();
      ctx.fill();

      // 船身三角形
      ctx.fillStyle = ship.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-10, -8);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-10, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();

      // 頭頂角色標籤
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${ship.icon}${ship.shortLabel}`, sx, sy - 16);
    }
  } finally {
    ctx.restore();
  }
}
