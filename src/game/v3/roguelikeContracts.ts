import { createSeededRng } from '../prng';

export type ContractId =
  | 'INSIDER_WHISPER'
  | 'DAYTRADER_TWITCH'
  | 'WHALE_SUPPORT'
  | 'LEEK_EDGE_FAITH'
  | 'HFT_OVERCLOCK'
  | 'DIVIDEND_VAMPIRE'
  | 'INFINITE_HEDGE'
  | 'SHORT_COUNTER_STRIKE';

export type ContractRarity = 'rare' | 'epic' | 'cursed';

export interface ContractDef {
  id: ContractId;
  icon: string;
  name: string;
  rarity: ContractRarity;
  buffDesc: string;
  drawbackDesc: string;
  themeColor: string;
}

export const ROGUELIKE_CONTRACTS: readonly ContractDef[] = [
  {
    id: 'INSIDER_WHISPER',
    icon: '🕵️',
    name: '內線交易耳語',
    rarity: 'cursed',
    buffDesc: '提前 5 秒用虛線透視未來 K 線、總分 ×1.35',
    drawbackDesc: 'SEC 證監會警車閃燈追殺，速度太慢直接逮捕！',
    themeColor: '#38bdf8',
  },
  {
    id: 'DAYTRADER_TWITCH',
    icon: '⚡',
    name: '當沖手抖症',
    rarity: 'epic',
    buffDesc: '0.15 秒內快速短點發射買盤光球轟碎障礙、分數 ×1.25',
    drawbackDesc: '長按噴射超過 0.55 秒引擎過熱強制失速！',
    themeColor: '#fbbf24',
  },
  {
    id: 'WHALE_SUPPORT',
    icon: '🐋',
    name: '大戶畫線護盤',
    rarity: 'epic',
    buffDesc: '撞到下軌自動啟動護盤神力彈回安全區（共 3 次）',
    drawbackDesc: '每次護盤必須扣除當前分數 20% 當作護盤資金！',
    themeColor: '#2dd4bf',
  },
  {
    id: 'LEEK_EDGE_FAITH',
    icon: '🥬',
    name: '擦邊韭菜魂',
    rarity: 'cursed',
    buffDesc: '緊貼上下軌危險邊緣飛行時分數直衝 ×5！',
    drawbackDesc: '通道寬度永久縮窄 10%，心跳全程破表！',
    themeColor: '#00ff88',
  },
  {
    id: 'HFT_OVERCLOCK',
    icon: '🏎️',
    name: '高頻極速引擎',
    rarity: 'rare',
    buffDesc: '飛行速度 +22%、Combo 充能速度 ×1.8',
    drawbackDesc: '重力與上下慣性放大 15%，手殘勿試！',
    themeColor: '#c084fc',
  },
  {
    id: 'DIVIDEND_VAMPIRE',
    icon: '🧛',
    name: '股息吸血鬼',
    rarity: 'epic',
    buffDesc: '所有分數與股息收益 ×1.6',
    drawbackDesc: '離開中心 Alpha Zone 時每秒流失 15 分！',
    themeColor: '#f472b6',
  },
  {
    id: 'INFINITE_HEDGE',
    icon: '🛡️',
    name: '無限避險合約',
    rarity: 'rare',
    buffDesc: '每存活 18 秒自動免費再生一層避險護盾',
    drawbackDesc: '保守操作代價：總分倍率固定 ×0.85',
    themeColor: '#60a5fa',
  },
  {
    id: 'SHORT_COUNTER_STRIKE',
    icon: '🐻',
    name: '融券反殺條款',
    rarity: 'rare',
    buffDesc: '下跌行情分數 ×2.2、障礙判定框縮小 18%',
    drawbackDesc: '上漲行情時火箭推力下降 10%',
    themeColor: '#fb7185',
  },
];

export const CONTRACT_MAP: Record<ContractId, ContractDef> = ROGUELIKE_CONTRACTS.reduce(
  (acc, c) => {
    acc[c.id] = c;
    return acc;
  },
  {} as Record<ContractId, ContractDef>
);

