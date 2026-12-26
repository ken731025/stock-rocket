import { createSeededRng } from '../prng';

export type PowellSkillType = 'RATE_HIKE' | 'MONEY_PRINTER' | 'TRANSITORY_FAKEOUT';

export type PowellPhase = 'dormant' | 'entering' | 'fighting' | 'pivot_reward';

export interface InflationOrb {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  collected: boolean;
}

export interface ReporterMic {
  id: number;
  x: number;
  y: number;
  radius: number;
  state: 'floating' | 'flying_to_boss' | 'hit';
  vx: number;
  vy: number;
}

export interface PowellBossState {
  phase: PowellPhase;
  active: boolean;
  bossMode: boolean;
  elapsedSec: number;
  triggerSec: number;
  enterProgress: number; // 0 ~ 1
  skill: PowellSkillType;
  skillTimerSec: number;
  skillDurationSec: number;
  quoteText: string;
  tieColor: 'hawk' | 'dove';
  hitsLanded: number;
  hitsRequired: number;
  pivotRewardSec: number;
  pivotDurationSec: number;
  inflationStacks: number;
  maxInflationStacks: number;
  rocketHitboxScale: number;
  scoreMultiplier: number;
  corridorScale: number;
  fakeoutCountdownSec: number;
  fakeoutActive: boolean;
  fakeoutDirection: 1 | -1;
  laserWarningSec: number;
  laserActive: boolean;
  laserWorldY: number;
  bossHoverY: number;
  hurtFlashSec: number;
  screenFlashSec: number;
  orbs: InflationOrb[];
  mics: ReporterMic[];
  defeatedCount: number;
}

export interface PowellUpdateParams {
  dt: number;
  elapsedSec: number;
  playerX: number;
  playerY: number;
  playerRadius: number;
  sampleCenterY: number;
  sampleHalfWidth: number;
  scrollSpeed: number;
}

export interface PowellUpdateEvent {
  triggeredBoss: boolean;
  skillChanged: boolean;
  ateOrb: boolean;
  micLaunched: boolean;
  bossHit: boolean;
  pivotTriggered: boolean;
  laserHitPlayer: boolean;
  bonusScore: number;
  floatingText: string | null;
}

const SKILL_META: Record<
  PowellSkillType,
  { durationSec: number; tieColor: 'hawk' | 'dove'; quotes: readonly string[] }
> = {
  RATE_HIKE: {
    durationSec: 7.5,
    tieColor: 'hawk',
    quotes: [
      '「升息 3 碼！通膨給我通通壓下去！」',
      '「高利率會維持更久！通道收緊！」',
      '「鷹派雷射啟動！不准再漲了！」',
    ],
  },
  MONEY_PRINTER: {
    durationSec: 8.0,
    tieColor: 'dove',
    quotes: [
      '「印鈔機 Brrrrr！流動性通通灌進來！」',
      '「無限印鈔啟動！吃越胖分數越香！」',
      '「鈔票雨來了！小心膨脹別卡牆！」',
    ],
  },
  TRANSITORY_FAKEOUT: {
    durationSec: 6.5,
    tieColor: 'hawk',
    quotes: [
      '「放心，通膨只是暫時的……才怪！」',
      '「我們軟著陸了——下一秒急轉彎！」',
      '「市場別恐慌！（反手急殺預備）」',
    ],
  },
};

const SKILL_ORDER: readonly PowellSkillType[] = [
  'RATE_HIKE',
  'MONEY_PRINTER',
  'TRANSITORY_FAKEOUT',
];

/**
 * 聯準會主席・嘴砲印鈔 Boss 戰狀態機
 * - 飛滿 35 秒（或 Boss 模式立即）觸發鮑爾空降
 * - 3 種技能循環：升息 3 碼 / 無限印鈔 Brrr / 通膨只是暫時的假動作
 * - 撞擊「記者麥克風」反彈打臉鮑爾 3 次，觸發 8 秒「降息 Pivot」金光灑錢無敵獎勵
 */
