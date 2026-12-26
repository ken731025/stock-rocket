import type { TrendDirection } from '../types';

export type AnchorTriggerEvent =
  | 'start'
  | 'combo_high'
  | 'near_miss'
  | 'flash_crash'
  | 'bull_run'
  | 'powerup'
  | 'leverage_high'
  | 'crash';

export interface ReplayKeyframe {
  t: number;
  x: number;
  y: number;
  angle: number;
  price: number;
  trend: TrendDirection;
  thrusting: boolean;
  upperY?: number;
  lowerY?: number;
}

export interface AnchorComment {
  id: number;
  event: AnchorTriggerEvent;
  tickerText: string;
  spokenText: string;
  createdAtSec: number;
}

export interface CrashReplayClip {
  frames: ReplayKeyframe[];
  playerName: string;
  hitReason: string;
  score: number;
  elapsedSec: number;
  headline: string;
  tickerLine: string;
}

export interface MarginCallNoticeInfo {
  playerName: string;
  accountCode?: string;
  score: number;
  peakPrice: number;
  finalPrice: number;
  elapsedSec: number;
  hitReason: string;
  anchorRoast: string;
  leverageUsed?: number;
  dateText?: string;
}

const ANCHOR_LINES: Record<AnchorTriggerEvent, ReadonlyArray<{ ticker: string; spoken: string }>> = {
  start: [
    {
      ticker: '【股海快訊】散戶又進場了！老師再講一次：不要追高、不要融資、手不要抖！',
      spoken: '歡迎收看股海現場，這位散戶又進場了，祝你不要三秒畢業！',
    },
    {
      ticker: '【開盤直擊】開盤即歐印！現場交易室已經幫你準備好乾淨的公園紙箱！',
      spoken: '開盤就歐印，勇氣可嘉，紙箱幫你先留好了！',
    },
  ],
  combo_high: [
    {
      ticker: '【神操作警報】居然連段噴不停！外資緊急開會懷疑你偷看內線消息！',
      spoken: '哇塞這波操作有點東西，是不是有內線消息啊！',
    },
    {
      ticker: '【少年股神降臨】財經名嘴當場臉腫，這位玩家正在示範什麼叫教科書控盤！',
      spoken: '哩嘛幫幫忙，怎麼飛得比老師還穩！',
    },
  ],
  near_miss: [
    {
      ticker: '【驚險插針】差 0.1 公分就違約交割！心臟病患者請勿模仿這種擦邊飛法！',
      spoken: '唉唷喂呀！差一點就要睡公園了你知不知道！',
    },
    {
      ticker: '【生死一瞬間】剛剛那根黑 K 差點把你的頭削掉，這叫刀口舔血！',
      spoken: '差點斷頭啦！手不要抖啊！',
    },
  ],
  flash_crash: [
    {
      ticker: '【大盤急殺】空軍轟炸來了！現在還在往下接刀子的請自己舉手！',
      spoken: '閃崩啦！老師早就叫你不要買，哩嘛幫幫忙！',
    },
  ],
  bull_run: [
    {
      ticker: '【狂牛噴出】全面漲停！剛才嚇到停損的人現在正在廁所哭！',
      spoken: '噴出啦！抱緊處理，不要隨便下車！',
    },
  ],
  powerup: [
    {
      ticker: '【神秘利多】吃到救命道具！國安基金疑似進場護盤！',
      spoken: '喔喔喔！有大戶進場護盤囉！',
    },
  ],
  leverage_high: [
    {
      ticker: '【高槓桿警告】開這麼大槓桿是想明天買超跑還是明天去賣腎？',
      spoken: '槓桿拉這麼高，營業員已經在撥你的電話了！',
    },
  ],
  crash: [
    {
      ticker: '【重大快訊】光榮違約交割！老師早就叫你不要追高，哩嘛幫幫忙！',
      spoken: '爆倉啦！老師早就叫你不要買，恭喜光榮違約交割！',
    },
    {
      ticker: '【畢業典禮】本台獨家直擊！該名交易員成功把帳戶歸零，營業員淚崩中！',
      spoken: '哇哩咧直接畢業！違約交割單正在印了！',
    },
  ],
};

