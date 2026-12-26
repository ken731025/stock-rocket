import { DIFFICULTY_PRESETS, GAME_CONFIG } from './config';
import { createSeededRng } from './prng';
import { SCENARIO_MAP, getScenarioPhaseAt, type HistoricalScenario } from './scenarios';
import type {
  DifficultyId,
  DifficultyPreset,
  MarketEventType,
  ScenarioId,
  TrackPoint,
  TrackSample,
  TrendDirection,
} from './types';
import type { LiveTickerFeed } from './v3/liveTickerTrack';
import { sampleCustomChartSlope, type CustomChartCurve } from './v3/snapChartTrack';

export interface GeneratorOptions {
  difficulty?: DifficultyId;
  rng?: () => number;
  seed?: number;
  scenarioId?: ScenarioId | null;
  liveFeed?: LiveTickerFeed | null;
  customChart?: CustomChartCurve | null;
}

/**
 * 計算在給定捲動速度下，火箭物理可通關的上下最大斜率 (dy / dx)
 * 注意：Canvas Y 軸向下為正，因此上漲 (up) 對應負斜率，下跌 (down) 對應正斜率
 */
export function getFeasibleSlopeBounds(scrollSpeed: number): {
  minUpSlope: number;
  maxDownSlope: number;
} {
  const safeSpeed = Math.max(120, scrollSpeed);
  const ratio = GAME_CONFIG.maxFeasibleSlopeRatio;
  return {
    minUpSlope: -(ratio * GAME_CONFIG.maxUpSpeed) / safeSpeed,
    maxDownSlope: (ratio * GAME_CONFIG.maxFallSpeed) / safeSpeed,
  };
}

export class StockMarketGenerator {
  private points: TrackPoint[] = [];
  private preset: DifficultyPreset;
  private rng: () => number;

  private currentEvent: MarketEventType = 'NORMAL';
  private eventSegmentsLeft = 24;
  private currentSlope = 0;
  private targetSlope = 0;
  private slopeHoldSegments = 0;
  private whipsawSign = 1;
  private currentHalfWidth: number;
  private estimatedScrollSpeed: number;
  private activeScenario: HistoricalScenario | null = null;
  private liveFeed: LiveTickerFeed | null = null;
  private customChart: CustomChartCurve | null = null;
  private customChartSpanPx = 9600;
  private overrideEvent: MarketEventType | null = null;
  private overrideSegmentsLeft = 0;

  constructor(options: GeneratorOptions = {}) {
    this.preset = DIFFICULTY_PRESETS[options.difficulty ?? 'trader'];
    this.rng =
      options.rng ?? (options.seed !== undefined ? createSeededRng(options.seed) : Math.random);
    this.currentHalfWidth = this.preset.startHalfWidth;
    this.estimatedScrollSpeed = this.preset.baseScrollSpeed;
    this.liveFeed = options.liveFeed ?? null;
    this.customChart = options.customChart ?? null;
    this.reset(options.difficulty ?? 'trader', options.seed, options.scenarioId ?? null);
  }

  public setLiveTickerFeed(feed: LiveTickerFeed | null): void {
    this.liveFeed = feed;
    if (feed) {
      this.customChart = null;
    }
  }

  public setCustomChart(curve: CustomChartCurve | null, spanPx = 9600): void {
    this.customChart = curve;
    this.customChartSpanPx = Math.max(2400, spanPx);
    if (curve) {
      this.liveFeed = null;
    }
  }

  /**
   * 由財經對講機 Squawk Box 或盤中內鬼破壞注入強制事件波段
   */
  public injectEventOverride(eventType: MarketEventType, durationSegments = 14): void {
    this.overrideEvent = eventType;
    this.overrideSegmentsLeft = Math.max(2, Math.round(durationSegments));
    this.currentEvent = eventType;
    this.slopeHoldSegments = 0;
  }

