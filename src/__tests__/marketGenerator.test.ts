import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../game/config';
import { StockMarketGenerator, getFeasibleSlopeBounds } from '../game/marketGenerator';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('StockMarketGenerator', () => {
  it('生成的股票節點嚴格往右遞增且漲跌方向與 Y 軸延伸一致', () => {
    const gen = new StockMarketGenerator({ difficulty: 'trader', rng: createSeededRng(42) });
    gen.ensureGeneratedAhead(6000, 275, 25);

    const pts = gen.getPoints();
    expect(pts.length).toBeGreaterThan(150);

    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      expect(curr.x).toBeGreaterThan(prev.x);

      const dy = curr.y - prev.y;
      if (dy <= 0) {
        // 往右上延伸 -> 上漲綠色 ('up')
        expect(curr.trend).toBe('up');
        expect(curr.price).toBeGreaterThanOrEqual(prev.price - 0.01);
      } else {
        // 往右下延伸 -> 下跌紅色 ('down')
        expect(curr.trend).toBe('down');
        expect(curr.price).toBeLessThanOrEqual(prev.price + 0.01);
      }
    }
  });

  it('所有生成線段的斜率都落在火箭物理可通關的安全範圍內', () => {
    const scrollSpeed = 340;
    const gen = new StockMarketGenerator({ difficulty: 'wallstreet', rng: createSeededRng(99) });
    gen.ensureGeneratedAhead(9000, scrollSpeed, 45);

    const { minUpSlope, maxDownSlope } = getFeasibleSlopeBounds(scrollSpeed);
    const pts = gen.getPoints();

    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      if (curr.x <= GAME_CONFIG.launchRunwayDistance) continue;

      const slope = (curr.y - prev.y) / (curr.x - prev.x);
      expect(slope).toBeGreaterThanOrEqual(minUpSlope - 1e-6);
      expect(slope).toBeLessThanOrEqual(maxDownSlope + 1e-6);
      expect(curr.halfWidth).toBeGreaterThanOrEqual(GAME_CONFIG.absoluteMinHalfWidth);
    }
  });

  it('sampleAt 線性插值能準確計算中點與上下邊界', () => {
    const gen = new StockMarketGenerator({ difficulty: 'trader', rng: createSeededRng(7) });
    gen.ensureGeneratedAhead(3000, 275, 10);

    const pts = gen.getPoints();
    const a = pts[40];
    const b = pts[41];
    const midX = (a.x + b.x) / 2;
    const sample = gen.sampleAt(midX);

    expect(sample.centerY).toBeCloseTo((a.y + b.y) / 2, 5);
    expect(sample.halfWidth).toBeCloseTo((a.halfWidth + b.halfWidth) / 2, 5);
    expect(sample.upperY).toBeCloseTo(sample.centerY - sample.halfWidth, 5);
    expect(sample.lowerY).toBeCloseTo(sample.centerY + sample.halfWidth, 5);
  });

  it('pruneBehind 能安全裁剪左側舊節點而不破壞右側查詢', () => {
    const gen = new StockMarketGenerator({ difficulty: 'trader', rng: createSeededRng(123) });
    gen.ensureGeneratedAhead(4000, 275, 15);
    const beforeSample = gen.sampleAt(2500);

    gen.pruneBehind(1800);
    const afterSample = gen.sampleAt(2500);

    expect(gen.getPoints()[0].x).toBeGreaterThanOrEqual(1700);
    expect(afterSample.centerY).toBeCloseTo(beforeSample.centerY, 5);
    expect(afterSample.price).toBeCloseTo(beforeSample.price, 5);
  });
});
