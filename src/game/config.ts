import type { DifficultyId, DifficultyPreset, MarketEventMeta, MarketEventType } from './types';

export const GAME_CONFIG = {
  // 世界與股價座標轉換
  segmentDx: 30,
  startPrice: 100.0,
  minSafePrice: 18.0,
  pixelsPerDollar: 14,

  // 人物位置與碰撞體
  playerScreenXRatio: 0.36, // 畫面偏左中央，右側留出充足走勢預視視野
  playerHitboxRadius: 12,
  maxTrailLength: 42,

  // 火箭物理（按住噴氣往上、放開緩慢降落）
  gravity: 740, // px/s^2 向下重力
  thrustAccel: 1580, // px/s^2 火箭推力加速度（高於重力，淨推力 840）
  recoveryBoost: 1.32, // 正在下墜時點火的額外拉升響應，讓急拉手感更跟手
  releaseUpDamping: 2.2, // 放開空白鍵時，減緩殘餘向上慣性讓轉為降落更俐落
  maxUpSpeed: 360, // px/s 最大上升速度
  maxFallSpeed: 295, // px/s 最大緩降終端速度

  // 通道安全限制（保證 100% 物理可通關）
  maxFeasibleSlopeRatio: 0.66, // 通道斜率最多佔火箭最大爬升/下降能力的 66%
  absoluteMinHalfWidth: 58,
  launchRunwayDistance: 540, // 開局平緩起飛段距離 (px)

  // 攝影機平滑跟隨
  cameraLookAheadPx: 145,
  cameraLerpRate: 5.2,

  // 精準跟單（Alpha Zone）
  alphaZoneThreshold: 0.28, // 離中心線小於半寬 28% 進入精準跟單帶
  maxCombo: 5.0,
  comboChargeRate: 0.42, // 每秒累積量
  comboDecayRate: 0.32, // 離開時每秒緩降量

  // 失敗後重來防誤觸冷卻時間 (ms)
  restartLockoutMs: 360,

  // 視覺配色（暗黑金融霓虹，上漲綠、下跌紅）
  colors: {
    bgTop: '#040710',
    bgBottom: '#0b1224',
    gridMinor: 'rgba(148, 163, 184, 0.055)',
    gridMajor: 'rgba(148, 163, 184, 0.13)',
    axisText: 'rgba(148, 163, 184, 0.52)',
    upMain: '#00ff88',
    upGlow: 'rgba(0, 255, 136, 0.55)',
    upFill: 'rgba(0, 255, 136, 0.085)',
    downMain: '#ff3366',
    downGlow: 'rgba(255, 51, 102, 0.58)',
    downFill: 'rgba(255, 51, 102, 0.095)',
    dangerMask: 'rgba(12, 6, 18, 0.76)',
    dangerHatch: 'rgba(255, 51, 102, 0.08)',
    alphaGold: '#fbbf24',
    cyanAccent: '#38bdf8',
  },
} as const;

export const DIFFICULTY_PRESETS: Record<DifficultyId, DifficultyPreset> = {
  retail: {
    id: 'retail',
    label: '散戶新手',
    baseScrollSpeed: 235,
    maxScrollSpeed: 345,
    speedRampPerSec: 1.5,
    startHalfWidth: 136,
    minHalfWidth: 94,
    widthShrinkPerSec: 0.45,
    volatilityScale: 0.82,
    scoreMultiplier: 0.85,
  },
  trader: {
    id: 'trader',
    label: '專業操盤',
    baseScrollSpeed: 275,
    maxScrollSpeed: 415,
    speedRampPerSec: 2.1,
    startHalfWidth: 116,
    minHalfWidth: 78,
    widthShrinkPerSec: 0.62,
    volatilityScale: 1.0,
    scoreMultiplier: 1.0,
  },
  wallstreet: {
    id: 'wallstreet',
    label: '華爾街極限',
    baseScrollSpeed: 325,
    maxScrollSpeed: 490,
    speedRampPerSec: 2.7,
    startHalfWidth: 98,
    minHalfWidth: 68,
    widthShrinkPerSec: 0.78,
    volatilityScale: 1.18,
    scoreMultiplier: 1.35,
  },
};

export const MARKET_EVENTS: Record<MarketEventType, MarketEventMeta> = {
  NORMAL: {
    type: 'NORMAL',
    icon: '●',
    title: '盤整蓄勢中',
    subtitle: '綠紅交錯・貼近中軸累積倍率',
    cssClass: 'event-normal',
    scoreBonus: 1.0,
  },
  BULL_RUN: {
    type: 'BULL_RUN',
    icon: '🚀',
    title: '財報超預期｜多頭飆漲',
    subtitle: '連續綠線往右上延伸・持續噴射拉升！',
    cssClass: 'event-bull',
    scoreBonus: 1.25,
  },
  FLASH_CRASH: {
    type: 'FLASH_CRASH',
    icon: '📉',
    title: '突發利空｜大盤閃崩',
    subtitle: '紅線急促下殺・放手緩降並控制落點！',
    cssClass: 'event-crash',
    scoreBonus: 1.25,
  },
  WHIPSAW: {
    type: 'WHIPSAW',
    icon: '⚡',
    title: '多空激戰｜劇烈震盪',
    subtitle: '高頻上下反轉・小心來回雙巴！',
    cssClass: 'event-whipsaw',
    scoreBonus: 1.5,
  },
  SQUEEZE: {
    type: 'SQUEEZE',
    icon: '🎯',
    title: '布林收斂｜狹窄通道',
    subtitle: '通道收窄・精細微操享 x2 獎勵！',
    cssClass: 'event-squeeze',
    scoreBonus: 2.0,
  },
};