  public reset(
    difficulty: DifficultyId = this.preset.id,
    seed?: number,
    scenarioId: ScenarioId | null = null,
    externalSource?: {
      liveFeed?: LiveTickerFeed | null;
      customChart?: CustomChartCurve | null;
    }
  ): void {
    this.preset = DIFFICULTY_PRESETS[difficulty];
    this.activeScenario = scenarioId ? SCENARIO_MAP[scenarioId] ?? null : null;
    if (externalSource !== undefined) {
      this.liveFeed = externalSource.liveFeed ?? null;
      this.customChart = externalSource.customChart ?? null;
    } else if (scenarioId !== null) {
      this.liveFeed = null;
      this.customChart = null;
    }
    if (seed !== undefined) {
      this.rng = createSeededRng(seed);
    }
    this.points = [];
    this.currentEvent = 'NORMAL';
    this.eventSegmentsLeft = 26;
    this.overrideEvent = null;
    this.overrideSegmentsLeft = 0;
    this.currentSlope = 0;
    this.targetSlope = 0;
    this.slopeHoldSegments = 0;
    this.whipsawSign = 1;
    this.currentHalfWidth = this.preset.startHalfWidth;
    this.estimatedScrollSpeed = this.preset.baseScrollSpeed;

    // 從負 X 起始，確保開局角色左側畫面已有漂亮完整的軌道
    const startX = -GAME_CONFIG.segmentDx * 22;
    this.points.push({
      x: startX,
      y: 0,
      price: GAME_CONFIG.startPrice,
      halfWidth: this.preset.startHalfWidth,
      trend: 'up',
      eventType: 'NORMAL',
      volume: 0.35,
    });

    this.ensureGeneratedAhead(2200, this.preset.baseScrollSpeed, 0);
  }

  public getPoints(): readonly TrackPoint[] {
    return this.points;
  }

  /**
   * 預先往右側生成足夠的股票折線節點，並回收已移出畫面左側的舊節點
   */
  public ensureGeneratedAhead(
    targetMaxX: number,
    scrollSpeed: number,
    elapsedSec: number
  ): void {
    this.estimatedScrollSpeed = scrollSpeed;
    while (this.points.length === 0 || this.points[this.points.length - 1].x < targetMaxX) {
      this.appendNextPoint(scrollSpeed, elapsedSec);
    }
  }

  public pruneBehind(minKeepX: number): void {
    let removeCount = 0;
    while (
      removeCount < this.points.length - 4 &&
      this.points[removeCount + 1].x < minKeepX
    ) {
      removeCount++;
    }
    if (removeCount > 0) {
      this.points.splice(0, removeCount);
    }
  }

  /**
   * 根據世界 X 座標線性插值取得該處的通道邊界、股價與趨勢
   */
  public sampleAt(x: number): TrackSample {
    const pts = this.points;
    if (pts.length === 0) {
      return {
        x,
        centerY: 0,
        upperY: -this.preset.startHalfWidth,
        lowerY: this.preset.startHalfWidth,
        halfWidth: this.preset.startHalfWidth,
        price: GAME_CONFIG.startPrice,
        trend: 'up',
        eventType: 'NORMAL',
        slope: 0,
      };
    }

    if (x <= pts[0].x) {
      const p = pts[0];
      return {
        x,
        centerY: p.y,
        upperY: p.y - p.halfWidth,
        lowerY: p.y + p.halfWidth,
        halfWidth: p.halfWidth,
        price: p.price,
        trend: p.trend,
        eventType: p.eventType,
        slope: 0,
      };
    }

    const last = pts[pts.length - 1];
    if (x >= last.x) {
      return {
        x,
        centerY: last.y,
        upperY: last.y - last.halfWidth,
        lowerY: last.y + last.halfWidth,
        halfWidth: last.halfWidth,
        price: last.price,
        trend: last.trend,
        eventType: last.eventType,
        slope: 0,
      };
    }

    // 二分搜尋找到包含 x 的折線段 [pts[lo], pts[lo+1]]
    let lo = 0;
    let hi = pts.length - 2;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (x < pts[mid].x) {
        hi = mid - 1;
      } else if (x > pts[mid + 1].x) {
        lo = mid + 1;
      } else {
        lo = mid;
        break;
      }
    }

    const a = pts[lo];
    const b = pts[lo + 1];
    const span = Math.max(0.0001, b.x - a.x);
    const t = Math.max(0, Math.min(1, (x - a.x) / span));

