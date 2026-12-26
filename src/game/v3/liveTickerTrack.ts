export type LiveTickerSymbol = 'BTCUSDT' | 'ETHUSDT' | 'SOLUSDT' | 'NVDA' | 'TSM2330';

export type LiveConnectionStatus = 'IDLE' | 'CONNECTING' | 'LIVE' | 'SIMULATED';

export interface LiveTickerMeta {
  symbol: LiveTickerSymbol;
  displayName: string;
  shortLabel: string;
  icon: string;
  basePrice: number;
  /** 若為 null 表示使用高擬真實盤模擬推演（如美台股盤後/無公開免費免 Key WS） */
  binanceStream: string | null;
  /** 價格變動轉換為斜率的靈敏度倍率 */
  slopeSensitivity: number;
  /** 模擬模式單秒波動率 */
  simVolatility: number;
  description: string;
}

export interface LiveTickerSnapshot {
  symbol: LiveTickerSymbol;
  displayName: string;
  icon: string;
  status: LiveConnectionStatus;
  price: number;
  referencePrice: number;
  changePct: number;
  normalizedSlope: number;
  volumeRatio: number;
  lastUpdateMs: number;
  tickCount: number;
  recentPrices: number[];
}

export interface WebSocketLike {
  readyState: number;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: string }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onclose: ((ev: unknown) => void) | null;
  close(): void;
}

export interface LiveTickerFeedOptions {
  symbol?: LiveTickerSymbol;
  connectTimeoutMs?: number;
  maxAbsSlope?: number;
  wsFactory?: (url: string) => WebSocketLike;
  rng?: () => number;
}

export const MAX_SAFE_LIVE_SLOPE = 0.85;

export const LIVE_TICKER_CATALOG: readonly LiveTickerMeta[] = [
  {
    symbol: 'BTCUSDT',
    displayName: '比特幣 BTC/USDT',
    shortLabel: 'BTC 實盤',
    icon: '₿',
    basePrice: 92500,
    binanceStream: 'btcusdt',
    slopeSensitivity: 18,
    simVolatility: 0.0022,
    description: '直連 Binance 即時成交串流，感受全球加密貨幣毫秒級波動！',
  },
  {
    symbol: 'ETHUSDT',
    displayName: '以太幣 ETH/USDT',
    shortLabel: 'ETH 實盤',
    icon: 'Ξ',
    basePrice: 3180,
    binanceStream: 'ethusdt',
    slopeSensitivity: 16,
    simVolatility: 0.0028,
    description: '直連 Binance 即時成交串流，插針洗盤考驗極致控油門！',
  },
  {
    symbol: 'SOLUSDT',
    displayName: 'Solana SOL/USDT',
    shortLabel: 'SOL 實盤',
    icon: '◎',
    basePrice: 188,
    binanceStream: 'solusdt',
    slopeSensitivity: 14,
    simVolatility: 0.0038,
    description: '高 Beta 公鏈狂飆雲霄飛車，實盤心跳直衝極限！',
  },
  {
    symbol: 'NVDA',
    displayName: '輝達 NVDA',
    shortLabel: 'NVDA 波動',
    icon: '🤖',
    basePrice: 142.5,
    binanceStream: null,
    slopeSensitivity: 15,
    simVolatility: 0.0032,
    description: 'AI 算力霸主高擬真實盤波段，主升段與獲利了結輪番上陣！',
  },
  {
    symbol: 'TSM2330',
    displayName: '台積電 2330',
    shortLabel: '2330 護國神山',
    icon: '🏭',
    basePrice: 1085,
    binanceStream: null,
    slopeSensitivity: 20,
    simVolatility: 0.002,
    description: '護國神山高擬真盤中節奏，外資拉抬與法說會急震一次體驗！',
  },
] as const;

export const LIVE_TICKER_MAP: Readonly<Record<LiveTickerSymbol, LiveTickerMeta>> =
  LIVE_TICKER_CATALOG.reduce(
    (acc, item) => {
      acc[item.symbol] = item;
      return acc;
    },
    {} as Record<LiveTickerSymbol, LiveTickerMeta>
  );

/**
 * 將滾動漲跌幅百分比安全映射為 Canvas Y 軸可通關斜率（-maxAbsSlope ~ +maxAbsSlope）。
 * 注意：Canvas Y 軸向下為正，因此上漲 (returnPct > 0) 對應負斜率，下跌對應正斜率。
 */
export function normalizeReturnToSlope(
  returnPct: number,
  sensitivity = 16,
  maxAbsSlope = MAX_SAFE_LIVE_SLOPE
): number {
  if (!Number.isFinite(returnPct)) return 0;
  const safeMax = Math.max(0.1, Math.min(MAX_SAFE_LIVE_SLOPE, Math.abs(maxAbsSlope)));
  const scaled = Math.tanh((returnPct / 100) * sensitivity * 25);
  const slope = -scaled * safeMax;
  return Math.max(-safeMax, Math.min(safeMax, slope));
}

