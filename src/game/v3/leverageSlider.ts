export const LEVERAGE_TIERS = [1, 5, 20, 50, 100] as const;

export type LeverageTier = (typeof LEVERAGE_TIERS)[number];

export interface LeverageTierSpec {
  tier: LeverageTier;
  label: string;
  scoreMultiplier: number;
  corridorScale: number;
  driftFactor: number;
  color: string;
  warningLevel: number; // 0 ~ 1
}

export const LEVERAGE_SPECS: Record<LeverageTier, LeverageTierSpec> = {
  1: {
    tier: 1,
    label: '1x 現股',
    scoreMultiplier: 1.0,
    corridorScale: 1.0,
    driftFactor: 1.0,
    color: '#38bdf8',
    warningLevel: 0,
  },
  5: {
    tier: 5,
    label: '5x 融資',
    scoreMultiplier: 1.8,
    corridorScale: 0.9,
    driftFactor: 1.12,
    color: '#2dd4bf',
    warningLevel: 0.2,
  },
  20: {
    tier: 20,
    label: '20x 期貨',
    scoreMultiplier: 3.2,
    corridorScale: 0.8,
    driftFactor: 1.28,
    color: '#fbbf24',
    warningLevel: 0.5,
  },
  50: {
    tier: 50,
    label: '50x 合約',
    scoreMultiplier: 5.5,
    corridorScale: 0.71,
    driftFactor: 1.48,
    color: '#fb923c',
    warningLevel: 0.78,
  },
  100: {
    tier: 100,
    label: '100x 歐印',
    scoreMultiplier: 10.0,
    corridorScale: 0.62,
    driftFactor: 1.72,
    color: '#ff3366',
    warningLevel: 1.0,
  },
};

export interface LeverageState {
  activeTierIndex: number;
  activeTier: LeverageTier;
  targetTierIndex: number;
  targetTier: LeverageTier;
  slippagePendingSec: number;
  slippageDurationSec: number;
  isSlippingDown: boolean;
  maxLeverageHoldSec: number;
  wolfAuraUnlockSec: number;
  wolfAuraActive: boolean;
  scoreMultiplier: number;
  corridorScale: number;
  driftFactor: number;
  marginAlertIntensity: number;
  color: string;
  label: string;
}

const SLIPPAGE_DELAY_SEC = 0.5;
const WOLF_AURA_UNLOCK_SEC = 3.0;

/**
 * 即時「歐印槓桿拉桿」控制器（1x / 5x / 20x / 50x / 100x）
 * - 拉高槓桿立即生效：分數暴衝、通道緊縮（1.0 -> 0.62）、慣性飄移放大
 * - 降低槓桿套用真實 0.5 秒「滑價卡單延遲」，模擬急轉彎想跑跑不掉的刺激感
 * - 100x 撐滿 3 秒啟用「華爾街之狼光環」（分數再享額外 +25% 光環加乘）
 */
export class LeverageController {
  private activeTierIndex = 0;
  private targetTierIndex = 0;
  private slippagePendingSec = 0;
  private maxLeverageHoldSec = 0;
  private wolfAuraActive = false;

  public reset(): void {
    this.activeTierIndex = 0;
    this.targetTierIndex = 0;
    this.slippagePendingSec = 0;
    this.maxLeverageHoldSec = 0;
    this.wolfAuraActive = false;
  }

  public setTargetTier(tier: LeverageTier): LeverageTier {
    const idx = LEVERAGE_TIERS.indexOf(tier);
    if (idx === -1) return this.getActiveTier();
    return this.setTargetIndex(idx);
  }

  public stepUp(): LeverageTier {
    return this.setTargetIndex(Math.min(LEVERAGE_TIERS.length - 1, this.targetTierIndex + 1));
  }

  public stepDown(): LeverageTier {
    return this.setTargetIndex(Math.max(0, this.targetTierIndex - 1));
  }

  /**
   * 供手機滑條（0 ~ 1）映射成 5 檔槓桿
   */
  public setNormalizedSlider(value01: number): LeverageTier {
    const clamped = Math.max(0, Math.min(1, value01));
    const idx = Math.round(clamped * (LEVERAGE_TIERS.length - 1));
    return this.setTargetIndex(idx);
  }

  public getActiveTier(): LeverageTier {
    return LEVERAGE_TIERS[this.activeTierIndex];
  }

  public getTargetTier(): LeverageTier {
    return LEVERAGE_TIERS[this.targetTierIndex];
  }

  public update(dt: number): Readonly<LeverageState> {
    if (this.slippagePendingSec > 0) {
      this.slippagePendingSec = Math.max(0, this.slippagePendingSec - dt);
      if (this.slippagePendingSec <= 0) {
        this.activeTierIndex = this.targetTierIndex;
      }
    }

    if (this.getActiveTier() === 100) {
      this.maxLeverageHoldSec += dt;
      if (this.maxLeverageHoldSec >= WOLF_AURA_UNLOCK_SEC) {
        this.wolfAuraActive = true;
      }
    } else {
      this.maxLeverageHoldSec = 0;
      this.wolfAuraActive = false;
    }

    return this.getState();
  }