export interface RoguelikeModifiers {
  scoreMultiplier: number;
  edgeDangerScoreMultiplier: number;
  downTrendBonusMult: number;
  corridorScale: number;
  speedScale: number;
  gravityScale: number;
  upTrendThrustScale: number;
  comboChargeScale: number;
  obstacleHitboxScale: number;
  insiderPreviewSec: number;
  secCarActive: boolean;
  daytraderActive: boolean;
  daytraderOverheatLimitSec: number;
  whaleSavesRemaining: number;
  autoShieldIntervalSec: number | null;
  passiveScoreDrainPerSec: number;
}

export interface SecPoliceState {
  active: boolean;
  distanceBehindPx: number; // <= 24 逮捕！
  sirenPhase: number;
  heatLevel: number; // 0 ~ 1
  busted: boolean;
}

export interface DaytraderPulse {
  id: number;
  x: number;
  y: number;
  vx: number;
  radius: number;
  lifeSec: number;
}

export interface RoguelikeUpdateParams {
  dt: number;
  elapsedSec: number;
  playerX: number;
  playerY: number;
  thrusting: boolean;
  scrollSpeed: number;
  baseScrollSpeed: number;
  inAlphaZone: boolean;
  nearDangerEdge: boolean;
}

export interface RoguelikeUpdateResult {
  draftTriggered: boolean;
  secBusted: boolean;
  daytraderOverheated: boolean;
  firedPulse: boolean;
  autoShieldGranted: boolean;
  scoreDrainAmount: number;
  effectiveScoreMultiplier: number;
  floatingText: string | null;
}

export interface WhaleSaveResult {
  saved: boolean;
  scoreDeducted: number;
  remainingSaves: number;
  message: string;
}

/**
 * 黑市操盤手 Roguelike 交易契約系統
 * - 每 25 秒觸發一次三選一契約抽卡，疊加多張超狂增益＋副作用修飾器
 * - 支援《大戶畫線護盤》下軌免死扣分、《內線交易》SEC 警車追殺、《當沖手抖症》短點光球＋長按過熱
 */
export class RoguelikeManager {
  private rng: () => number = Math.random;
  private enabled = true;
  private draftIntervalSec = 25;
  private nextDraftSec = 25;
  private draftPending = false;
  private draftChoices: ContractDef[] = [];
  private activeIds: ContractId[] = [];
  private whaleSavesRemaining = 0;
  private autoShieldTimerSec = 0;
  private holdThrustSec = 0;
  private wasThrusting = false;
  private nextPulseId = 1;
  private pulses: DaytraderPulse[] = [];
  private secPolice: SecPoliceState = {
    active: false,
    distanceBehindPx: 190,
    sirenPhase: 0,
    heatLevel: 0,
    busted: false,
  };
  private modifiers: RoguelikeModifiers = this.computeModifiers();

  constructor(seed?: number) {
    if (seed !== undefined) {
      this.rng = createSeededRng((seed ^ 0xc2b2ae35) >>> 0);
    }
  }

  public reset(options?: { seed?: number; enabled?: boolean; draftIntervalSec?: number }): void {
    this.enabled = options?.enabled ?? true;
    this.draftIntervalSec = options?.draftIntervalSec ?? 25;
    this.nextDraftSec = this.draftIntervalSec;
    this.rng =
      options?.seed !== undefined
        ? createSeededRng((options.seed ^ 0xc2b2ae35) >>> 0)
        : Math.random;
    this.draftPending = false;
    this.draftChoices = [];
    this.activeIds = [];
    this.whaleSavesRemaining = 0;
    this.autoShieldTimerSec = 0;
    this.holdThrustSec = 0;
    this.wasThrusting = false;
    this.nextPulseId = 1;
    this.pulses = [];
    this.secPolice = {
      active: false,
      distanceBehindPx: 190,
      sirenPhase: 0,
      heatLevel: 0,
      busted: false,
    };
    this.modifiers = this.computeModifiers();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isDraftPending(): boolean {
    return this.draftPending;
  }

  public getDraftChoices(): readonly ContractDef[] {
    return this.draftChoices;
  }

  public getActiveContracts(): readonly ContractDef[] {
    return this.activeIds.map((id) => CONTRACT_MAP[id]);
  }

  public hasContract(id: ContractId): boolean {
    return this.activeIds.includes(id);
  }

  public getModifiers(): Readonly<RoguelikeModifiers> {
    return this.modifiers;
  }

  public getSecPoliceState(): Readonly<SecPoliceState> {
    return this.secPolice;
  }

  public getPulses(): readonly DaytraderPulse[] {
    return this.pulses;
  }

  /**
   * 立即觸發三選一契約抽卡（若剩餘未選契約不足 3 張則全數提供）
   */
  public openDraft(): readonly ContractDef[] {
    const pool = ROGUELIKE_CONTRACTS.filter((c) => !this.activeIds.includes(c.id));
    if (pool.length === 0) {
      this.draftPending = false;
      this.draftChoices = [];
      return this.draftChoices;
    }

    const shuffled = [...pool];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const tmp = shuffled[i];
      shuffled[i] = shuffled[j];
      shuffled[j] = tmp;
    }

    this.draftChoices = shuffled.slice(0, Math.min(3, shuffled.length));
    this.draftPending = true;
    return this.draftChoices;
  }

