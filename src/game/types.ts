export type GamePhase = 'menu' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'solo' | 'multi';

export type RunKind = 'classic' | 'daily' | 'scenario';

export type ScenarioId = 'covid_2020' | 'gme_2021' | 'ai_2024' | 'lehman_2008';

export type MarketColorScheme = 'us' | 'tw';

export type EmoteId = 'moon' | 'diamond' | 'panic' | 'laugh';

export interface ActiveEmoteBubble {
  playerId: string;
  emoteId: EmoteId;
  text: string;
  life: number;
  maxLife: number;
}

export type DifficultyId = 'retail' | 'trader' | 'wallstreet';

export type SkinId =
  | 'classic'
  | 'bull'
  | 'doge'
  | 'lucky_cat'
  | 'diamond_ninja'
  | 'quant_mecha'
  | 'tycoon'
  | 'phantom';

export type MarketEventType =
  | 'NORMAL'
  | 'BULL_RUN'
  | 'FLASH_CRASH'
  | 'WHIPSAW'
  | 'SQUEEZE';

export type TrendDirection = 'up' | 'down';

export type HitCause = 'top' | 'bottom' | 'obstacle_gate' | 'obstacle_mine' | null;

export type ObstacleKind = 'CIRCUIT_BREAKER' | 'BEAR_MINE';

export type PowerupKind =
  | 'SHIELD'
  | 'TURBO'
  | 'DIVIDEND'
  | 'QE_EXPAND'
  | 'MAGNET'
  | 'SLOW_MO'
  | 'FUD_BOMB';

export interface PowerupItem {
  id: number;
  kind: PowerupKind;
  x: number;
  y: number;
  radius: number;
  bobPhase: number;
  collected: boolean;
}

export interface ActiveBuffs {
  hasShield: boolean;
  invincibleSec: number;
  turboSec: number;
  qeSec: number;
  magnetSec: number;
  slowMoSec: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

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
  enableObstacles: boolean;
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

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  x: number;
  // 熔斷雷射閘專用
  side?: 'top' | 'bottom';
  width: number;
  length: number;
  anchorY: number;
  // 空頭黑天鵝地雷專用
  baseY: number;
  radius: number;
  hitboxRadius: number;
  patrolAmp: number;
  patrolSpeed: number;
  patrolPhase: number;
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
  hitCause: HitCause;
  normalizedOffset: number; // -1 (top edge) to +1 (bottom edge)
  dangerTop: number; // 0 ~ 1
  dangerBottom: number; // 0 ~ 1
  inAlphaZone: boolean;
}

export interface ScoreRecord {
  id: string;
  score: number;
  difficulty: DifficultyId;
  mode: GameMode;
  playerName: string;
  peakPrice: number;
  finalPrice: number;
  maxCombo: number;
  elapsedSec: number;
  hitReason: string;
  playedAtIso: string;
}

export interface RoomMember {
  id: string;
  name: string;
  color: string;
  skinId?: SkinId;
  isHost: boolean;
  alive: boolean;
  score: number;
  elapsedSec: number;
  hitReason: string;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  color: string;
  skinId?: SkinId;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  vy: number;
  angle: number;
  targetAngle: number;
  thrusting: boolean;
  alive: boolean;
  score: number;
  elapsedSec: number;
  hitReason: string;
  trail: { x: number; y: number }[];
}

export type LobbyStatus = 'idle' | 'connecting' | 'in_room' | 'playing' | 'error';

export interface RoomSnapshot {
  status: LobbyStatus;
  roomCode: string;
  isHost: boolean;
  selfId: string;
  difficulty: DifficultyId;
  brawlMode: boolean;
  members: RoomMember[];
  errorMessage: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  runKind: RunKind;
  scenarioId: ScenarioId | null;
  scenarioProgress: number;
  scenarioBanner: { title: string; subtitle: string } | null;
  dailyDateKey: string;
  difficulty: DifficultyId;
  marketTheme: MarketColorScheme;
  awaitingLaunch: boolean;
  countdownSec: number | null;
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
  hitCause: HitCause;
  hitReason: string;
  isNewRecord: boolean;
  bgmEnabled: boolean;
  sfxEnabled: boolean;
  spectatingName: string | null;
  liveStandings: RoomMember[];
  isHost: boolean;
  selfId: string;
  buffs: ActiveBuffs;
  canQuizRevive: boolean;
  reviewCardId: string | null;
  reviewCardIsNew: boolean;
  codexUnlockedCount: number;
  codexTotalCount: number;
  playerName: string;
  skinId: SkinId;
  rankIcon: string;
  rankName: string;
  equippedTitle: string | null;
  newlyUnlockedAchievements: string[];
  fudAlertSec: number;
  fudAttackerName: string | null;
  emoteCooldownSec: number;
}
