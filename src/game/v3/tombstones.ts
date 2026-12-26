import {
  collection,
  doc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getDbInstance } from '../../firebase/config';
import { getSkinById, normalizeSkinId } from '../skins';
import type { SkinId } from '../types';

export const TOMBSTONE_STORAGE_KEY = 'stock_rocket_tombstones_v1';
export const MAX_EPITAPH_LENGTH = 12;

export type TombstoneReaction = 'incense' | 'laugh';

export interface TombstoneEntry {
  id: string;
  scope: string;
  playerName: string;
  skinId: SkinId;
  x: number;
  y: number;
  score: number;
  elapsedSec: number;
  hitReason: string;
  epitaph: string;
  incenseCount: number;
  laughCount: number;
  createdAtMs: number;
  isPreset?: boolean;
}

export interface CreateTombstoneInput {
  scope: string;
  playerName: string;
  skinId: SkinId;
  x: number;
  y: number;
  score: number;
  elapsedSec: number;
  hitReason: string;
  epitaph: string;
}

/** 內建 12 座趣味預設墓碑，確保離線首玩也滿滿笑果 */
export const PRESET_TOMBSTONES: readonly TombstoneEntry[] = [
  {
    id: 'preset_01',
    scope: 'default',
    playerName: '公園紙箱王',
    skinId: 'classic',
    x: 1650,
    y: 26,
    score: 420,
    elapsedSec: 6.2,
    hitReason: '追高撞頂・爆倉出局',
    epitaph: '我以為還會再漲一根',
    incenseCount: 128,
    laughCount: 342,
    createdAtMs: 1735000000000,
    isPreset: true,
  },
  {
    id: 'preset_02',
    scope: 'default',
    playerName: '當沖阿傑',
    skinId: 'doge',
    x: 2850,
    y: -34,
    score: 890,
    elapsedSec: 11.4,
    hitReason: '抄底破底・融資斷頭',
    epitaph: '說好的地板變地下室',
    incenseCount: 95,
    laughCount: 280,
    createdAtMs: 1735000001000,
    isPreset: true,
  },
  {
    id: 'preset_03',
    scope: 'default',
    playerName: '台積電小美',
    skinId: 'lucky_cat',
    x: 4200,
    y: 48,
    score: 1450,
    elapsedSec: 17.8,
    hitReason: '觸發熔斷雷射閘',
    epitaph: '誰叫我手賤買這支的',
    incenseCount: 211,
    laughCount: 190,
    createdAtMs: 1735000002000,
    isPreset: true,
  },
  {
    id: 'preset_04',
    scope: 'default',
    playerName: 'AllIn大衛',
    skinId: 'bull',
    x: 5600,
    y: -18,
    score: 2100,
    elapsedSec: 23.5,
    hitReason: '撞擊黑天鵝地雷',
    epitaph: '財富自由只差這三秒',
    incenseCount: 164,
    laughCount: 412,
    createdAtMs: 1735000003000,
    isPreset: true,
  },
  {
    id: 'preset_05',
    scope: 'default',
    playerName: '反指標老王',
    skinId: 'tycoon',
    x: 7100,
    y: 52,
    score: 2840,
    elapsedSec: 29.1,
    hitReason: '追高撞頂・爆倉出局',
    epitaph: '剛按賣出就噴給我看',
    incenseCount: 302,
    laughCount: 518,
    createdAtMs: 1735000004000,
    isPreset: true,
  },
  {
    id: 'preset_06',
    scope: 'default',
    playerName: '鑽石手阿豪',
    skinId: 'diamond_ninja',
    x: 8600,
    y: -44,
    score: 3620,
    elapsedSec: 35.4,
    hitReason: '抄底破底・融資斷頭',
    epitaph: '不賣就沒賠…欸歸零了',
    incenseCount: 277,
    laughCount: 625,
    createdAtMs: 1735000005000,
    isPreset: true,
  },
  {
    id: 'preset_07',
    scope: 'default',
    playerName: '量化小天才',
    skinId: 'quant_mecha',
    x: 10200,
    y: 12,
    score: 4380,
    elapsedSec: 41.2,
    hitReason: '觸發熔斷雷射閘',
    epitaph: '回測很準實盤直接死',
    incenseCount: 143,
    laughCount: 388,
    createdAtMs: 1735000006000,
    isPreset: true,
  },
  {
    id: 'preset_08',
    scope: 'default',
    playerName: '歐印阿姨',
    skinId: 'lucky_cat',
    x: 11800,
    y: -26,
    score: 5120,
    elapsedSec: 47.0,
    hitReason: '撞擊黑天鵝地雷',
    epitaph: '聽明牌的都下來陪我',
    incenseCount: 389,
    laughCount: 499,
    createdAtMs: 1735000007000,
    isPreset: true,
  },
  {
    id: 'preset_09',
    scope: 'default',
    playerName: '少年股神',
    skinId: 'phantom',
    x: 13600,
    y: 42,
    score: 6250,
    elapsedSec: 53.6,
    hitReason: '追高撞頂・爆倉出局',
    epitaph: '違約交割單正在路上',
    incenseCount: 418,
    laughCount: 731,
    createdAtMs: 1735000008000,
    isPreset: true,
  },
  {
    id: 'preset_10',
    scope: 'default',
    playerName: '空軍總司令',
    skinId: 'bull',
    x: 15500,
    y: -50,
    score: 7400,
    elapsedSec: 60.4,
    hitReason: '追高撞頂・爆倉出局',
    epitaph: '被軋空到外太空啦！',
    incenseCount: 256,
    laughCount: 612,
    createdAtMs: 1735000009000,
    isPreset: true,
  },
  {
    id: 'preset_11',
    scope: 'default',
    playerName: '期貨睡公園',
    skinId: 'classic',
    x: 17600,
    y: 18,
    score: 8820,
    elapsedSec: 68.2,
    hitReason: '觸發熔斷雷射閘',
    epitaph: '幫我留一張乾淨紙箱',
    incenseCount: 512,
    laughCount: 840,
    createdAtMs: 1735000010000,
    isPreset: true,
  },
  {
    id: 'preset_12',
    scope: 'default',
    playerName: '巴菲特鄰居',
    skinId: 'tycoon',
    x: 19800,
    y: -14,
    score: 10500,
    elapsedSec: 76.5,
    hitReason: '撞擊黑天鵝地雷',
    epitaph: '別人恐懼我…直接斷頭',
    incenseCount: 666,
    laughCount: 999,
    createdAtMs: 1735000011000,
    isPreset: true,
  },
];