export class PowellBossManager {
  private rng: () => number = Math.random;
  private nextEntityId = 1;
  private orbSpawnCooldown = 0;
  private micSpawnCooldown = 0;
  private skillIndex = 0;
  private state: PowellBossState;

  constructor(seed?: number) {
    this.state = this.createInitialState(35, false);
    if (seed !== undefined) {
      this.rng = createSeededRng((seed ^ 0x517cc1b7) >>> 0);
    }
  }

  public reset(options?: { seed?: number; bossMode?: boolean; triggerSec?: number }): void {
    const bossMode = options?.bossMode ?? false;
    const triggerSec = options?.triggerSec ?? (bossMode ? 0 : 35);
    this.rng =
      options?.seed !== undefined
        ? createSeededRng((options.seed ^ 0x517cc1b7) >>> 0)
        : Math.random;
    this.nextEntityId = 1;
    this.orbSpawnCooldown = 0.6;
    this.micSpawnCooldown = 2.4;
    this.skillIndex = 0;
    this.state = this.createInitialState(triggerSec, bossMode);
  }

  public getState(): Readonly<PowellBossState> {
    return this.state;
  }

  public isActive(): boolean {
    return this.state.active;
  }

  public isPivotInvincible(): boolean {
    return this.state.phase === 'pivot_reward' && this.state.pivotRewardSec > 0;
  }

  public getCorridorScale(): number {
    return this.state.corridorScale;
  }

  public getRocketHitboxScale(): number {
    return this.state.rocketHitboxScale;
  }

  public getScoreMultiplier(): number {
    return this.state.scoreMultiplier;
  }

  public forceSkill(skill: PowellSkillType, sampleCenterY = 0): void {
    if (this.state.phase === 'dormant') {
      this.state.phase = 'fighting';
      this.state.active = true;
      this.state.enterProgress = 1;
    }
    this.applySkill(skill, sampleCenterY);
  }