export function buildBinanceAggTradeUrl(streamName: string): string {
  return `wss://stream.binance.com:9443/ws/${streamName.toLowerCase()}@aggTrade`;
}

export class LiveTickerFeed {
  private meta: LiveTickerMeta;
  private status: LiveConnectionStatus = 'IDLE';
  private ws: WebSocketLike | null = null;
  private connectTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private readonly connectTimeoutMs: number;
  private readonly maxAbsSlope: number;
  private readonly wsFactory: ((url: string) => WebSocketLike) | null;
  private readonly rng: () => number;

  private price: number;
  private referencePrice: number;
  private normalizedSlope = 0;
  private volumeRatio = 0.35;
  private lastUpdateMs = 0;
  private tickCount = 0;
  private recentPrices: number[] = [];

  // 模擬實盤高擬真狀態（含趨勢動量與偶發跳空插針）
  private simDrift = 0;
  private simAccumSec = 0;
  private readonly listeners = new Set<(snap: LiveTickerSnapshot) => void>();

  constructor(options: LiveTickerFeedOptions = {}) {
    this.meta = LIVE_TICKER_MAP[options.symbol ?? 'BTCUSDT'];
    this.connectTimeoutMs = Math.max(500, options.connectTimeoutMs ?? 4500);
    this.maxAbsSlope = Math.min(MAX_SAFE_LIVE_SLOPE, Math.max(0.2, options.maxAbsSlope ?? MAX_SAFE_LIVE_SLOPE));
    this.wsFactory = options.wsFactory ?? null;
    this.rng = options.rng ?? Math.random;
    this.price = this.meta.basePrice;
    this.referencePrice = this.meta.basePrice;
    this.recentPrices = [this.meta.basePrice];
  }

  public connect(symbol: LiveTickerSymbol = this.meta.symbol): void {
    this.disconnect();
    this.meta = LIVE_TICKER_MAP[symbol] ?? LIVE_TICKER_CATALOG[0];
    this.price = this.meta.basePrice;
    this.referencePrice = this.meta.basePrice;
    this.normalizedSlope = 0;
    this.volumeRatio = 0.35;
    this.tickCount = 0;
    this.recentPrices = [this.meta.basePrice];
    this.simDrift = 0;
    this.simAccumSec = 0;
    this.lastUpdateMs = Date.now();

    if (!this.meta.binanceStream) {
      this.enterSimulatedMode();
      return;
    }

    const factory =
      this.wsFactory ??
      (typeof WebSocket !== 'undefined'
        ? (url: string) => new WebSocket(url) as unknown as WebSocketLike
        : null);

    if (!factory) {
      this.enterSimulatedMode();
      return;
    }

    this.status = 'CONNECTING';
    this.emit();

    const url = buildBinanceAggTradeUrl(this.meta.binanceStream);
    this.connectTimeoutId = setTimeout(() => {
      if (this.status === 'CONNECTING') {
        this.closeSocketOnly();
        this.enterSimulatedMode();
      }
    }, this.connectTimeoutMs);

    try {
      const sock = factory(url);
      this.ws = sock;

      sock.onopen = () => {
        if (this.ws !== sock) return;
        this.clearConnectTimer();
        this.status = 'LIVE';
        this.lastUpdateMs = Date.now();
        this.emit();
      };

      sock.onmessage = (ev) => {
        if (this.ws !== sock) return;
        this.handleBinanceMessage(ev.data);
      };

      sock.onerror = () => {
        if (this.ws !== sock) return;
        this.closeSocketOnly();
        this.enterSimulatedMode();
      };

      sock.onclose = () => {
        if (this.ws !== sock) return;
        this.ws = null;
        this.clearConnectTimer();
        if (this.status === 'CONNECTING' || this.status === 'LIVE') {
          this.enterSimulatedMode();
        }
      };
    } catch {
      this.closeSocketOnly();
      this.enterSimulatedMode();
    }
  }

  public disconnect(): void {
    this.clearConnectTimer();
    this.closeSocketOnly();
    this.status = 'IDLE';
  }

  public getStatus(): LiveConnectionStatus {
    return this.status;
  }

  public getSymbol(): LiveTickerSymbol {
    return this.meta.symbol;
  }

  /**
   * 餵入一筆成交價格與量能，更新滾動漲跌幅與安全斜率
   */
  public ingestTick(price: number, quantity = 1, timestampMs = Date.now()): void {
    if (!Number.isFinite(price) || price <= 0) return;

    if (this.tickCount === 0) {
      this.referencePrice = price;
      this.recentPrices = [price];
    }

    this.price = price;
    this.tickCount += 1;
    this.lastUpdateMs = timestampMs;
    this.recentPrices.push(price);
    if (this.recentPrices.length > 24) {
      this.recentPrices.shift();
    }

    // 用近 6 筆視窗做滾動漲跌幅，兼顧靈敏與抗噪
    const lookbackIndex = Math.max(0, this.recentPrices.length - 6);
    const windowBase = this.recentPrices[lookbackIndex] || this.referencePrice;
    const rollingReturnPct = ((price - windowBase) / Math.max(1e-9, windowBase)) * 100;

    const targetSlope = normalizeReturnToSlope(
      rollingReturnPct,
      this.meta.slopeSensitivity,
      this.maxAbsSlope
    );
    // 低通平滑，避免超高頻單筆插針導致軌道鋸齒
    this.normalizedSlope = this.normalizedSlope * 0.45 + targetSlope * 0.55;
    this.normalizedSlope = Math.max(
      -this.maxAbsSlope,
      Math.min(this.maxAbsSlope, this.normalizedSlope)
    );

    const safeQty = Math.max(0, Number.isFinite(quantity) ? quantity : 0);
    const volPulse = Math.tanh(Math.log1p(safeQty) * 0.45);
    this.volumeRatio = Math.max(0.15, Math.min(1, this.volumeRatio * 0.72 + volPulse * 0.28 + 0.08));

    this.emit();
  }

