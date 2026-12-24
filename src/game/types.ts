export type GamePhase = 'menu' | 'playing' | 'paused' | 'gameover';

export type DifficultyId = 'retail' | 'trader' | 'wallstreet';

export type MarketEventType =
  | 'NORMAL'
  | 'BULL_RUN'
  | 'FLASH_CRASH'
  | 'WHIPSAW'
  | 'SQUEEZE';

export type TrendDirection = 'up' | 'down';

export interface DifficultyPreset {
  id: DifficultyId;
  label: string;
  baseScrollSpeed: number;
  maxScrollSpeed: number;
  speedRampPerSec: number;
  startHalfWidth: number;
  minHalfWidth: number;
  widthShrinkPerSec: number;
  volatilityScale: number;
  scoreMultiplier: number;
}

export interface MarketEventMeta {
  type: MarketEventType;
  icon: string;
  title: string;
  subtitle: string;
  cssClass: string;
  scoreBonus: number;
}

export interface TrackPoint {
  x: number;
  y: number;
  price: number;
  halfWidth: number;
  trend: TrendDirection;
  eventType: MarketEventType;
  volume: number;
}

export interface TrackSample {
  x: number;
  centerY: number;
  upperY: number;
  lowerY: number;
  halfWidth: number;
  price: number;
  trend: TrendDirection;
  eventType: MarketEventType;
  slope: number;
}

export interface TrailNode {
  x: number;
  y: number;
  thrusting: boolean;
  alphaZone: boolean;
  trend: TrendDirection;
}

export interface PlayerState {
  x: number;
  y: number;
  vy: number;
  angle: number;
  thrusting: boolean;
  hitboxRadius: number;
  combo: number;
  comboCharge: number; // 0 ~ 1
  maxCombo: number;
  inAlphaZone: boolean;
  dangerTop: number; // 0 ~ 1
  dangerBottom: number; // 0 ~ 1
  trail: TrailNode[];
}

export interface CollisionResult {
  collided: boolean;
  hitSide: 'top' | 'bottom' | null;
  normalizedOffset: number; // -1 (top edge) to +1 (bottom edge)
  dangerTop: number; // 0 ~ 1
  dangerBottom: number; // 0 ~ 1
  inAlphaZone: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  awaitingLaunch: boolean;
  price: number;
  changePct: number;
  trend: TrendDirection;
  score: number;
  bestScore: number;
  combo: number;
  comboCharge: number;
  inAlphaZone: boolean;
  elapsedSec: number;
  eventType: MarketEventType;
  peakPrice: number;
  maxCombo: number;
  hitSide: 'top' | 'bottom' | null;
  isNewRecord: boolean;
  bgmEnabled: boolean;
  sfxEnabled: boolean;
}