  /**
   * 玩家從三張契約中選取一張，立即生效並重算疊加修飾器
   */
  public pickContract(id: ContractId): boolean {
    if (!CONTRACT_MAP[id]) return false;
    if (this.activeIds.includes(id)) {
      this.draftPending = false;
      this.draftChoices = [];
      return false;
    }

    this.activeIds.push(id);
    if (id === 'WHALE_SUPPORT') {
      this.whaleSavesRemaining += 3;
    }
    if (id === 'INSIDER_WHISPER') {
      this.secPolice.active = true;
      this.secPolice.distanceBehindPx = 190;
      this.secPolice.busted = false;
    }
    if (id === 'INFINITE_HEDGE') {
      this.autoShieldTimerSec = 0;
    }

    this.draftPending = false;
    this.draftChoices = [];
    this.modifiers = this.computeModifiers();
    return true;
  }

  /**
   * 《大戶畫線護盤》下軌防爆倉觸發：扣除 20% 當前分數換取免死反彈
   */
  public triggerWhaleSupportSave(currentScore: number): WhaleSaveResult {
    if (!this.hasContract('WHALE_SUPPORT') || this.whaleSavesRemaining <= 0) {
      return {
        saved: false,
        scoreDeducted: 0,
        remainingSaves: 0,
        message: '護盤資金已用罄！',
      };
    }

    this.whaleSavesRemaining -= 1;
    const scoreDeducted = Math.floor(Math.max(0, currentScore) * 0.2);
    this.modifiers = this.computeModifiers();
    return {
      saved: true,
      scoreDeducted,
      remainingSaves: this.whaleSavesRemaining,
      message: `🐋 大戶畫線護盤！消耗 ${scoreDeducted} 分強拉 K 線（剩 ${this.whaleSavesRemaining} 次）`,
    };
  }