/** 清理並裁切 12 字自訂遺言 */
export function sanitizeEpitaph(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '我以為還會漲…';
  return Array.from(cleaned).slice(0, MAX_EPITAPH_LENGTH).join('');
}

function normalizeScope(scope: string): string {
  const cleaned = scope.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return cleaned || 'classic';
}

function loadLocalStore(): Record<string, TombstoneEntry[]> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(TOMBSTONE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, TombstoneEntry[]>;
  } catch {
    return {};
  }
}

function saveLocalStore(store: Record<string, TombstoneEntry[]>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(TOMBSTONE_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // 忽略隱私模式或配額不足
  }
}

/** 取得預設＋本地墓碑清單（同步立即回傳，零延遲） */
export function getLocalTombstones(scope: string): TombstoneEntry[] {
  const safeScope = normalizeScope(scope);
  const store = loadLocalStore();
  const local = Array.isArray(store[safeScope]) ? store[safeScope] : [];
  const merged = new Map<string, TombstoneEntry>();
  for (const preset of PRESET_TOMBSTONES) {
    merged.set(preset.id, { ...preset, scope: safeScope });
  }
  for (const entry of local) {
    merged.set(entry.id, { ...entry, scope: safeScope });
  }
  return Array.from(merged.values()).sort((a, b) => a.x - b.x);
}

