import { describe, expect, it, vi } from 'vitest';
import {
  buildShareSummaryText,
  renderShareCardCanvas,
  type ShareCardPayload,
} from '../game/shareCard';

function createMockCanvas() {
  const gradStub = { addColorStop: vi.fn() };
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    roundRect: vi.fn(),
    fillRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillText: vi.fn(),
    createLinearGradient: vi.fn(() => gradStub),
    createRadialGradient: vi.fn(() => gradStub),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    shadowColor: '',
    shadowBlur: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  } as unknown as CanvasRenderingContext2D;

  return {
    width: 0,
    height: 0,
    getContext: vi.fn(() => ctx),
  } as unknown as HTMLCanvasElement;
}

describe('金融戰報圖卡產生器 (shareCard.ts)', () => {
  it('應能無誤繪製 1080x1350 高解析度戰報圖卡並生成分享文案', () => {
    const payload: ShareCardPayload = {
      playerName: '衝月柴犬王',
      skinId: 'doge',
      rankIcon: '🦈',
      rankName: '華爾街鯊魚',
      equippedTitle: '🎯 跟單大師',
      modeLabel: '每日統一盤 2026-12-25',
      score: 2680,
      bestScore: 2680,
      isNewRecord: true,
      peakPrice: 188.5,
      finalPrice: 162.4,
      maxCombo: 4.5,
      elapsedSec: 48,
      hitReason: '追高撞頂・爆倉出局',
      marketTheme: 'tw',
      dateText: '2026/12/25 01:55:00',
    };

    const canvas = createMockCanvas();
    expect(() => renderShareCardCanvas(canvas, payload)).not.toThrow();
    expect(canvas.width).toBe(1080);
    expect(canvas.height).toBe(1350);

    const summary = buildShareSummaryText(payload);
    expect(summary).toContain('衝月柴犬');
    expect(summary).toContain('2,680');
    expect(summary).toContain('評級 S');
  });
});
