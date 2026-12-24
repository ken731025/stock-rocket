import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MARKET_PALETTES,
  MARKET_THEME_STORAGE_KEY,
  getActiveMarketPalette,
  getActiveMarketTheme,
  loadSavedMarketTheme,
  setActiveMarketTheme,
  toggleActiveMarketTheme,
} from '../game/marketTheme';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => map.set(k, String(v)),
    removeItem: (k: string) => map.delete(k),
    clear: () => map.clear(),
  };
}

describe('美股／台股配色切換 (marketTheme.ts)', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    setActiveMarketTheme('us');
  });

  it('美股與台股色盤的漲跌主色應正確互換', () => {
    expect(MARKET_PALETTES.us.upMain).toBe('#00ff88');
    expect(MARKET_PALETTES.us.downMain).toBe('#ff3366');

    expect(MARKET_PALETTES.tw.upMain).toBe('#ff3b5c');
    expect(MARKET_PALETTES.tw.downMain).toBe('#00e676');
  });

  it('應正確切換並持久化至 localStorage，非法值自動回退美股', () => {
    expect(getActiveMarketTheme()).toBe('us');
    const next = toggleActiveMarketTheme();
    expect(next).toBe('tw');
    expect(localStorage.getItem(MARKET_THEME_STORAGE_KEY)).toBe('tw');
    expect(getActiveMarketPalette().upMain).toBe('#ff3b5c');

    localStorage.setItem(MARKET_THEME_STORAGE_KEY, 'invalid_val');
    expect(loadSavedMarketTheme()).toBe('us');
  });
});
