import { createSeededRng } from '../prng';
import type { TrendDirection } from '../types';

export type ShortPortalKind = 'ENTER_SHORT' | 'COVER_SHORT';

export interface ShortPortal {
  id: number;
  kind: ShortPortalKind;
  x: number;
  centerY: number;
  halfHeight: number;
  triggered: boolean;
}

export interface ShortSqueezeRocket {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  radius: number;
  warningSec: number;
}

export interface ShortInvertState {
  enabled: boolean;
  isShortMode: boolean;
  invertBlend: number; // 0 = 正常, 1 = 完全反轉
  marginCallRemainingSec: number;
  marginCallMaxSec: number;
  scoreMultiplier: number;
  portals: ShortPortal[];
  squeezeRocket: ShortSqueezeRocket;
  totalShortSec: number;
  coverCount: number;
  alertText: string | null;
}

export interface ShortInvertUpdateParams {
  dt: number;
  playerX: number;
  playerY: number;
  playerRadius: number;
  rawThrusting: boolean;
  trend: TrendDirection;
  scrollSpeed: number;
  sampleAt: (worldX: number) => { centerY: number; halfWidth: number };
}

export interface ShortInvertUpdateResult {
  enteredShort: boolean;
  coveredShort: boolean;
  marginCallExpired: boolean;
  squeezeHitPlayer: boolean;
  isShortMode: boolean;
  gravitySign: 1 | -1;
  effectiveThrusting: boolean;
  scoreMultiplier: number;
  bonusScore: number;
  floatingText: string | null;
}

const DEFAULT_MARGIN_CALL_SEC = 8.0;

/**
 * 空軍逆襲！反重力「做空鏡像世界」狀態機
 * - 週期生成紫色「融券做空傳送門」與青綠「平倉回補傳送門」
 * - 進入做空後重力與操控反轉（gravitySign = -1），下跌行情變 3x 空軍狂喜倍率
 * - 8 秒 Margin Call 倒數未平倉會召喚「巨型軋空火箭彈」追殺玩家
 */
export class ShortInvertManager {
  private rng: () => number = Math.random;
  private nextPortalId = 1;
  private nextEnterPortalX = 1150;
  private state: ShortInvertState;

  constructor(seed?: number) {
    this.state = this.createInitialState(true);
    if (seed !== undefined) {
      this.rng = createSeededRng((seed ^ 0x27d4eb2d) >>> 0);
    }
  }

  public reset(options?: { seed?: number; enabled?: boolean; firstPortalX?: number }): void {
    const enabled = options?.enabled ?? true;
    this.rng =
      options?.seed !== undefined
        ? createSeededRng((options.seed ^ 0x27d4eb2d) >>> 0)
        : Math.random;
    this.nextPortalId = 1;
    this.nextEnterPortalX = options?.firstPortalX ?? 1150;
    this.state = this.createInitialState(enabled);
  }

  public getState(): Readonly<ShortInvertState> {
    return this.state;
  }

  public isInverted(): boolean {
    return this.state.isShortMode;
  }

  public getGravitySign(): 1 | -1 {
    return this.state.isShortMode ? -1 : 1;
  }

  /**
   * 映射按鍵語意：搭配 gravitySign = -1 時，按住噴射會往下猛衝、放開往天花板浮
   */
  public mapControlInput(rawThrusting: boolean): boolean {
    return rawThrusting;
  }

  public getScoreMultiplier(trend: TrendDirection): number {
    if (!this.state.isShortMode) return 1.0;
    return trend === 'down' ? 3.0 : 1.35;
  }

  /**
   * 強制進入做空模式（方便測試或劇本觸發）
   */
  public forceEnterShort(
    playerX: number,
    sampleAt: (worldX: number) => { centerY: number; halfWidth: number }
  ): void {
    const s = this.state;
    s.isShortMode = true;
    s.marginCallRemainingSec = s.marginCallMaxSec;
    s.squeezeRocket.active = false;
    s.alertText = '🟣 融券做空啟動！重力反轉・暴跌享 3x 分數！';
    this.spawnCoverPortalAhead(playerX + 1650, sampleAt);
  }

