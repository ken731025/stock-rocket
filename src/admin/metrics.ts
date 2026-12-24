import type { DifficultyId, GameMode, HitCause } from '../game/types';

export type TrafficSource =
  | 'threads'
  | 'invite_room'
  | 'instagram'
  | 'facebook'
  | 'line'
  | 'x'
  | 'direct'
  | 'other';

export type DeviceType = 'ios' | 'android' | 'desktop';

export interface VisitDoc {
  id: string;
  visitorId: string;
  dateKey: string; // YYYY-MM-DD
  source: TrafficSource | string;
  referrerHost: string;
  device: DeviceType | string;
  screenSize: string;
  isAdminSelf: boolean;
  createdAtMs: number;
}

export interface GameDoc {
  id: string;
  visitorId: string;
  dateKey: string;
  playerName: string;
  score: number;
  difficulty: DifficultyId;
  mode: GameMode;
  peakPrice: number;
  maxCombo: number;
  elapsedSec: number;
  hitCause: HitCause;
  hitReason: string;
  device: DeviceType | string;
  source: TrafficSource | string;
  isAdminSelf: boolean;
  createdAtMs: number;
}

export interface PresenceDoc {
  visitorId: string;
  lastSeenMs: number;
  device: DeviceType | string;
  source: TrafficSource | string;
  state: 'menu' | 'playing' | 'lobby' | 'gameover' | string;
  isAdminSelf: boolean;
}

export interface DailyPoint {
  dateKey: string;
  label: string; // MM/DD
  pv: number;
  uv: number;
  games: number;
}

export interface BreakdownItem {
  key: string;
  label: string;
  count: number;
  pct: number;
  color: string;
}

export interface DashboardSummary {
  onlineTotal: number;
  onlinePlaying: number;
  todayPv: number;
  todayUv: number;
  todayGames: number;
  totalPv: number;
  totalUv: number;
  totalGames: number;
  soloGames: number;
  multiGames: number;
  avgScore: number;
  avgSurvivalSec: number;
  topGame: GameDoc | null;
  dailySeries: DailyPoint[];
  sourceBreakdown: BreakdownItem[];
  deviceBreakdown: BreakdownItem[];
  difficultyBreakdown: BreakdownItem[];
  deathBreakdown: BreakdownItem[];
  recentGames: GameDoc[];
  topGames: GameDoc[];
}

export const ONLINE_WINDOW_MS = 2 * 60 * 1000; // 近 2 分鐘活躍視為即時在線

export const SOURCE_META: Record<string, { label: string; color: string }> = {
  threads: { label: 'Threads', color: '#00ff88' },
  invite_room: { label: '朋友邀請房 (?room)', color: '#38bdf8' },
  instagram: { label: 'Instagram', color: '#f472b6' },
  facebook: { label: 'Facebook', color: '#60a5fa' },
  line: { label: 'LINE', color: '#22c55e' },
  x: { label: 'X (Twitter)', color: '#cbd5e1' },
  direct: { label: '直接開啟 / 書籤', color: '#fbbf24' },
  other: { label: '其他外部連結', color: '#c084fc' },
};

export const DEVICE_META: Record<string, { label: string; color: string }> = {
  ios: { label: 'iPhone / iPad (iOS)', color: '#38bdf8' },
  android: { label: 'Android 手機', color: '#00ff88' },
  desktop: { label: '電腦桌面', color: '#c084fc' },
};

export const DIFF_META: Record<string, { label: string; color: string }> = {
  retail: { label: '散戶新手', color: '#38bdf8' },
  trader: { label: '專業操盤', color: '#00ff88' },
  wallstreet: { label: '華爾街極限 ⚡', color: '#ff2e88' },
};

export const DEATH_META: Record<string, { label: string; color: string }> = {
  top: { label: '追高爆倉（撞上緣）', color: '#00ff88' },
  bottom: { label: '斷頭墜毀（撞下緣）', color: '#ff3366' },
  obstacle_gate: { label: '觸發熔斷（雷射閘）', color: '#c084fc' },
  obstacle_mine: { label: '遭遇黑天鵝（地雷）', color: '#fbbf24' },
  other: { label: '其他出局', color: '#94a3b8' },
};

/**
 * 將任意時間轉為台灣時區 (UTC+8) 的 YYYY-MM-DD 日期鍵，確保每日流量歸戶一致
 */
