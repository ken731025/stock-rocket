export interface ImageDataLike {
  width: number;
  height: number;
  data: Uint8ClampedArray | readonly number[];
}

export interface Point2D {
  x: number;
  y: number;
}

export interface CustomChartMarker {
  index: number;
  normalizedX: number;
  /** 標準化高度：+1 代表最高點（圖片最上方），-1 代表最低點（圖片最下方） */
  value: number;
  kind: 'baghold_peak' | 'cliff_drop';
  label: string;
}

export interface CustomChartCurve {
  name: string;
  /** 標準化高度陣列，長度為 sampleCount，範圍 [-1, +1]（+1＝高價、-1＝低價） */
  samples: number[];
  bagholdPeakIndex: number;
  cliffDropIndex: number;
  markers: CustomChartMarker[];
}

const B64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const CHART_CODEC_VERSION = 'v1';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function medianFilter(values: number[], windowSize = 5): number[] {
  const half = Math.floor(windowSize / 2);
  const out = new Array<number>(values.length);
  for (let i = 0; i < values.length; i++) {
    const slice: number[] = [];
    for (let k = -half; k <= half; k++) {
      const idx = clamp(i + k, 0, values.length - 1);
      slice.push(values[idx]);
    }
    slice.sort((a, b) => a - b);
    out[i] = slice[Math.floor(slice.length / 2)];
  }
  return out;
}

function smoothSeries(values: number[], passes = 2): number[] {
  let curr = [...values];
  for (let p = 0; p < passes; p++) {
    const next = new Array<number>(curr.length);
    for (let i = 0; i < curr.length; i++) {
      const prev = curr[Math.max(0, i - 1)];
      const mid = curr[i];
      const nxt = curr[Math.min(curr.length - 1, i + 1)];
      next[i] = prev * 0.25 + mid * 0.5 + nxt * 0.25;
    }
    curr = next;
  }
  return curr;
}

function resampleArray(values: number[], targetCount: number): number[] {
  if (values.length === 0) {
    return new Array<number>(targetCount).fill(0);
  }
  if (values.length === 1) {
    return new Array<number>(targetCount).fill(values[0]);
  }
  const out = new Array<number>(targetCount);
  const lastIdx = values.length - 1;
  for (let i = 0; i < targetCount; i++) {
    const pos = targetCount === 1 ? 0 : (i / (targetCount - 1)) * lastIdx;
    const left = Math.floor(pos);
    const right = Math.min(lastIdx, left + 1);
    const t = pos - left;
    out[i] = values[left] * (1 - t) + values[right] * t;
  }
  return out;
}

function normalizeToMinusOneOne(values: number[]): number[] {
  if (values.length === 0) return [];
  let minVal = Infinity;
  let maxVal = -Infinity;
  for (const v of values) {
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }
  const span = maxVal - minVal;
  if (span < 1e-6) {
    return values.map(() => 0);
  }
  return values.map((v) => clamp(((v - minVal) / span) * 2 - 1, -1, 1));
}

function buildCurveWithMarkers(samples: number[], name: string): CustomChartCurve {
  const safeName = (name || '我的套牢血淚圖').trim().slice(0, 24) || '我的套牢血淚圖';
  if (samples.length === 0) {
    return {
      name: safeName,
      samples: [0],
      bagholdPeakIndex: 0,
      cliffDropIndex: 0,
      markers: [],
    };
  }

  // 找最高套牢點（數值最大）
  let peakIdx = 0;
  let peakVal = -Infinity;
  for (let i = 0; i < samples.length; i++) {
    if (samples[i] > peakVal) {
      peakVal = samples[i];
      peakIdx = i;
    }
  }

  // 找最大斷崖急殺點（相鄰區間跌幅最劇烈處）
  let cliffIdx = Math.min(samples.length - 1, peakIdx + 1);
  let steepestDrop = 0;
  const spanStep = Math.max(1, Math.floor(samples.length / 18));
  for (let i = 0; i < samples.length - spanStep; i++) {
    const drop = samples[i] - samples[i + spanStep];
    if (drop > steepestDrop) {
      steepestDrop = drop;
      cliffIdx = i + Math.ceil(spanStep / 2);
    }
  }

  const denom = Math.max(1, samples.length - 1);
  const markers: CustomChartMarker[] = [
    {
      index: peakIdx,
      normalizedX: peakIdx / denom,
      value: samples[peakIdx],
      kind: 'baghold_peak',
      label: '💀 你當初套牢在這裡',
    },
    {
      index: cliffIdx,
      normalizedX: cliffIdx / denom,
      value: samples[cliffIdx],
      kind: 'cliff_drop',
      label: '📉 最大斷崖急殺區',
    },
  ];

  return {
    name: safeName,
    samples,
    bagholdPeakIndex: peakIdx,
    cliffDropIndex: cliffIdx,
    markers,
  };
}

