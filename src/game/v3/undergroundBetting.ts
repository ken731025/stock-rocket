export const SPECTATOR_START_CHIPS = 1000;
export const SPOTLIGHT_SNIPE_THRESHOLD = 500;
export const SPOTLIGHT_SNIPE_DURATION_SEC = 8.0;

export interface SpectatorWallet {
  playerId: string;
  playerName: string;
  chips: number;
  totalWagered: number;
  totalWon: number;
  correctPredictions: number;
  snipeContributions: number;
}

export interface NextCrashBet {
  id: string;
  spectatorId: string;
  spectatorName: string;
  targetId: string;
  amount: number;
  odds: number;
  roundIndex: number;
  settled: boolean;
  won: boolean;
  payout: number;
}

export interface ActiveSpotlightSnipe {
  targetId: string;
  targetName: string;
  remainingSec: number;
  durationSec: number;
  totalFunded: number;
  contributors: string[];
  /** 畫面上的酸民彈幕語錄 */
  heckleLines: string[];
}

export interface BettingMatchAwards {
  /** 🏆 最佳毒奶王（押中最多或贏得最多籌碼的觀戰莊家） */
  bestJinxKing: {
    playerId: string;
    playerName: string;
    correctPredictions: number;
    netProfit: number;
    title: string;
  } | null;
  /** 👑 全房公敵存活獎（被狙擊＋被下重注最多卻撐最久者） */
  publicEnemySurvivor: {
    playerId: string;
    playerName: string;
    timesSniped: number;
    heatScore: number;
    title: string;
  } | null;
  leaderboard: SpectatorWallet[];
}

const HECKLE_TEMPLATES = [
  '證交所特別關切！盯緊這支！',
  '全場集資做空你啦，快爆倉！',
  '手抖了嗎？我壓了 500 籌碼你撐不過 10 秒！',
  '主力出貨中，請第一名立刻交出冠軍！',
  '聚光燈打開了，全房都在看你笑話！',
];

/**
 * #9 華爾街地下盤口（觀戰莊家與聚光燈狙擊）
 * 先爆倉的玩家轉職為地下莊家，持 1000 籌碼下注「下一個誰爆倉」，
 * 並可集資發起「證交所關切聚光燈」（SPOTLIGHT_SNIPE）狙擊領先者！
 */
export class UndergroundBettingManager {
  private spectators = new Map<string, SpectatorWallet>();
  private alivePlayers = new Map<string, string>(); // id -> name
  private bets: NextCrashBet[] = [];
  private snipePoolByTarget = new Map<string, { total: number; contributors: Set<string> }>();
  private activeSnipe: ActiveSpotlightSnipe | null = null;
  private heatReceivedByPlayer = new Map<
    string,
    { name: string; timesSniped: number; totalBetAgainst: number; survivedSnipes: number }
  >();
  private crashRoundIndex = 0;
  private betSeq = 0;

  public reset(initialPlayers: ReadonlyArray<{ id: string; name: string }> = []): void {
    this.spectators.clear();
    this.alivePlayers.clear();
    this.bets = [];
    this.snipePoolByTarget.clear();
    this.activeSnipe = null;
    this.heatReceivedByPlayer.clear();
    this.crashRoundIndex = 0;
    this.betSeq = 0;

    for (const p of initialPlayers) {
      this.alivePlayers.set(p.id, p.name);
      this.heatReceivedByPlayer.set(p.id, {
        name: p.name,
        timesSniped: 0,
        totalBetAgainst: 0,
        survivedSnipes: 0,
      });
    }
  }

  /** 淘汰玩家轉職為觀戰莊家，獲發 1000 籌碼 */
  public registerSpectator(playerId: string, playerName: string): SpectatorWallet {
    this.alivePlayers.delete(playerId);
    const existing = this.spectators.get(playerId);
    if (existing) return { ...existing };
    const wallet: SpectatorWallet = {
      playerId,
      playerName: playerName.trim().slice(0, 14) || '匿名莊家',
      chips: SPECTATOR_START_CHIPS,
      totalWagered: 0,
      totalWon: 0,
      correctPredictions: 0,
      snipeContributions: 0,
    };
    this.spectators.set(playerId, wallet);
    return { ...wallet };
  }

  public getWallet(playerId: string): SpectatorWallet | null {
    const w = this.spectators.get(playerId);
    return w ? { ...w } : null;
  }

