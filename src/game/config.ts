import type { DifficultyId, DifficultyPreset, HitCause, MarketEventMeta, MarketEventType } from './types';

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

  // 華爾街極限障礙物參數（確保永遠留有可閃避安全縫隙）
  obstacleSafeStartX: 960, // 開局安全起飛段內不生成障礙物
  obstacleMinGapPx: 330,
  obstacleStartGapMinPx: 410,
  obstacleStartGapMaxPx: 570,
  obstacleMinClearancePx: 76, // 雷射閘另一側至少保留 76px 淨空（> 角色直徑 3 倍）
  obstacleGateWidthPx: 18,
  obstacleMineRadiusPx: 14,
  obstacleMineHitboxPx: 10.5,

  // 多人連線設定
  maxRoomPlayers: 6,
  multiCountdownMs: 3000,
  multiSyncIntervalMs: 50, // 20Hz 狀態廣播
  playerPalette: ['#38bdf8', '#c084fc', '#fbbf24', '#fb923c', '#f472b6', '#2dd4bf'] as const,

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

  // 六大金融主題小道具參數
  powerups: {
    safeStartX: 560, // 開局約 2 秒就出現第一批道具讓玩家體驗
    minGapPx: 360,
    maxGapPx: 540,
    pickupBonusRadius: 8, // 友善大拾取半徑
    shieldInvincibleSec: 1.25, // 破盾免死後的閃爍保護時間
    shieldDuplicateBonus: 150, // 已有護盾重複拾取轉發分數
    turboDurationSec: 3.5,
    turboSpeedScale: 1.55,
    turboScoreMult: 2.0,
    turboEndGraceSec: 0.65, // 加速結束後附贈緩衝無敵，絕不暴斃
    turboSmashBonus: 100, // 衝刺撞碎障礙額外獎分
    dividendBasePoints: 80,
    qeDurationSec: 6.0,
    qeWidthScale: 1.35, // 通道擴寬 +35%
    magnetDurationSec: 7.0,
    magnetRadiusPx: 270,
    magnetPullSpeed: 640,
    slowMoDurationSec: 5.0,
    slowMoSpeedScale: 0.7,
    slowMoDuringTurboBonus: 120,
  },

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
    obstacleGateCore: '#ff2e88',
    obstacleGateGlow: 'rgba(255, 46, 136, 0.65)',
    obstacleMineCore: '#ff3b30',
    obstacleMineAccent: '#fbbf24',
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
    enableObstacles: false,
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
    enableObstacles: false,
  },
  wallstreet: {
    id: 'wallstreet',
    label: '華爾街極限',
    baseScrollSpeed: 325,
    maxScrollSpeed: 490,
    speedRampPerSec: 2.7,
    startHalfWidth: 102,
    minHalfWidth: 74,
    widthShrinkPerSec: 0.65,
    volatilityScale: 1.16,
    scoreMultiplier: 1.5,
    enableObstacles: true,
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

export function formatHitCauseReason(cause: HitCause): string {
  switch (cause) {
    case 'top':
      return '追高爆倉！（撞擊通道上緣）';
    case 'bottom':
      return '斷頭墜毀！（撞擊通道下緣）';
    case 'obstacle_gate':
      return '觸發熔斷！（撞擊雷射閘）';
    case 'obstacle_mine':
      return '遭遇黑天鵝！（撞擊空頭地雷）';
    default:
      return '偏離軌跡・爆倉出局';
  }
}
