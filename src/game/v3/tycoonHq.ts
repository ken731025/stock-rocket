export const TYCOON_HQ_STORAGE_KEY = 'stock_rocket_hq_v1';

export type HqDecorId =
  | 'golden_bull'
  | 'neon_ticker_wall'
  | 'helipad'
  | 'golden_toilet'
  | 'mega_yacht'
  | 'rocket_pad';

export type RocketTrailStyleId =
  | 'classic_flame'
  | 'cash_rain'
  | 'kline_sparks'
  | 'diamond_dust';

export type EngineSoundStyleId =
  | 'default'
  | 'v8_roar'
  | 'chiptune_8bit'
  | 'space_plasma';

export interface HqLevelDef {
  level: number;
  icon: string;
  name: string;
  subtitle: string;
  minNetWorth: number;
  baseHourlyDividend: number;
}

export interface HqDecorDef {
  id: HqDecorId;
  icon: string;
  name: string;
  price: number;
  dividendBoostPct: number;
  description: string;
}

export interface RocketTrailStyleDef {
  id: RocketTrailStyleId;
  icon: string;
  name: string;
  price: number;
  colors: readonly string[];
  description: string;
}

export interface EngineSoundStyleDef {
  id: EngineSoundStyleId;
  icon: string;
  name: string;
  price: number;
  description: string;
}

export interface TycoonHqState {
  cashUsd: number;
  lifetimeEarnedUsd: number;
  totalRuns: number;
  ownedDecorIds: HqDecorId[];
  ownedTrailIds: RocketTrailStyleId[];
  equippedTrailId: RocketTrailStyleId;
  ownedEngineSoundIds: EngineSoundStyleId[];
  equippedEngineSoundId: EngineSoundStyleId;
  lastDividendClaimMs: number;
}

export const HQ_LEVELS: readonly HqLevelDef[] = [
  {
    level: 0,
    icon: '📦',
    name: '地下室紙箱套房',
    subtitle: '靠免費 Wi-Fi 看盤，夢想從泡麵開始',
    minNetWorth: 0,
    baseHourlyDividend: 120,
  },
  {
    level: 1,
    icon: '🖥️',
    name: '頂樓加蓋看盤室',
    subtitle: '四螢幕專業當沖配置，開始有鄰居問明牌',
    minNetWorth: 5000,
    baseHourlyDividend: 450,
  },
  {
    level: 2,
    icon: '🏙️',
    name: '華爾街摩天總部',
    subtitle: '獨棟玻璃帷幕券商大樓，全市場看你臉色',
    minNetWorth: 25000,
    baseHourlyDividend: 1800,
  },
  {
    level: 3,
    icon: '🌕',
    name: '月球交易所',
    subtitle: '跨星球金融霸主，連地球盤前都在你腳下',
    minNetWorth: 100000,
    baseHourlyDividend: 6500,
  },
] as const;

export const HQ_DECOR_CATALOG: readonly HqDecorDef[] = [
  {
    id: 'golden_bull',
    icon: '🐂',
    name: '華爾街黃金牛銅像',
    price: 2500,
    dividendBoostPct: 15,
    description: '擺在大廳鎮煞保佑永遠多頭，離線股息 +15%',
  },
  {
    id: 'neon_ticker_wall',
    icon: '📺',
    name: '8K 環繞看盤牆',
    price: 4500,
    dividendBoostPct: 18,
    description: '滿牆紅綠跑馬燈閃到鄰居戴墨鏡，離線股息 +18%',
  },
  {
    id: 'helipad',
    icon: '🚁',
    name: '頂樓私人直升機坪',
    price: 8000,
    dividendBoostPct: 25,
    description: '開盤前 3 分鐘才降落上班，離線股息 +25%',
  },
  {
    id: 'golden_toilet',
    icon: '🚽',
    name: '24K 純金馬桶',
    price: 12000,
    dividendBoostPct: 20,
    description: '在廁所下單也能感受到資本主義香氣，離線股息 +20%',
  },
  {
    id: 'mega_yacht',
    icon: '🛥️',
    name: '避稅天堂豪華遊艇',
    price: 18000,
    dividendBoostPct: 35,
    description: '停在摩天樓海景碼頭，離線股息 +35%',
  },
  {
    id: 'rocket_pad',
    icon: '🚀',
    name: '私人火箭發射台',
    price: 35000,
    dividendBoostPct: 50,
    description: '隨時點火直飛月球交易所，離線股息 +50%',
  },
] as const;

