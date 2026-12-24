import { DIFFICULTY_PRESETS, GAME_CONFIG } from './config';
import type { StockMarketGenerator } from './marketGenerator';
import { createSeededRng } from './prng';
import type { DifficultyId, Obstacle } from './types';

/**
 * 計算空頭黑天鵝地雷在當前經過時間下的即時世界 Y 座標
 */
export function getMineCurrentY(obs: Obstacle, elapsedSec: number): number {
  if (obs.patrolAmp <= 0) return obs.baseY;
  return obs.baseY + Math.sin(elapsedSec * obs.patrolSpeed + obs.patrolPhase) * obs.patrolAmp;
}

/**
 * 取得熔斷雷射閘的軸對齊碰撞矩形（世界座標）
 */
export function getGateRect(obs: Obstacle): {
  left: number;
  right: number;
  top: number;
  bottom: number;
} {
  const halfW = obs.width * 0.5;
  if (obs.side === 'top') {
    return {
      left: obs.x - halfW,
      right: obs.x + halfW,
      top: obs.anchorY - 6, // 稍微埋入通道外緣避免視覺裂縫
      bottom: obs.anchorY + obs.length,
    };
  }
  return {
    left: obs.x - halfW,
    right: obs.x + halfW,
    top: obs.anchorY - obs.length,
    bottom: obs.anchorY + 6,
  };
}

/**
 * 華爾街極限難度專屬金融障礙物生成器
 * - 僅在 enableObstacles === true（wallstreet 難度）生成
 * - 使用確定性種子（seed）生成，確保多人連線雙方看到 100% 同步的障礙物
 * - 每個障礙物皆經過安全淨空校驗，絕不生成無法通關的死路
 */
export class ObstacleGenerator {
  private obstacles: Obstacle[] = [];
  private enabled = false;
  private rng: () => number = Math.random;
  private nextSpawnX: number = GAME_CONFIG.obstacleSafeStartX;
  private nextId = 1;
  private lastGateSide: 'top' | 'bottom' = 'top';

  public reset(difficulty: DifficultyId, seed?: number): void {
    this.enabled = DIFFICULTY_PRESETS[difficulty].enableObstacles;
    this.obstacles = [];
    this.nextId = 1;
    // 以不同位移派生障礙物亂數流，避免與股票主折線完全同相
    this.rng = seed !== undefined ? createSeededRng((seed ^ 0x5f3759df) >>> 0) : Math.random;
    this.nextSpawnX = GAME_CONFIG.obstacleSafeStartX;
    this.lastGateSide = this.rng() < 0.5 ? 'top' : 'bottom';
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getObstacles(): readonly Obstacle[] {
    return this.obstacles;
  }

  /**
   * 護盾免死或槓桿無敵衝刺撞碎指定障礙物時將其移除
   */
  public removeObstacleById(id: number): boolean {
    const idx = this.obstacles.findIndex((o) => o.id === id);
    if (idx === -1) return false;
    this.obstacles.splice(idx, 1);
    return true;
  }

  public ensureGeneratedAhead(
    targetMaxX: number,
    market: StockMarketGenerator,
    elapsedSec: number
  ): void {
    if (!this.enabled) return;

    while (this.nextSpawnX < targetMaxX) {
      this.spawnAt(this.nextSpawnX, market);

      // 隨生存時間緩慢縮短障礙物間距，但不低於安全下限
      const ramp = Math.min(1, elapsedSec / 75);
      const minGap =
        GAME_CONFIG.obstacleStartGapMinPx -
        (GAME_CONFIG.obstacleStartGapMinPx - GAME_CONFIG.obstacleMinGapPx) * ramp;
      const maxGap =
        GAME_CONFIG.obstacleStartGapMaxPx -
        (GAME_CONFIG.obstacleStartGapMaxPx - (GAME_CONFIG.obstacleMinGapPx + 130)) * ramp;

      this.nextSpawnX += minGap + this.rng() * Math.max(40, maxGap - minGap);
    }
  }

  public pruneBehind(minKeepX: number): void {
    let removeCount = 0;
    while (
      removeCount < this.obstacles.length &&
      this.obstacles[removeCount].x < minKeepX
    ) {
      removeCount++;
    }
    if (removeCount > 0) {
      this.obstacles.splice(0, removeCount);
    }
  }

  private spawnAt(x: number, market: StockMarketGenerator): void {
    const sample = market.sampleAt(x);
    const totalHeight = sample.halfWidth * 2;

    // 50% 機率生成「熔斷雷射閘」，50% 生成「空頭黑天鵝地雷」
    const isGate = this.rng() < 0.52;

    if (isGate) {
      // 交替偏好避免連續太多同側，讓走位更有高低節奏感
      const side: 'top' | 'bottom' =
        this.rng() < 0.68 ? (this.lastGateSide === 'top' ? 'bottom' : 'top') : this.lastGateSide;
      this.lastGateSide = side;

      // 嚴格保留安全淨空縫隙（至少 76px 或通道 56% 以上）
      const maxSafeLength = Math.max(
        26,
        totalHeight - GAME_CONFIG.obstacleMinClearancePx
      );
      const desiredLength = totalHeight * (0.34 + this.rng() * 0.1);
      const length = Math.min(maxSafeLength, desiredLength);

      this.obstacles.push({
        id: this.nextId++,
        kind: 'CIRCUIT_BREAKER',
        x,
        side,
        width: GAME_CONFIG.obstacleGateWidthPx,
        length,
        anchorY: side === 'top' ? sample.upperY : sample.lowerY,
        baseY: sample.centerY,
        radius: 0,
        hitboxRadius: 0,
        patrolAmp: 0,
        patrolSpeed: 0,
        patrolPhase: 0,
      });
      return;
    }

    // 空頭黑天鵝地雷：懸浮於通道內，部分具備緩慢上下巡航
    const willPatrol = this.rng() < 0.6;
    const maxOffset = sample.halfWidth * 0.36;
    const offset = (this.rng() * 2 - 1) * maxOffset;
    const baseY = sample.centerY + offset;

    // 巡航振幅嚴格限制在通道安全內圈，上下永遠留有可閃避空間
    const maxAmp = Math.max(0, sample.halfWidth * 0.42 - Math.abs(offset));
    const patrolAmp = willPatrol ? Math.min(maxAmp, 14 + this.rng() * 20) : 0;

    this.obstacles.push({
      id: this.nextId++,
      kind: 'BEAR_MINE',
      x,
      width: 0,
      length: 0,
      anchorY: sample.centerY,
      baseY,
      radius: GAME_CONFIG.obstacleMineRadiusPx,
      hitboxRadius: GAME_CONFIG.obstacleMineHitboxPx,
      patrolAmp,
      patrolSpeed: 1.7 + this.rng() * 1.4,
      patrolPhase: this.rng() * Math.PI * 2,
    });
  }
}