const REPLAY_MAX_FRAMES = 45; // 約 3 秒（15fps 精簡取樣）
const REPLAY_SAMPLE_INTERVAL_SEC = 1 / 15;

/**
 * #11 台味財經名嘴即時嘴砲＋3 秒鬼畜爆倉快訊回放＋違約交割單
 */
export class AnchorReplayManager {
  private voiceEnabled = false;
  private buffer: ReplayKeyframe[] = [];
  private lastSampleTimeSec = -999;
  private lastSpokenAtMs = 0;
  private commentSeq = 0;
  private recentComments: AnchorComment[] = [];
  private frozenClip: CrashReplayClip | null = null;

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
    if (!enabled) {
      this.stopSpeech();
    }
  }

  public isVoiceEnabled(): boolean {
    return this.voiceEnabled;
  }

  public reset(): void {
    this.buffer = [];
    this.lastSampleTimeSec = -999;
    this.recentComments = [];
    this.frozenClip = null;
    this.stopSpeech();
  }

  public getRecentComments(): AnchorComment[] {
    return this.recentComments.map((c) => ({ ...c }));
  }

  public getCurrentTickerText(): string {
    return (
      this.recentComments[0]?.tickerText ??
      '【股海快訊】市場波動劇烈，請各位韭菜繫好安全帶，嚴禁追高殺低！'
    );
  }

  public getBufferLength(): number {
    return this.buffer.length;
  }

  public getFrozenClip(): CrashReplayClip | null {
    return this.frozenClip
      ? {
          ...this.frozenClip,
          frames: this.frozenClip.frames.map((f) => ({ ...f })),
        }
      : null;
  }

  /** 觸發台味名嘴嘴砲台詞與可選 Web Speech 播報 */
  public triggerComment(
    event: AnchorTriggerEvent,
    elapsedSec: number,
    playerName = '散戶'
  ): AnchorComment {
    const pool = ANCHOR_LINES[event];
    const picked = pool[this.commentSeq % pool.length];
    const comment: AnchorComment = {
      id: ++this.commentSeq,
      event,
      tickerText: picked.ticker.replace('散戶', `【${playerName}】`),
      spokenText: picked.spoken,
      createdAtSec: elapsedSec,
    };

    this.recentComments.unshift(comment);
    if (this.recentComments.length > 8) {
      this.recentComments.pop();
    }

    if (this.voiceEnabled) {
      this.speakSafely(comment.spokenText, event === 'crash');
    }

    return comment;
  }

  /** 記錄飛行影格至 3 秒環形緩衝區（自動 15Hz 節流，最多保留 45 幀） */
  public recordFrame(frame: ReplayKeyframe, force = false): boolean {
    if (!force && frame.t - this.lastSampleTimeSec < REPLAY_SAMPLE_INTERVAL_SEC) {
      return false;
    }
    this.lastSampleTimeSec = frame.t;
    this.buffer.push({ ...frame });
    if (this.buffer.length > REPLAY_MAX_FRAMES) {
      this.buffer.shift();
    }
    return true;
  }

  /** 爆倉瞬間鎖定最後 3 秒影格並封裝鬼畜新聞回放片段 */
  public freezeCrashReplay(meta: {
    playerName: string;
    hitReason: string;
    score: number;
    elapsedSec: number;
  }): CrashReplayClip {
    const crashComment = this.triggerComment('crash', meta.elapsedSec, meta.playerName);
    const frames = this.buffer.map((f) => ({ ...f }));
    const clip: CrashReplayClip = {
      frames,
      playerName: meta.playerName.trim().slice(0, 14) || '交易員',
      hitReason: meta.hitReason,
      score: Math.max(0, Math.floor(meta.score)),
      elapsedSec: Math.max(0, meta.elapsedSec),
      headline: `快訊！【${meta.playerName}】於 ${meta.elapsedSec.toFixed(1)} 秒光榮違約交割！`,
      tickerLine: `${crashComment.tickerText} 死因：${meta.hitReason}（得分 ${Math.floor(meta.score).toLocaleString()}）`,
    };
    this.frozenClip = clip;
    return this.getFrozenClip() as CrashReplayClip;
  }

  /**
   * 在小畫布上無限循環繪製「死前 3 秒鬼畜慢動作快訊回放」
   * 播放速度 0.45x，最後 0.6 秒套用爆倉紅閃與鬼畜震動特寫。
   */
  public renderCrashReplayFrame(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    playbackTimeSec: number
  ): void {
    const clip = this.frozenClip;
    ctx.save();

    // 1. 新聞棚暗紅背景
    ctx.fillStyle = '#070b18';
    ctx.fillRect(0, 0, width, height);

    if (!clip || clip.frames.length === 0) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('尚無爆倉回放影格', width / 2, height / 2);
      ctx.restore();
      return;
    }

    const totalFrames = clip.frames.length;
    const loopDurationSec = Math.max(2.2, (totalFrames / 15) / 0.45 + 0.7);
    const localT = ((playbackTimeSec % loopDurationSec) + loopDurationSec) % loopDurationSec;
    const playPhase = Math.min(1, localT / (loopDurationSec - 0.6));
    const frameIdx = Math.min(totalFrames - 1, Math.floor(playPhase * (totalFrames - 1)));
    const cur = clip.frames[frameIdx];
    const isFreezeMoment = localT >= loopDurationSec - 0.6;

    // 鬼畜爆倉震動
    if (isFreezeMoment) {
      const shakeX = Math.sin(playbackTimeSec * 90) * 5;
      const shakeY = Math.cos(playbackTimeSec * 75) * 4;
      ctx.translate(shakeX, shakeY);
    }

    // 計算正規化視野範圍
    let minX = cur.x - 180;
    let maxX = cur.x + 120;
    let minY = cur.y - 120;
    let maxY = cur.y + 120;
    for (const f of clip.frames) {
      if (f.x < minX) minX = f.x;
      if (f.x > maxX) maxX = f.x;
      if (f.y < minY) minY = f.y;
      if (f.y > maxY) maxY = f.y;
    }
    const spanX = Math.max(100, maxX - minX);
    const spanY = Math.max(100, maxY - minY);
    const padX = 28;
    const topBarH = 34;
    const bottomBarH = 38;
    const playH = Math.max(40, height - topBarH - bottomBarH);

    const mapX = (wx: number) => padX + ((wx - minX) / spanX) * (width - padX * 2);
    const mapY = (wy: number) => topBarH + 16 + ((wy - minY) / spanY) * (playH - 32);

    // 2. 繪製最近 3 秒軌跡線
    ctx.lineWidth = 3;
    ctx.strokeStyle = cur.trend === 'up' ? '#00ff88' : '#ff3366';
    ctx.beginPath();
    for (let i = 0; i <= frameIdx; i++) {
      const pt = clip.frames[i];
      const sx = mapX(pt.x);
      const sy = mapY(pt.y);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    // 3. 火箭點與準星特寫
    const rx = mapX(cur.x);
    const ry = mapY(cur.y);
    ctx.fillStyle = isFreezeMoment ? '#ff2a5f' : '#facc15';
    ctx.beginPath();
    ctx.arc(rx, ry, isFreezeMoment ? 11 : 7, 0, Math.PI * 2);
    ctx.fill();

    if (isFreezeMoment) {
      ctx.strokeStyle = '#ff2a5f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(rx, ry, 24 + Math.sin(playbackTimeSec * 40) * 4, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💥 違約交割瞬間！', width / 2, topBarH + playH * 0.35);
    }

    // 4. 新聞棚頂部紅色「LIVE 爆倉回放」橫幅
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, width, topBarH);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`🔴 LIVE 慢動作回放 0.45x ｜ ${clip.headline}`, 12, topBarH / 2);

    // 5. 底部黃底黑字電視跑馬燈
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, height - bottomBarH, width, bottomBarH);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 13px sans-serif';
    const scrollOffset = (playbackTimeSec * 70) % (width + 420);
    ctx.fillText(clip.tickerLine, width - scrollOffset, height - bottomBarH / 2);

    ctx.restore();
  }

  private speakSafely(text: string, urgent: boolean): void {
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const now = Date.now();
      if (!urgent && now - this.lastSpokenAtMs < 3500) return;
      this.lastSpokenAtMs = now;
      if (urgent) {
        window.speechSynthesis.cancel();
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'zh-TW';
      utter.rate = 1.18;
      utter.pitch = 1.05;
      window.speechSynthesis.speak(utter);
    } catch {
      // 測試環境或不支援 TTS 的瀏覽器靜默忽略
    }
  }

  private stopSpeech(): void {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // 靜默容錯
    }
  }
}