  public update(params: PowellUpdateParams): PowellUpdateEvent {
    const {
      dt,
      elapsedSec,
      playerX,
      playerY,
      playerRadius,
      sampleCenterY,
      sampleHalfWidth,
      scrollSpeed,
    } = params;

    const evt: PowellUpdateEvent = {
      triggeredBoss: false,
      skillChanged: false,
      ateOrb: false,
      micLaunched: false,
      bossHit: false,
      pivotTriggered: false,
      laserHitPlayer: false,
      bonusScore: 0,
      floatingText: null,
    };

    const s = this.state;
    s.elapsedSec = elapsedSec;
    s.hurtFlashSec = Math.max(0, s.hurtFlashSec - dt);
    s.screenFlashSec = Math.max(0, s.screenFlashSec - dt);
    s.bossHoverY += (sampleCenterY - s.bossHoverY) * Math.min(1, dt * 4.5);

    // 1) 等待觸發
    if (s.phase === 'dormant') {
      if (elapsedSec >= s.triggerSec) {
        s.phase = 'entering';
        s.active = true;
        s.enterProgress = 0;
        s.bossHoverY = sampleCenterY;
        s.quoteText = '「FOMC 記者會開始！市場準備接招！」';
        s.tieColor = 'hawk';
        s.screenFlashSec = 0.45;
        evt.triggeredBoss = true;
        evt.floatingText = '🎙️ 聯準會主席空降開講！';
      }
      this.recomputeDerivedMultipliers();
      return evt;
    }

    // 2) 空降進場階段
    if (s.phase === 'entering') {
      s.enterProgress = Math.min(1, s.enterProgress + dt * 1.4);
      if (s.enterProgress >= 1) {
        s.phase = 'fighting';
        this.applySkill(SKILL_ORDER[0], sampleCenterY);
        this.skillIndex = 0;
        evt.skillChanged = true;
      }
      this.recomputeDerivedMultipliers();
      return evt;
    }

    // 3) 8 秒「降息 Pivot」金光灑錢無敵獎勵階段
    if (s.phase === 'pivot_reward') {
      s.pivotRewardSec = Math.max(0, s.pivotRewardSec - dt);
      s.corridorScale = 1.24;
      s.laserActive = false;
      s.fakeoutActive = false;
      s.orbs = [];
      s.mics = [];
      if (s.pivotRewardSec <= 0) {
        // 獎勵結束，進入新一輪 Boss 戰
        s.phase = 'fighting';
        s.hitsLanded = 0;
        this.skillIndex = (this.skillIndex + 1) % SKILL_ORDER.length;
        this.applySkill(SKILL_ORDER[this.skillIndex], sampleCenterY);
        evt.skillChanged = true;
        evt.floatingText = '🦅 鮑爾重整領帶！第二回合開始！';
      }
      this.recomputeDerivedMultipliers();
      return evt;
    }

    // 4) 戰鬥階段：技能計時與切換
    s.skillTimerSec += dt;
    if (s.skillTimerSec >= s.skillDurationSec) {
      this.skillIndex = (this.skillIndex + 1) % SKILL_ORDER.length;
      this.applySkill(SKILL_ORDER[this.skillIndex], sampleCenterY);
      evt.skillChanged = true;
    }

    // 執行各技能專屬邏輯
    if (s.skill === 'RATE_HIKE') {
      s.corridorScale = 0.78;
      if (s.laserWarningSec > 0) {
        s.laserWarningSec = Math.max(0, s.laserWarningSec - dt);
        if (s.laserWarningSec <= 0) {
          s.laserActive = true;
        }
      } else if (s.laserActive) {
        // 雷射僅覆蓋通道中央局部帶，保留上下躲避空間
        const beamHalfThickness = 11;
        if (Math.abs(playerY - s.laserWorldY) <= playerRadius + beamHalfThickness) {
          evt.laserHitPlayer = true;
        }
      }
    } else if (s.skill === 'MONEY_PRINTER') {
      s.corridorScale = 1.15;
      s.laserActive = false;
      this.orbSpawnCooldown -= dt;
      if (this.orbSpawnCooldown <= 0) {
        this.orbSpawnCooldown = 0.85;
        const spreadY = (this.rng() * 2 - 1) * sampleHalfWidth * 0.62;
        s.orbs.push({
          id: this.nextEntityId++,
          x: playerX + 420 + this.rng() * 80,
          y: sampleCenterY + spreadY,
          vx: -scrollSpeed * 0.25,
          vy: (this.rng() * 2 - 1) * 26,
          radius: 15,
          collected: false,
        });
      }
    } else if (s.skill === 'TRANSITORY_FAKEOUT') {
      s.corridorScale = 0.94;
      s.laserActive = false;
      if (s.fakeoutCountdownSec > 0) {
        s.fakeoutCountdownSec = Math.max(0, s.fakeoutCountdownSec - dt);
        if (s.fakeoutCountdownSec <= 0) {
          s.fakeoutActive = true;
          s.screenFlashSec = 0.3;
          evt.floatingText = '📉 假動作急轉！通膨才不是暫時的！';
        }
      }
    }

    // 持續生成「記者提問麥克風」讓玩家撞擊反打臉鮑爾
    this.micSpawnCooldown -= dt;
    const activeFloatingMics = s.mics.filter((m) => m.state === 'floating').length;
    if (this.micSpawnCooldown <= 0 && activeFloatingMics < 1) {
      this.micSpawnCooldown = 3.2;
      const offsetY = (this.rng() * 2 - 1) * sampleHalfWidth * 0.48;
      s.mics.push({
        id: this.nextEntityId++,
        x: playerX + 460,
        y: sampleCenterY + offsetY,
        radius: 16,
        state: 'floating',
        vx: 0,
        vy: 0,
      });
    }

    // 更新通膨鈔票球與拾取
    const effectivePlayerR = playerRadius * s.rocketHitboxScale;
    for (let i = s.orbs.length - 1; i >= 0; i--) {
      const orb = s.orbs[i];
      if (orb.collected) {
        s.orbs.splice(i, 1);
        continue;
      }
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;

      const dx = playerX - orb.x;
      const dy = playerY - orb.y;
      const hitDist = effectivePlayerR + orb.radius + 6;
      if (dx * dx + dy * dy <= hitDist * hitDist) {
        orb.collected = true;
        s.inflationStacks = Math.min(s.maxInflationStacks, s.inflationStacks + 1);
        evt.ateOrb = true;
        evt.bonusScore += Math.round(180 * Math.pow(1.5, s.inflationStacks - 1));
        evt.floatingText = `💵 通膨膨脹 Lv.${s.inflationStacks}！分數 ×${Math.pow(1.5, s.inflationStacks).toFixed(1)}`;
        s.orbs.splice(i, 1);
        continue;
      }

      if (orb.x < playerX - 280) {
        s.orbs.splice(i, 1);
      }
    }

    // 更新記者麥克風碰撞與反彈飛向鮑爾
    const bossWorldX = playerX + 360;
    for (let i = s.mics.length - 1; i >= 0; i--) {
      const mic = s.mics[i];
      if (mic.state === 'floating') {
        const dx = playerX - mic.x;
        const dy = playerY - mic.y;
        const hitDist = effectivePlayerR + mic.radius + 10;
        if (dx * dx + dy * dy <= hitDist * hitDist) {
          mic.state = 'flying_to_boss';
          mic.vx = scrollSpeed + 760;
          mic.vy = (s.bossHoverY - mic.y) * 2.8;
          evt.micLaunched = true;
          evt.floatingText = '🎤 記者犀利提問！反擊打臉鮑爾！';
        } else if (mic.x < playerX - 240) {
          s.mics.splice(i, 1);
        }
      } else if (mic.state === 'flying_to_boss') {
        mic.x += mic.vx * dt;
        mic.y += (s.bossHoverY - mic.y) * Math.min(1, dt * 8);
        if (mic.x >= bossWorldX - 24) {
          mic.state = 'hit';
          s.mics.splice(i, 1);
          this.registerBossHit(evt);
        }
      }
    }

    this.recomputeDerivedMultipliers();
    return evt;
  }