/**
 * 評估某顆像素屬於「K 線／紅綠走勢線」的權重分數。
 * 排除灰階背景、純白/純黑格線，強化紅、綠、青、金黃等高飽和折線像素。
 */
function scoreChartLinePixel(r: number, g: number, b: number, a: number): number {
  if (a < 96) return 0;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const chroma = maxC - minC;
  if (chroma < 32) return 0;

  const saturation = maxC > 0 ? chroma / maxC : 0;
  if (saturation < 0.25) return 0;

  // 紅漲／綠跌或綠漲／紅跌都特別加權
  const redDominance = Math.max(0, r - Math.max(g, b));
  const greenDominance = Math.max(0, g - Math.max(r, b));
  const accentBonus = redDominance > 30 || greenDominance > 30 ? 1.6 : 1.0;

  return (chroma / 255) * saturation * accentBonus;
}

/**
 * 純前端掃描看盤 App 截圖：逐欄抓取紅／綠／高飽和折線像素質心，
 * 經過缺失欄線性補值、中值濾波、平滑與標準化，輸出可飛行賽道曲線。
 */
export function extractCurveFromImageData(
  imageData: ImageDataLike,
  sampleCount = 64,
  name = '截圖套牢賽道'
): CustomChartCurve {
  const safeCount = clamp(Math.round(sampleCount), 16, 256);
  const { width, height, data } = imageData;

  if (width <= 0 || height <= 0 || data.length < width * height * 4) {
    return buildCurveWithMarkers(new Array<number>(safeCount).fill(0), name);
  }

  // 忽略極邊緣 4% 避免截圖狀態列／邊框干擾
  const yStart = Math.floor(height * 0.04);
  const yEnd = Math.max(yStart + 1, Math.ceil(height * 0.96));

  const rawHeights: (number | null)[] = new Array<number | null>(width).fill(null);

  for (let x = 0; x < width; x++) {
    let weightSum = 0;
    let weightedY = 0;
    for (let y = yStart; y < yEnd; y++) {
      const offset = (y * width + x) * 4;
      const w = scoreChartLinePixel(
        data[offset],
        data[offset + 1],
        data[offset + 2],
        data[offset + 3]
      );
      if (w > 0) {
        weightSum += w;
        weightedY += y * w;
      }
    }

    if (weightSum > 0.25) {
      const centroidY = weightedY / weightSum;
      // 圖片上方 (y 小) = 高價 (+1)；下方 (y 大) = 低價 (-1)
      rawHeights[x] = 1 - (centroidY / Math.max(1, height - 1)) * 2;
    }
  }

  // 填補沒有偵測到折線的空白欄位
  const filled = interpolateMissingColumns(rawHeights);
  const denoised = medianFilter(filled, 5);
  const resampled = resampleArray(denoised, safeCount);
  const smoothed = smoothSeries(resampled, 2);
  const normalized = normalizeToMinusOneOne(smoothed);

  return buildCurveWithMarkers(normalized, name);
}

function interpolateMissingColumns(cols: (number | null)[]): number[] {
  const validIndices: number[] = [];
  for (let i = 0; i < cols.length; i++) {
    if (cols[i] !== null) validIndices.push(i);
  }
  if (validIndices.length === 0) {
    return new Array<number>(cols.length).fill(0);
  }

  const out = new Array<number>(cols.length);
  const firstIdx = validIndices[0];
  const lastIdx = validIndices[validIndices.length - 1];

  for (let i = 0; i < firstIdx; i++) {
    out[i] = cols[firstIdx] as number;
  }
  for (let i = lastIdx; i < cols.length; i++) {
    out[i] = cols[lastIdx] as number;
  }

  for (let v = 0; v < validIndices.length - 1; v++) {
    const a = validIndices[v];
    const b = validIndices[v + 1];
    const valA = cols[a] as number;
    const valB = cols[b] as number;
    out[a] = valA;
    for (let x = a + 1; x < b; x++) {
      const t = (x - a) / (b - a);
      out[x] = valA * (1 - t) + valB * t;
    }
  }
  out[lastIdx] = cols[lastIdx] as number;
  return out;
}

