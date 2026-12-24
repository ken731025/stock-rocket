import type { MarketColorScheme } from './types';

export const MARKET_THEME_STORAGE_KEY = 'stock_rocket_market_theme_v1';

export interface MarketPalette {
  scheme: MarketColorScheme;
  label: string;
  shortLabel: string;
  upMain: string;
  upGlow: string;
  upFill: string;
  downMain: string;
  downGlow: string;
  downFill: string;
  dangerHatch: string;
}

export const MARKET_PALETTES: Record<MarketColorScheme, MarketPalette> = {
  us: {
    scheme: 'us',
    label: '🇺🇸 美股配色（綠漲紅跌）',
    shortLabel: '🇺🇸 綠漲',
    upMain: '#00ff88',
    upGlow: 'rgba(0, 255, 136, 0.55)',
    upFill: 'rgba(0, 255, 136, 0.085)',
    downMain: '#ff3366',
    downGlow: 'rgba(255, 51, 102, 0.58)',
    downFill: 'rgba(255, 51, 102, 0.095)',
    dangerHatch: 'rgba(255, 51, 102, 0.08)',
  },
  tw: {
    scheme: 'tw',
    label: '🇹🇼 台股配色（紅漲綠跌）',
    shortLabel: '🇹🇼 紅漲',
    upMain: '#ff3b5c',
    upGlow: 'rgba(255, 59, 92, 0.58)',
    upFill: 'rgba(255, 59, 92, 0.095)',
    downMain: '#00e676',
    downGlow: 'rgba(0, 230, 118, 0.52)',
    downFill: 'rgba(0, 230, 118, 0.085)',
    dangerHatch: 'rgba(0, 230, 118, 0.08)',
  },
};

let activeScheme: MarketColorScheme = loadSavedMarketTheme();

export function isValidMarketTheme(val: unknown): val is MarketColorScheme {
  return val === 'us' || val === 'tw';
}

export function loadSavedMarketTheme(): MarketColorScheme {
  try {
    if (typeof localStorage === 'undefined') return 'us';
    const raw = localStorage.getItem(MARKET_THEME_STORAGE_KEY);
    return isValidMarketTheme(raw) ? raw : 'us';
  } catch {
    return 'us';
  }
}

export function getActiveMarketTheme(): MarketColorScheme {
  return activeScheme;
}

export function getActiveMarketPalette(): MarketPalette {
  return MARKET_PALETTES[activeScheme];
}

export function setActiveMarketTheme(scheme: MarketColorScheme): MarketColorScheme {
  const safe: MarketColorScheme = isValidMarketTheme(scheme) ? scheme : 'us';
  activeScheme = safe;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MARKET_THEME_STORAGE_KEY, safe);
    }
  } catch {
    // 忽略私密瀏覽限制
  }
  applyMarketThemeToDocument(safe);
  return safe;
}

export function toggleActiveMarketTheme(): MarketColorScheme {
  return setActiveMarketTheme(activeScheme === 'us' ? 'tw' : 'us');
}

export function applyMarketThemeToDocument(scheme: MarketColorScheme = activeScheme): void {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.dataset.marketTheme = scheme;
  }
}