  private registerBossHit(evt: PowellUpdateEvent): void {
    const s = this.state;
    s.hitsLanded += 1;
    s.hurtFlashSec = 0.4;
    evt.bossHit = true;
    evt.bonusScore += 400;

    if (s.hitsLanded >= s.hitsRequired) {
      s.phase = 'pivot_reward';
      s.pivotRewardSec = s.pivotDurationSec;
      s.defeatedCount += 1;
      s.inflationStacks = 0; // 降息釋放壓力，火箭恢復苗條
      s.laserActive = false;
      s.fakeoutActive = false;
      s.tieColor = 'dove';
      s.quoteText = '「好啦好啦！宣布降息 Pivot！全市場灑錢！」';
      s.screenFlashSec = 0.65;
      evt.pivotTriggered = true;
      evt.bonusScore += 1500;
      evt.floatingText = '🕊️ 降息 Pivot！8 秒全螢幕金光灑錢無敵！';
    } else {
      const remaining = s.hitsRequired - s.hitsLanded;
      s.quoteText = `「咳咳…記者問題太尖銳！（再打臉 ${remaining} 次逼他降息）」`;
      evt.floatingText = `💥 命中鮑爾！(${s.hitsLanded}/${s.hitsRequired})`;
    }
  }

  private applySkill(skill: PowellSkillType, sampleCenterY: number): void {
    const s = this.state;
    const meta = SKILL_META[skill];
    s.skill = skill;
    s.skillTimerSec = 0;
    s.skillDurationSec = meta.durationSec;
    s.tieColor = meta.tieColor;
    const qIdx = Math.floor(this.rng() * meta.quotes.length);
    s.quoteText = meta.quotes[qIdx] ?? meta.quotes[0];

    s.laserActive = false;
    s.laserWarningSec = skill === 'RATE_HIKE' ? 1.35 : 0;
    s.laserWorldY = sampleCenterY + (this.rng() * 2 - 1) * 32;

    s.fakeoutActive = false;
    s.fakeoutCountdownSec = skill === 'TRANSITORY_FAKEOUT' ? 0.8 : 0;
    s.fakeoutDirection = this.rng() < 0.5 ? 1 : -1;
  }