/**
 * 將玩家手繪的點陣軌跡（Canvas 座標：y 越小越高）轉換為標準化賽道曲線
 */
export function normalizeHandDrawnCurve(
  points: readonly Point2D[],
  sampleCount = 64,
  name = '手繪地獄走勢'
): CustomChartCurve {
  const safeCount = clamp(Math.round(sampleCount), 16, 256);
  if (points.length < 2) {
    return buildCurveWithMarkers(new Array<number>(safeCount).fill(0), name);
  }

  const sorted = [...points].sort((a, b) => a.x - b.x);
  const minX = sorted[0].x;
  const maxX = sorted[sorted.length - 1].x;
  const spanX = maxX - minX;

  if (spanX < 1e-4) {
    return buildCurveWithMarkers(new Array<number>(safeCount).fill(0), name);
  }

  // 逐格沿 X 軸插值 Y，並翻轉為「越上方價格越高」
  const sampledInvY = new Array<number>(safeCount);
  let cursor = 0;
  for (let i = 0; i < safeCount; i++) {
    const targetX = minX + (i / (safeCount - 1)) * spanX;
    while (cursor < sorted.length - 2 && sorted[cursor + 1].x < targetX) {
      cursor++;
    }
    const p0 = sorted[cursor];
    const p1 = sorted[Math.min(sorted.length - 1, cursor + 1)];
    const dx = p1.x - p0.x;
    const t = dx > 1e-6 ? clamp((targetX - p0.x) / dx, 0, 1) : 0;
    const y = p0.y * (1 - t) + p1.y * t;
    sampledInvY[i] = -y;
  }

  const smoothed = smoothSeries(sampledInvY, 1);
  const normalized = normalizeToMinusOneOne(smoothed);
  return buildCurveWithMarkers(normalized, name);
}

/**
 * 將標準化曲線壓縮編碼為超短 URL-safe 字串，供 `?chart=...` 分享給朋友踢館
 * 格式：`v1.<6-bit量化點列>.<URI安全短名>`
 */
export function encodeCustomChart(curve: CustomChartCurve): string {
  const samples = curve.samples.length > 0 ? curve.samples : [0];
  let payload = '';
  for (let i = 0; i < samples.length; i++) {
    const q = Math.round(((clamp(samples[i], -1, 1) + 1) / 2) * 63);
    payload += B64URL[clamp(q, 0, 63)];
  }
  const encodedName = encodeURIComponent((curve.name || '').slice(0, 18));
  return `${CHART_CODEC_VERSION}.${payload}.${encodedName}`;
}

/**
 * 解碼 `?chart=...` 短字串還原為 CustomChartCurve，格式錯誤時安全回傳 null
 */
export function decodeCustomChart(str: string): CustomChartCurve | null {
  if (!str || typeof str !== 'string') return null;
  const parts = str.trim().split('.');
  if (parts.length < 2 || parts[0] !== CHART_CODEC_VERSION) return null;

  const payload = parts[1];
  if (!payload || payload.length < 2 || payload.length > 512) return null;

  const samples: number[] = [];
  for (let i = 0; i < payload.length; i++) {
    const code = B64URL.indexOf(payload[i]);
    if (code < 0) return null;
    samples.push((code / 63) * 2 - 1);
  }

  let decodedName = '好友分享套牢圖';
  if (parts.length >= 3 && parts[2].length > 0) {
    try {
      decodedName = decodeURIComponent(parts.slice(2).join('.'));
    } catch {
      decodedName = '好友分享套牢圖';
    }
  }

  return buildCurveWithMarkers(samples, decodedName);
}

/**
 * 依進度 0..1 計算賽道對應的 Canvas Y 安全斜率（上漲為負斜率、下跌為正斜率）
 */
export function sampleCustomChartSlope(
  curve: CustomChartCurve,
  progress01: number,
  maxAbsSlope = 0.82
): number {
  const n = curve.samples.length;
  if (n < 2) return 0;
  const p = clamp(progress01, 0, 1);
  const idx = p * (n - 1);
  const i0 = Math.min(n - 2, Math.floor(idx));
  const i1 = i0 + 1;
  const deltaPrice = curve.samples[i1] - curve.samples[i0];
  // 放大單段高度差並用 tanh 軟限幅到火箭可飛斜率內
  const slope = -Math.tanh(deltaPrice * 4.5) * maxAbsSlope;
  return clamp(slope, -maxAbsSlope, maxAbsSlope);
}
