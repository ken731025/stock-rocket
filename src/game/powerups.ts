import { GAME_CONFIG } from './config';
import type { StockMarketGenerator } from './marketGenerator';
import { getGateRect } from './obstacles';
import { createSeededRng } from './prng';
import type { ActiveBuffs, Obstacle, PowerupItem, PowerupKind } from './types';

export interface PowerupMeta {
  kind: PowerupKind;
  icon: string;
  shortLabel: string;
  title: string;
  color: string;
  glow: string;
}

export const POWERUP_META: Record<PowerupKind, PowerupMeta> = {
  SHIELD: {
    kind: 'SHIELD',
    icon: '🛡️',
    shortLabel: '護盾',
    title: '避險護盾',
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.55)',
  },
  TURBO: {
    kind: 'TURBO',
    icon: '⚡',
    shortLabel: '槓桿x2',
    title: '槓桿無敵衝刺',
    color: '#c084fc',
    glow: 'rgba(192, 132, 252, 0.65)',
  },
  DIVIDEND: {
    kind: 'DIVIDEND',
    icon: '$',
    shortLabel: '股息',
    title: '股息金幣',
    color: '#fbbf24',
    glow: 'rgba(251, 191, 36, 0.6)',
  },
  QE_EXPAND: {
    kind: 'QE_EXPAND',
    icon: '📈',
    shortLabel: 'QE寬通道',
    title: '量化寬鬆 QE',
    color: '#00ff88',
    glow: 'rgba(0, 255, 136, 0.55)',
  },
  MAGNET: {
    kind: 'MAGNET',
    icon: '🧲',
    shortLabel: '磁鐵',
    title: '籌碼磁鐵',
    color: '#f472b6',
    glow: 'rgba(244, 114, 182, 0.58)',
  },
  SLOW_MO: {
    kind: 'SLOW_MO',
    icon: '🐢',
    shortLabel: '慢動作',
    title: '慢動作看盤',
    color: '#2dd4bf',
    glow: 'rgba(45, 212, 191, 0.55)',
  },
  FUD_BOMB: {
    kind: 'FUD_BOMB',
    icon: '💣',
    shortLabel: '利空干擾',
    title: '突發假利空炸彈',
    color: '#fb7185',
    glow: 'rgba(251, 113, 133, 0.65)',
  },
};

export function createInitialBuffs(): ActiveBuffs {
  return {
    hasShield: false,
    invincibleSec: 0,
    turboSec: 0,
    qeSec: 0,
    magnetSec: 0,
    slowMoSec: 0,
  };
}

/**
 * 籌碼磁鐵吸附：將範圍內未拾取的金幣與道具平滑高速拉向玩家
 */
export function applyMagnetPull(
  items: PowerupItem[],
  playerX: number,
  playerY: number,
  dt: number
): void {
  const radius = GAME_CONFIG.powerups.magnetRadiusPx;
  const radiusSq = radius * radius;
  const pullSpeed = GAME_CONFIG.powerups.magnetPullSpeed;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.collected) continue;

    const dx = playerX - item.x;
    const dy = playerY - item.y;
    const distSq = dx * dx + dy * dy;
    if (distSq > radiusSq || distSq < 0.01) continue;

    const dist = Math.sqrt(distSq);
    const boost = 1 + (1 - dist / radius) * 0.65;
    const step = Math.min(dist, pullSpeed * boost * dt);
    item.x += (dx / dist) * step;
    item.y += (dy / dist) * step;
  }
}

/**
 * 確定性金融小道具生成器（支援多人同 Seed 完全同步，並主動避開障礙物）
 */
export class PowerupGenerator {
  private items: PowerupItem[] = [];
  private rng: () => number = Math.random;
  private nextSpawnX: number = GAME_CONFIG.powerups.safeStartX;
  private nextId = 1;
  private lastUtilityKind: PowerupKind | null = null;
  private enableBrawlPowerups = false;

  public reset(seed?: number, enableBrawlPowerups = false): void {
    this.items = [];
    this.nextId = 1;
    this.lastUtilityKind = null;
    this.enableBrawlPowerups = enableBrawlPowerups;
    this.rng = seed !== undefined ? createSeededRng((seed ^ 0x9e3779b9) >>> 0) : Math.random;
    this.nextSpawnX = GAME_CONFIG.powerups.safeStartX;
  }

  public getItems(): PowerupItem[] {
    return this.items;
  }

  public ensureGeneratedAhead(
    targetMaxX: number,
    market: StockMarketGenerator,
    obstacles: readonly Obstacle[]
  ): void {
    while (this.nextSpawnX < targetMaxX) {
      const kind = this.pickNextKind();

      if (kind === 'DIVIDEND') {
        this.spawnCoinArc(this.nextSpawnX, market, obstacles);
      } else {
        this.spawnSinglePowerup(kind, this.nextSpawnX, market, obstacles);
        this.lastUtilityKind = kind;
      }

      const gap =
        GAME_CONFIG.powerups.minGapPx +
        this.rng() * (GAME_CONFIG.powerups.maxGapPx - GAME_CONFIG.powerups.minGapPx);
      this.nextSpawnX += gap;
    }
  }