export const ROCKET_TRAIL_CATALOG: readonly RocketTrailStyleDef[] = [
  {
    id: 'classic_flame',
    icon: '🔥',
    name: '經典火焰',
    price: 0,
    colors: ['#ffae00', '#ff5500', '#ffe066'],
    description: '原汁原味高溫噴氣尾焰（純視覺不影響判定）',
  },
  {
    id: 'cash_rain',
    icon: '💸',
    name: '鈔票雨',
    price: 3000,
    colors: ['#00ff88', '#80ffaa', '#d4ff66'],
    description: '每按一次噴射就沿路狂灑美鈔紙花！',
  },
  {
    id: 'kline_sparks',
    icon: '📊',
    name: 'K 線碎屑',
    price: 6000,
    colors: ['#00ff88', '#ff3366', '#38bdf8'],
    description: '尾焰化作紅綠陰陽燭與均線光點拖尾！',
  },
  {
    id: 'diamond_dust',
    icon: '💎',
    name: '鑽石星塵',
    price: 15000,
    colors: ['#7dd3fc', '#c084fc', '#ffffff'],
    description: '鑽石手專屬高純度菱形星光粒子流！',
  },
] as const;

export const ENGINE_SOUND_CATALOG: readonly EngineSoundStyleDef[] = [
  {
    id: 'default',
    icon: '🔊',
    name: '預設推進音',
    price: 0,
    description: '經典股海火箭噴射音效',
  },
  {
    id: 'v8_roar',
    icon: '🏎️',
    name: 'V8 咆哮',
    price: 3500,
    description: '低沉雙渦輪超跑排氣管轟鳴聲浪',
  },
  {
    id: 'chiptune_8bit',
    icon: '👾',
    name: '8-bit 晶片',
    price: 5000,
    description: '復古紅白機方波脈衝推進音色',
  },
  {
    id: 'space_plasma',
    icon: '🛸',
    name: '太空電漿',
    price: 12000,
    description: '科幻離子電漿引擎共振共鳴音',
  },
] as const;

const MAX_OFFLINE_HOURS = 48;

function createDefaultState(nowMs = Date.now()): TycoonHqState {
  return {
    cashUsd: 0,
    lifetimeEarnedUsd: 0,
    totalRuns: 0,
    ownedDecorIds: [],
    ownedTrailIds: ['classic_flame'],
    equippedTrailId: 'classic_flame',
    ownedEngineSoundIds: ['default'],
    equippedEngineSoundId: 'default',
    lastDividendClaimMs: nowMs,
  };
}

export function resolveHqLevel(totalNetWorth: number): HqLevelDef {
  let matched = HQ_LEVELS[0];
  for (const def of HQ_LEVELS) {
    if (totalNetWorth >= def.minNetWorth) {
      matched = def;
    }
  }
  return matched;
}

export class TycoonHqStore {
  private state: TycoonHqState;
  private readonly storageKey: string;

  constructor(storageKey = TYCOON_HQ_STORAGE_KEY, nowMs = Date.now()) {
    this.storageKey = storageKey;
    this.state = createDefaultState(nowMs);
    this.load(nowMs);
  }

  public load(nowMs = Date.now()): TycoonHqState {
    const fallback = createDefaultState(nowMs);
    if (typeof localStorage === 'undefined') {
      this.state = fallback;
      return this.getState();
    }
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) {
        this.state = fallback;
        return this.getState();
      }
      const parsed = JSON.parse(raw) as Partial<TycoonHqState>;
      const validDecors = new Set<string>(HQ_DECOR_CATALOG.map((d) => d.id));
      const validTrails = new Set<string>(ROCKET_TRAIL_CATALOG.map((t) => t.id));
      const validSounds = new Set<string>(ENGINE_SOUND_CATALOG.map((s) => s.id));

      const ownedDecorIds = Array.isArray(parsed.ownedDecorIds)
        ? (parsed.ownedDecorIds.filter((id) => validDecors.has(id)) as HqDecorId[])
        : [];
      const ownedTrailIds = Array.isArray(parsed.ownedTrailIds)
        ? Array.from(
            new Set<RocketTrailStyleId>([
              'classic_flame',
              ...(parsed.ownedTrailIds.filter((id) => validTrails.has(id)) as RocketTrailStyleId[]),
            ])
          )
        : (['classic_flame'] as RocketTrailStyleId[]);
      const ownedEngineSoundIds = Array.isArray(parsed.ownedEngineSoundIds)
        ? Array.from(
            new Set<EngineSoundStyleId>([
              'default',
              ...(parsed.ownedEngineSoundIds.filter((id) =>
                validSounds.has(id)
              ) as EngineSoundStyleId[]),
            ])
          )
        : (['default'] as EngineSoundStyleId[]);