/** 讀取雲端 Firestore `tombstones/{scope}/entries` 並與本地／預設合併（完全非阻塞容錯） */
export async function fetchTombstonesForScope(scope: string): Promise<TombstoneEntry[]> {
  const safeScope = normalizeScope(scope);
  const baseList = getLocalTombstones(safeScope);
  const merged = new Map<string, TombstoneEntry>(baseList.map((t) => [t.id, t]));

  try {
    const db = getDbInstance();
    if (!db) return baseList;
    const entriesCol = collection(db, 'tombstones', safeScope, 'entries');
    const q = query(entriesCol, orderBy('createdAtMs', 'desc'), limit(40));
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const entry: TombstoneEntry = {
        id: docSnap.id,
        scope: safeScope,
        playerName: typeof d.playerName === 'string' ? d.playerName.slice(0, 14) : '韭菜',
        skinId: normalizeSkinId(d.skinId),
        x: typeof d.x === 'number' && Number.isFinite(d.x) ? d.x : 2000,
        y: typeof d.y === 'number' && Number.isFinite(d.y) ? d.y : 0,
        score: typeof d.score === 'number' ? Math.max(0, Math.floor(d.score)) : 0,
        elapsedSec: typeof d.elapsedSec === 'number' ? Math.max(0, d.elapsedSec) : 0,
        hitReason: typeof d.hitReason === 'string' ? d.hitReason.slice(0, 28) : '爆倉出局',
        epitaph: sanitizeEpitaph(typeof d.epitaph === 'string' ? d.epitaph : ''),
        incenseCount: typeof d.incenseCount === 'number' ? Math.max(0, d.incenseCount) : 0,
        laughCount: typeof d.laughCount === 'number' ? Math.max(0, d.laughCount) : 0,
        createdAtMs: typeof d.createdAtMs === 'number' ? d.createdAtMs : Date.now(),
      };
      merged.set(entry.id, entry);
    });
  } catch {
    // 離線或 Firestore 權限受限時優雅降級為本地＋預設墓碑
  }

  return Array.from(merged.values()).sort((a, b) => a.x - b.x);
}

