import { createSeededRng } from '../prng';

export type ForkBranch = 'upper' | 'lower';

export type ForkOutcome = 'pending' | 'beat_gold' | 'miss_hell';

export interface EarningsForkInstance {
  id: number;
  announceX: number;
  splitX: number;
  endX: number;
  baseCenterY: number;
  halfWidth: number;
  companyName: string;
  rumorText: string;
  rumorPointsTo: ForkBranch;
  actualGoldBranch: ForkBranch;
  isContrarianRumor: boolean;
  chosenBranch: ForkBranch | null;
  outcome: ForkOutcome;
  revealFlashSec: number;
  resolved: boolean;
  bonusClaimed: boolean;
}

export interface EarningsForkUpdateParams {
  dt: number;
  playerX: number;
  playerY: number;
  sampleAt: (worldX: number) => { centerY: number; halfWidth: number };
}

export interface EarningsForkUpdateResult {
  activeFork: EarningsForkInstance | null;
  justEnteredBranch: ForkBranch | null;
  outcome: ForkOutcome;
  corridorScale: number;
  slopeBias: number;
  bonusScore: number;
  coinsRainActive: boolean;
  hellWarningActive: boolean;
  floatingText: string | null;
}

const RUMOR_POOL: readonly { company: string; upperHint: string; lowerHint: string }[] = [
  {
    company: '輝達 AI 晶片',
    upperHint: '匿名外資喊：「EPS 肯定爆表，快押上路↗」',
    lowerHint: '神秘爆料：「利多出盡準備出貨，押下路↘」',
  },
  {
    company: '台積晶圓廠',
    upperHint: '某投顧老師：「法說會大噴發，全力衝上路↗」',
    lowerHint: '論壇冥燈：「財報藏雷小心變法會，走下路↘」',
  },
  {
    company: '特斯拉電動車',
    upperHint: '華爾街分析師：「交車量超預期，上路必勝↗」',
    lowerHint: '空頭機構報告：「毛利率腰斬，押下路穩賺↘」',
  },
  {
    company: '宇宙迷因幣',
    upperHint: '馬斯克發了隻狗：「上路 To The Moon↗」',
    lowerHint: '鏈上巨鯨轉出：「快逃啊！走下路避險↘」',
  },
];

/**
 * 財報盲盒雙岔路管理器：「利多噴出」vs「法說變法會」
 * - 週期性在前方產生上下雙通道岔口＋50% 反指標外資小道消息
 * - 飛過 splitX 依上下位置押寶開獎：
 *   - 猜對（beat_gold）：黃金大道（寬通道 1.32x＋金幣雨＋即時 +600）
 *   - 猜錯（miss_hell）：法說變法會地獄（急墜斜率＋紅光警告），撐出出口直接豪贈 +3000「逆勢抄底王！」
 */
export class EarningsForkManager {
  private rng: () => number = Math.random;
  private enabled = true;
  private nextId = 1;
  private nextSpawnX = 1600;
  private forks: EarningsForkInstance[] = [];

  constructor(seed?: number) {
    if (seed !== undefined) {
      this.rng = createSeededRng((seed ^ 0x85ebca6b) >>> 0);
    }
  }

  public reset(options?: { seed?: number; enabled?: boolean; firstForkX?: number }): void {
    this.enabled = options?.enabled ?? true;
    this.rng =
      options?.seed !== undefined
        ? createSeededRng((options.seed ^ 0x85ebca6b) >>> 0)
        : Math.random;
    this.nextId = 1;
    this.nextSpawnX = options?.firstForkX ?? 1600;
    this.forks = [];
  }

  public getForks(): readonly EarningsForkInstance[] {
    return this.forks;
  }

  public getActiveFork(playerX: number): EarningsForkInstance | null {
    for (const fork of this.forks) {
      if (playerX >= fork.announceX && playerX <= fork.endX + 120) {
        return fork;
      }
    }
    return null;
  }

