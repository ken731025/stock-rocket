export type MacroWeatherKind =
  | 'BULL_FIREWORKS'
  | 'BEAR_CYBER_STORM'
  | 'SIDEWAYS_FOG'
  | 'MANIA_METEORS';

export interface MacroWeatherState {
  kind: MacroWeatherKind;
  icon: string;
  label: string;
  subtitle: string;
  marketChangePct: number;
  fearGreedIndex: number;
  skyTint: string;
  updatedAtIso: string;
}

export interface WhatIfReceipt {
  serialNo: string;
  timestampText: string;
  score: number;
  peakPrice: number;
  elapsedSec: number;
  returnPct: number;
  principalTwd: number;
  tsmcFinalTwd: number;
  tsmcProfitTwd: number;
  btcFinalTwd: number;
  btcProfitTwd: number;
  bobaCups: number;
  tokyoTickets: number;
  taipeiDownPaymentRatio: number;
  verdictTitle: string;
  verdictQuote: string;
}

const PRINCIPAL_TWD = 100_000;
const BOBA_PRICE_TWD = 70;
const TOKYO_TICKET_TWD = 14_000;
const TAIPEI_DOWN_PAYMENT_TWD = 3_000_000;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * 依據即時大盤漲跌幅與恐懼貪婪指數（0~100）決定遊戲背景天象
 */
export function resolveMacroWeather(
  marketChangePct: number,
  fearGreedIndex = 50,
  nowDate = new Date()
): MacroWeatherState {
  const safeChange = Number.isFinite(marketChangePct) ? marketChangePct : 0;
  const safeFG = clamp(Number.isFinite(fearGreedIndex) ? fearGreedIndex : 50, 0, 100);
  const iso = nowDate.toISOString();

  if (safeFG >= 78 || safeChange >= 2.8) {
    return {
      kind: 'MANIA_METEORS',
      icon: '🌠',
      label: '狂熱流星雨',
      subtitle: 'FOMO 爆表！全市場資金化作流星劃破夜空',
      marketChangePct: Number(safeChange.toFixed(2)),
      fearGreedIndex: Math.round(safeFG),
      skyTint: 'rgba(192, 132, 252, 0.11)',
      updatedAtIso: iso,
    };
  }

  if (safeChange >= 0.75 || safeFG >= 62) {
    return {
      kind: 'BULL_FIREWORKS',
      icon: '☀️',
      label: '多頭晴空煙火',
      subtitle: '大盤氣勢如虹，金光煙火慶祝牛市升空',
      marketChangePct: Number(safeChange.toFixed(2)),
      fearGreedIndex: Math.round(safeFG),
      skyTint: 'rgba(250, 204, 21, 0.08)',
      updatedAtIso: iso,
    };
  }

  if (safeChange <= -1.0 || safeFG <= 32) {
    return {
      kind: 'BEAR_CYBER_STORM',
      icon: '🌧️',
      label: '空頭賽博暴雨閃電',
      subtitle: '市場恐慌雷雨交加，抓緊操作衝破烏雲！',
      marketChangePct: Number(safeChange.toFixed(2)),
      fearGreedIndex: Math.round(safeFG),
      skyTint: 'rgba(255, 51, 102, 0.1)',
      updatedAtIso: iso,
    };
  }

  return {
    kind: 'SIDEWAYS_FOG',
    icon: '🌫️',
    label: '盤整迷霧',
    subtitle: '多空方向未明，濃霧中暗藏大變盤契機',
    marketChangePct: Number(safeChange.toFixed(2)),
    fearGreedIndex: Math.round(safeFG),
    skyTint: 'rgba(148, 163, 184, 0.09)',
    updatedAtIso: iso,
  };
}

/**
 * 尚未抓取即時大盤時，依日期產生確定性預設每日天象（確保離線也有變化）
 */
export function getDailyDefaultMacroWeather(nowDate = new Date()): MacroWeatherState {
  const dayHash =
    nowDate.getFullYear() * 372 + (nowDate.getMonth() + 1) * 31 + nowDate.getDate();
  const bucket = Math.abs(dayHash) % 4;
  if (bucket === 0) return resolveMacroWeather(1.6, 68, nowDate);
  if (bucket === 1) return resolveMacroWeather(-1.9, 26, nowDate);
  if (bucket === 2) return resolveMacroWeather(0.2, 50, nowDate);
  return resolveMacroWeather(3.4, 84, nowDate);
}

/**
 * 輕量高效 Canvas 2D 天象粒子疊層（純程序運算、零每幀陣列配置、完整 save/restore）
 */