  public update(params: ShortInvertUpdateParams): ShortInvertUpdateResult {
    const {
      dt,
      playerX,
      playerY,
      playerRadius,
      rawThrusting,
      trend,
      scrollSpeed,
      sampleAt,
    } = params;

    const s = this.state;
    const res: ShortInvertUpdateResult = {
      enteredShort: false,
      coveredShort: false,
      marginCallExpired: false,
      squeezeHitPlayer: false,
      isShortMode: s.isShortMode,
      gravitySign: s.isShortMode ? -1 : 1,
      effectiveThrusting: this.mapControlInput(rawThrusting),
      scoreMultiplier: this.getScoreMultiplier(trend),
      bonusScore: 0,
      floatingText: null,
    };

    if (!s.enabled) return res;

    // 鏡頭反轉過渡平滑值
    const targetBlend = s.isShortMode ? 1 : 0;
    s.invertBlend += (targetBlend - s.invertBlend) * Math.min(1, dt * 8);

    // 正常模式：確保前方定期生成紫色融券做空傳送門
    if (!s.isShortMode) {
      const hasUpcomingEnter = s.portals.some(
        (p) => p.kind === 'ENTER_SHORT' && !p.triggered && p.x > playerX - 60
      );
      if (!hasUpcomingEnter && playerX + 950 >= this.nextEnterPortalX) {
        const sample = sampleAt(this.nextEnterPortalX);
        s.portals.push({
          id: this.nextPortalId++,
          kind: 'ENTER_SHORT',
          x: this.nextEnterPortalX,
          centerY: sample.centerY,
          halfHeight: Math.max(46, sample.halfWidth * 0.78),
          triggered: false,
        });
        this.nextEnterPortalX += 1650 + Math.floor(this.rng() * 750);
      }
    }

    // 檢測玩家穿過傳送門
    for (const portal of s.portals) {
      if (portal.triggered) continue;
      if (
        Math.abs(playerX - portal.x) <= playerRadius + 18 &&
        Math.abs(playerY - portal.centerY) <= portal.halfHeight + playerRadius * 0.5
      ) {
        portal.triggered = true;
        if (portal.kind === 'ENTER_SHORT' && !s.isShortMode) {
          s.isShortMode = true;
          s.marginCallRemainingSec = s.marginCallMaxSec;
          s.squeezeRocket.active = false;
          s.alertText = '🟣 融券做空世界！重力 180° 反轉・8 秒內快平倉！';
          res.enteredShort = true;
          res.bonusScore += 250;
          res.floatingText = '🟣 融券做空！重力反轉・暴跌 3x 分數！';

          // 在 6.5 秒飛行距離處生成平倉門，讓玩家有充裕時間回補
          const coverDist = Math.max(1200, scrollSpeed * 6.2);
          this.spawnCoverPortalAhead(playerX + coverDist, sampleAt);
        } else if (portal.kind === 'COVER_SHORT' && s.isShortMode) {
          s.isShortMode = false;
          s.marginCallRemainingSec = 0;
          s.squeezeRocket.active = false;
          s.coverCount += 1;
          s.alertText = null;
          res.coveredShort = true;
          res.bonusScore += 600;
          res.floatingText = '✅ 完美平倉回補！+600 獲利了結！';
          this.nextEnterPortalX = Math.max(this.nextEnterPortalX, playerX + 1450);
        }
      }
    }

    // 做空倒數計時 & Margin Call 軋空火箭彈追殺
    if (s.isShortMode) {
      s.totalShortSec += dt;
      if (s.marginCallRemainingSec > 0) {
        s.marginCallRemainingSec = Math.max(0, s.marginCallRemainingSec - dt);
        if (s.marginCallRemainingSec <= 0) {
          res.marginCallExpired = true;
          s.alertText = '🚨 強制回補超時！巨型軋空火箭彈逼近！';
          res.floatingText = '🚀 Margin Call！巨型軋空火箭彈追殺中！';
          const sample = sampleAt(playerX);
          s.squeezeRocket = {
            active: true,
            x: playerX - 240,
            y: sample.centerY + sample.halfWidth * 0.85,
            vy: -120,
            radius: 24,
            warningSec: 0.6,
          };
          // 額外再放一座緊急平倉門給技術神人逃生
          this.spawnCoverPortalAhead(playerX + Math.max(900, scrollSpeed * 3.5), sampleAt);
        }
      }

      if (s.squeezeRocket.active) {
        const rocket = s.squeezeRocket;
        if (rocket.warningSec > 0) {
          rocket.warningSec = Math.max(0, rocket.warningSec - dt);
        }
        // 從左後方往玩家位置急衝並往上推擠
        rocket.x += (scrollSpeed + 145) * dt;
        const dy = playerY - rocket.y;
        rocket.y += dy * Math.min(1, dt * 3.6) - 24 * dt;

        const distX = playerX - rocket.x;
        const distY = playerY - rocket.y;
        const hitR = playerRadius + rocket.radius;
        if (distX * distX + distY * distY <= hitR * hitR) {
          res.squeezeHitPlayer = true;
        }
      }
    }

    // 清理背後過期傳送門
    s.portals = s.portals.filter((p) => p.x > playerX - 320);

    s.scoreMultiplier = this.getScoreMultiplier(trend);
    res.isShortMode = s.isShortMode;
    res.gravitySign = s.isShortMode ? -1 : 1;
    res.scoreMultiplier = s.scoreMultiplier;
    return res;
  }