    const centerY = a.y + (b.y - a.y) * t;
    const halfWidth = a.halfWidth + (b.halfWidth - a.halfWidth) * t;
    const price = a.price + (b.price - a.price) * t;
    const slope = (b.y - a.y) / span;

    return {
      x,
      centerY,
      upperY: centerY - halfWidth,
      lowerY: centerY + halfWidth,
      halfWidth,
      price,
      trend: b.trend,
      eventType: b.eventType,
      slope,
    };
  }

  private appendNextPoint(scrollSpeed: number, elapsedSec: number): void {
    const prev = this.points[this.points.length - 1];
    const dx = GAME_CONFIG.segmentDx;
    const nextX = prev.x + dx;

    const baseHalfWidth = Math.max(
      this.preset.minHalfWidth,
      this.preset.startHalfWidth - elapsedSec * this.preset.widthShrinkPerSec
    );

    // 開局跑道段（x <= launchRunwayDistance）：保持水平微幅波動，方便玩家起飛適應
    if (nextX <= GAME_CONFIG.launchRunwayDistance) {
      const gentleSlope =
        nextX <= 120
          ? 0
          : Math.sin(nextX * 0.012) * 0.12 - 0.04;
      const dy = gentleSlope * dx;
      const nextY = prev.y + dy;
      const nextPrice = this.yToPrice(nextY);
      const trend: TrendDirection = dy <= 0 ? 'up' : 'down';

      this.currentSlope = gentleSlope;
      this.currentHalfWidth = baseHalfWidth;

      this.points.push({
        x: nextX,
        y: nextY,
        price: nextPrice,
        halfWidth: baseHalfWidth,
        trend,
        eventType: 'NORMAL',
        volume: 0.25 + this.rng() * 0.2,
      });
      return;
    }

    const { minUpSlope, maxDownSlope } = getFeasibleSlopeBounds(
      Math.max(scrollSpeed, this.estimatedScrollSpeed)
    );

    const scenarioPhase = this.activeScenario
      ? getScenarioPhaseAt(this.activeScenario, nextX)
      : null;

    if (this.overrideSegmentsLeft > 0 && this.overrideEvent) {
      // 財經對講機或盤中內鬼破壞注入強制波段
      this.currentEvent = this.overrideEvent;
      this.overrideSegmentsLeft--;
      if (this.overrideSegmentsLeft <= 0) {
        this.overrideEvent = null;
      }
      this.slopeHoldSegments--;
      if (this.slopeHoldSegments <= 0) {
        this.pickTargetSlope(minUpSlope, maxDownSlope, prev.price);
      }
    } else if (this.liveFeed) {
      // #13 實盤天梯：將即時行情斜率正規化映射到火箭物理可通關範圍
      const rawLiveSlope = this.liveFeed.getNextTrackSlope();
      const clampedRatio = Math.max(-0.92, Math.min(0.92, rawLiveSlope));
      this.targetSlope =
        clampedRatio < 0
          ? minUpSlope * Math.abs(clampedRatio)
          : maxDownSlope * clampedRatio;
      this.currentEvent =
        clampedRatio < -0.52
          ? 'BULL_RUN'
          : clampedRatio > 0.52
            ? 'FLASH_CRASH'
            : Math.abs(clampedRatio) < 0.14
              ? 'SQUEEZE'
              : 'NORMAL';
    } else if (this.customChart) {
      // #14 套牢照妖鏡：依玩家截圖／手繪曲線採樣安全可通關斜率
      const progress01 = Math.max(
        0,
        ((nextX - GAME_CONFIG.launchRunwayDistance) / this.customChartSpanPx) % 1
      );
      const rawChartSlope = sampleCustomChartSlope(this.customChart, progress01, 0.9);
      this.targetSlope =
        rawChartSlope < 0
          ? minUpSlope * Math.min(0.92, Math.abs(rawChartSlope))
          : maxDownSlope * Math.min(0.92, rawChartSlope);
      this.currentEvent =
        rawChartSlope < -0.45
          ? 'BULL_RUN'
          : rawChartSlope > 0.45
            ? 'FLASH_CRASH'
            : 'NORMAL';
    } else if (scenarioPhase) {
      // 真實金融史名場面劇本波段驅動
      this.currentEvent = scenarioPhase.eventType;
      this.slopeHoldSegments--;
      if (this.slopeHoldSegments <= 0) {
        if (scenarioPhase.eventType === 'WHIPSAW') {
          this.whipsawSign = -this.whipsawSign;
          const mag = 0.56 + this.rng() * 0.28;
          this.targetSlope =
            this.whipsawSign < 0 ? minUpSlope * mag : maxDownSlope * mag;
          this.slopeHoldSegments = 4 + Math.floor(this.rng() * 3);
        } else {
          const bias = scenarioPhase.slopeBias;
          const jitter = (this.rng() - 0.5) * 0.25;
          const desired = bias + jitter;
          this.targetSlope =
            desired < 0
              ? minUpSlope * Math.min(0.92, Math.abs(desired))
              : maxDownSlope * Math.min(0.92, desired);
          this.slopeHoldSegments = 4 + Math.floor(this.rng() * 4);
        }
      }
    } else {
      // 切換市場事件狀態機
      this.eventSegmentsLeft--;
      if (this.eventSegmentsLeft <= 0) {
        this.pickNextMarketEvent(prev.price);
      }

      // 依照當前市場事件決定目標斜率
      this.slopeHoldSegments--;
      if (this.slopeHoldSegments <= 0) {
        this.pickTargetSlope(minUpSlope, maxDownSlope, prev.price);
      }
    }

    // 軟底價護盤保護：避免股價跌到接近 0，觸底時自動轉多頭反彈
    if (prev.price <= GAME_CONFIG.minSafePrice) {
      this.targetSlope = minUpSlope * (0.55 + this.rng() * 0.3);
      this.currentEvent = 'BULL_RUN';
      this.eventSegmentsLeft = Math.max(this.eventSegmentsLeft, 18);
    }

    // 平滑過渡斜率，避免單點出現物理轉不過來的銳角突變
    const responsiveness = this.currentEvent === 'WHIPSAW' ? 0.56 : 0.34;
    const microJitter =
      (this.rng() - 0.5) * 0.16 * this.preset.volatilityScale;
    let nextSlope =
      this.currentSlope + (this.targetSlope - this.currentSlope) * responsiveness + microJitter;

    // 最後進行絕對的物理可通關斜率夾緊
    nextSlope = Math.max(minUpSlope, Math.min(maxDownSlope, nextSlope));
    this.currentSlope = nextSlope;

    const dy = nextSlope * dx;
    const nextY = prev.y + dy;
    const nextPrice = this.yToPrice(nextY);

    // 計算通道半寬（布林收斂時平滑縮窄，否則平滑恢復基礎寬度）
    const targetHalfWidth =
      this.currentEvent === 'SQUEEZE'
        ? Math.max(GAME_CONFIG.absoluteMinHalfWidth, baseHalfWidth * 0.8)
        : baseHalfWidth;
    this.currentHalfWidth += (targetHalfWidth - this.currentHalfWidth) * 0.14;

    // 嚴格對應使用者規則：往上延伸為綠 (up)，往下延伸為紅 (down)
    const trend: TrendDirection = dy <= 0 ? 'up' : 'down';

    // 根據斜率強度模擬成交量柱高度
    const slopeIntensity = Math.min(1, Math.abs(nextSlope) / Math.max(0.25, maxDownSlope));
    const volume = Math.min(1, 0.22 + slopeIntensity * 0.65 + this.rng() * 0.2);

    this.points.push({
      x: nextX,
      y: nextY,
      price: nextPrice,
      halfWidth: this.currentHalfWidth,
      trend,
      eventType: this.currentEvent,
      volume,
    });
  }

  private pickNextMarketEvent(currentPrice: number): void {
    // 特殊事件結束後，通常回到短暫 NORMAL 喘息，或直接銜接下一個事件
    if (this.currentEvent !== 'NORMAL' && this.rng() < 0.42) {
      this.currentEvent = 'NORMAL';
      this.eventSegmentsLeft = 18 + Math.floor(this.rng() * 14);
      this.slopeHoldSegments = 0;
      return;
    }

    const roll = this.rng();
    // 若股價已經偏低，提高牛市反彈權重
    if (currentPrice < 40 && roll < 0.55) {
      this.currentEvent = 'BULL_RUN';
      this.eventSegmentsLeft = 24 + Math.floor(this.rng() * 18);
    } else if (roll < 0.30) {
      this.currentEvent = 'BULL_RUN';
      this.eventSegmentsLeft = 22 + Math.floor(this.rng() * 18);
    } else if (roll < 0.58) {
      this.currentEvent = 'FLASH_CRASH';
      this.eventSegmentsLeft = 20 + Math.floor(this.rng() * 16);
    } else if (roll < 0.80) {
      this.currentEvent = 'WHIPSAW';
      this.eventSegmentsLeft = 24 + Math.floor(this.rng() * 16);
    } else {
      this.currentEvent = 'SQUEEZE';
      this.eventSegmentsLeft = 22 + Math.floor(this.rng() * 14);
    }

    this.slopeHoldSegments = 0;
  }

  private pickTargetSlope(minUpSlope: number, maxDownSlope: number, currentPrice: number): void {
    const vol = this.preset.volatilityScale;

    switch (this.currentEvent) {
      case 'BULL_RUN': {
        // 絕大多數段往右上延伸，偶爾夾帶短暫小回檔讓走勢像真實多頭
        const pullback = this.rng() < 0.2;
        if (pullback) {
          this.targetSlope = maxDownSlope * (0.2 + this.rng() * 0.25);
          this.slopeHoldSegments = 2 + Math.floor(this.rng() * 2);
        } else {
          this.targetSlope = minUpSlope * Math.min(0.95, (0.52 + this.rng() * 0.4) * vol);
          this.slopeHoldSegments = 5 + Math.floor(this.rng() * 6);
        }
        break;
      }

      case 'FLASH_CRASH': {
        // 連續紅色急墜，偶爾出現死貓跳短反彈
        const bounce = this.rng() < 0.18 || currentPrice < GAME_CONFIG.minSafePrice + 8;
        if (bounce) {
          this.targetSlope = minUpSlope * (0.22 + this.rng() * 0.25);
          this.slopeHoldSegments = 2 + Math.floor(this.rng() * 2);
        } else {
          this.targetSlope = maxDownSlope * Math.min(0.95, (0.52 + this.rng() * 0.4) * vol);
          this.slopeHoldSegments = 5 + Math.floor(this.rng() * 6);
        }
        break;
      }

      case 'WHIPSAW': {
        // 高頻正負交替鋸齒震盪
        this.whipsawSign = -this.whipsawSign;
        if (this.whipsawSign < 0) {
          this.targetSlope = minUpSlope * Math.min(0.92, (0.48 + this.rng() * 0.36) * vol);
        } else {
          this.targetSlope = maxDownSlope * Math.min(0.92, (0.48 + this.rng() * 0.36) * vol);
        }
        this.slopeHoldSegments = 4 + Math.floor(this.rng() * 4);
        break;
      }

      case 'SQUEEZE': {
        // 布林收斂：斜率較平緩，專注精細控高
        const dir = this.rng() < 0.5 ? -1 : 1;
        const limit = dir < 0 ? Math.abs(minUpSlope) : maxDownSlope;
        this.targetSlope = dir * limit * (0.14 + this.rng() * 0.26);
        this.slopeHoldSegments = 5 + Math.floor(this.rng() * 5);
        break;
      }

      case 'NORMAL':
      default: {
        // 盤整自然漲跌波段
        const goUp = this.rng() < 0.52;
        if (goUp) {
          this.targetSlope = minUpSlope * Math.min(0.75, (0.2 + this.rng() * 0.42) * vol);
        } else {
          this.targetSlope = maxDownSlope * Math.min(0.75, (0.2 + this.rng() * 0.42) * vol);
        }
        this.slopeHoldSegments = 4 + Math.floor(this.rng() * 6);
        break;
      }
    }
  }

  private yToPrice(y: number): number {
    // y 減少 = 股價上漲
    const raw = GAME_CONFIG.startPrice - y / GAME_CONFIG.pixelsPerDollar;
    return Math.max(1.0, Math.round(raw * 100) / 100);
  }
}
