import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { getDbInstance } from '../firebase/config';
import { normalizeSkinId } from './skins';
import type { DifficultyId, GameMode, SkinId } from './types';

const VISITOR_ID_KEY = 'stock_rocket_visitor_id_v1';

export interface CloudLeaderboardEntry {
  docId: string;
  visitorId: string;
  playerName: string;
  skinId: SkinId;
  rankIcon: string;
  rankName: string;
  titleText: string;
  score: number;
  difficulty: DifficultyId;
  mode: GameMode;
  peakPrice: number;
  maxCombo: number;
  elapsedSec: number;
  playedAtMs: number;
}

export interface SubmitCloudScoreInput {
  playerName: string;
  skinId: SkinId;
  rankIcon: string;
  rankName: string;
  titleText: string;
  score: number;
  difficulty: DifficultyId;
  mode: GameMode;
  peakPrice: number;
  maxCombo: number;
  elapsedSec: number;
}

interface CacheBucket {
  fetchedAtMs: number;
  entries: CloudLeaderboardEntry[];
}

const CACHE_TTL_MS = 25_000;
let globalCache: CacheBucket | null = null;
const dailyCache = new Map<string, CacheBucket>();

export function getLocalVisitorId(): string {
  try {
    if (typeof localStorage === 'undefined') return 'anon_local';
    let id = localStorage.getItem(VISITOR_ID_KEY);
    if (!id) {
      id = `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(VISITOR_ID_KEY, id);
    }
    return id.slice(0, 48);
  } catch {
    return 'anon_local';
  }
}

function parseEntry(docId: string, data: Record<string, unknown>): CloudLeaderboardEntry {
  const diff = data.difficulty;
  const safeDiff: DifficultyId =
    diff === 'retail' || diff === 'trader' || diff === 'wallstreet' ? diff : 'trader';
  const mode = data.mode === 'multi' ? 'multi' : 'solo';

  return {
    docId,
    visitorId: typeof data.visitorId === 'string' ? data.visitorId : '',
    playerName: typeof data.playerName === 'string' ? data.playerName.slice(0, 16) : '交易員',
    skinId: normalizeSkinId(data.skinId),
    rankIcon: typeof data.rankIcon === 'string' ? data.rankIcon : '🌱',
    rankName: typeof data.rankName === 'string' ? data.rankName : '嫩韭菜',
    titleText: typeof data.titleText === 'string' ? data.titleText.slice(0, 20) : '',
    score: typeof data.score === 'number' ? Math.max(0, Math.floor(data.score)) : 0,
    difficulty: safeDiff,
    mode,
    peakPrice: typeof data.peakPrice === 'number' ? data.peakPrice : 100,
    maxCombo: typeof data.maxCombo === 'number' ? data.maxCombo : 1,
    elapsedSec: typeof data.elapsedSec === 'number' ? data.elapsedSec : 0,
    playedAtMs: typeof data.playedAtMs === 'number' ? data.playedAtMs : Date.now(),
  };
}

/**
 * 將玩家成績非阻塞寫入全球榜（每個難度只覆蓋更高的個人紀錄，節省配額並防刷榜）
 */
export async function submitGlobalLeaderboardScore(
  input: SubmitCloudScoreInput
): Promise<boolean> {
  const score = Math.floor(input.score);
  if (score <= 0) return false;

  const db = getDbInstance();
  if (!db) return false;

  const visitorId = getLocalVisitorId();
  const docId = `${visitorId}_${input.difficulty}`;

  try {
    const ref = doc(db, 'leaderboard_global', docId);
    const prev = await getDoc(ref);
    const prevScore =
      prev.exists() && typeof prev.data()?.score === 'number' ? (prev.data().score as number) : -1;

    if (score <= prevScore) {
      return false;
    }

    await setDoc(ref, {
      visitorId,
      playerName: (input.playerName || '交易員').trim().slice(0, 16) || '交易員',
      skinId: normalizeSkinId(input.skinId),
      rankIcon: (input.rankIcon || '🌱').slice(0, 6),
      rankName: (input.rankName || '嫩韭菜').slice(0, 14),
      titleText: (input.titleText || '').slice(0, 20),
      score,
      difficulty: input.difficulty,
      mode: input.mode,
      peakPrice: Number(input.peakPrice.toFixed(2)),
      maxCombo: Number(input.maxCombo.toFixed(1)),
      elapsedSec: Math.round(input.elapsedSec),
      playedAtMs: Date.now(),
    });
    globalCache = null;
    return true;
  } catch {
    return false;
  }
}

/**
 * 將玩家成績寫入「今日統一挑戰盤」排行榜（同日僅覆蓋更高分）
 */
export async function submitDailyLeaderboardScore(
  dateKey: string,
  input: SubmitCloudScoreInput
): Promise<boolean> {
  const score = Math.floor(input.score);
  if (score <= 0) return false;

  const db = getDbInstance();
  if (!db) return false;

  const visitorId = getLocalVisitorId();

  try {
    const ref = doc(db, 'leaderboard_daily', dateKey, 'entries', visitorId);
    const prev = await getDoc(ref);
    const prevScore =
      prev.exists() && typeof prev.data()?.score === 'number' ? (prev.data().score as number) : -1;

    if (score <= prevScore) {
      return false;
    }

    await setDoc(ref, {
      visitorId,
      dateKey,
      playerName: (input.playerName || '交易員').trim().slice(0, 16) || '交易員',
      skinId: normalizeSkinId(input.skinId),
      rankIcon: (input.rankIcon || '🌱').slice(0, 6),
      rankName: (input.rankName || '嫩韭菜').slice(0, 14),
      titleText: (input.titleText || '').slice(0, 20),
      score,
      difficulty: input.difficulty,
      mode: input.mode,
      peakPrice: Number(input.peakPrice.toFixed(2)),
      maxCombo: Number(input.maxCombo.toFixed(1)),
      elapsedSec: Math.round(input.elapsedSec),
      playedAtMs: Date.now(),
    });
    dailyCache.delete(dateKey);
    return true;
  } catch {
    return false;
  }
}

/**
 * 讀取全服全球排行榜 Top 50（無須複合索引，內建短暫快取）
 */
export async function fetchGlobalLeaderboard(
  diffFilter: DifficultyId | 'all' = 'all',
  forceRefresh = false
): Promise<{ entries: CloudLeaderboardEntry[]; offline: boolean }> {
  const db = getDbInstance();
  if (!db) return { entries: [], offline: true };

  const now = Date.now();
  if (!forceRefresh && globalCache && now - globalCache.fetchedAtMs < CACHE_TTL_MS) {
    const filtered =
      diffFilter === 'all'
        ? globalCache.entries
        : globalCache.entries.filter((e) => e.difficulty === diffFilter);
    return { entries: filtered.slice(0, 50), offline: false };
  }

  try {
    const q = query(collection(db, 'leaderboard_global'), orderBy('score', 'desc'), limit(80));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => parseEntry(d.id, d.data() as Record<string, unknown>));
    globalCache = { fetchedAtMs: now, entries: list };

    const filtered =
      diffFilter === 'all' ? list : list.filter((e) => e.difficulty === diffFilter);
    return { entries: filtered.slice(0, 50), offline: false };
  } catch {
    return { entries: [], offline: true };
  }
}

/**
 * 讀取指定日期的「每日統一挑戰盤」Top 50 排行榜
 */
export async function fetchDailyLeaderboard(
  dateKey: string,
  forceRefresh = false
): Promise<{ entries: CloudLeaderboardEntry[]; offline: boolean }> {
  const db = getDbInstance();
  if (!db) return { entries: [], offline: true };

  const now = Date.now();
  const cached = dailyCache.get(dateKey);
  if (!forceRefresh && cached && now - cached.fetchedAtMs < CACHE_TTL_MS) {
    return { entries: cached.entries.slice(0, 50), offline: false };
  }

  try {
    const q = query(
      collection(db, 'leaderboard_daily', dateKey, 'entries'),
      orderBy('score', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => parseEntry(d.id, d.data() as Record<string, unknown>));
    dailyCache.set(dateKey, { fetchedAtMs: now, entries: list });
    return { entries: list, offline: false };
  } catch {
    return { entries: [], offline: true };
  }
}
