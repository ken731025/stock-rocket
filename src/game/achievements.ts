import type { DifficultyId, GameMode, RunKind, ScenarioId } from './types';

export const PROFILE_STORAGE_KEY = 'stock_rocket_profile_v1';

export interface RankTier {
  id: string;
  icon: string;
  name: string;
  minXp: number;
  color: string;
}

export const RANK_TIERS: readonly RankTier[] = [
  { id: 'leek', icon: '🌱', name: '嫩韭菜', minXp: 0, color: '#94a3b8' },
  { id: 'retail', icon: '🪙', name: '散戶見習生', minXp: 1500, color: '#38bdf8' },
  { id: 'chartist', icon: '📊', name: '技術派操盤手', minXp: 5000, color: '#22d3ee' },
  { id: 'shark', icon: '🦈', name: '華爾街鯊魚', minXp: 12000, color: '#00ff88' },
  { id: 'whale', icon: '🐋', name: '機構巨鯨', minXp: 25000, color: '#a78bfa' },
  { id: 'diamond', icon: '💎', name: '鑽石手傳奇', minXp: 50000, color: '#67e8f9' },
  { id: 'tycoon', icon: '🎩', name: '股海大亨', minXp: 90000, color: '#fbbf24' },
  { id: 'god', icon: '👑', name: '華爾街之神', minXp: 150000, color: '#facc15' },
];

export interface AchievementDef {
  id: string;
  icon: string;
  title: string;
  badgeText: string;
  description: string;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'first_flight',
    icon: '🚀',
    title: '首航起飛',
    badgeText: '火箭新秀',
    description: '完成第 1 場實戰飛行',
  },
  {
    id: 'alpha_master',
    icon: '🎯',
    title: '精準狙擊手',
    badgeText: '跟單大師',
    description: '單局將跟單倍率拉滿至 x5.0',
  },
  {
    id: 'score_1500',
    icon: '🔥',
    title: '波段大贏家',
    badgeText: '波段贏家',
    description: '單局得分突破 1,500 分',
  },
  {
    id: 'score_3500',
    icon: '👑',
    title: '傳奇操盤手',
    badgeText: '萬中選一',
    description: '單局得分突破 3,500 分',
  },
  {
    id: 'wallstreet_survivor',
    icon: '⚡',
    title: '極限生還者',
    badgeText: '華爾街狂徒',
    description: '於「華爾街極限」難度存活超過 35 秒',
  },
  {
    id: 'shield_hero',
    icon: '🛡️',
    title: '死裡逃生',
    badgeText: '避險專家',
    description: '累計觸發 3 次避險護盾免死保命',
  },
  {
    id: 'turbo_smasher',
    icon: '💥',
    title: '槓桿粉碎機',
    badgeText: '無敵多頭',
    description: '累計於加速無敵期間撞碎 3 個障礙物',
  },
  {
    id: 'daily_pioneer',
    icon: '📅',
    title: '每日盤先鋒',
    badgeText: '今日挑戰者',
    description: '完成 1 場「每日統一挑戰盤」並得分',
  },
  {
    id: 'history_witness',
    icon: '📜',
    title: '金融史見證者',
    badgeText: '穿越股災',
    description: '於任一「歷史名場面」戰役存活達 30 秒',
  },
  {
    id: 'codex_scholar',
    icon: '📚',
    title: '股海知識學霸',
    badgeText: '投資學霸',
    description: '解鎖 10 張以上股海知識圖鑑卡',
  },
  {
    id: 'veteran_10',
    icon: '🎖️',
    title: '老牌操盤手',
    badgeText: '股海老司機',
    description: '累計完成 10 場對局',
  },
  {
    id: 'multi_racer',
    icon: '👥',
    title: '同場競速王',
    badgeText: '派對戰神',
    description: '完成 1 場多人連線對戰',
  },
];

export const ACHIEVEMENT_MAP: Record<string, AchievementDef> = ACHIEVEMENTS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, AchievementDef>
);

export interface RunGradeResult {
  grade: 'S+' | 'S' | 'A' | 'B' | 'C';
  color: string;
  comment: string;
}

