import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ACHIEVEMENTS,
  ProfileStore,
  RANK_TIERS,
  evaluateRunGrade,
  getRankForXp,
} from '../game/achievements';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => map.set(k, String(v)),
    removeItem: (k: string) => map.delete(k),
    clear: () => map.clear(),
  };
}

describe('投資人段位與成就稱號系統 (achievements.ts)', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('應具備 8 大遞增段位與 12 項唯一成就稱號', () => {
    expect(RANK_TIERS.length).toBe(8);
    for (let i = 1; i < RANK_TIERS.length; i++) {
      expect(RANK_TIERS[i].minXp).toBeGreaterThan(RANK_TIERS[i - 1].minXp);
    }

    expect(ACHIEVEMENTS.length).toBe(12);
    const ids = new Set(ACHIEVEMENTS.map((a) => a.id));
    expect(ids.size).toBe(12);
  });

  it('應依 XP 正確計算段位與進度，並正確評定 S+~C 操盤等級', () => {
    expect(getRankForXp(0).current.name).toBe('嫩韭菜');
    expect(getRankForXp(1800).current.name).toBe('散戶見習生');
    expect(getRankForXp(200000).current.name).toBe('華爾街之神');
    expect(getRankForXp(200000).progressRatio).toBe(1);

    expect(evaluateRunGrade(4000, 5.0, 50).grade).toBe('S+');
    expect(evaluateRunGrade(2200, 3.0, 30).grade).toBe('S');
    expect(evaluateRunGrade(1200, 2.0, 20).grade).toBe('A');
    expect(evaluateRunGrade(500, 1.5, 12).grade).toBe('B');
    expect(evaluateRunGrade(120, 1.0, 5).grade).toBe('C');
  });

  it('結算對局應累積 XP、解鎖對應成就並支援配戴與持久化', () => {
    const store = new ProfileStore();
    const res = store.recordRun({
      score: 1800,
      difficulty: 'trader',
      mode: 'solo',
      runKind: 'daily',
      scenarioId: null,
      maxCombo: 5.0,
      elapsedSec: 28,
      shieldSavesThisRun: 1,
      obstaclesSmashedThisRun: 0,
      codexUnlockedCount: 4,
    });

    const unlockedIds = res.newlyUnlocked.map((a) => a.id);
    expect(unlockedIds).toContain('first_flight');
    expect(unlockedIds).toContain('alpha_master');
    expect(unlockedIds).toContain('score_1500');
    expect(unlockedIds).toContain('daily_pioneer');
    expect(res.rankedUpTo?.name).toBe('散戶見習生');

    const title = store.equipAchievement('alpha_master');
    expect(title).toContain('跟單大師');

    // 重新實例化驗證持久化
    const reloaded = new ProfileStore();
    expect(reloaded.getEquippedTitle()).toContain('跟單大師');
    expect(reloaded.getState().gamesPlayed).toBe(1);
  });
});
