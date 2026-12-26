import { getSkinById } from '../skins';
import type { SkinId } from '../types';

export type CoPilotRole = 'pilot' | 'leverager';
export type BondLeverageTier = 1 | 5 | 20 | 50 | 100;

export const BOND_LEVERAGE_TIERS: readonly BondLeverageTier[] = [1, 5, 20, 50, 100];

export interface CoPilotPlayerInfo {
  id: string;
  name: string;
  skinId: SkinId;
  role: CoPilotRole;
}

export interface CoPilotBondState {
  active: boolean;
  pilot: CoPilotPlayerInfo;
  leverager: CoPilotPlayerInfo;
  leverage: BondLeverageTier;
  maxLeverageUsed: BondLeverageTier;
  /** 高槓桿導致的火箭膨脹倍數（1.0 ~ 1.85） */
  hitboxScale: number;
  /** 總分數倍率 */
  scoreMultiplier: number;
  /** 保險護盾是否啟用中 */
  insuranceShieldActive: boolean;
  /** 保險護盾剩餘持續秒數 */
  insuranceRemainingSec: number;
  /** 保險購買冷卻剩餘秒數 */
  insuranceCooldownSec: number;
  /** 統計：駕駛員貼邊危機次數 */
  pilotDangerHits: number;
  /** 統計：駕駛員成功穿越黃金區秒數 */
  pilotAlphaSec: number;
  /** 統計：槓桿手高槓桿（>=20x）累計秒數 */
  highLeverageSec: number;
  /** 統計：槓桿手開 100x 梭哈次數 */
  yolo100xCount: number;
  /** 統計：保險成功擋死次數 */
  insuranceSaves: number;
  /** 累計相伴秒數 */
  elapsedSec: number;
}

export interface BreakupContractSummary {
  pilotName: string;
  leveragerName: string;
  pilotSkinId: SkinId;
  leveragerSkinId: SkinId;
  pilotBlamePct: number;
  leveragerBlamePct: number;
  primaryCulpritRole: CoPilotRole;
  primaryCulpritName: string;
  verdictTitle: string;
  verdictReason: string;
  finalScore: number;
  maxLeverageUsed: BondLeverageTier;
  crashLeverage: BondLeverageTier;
  elapsedSec: number;
  hitReason: string;
  insuranceSaves: number;
  yolo100xCount: number;
  dateText: string;
}

const LEVERAGE_HITBOX_SCALE: Record<BondLeverageTier, number> = {
  1: 1.0,
  5: 1.12,
  20: 1.32,
  50: 1.58,
  100: 1.85,
};

const LEVERAGE_SCORE_MULT: Record<BondLeverageTier, number> = {
  1: 1.0,
  5: 1.6,
  20: 3.0,
  50: 5.5,
  100: 10.0,
};

const INSURANCE_DURATION_SEC = 5.0;
const INSURANCE_COOLDOWN_SEC = 14.0;

/**
 * #7 雙人連帶保證船管理器
 * 一位玩家負責上下閃躲（pilot），另一位玩家負責拉 1x~100x 槓桿與買保險（leverager），
 * 爆倉時資產同步歸零並結算《爆倉責任歸屬／絕交協議書》。
 */
export class CoPilotBondManager {
  private state: CoPilotBondState;
  private lastBlameReport: BreakupContractSummary | null = null;

  constructor(
    pilot: Partial<Omit<CoPilotPlayerInfo, 'role'>> = {},
    leverager: Partial<Omit<CoPilotPlayerInfo, 'role'>> = {}
  ) {
    this.state = this.createInitialState(pilot, leverager);
  }