      const equippedTrailId =
        typeof parsed.equippedTrailId === 'string' &&
        ownedTrailIds.includes(parsed.equippedTrailId as RocketTrailStyleId)
          ? (parsed.equippedTrailId as RocketTrailStyleId)
          : 'classic_flame';

      const equippedEngineSoundId =
        typeof parsed.equippedEngineSoundId === 'string' &&
        ownedEngineSoundIds.includes(parsed.equippedEngineSoundId as EngineSoundStyleId)
          ? (parsed.equippedEngineSoundId as EngineSoundStyleId)
          : 'default';

      this.state = {
        cashUsd: Math.max(0, Number(parsed.cashUsd) || 0),
        lifetimeEarnedUsd: Math.max(0, Number(parsed.lifetimeEarnedUsd) || 0),
        totalRuns: Math.max(0, Math.floor(Number(parsed.totalRuns) || 0)),
        ownedDecorIds,
        ownedTrailIds,
        equippedTrailId,
        ownedEngineSoundIds,
        equippedEngineSoundId,
        lastDividendClaimMs:
          typeof parsed.lastDividendClaimMs === 'number' && parsed.lastDividendClaimMs > 0
            ? parsed.lastDividendClaimMs
            : nowMs,
      };
    } catch {
      this.state = fallback;
    }
    return this.getState();
  }

  public save(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.state));
    } catch {
      // 忽略私密模式配額限制
    }
  }

  public reset(nowMs = Date.now()): void {
    this.state = createDefaultState(nowMs);
    this.save();
  }

  public getState(): TycoonHqState {
    return {
      ...this.state,
      ownedDecorIds: [...this.state.ownedDecorIds],
      ownedTrailIds: [...this.state.ownedTrailIds],
      ownedEngineSoundIds: [...this.state.ownedEngineSoundIds],
    };
  }

  public getTotalNetWorth(): number {
    return Math.max(this.state.lifetimeEarnedUsd, this.state.cashUsd);
  }

  public getCurrentLevel(): HqLevelDef {
    return resolveHqLevel(this.getTotalNetWorth());
  }

  public getNextLevel(): HqLevelDef | null {
    const cur = this.getCurrentLevel();
    return HQ_LEVELS.find((l) => l.level === cur.level + 1) ?? null;
  }

  public getHourlyDividendRate(): number {
    const base = this.getCurrentLevel().baseHourlyDividend;
    let boostPct = 0;
    for (const id of this.state.ownedDecorIds) {
      const def = HQ_DECOR_CATALOG.find((d) => d.id === id);
      if (def) boostPct += def.dividendBoostPct;
    }
    return Math.round(base * (1 + boostPct / 100));
  }

  /**
   * 單局結束後將分數與吃到的股息道具轉換為虛擬美元資產
   */
  public recordRunEarnings(
    score: number,
    dividendPickups = 0,
    nowMs = Date.now()
  ): {
    cashEarned: number;
    newCash: number;
    totalNetWorth: number;
    leveledUp: boolean;
    level: HqLevelDef;
  } {
    const prevLevel = this.getCurrentLevel().level;
    const safeScore = Math.max(0, Number.isFinite(score) ? score : 0);
    const safeDividends = Math.max(0, Math.floor(dividendPickups));
    const cashEarned = Math.round(safeScore * 1.45 + safeDividends * 350);

    this.state.cashUsd += cashEarned;
    this.state.lifetimeEarnedUsd += cashEarned;
    this.state.totalRuns += 1;
    if (this.state.lastDividendClaimMs <= 0) {
      this.state.lastDividendClaimMs = nowMs;
    }
    this.save();

    const nextLevel = this.getCurrentLevel();
    return {
      cashEarned,
      newCash: this.state.cashUsd,
      totalNetWorth: this.getTotalNetWorth(),
      leveledUp: nextLevel.level > prevLevel,
      level: nextLevel,
    };
  }

  /**
   * 計算自上次領取以來累積的離線股息複利（上限 48 小時）
   */
  public getPendingOfflineDividends(nowMs = Date.now()): {
    amount: number;
    elapsedHours: number;
    ratePerHour: number;
  } {
    const ratePerHour = this.getHourlyDividendRate();
    const elapsedMs = Math.max(0, nowMs - this.state.lastDividendClaimMs);
    const elapsedHours = Math.min(MAX_OFFLINE_HOURS, elapsedMs / 3600000);
    // 輕微複利加權：離線越久每小時額外微幅加成（最高 +12%）
    const compoundFactor = 1 + Math.min(0.12, (elapsedHours / MAX_OFFLINE_HOURS) * 0.12);
    const amount = Math.floor(ratePerHour * elapsedHours * compoundFactor);
    return {
      amount,
      elapsedHours: Number(elapsedHours.toFixed(2)),
      ratePerHour,
    };
  }

  public claimOfflineDividends(nowMs = Date.now()): {
    claimed: number;
    newCash: number;
    leveledUp: boolean;
  } {
    const prevLevel = this.getCurrentLevel().level;
    const pending = this.getPendingOfflineDividends(nowMs);
    this.state.lastDividendClaimMs = nowMs;
    if (pending.amount > 0) {
      this.state.cashUsd += pending.amount;
      this.state.lifetimeEarnedUsd += pending.amount;
    }
    this.save();
    return {
      claimed: pending.amount,
      newCash: this.state.cashUsd,
      leveledUp: this.getCurrentLevel().level > prevLevel,
    };
  }

  public buyDecor(decorId: HqDecorId): { ok: boolean; reason?: string } {
    const def = HQ_DECOR_CATALOG.find((d) => d.id === decorId);
    if (!def) return { ok: false, reason: '找不到指定擺件。' };
    if (this.state.ownedDecorIds.includes(decorId)) {
      return { ok: false, reason: '已經擁有這項擺件！' };
    }
    if (this.state.cashUsd < def.price) {
      return { ok: false, reason: `現金不足（尚缺 $${(def.price - this.state.cashUsd).toLocaleString()}）` };
    }
    this.state.cashUsd -= def.price;
    this.state.ownedDecorIds.push(decorId);
    this.save();
    return { ok: true };
  }

  public buyOrEquipTrail(styleId: RocketTrailStyleId): {
    ok: boolean;
    equipped: boolean;
    reason?: string;
  } {
    const def = ROCKET_TRAIL_CATALOG.find((t) => t.id === styleId);
    if (!def) return { ok: false, equipped: false, reason: '找不到尾焰樣式。' };

    if (!this.state.ownedTrailIds.includes(styleId)) {
      if (this.state.cashUsd < def.price) {
        return {
          ok: false,
          equipped: false,
          reason: `現金不足（尚缺 $${(def.price - this.state.cashUsd).toLocaleString()}）`,
        };
      }
      this.state.cashUsd -= def.price;
      this.state.ownedTrailIds.push(styleId);
    }

    this.state.equippedTrailId = styleId;
    this.save();
    return { ok: true, equipped: true };
  }

  public buyOrEquipEngineSound(styleId: EngineSoundStyleId): {
    ok: boolean;
    equipped: boolean;
    reason?: string;
  } {
    const def = ENGINE_SOUND_CATALOG.find((s) => s.id === styleId);
    if (!def) return { ok: false, equipped: false, reason: '找不到引擎音色。' };

    if (!this.state.ownedEngineSoundIds.includes(styleId)) {
      if (this.state.cashUsd < def.price) {
        return {
          ok: false,
          equipped: false,
          reason: `現金不足（尚缺 $${(def.price - this.state.cashUsd).toLocaleString()}）`,
        };
      }
      this.state.cashUsd -= def.price;
      this.state.ownedEngineSoundIds.push(styleId);
    }

    this.state.equippedEngineSoundId = styleId;
    this.save();
    return { ok: true, equipped: true };
  }
}