export function drawMacroWeather(
  ctx: CanvasRenderingContext2D,
  weather: MacroWeatherState,
  width: number,
  height: number,
  timeSec: number
): void {
  if (width <= 0 || height <= 0) return;

  ctx.save();

  // 氛圍濾鏡層
  ctx.fillStyle = weather.skyTint;
  ctx.fillRect(0, 0, width, height);

  if (weather.kind === 'BULL_FIREWORKS') {
    // ☀️ 多頭晴空煙火：3 組週期綻放的金色／綠霓虹煙火
    for (let b = 0; b < 3; b++) {
      const cycle = (timeSec * 0.42 + b * 0.37) % 1;
      const cx = width * (0.2 + b * 0.3);
      const cy = height * (0.18 + (b % 2) * 0.14);
      const alpha = Math.max(0, 1 - cycle * 1.15) * 0.55;
      const maxR = 26 + cycle * 64;
      ctx.strokeStyle = b === 1 ? `rgba(0, 255, 136, ${alpha.toFixed(2)})` : `rgba(250, 204, 21, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 1.6;
      for (let ray = 0; ray < 10; ray++) {
        const ang = (ray / 10) * Math.PI * 2 + b * 0.4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * (maxR * 0.45), cy + Math.sin(ang) * (maxR * 0.45));
        ctx.lineTo(cx + Math.cos(ang) * maxR, cy + Math.sin(ang) * maxR);
        ctx.stroke();
      }
    }
  } else if (weather.kind === 'BEAR_CYBER_STORM') {
    // 🌧️ 空頭賽博暴雨＋偶發閃電
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 34; i++) {
      const rx = ((i * 97 + timeSec * 190) % (width + 60)) - 30;
      const ry = ((i * 71 + timeSec * 520) % (height + 40)) - 20;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 8, ry + 22);
    }
    ctx.stroke();

    // 每 ~4.5 秒閃一下微弱紅白雷光
    const flashPhase = (timeSec * 0.22) % 1;
    if (flashPhase > 0.94) {
      const flashAlpha = (1 - (flashPhase - 0.94) / 0.06) * 0.18;
      ctx.fillStyle = `rgba(248, 250, 252, ${flashAlpha.toFixed(2)})`;
      ctx.fillRect(0, 0, width, height);
    }
  } else if (weather.kind === 'SIDEWAYS_FOG') {
    // 🌫️ 盤整迷霧：4 條緩慢漂移的半透明霧帶
    for (let i = 0; i < 4; i++) {
      const fx = ((timeSec * (14 + i * 5) + i * 240) % (width + 320)) - 160;
      const fy = height * (0.2 + i * 0.2);
      const grad = ctx.createRadialGradient(fx, fy, 10, fx, fy, 160);
      grad.addColorStop(0, 'rgba(203, 213, 225, 0.11)');
      grad.addColorStop(1, 'rgba(203, 213, 225, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(fx, fy, 160, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // 🌠 狂熱流星雨：5 條斜飛霓虹流星
    for (let i = 0; i < 5; i++) {
      const t = (timeSec * (0.55 + i * 0.11) + i * 0.29) % 1;
      const sx = width * (0.25 + i * 0.19) - t * width * 0.45;
      const sy = height * 0.05 + t * height * 0.55;
      const alpha = Math.sin(t * Math.PI) * 0.65;
      ctx.strokeStyle =
        i % 2 === 0
          ? `rgba(244, 114, 182, ${alpha.toFixed(2)})`
          : `rgba(125, 211, 252, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 42, sy - 26);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * 計算「平行時空對帳單」：將單局表現換算成 2018 年投入 10 萬買台積電／BTC 對應身價與趣味物價
 */
export function computeWhatIfReceipt(
  score: number,
  peakPrice: number,
  elapsedSec: number,
  nowDate = new Date()
): WhatIfReceipt {
  const safeScore = Math.max(0, Number.isFinite(score) ? score : 0);
  const safePeak = Math.max(10, Number.isFinite(peakPrice) ? peakPrice : 100);
  const safeElapsed = Math.max(0, Number.isFinite(elapsedSec) ? elapsedSec : 0);

  // 將單局分數＋高價峰值轉成有感的虛擬操盤報酬率（%）
  const returnPct = Number(
    Math.max(5, safeScore * 0.12 + Math.max(0, safePeak - 100) * 0.8 + safeElapsed * 1.1).toFixed(1)
  );

  // 2018 年投入 10 萬台幣於台積電（基礎約 4.5x）與 BTC（基礎約 12x），再乘以玩家本局操盤係數
  const skillFactor = 0.55 + Math.min(3.5, returnPct / 180);
  const tsmcFinalTwd = Math.round(PRINCIPAL_TWD * (1 + 3.4 * skillFactor));
  const tsmcProfitTwd = Math.max(0, tsmcFinalTwd - PRINCIPAL_TWD);

  const btcFinalTwd = Math.round(PRINCIPAL_TWD * (1 + 10.5 * skillFactor));
  const btcProfitTwd = Math.max(0, btcFinalTwd - PRINCIPAL_TWD);

  const bobaCups = Math.floor(tsmcProfitTwd / BOBA_PRICE_TWD);
  const tokyoTickets = Number((tsmcProfitTwd / TOKYO_TICKET_TWD).toFixed(1));
  const taipeiDownPaymentRatio = Number((btcProfitTwd / TAIPEI_DOWN_PAYMENT_TWD).toFixed(2));

  let verdictTitle = '🌱 佛系存股新手';
  let verdictQuote = '雖然還沒財富自由，但至少珍奶可以每天加珍珠！';
  if (returnPct >= 450) {
    verdictTitle = '👑 平行時空華爾街神獸';
    verdictQuote = '早知道 2018 年就聽你的，現在已經在東京買整棟了！';
  } else if (returnPct >= 220) {
    verdictTitle = '🦈 跨宇宙狙擊手';
    verdictQuote = '這波操作讓台積電股東會想直接頒發榮譽董事給你！';
  } else if (returnPct >= 90) {
    verdictTitle = '💎 鑽石手實習操盤手';
    verdictQuote = '穩紮穩打賺到東京機票，下把拉高一點拼台北套房！';
  }

  const serialNo = `SR-${nowDate.getFullYear()}${String(nowDate.getMonth() + 1).padStart(2, '0')}${String(
    nowDate.getDate()
  ).padStart(2, '0')}-${String(Math.floor(safeScore) % 10000).padStart(4, '0')}`;

  const timestampText = `${nowDate.getFullYear()}/${String(nowDate.getMonth() + 1).padStart(
    2,
    '0'
  )}/${String(nowDate.getDate()).padStart(2, '0')} ${String(nowDate.getHours()).padStart(
    2,
    '0'
  )}:${String(nowDate.getMinutes()).padStart(2, '0')}`;

  return {
    serialNo,
    timestampText,
    score: Math.round(safeScore),
    peakPrice: Number(safePeak.toFixed(2)),
    elapsedSec: Number(safeElapsed.toFixed(1)),
    returnPct,
    principalTwd: PRINCIPAL_TWD,
    tsmcFinalTwd,
    tsmcProfitTwd,
    btcFinalTwd,
    btcProfitTwd,
    bobaCups,
    tokyoTickets,
    taipeiDownPaymentRatio,
    verdictTitle,
    verdictQuote,
  };
}

function drawZigzagEdge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  teeth: number,
  toothHeight: number,
  pointingUp: boolean
): void {
  const step = width / teeth;
  const dir = pointingUp ? -1 : 1;
  ctx.moveTo(x, y);
  for (let i = 0; i < teeth; i++) {
    const midX = x + (i + 0.5) * step;
    const endX = x + (i + 1) * step;
    ctx.lineTo(midX, y + dir * toothHeight);
    ctx.lineTo(endX, y);
  }
}

/**
 * 繪製超逼真鋸齒紙邊熱感應紙「平行時空券商對帳單」PNG（540 x 880）
 */
export function renderThermalReceiptCanvas(
  canvas: HTMLCanvasElement,
  receipt: WhatIfReceipt
): void {
  const W = 540;
  const H = 880;
  canvas.width = W;
  canvas.height = H;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();

  // 深色桌面底襯
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, W, H);

  // 熱感應紙本體（含上下鋸齒撕紙邊）
  const padX = 28;
  const paperTop = 34;
  const paperBottom = H - 34;
  const paperW = W - padX * 2;

  ctx.fillStyle = '#f8f5ec';
  ctx.beginPath();
  drawZigzagEdge(ctx, padX, paperTop, paperW, 26, 10, true);
  ctx.lineTo(padX + paperW, paperBottom);
  for (let i = 26; i > 0; i--) {
    const step = paperW / 26;
    const midX = padX + (i - 0.5) * step;
    const endX = padX + (i - 1) * step;
    ctx.lineTo(midX, paperBottom + 10);
    ctx.lineTo(endX, paperBottom);
  }
  ctx.closePath();
  ctx.fill();

  // 細微紙張內邊框與標題
  const left = padX + 26;
  const right = padX + paperW - 26;
  const centerX = W / 2;
  const ink = '#1e293b';
  const muted = '#64748b';

  const drawDashedDivider = (y: number) => {
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = left; x < right; x += 12) {
      ctx.moveTo(x, y);
      ctx.lineTo(Math.min(right, x + 7), y);
    }
    ctx.stroke();
  };

  const drawRow = (y: number, label: string, value: string, bold = false) => {
    ctx.font = bold ? '700 20px monospace' : '500 18px monospace';
    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    ctx.fillText(label, left, y);
    ctx.textAlign = 'right';
    ctx.fillText(value, right, y);
  };

  // Header
  ctx.textAlign = 'center';
  ctx.fillStyle = ink;
  ctx.font = '900 26px monospace';
  ctx.fillText('STOCK ROCKET SECURITIES', centerX, 86);
  ctx.font = '700 20px sans-serif';
  ctx.fillText('平行時空證券・虛擬結算對帳單', centerX, 118);

  ctx.fillStyle = muted;
  ctx.font = '500 15px monospace';
  ctx.fillText(`單號 ${receipt.serialNo}  ｜  ${receipt.timestampText}`, centerX, 146);

  drawDashedDivider(168);

  // 單局績效區
  drawRow(204, '本局飛行分數', `${receipt.score.toLocaleString()} PTS`, true);
  drawRow(236, '最高衝頂股價', `$${receipt.peakPrice.toFixed(2)}`);
  drawRow(268, '盤中存活秒數', `${receipt.elapsedSec.toFixed(1)} 秒`);
  drawRow(302, '平行時空等效報酬', `+${receipt.returnPct.toFixed(1)}%`, true);

  drawDashedDivider(326);

  // 2018 投入 10 萬平行時空試算
  ctx.textAlign = 'left';
  ctx.fillStyle = muted;
  ctx.font = '700 16px sans-serif';
  ctx.fillText('【若於 2018 年投入 NT$100,000 對應身價】', left, 358);

  drawRow(396, '🏭 台積電 2330 終值', `NT$ ${receipt.tsmcFinalTwd.toLocaleString()}`, true);
  drawRow(426, '   └ 淨賺資本利得', `+NT$ ${receipt.tsmcProfitTwd.toLocaleString()}`);
  drawRow(468, '₿  比特幣 BTC 終值', `NT$ ${receipt.btcFinalTwd.toLocaleString()}`, true);
  drawRow(498, '   └ 淨賺資本利得', `+NT$ ${receipt.btcProfitTwd.toLocaleString()}`);

  drawDashedDivider(526);

  // 趣味購買力換算
  ctx.textAlign = 'left';
  ctx.fillStyle = muted;
  ctx.font = '700 16px sans-serif';
  ctx.fillText('【現實生活購買力換算】', left, 558);

  drawRow(596, '🧋 珍珠奶茶（$70/杯）', `${receipt.bobaCups.toLocaleString()} 杯`, true);
  drawRow(630, '✈️ 台北-東京來回機票', `${receipt.tokyoTickets} 張`, true);
  drawRow(664, '🏠 台北套房頭期款進度', `${(receipt.taipeiDownPaymentRatio * 100).toFixed(0)}%`, true);

  drawDashedDivider(690);

  // 總評印章感區塊
  ctx.textAlign = 'center';
  ctx.fillStyle = '#b91c1c';
  ctx.font = '900 22px sans-serif';
  ctx.fillText(receipt.verdictTitle, centerX, 728);
  ctx.fillStyle = ink;
  ctx.font = '500 15px sans-serif';
  ctx.fillText(receipt.verdictQuote.slice(0, 28), centerX, 756);

  // 底部條碼裝飾
  const barcodeTop = 776;
  const barcodeH = 44;
  ctx.fillStyle = ink;
  for (let i = 0; i < 42; i++) {
    const bw = (i * 7 + receipt.score) % 3 === 0 ? 4 : 2;
    const bx = left + 28 + i * 9.5;
    if (bx + bw < right - 24) {
      ctx.fillRect(bx, barcodeTop, bw, barcodeH);
    }
  }
  ctx.fillStyle = muted;
  ctx.font = '500 13px monospace';
  ctx.fillText('* 本對帳單純屬娛樂，投資前請詳閱公開說明書 *', centerX, 838);

  ctx.restore();
}