  private createInitialState(
    pilot: Partial<Omit<CoPilotPlayerInfo, 'role'>>,
    leverager: Partial<Omit<CoPilotPlayerInfo, 'role'>>
  ): CoPilotBondState {
    return {
      active: true,
      pilot: {
        id: pilot.id ?? 'pilot-1',
        name: (pilot.name ?? '主駕駛').trim().slice(0, 14) || '主駕駛',
        skinId: pilot.skinId ?? 'classic',
        role: 'pilot',
      },
      leverager: {
        id: leverager.id ?? 'leverager-1',
        name: (leverager.name ?? '槓桿手').trim().slice(0, 14) || '槓桿手',
        skinId: leverager.skinId ?? 'doge',
        role: 'leverager',
      },
      leverage: 1,
      maxLeverageUsed: 1,
      hitboxScale: 1.0,
      scoreMultiplier: 1.0,
      insuranceShieldActive: false,
      insuranceRemainingSec: 0,
      insuranceCooldownSec: 0,
      pilotDangerHits: 0,
      pilotAlphaSec: 0,
      highLeverageSec: 0,
      yolo100xCount: 0,
      insuranceSaves: 0,
      elapsedSec: 0,
    };
  }

  public reset(
    pilot?: Partial<Omit<CoPilotPlayerInfo, 'role'>>,
    leverager?: Partial<Omit<CoPilotPlayerInfo, 'role'>>
  ): void {
    this.state = this.createInitialState(
      pilot ?? this.state.pilot,
      leverager ?? this.state.leverager
    );
    this.lastBlameReport = null;
  }

  public getState(): CoPilotBondState {
    return {
      ...this.state,
      pilot: { ...this.state.pilot },
      leverager: { ...this.state.leverager },
    };
  }

  public getLastContract(): BreakupContractSummary | null {
    return this.lastBlameReport ? { ...this.lastBlameReport } : null;
  }

  /** 槓桿手切換槓桿倍率（1x / 5x / 20x / 50x / 100x） */
  public setLeverage(tier: BondLeverageTier): CoPilotBondState {
    if (!this.state.active) return this.getState();
    const prev = this.state.leverage;
    this.state.leverage = tier;
    if (tier > this.state.maxLeverageUsed) {
      this.state.maxLeverageUsed = tier;
    }
    if (tier === 100 && prev !== 100) {
      this.state.yolo100xCount += 1;
    }
    this.state.hitboxScale = LEVERAGE_HITBOX_SCALE[tier];
    this.state.scoreMultiplier = LEVERAGE_SCORE_MULT[tier];
    return this.getState();
  }

  /** 槓桿手逐步升降槓桿 */
  public stepLeverage(delta: 1 | -1): BondLeverageTier {
    const idx = BOND_LEVERAGE_TIERS.indexOf(this.state.leverage);
    const nextIdx = Math.max(0, Math.min(BOND_LEVERAGE_TIERS.length - 1, idx + delta));
    const nextTier = BOND_LEVERAGE_TIERS[nextIdx];
    this.setLeverage(nextTier);
    return nextTier;
  }

  /** 槓桿手緊急購買「斷頭險」護盾 */
  public activateInsurance(): boolean {
    if (!this.state.active) return false;
    if (this.state.insuranceShieldActive || this.state.insuranceCooldownSec > 0) {
      return false;
    }
    this.state.insuranceShieldActive = true;
    this.state.insuranceRemainingSec = INSURANCE_DURATION_SEC;
    this.state.insuranceCooldownSec = INSURANCE_COOLDOWN_SEC;
    return true;
  }

  /** 當快要爆倉時嘗試消耗保險護盾救命 */
  public consumeInsuranceSave(): boolean {
    if (!this.state.active || !this.state.insuranceShieldActive) return false;
    this.state.insuranceShieldActive = false;
    this.state.insuranceRemainingSec = 0;
    this.state.insuranceSaves += 1;
    return true;
  }

  /** 記錄駕駛員貼邊驚險狀態或黃金區表現 */
  public recordPilotFrame(dt: number, inAlphaZone: boolean, inDangerEdge: boolean): void {
    if (!this.state.active || dt <= 0) return;
    if (inAlphaZone) {
      this.state.pilotAlphaSec += dt;
    }
    if (inDangerEdge) {
      this.state.pilotDangerHits += 1;
    }
  }

  /** 每幀更新連帶船狀態 */
  public update(dt: number): void {
    if (!this.state.active || dt <= 0) return;
    this.state.elapsedSec += dt;
    if (this.state.leverage >= 20) {
      this.state.highLeverageSec += dt;
    }
    if (this.state.insuranceShieldActive) {
      this.state.insuranceRemainingSec = Math.max(0, this.state.insuranceRemainingSec - dt);
      if (this.state.insuranceRemainingSec <= 0) {
        this.state.insuranceShieldActive = false;
      }
    }
    if (this.state.insuranceCooldownSec > 0) {
      this.state.insuranceCooldownSec = Math.max(0, this.state.insuranceCooldownSec - dt);
    }
  }