  public update(params: RoguelikeUpdateParams): RoguelikeUpdateResult {
    const {
      dt,
      elapsedSec,
      playerX,
      playerY,
      thrusting,
      scrollSpeed,
      baseScrollSpeed,
      inAlphaZone,
      nearDangerEdge,
    } = params;

    const res: RoguelikeUpdateResult = {
      draftTriggered: false,
      secBusted: false,
      daytraderOverheated: false,
      firedPulse: false,
      autoShieldGranted: false,
      scoreDrainAmount: 0,
      effectiveScoreMultiplier: this.modifiers.scoreMultiplier,
      floatingText: null,
    };

    if (!this.enabled) return res;

    // 1) 每 25 秒觸發三選一抽卡
    if (!this.draftPending && elapsedSec >= this.nextDraftSec) {
      this.nextDraftSec += this.draftIntervalSec;
      const choices = this.openDraft();
      if (choices.length > 0) {
        res.draftTriggered = true;
        res.floatingText = '🃏 黑市契約抽卡時間！三選一打造外掛 Build！';
      }
    }

    // 2) 《內線交易耳語》SEC 證監會警車追殺
    if (this.secPolice.active && !this.secPolice.busted) {
      this.secPolice.sirenPhase += dt * 10;
      const speedRatio = scrollSpeed / Math.max(1, baseScrollSpeed);
      if (speedRatio < 0.96) {
        // 開太慢（例如吃了慢動作）SEC 警車急速逼近
        this.secPolice.distanceBehindPx -= (115 + (1 - speedRatio) * 180) * dt;
      } else {
        // 高速逃逸拉開警車，但始終維持壓迫感
        this.secPolice.distanceBehindPx = Math.min(210, this.secPolice.distanceBehindPx + 24 * dt);
      }
      this.secPolice.heatLevel = Math.max(
        0,
        Math.min(1, 1 - (this.secPolice.distanceBehindPx - 24) / 166)
      );
      if (this.secPolice.distanceBehindPx <= 24) {
        this.secPolice.busted = true;
        res.secBusted = true;
        res.floatingText = '🚔 遭 SEC 證監會當場逮捕！內線交易罪名成立！';
      }
    }

    // 3) 《當沖手抖症》短點發射買盤光球＋長按 > 0.55s 引擎過熱
    if (this.modifiers.daytraderActive) {
      if (thrusting) {
        this.holdThrustSec += dt;
        if (this.holdThrustSec > this.modifiers.daytraderOverheatLimitSec) {
          res.daytraderOverheated = true;
        }
      } else {
        if (this.wasThrusting && this.holdThrustSec > 0 && this.holdThrustSec <= 0.16) {
          this.pulses.push({
            id: this.nextPulseId++,
            x: playerX + 18,
            y: playerY,
            vx: scrollSpeed + 540,
            radius: 10,
            lifeSec: 1.1,
          });
          res.firedPulse = true;
        }
        this.holdThrustSec = 0;
      }
      this.wasThrusting = thrusting;
    }

    // 更新買盤光球
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i];
      p.x += p.vx * dt;
      p.lifeSec -= dt;
      if (p.lifeSec <= 0) {
        this.pulses.splice(i, 1);
      }
    }

    // 4) 《無限避險合約》每 18 秒自動免費再生護盾
    if (this.modifiers.autoShieldIntervalSec !== null) {
      this.autoShieldTimerSec += dt;
      if (this.autoShieldTimerSec >= this.modifiers.autoShieldIntervalSec) {
        this.autoShieldTimerSec -= this.modifiers.autoShieldIntervalSec;
        res.autoShieldGranted = true;
        res.floatingText = '🛡️ 無限避險自動續保！免費護盾再生！';
      }
    }

    // 5) 《股息吸血鬼》離開 Alpha Zone 流失分數
    if (this.modifiers.passiveScoreDrainPerSec > 0 && !inAlphaZone) {
      res.scoreDrainAmount = this.modifiers.passiveScoreDrainPerSec * dt;
    }

    // 6) 《擦邊韭菜魂》貼邊分數 ×5
    const edgeBonus = nearDangerEdge ? this.modifiers.edgeDangerScoreMultiplier : 1.0;
    res.effectiveScoreMultiplier =
      Math.round(this.modifiers.scoreMultiplier * edgeBonus * 100) / 100;

    return res;
  }

  private computeModifiers(): RoguelikeModifiers {
    let scoreMultiplier = 1.0;
    let edgeDangerScoreMultiplier = 1.0;
    let downTrendBonusMult = 1.0;
    let corridorScale = 1.0;
    let speedScale = 1.0;
    let gravityScale = 1.0;
    let upTrendThrustScale = 1.0;
    let comboChargeScale = 1.0;
    let obstacleHitboxScale = 1.0;
    let insiderPreviewSec = 0;
    let secCarActive = false;
    let daytraderActive = false;
    let autoShieldIntervalSec: number | null = null;
    let passiveScoreDrainPerSec = 0;

    for (const id of this.activeIds) {
      switch (id) {
        case 'INSIDER_WHISPER':
          insiderPreviewSec = 5.0;
          scoreMultiplier *= 1.35;
          secCarActive = true;
          break;
        case 'DAYTRADER_TWITCH':
          daytraderActive = true;
          scoreMultiplier *= 1.25;
          break;
        case 'WHALE_SUPPORT':
          // 次數由 whaleSavesRemaining 追蹤
          break;
        case 'LEEK_EDGE_FAITH':
          edgeDangerScoreMultiplier *= 5.0;
          corridorScale *= 0.9;
          break;
        case 'HFT_OVERCLOCK':
          speedScale *= 1.22;
          comboChargeScale *= 1.8;
          gravityScale *= 1.15;
          break;
        case 'DIVIDEND_VAMPIRE':
          scoreMultiplier *= 1.6;
          passiveScoreDrainPerSec += 15;
          break;
        case 'INFINITE_HEDGE':
          autoShieldIntervalSec = 18;
          scoreMultiplier *= 0.85;
          break;
        case 'SHORT_COUNTER_STRIKE':
          downTrendBonusMult *= 2.2;
          obstacleHitboxScale *= 0.82;
          upTrendThrustScale *= 0.9;
          break;
      }
    }

    return {
      scoreMultiplier: Math.round(scoreMultiplier * 100) / 100,
      edgeDangerScoreMultiplier,
      downTrendBonusMult,
      corridorScale: Math.round(corridorScale * 100) / 100,
      speedScale: Math.round(speedScale * 100) / 100,
      gravityScale: Math.round(gravityScale * 100) / 100,
      upTrendThrustScale: Math.round(upTrendThrustScale * 100) / 100,
      comboChargeScale: Math.round(comboChargeScale * 100) / 100,
      obstacleHitboxScale: Math.round(obstacleHitboxScale * 100) / 100,
      insiderPreviewSec,
      secCarActive,
      daytraderActive,
      daytraderOverheatLimitSec: 0.55,
      whaleSavesRemaining: this.whaleSavesRemaining,
      autoShieldIntervalSec,
      passiveScoreDrainPerSec,
    };
  }
}