  private recomputeDerivedMultipliers(): void {
    const s = this.state;
    s.rocketHitboxScale = 1 + s.inflationStacks * 0.22;
    const inflationMult = Math.pow(1.5, s.inflationStacks);
    const pivotMult = s.phase === 'pivot_reward' ? 3.0 : 1.0;
    s.scoreMultiplier = Math.round(inflationMult * pivotMult * 100) / 100;
  }

  private createInitialState(triggerSec: number, bossMode: boolean): PowellBossState {
    return {
      phase: 'dormant',
      active: false,
      bossMode,
      elapsedSec: 0,
      triggerSec,
      enterProgress: 0,
      skill: 'RATE_HIKE',
      skillTimerSec: 0,
      skillDurationSec: 7.5,
      quoteText: '',
      tieColor: 'hawk',
      hitsLanded: 0,
      hitsRequired: 3,
      pivotRewardSec: 0,
      pivotDurationSec: 8.0,
      inflationStacks: 0,
      maxInflationStacks: 4,
      rocketHitboxScale: 1.0,
      scoreMultiplier: 1.0,
      corridorScale: 1.0,
      fakeoutCountdownSec: 0,
      fakeoutActive: false,
      fakeoutDirection: 1,
      laserWarningSec: 0,
      laserActive: false,
      laserWorldY: 0,
      bossHoverY: 0,
      hurtFlashSec: 0,
      screenFlashSec: 0,
      orbs: [],
      mics: [],
      defeatedCount: 0,
    };
  }
}

/**
 * 繪製聯準會主席 Boss 本體、嘴砲氣泡、升息雷射、通膨鈔票球、記者麥克風與降息 Pivot 金光雨
 */
