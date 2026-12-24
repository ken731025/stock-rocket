import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../game/config';
import { StockMarketGenerator } from '../game/marketGenerator';
import { ObstacleGenerator, getGateRect, getMineCurrentY } from '../game/obstacles';
import { createInitialPlayer, evaluateObstacleCollision } from '../game/physics';

describe('華爾街極限障礙物系統', () => {
  it('僅在最高難度 (wallstreet) 生成障礙物，散戶與操盤難度不生成', () => {
    const market = new StockMarketGenerator({ difficulty: 'trader', seed: 100 });
    market.ensureGeneratedAhead(5000, 275, 20);

    const obsRetail = new ObstacleGenerator();
    obsRetail.reset('retail', 100);
    obsRetail.ensureGeneratedAhead(5000, market, 20);
    expect(obsRetail.getObstacles().length).toBe(0);

    const obsTrader = new ObstacleGenerator();
    obsTrader.reset('trader', 100);
    obsTrader.ensureGeneratedAhead(5000, market, 20);
    expect(obsTrader.getObstacles().length).toBe(0);

    const marketWs = new StockMarketGenerator({ difficulty: 'wallstreet', seed: 100 });
    marketWs.ensureGeneratedAhead(5000, 325, 20);
    const obsWs = new ObstacleGenerator();
    obsWs.reset('wallstreet', 100);
    obsWs.ensureGeneratedAhead(5000, marketWs, 20);
    expect(obsWs.getObstacles().length).toBeGreaterThan(5);
  });

  it('相同種子 (seed) 會產生 100% 同步一致的股票軌道與障礙物位置（多人同步保障）', () => {
    const m1 = new StockMarketGenerator({ difficulty: 'wallstreet', seed: 77777 });
    const m2 = new StockMarketGenerator({ difficulty: 'wallstreet', seed: 77777 });
    m1.ensureGeneratedAhead(6000, 325, 30);
    m2.ensureGeneratedAhead(6000, 325, 30);

    const o1 = new ObstacleGenerator();
    const o2 = new ObstacleGenerator();
    o1.reset('wallstreet', 77777);
    o2.reset('wallstreet', 77777);
    o1.ensureGeneratedAhead(6000, m1, 30);
    o2.ensureGeneratedAhead(6000, m2, 30);

    expect(o1.getObstacles()).toEqual(o2.getObstacles());
  });

  it('所有生成的熔斷雷射閘都嚴格保留安全可通關淨空縫隙', () => {
    const market = new StockMarketGenerator({ difficulty: 'wallstreet', seed: 2026 });
    market.ensureGeneratedAhead(8000, 350, 40);

    const obsGen = new ObstacleGenerator();
    obsGen.reset('wallstreet', 2026);
    obsGen.ensureGeneratedAhead(8000, market, 40);

    const list = obsGen.getObstacles();
    expect(list.length).toBeGreaterThan(10);

    for (const obs of list) {
      expect(obs.x).toBeGreaterThanOrEqual(GAME_CONFIG.obstacleSafeStartX);
      if (obs.kind === 'CIRCUIT_BREAKER') {
        const sample = market.sampleAt(obs.x);
        const totalHeight = sample.halfWidth * 2;
        const clearance = totalHeight - obs.length;
        expect(clearance).toBeGreaterThanOrEqual(GAME_CONFIG.obstacleMinClearancePx - 0.5);
      }
    }
  });

  it('障礙物碰撞檢測能精確分辨熔斷雷射閘與空頭黑天鵝地雷', () => {
    const market = new StockMarketGenerator({ difficulty: 'wallstreet', seed: 999 });
    market.ensureGeneratedAhead(5000, 325, 20);
    const obsGen = new ObstacleGenerator();
    obsGen.reset('wallstreet', 999);
    obsGen.ensureGeneratedAhead(5000, market, 20);

    const list = obsGen.getObstacles();
    const gate = list.find((o) => o.kind === 'CIRCUIT_BREAKER');
    const mine = list.find((o) => o.kind === 'BEAR_MINE');
    expect(gate).toBeDefined();
    expect(mine).toBeDefined();

    // 測試撞到雷射閘中心
    if (gate) {
      const rect = getGateRect(gate);
      const p = createInitialPlayer();
      p.x = gate.x;
      p.y = (rect.top + rect.bottom) * 0.5;
      expect(evaluateObstacleCollision(p, list, 5)).toBe('obstacle_gate');

      // 移到安全另一側應判定無碰撞
      const sample = market.sampleAt(gate.x);
      p.y = gate.side === 'top' ? sample.lowerY - 24 : sample.upperY + 24;
      expect(evaluateObstacleCollision(p, list, 5)).toBeNull();
    }

    // 測試撞到黑天鵝地雷
    if (mine) {
      const p = createInitialPlayer();
      p.x = mine.x;
      p.y = getMineCurrentY(mine, 5);
      expect(evaluateObstacleCollision(p, list, 5)).toBe('obstacle_mine');
    }
  });
});