  public getAlivePlayerIds(): string[] {
    return Array.from(this.alivePlayers.keys());
  }

  public getActiveSnipe(): ActiveSpotlightSnipe | null {
    return this.activeSnipe
      ? {
          ...this.activeSnipe,
          contributors: [...this.activeSnipe.contributors],
          heckleLines: [...this.activeSnipe.heckleLines],
        }
      : null;
  }

  public getSnipeProgress(targetId: string): { funded: number; threshold: number; ratio: number } {
    const pool = this.snipePoolByTarget.get(targetId);
    const funded = pool?.total ?? 0;
    return {
      funded,
      threshold: SPOTLIGHT_SNIPE_THRESHOLD,
      ratio: Math.min(1, funded / SPOTLIGHT_SNIPE_THRESHOLD),
    };
  }

  /** 計算目前對目標下注的動態賠率（活著的人越多，猜中賠率越高） */
  public getOddsForTarget(targetId: string): number {
    const aliveCount = Math.max(2, this.alivePlayers.size);
    const currentRoundBets = this.bets.filter(
      (b) => !b.settled && b.roundIndex === this.crashRoundIndex
    );
    const totalPool = currentRoundBets.reduce((s, b) => s + b.amount, 0);
    const onTarget = currentRoundBets
      .filter((b) => b.targetId === targetId)
      .reduce((s, b) => s + b.amount, 0);

    const baseOdds = 1.4 + (aliveCount - 2) * 0.45;
    if (totalPool <= 0) return Number(baseOdds.toFixed(2));
    const popularity = onTarget / totalPool;
    const adjusted = Math.max(1.25, Math.min(5.0, baseOdds * (1.2 - popularity * 0.45)));
    return Number(adjusted.toFixed(2));
  }

  /** 觀戰莊家下注「下一個誰爆倉」 */
  public placeNextCrashBet(
    spectatorId: string,
    targetId: string,
    amount: number
  ): NextCrashBet | null {
    const wallet = this.spectators.get(spectatorId);
    const cleanAmount = Math.floor(amount);
    if (!wallet || cleanAmount <= 0 || cleanAmount > wallet.chips) return null;
    if (!this.alivePlayers.has(targetId)) return null;

    const odds = this.getOddsForTarget(targetId);
    wallet.chips -= cleanAmount;
    wallet.totalWagered += cleanAmount;

    const bet: NextCrashBet = {
      id: `bet_${++this.betSeq}`,
      spectatorId,
      spectatorName: wallet.playerName,
      targetId,
      amount: cleanAmount,
      odds,
      roundIndex: this.crashRoundIndex,
      settled: false,
      won: false,
      payout: 0,
    };
    this.bets.push(bet);

    const heat = this.heatReceivedByPlayer.get(targetId);
    if (heat) {
      heat.totalBetAgainst += cleanAmount;
    }

    return { ...bet };
  }

  /** 集資發起「證交所關切聚光燈」（SPOTLIGHT_SNIPE） */
  public contributeSpotlightSnipe(
    spectatorId: string,
    targetId: string,
    amount: number
  ): { accepted: boolean; triggered: boolean; snipe: ActiveSpotlightSnipe | null } {
    const wallet = this.spectators.get(spectatorId);
    const cleanAmount = Math.floor(amount);
    if (!wallet || cleanAmount <= 0 || cleanAmount > wallet.chips) {
      return { accepted: false, triggered: false, snipe: this.getActiveSnipe() };
    }
    const targetName = this.alivePlayers.get(targetId);
    if (!targetName) {
      return { accepted: false, triggered: false, snipe: this.getActiveSnipe() };
    }

    wallet.chips -= cleanAmount;
    wallet.snipeContributions += cleanAmount;

    let pool = this.snipePoolByTarget.get(targetId);
    if (!pool) {
      pool = { total: 0, contributors: new Set<string>() };
      this.snipePoolByTarget.set(targetId, pool);
    }
    pool.total += cleanAmount;
    pool.contributors.add(wallet.playerName);

    if (pool.total >= SPOTLIGHT_SNIPE_THRESHOLD) {
      const contributors = Array.from(pool.contributors);
      const totalFunded = pool.total;
      this.snipePoolByTarget.delete(targetId);

      this.activeSnipe = {
        targetId,
        targetName,
        remainingSec: SPOTLIGHT_SNIPE_DURATION_SEC,
        durationSec: SPOTLIGHT_SNIPE_DURATION_SEC,
        totalFunded,
        contributors,
        heckleLines: [
          `${contributors.join('、')} 集資 ${totalFunded} 籌碼狙擊「${targetName}」！`,
          HECKLE_TEMPLATES[totalFunded % HECKLE_TEMPLATES.length],
        ],
      };

      const heat = this.heatReceivedByPlayer.get(targetId);
      if (heat) {
        heat.timesSniped += 1;
      }

      return { accepted: true, triggered: true, snipe: this.getActiveSnipe() };
    }

    return { accepted: true, triggered: false, snipe: this.getActiveSnipe() };
  }