  /**
   * 明確生成一組財報雙岔路（方便劇本與單元測試）
   */
  public spawnForkAt(
    splitX: number,
    centerY: number,
    halfWidth: number,
    override?: { actualGoldBranch?: ForkBranch; rumorPointsTo?: ForkBranch }
  ): EarningsForkInstance {
    const template = RUMOR_POOL[Math.floor(this.rng() * RUMOR_POOL.length)] ?? RUMOR_POOL[0];
    const rumorPointsTo: ForkBranch =
      override?.rumorPointsTo ?? (this.rng() < 0.5 ? 'upper' : 'lower');
    // 50% 機率外資小道消息是反指標！
    const isContrarian =
      override?.actualGoldBranch !== undefined
        ? override.actualGoldBranch !== rumorPointsTo
        : this.rng() < 0.5;
    const actualGoldBranch: ForkBranch =
      override?.actualGoldBranch ??
      (isContrarian ? (rumorPointsTo === 'upper' ? 'lower' : 'upper') : rumorPointsTo);

    const instance: EarningsForkInstance = {
      id: this.nextId++,
      announceX: splitX - 480,
      splitX,
      endX: splitX + 1150,
      baseCenterY: centerY,
      halfWidth,
      companyName: template.company,
      rumorText: rumorPointsTo === 'upper' ? template.upperHint : template.lowerHint,
      rumorPointsTo,
      actualGoldBranch,
      isContrarianRumor: isContrarian,
      chosenBranch: null,
      outcome: 'pending',
      revealFlashSec: 0,
      resolved: false,
      bonusClaimed: false,
    };

    this.forks.push(instance);
    return instance;
  }

  public update(params: EarningsForkUpdateParams): EarningsForkUpdateResult {
    const { dt, playerX, playerY, sampleAt } = params;
    const res: EarningsForkUpdateResult = {
      activeFork: null,
      justEnteredBranch: null,
      outcome: 'pending',
      corridorScale: 1.0,
      slopeBias: 0,
      bonusScore: 0,
      coinsRainActive: false,
      hellWarningActive: false,
      floatingText: null,
    };

    if (!this.enabled) return res;

    // 週期在前方生成財報雙岔路
    if (playerX + 820 >= this.nextSpawnX) {
      const sample = sampleAt(this.nextSpawnX);
      this.spawnForkAt(this.nextSpawnX, sample.centerY, sample.halfWidth);
      this.nextSpawnX += 2600 + Math.floor(this.rng() * 800);
    }

    for (const fork of this.forks) {
      if (fork.revealFlashSec > 0) {
        fork.revealFlashSec = Math.max(0, fork.revealFlashSec - dt);
      }

      // 進入岔路決策點開獎
      if (fork.chosenBranch === null && playerX >= fork.splitX) {
        const chosen: ForkBranch = playerY <= fork.baseCenterY ? 'upper' : 'lower';
        fork.chosenBranch = chosen;
        fork.revealFlashSec = 1.2;
        res.justEnteredBranch = chosen;

        if (chosen === fork.actualGoldBranch) {
          fork.outcome = 'beat_gold';
          res.bonusScore += 600;
          res.floatingText = `🏆 ${fork.companyName} 財報超預期 Beat！黃金大道金幣雨 +600！`;
        } else {
          fork.outcome = 'miss_hell';
          res.floatingText = `💀 ${fork.companyName} 法說變法會！地獄急墜（活出出口 +3000）！`;
        }
      }

      // 在分岔路段內套用對應環境效果
      if (playerX >= fork.splitX && playerX <= fork.endX) {
        res.activeFork = fork;
        res.outcome = fork.outcome;
        if (fork.outcome === 'beat_gold') {
          res.corridorScale = 1.32;
          res.slopeBias = -0.35;
          res.coinsRainActive = true;
        } else if (fork.outcome === 'miss_hell') {
          res.corridorScale = 0.86;
          res.slopeBias = 0.65;
          res.hellWarningActive = true;
        }
      } else if (playerX >= fork.announceX && playerX < fork.splitX) {
        res.activeFork = fork;
      }

      // 衝出出口結算逆勢抄底王獎金
      if (!fork.resolved && playerX > fork.endX) {
        fork.resolved = true;
        if (fork.outcome === 'miss_hell' && !fork.bonusClaimed) {
          fork.bonusClaimed = true;
          res.bonusScore += 3000;
          res.floatingText = '🔥 逆勢抄底王！活出法會地獄豪奪 +3000 分！';
        }
      }
    }

    // 清理背後已遠離的分岔
    this.forks = this.forks.filter((f) => f.endX > playerX - 420);
    return res;
  }
}