  public pruneBehind(minKeepX: number): void {
    let removeCount = 0;
    while (removeCount < this.items.length && this.items[removeCount].x < minKeepX) {
      removeCount++;
    }
    if (removeCount > 0) {
      this.items.splice(0, removeCount);
    }
  }

  private pickNextKind(): PowerupKind {
    // 第一批優先讓玩家快速見到護盾、加速或金幣，建立正向樂趣
    if (this.nextId === 1) {
      const r = this.rng();
      return r < 0.45 ? 'DIVIDEND' : r < 0.75 ? 'SHIELD' : 'TURBO';
    }

    const weights: { kind: PowerupKind; weight: number }[] = [
      { kind: 'DIVIDEND', weight: 38 },
      { kind: 'SHIELD', weight: 15 },
      { kind: 'TURBO', weight: 14 },
      { kind: 'QE_EXPAND', weight: 12 },
      { kind: 'MAGNET', weight: 11 },
      { kind: 'SLOW_MO', weight: 10 },
    ];
    if (this.enableBrawlPowerups) {
      weights.push({ kind: 'FUD_BOMB', weight: 14 });
    }

    // 降低連續出現同一種功能道具的機率，保持豐富變化
    let total = 0;
    const adjusted = weights.map((w) => {
      const weight = w.kind === this.lastUtilityKind ? w.weight * 0.35 : w.weight;
      total += weight;
      return { kind: w.kind, weight };
    });

    let roll = this.rng() * total;
    for (const entry of adjusted) {
      roll -= entry.weight;
      if (roll <= 0) return entry.kind;
    }
    return 'DIVIDEND';
  }

  private spawnCoinArc(
    startX: number,
    market: StockMarketGenerator,
    obstacles: readonly Obstacle[]
  ): void {
    const count = 3;
    const spacing = 46;
    const offsetRatio = (this.rng() * 2 - 1) * 0.42;

    for (let i = 0; i < count; i++) {
      const x = startX + i * spacing;
      const sample = market.sampleAt(x);
      const arcLift = Math.sin((i / (count - 1)) * Math.PI) * -14;
      const rawY = sample.centerY + offsetRatio * sample.halfWidth + arcLift;
      const safePos = this.resolveSafePosition(x, rawY, market, obstacles);

      this.items.push({
        id: this.nextId++,
        kind: 'DIVIDEND',
        x: safePos.x,
        y: safePos.y,
        radius: 13,
        bobPhase: this.rng() * Math.PI * 2,
        collected: false,
      });
    }
  }

  private spawnSinglePowerup(
    kind: PowerupKind,
    rawX: number,
    market: StockMarketGenerator,
    obstacles: readonly Obstacle[]
  ): void {
    const sample = market.sampleAt(rawX);
    const offset = (this.rng() * 2 - 1) * sample.halfWidth * 0.44;
    const rawY = sample.centerY + offset;
    const safePos = this.resolveSafePosition(rawX, rawY, market, obstacles);

    this.items.push({
      id: this.nextId++,
      kind,
      x: safePos.x,
      y: safePos.y,
      radius: 17,
      bobPhase: this.rng() * Math.PI * 2,
      collected: false,
    });
  }

  /**
   * 障礙物避讓校驗：確保道具不會生成在雷射閘或黑天鵝地雷的危險區內
   */
  private resolveSafePosition(
    x: number,
    y: number,
    market: StockMarketGenerator,
    obstacles: readonly Obstacle[]
  ): { x: number; y: number } {
    let safeX = x;
    let safeY = y;

    for (let attempt = 0; attempt < 3; attempt++) {
      const sample = market.sampleAt(safeX);
      const margin = 24;
      safeY = Math.max(sample.upperY + margin, Math.min(sample.lowerY - margin, safeY));

      let conflict = false;
      for (let i = 0; i < obstacles.length; i++) {
        const obs = obstacles[i];
        if (Math.abs(obs.x - safeX) > 74) continue;

        if (obs.kind === 'CIRCUIT_BREAKER') {
          const rect = getGateRect(obs);
          const inGateY = safeY >= rect.top - 22 && safeY <= rect.bottom + 22;
          if (inGateY) {
            // 優先把道具移往雷射閘另一側的安全淨空
            safeY =
              obs.side === 'top'
                ? Math.min(sample.lowerY - margin, rect.bottom + 36)
                : Math.max(sample.upperY + margin, rect.top - 36);
            conflict = Math.abs(obs.x - safeX) < 36;
          }
        } else if (obs.kind === 'BEAR_MINE') {
          const dy = Math.abs(safeY - obs.baseY);
          if (dy < obs.patrolAmp + obs.radius + 26) {
            conflict = true;
          }
        }
      }

      if (!conflict) break;
      safeX += 86;
      const nextSample = market.sampleAt(safeX);
      safeY = nextSample.centerY;
    }

    return { x: safeX, y: safeY };
  }
}