/**
 * 繪製股海總部背景地景與已購買擺件（不遮擋主賽道，透明氛圍剪影風格）
 */
export function drawHqBackgroundAccent(
  ctx: CanvasRenderingContext2D,
  level: number,
  ownedDecorIds: readonly HqDecorId[],
  width: number,
  height: number,
  timeSec: number
): void {
  if (width <= 0 || height <= 0) return;

  const clampedLevel = Math.max(0, Math.min(3, Math.floor(level)));
  const owned = new Set<HqDecorId>(ownedDecorIds);
  const horizonY = height * 0.88;

  ctx.save();

  // 1. 依等級繪製總部天際線剪影
  if (clampedLevel === 0) {
    // 📦 地下室紙箱套房：溫暖昏暗小方窗＋簡易紙箱剪影
    ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.fillRect(width * 0.06, horizonY - 64, 92, 64);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(width * 0.06 + 10, horizonY - 52, 24, 18);
  } else if (clampedLevel === 1) {
    // 🖥️ 頂樓加蓋看盤室：鐵皮屋頂天線＋四螢幕螢光
    ctx.fillStyle = 'rgba(56, 189, 248, 0.09)';
    ctx.fillRect(width * 0.05, horizonY - 108, 150, 108);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 255, 136, 0.22)' : 'rgba(255, 51, 102, 0.22)';
      ctx.fillRect(width * 0.05 + 16 + i * 30, horizonY - 76, 22, 14);
    }
  } else if (clampedLevel === 2) {
    // 🏙️ 華爾街摩天總部：三棟玻璃帷幕大樓＋閃爍塔尖紅燈
    const towers = [
      { x: width * 0.05, w: 66, h: 160 },
      { x: width * 0.12, w: 88, h: 235 },
      { x: width * 0.21, w: 58, h: 145 },
    ];
    for (const t of towers) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.1)';
      ctx.fillRect(t.x, horizonY - t.h, t.w, t.h);
      ctx.fillStyle = 'rgba(125, 211, 252, 0.16)';
      for (let row = 0; row < 7; row++) {
        ctx.fillRect(t.x + 8, horizonY - t.h + 18 + row * 18, t.w - 16, 4);
      }
    }
    const blink = 0.45 + 0.55 * Math.sin(timeSec * 4.2);
    ctx.fillStyle = `rgba(255, 59, 92, ${blink.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(width * 0.12 + 44, horizonY - 246, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 🌕 月球交易所：巨大發光月球穹頂＋環形軌道基地
    const moonX = width * 0.82;
    const moonY = height * 0.22;
    const moonR = Math.min(width, height) * 0.11;
    const grad = ctx.createRadialGradient(moonX, moonY, moonR * 0.15, moonX, moonY, moonR * 1.45);
    grad.addColorStop(0, 'rgba(254, 240, 138, 0.24)');
    grad.addColorStop(0.65, 'rgba(250, 204, 21, 0.09)');
    grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 1.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(254, 240, 138, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(moonX, moonY, moonR * 1.5, moonR * 0.36, -0.22, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 2. 繪製已購買擺件地景亮點
  if (owned.has('golden_bull')) {
    const bx = width * 0.34;
    const by = horizonY - 18;
    ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
    ctx.beginPath();
    ctx.ellipse(bx, by, 20, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.48)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx + 14, by - 6);
    ctx.lineTo(bx + 24, by - 16);
    ctx.stroke();
  }

  if (owned.has('neon_ticker_wall')) {
    const wx = width * 0.42;
    const wy = horizonY - 46;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(wx, wy, 120, 22);
    ctx.strokeStyle = 'rgba(0, 255, 136, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(wx, wy, 120, 22);
    const barX = wx + 8 + ((timeSec * 36) % 92);
    ctx.fillStyle = 'rgba(0, 255, 136, 0.45)';
    ctx.fillRect(barX, wy + 7, 18, 8);
  }

  if (owned.has('helipad')) {
    const hx = width * 0.16;
    const hy = horizonY - (clampedLevel >= 2 ? 236 : 112);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(hx, hy, 22, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    // 旋轉直升機旋翼剪影
    const rotorW = 14 + Math.sin(timeSec * 22) * 6;
    ctx.beginPath();
    ctx.moveTo(hx - rotorW, hy - 12);
    ctx.lineTo(hx + rotorW, hy - 12);
    ctx.stroke();
  }

  if (owned.has('golden_toilet')) {
    const tx = width * 0.6;
    const ty = horizonY - 24;
    ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
    ctx.fillRect(tx, ty, 12, 16);
    ctx.fillRect(tx + 8, ty + 8, 12, 12);
  }

  if (owned.has('mega_yacht')) {
    const yx = width * 0.68 + Math.sin(timeSec * 0.9) * 8;
    const yy = horizonY - 8;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
    ctx.beginPath();
    ctx.moveTo(yx, yy);
    ctx.lineTo(yx + 58, yy);
    ctx.lineTo(yx + 48, yy + 10);
    ctx.lineTo(yx + 6, yy + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.fillRect(yx + 16, yy - 10, 24, 10);
  }

  if (owned.has('rocket_pad')) {
    const rx = width * 0.88;
    const ry = horizonY;
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rx - 14, ry);
    ctx.lineTo(rx - 14, ry - 56);
    ctx.lineTo(rx + 6, ry - 56);
    ctx.stroke();
    // 發射台迷你火箭
    const bob = Math.sin(timeSec * 3.5) * 2;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.32)';
    ctx.beginPath();
    ctx.moveTo(rx + 4, ry - 54 + bob);
    ctx.lineTo(rx + 12, ry - 34 + bob);
    ctx.lineTo(rx - 4, ry - 34 + bob);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}