  public getState(): Readonly<LeverageState> {
    const activeTier = this.getActiveTier();
    const targetTier = this.getTargetTier();
    const spec = LEVERAGE_SPECS[activeTier];
    const wolfBonus = this.wolfAuraActive ? 1.25 : 1.0;

    return {
      activeTierIndex: this.activeTierIndex,
      activeTier,
      targetTierIndex: this.targetTierIndex,
      targetTier,
      slippagePendingSec: this.slippagePendingSec,
      slippageDurationSec: SLIPPAGE_DELAY_SEC,
      isSlippingDown: this.slippagePendingSec > 0 && this.targetTierIndex < this.activeTierIndex,
      maxLeverageHoldSec: this.maxLeverageHoldSec,
      wolfAuraUnlockSec: WOLF_AURA_UNLOCK_SEC,
      wolfAuraActive: this.wolfAuraActive,
      scoreMultiplier: Math.round(spec.scoreMultiplier * wolfBonus * 100) / 100,
      corridorScale: spec.corridorScale,
      driftFactor: spec.driftFactor,
      marginAlertIntensity: spec.warningLevel,
      color: spec.color,
      label: spec.label,
    };
  }

  /**
   * 依目前槓桿檔位產出爆笑專屬穿倉死因
   */
  public getLiquidationReason(hitCause?: string | null): string {
    const tier = this.getActiveTier();
    if (tier === 100) {
      return this.wolfAuraActive
        ? '100x 穿倉！倒欠券商 $5,000,000（但你曾是華爾街之狼 🐺）'
        : '100x 穿倉！倒欠券商 $5,000,000（連球鞋都拿去抵押了）';
    }
    if (tier === 50) {
      return '50x 合約秒爆！保證金瞬間蒸發，券商已在樓下按門鈴！';
    }
    if (tier === 20) {
      return '20x 期貨斷頭！營業員打爆你的電話都救不回來！';
    }
    if (tier === 5) {
      return '5x 融資追繳失敗！維持率跌破 130% 慘遭斷頭！';
    }
    if (hitCause === 'top') return '現股追高套在山頂！';
    if (hitCause === 'bottom') return '現股跌破支撐停損出場！';
    return '操作失誤・光榮退場！';
  }

  private setTargetIndex(idx: number): LeverageTier {
    this.targetTierIndex = idx;
    if (idx > this.activeTierIndex) {
      // 加槓桿秒成交：市場永遠歡迎你梭哈
      this.activeTierIndex = idx;
      this.slippagePendingSec = 0;
    } else if (idx < this.activeTierIndex) {
      // 降槓桿觸發 0.5 秒滑價卡單延遲
      if (this.slippagePendingSec <= 0) {
        this.slippagePendingSec = SLIPPAGE_DELAY_SEC;
      }
    } else {
      this.slippagePendingSec = 0;
    }
    return this.getActiveTier();
  }
}

/**
 * 繪製高槓桿紫金電弧、滑價延遲警告與「華爾街之狼」旋轉光環
 */
export function drawLeverageAura(
  ctx: CanvasRenderingContext2D,
  state: Readonly<LeverageState>,
  playerScreenX: number,
  playerScreenY: number,
  width: number,
  height: number,
  timeSec: number
): void {
  if (state.activeTier <= 1 && !state.isSlippingDown) return;

  ctx.save();
  try {
    // 高槓桿螢幕邊緣追繳紅光警報
    if (state.marginAlertIntensity >= 0.5) {
      const pulse = 0.14 + Math.abs(Math.sin(timeSec * (4 + state.marginAlertIntensity * 6))) * 0.22;
      ctx.strokeStyle =
        state.activeTier === 100
          ? `rgba(255, 51, 102, ${pulse})`
          : `rgba(251, 146, 60, ${pulse * 0.8})`;
      ctx.lineWidth = state.activeTier === 100 ? 12 : 6;
      ctx.strokeRect(0, 0, width, height);
    }

    // 火箭周圍紫金電弧 / 華爾街之狼光環
    ctx.translate(playerScreenX, playerScreenY);
    if (state.wolfAuraActive) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.rotate(timeSec * 3.5);
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      for (let i = 0; i < 4; i++) {
        const ang = (Math.PI * 2 * i) / 4;
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', Math.cos(ang) * 32, Math.sin(ang) * 32);
      }
    } else if (state.activeTier >= 20) {
      ctx.strokeStyle = state.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 22 + Math.sin(timeSec * 14) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
  } finally {
    ctx.restore();
  }
}