export function formatTaipeiDateKey(ms: number): string {
  const tw = new Date(ms + 8 * 60 * 60 * 1000);
  const y = tw.getUTCFullYear();
  const m = String(tw.getUTCMonth() + 1).padStart(2, '0');
  const d = String(tw.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildLastNDaysKeys(nowMs: number, days = 14): string[] {
  const keys: string[] = [];
  const dayMs = 24 * 60 * 60 * 1000;
  for (let i = days - 1; i >= 0; i--) {
    keys.push(formatTaipeiDateKey(nowMs - i * dayMs));
  }
  return keys;
}

function buildBreakdown(
  counts: Map<string, number>,
  metaMap: Record<string, { label: string; color: string }>,
  fallbackColor = '#94a3b8'
): BreakdownItem[] {
  let total = 0;
  counts.forEach((v) => {
    total += v;
  });
  if (total === 0) return [];

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([key, count]) => {
      const meta = metaMap[key] ?? { label: key, color: fallbackColor };
      return {
        key,
        label: meta.label,
        count,
        pct: Math.round((count / total) * 1000) / 10,
        color: meta.color,
      };
    });
}

/**
 * 純函式儀表板指標聚合引擎
 */
export function computeDashboardSummary(
  allVisits: readonly VisitDoc[],
  allGames: readonly GameDoc[],
  allPresence: readonly PresenceDoc[],
  options: { excludeAdminSelf?: boolean; nowMs?: number; trendDays?: number } = {}
): DashboardSummary {
  const nowMs = options.nowMs ?? Date.now();
  const excludeSelf = options.excludeAdminSelf ?? false;
  const trendDays = options.trendDays ?? 14;
  const todayKey = formatTaipeiDateKey(nowMs);

  const visits = excludeSelf ? allVisits.filter((v) => !v.isAdminSelf) : allVisits;
  const games = excludeSelf ? allGames.filter((g) => !g.isAdminSelf) : allGames;
  const presence = excludeSelf ? allPresence.filter((p) => !p.isAdminSelf) : allPresence;

  // 1. 即時在線人數（近 2 分鐘內有心跳）
  const activePresence = presence.filter((p) => nowMs - p.lastSeenMs <= ONLINE_WINDOW_MS);
  const onlineTotal = activePresence.length;
  const onlinePlaying = activePresence.filter((p) => p.state === 'playing').length;

  // 2. 今日與累積 PV / UV
  const totalVisitors = new Set<string>();
  const todayVisitors = new Set<string>();
  let todayPv = 0;

  const sourceCounts = new Map<string, number>();
  const deviceCounts = new Map<string, number>();

  const dayPvMap = new Map<string, number>();
  const dayUvMap = new Map<string, Set<string>>();
  const dayGamesMap = new Map<string, number>();

  for (const v of visits) {
    totalVisitors.add(v.visitorId);
    if (v.dateKey === todayKey) {
      todayPv++;
      todayVisitors.add(v.visitorId);
    }

    sourceCounts.set(v.source || 'direct', (sourceCounts.get(v.source || 'direct') ?? 0) + 1);
    deviceCounts.set(v.device || 'desktop', (deviceCounts.get(v.device || 'desktop') ?? 0) + 1);

    dayPvMap.set(v.dateKey, (dayPvMap.get(v.dateKey) ?? 0) + 1);
    let uvSet = dayUvMap.get(v.dateKey);
    if (!uvSet) {
      uvSet = new Set<string>();
      dayUvMap.set(v.dateKey, uvSet);
    }
    uvSet.add(v.visitorId);
  }

  // 3. 對局統計
  let todayGames = 0;
  let soloGames = 0;
  let multiGames = 0;
  let scoreSum = 0;
  let survivalSum = 0;
  let topGame: GameDoc | null = null;

  const diffCounts = new Map<string, number>();
  const deathCounts = new Map<string, number>();

  for (const g of games) {
    if (g.dateKey === todayKey) todayGames++;
    if (g.mode === 'multi') multiGames++;
    else soloGames++;

    scoreSum += g.score;
    survivalSum += g.elapsedSec;
    if (!topGame || g.score > topGame.score) {
      topGame = g;
    }

    diffCounts.set(g.difficulty, (diffCounts.get(g.difficulty) ?? 0) + 1);
    const deathKey = g.hitCause || 'other';
    deathCounts.set(deathKey, (deathCounts.get(deathKey) ?? 0) + 1);

    dayGamesMap.set(g.dateKey, (dayGamesMap.get(g.dateKey) ?? 0) + 1);
  }

  // 4. 近 N 天趨勢序列
  const dayKeys = buildLastNDaysKeys(nowMs, trendDays);
  const dailySeries: DailyPoint[] = dayKeys.map((dateKey) => ({
    dateKey,
    label: dateKey.slice(5).replace('-', '/'),
    pv: dayPvMap.get(dateKey) ?? 0,
    uv: dayUvMap.get(dateKey)?.size ?? 0,
    games: dayGamesMap.get(dateKey) ?? 0,
  }));

  const recentGames = [...games]
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, 60);

  const topGames = [...games]
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : b.createdAtMs - a.createdAtMs))
    .slice(0, 25);

  return {
    onlineTotal,
    onlinePlaying,
    todayPv,
    todayUv: todayVisitors.size,
    todayGames,
    totalPv: visits.length,
    totalUv: totalVisitors.size,
    totalGames: games.length,
    soloGames,
    multiGames,
    avgScore: games.length > 0 ? Math.round(scoreSum / games.length) : 0,
    avgSurvivalSec: games.length > 0 ? Math.round((survivalSum / games.length) * 10) / 10 : 0,
    topGame,
    dailySeries,
    sourceBreakdown: buildBreakdown(sourceCounts, SOURCE_META),
    deviceBreakdown: buildBreakdown(deviceCounts, DEVICE_META),
    difficultyBreakdown: buildBreakdown(diffCounts, DIFF_META),
    deathBreakdown: buildBreakdown(deathCounts, DEATH_META),
    recentGames,
    topGames,
  };
}