  /** 每幀更新聚光燈倒數（若目標撐完整段聚光燈時間，記錄為奇蹟存活） */
  public update(dt: number): { snipeExpiredSurvived: boolean; targetId: string | null } {
    if (!this.activeSnipe || dt <= 0) {
      return { snipeExpiredSurvived: false, targetId: null };
    }
    this.activeSnipe.remainingSec = Math.max(0, this.activeSnipe.remainingSec - dt);
    if (this.activeSnipe.remainingSec <= 0) {
      const targetId = this.activeSnipe.targetId;
      const survived = this.alivePlayers.has(targetId);
      if (survived) {
        const heat = this.heatReceivedByPlayer.get(targetId);
        if (heat) heat.survivedSnipes += 1;
      }
      this.activeSnipe = null;
      return { snipeExpiredSurvived: survived, targetId };
    }
    return { snipeExpiredSurvived: false, targetId: null };
  }

  /** 有玩家爆倉時：結算當輪「下一個爆倉」賭盤並讓該玩家轉職加入莊家席 */
  public onPlayerCrashed(
    crashedId: string,
    crashedName: string
  ): { settledBets: NextCrashBet[]; snipeKill: boolean } {
    const settledBets: NextCrashBet[] = [];
    for (const bet of this.bets) {
      if (bet.settled || bet.roundIndex !== this.crashRoundIndex) continue;
      bet.settled = true;
      if (bet.targetId === crashedId) {
        bet.won = true;
        bet.payout = Math.round(bet.amount * bet.odds);
        const wallet = this.spectators.get(bet.spectatorId);
        if (wallet) {
          wallet.chips += bet.payout;
          wallet.totalWon += bet.payout;
          wallet.correctPredictions += 1;
        }
      }
      settledBets.push({ ...bet });
    }

    const snipeKill = this.activeSnipe?.targetId === crashedId;
    if (snipeKill) {
      this.activeSnipe = null;
    }

    this.snipePoolByTarget.delete(crashedId);
    this.alivePlayers.delete(crashedId);
    this.crashRoundIndex += 1;

    // 剛爆倉者立刻領 1000 籌碼轉職觀戰莊家
    this.registerSpectator(crashedId, crashedName);

    return { settledBets, snipeKill };
  }