  private spawnCoverPortalAhead(
    worldX: number,
    sampleAt: (worldX: number) => { centerY: number; halfWidth: number }
  ): void {
    const sample = sampleAt(worldX);
    this.state.portals.push({
      id: this.nextPortalId++,
      kind: 'COVER_SHORT',
      x: worldX,
      centerY: sample.centerY,
      halfHeight: Math.max(54, sample.halfWidth * 0.88),
      triggered: false,
    });
  }

  private createInitialState(enabled: boolean): ShortInvertState {
    return {
      enabled,
      isShortMode: false,
      invertBlend: 0,
      marginCallRemainingSec: 0,
      marginCallMaxSec: DEFAULT_MARGIN_CALL_SEC,
      scoreMultiplier: 1.0,
      portals: [],
      squeezeRocket: {
        active: false,
        x: 0,
        y: 0,
        vy: 0,
        radius: 24,
        warningSec: 0,
      },
      totalShortSec: 0,
      coverCount: 0,
      alertText: null,
    };
  }
}

/**
 * 繪製融券做空傳送門、平倉傳送門、反重力鏡像特效邊框、Margin Call 倒數條與軋空火箭彈
 */
export function drawShortInvertPortals(
  ctx: CanvasRenderingContext2D,
  state: Readonly<ShortInvertState>,
  width: number,
  height: number,
  toSX: (worldX: number) => number,
  toSY: (worldY: number) => number,
  timeSec: number
): void {
  if (!state.enabled) return;

  ctx.save();
  try {
    // 1) 做空反重力世界紫色霓虹邊框與倒數條
    if (state.invertBlend > 0.02) {
      const alpha = state.invertBlend;
      ctx.strokeStyle = `rgba(168, 85, 247, ${0.55 * alpha})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, width - 6, height - 6);

      // 背景淡紫色濾鏡浮水印
      ctx.fillStyle = `rgba(168, 85, 247, ${0.08 * alpha})`;
      ctx.fillRect(0, 0, width, height);

      if (state.isShortMode) {
        const barW = Math.min(280, width * 0.45);
        const barX = (width - barW) / 2;
        const barY = 74;
        const ratio = Math.max(0, Math.min(1, state.marginCallRemainingSec / state.marginCallMaxSec));

        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.beginPath();
        ctx.roundRect(barX - 8, barY - 22, barW + 16, 38, 10);
        ctx.fill();

        ctx.fillStyle = ratio < 0.3 ? '#ff3366' : '#c084fc';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        const timerLabel =
          state.marginCallRemainingSec > 0
            ? `🟣 做空鏡像 3X｜強制回補倒數 ${state.marginCallRemainingSec.toFixed(1)}s`
            : '🚨 強制回補超時！軋空巨彈追擊中！';
        ctx.fillText(timerLabel, width / 2, barY - 7);

        ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.fillRect(barX, barY + 2, barW, 8);
        ctx.fillStyle = ratio < 0.3 ? '#ff3366' : '#a855f7';
        ctx.fillRect(barX, barY + 2, barW * ratio, 8);
      }
    }

    // 2) 傳送門
    for (const portal of state.portals) {
      if (portal.triggered) continue;
      const sx = toSX(portal.x);
      if (sx < -60 || sx > width + 60) continue;
      const sy = toSY(portal.centerY);
      const isEnter = portal.kind === 'ENTER_SHORT';
      const mainColor = isEnter ? '#a855f7' : '#2dd4bf';
      const glowColor = isEnter ? 'rgba(168, 85, 247, 0.35)' : 'rgba(45, 212, 191, 0.35)';

      ctx.save();
      ctx.translate(sx, sy);

      // 旋渦光環
      const rx = 16 + Math.sin(timeSec * 6 + portal.id) * 3;
      const ry = portal.halfHeight;
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx + 8, ry + 6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = mainColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 頂部標籤
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isEnter ? '🟣 融券做空' : '🟢 平倉回補', 0, -ry - 12);
      ctx.restore();
    }

    // 3) 巨型軋空火箭彈
    if (state.squeezeRocket.active) {
      const rx = toSX(state.squeezeRocket.x);
      const ry = toSY(state.squeezeRocket.y);
      ctx.save();
      ctx.translate(rx, ry);

      // 噴火尾焰
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.moveTo(-24, -10);
      ctx.lineTo(-48 - Math.sin(timeSec * 30) * 10, 0);
      ctx.lineTo(-24, 10);
      ctx.closePath();
      ctx.fill();

      // 彈體
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('軋空彈', 0, 0);
      ctx.restore();
    }
  } finally {
    ctx.restore();
  }
}
