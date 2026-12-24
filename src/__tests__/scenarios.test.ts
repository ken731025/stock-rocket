import { describe, expect, it } from 'vitest';
import { StockMarketGenerator, getFeasibleSlopeBounds } from '../game/marketGenerator';
import {
  HISTORICAL_SCENARIOS,
  getDailyChallengeSeed,
  getScenarioPhaseAt,
} from '../game/scenarios';

describe('每日統一挑戰盤與 4 大歷史名場面劇本 (scenarios.ts)', () => {
  it('每日挑戰盤同日期應產生 100% 相同種子，不同日期產生不同種子', () => {
    const seedA1 = getDailyChallengeSeed('2026-12-25');
    const seedA2 = getDailyChallengeSeed('2026-12-25');
    const seedB = getDailyChallengeSeed('2026-12-26');

    expect(seedA1).toBe(seedA2);
    expect(seedA1).not.toBe(seedB);
    expect(seedA1).toBeGreaterThan(0);
  });

  it('4 大歷史名場面劇本生成出的軌道應 100% 符合火箭物理可通關斜率上限', () => {
    expect(HISTORICAL_SCENARIOS.length).toBe(4);

    for (const sc of HISTORICAL_SCENARIOS) {
      const gen = new StockMarketGenerator({
        difficulty: sc.difficulty,
        seed: sc.seed,
        scenarioId: sc.id,
      });
      const speed = 320;
      gen.ensureGeneratedAhead(sc.targetSurviveX + 1000, speed, 30);

      const pts = gen.getPoints();
      expect(pts.length).toBeGreaterThan(100);
      expect(getScenarioPhaseAt(sc, 1000)).not.toBeNull();

      const { minUpSlope, maxDownSlope } = getFeasibleSlopeBounds(speed);
      for (let i = 1; i < pts.length; i++) {
        const dx = pts[i].x - pts[i - 1].x;
        const slope = (pts[i].y - pts[i - 1].y) / dx;
        expect(slope).toBeGreaterThanOrEqual(minUpSlope - 0.08);
        expect(slope).toBeLessThanOrEqual(maxDownSlope + 0.08);
      }
    }
  });
});
