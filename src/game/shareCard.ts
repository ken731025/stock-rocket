import { evaluateRunGrade } from './achievements';
import { MARKET_PALETTES } from './marketTheme';
import { drawPilotSprite, getSkinById } from './skins';
import type { MarketColorScheme, SkinId } from './types';

export interface ShareCardPayload {
  playerName: string;
  skinId: SkinId;
  rankIcon: string;
  rankName: string;
  equippedTitle: string | null;
  modeLabel: string;
  score: number;
  bestScore: number;
  isNewRecord: boolean;
  peakPrice: number;
  finalPrice: number;
  maxCombo: number;
  elapsedSec: number;
  hitReason: string;
  marketTheme: MarketColorScheme;
  dateText: string;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function buildShareSummaryText(data: ShareCardPayload): string {
  const grade = evaluateRunGrade(data.score, data.maxCombo, data.elapsedSec);
  const skin = getSkinById(data.skinId);
  return `🚀 我在《STOCK ROCKET 股海火箭》用「${skin.badge} ${skin.name}」拿到 ${data.score.toLocaleString()} 分（評級 ${grade.grade}）！死因：${data.hitReason}，敢不敢來破我的紀錄？👉 https://ken731025.github.io/stock-rocket/`;
}

/**
 * 繪製 1080 × 1350（4:5 社群完美比例）高精細暗黑交易終端戰報圖卡
 */
export function renderShareCardCanvas(
  canvas: HTMLCanvasElement,
  data: ShareCardPayload
): void {
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const palette = MARKET_PALETTES[data.marketTheme];
  const skin = getSkinById(data.skinId);
  const grade = evaluateRunGrade(data.score, data.maxCombo, data.elapsedSec);

  // 1. 深邃暗黑交易終端背景
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#040814');
  bg.addColorStop(0.5, '#09142a');
  bg.addColorStop(1, '#040711');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 2. 背景網格
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 60) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
  }
  for (let y = 0; y <= H; y += 60) {
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
  }
  ctx.stroke();

  // 3. 裝飾性霓虹股票走勢曲線與光暈
  ctx.save();
  const glowGrad = ctx.createRadialGradient(W * 0.5, 430, 40, W * 0.5, 430, 360);
  glowGrad.addColorStop(0, `${skin.accentColor}44`);
  glowGrad.addColorStop(0.6, `${palette.upMain}1a`);
  glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, 120, W, 640);

  ctx.lineWidth = 6;
  ctx.strokeStyle = palette.upMain;
  ctx.shadowColor = palette.upMain;
  ctx.shadowBlur = 18;
  ctx.beginPath();
  const wavePts = [
    [60, 560],
    [180, 515],
    [290, 540],
    [420, 430],
    [540, 465],
    [680, 355],
    [820, 395],
    [940, 290],
    [1020, 315],
  ];
  wavePts.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.restore();

  // 4. 外框霓虹裝飾線
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(36, 36, W - 72, H - 72, 36);
  ctx.stroke();

  // 5. 頂部品牌標題與模式標籤
  ctx.fillStyle = 'rgba(0, 255, 136, 0.14)';
  ctx.strokeStyle = palette.upMain;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(76, 76, 420, 48, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = palette.upMain;
  ctx.font = '800 22px "JetBrains Mono", "Noto Sans TC", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`● ${data.modeLabel}`, 102, 100);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 22px "JetBrains Mono", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(data.dateText, W - 78, 100);

  // 主標 STOCK ROCKET
  ctx.textAlign = 'left';
  ctx.font = '900 66px "Space Grotesk", "Noto Sans TC", sans-serif';
  ctx.fillStyle = palette.upMain;
  ctx.fillText('STOCK', 78, 186);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('ROCKET', 322, 186);

  // 6. 中央英雄展示區（左：精細皮膚角色；右：大型評級印章）
  ctx.save();
  ctx.fillStyle = 'rgba(10, 18, 36, 0.84)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(76, 245, W - 152, 355, 28);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 繪製放大版專屬火箭角色（4.5x）
  ctx.save();
  ctx.translate(310, 425);
  ctx.rotate(-0.18);
  drawPilotSprite(ctx, skin, {
    timeSec: 1.4,
    thrusting: true,
    turbo: data.isNewRecord,
    trend: 'up',
    vy: -140,
    scale: 4.35,
  });
  ctx.restore();

  // 玩家代號、皮膚名與稱號（中右區）
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 44px "Noto Sans TC", sans-serif';
  ctx.fillText(data.playerName, 515, 315);

  ctx.fillStyle = skin.accentColor;
  ctx.font = '700 24px "Noto Sans TC", sans-serif';
  ctx.fillText(`${skin.badge} ${skin.name} ・ ${data.rankIcon} ${data.rankName}`, 515, 368);

  if (data.equippedTitle) {
    ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(515, 396, 260, 40, 20);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.font = '800 20px "Noto Sans TC", sans-serif';
    ctx.fillText(data.equippedTitle, 535, 417);
  }

  // 右下評級大徽章
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.strokeStyle = grade.color;
  ctx.shadowColor = grade.color;
  ctx.shadowBlur = 24;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(815, 385, 150, 150, 26);
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 18px "Noto Sans TC", sans-serif';
  ctx.fillText('操盤評級', 890, 418);

  ctx.fillStyle = grade.color;
  ctx.font = '900 72px "JetBrains Mono", sans-serif';
  ctx.fillText(grade.grade, 890, 488);
  ctx.restore();

  // 評級評語
  ctx.textAlign = 'left';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 22px "Noto Sans TC", sans-serif';
  ctx.fillText(grade.comment, 515, 558);

  // 7. 超大主分數與死因橫幅
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.strokeStyle = data.isNewRecord ? '#facc15' : 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(76, 632, W - 152, 225, 26);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = data.isNewRecord ? '#facc15' : '#94a3b8';
  ctx.font = '800 24px "Noto Sans TC", sans-serif';
  ctx.fillText(
    data.isNewRecord ? '🏆 NEW RECORD！刷新個人歷史最高分！' : 'FINAL SCORE // 本局最終戰績',
    W * 0.5,
    678
  );

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 96px "JetBrains Mono", sans-serif';
  ctx.fillText(data.score.toLocaleString(), W * 0.5, 758);

  ctx.fillStyle = palette.downMain;
  ctx.font = '800 26px "Noto Sans TC", sans-serif';
  ctx.fillText(`💥 結算狀態：${data.hitReason || '完成飛行'}`, W * 0.5, 824);

  // 8. 四宮格詳細戰績
  const stats = [
    { label: '最高股價', value: `$${data.peakPrice.toFixed(2)}`, color: palette.upMain },
    { label: '最終股價', value: `$${data.finalPrice.toFixed(2)}`, color: '#f8fafc' },
    { label: '最高跟單倍率', value: `x${data.maxCombo.toFixed(1)}`, color: '#fbbf24' },
    { label: '總存活時間', value: formatDuration(data.elapsedSec), color: '#38bdf8' },
  ];

  const cardW = (W - 152 - 28) / 2;
  const cardH = 118;
  stats.forEach((st, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = 76 + col * (cardW + 28);
    const by = 886 + row * (cardH + 22);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, by, cardW, cardH, 20);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 22px "Noto Sans TC", sans-serif';
    ctx.fillText(st.label, bx + 28, by + 38);

    ctx.fillStyle = st.color;
    ctx.font = '900 40px "JetBrains Mono", sans-serif';
    ctx.fillText(st.value, bx + 28, by + 84);
  });

  // 9. 底部邀請挑戰橫幅
  ctx.fillStyle = 'rgba(0, 255, 136, 0.1)';
  ctx.strokeStyle = 'rgba(0, 255, 136, 0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(76, 1172, W - 152, 108, 22);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 28px "Noto Sans TC", sans-serif';
  ctx.fillText('敢不敢打破我的紀錄？免費直接玩 🚀', 108, 1212);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 24px "JetBrains Mono", sans-serif';
  ctx.fillText('ken731025.github.io/stock-rocket', 108, 1252);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#fde047';
  ctx.font = '800 22px "Noto Sans TC", sans-serif';
  ctx.fillText('單人｜每日盤｜多人對戰', W - 108, 1232);
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0);
  });
}

export async function shareOrDownloadCard(
  canvas: HTMLCanvasElement,
  data: ShareCardPayload
): Promise<'shared' | 'downloaded'> {
  const blob = await canvasToPngBlob(canvas);
  const fileName = `stock-rocket-${data.score}.png`;

  if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], fileName, { type: 'image/png' });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (!nav.canShare || nav.canShare({ files: [file] })) {
        await navigator.share({
          title: 'STOCK ROCKET 股海火箭戰報',
          text: buildShareSummaryText(data),
          files: [file],
        });
        return 'shared';
      }
    } catch {
      // 使用者取消原生分享或裝置不支援檔案分享 -> 退回下載 PNG
    }
  }

  const url = blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (blob) {
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  return 'downloaded';
}