/** 寫入玩家新墓碑（先落地本地，再非阻塞上傳至 Firestore） */
export async function plantTombstone(input: CreateTombstoneInput): Promise<TombstoneEntry> {
  const safeScope = normalizeScope(input.scope);
  const entry: TombstoneEntry = {
    id: `ts_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    scope: safeScope,
    playerName: input.playerName.trim().slice(0, 14) || '無名韭菜',
    skinId: normalizeSkinId(input.skinId),
    x: Math.max(200, Math.round(input.x)),
    y: Math.round(input.y),
    score: Math.max(0, Math.floor(input.score)),
    elapsedSec: Math.max(0, Number(input.elapsedSec.toFixed(1))),
    hitReason: input.hitReason.trim().slice(0, 28) || '爆倉出局',
    epitaph: sanitizeEpitaph(input.epitaph),
    incenseCount: 1,
    laughCount: 0,
    createdAtMs: Date.now(),
  };

  const store = loadLocalStore();
  const list = Array.isArray(store[safeScope]) ? store[safeScope] : [];
  list.unshift(entry);
  store[safeScope] = list.slice(0, 50);
  saveLocalStore(store);

  try {
    const db = getDbInstance();
    if (db) {
      const ref = doc(db, 'tombstones', safeScope, 'entries', entry.id);
      await setDoc(ref, entry);
    }
  } catch {
    // 雲端寫入非阻塞容錯
  }

  return entry;
}

/** 對指定墓碑按「上香」或「笑死」（更新本地並嘗試非同步寫入 Firestore） */
export async function reactToTombstone(
  scope: string,
  tombstoneId: string,
  reaction: TombstoneReaction
): Promise<boolean> {
  const safeScope = normalizeScope(scope);
  const store = loadLocalStore();
  const list = Array.isArray(store[safeScope]) ? store[safeScope] : [];
  const existing = list.find((item) => item.id === tombstoneId);
  if (existing) {
    if (reaction === 'incense') existing.incenseCount += 1;
    else existing.laughCount += 1;
    saveLocalStore(store);
  }

  if (tombstoneId.startsWith('preset_')) {
    return true;
  }

  try {
    const db = getDbInstance();
    if (db) {
      const ref = doc(db, 'tombstones', safeScope, 'entries', tombstoneId);
      await updateDoc(ref, {
        [reaction === 'incense' ? 'incenseCount' : 'laughCount']: increment(1),
      });
    }
  } catch {
    // 忽略離線錯誤
  }

  return true;
}

/**
 * 單局墳頭飛越偵測器：追蹤本局《今日踏過 N 位親友墳頭》與互動計數
 */
export class TombstoneFieldTracker {
  private entries: TombstoneEntry[];
  private passedIds = new Set<string>();
  private lastPassedEntry: TombstoneEntry | null = null;

  constructor(scope: string, initialEntries?: TombstoneEntry[]) {
    this.entries = (initialEntries ?? getLocalTombstones(scope)).map((e) => ({ ...e }));
  }

  public setEntries(entries: TombstoneEntry[]): void {
    this.entries = entries.map((e) => ({ ...e })).sort((a, b) => a.x - b.x);
  }

  public getEntries(): TombstoneEntry[] {
    return this.entries;
  }

  public getPassedIds(): ReadonlySet<string> {
    return this.passedIds;
  }

  public getPassedCount(): number {
    return this.passedIds.size;
  }

  public getLastPassed(): TombstoneEntry | null {
    return this.lastPassedEntry;
  }

  /** 生成炫耀成就標題 */
  public getBragBadgeText(): string {
    return `🪦 今日踏過 ${this.passedIds.size} 位親友墳頭`;
  }

  public resetRun(): void {
    this.passedIds.clear();
    this.lastPassedEntry = null;
  }

  /** 每幀檢查玩家是否剛飛越新的墓碑，回傳本幀新踏過的墓碑陣列 */
  public updatePlayerProgress(playerX: number): TombstoneEntry[] {
    const newlyPassed: TombstoneEntry[] = [];
    for (const entry of this.entries) {
      if (playerX >= entry.x && !this.passedIds.has(entry.id)) {
        this.passedIds.add(entry.id);
        this.lastPassedEntry = entry;
        newlyPassed.push(entry);
      }
    }
    return newlyPassed;
  }

  /** 在本地清單上即時套用上香／笑死計數 */
  public applyLocalReaction(tombstoneId: string, reaction: TombstoneReaction): TombstoneEntry | null {
    const target = this.entries.find((e) => e.id === tombstoneId);
    if (!target) return null;
    if (reaction === 'incense') target.incenseCount += 1;
    else target.laughCount += 1;
    return target;
  }
}

/**
 * 在賽道 Canvas 上繪製霓虹墓碑林與遺言浮動牌
 */
export function drawTombstones(
  ctx: CanvasRenderingContext2D,
  list: readonly TombstoneEntry[],
  toSX: (worldX: number) => number,
  toSY: (worldY: number) => number,
  width: number,
  timeSec: number,
  passedIds?: ReadonlySet<string>
): void {
  if (list.length === 0) return;

  ctx.save();

  for (const entry of list) {
    const sx = toSX(entry.x);
    if (sx < -140 || sx > width + 140) continue;

    const sy = toSY(entry.y);
    const passed = passedIds?.has(entry.id) ?? false;
    const bob = Math.sin(timeSec * 3.2 + entry.x * 0.01) * 3.5;
    const drawY = sy + bob;
    const skin = getSkinById(entry.skinId);

    ctx.save();
    ctx.translate(sx, drawY);

    // 霓虹底座光暈
    ctx.fillStyle = passed ? 'rgba(56, 189, 248, 0.24)' : 'rgba(244, 63, 94, 0.26)';
    ctx.beginPath();
    ctx.ellipse(0, 18, 24, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // 墓碑主體（拱頂石碑）
    ctx.fillStyle = passed ? 'rgba(15, 23, 42, 0.78)' : 'rgba(30, 27, 46, 0.9)';
    ctx.strokeStyle = passed ? '#38bdf8' : '#fb7185';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-16, 16);
    ctx.lineTo(-16, -6);
    ctx.arc(0, -6, 16, Math.PI, 0, false);
    ctx.lineTo(16, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 碑面符號
    ctx.fillStyle = passed ? '#7dd3fc' : '#fda4af';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(passed ? '🙏' : 'RIP', 0, -4);
    ctx.font = '12px sans-serif';
    ctx.fillText(skin.badge, 0, 8);

    // 遺言霓虹氣泡框
    const bubbleY = -44;
    const bubbleText = `「${entry.epitaph}」`;
    const bubbleW = Math.max(96, Math.min(184, bubbleText.length * 11 + 22));
    ctx.fillStyle = 'rgba(9, 14, 28, 0.86)';
    ctx.strokeStyle = passed ? 'rgba(56, 189, 248, 0.65)' : 'rgba(251, 113, 133, 0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-bubbleW / 2, bubbleY - 14, bubbleW, 34, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(entry.playerName, 0, bubbleY - 4);

    ctx.fillStyle = '#fde047';
    ctx.font = '10px sans-serif';
    ctx.fillText(bubbleText, 0, bubbleY + 10);

    // 香火／笑死統計小標籤
    ctx.fillStyle = 'rgba(203, 213, 225, 0.88)';
    ctx.font = '9px monospace';
    ctx.fillText(`🕯️${entry.incenseCount} 😂${entry.laughCount}`, 0, 29);

    ctx.restore();
  }

  ctx.restore();
}