  /** 爆倉結算：演算法公審雙方責任歸屬並產出《絕交協議書》資料 */
  public finalizeCrash(
    hitReason: string,
    finalScore: number,
    dateText?: string
  ): BreakupContractSummary {
    this.state.active = false;

    // 計算槓桿手鍋值（0 ~ 100）：爆倉當下槓桿越高、梭哈次數越多，鍋越大；買保險救命可減責
    let leveragerScore = 22;
    if (this.state.leverage === 100) leveragerScore += 58;
    else if (this.state.leverage === 50) leveragerScore += 44;
    else if (this.state.leverage === 20) leveragerScore += 28;
    else if (this.state.leverage === 5) leveragerScore += 10;

    leveragerScore += Math.min(18, this.state.yolo100xCount * 7);
    leveragerScore += Math.min(12, Math.floor(this.state.highLeverageSec * 0.8));
    leveragerScore -= Math.min(20, this.state.insuranceSaves * 10);

    // 駕駛員手抖／貼邊太多次會把責任往駕駛員拉回
    const pilotFaultAdjust = Math.min(34, Math.floor(this.state.pilotDangerHits * 0.55));
    const pilotSkillCredit = Math.min(14, Math.floor(this.state.pilotAlphaSec * 0.7));
    leveragerScore = leveragerScore - pilotFaultAdjust + pilotSkillCredit;

    const leveragerBlamePct = Math.max(12, Math.min(92, Math.round(leveragerScore)));
    const pilotBlamePct = 100 - leveragerBlamePct;

    const primaryCulpritRole: CoPilotRole =
      leveragerBlamePct >= pilotBlamePct ? 'leverager' : 'pilot';
    const primaryCulpritName =
      primaryCulpritRole === 'leverager' ? this.state.leverager.name : this.state.pilot.name;

    let verdictTitle: string;
    let verdictReason: string;
    if (primaryCulpritRole === 'leverager' && this.state.leverage >= 50) {
      verdictTitle = '盲目梭哈・強制絕交';
      verdictReason = `「${this.state.leverager.name}」在危急時刻硬拉 ${this.state.leverage}x 槓桿害船體膨脹 ${Math.round(this.state.hitboxScale * 100)}%，把隊友活生生卡進斷頭台！`;
    } else if (primaryCulpritRole === 'leverager') {
      verdictTitle = '槓桿過熱・連帶破產';
      verdictReason = `「${this.state.leverager.name}」整趟瘋狂加碼（最高 ${this.state.maxLeverageUsed}x）又沒即時開斷頭險，雙人帳戶直接蒸發！`;
    } else if (this.state.leverage <= 5) {
      verdictTitle = '手滑駕駛・全額賠罪';
      verdictReason = `隊友只開超保守的 ${this.state.leverage}x 槓桿，「${this.state.pilot.name}」還是精準一頭撞上「${hitReason}」，請自覺請喝珍奶賠罪！`;
    } else {
      verdictTitle = '方向盤失控・友誼翻船';
      verdictReason = `「${this.state.pilot.name}」連續貼牆抖動，即便隊友救場 ${this.state.insuranceSaves} 次仍難逃爆倉命運！`;
    }

    const summary: BreakupContractSummary = {
      pilotName: this.state.pilot.name,
      leveragerName: this.state.leverager.name,
      pilotSkinId: this.state.pilot.skinId,
      leveragerSkinId: this.state.leverager.skinId,
      pilotBlamePct,
      leveragerBlamePct,
      primaryCulpritRole,
      primaryCulpritName,
      verdictTitle,
      verdictReason,
      finalScore: Math.max(0, Math.floor(finalScore)),
      maxLeverageUsed: this.state.maxLeverageUsed,
      crashLeverage: this.state.leverage,
      elapsedSec: Math.max(0, this.state.elapsedSec),
      hitReason,
      insuranceSaves: this.state.insuranceSaves,
      yolo100xCount: this.state.yolo100xCount,
      dateText: dateText ?? new Date().toLocaleString('zh-TW', { hour12: false }),
    };

    this.lastBlameReport = summary;
    return summary;
  }
}