export function drawPowellBoss(
  ctx: CanvasRenderingContext2D,
  state: Readonly<PowellBossState>,
  width: number,
  height: number,
  toSX: (worldX: number) => number,
  toSY: (worldY: number) => number,
  timeSec: number
): void {
  if (!state.active) return;

  ctx.save();
  try {
    // 1) 降息 Pivot 全螢幕金光灑錢獎勵
    if (state.phase === 'pivot_reward') {
      const glow = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        20,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.7
      );
      glow.addColorStop(0, 'rgba(251, 191, 36, 0.22)');
      glow.addColorStop(1, 'rgba(251, 191, 36, 0.04)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // 金幣與鈔票雨粒子
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      for (let i = 0; i < 16; i++) {
        const px = ((i * 97 + timeSec * 110) % (width + 60)) - 30;
        const py = ((i * 71 + timeSec * (160 + (i % 4) * 35)) % (height + 40)) - 20;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(251, 191, 36, 0.85)' : 'rgba(52, 211, 153, 0.85)';
        ctx.fillText(i % 2 === 0 ? '💵' : '✨', px, py);
      }
    }

    // 2) 升息雷射光束預警與射擊
    const bossX = width - 92 + (1 - state.enterProgress) * 140;
    const bossY = Math.max(96, Math.min(height - 96, toSY(state.bossHoverY) + Math.sin(timeSec * 3.2) * 8));

    if (state.phase === 'fighting' && state.skill === 'RATE_HIKE') {
      const beamY = toSY(state.laserWorldY);
      if (state.laserWarningSec > 0) {
        ctx.save();
        ctx.setLineDash([10, 8]);
        ctx.strokeStyle = 'rgba(255, 51, 102, 0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, beamY);
        ctx.lineTo(bossX - 30, beamY);
        ctx.stroke();
        ctx.restore();
      } else if (state.laserActive) {
        const beamGrad = ctx.createLinearGradient(0, beamY - 14, 0, beamY + 14);
        beamGrad.addColorStop(0, 'rgba(255, 51, 102, 0)');
        beamGrad.addColorStop(0.5, 'rgba(255, 45, 85, 0.92)');
        beamGrad.addColorStop(1, 'rgba(255, 51, 102, 0)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(0, beamY - 14, bossX - 24, 28);
        ctx.fillStyle = '#fff5f7';
        ctx.fillRect(0, beamY - 3, bossX - 24, 6);
      }
    }

    // 3) 通膨鈔票球
    for (const orb of state.orbs) {
      if (orb.collected) continue;
      const sx = toSX(orb.x);
      const sy = toSY(orb.y) + Math.sin(timeSec * 6 + orb.id) * 4;
      if (sx < -40 || sx > width + 40) continue;

      ctx.save();
      ctx.fillStyle = 'rgba(16, 185, 129, 0.25)';
      ctx.beginPath();
      ctx.arc(sx, sy, orb.radius + 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#10b981';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, orb.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#052e16';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', sx, sy + 1);
      ctx.restore();
    }

    // 4) 記者提問麥克風
    for (const mic of state.mics) {
      const sx = toSX(mic.x);
      const sy = toSY(mic.y);
      if (sx < -40 || sx > width + 60) continue;

      ctx.save();
      const pulse = 1 + Math.sin(timeSec * 8 + mic.id) * 0.1;
      ctx.translate(sx, sy);
      ctx.scale(pulse, pulse);

      ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, mic.radius + 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, mic.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '15px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🎤', 0, 1);
      ctx.restore();
    }

    // 5) 聯準會主席巨大像素霓虹投影本體
    ctx.save();
    ctx.translate(bossX, bossY);

    const auraColor =
      state.phase === 'pivot_reward'
        ? 'rgba(251, 191, 36, 0.45)'
        : state.tieColor === 'hawk'
          ? 'rgba(255, 51, 102, 0.35)'
          : 'rgba(16, 185, 129, 0.35)';
    ctx.fillStyle = auraColor;
    ctx.beginPath();
    ctx.arc(0, 0, 56 + Math.sin(timeSec * 5) * 4, 0, Math.PI * 2);
    ctx.fill();

    // 西裝肩膀
    ctx.fillStyle = state.hurtFlashSec > 0 ? '#ffffff' : '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-42, 18, 84, 34, 10);
    ctx.fill();

    // 鷹紅 / 鴿綠領帶
    ctx.fillStyle = state.tieColor === 'hawk' ? '#ef4444' : '#10b981';
    ctx.beginPath();
    ctx.moveTo(0, 20);
    ctx.lineTo(-8, 36);
    ctx.lineTo(0, 50);
    ctx.lineTo(8, 36);
    ctx.closePath();
    ctx.fill();

    // 頭部與銀白髮型
    ctx.fillStyle = state.hurtFlashSec > 0 ? '#fde68a' : '#f1c27d';
    ctx.beginPath();
    ctx.arc(0, -6, 30, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(0, -16, 29, Math.PI, Math.PI * 2);
    ctx.fill();

    // 酷炫反光黑墨鏡
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-24, -14, 21, 12);
    ctx.fillRect(3, -14, 21, 12);
    ctx.fillRect(-3, -11, 6, 4);

    // 墨鏡紅/綠霓虹反光
    ctx.fillStyle = state.tieColor === 'hawk' ? '#ff3366' : '#00ff88';
    ctx.fillRect(-20, -11, 7, 3);
    ctx.fillRect(7, -11, 7, 3);

    // 嘴巴（張嘴嘴砲動畫）
    const mouthOpen = 3 + Math.abs(Math.sin(timeSec * 12)) * 5;
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(0, 10, 9, mouthOpen, 0, 0, Math.PI * 2);
    ctx.fill();

    // 打臉進度條（3 顆麥克風）
    const hpY = 64;
    for (let i = 0; i < state.hitsRequired; i++) {
      const filled = i < state.hitsLanded;
      ctx.fillStyle = filled ? '#fbbf24' : 'rgba(148, 163, 184, 0.35)';
      ctx.beginPath();
      ctx.arc(-20 + i * 20, hpY, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 嘴砲台詞氣泡
    if (state.quoteText) {
      ctx.font = 'bold 12px sans-serif';
      const padX = 12;
      const textW = Math.min(260, ctx.measureText(state.quoteText).width + padX * 2);
      const bx = -textW - 36;
      const by = -48;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = state.tieColor === 'hawk' ? '#ff3366' : '#00ff88';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, textW, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.quoteText, bx + textW / 2, by + 14, textW - 12);
    }

    ctx.restore();
  } finally {
    ctx.restore();
  }
}