  /**
   * 推動高擬真實盤行情（當離線 / 非 Binance 標的 / LIVE 超過 3 秒沒新成交時自動接手）
   */
  public stepSimulated(dtSec: number, nowMs = Date.now()): LiveTickerSnapshot {
    const safeDt = Math.max(0, Math.min(0.5, dtSec));
    if (this.status === 'IDLE') {
      this.enterSimulatedMode();
    }

    const liveSilentTooLong = this.status === 'LIVE' && nowMs - this.lastUpdateMs > 3000;
    if (this.status === 'SIMULATED' || liveSilentTooLong) {
      this.simAccumSec += safeDt;
      if (this.simAccumSec >= 0.16) {
        const steps = Math.min(4, Math.floor(this.simAccumSec / 0.16));
        this.simAccumSec -= steps * 0.16;
        for (let i = 0; i < steps; i++) {
          this.advanceSimulatedTick(nowMs);
        }
      }
    }

    return this.getSnapshot();
  }

  public getNextTrackSlope(): number {
    return Math.max(-this.maxAbsSlope, Math.min(this.maxAbsSlope, this.normalizedSlope));
  }

  public getSnapshot(): LiveTickerSnapshot {
    const changePct =
      this.referencePrice > 0
        ? ((this.price - this.referencePrice) / this.referencePrice) * 100
        : 0;
    return {
      symbol: this.meta.symbol,
      displayName: this.meta.displayName,
      icon: this.meta.icon,
      status: this.status,
      price: this.price,
      referencePrice: this.referencePrice,
      changePct,
      normalizedSlope: this.getNextTrackSlope(),
      volumeRatio: this.volumeRatio,
      lastUpdateMs: this.lastUpdateMs,
      tickCount: this.tickCount,
      recentPrices: [...this.recentPrices],
    };
  }

  public subscribe(listener: (snap: LiveTickerSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private handleBinanceMessage(rawData: string): void {
    try {
      const parsed = JSON.parse(rawData) as { p?: string; q?: string; T?: number };
      const p = Number(parsed.p);
      const q = Number(parsed.q ?? 1);
      const t = typeof parsed.T === 'number' ? parsed.T : Date.now();
      if (Number.isFinite(p) && p > 0) {
        this.ingestTick(p, Number.isFinite(q) ? q : 1, t);
      }
    } catch {
      // 忽略異常封包，維持流暢
    }
  }

  private advanceSimulatedTick(nowMs: number): void {
    // 均值回歸趨勢動量 + 偶發大戶掃盤跳動
    const meanPull = ((this.meta.basePrice - this.price) / this.meta.basePrice) * 0.08;
    const regimeShift = (this.rng() - 0.5) * 0.45;
    this.simDrift = this.simDrift * 0.86 + regimeShift * 0.14 + meanPull;
    this.simDrift = Math.max(-0.9, Math.min(0.9, this.simDrift));

    const noise = (this.rng() - 0.5) * 2;
    const spike = this.rng() < 0.06 ? (this.rng() < 0.5 ? -2.4 : 2.4) : 0;
    const pctStep = (this.simDrift * 0.6 + noise * 0.75 + spike) * this.meta.simVolatility;
    const nextPrice = Math.max(this.meta.basePrice * 0.35, this.price * (1 + pctStep));
    const simQty = 0.6 + Math.abs(pctStep) * 650 + this.rng() * 1.8;

    this.ingestTick(nextPrice, simQty, nowMs);
  }

  private enterSimulatedMode(): void {
    this.clearConnectTimer();
    this.status = 'SIMULATED';
    this.lastUpdateMs = Date.now();
    this.emit();
  }

  private clearConnectTimer(): void {
    if (this.connectTimeoutId !== null) {
      clearTimeout(this.connectTimeoutId);
      this.connectTimeoutId = null;
    }
  }

  private closeSocketOnly(): void {
    if (this.ws) {
      const target = this.ws;
      this.ws = null;
      target.onopen = null;
      target.onmessage = null;
      target.onerror = null;
      target.onclose = null;
      try {
        target.close();
      } catch {
        // 忽略關閉例外
      }
    }
  }

  private emit(): void {
    if (this.listeners.size === 0) return;
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      fn(snap);
    }
  }
}
