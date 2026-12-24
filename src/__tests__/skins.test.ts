import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SKIN_ID,
  SKIN_CATALOG,
  SKIN_STORAGE_KEY,
  drawPilotSprite,
  getSkinById,
  isValidSkinId,
  loadSavedSkinId,
  normalizeSkinId,
  saveSkinId,
} from '../game/skins';
import type { SkinId } from '../game/types';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };
}

function createMockCanvasContext(): CanvasRenderingContext2D {
  const gradStub = { addColorStop: vi.fn() };
  return {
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
    createLinearGradient: vi.fn(() => gradStub),
    createRadialGradient: vi.fn(() => gradStub),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    shadowColor: '',
    shadowBlur: 0,
  } as unknown as CanvasRenderingContext2D;
}

describe('人物造型與皮膚系統 (skins.ts)', () => {
  beforeEach(() => {
    const mem = createMemoryStorage();
    vi.stubGlobal('localStorage', mem);
  });

  it('應提供 8 款唯一 ID 且欄位完整的免費皮膚', () => {
    expect(SKIN_CATALOG.length).toBe(8);
    const ids = new Set(SKIN_CATALOG.map((s) => s.id));
    expect(ids.size).toBe(8);

    for (const skin of SKIN_CATALOG) {
      expect(skin.name.length).toBeGreaterThan(0);
      expect(skin.badge.length).toBeGreaterThan(0);
      expect(skin.tagline.length).toBeGreaterThan(0);
      expect(skin.flameStops.length).toBe(3);
      expect(skin.particleColors.length).toBe(3);
      expect(skin.trailThrustRgb.split(',').length).toBe(3);
      expect(skin.trailGlideRgb.split(',').length).toBe(3);
    }
  });

  it('應正確校驗與正規化無效皮膚 ID，並回退至預設經典款', () => {
    expect(isValidSkinId('doge')).toBe(true);
    expect(isValidSkinId('bull')).toBe(true);
    expect(isValidSkinId('unknown_skin')).toBe(false);
    expect(isValidSkinId(null)).toBe(false);

    expect(normalizeSkinId('phantom')).toBe('phantom');
    expect(normalizeSkinId('invalid')).toBe(DEFAULT_SKIN_ID);
    expect(getSkinById('invalid').id).toBe(DEFAULT_SKIN_ID);
    expect(getSkinById('lucky_cat').name).toContain('招財貓');
  });

  it('應將所選皮膚正確寫入與讀取 localStorage，遇到損毀值自動回退', () => {
    expect(loadSavedSkinId()).toBe(DEFAULT_SKIN_ID);

    const saved = saveSkinId('doge');
    expect(saved).toBe('doge');
    expect(localStorage.getItem(SKIN_STORAGE_KEY)).toBe('doge');
    expect(loadSavedSkinId()).toBe('doge');

    localStorage.setItem(SKIN_STORAGE_KEY, 'corrupted_value');
    expect(loadSavedSkinId()).toBe(DEFAULT_SKIN_ID);

    const fallbackSaved = saveSkinId('not_real' as SkinId);
    expect(fallbackSaved).toBe(DEFAULT_SKIN_ID);
  });

  it('所有 8 款皮膚在一般、點火、無敵加速與遠端模式下都能正常繪製無異常', () => {
    for (const skin of SKIN_CATALOG) {
      const ctx = createMockCanvasContext();
      expect(() =>
        drawPilotSprite(ctx, skin, {
          timeSec: 1.25,
          thrusting: false,
          turbo: false,
          trend: 'up',
          vy: 40,
        })
      ).not.toThrow();

      expect(() =>
        drawPilotSprite(ctx, skin, {
          timeSec: 2.5,
          thrusting: true,
          turbo: false,
          trend: 'down',
          vy: -180,
          scale: 2.15,
        })
      ).not.toThrow();

      expect(() =>
        drawPilotSprite(ctx, skin, {
          timeSec: 3.1,
          thrusting: true,
          turbo: true,
          trend: 'up',
          vy: -20,
          isRemote: true,
        })
      ).not.toThrow();
    }
  });
});