export function evaluateRunGrade(
  score: number,
  maxCombo: number,
  elapsedSec: number
): RunGradeResult {
  if (score >= 3500 || (score >= 2800 && maxCombo >= 4.5)) {
    return { grade: 'S+', color: '#facc15', comment: '華爾街傳奇！巴菲特都要找你請益！' };
  }
  if (score >= 2000 || (score >= 1600 && elapsedSec >= 35)) {
    return { grade: 'S', color: '#00ff88', comment: '頂級波段神手，主力都拿你沒辦法！' };
  }
  if (score >= 1000) {
    return { grade: 'A', color: '#38bdf8', comment: '穩健獲利操盤手，距離財富自由不遠了！' };
  }
  if (score >= 420) {
    return { grade: 'B', color: '#c084fc', comment: '有抓到盤感囉！再貼緊中線就能爆衝倍率！' };
  }
  return { grade: 'C', color: '#fb7185', comment: '先繳點學費當經驗，下一把直接反敗為勝！' };
}

export interface PlayerProfileState {
  totalXp: number;
  gamesPlayed: number;
  shieldSaves: number;
  obstaclesSmashed: number;
  dailyCompleted: number;
  scenariosCleared: ScenarioId[];
  unlockedIds: string[];
  equippedAchievementId: string | null;
}

export interface RunAchievementContext {
  score: number;
  difficulty: DifficultyId;
  mode: GameMode;
  runKind: RunKind;
  scenarioId: ScenarioId | null;
  maxCombo: number;
  elapsedSec: number;
  shieldSavesThisRun: number;
  obstaclesSmashedThisRun: number;
  codexUnlockedCount: number;
}

function createDefaultProfile(): PlayerProfileState {
  return {
    totalXp: 0,
    gamesPlayed: 0,
    shieldSaves: 0,
    obstaclesSmashed: 0,
    dailyCompleted: 0,
    scenariosCleared: [],
    unlockedIds: [],
    equippedAchievementId: null,
  };
}

export function getRankForXp(xp: number): {
  current: RankTier;
  next: RankTier | null;
  progressRatio: number;
} {
  let idx = 0;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (xp >= RANK_TIERS[i].minXp) {
      idx = i;
    }
  }
  const current = RANK_TIERS[idx];
  const next = idx + 1 < RANK_TIERS.length ? RANK_TIERS[idx + 1] : null;
  if (!next) {
    return { current, next: null, progressRatio: 1 };
  }
  const span = Math.max(1, next.minXp - current.minXp);
  const ratio = Math.max(0, Math.min(1, (xp - current.minXp) / span));
  return { current, next, progressRatio: ratio };
}

export class ProfileStore {
  private state: PlayerProfileState;

  constructor() {
    this.state = this.load();
  }

  public getState(): PlayerProfileState {
    return {
      ...this.state,
      scenariosCleared: [...this.state.scenariosCleared],
      unlockedIds: [...this.state.unlockedIds],
    };
  }

  public getRankInfo() {
    return getRankForXp(this.state.totalXp);
  }

  public getEquippedTitle(): string | null {
    if (!this.state.equippedAchievementId) return null;
    const def = ACHIEVEMENT_MAP[this.state.equippedAchievementId];
    return def ? `${def.icon} ${def.badgeText}` : null;
  }

  public isUnlocked(id: string): boolean {
    return this.state.unlockedIds.includes(id);
  }

  public equipAchievement(id: string | null): string | null {
    if (id === null) {
      this.state.equippedAchievementId = null;
      this.save();
      return null;
    }
    if (!this.isUnlocked(id) || !ACHIEVEMENT_MAP[id]) {
      return this.getEquippedTitle();
    }
    this.state.equippedAchievementId = id;
    this.save();
    return this.getEquippedTitle();
  }