/**
 * 繪製財報盲盒雙岔路隔牆、外資反指標小道消息、開獎閃燈、黃金大道與法會紅光警告
 */
export function drawEarningsFork(
  ctx: CanvasRenderingContext2D,
  forks: readonly EarningsForkInstance[],
  toSX: (worldX: number) => number,
  toSY: (worldY: number) => number,
  width: number,
  height: number,
  timeSec: number
): void {
  if (forks.length === 0) return;

  ctx.save();
  try {
    for (const fork of forks) {
      const splitSX = toSX(fork.splitX);
      const endSX = toSX(fork.endX);
      const centerSY = toSY(fork.baseCenterY);

      if (endSX < -80 || splitSX > width + 320) continue;

      // 1) 開獎後的黃金大道或法會地獄氛圍特效
      if (fork.outcome === 'beat_gold' && splitSX < width && endSX > 0) {
        const left = Math.max(0, splitSX);
        const right = Math.min(width, endSX);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
        ctx.fillRect(left, 0, Math.max(0, right - left), height);

        // 金幣雨
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        for (let i = 0; i < 8; i++) {
          const cx = left + ((i * 113 + timeSec * 90) % Math.max(40, right - left));
          const cy = ((i * 83 + timeSec * 180) % height);
          ctx.fillStyle = '#fbbf24';
          ctx.fillText('🪙', cx, cy);
        }
      } else if (fork.outcome === 'miss_hell' && splitSX < width && endSX > 0) {
        const pulse = 0.12 + Math.abs(Math.sin(timeSec * 10)) * 0.16;
        const left = Math.max(0, splitSX);
        const right = Math.min(width, endSX);
        ctx.fillStyle = `rgba(255, 45, 85, ${pulse})`;
        ctx.fillRect(left, 0, Math.max(0, right - left), height);
      }

      // 2) 分岔三角形中隔牆與上下路標牌
      if (splitSX > -120 && splitSX < width + 180) {
        ctx.save();
        ctx.fillStyle = fork.outcome === 'miss_hell' ? '#ff3366' : '#fbbf24';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(splitSX - 26, centerSY);
        ctx.lineTo(splitSX + 26, centerSY - 18);
        ctx.lineTo(splitSX + 26, centerSY + 18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 上下路看板
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#00ff88';
        ctx.fillText('↗ 上路：押利多超預期', splitSX + 16, centerSY - fork.halfWidth * 0.55);
        ctx.fillStyle = '#ff6b81';
        ctx.fillText('↘ 下路：押利多出盡', splitSX + 16, centerSY + fork.halfWidth * 0.58);

        // 頂部外資小道消息橫幅（尚未開獎前）
        if (fork.outcome === 'pending') {
          const bannerW = Math.min(360, width - 32);
          const bx = (width - bannerW) / 2;
          const by = 44;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(bx, by, bannerW, 44, 10);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#fbbf24';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(`📊 ${fork.companyName} 盤後財報開獎倒數！`, width / 2, by + 16);
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '11px sans-serif';
          ctx.fillText(fork.rumorText, width / 2, by + 33, bannerW - 16);
        }
        ctx.restore();
      }

      // 3) 瞬間開獎 EPS 大字閃燈
      if (fork.revealFlashSec > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, fork.revealFlashSec);
        ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = fork.outcome === 'beat_gold' ? '#fde047' : '#ff3366';
        const title =
          fork.outcome === 'beat_gold'
            ? '💰 EPS BEAT!! 黃金大道開啟！'
            : '💀 法說變法會！撐出出口 +3000！';
        ctx.fillText(title, width / 2, height * 0.28);
        ctx.restore();
      }
    }
  } finally {
    ctx.restore();
  }
}