/**
 * 繪製 Roguelike 契約戰場視覺特效（SEC 證監會閃燈警車、當沖買盤光球、大戶護盤標章）
 */
export function drawRoguelikeEffects(
  ctx: CanvasRenderingContext2D,
  manager: RoguelikeManager,
  playerScreenX: number,
  playerScreenY: number,
  toSX: (worldX: number) => number,
  toSY: (worldY: number) => number,
  timeSec: number
): void {
  const sec = manager.getSecPoliceState();
  const pulses = manager.getPulses();
  const mods = manager.getModifiers();

  ctx.save();
  try {
    // 1) SEC 證監會紅藍爆閃警車追殺
    if (sec.active) {
      const carX = Math.max(26, playerScreenX - sec.distanceBehindPx);
      const carY = playerScreenY + Math.sin(timeSec * 7) * 5;
      const isRed = Math.floor(sec.sirenPhase) % 2 === 0;

      ctx.save();
      ctx.translate(carX, carY);

      // 警燈光暈
      ctx.fillStyle = isRed ? 'rgba(239, 68, 68, 0.42)' : 'rgba(59, 130, 246, 0.42)';
      ctx.beginPath();
      ctx.arc(0, -10, 24, 0, Math.PI * 2);
      ctx.fill();

      // 警車車身
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-22, -8, 44, 18, 5);
      ctx.fill();
      ctx.stroke();

      // 警燈
      ctx.fillStyle = isRed ? '#ef4444' : '#3b82f6';
      ctx.fillRect(-6, -13, 12, 5);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SEC', 0, 5);
      ctx.restore();
    }

    // 2) 《當沖手抖症》買盤光球
    for (const p of pulses) {
      const sx = toSX(p.x);
      const sy = toSY(p.y);
      ctx.save();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.beginPath();
      ctx.arc(sx, sy, p.radius + 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(sx, sy, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3) 《大戶畫線護盤》剩餘護盤次數光點
    if (mods.whaleSavesRemaining > 0) {
      ctx.save();
      ctx.fillStyle = '#2dd4bf';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`🐋×${mods.whaleSavesRemaining}`, playerScreenX, playerScreenY + 28);
      ctx.restore();
    }
  } finally {
    ctx.restore();
  }
}