/**
 * 繪製 1080×1350 假造《券商違約交割／追繳保證金緊急通知單》PNG
 */
export function renderMarginCallNoticeCanvas(
  canvas: HTMLCanvasElement,
  info: MarginCallNoticeInfo
): void {
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();

  // 1. 米白公文紙底
  ctx.fillStyle = '#fdf8ef';
  ctx.fillRect(0, 0, W, H);

  // 頂部警示紅條
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 0, W, 175);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('股海火箭綜合證券股份有限公司 ・ 風險控管部', W / 2, 58);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 56px sans-serif';
  ctx.fillText('違約交割／追繳保證金通知單', W / 2, 122);

  // 公文雙紅框
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 205, W - 96, H - 255);

  const accountCode = info.accountCode ?? `SR-${String(info.score % 99999).padStart(5, '0')}`;
  const deficitNtd = Math.max(
    87000,
    Math.round((info.score + 500) * (info.leverageUsed ?? 10) * 18)
  );
  const dateText = info.dateText ?? new Date().toLocaleString('zh-TW', { hour12: false });

  // 2. 客戶資訊表格
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1f2937';
  ctx.font = 'bold 32px sans-serif';
  ctx.fillText(`受文客戶：${info.playerName} 君`, 92, 275);
  ctx.fillText(`證券帳號：${accountCode}`, 92, 332);
  ctx.fillText(`通報時間：${dateText}`, 92, 389);

  // 分隔線
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(82, 430);
  ctx.lineTo(W - 82, 430);
  ctx.stroke();

  // 3. 追繳金額醒目紅框
  ctx.fillStyle = '#fee2e2';
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(88, 466, W - 176, 220, 18);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#991b1b';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('⚠️ 應立即補足之保證金缺口（新台幣）', W / 2, 520);

  ctx.fillStyle = '#dc2626';
  ctx.font = '900 72px monospace';
  ctx.fillText(`NT$ ${deficitNtd.toLocaleString()}`, W / 2, 608);

  // 4. 爆倉細節紀錄
  ctx.textAlign = 'left';
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('【違約事由與盤中紀錄】', 92, 748);

  ctx.font = '28px sans-serif';
  ctx.fillStyle = '#374151';
  ctx.fillText(`• 強制平倉死因：${info.hitReason}`, 108, 804);
  ctx.fillText(`• 本局最終得分：${info.score.toLocaleString()} 分（存活 ${info.elapsedSec.toFixed(1)} 秒）`, 108, 856);
  ctx.fillText(
    `• 盤中最高價 / 斷頭價：$${info.peakPrice.toFixed(2)} → $${info.finalPrice.toFixed(2)}`,
    108,
    908
  );

  // 5. 投顧名嘴毒舌批註框
  ctx.fillStyle = '#fef9c3';
  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(88, 960, W - 176, 165, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#854d0e';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('🎙️ 現場財經名嘴即時批註：', 118, 1006);

  ctx.fillStyle = '#1f2937';
  ctx.font = 'bold 29px sans-serif';
  ctx.fillText(`「${info.anchorRoast.slice(0, 30)}」`, 118, 1068);

  // 6. 巨大紅色「最速件・強制斷頭」印章
  ctx.save();
  ctx.translate(W - 220, 325);
  ctx.rotate(0.18);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 7;
  ctx.strokeRect(-115, -55, 230, 110);
  ctx.fillStyle = '#dc2626';
  ctx.textAlign = 'center';
  ctx.font = '900 36px sans-serif';
  ctx.fillText('強制斷頭', 0, -10);
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('公園紙箱已備', 0, 30);
  ctx.restore();

  // 7. 頁尾免責趣味標語
  ctx.textAlign = 'center';
  ctx.fillStyle = '#6b7280';
  ctx.font = '22px sans-serif';
  ctx.fillText(
    '※ 本通知單由《STOCK ROCKET 股海火箭》自動生成，純屬遊戲娛樂效果，切勿當真跑去借錢！',
    W / 2,
    1256
  );

  ctx.restore();
}