  /**
   * 結算對局：累積生涯 XP、更新統計並檢查所有可解鎖的新成就
   */
  public recordRun(ctx: RunAchievementContext): {
    newlyUnlocked: AchievementDef[];
    rankedUpTo: RankTier | null;
  } {
    const prevRank = this.getRankInfo().current.id;

    // 累積經驗值（分數 + 存活秒數加成）
    const earnedXp = Math.max(25, Math.round(ctx.score + ctx.elapsedSec * 5));
    this.state.totalXp += earnedXp;
    this.state.gamesPlayed += 1;
    this.state.shieldSaves += Math.max(0, ctx.shieldSavesThisRun);
    this.state.obstaclesSmashed += Math.max(0, ctx.obstaclesSmashedThisRun);

    if (ctx.runKind === 'daily' && ctx.score > 0) {
      this.state.dailyCompleted += 1;
    }
    if (
      ctx.runKind === 'scenario' &&
      ctx.scenarioId &&
      ctx.elapsedSec >= 30 &&
      !this.state.scenariosCleared.includes(ctx.scenarioId)
    ) {
      this.state.scenariosCleared.push(ctx.scenarioId);
    }

    const newlyUnlocked: AchievementDef[] = [];
    const tryUnlock = (id: string, condition: boolean) => {
      if (!condition || this.isUnlocked(id)) return;
      const def = ACHIEVEMENT_MAP[id];
      if (!def) return;
      this.state.unlockedIds.push(id);
      newlyUnlocked.push(def);
    };

    tryUnlock('first_flight', this.state.gamesPlayed >= 1);
    tryUnlock('alpha_master', ctx.maxCombo >= 5.0);
    tryUnlock('score_1500', ctx.score >= 1500);
    tryUnlock('score_3500', ctx.score >= 3500);
    tryUnlock('wallstreet_survivor', ctx.difficulty === 'wallstreet' && ctx.elapsedSec >= 35);
    tryUnlock('shield_hero', this.state.shieldSaves >= 3);
    tryUnlock('turbo_smasher', this.state.obstaclesSmashed >= 3);
    tryUnlock('daily_pioneer', this.state.dailyCompleted >= 1);
    tryUnlock('history_witness', this.state.scenariosCleared.length >= 1);
    tryUnlock('codex_scholar', ctx.codexUnlockedCount >= 10);
    tryUnlock('veteran_10', this.state.gamesPlayed >= 10);
    tryUnlock('multi_racer', ctx.mode === 'multi');

    // 若玩家尚未配戴任何稱號，自動配戴最新解鎖的第一個稱號
    if (!this.state.equippedAchievementId && newlyUnlocked.length > 0) {
      this.state.equippedAchievementId = newlyUnlocked[0].id;
    }

    this.save();

    const newRank = this.getRankInfo().current;
    return {
      newlyUnlocked,
      rankedUpTo: newRank.id !== prevRank ? newRank : null,
    };
  }

  private load(): PlayerProfileState {
    const base = createDefaultProfile();
    try {
      if (typeof localStorage === 'undefined') return base;
      const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw) as Partial<PlayerProfileState>;
      return {
        totalXp: typeof parsed.totalXp === 'number' && parsed.totalXp >= 0 ? parsed.totalXp : 0,
        gamesPlayed: typeof parsed.gamesPlayed === 'number' ? parsed.gamesPlayed : 0,
        shieldSaves: typeof parsed.shieldSaves === 'number' ? parsed.shieldSaves : 0,
        obstaclesSmashed:
          typeof parsed.obstaclesSmashed === 'number' ? parsed.obstaclesSmashed : 0,
        dailyCompleted: typeof parsed.dailyCompleted === 'number' ? parsed.dailyCompleted : 0,
        scenariosCleared: Array.isArray(parsed.scenariosCleared) ? parsed.scenariosCleared : [],
        unlockedIds: Array.isArray(parsed.unlockedIds)
          ? parsed.unlockedIds.filter((id): id is string => Boolean(ACHIEVEMENT_MAP[id]))
          : [],
        equippedAchievementId:
          typeof parsed.equippedAchievementId === 'string' &&
          ACHIEVEMENT_MAP[parsed.equippedAchievementId]
            ? parsed.equippedAchievementId
            : null,
      };
    } catch {
      return base;
    }
  }

  private save(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(this.state));
      }
    } catch {
      // 忽略私密瀏覽限制
    }
  }
}
