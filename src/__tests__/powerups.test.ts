import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../game/config';
import { StockMarketGenerator } from '../game/marketGenerator';
import { ObstacleGenerator } from '../game/obstacles';
import {
  collectTouchingPowerups,
  createInitialPlayer,
  evaluateTrackCollision,
} from '../game/physics';
import { PowerupGenerator, applyMagnetPull } from '../game/powerups';

describe('六大金融主題小道具系統', () => {
  it('相同種子 (seed) 會產生 100% 同步一致的道具配置（多人連線同步保障）', () => {
    const m1 = new StockMarketGenerator({ difficulty: 'wallstreet', seed: 88888 });
    const m2 = new StockMarketGenerator({ difficulty: 'wallstreet', seed: 88888 });
    m1.ensureGeneratedAhead(6000, 325, 25);
    m2.ensureGeneratedAhead(6000, 325, 25);

    const o1 = new ObstacleGenerator();
    const o2 = new ObstacleGenerator();
    o1.reset('wallstreet', 88888);
    o2.reset('wallstreet', 88888);
    o1.ensureGeneratedAhead(6000, m1, 25);
    o2.ensureGeneratedAhead(6000, m2, 25);

    const p1 = new PowerupGenerator();
    const p2 = new PowerupGenerator();
    p1.reset(88888);
    p2.reset(88888);
    p1.ensureGeneratedAhead(6000, m1, o1.getObstacles());
    p2.ensureGeneratedAhead(6000, m2, o2.getObstacles());

    expect(p1.getItems().length).toBeGreaterThan(10);
    expect(p1.getItems()).toEqual(p2.getItems());
  });

  it('所有生成的道具都落在通道安全內圈且能被正確拾取', () => {
    const market = new StockMarketGenerator({ difficulty: 'trader', seed: 12345 });
    market.ensureGeneratedAhead(6000, 275, 20);

    const gen = new PowerupGenerator();
    gen.reset(12345);
    gen.ensureGeneratedAhead(6000, market, []);

    const items = gen.getItems();
    expect(items.length).toBeGreaterThan(8);

    for (const item of items) {
      const sample = market.sampleAt(item.x);
      expect(item.y).toBeGreaterThan(sample.upperY);
      expect(item.y).toBeLessThan(sample.lowerY);
    }

    // 測試玩家飛到第一顆道具上時能被拾取且標記為 collected
    const target = items[0];
    const player = createInitialPlayer();
    player.x = target.x;
    player.y = target.y;

    const picked = collectTouchingPowerups(player, items);
    expect(picked.length).toBeGreaterThanOrEqual(1);
    expect(target.collected).toBe(true);
    // 重複檢查不應再次拾取同一顆
    expect(collectTouchingPowerups(player, items).find((p) => p.id === target.id)).toBeUndefined();
  });

  it('🧲 籌碼磁鐵會將範圍內的金幣與道具高速拉向玩家，不影響範圍外道具', () => {
    const nearItem = {
      id: 1,
      kind: 'DIVIDEND' as const,
      x: 200,
      y: 0,
      radius: 13,
      bobPhase: 0,
      collected: false,
    };
    const farItem = {
      id: 2,
      kind: 'SHIELD' as const,
      x: 700,
      y: 0,
      radius: 17,
      bobPhase: 0,
      collected: false,
    };

    const items = [nearItem, farItem];
    applyMagnetPull(items, 100, 0, 0.1);

    expect(nearItem.x).toBeLessThan(200);
    expect(farItem.x).toBe(700);
  });

  it('📈 量化寬鬆 QE 擴寬係數會同步放寬通道上下碰撞安全邊界', () => {
    const sample = {
      x: 300,
      centerY: 0,
      upperY: -100,
      lowerY: 100,
      halfWidth: 100,
      price: 100,
      trend: 'up' as const,
      eventType: 'NORMAL' as const,
      slope: 0,
    };

    const player = createInitialPlayer();
    player.y = -95; // 正常 halfWidth=100 時 (y - 12 = -107 <= -100) 會撞上緣

    expect(evaluateTrackCollision(player, sample, 1.0).collided).toBe(true);
    // 開啟 QE (1.35x -> halfWidth=135) 後，y=-95 完全安全！
    expect(
      evaluateTrackCollision(player, sample, GAME_CONFIG.powerups.qeWidthScale).collided
    ).toBe(false);
  });
});