/** 繪製雙人連帶保證鐵鏈與槓桿膨脹光環 */
export function drawCoPilotTether(
  ctx: CanvasRenderingContext2D,
  pilotSX: number,
  pilotSY: number,
  leverage: BondLeverageTier,
  hasInsurance: boolean,
  timeSec: number
): void {
  ctx.save();

  const scale = LEVERAGE_HITBOX_SCALE[leverage];
  const auraRadius = 26 * scale;
  const pulse = 1 + Math.sin(timeSec * (leverage >= 50 ? 14 : 6)) * 0.08;

  // 槓桿膨脹警示光圈
  if (leverage >= 20) {
    ctx.beginPath();
    ctx.arc(pilotSX, pilotSY, auraRadius * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = leverage === 100 ? 'rgba(255, 42, 95, 0.92)' : 'rgba(250, 204, 21, 0.8)';
    ctx.lineWidth = leverage === 100 ? 3.5 : 2.2;
    ctx.setLineDash([8, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 連帶保證人副艙鎖鏈（拖曳於主火箭左後方）
  const podX = pilotSX - 44;
  const podY = pilotSY + Math.sin(timeSec * 5.2) * 8;

  ctx.strokeStyle = hasInsurance ? '#38bdf8' : leverage >= 50 ? '#fb7185' : '#f59e0b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pilotSX - 10, pilotSY);
  ctx.quadraticCurveTo(
    (pilotSX + podX) * 0.5,
    (pilotSY + podY) * 0.5 + 10,
    podX + 10,
    podY
  );
  ctx.stroke();

  // 副艙膠囊（顯示當前槓桿倍率）
  ctx.fillStyle = leverage === 100 ? '#7f1d1d' : '#1e293b';
  ctx.strokeStyle = hasInsurance ? '#38bdf8' : '#facc15';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(podX, podY, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${leverage}x`, podX, podY + 0.5);

  // 保險護盾泡泡
  if (hasInsurance) {
    ctx.beginPath();
    ctx.arc(pilotSX, pilotSY, auraRadius + 10, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  ctx.restore();
}

/** 生成社群公審文案 */
export function buildBreakupShareText(summary: BreakupContractSummary): string {
  const culpritPct = Math.max(summary.pilotBlamePct, summary.leveragerBlamePct);
  return `💔【股海火箭・雙人絕交協議書】我們開「雙人連帶保證船」飛了 ${summary.elapsedSec.toFixed(1)} 秒拿 ${summary.finalScore.toLocaleString()} 分，結果被「${summary.primaryCulpritName}」以 ${culpritPct}% 責任害到雙雙爆倉（最高開到 ${summary.maxLeverageUsed}x 槓桿）！判決：${summary.verdictTitle}！`;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxCharsPerLine: number,
  lineHeight: number
): void {
  const lines: string[] = [];
  let current = '';
  for (const ch of text) {
    current += ch;
    if (current.length >= maxCharsPerLine) {
      lines.push(current);
      current = '';
    }
  }
  if (current) lines.push(current);

  lines.forEach((line, idx) => {
    ctx.fillText(line, x, y + idx * lineHeight);
  });
}

/**
 * 繪製 1080×1350 暗黑紅底《爆倉責任歸屬／絕交協議書》PNG 圖卡
 */
export function renderBreakupContractCanvas(
  canvas: HTMLCanvasElement,
  summary: BreakupContractSummary
): void {
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();

  // 1. 暗黑紅警報背景
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#1a040a');
  bg.addColorStop(0.5, '#2b0712');
  bg.addColorStop(1, '#120308');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 警戒斜紋飾條
  ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
  for (let x = -H; x < W + H; x += 90) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 36, 0);
    ctx.lineTo(x - 160, 140);
    ctx.lineTo(x - 196, 140);
    ctx.closePath();
    ctx.fill();
  }

  // 外框雙線證書邊框
  ctx.strokeStyle = '#fb7185';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(42, 42, W - 84, H - 84, 28);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(253, 164, 175, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(58, 58, W - 116, H - 116, 20);
  ctx.stroke();

  // 2. 標題區
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fda4af';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('STOCK ROCKET 雙人連帶保證法庭・正式判決', W / 2, 122);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 66px sans-serif';
  ctx.fillText('爆倉絕交協議書', W / 2, 205);

  ctx.fillStyle = '#fb7185';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`⚖️ 判決結果：${summary.verdictTitle}`, W / 2, 275);

  // 3. 公審對象卡片
  const culpritPct = Math.max(summary.pilotBlamePct, summary.leveragerBlamePct);
  ctx.fillStyle = 'rgba(244, 63, 94, 0.18)';
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(96, 330, W - 192, 240, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fecdd3';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('🚨 本次爆倉頭號戰犯（公審對象）', W / 2, 386);

  ctx.fillStyle = '#facc15';
  ctx.font = '900 72px sans-serif';
  ctx.fillText(`@${summary.primaryCulpritName}`, W / 2, 466);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 38px monospace';
  ctx.fillText(
    `責任歸屬 ${culpritPct}% ｜ 爆倉槓桿 ${summary.crashLeverage}x（最高 ${summary.maxLeverageUsed}x）`,
    W / 2,
    534
  );

  // 4. 責任比例雙色進度條
  const barX = 96;
  const barY = 635;
  const barW = W - 192;
  const barH = 54;
  const pilotW = Math.round((barW * summary.pilotBlamePct) / 100);

  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.roundRect(barX, barY, pilotW, barH, [16, 0, 0, 16]);
  ctx.fill();

  ctx.fillStyle = '#f43f5e';
  ctx.beginPath();
  ctx.roundRect(barX + pilotW, barY, barW - pilotW, barH, [0, 16, 16, 0]);
  ctx.fill();

  const pilotSkin = getSkinById(summary.pilotSkinId);
  const levSkin = getSkinById(summary.leveragerSkinId);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#bae6fd';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(
    `${pilotSkin.badge} 駕駛員 ${summary.pilotName}：${summary.pilotBlamePct}%`,
    barX,
    barY - 26
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#fecdd3';
  ctx.fillText(
    `${levSkin.badge} 槓桿手 ${summary.leveragerName}：${summary.leveragerBlamePct}%`,
    barX + barW,
    barY - 26
  );

  // 5. 法庭罪狀說明盒
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(96, 735, W - 192, 230, 20);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#fca5a5';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('📜 法庭認定罪狀：', 132, 785);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '32px sans-serif';
  drawWrappedText(ctx, summary.verdictReason, 132, 838, 24, 46);

  // 6. 戰損數據列
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 28px monospace';
  ctx.fillText(
    `最終分數 ${summary.finalScore.toLocaleString()} ｜ 存活 ${summary.elapsedSec.toFixed(1)}s ｜ 梭哈100x ${summary.yolo100xCount}次 ｜ 保險救命 ${summary.insuranceSaves}次`,
    W / 2,
    1025
  );
  ctx.fillStyle = '#fb7185';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(`死因：${summary.hitReason}`, W / 2, 1075);

  // 7. 簽名欄與「正式絕交」印章
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(120, 1210);
  ctx.lineTo(440, 1210);
  ctx.moveTo(640, 1210);
  ctx.lineTo(960, 1210);
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '24px sans-serif';
  ctx.fillText(`甲方（駕駛）簽名：${summary.pilotName}`, 280, 1245);
  ctx.fillText(`乙方（槓桿）簽名：${summary.leveragerName}`, 800, 1245);

  // 旋轉紅色圓章
  ctx.save();
  ctx.translate(W - 195, 390);
  ctx.rotate(-0.22);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(0, 0, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
  ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.font = '900 34px sans-serif';
  ctx.fillText('友誼破產', 0, -14);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('當場絕交', 0, 26);
  ctx.restore();

  ctx.fillStyle = '#64748b';
  ctx.font = '22px monospace';
  ctx.fillText(`判決時間：${summary.dateText}  |  STOCK ROCKET v3.0`, W / 2, 1295);

  ctx.restore();
}