  /** 取得指定目標目前的總酸民押注額（供畫面壓注條顯示） */
  public getCurrentRoundBetSummary(): Array<{ targetId: string; targetName: string; amount: number }> {
    const totals = new Map<string, number>();
    for (const bet of this.bets) {
      if (bet.settled || bet.roundIndex !== this.crashRoundIndex) continue;
      totals.set(bet.targetId, (totals.get(bet.targetId) ?? 0) + bet.amount);
    }
    return Array.from(this.alivePlayers.entries())
      .map(([targetId, targetName]) => ({
        targetId,
        targetName,
        amount: totals.get(targetId) ?? 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }

  /** 對局結束：頒發「最佳毒奶王」與「全房公敵存活獎」 */
  public settleMatch(winnerId?: string): BettingMatchAwards {
    const leaderboard = Array.from(this.spectators.values())
      .map((w) => ({ ...w }))
      .sort((a, b) => b.chips - a.chips);

    // 最佳毒奶王：有參與下注或押中者中，優先比押中次數再比淨利
    const bettors = leaderboard.filter((w) => w.totalWagered > 0 || w.correctPredictions > 0);
    bettors.sort((a, b) => {
      if (b.correctPredictions !== a.correctPredictions) {
        return b.correctPredictions - a.correctPredictions;
      }
      return b.chips - a.chips;
    });
    const topJinx = bettors[0] ?? null;

    // 全房公敵存活獎：優先計算被狙擊次數 + 被押注熱度 + 冠軍加權
    let bestEnemy: BettingMatchAwards['publicEnemySurvivor'] = null;
    let bestHeatScore = -1;
    for (const [playerId, info] of this.heatReceivedByPlayer.entries()) {
      const winnerBonus = winnerId && playerId === winnerId ? 400 : 0;
      const heatScore =
        info.timesSniped * 500 +
        info.survivedSnipes * 350 +
        info.totalBetAgainst +
        winnerBonus;
      if (heatScore > bestHeatScore && (info.timesSniped > 0 || info.totalBetAgainst > 0 || winnerBonus > 0)) {
        bestHeatScore = heatScore;
        bestEnemy = {
          playerId,
          playerName: info.name,
          timesSniped: info.timesSniped,
          heatScore,
          title: '👑 全房公敵存活獎',
        };
      }
    }

    return {
      bestJinxKing: topJinx
        ? {
            playerId: topJinx.playerId,
            playerName: topJinx.playerName,
            correctPredictions: topJinx.correctPredictions,
            netProfit: topJinx.chips - SPECTATOR_START_CHIPS,
            title: '🔮 最佳毒奶王',
          }
        : null,
      publicEnemySurvivor: bestEnemy,
      leaderboard,
    };
  }
}

/**
 * 繪製「證交所關切聚光燈」（SPOTLIGHT_SNIPE）頭頂聚光柱與酸民壓注條
 */
export function drawSpotlightSnipeOverlay(
  ctx: CanvasRenderingContext2D,
  snipe: ActiveSpotlightSnipe | null,
  targetSX: number,
  targetSY: number,
  width: number,
  height: number,
  timeSec: number
): void {
  if (!snipe || snipe.remainingSec <= 0) return;

  ctx.save();

  const flicker = 0.78 + Math.sin(timeSec * 18) * 0.16;
  const beamTopHalf = 36;
  const beamBottomHalf = 115;

  // 1. 從畫面頂端打向目標火箭的紅色警戒聚光燈柱
  const beamGrad = ctx.createLinearGradient(targetSX, 0, targetSX, height);
  beamGrad.addColorStop(0, `rgba(244, 63, 94, ${0.42 * flicker})`);
  beamGrad.addColorStop(0.65, `rgba(251, 191, 36, ${0.18 * flicker})`);
  beamGrad.addColorStop(1, 'rgba(244, 63, 94, 0.03)');

  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(targetSX - beamTopHalf, 0);
  ctx.lineTo(targetSX + beamTopHalf, 0);
  ctx.lineTo(targetSX + beamBottomHalf, height);
  ctx.lineTo(targetSX - beamBottomHalf, height);
  ctx.closePath();
  ctx.fill();

  // 2. 鎖定目標頭頂紅圈準星
  const ringR = 34 + Math.sin(timeSec * 10) * 4;
  ctx.strokeStyle = '#ff2a5f';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(targetSX, targetSY, ringR, 0, Math.PI * 2);
  ctx.stroke();

  // 3. 頂部「證交所特別關切」酸民壓注進度條
  const bannerW = Math.min(480, width - 32);
  const bannerX = (width - bannerW) / 2;
  const bannerY = 18;
  const progress = Math.max(0, Math.min(1, snipe.remainingSec / snipe.durationSec));

  ctx.fillStyle = 'rgba(24, 6, 16, 0.88)';
  ctx.strokeStyle = '#fb7185';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bannerX, bannerY, bannerW, 56, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fecdd3';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `🚨 證交所關切狙擊：【${snipe.targetName}】｜ 倒數 ${snipe.remainingSec.toFixed(1)}s`,
    width / 2,
    bannerY + 18
  );

  // 酸民彈幕語錄
  ctx.fillStyle = '#fde047';
  ctx.font = '11px sans-serif';
  ctx.fillText(snipe.heckleLines[0] ?? '全場莊家正在集資做空你！', width / 2, bannerY + 35);

  // 剩餘時間條
  const barX = bannerX + 16;
  const barW = bannerW - 32;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(barX, bannerY + 45, barW, 5);
  ctx.fillStyle = '#ff2a5f';
  ctx.fillRect(barX, bannerY + 45, barW * progress, 5);

  ctx.restore();
}
