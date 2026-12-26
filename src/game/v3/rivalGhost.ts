import { drawPilotSprite, getSkinById, normalizeSkinId } from '../skins';
import type { DifficultyId, SkinId } from '../types';

export const GHOST_SAMPLE_INTERVAL_SEC = 0.25;
export const MAX_GHOST_SAMPLES = 360; // 最多 90 秒軌跡
export const MAX_GHOST_TAUNT_LEN = 16;

export interface RivalGhostSample {
  x: number;
  y: number;
  angle: number;
  score: number;
  thrusting: boolean;
}

export interface RivalGhostRecording {
  version: 1;
  seed: number;
  difficulty: DifficultyId;
  playerName: string;
  skinId: SkinId;
  taunt: string;
  finalScore: number;
  elapsedSec: number;
  crashX: number;
  crashY: number;
  hitReason: string;
  sampleIntervalSec: number;
  samples: RivalGhostSample[];
}

export interface InterpolatedGhostPose {
  x: number;
  y: number;
  angle: number;
  score: number;
  thrusting: boolean;
  crashed: boolean;
}

export interface BobaRevengeCertificateInfo {
  challengerName: string;
  challengerScore: number;
  rivalName: string;
  rivalScore: number;
  rivalSkinId: SkinId;
  rivalTaunt: string;
  bobaCupsOwed: number;
  dateText?: string;
}

const DIFF_TO_CODE: Record<DifficultyId, number> = {
  retail: 0,
  trader: 1,
  wallstreet: 2,
};

const CODE_TO_DIFF: readonly DifficultyId[] = ['retail', 'trader', 'wallstreet'];

const SKIN_LIST: readonly SkinId[] = [
  'classic',
  'bull',
  'doge',
  'lucky_cat',
  'diamond_ninja',
  'quant_mecha',
  'tycoon',
  'phantom',
];

function sanitizeTaunt(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '欸你手在抖嗎？';
  return Array.from(cleaned).slice(0, MAX_GHOST_TAUNT_LEN).join('');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(str: string): Uint8Array | null {
  try {
    const normalized = str.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLen);
    if (typeof atob === 'function') {
      const binary = atob(padded);
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        out[i] = binary.charCodeAt(i);
      }
      return out;
    }
    return new Uint8Array(Buffer.from(padded, 'base64'));
  } catch {
    return null;
  }
}

/**
 * 緊湊編碼：將宿敵軌跡與嘴砲台詞壓縮成可放入 `?ghost=...` URL 的 Base64url 字串
 * 使用差值量化（delta encoding）大幅縮短長度。
 */
export function encodeRivalGhost(recording: RivalGhostRecording): string {
  const samples = recording.samples.slice(0, MAX_GHOST_SAMPLES);
  const deltaSamples: number[] = [];
  let prevX = 0;
  let prevY = 0;
  let prevScore = 0;

  for (const s of samples) {
    const qx = Math.round(s.x);
    const qy = Math.round(s.y);
    const qa = Math.round(s.angle * 100);
    const qs = Math.max(0, Math.round(s.score));
    const qt = s.thrusting ? 1 : 0;
    deltaSamples.push(qx - prevX, qy - prevY, qa, qs - prevScore, qt);
    prevX = qx;
    prevY = qy;
    prevScore = qs;
  }

  const compactTuple = [
    1,
    Math.floor(recording.seed),
    DIFF_TO_CODE[recording.difficulty] ?? 1,
    Math.max(0, SKIN_LIST.indexOf(normalizeSkinId(recording.skinId))),
    recording.playerName.trim().slice(0, 14) || '宿敵',
    sanitizeTaunt(recording.taunt),
    Math.max(0, Math.round(recording.finalScore)),
    Math.round(recording.elapsedSec * 10),
    Math.round(recording.crashX),
    Math.round(recording.crashY),
    recording.hitReason.trim().slice(0, 24) || '爆倉出局',
    Math.round((recording.sampleIntervalSec || GHOST_SAMPLE_INTERVAL_SEC) * 100),
    deltaSamples,
  ];

  const json = JSON.stringify(compactTuple);
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64Url(bytes);
}

/**
 * 解碼 `?ghost=...` 壓縮字串回完整 `RivalGhostRecording`（壞資料回傳 null 絕不拋錯）
 */
export function decodeRivalGhost(hashStr: string): RivalGhostRecording | null {
  if (!hashStr || typeof hashStr !== 'string') return null;
  const cleaned = hashStr.trim();
  if (!cleaned) return null;

  const bytes = base64UrlToBytes(cleaned);
  if (!bytes) return null;

  try {
    const json = new TextDecoder().decode(bytes);
    const tuple = JSON.parse(json) as unknown;
    if (!Array.isArray(tuple) || tuple.length < 13 || tuple[0] !== 1) return null;

    const seed = Number(tuple[1]);
    const diffCode = Number(tuple[2]);
    const skinIdx = Number(tuple[3]);
    const playerName = typeof tuple[4] === 'string' ? tuple[4].slice(0, 14) : '宿敵';
    const taunt = sanitizeTaunt(typeof tuple[5] === 'string' ? tuple[5] : '');
    const finalScore = Math.max(0, Number(tuple[6]) || 0);
    const elapsedSec = Math.max(0, (Number(tuple[7]) || 0) / 10);
    const crashX = Number(tuple[8]) || 0;
    const crashY = Number(tuple[9]) || 0;
    const hitReason = typeof tuple[10] === 'string' ? tuple[10].slice(0, 24) : '爆倉出局';
    const sampleIntervalSec = Math.max(0.05, (Number(tuple[11]) || 25) / 100);
    const rawDeltas = tuple[12];

    if (!Number.isFinite(seed) || !Array.isArray(rawDeltas)) return null;

    const samples: RivalGhostSample[] = [];
    let accX = 0;
    let accY = 0;
    let accScore = 0;
    const limit = Math.min(rawDeltas.length, MAX_GHOST_SAMPLES * 5);

    for (let i = 0; i + 4 < limit; i += 5) {
      accX += Number(rawDeltas[i]) || 0;
      accY += Number(rawDeltas[i + 1]) || 0;
      const angle = (Number(rawDeltas[i + 2]) || 0) / 100;
      accScore += Number(rawDeltas[i + 3]) || 0;
      const thrusting = Boolean(rawDeltas[i + 4]);
      samples.push({ x: accX, y: accY, angle, score: accScore, thrusting });
    }

    return {
      version: 1,
      seed,
      difficulty: CODE_TO_DIFF[diffCode] ?? 'trader',
      playerName: playerName || '宿敵',
      skinId: SKIN_LIST[skinIdx] ?? 'classic',
      taunt,
      finalScore,
      elapsedSec,
      crashX,
      crashY,
      hitReason,
      sampleIntervalSec,
      samples,
    };
  } catch {
    return null;
  }
}

/** 產生可直接丟到 LINE 群組的一鍵踢館連結 */
export function buildRivalChallengeUrl(
  recording: RivalGhostRecording,
  baseUrl?: string
): string {
  const encoded = encodeRivalGhost(recording);
  const href =
    baseUrl ??
    (typeof window !== 'undefined' ? window.location.href : 'https://ken731025.github.io/stock-rocket/');
  try {
    const url = new URL(href);
    url.searchParams.set('ghost', encoded);
    return url.toString();
  } catch {
    return `?ghost=${encoded}`;
  }
}

/** 從網址查詢參數解析宿敵影分身（無參數或無效則回傳 null） */
export function getRivalGhostFromUrl(search?: string): RivalGhostRecording | null {
  const queryStr =
    search ?? (typeof window !== 'undefined' ? window.location.search : '');
  if (!queryStr) return null;
  const param = new URLSearchParams(queryStr).get('ghost');
  return param ? decodeRivalGhost(param) : null;
}

/**
 * 單人對局軌跡錄製器（每 0.25s 自動採樣，結束後一鍵產出踢館影分身）
 */
export class RivalGhostRecorder {
  private seed = 0;
  private difficulty: DifficultyId = 'trader';
  private playerName = '交易員';
  private skinId: SkinId = 'classic';
  private taunt = '欸你手在抖嗎？';
  private samples: RivalGhostSample[] = [];
  private lastSampleTimeSec = -999;

  public start(config: {
    seed: number;
    difficulty: DifficultyId;
    playerName: string;
    skinId: SkinId;
    taunt?: string;
  }): void {
    this.seed = config.seed;
    this.difficulty = config.difficulty;
    this.playerName = config.playerName.trim().slice(0, 14) || '交易員';
    this.skinId = normalizeSkinId(config.skinId);
    this.taunt = sanitizeTaunt(config.taunt ?? '欸你手在抖嗎？');
    this.samples = [];
    this.lastSampleTimeSec = -999;
  }

  public sample(elapsedSec: number, state: RivalGhostSample): boolean {
    if (this.samples.length >= MAX_GHOST_SAMPLES) return false;
    if (elapsedSec - this.lastSampleTimeSec < GHOST_SAMPLE_INTERVAL_SEC - 1e-6) {
      return false;
    }
    this.lastSampleTimeSec = elapsedSec;
    this.samples.push({ ...state });
    return true;
  }

  public finalize(meta: {
    finalScore: number;
    elapsedSec: number;
    crashX: number;
    crashY: number;
    hitReason: string;
    taunt?: string;
  }): RivalGhostRecording {
    return {
      version: 1,
      seed: this.seed,
      difficulty: this.difficulty,
      playerName: this.playerName,
      skinId: this.skinId,
      taunt: meta.taunt ? sanitizeTaunt(meta.taunt) : this.taunt,
      finalScore: Math.max(0, Math.floor(meta.finalScore)),
      elapsedSec: Math.max(0, meta.elapsedSec),
      crashX: meta.crashX,
      crashY: meta.crashY,
      hitReason: meta.hitReason,
      sampleIntervalSec: GHOST_SAMPLE_INTERVAL_SEC,
      samples: this.samples.map((s) => ({ ...s })),
    };
  }
}

/**
 * 宿敵影分身回放與打臉偵測器
 */
export class RivalGhostRunner {
  private readonly recording: RivalGhostRecording;
  private currentPose: InterpolatedGhostPose;
  private avenged = false;
  private activeTauntText: string | null = null;
  private tauntLifeSec = 0;
  private tauntCooldownSec = 2.0;

  constructor(recording: RivalGhostRecording) {
    this.recording = recording;
    const first = recording.samples[0];
    this.currentPose = first
      ? { ...first, crashed: false }
      : { x: recording.crashX, y: recording.crashY, angle: 0, score: 0, thrusting: false, crashed: true };
  }

  public getRecording(): RivalGhostRecording {
    return this.recording;
  }

  public getCurrentPose(): InterpolatedGhostPose {
    return { ...this.currentPose };
  }

  public isAvenged(): boolean {
    return this.avenged;
  }

  public getActiveTaunt(): string | null {
    return this.tauntLifeSec > 0 ? this.activeTauntText : null;
  }

  public reset(): void {
    this.avenged = false;
    this.activeTauntText = null;
    this.tauntLifeSec = 0;
    this.tauntCooldownSec = 2.0;
  }

  /**
   * 每幀插值更新宿敵影分身位置，判斷是否飄出嘴砲氣泡或已遭玩家反超打臉
   */
  public update(
    elapsedSec: number,
    dt: number,
    playerX: number,
    playerScore: number
  ): {
    pose: InterpolatedGhostPose;
    justAvenged: boolean;
    tauntTriggered: string | null;
  } {
    const samples = this.recording.samples;
    const interval = this.recording.sampleIntervalSec || GHOST_SAMPLE_INTERVAL_SEC;

    if (samples.length === 0) {
      this.currentPose = {
        x: this.recording.crashX,
        y: this.recording.crashY,
        angle: 0,
        score: this.recording.finalScore,
        thrusting: false,
        crashed: true,
      };
    } else {
      const floatIdx = Math.max(0, elapsedSec / interval);
      const idxA = Math.floor(floatIdx);
      if (idxA >= samples.length - 1) {
        const last = samples[samples.length - 1];
        this.currentPose = {
          x: this.recording.crashX || last.x,
          y: this.recording.crashY || last.y,
          angle: last.angle,
          score: this.recording.finalScore,
          thrusting: false,
          crashed: true,
        };
      } else {
        const a = samples[idxA];
        const b = samples[idxA + 1];
        const t = floatIdx - idxA;
        this.currentPose = {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          angle: a.angle + (b.angle - a.angle) * t,
          score: Math.round(a.score + (b.score - a.score) * t),
          thrusting: t < 0.5 ? a.thrusting : b.thrusting,
          crashed: false,
        };
      }
    }

    if (this.tauntLifeSec > 0) {
      this.tauntLifeSec = Math.max(0, this.tauntLifeSec - dt);
    }
    if (this.tauntCooldownSec > 0) {
      this.tauntCooldownSec = Math.max(0, this.tauntCooldownSec - dt);
    }

    // 宿敵分數領先時定期飄出欠扁嘴砲氣泡
    let tauntTriggered: string | null = null;
    if (
      !this.currentPose.crashed &&
      this.currentPose.score > playerScore + 80 &&
      this.tauntCooldownSec <= 0
    ) {
      this.activeTauntText = this.recording.taunt;
      this.tauntLifeSec = 2.8;
      this.tauntCooldownSec = 6.5;
      tauntTriggered = this.activeTauntText;
    }

    // 玩家反超宿敵爆倉點或超越最終分數即觸發「打臉復仇成功」
    let justAvenged = false;
    if (
      !this.avenged &&
      ((this.recording.crashX > 0 && playerX > this.recording.crashX) ||
        playerScore > this.recording.finalScore)
    ) {
      this.avenged = true;
      justAvenged = true;
    }

    return {
      pose: this.getCurrentPose(),
      justAvenged,
      tauntTriggered,
    };
  }

  /** 在賽道 Canvas 繪製半透明霓虹宿敵影分身、爆倉終點旗與嘴砲氣泡 */
  public drawRivalGhost(
    ctx: CanvasRenderingContext2D,
    toSX: (worldX: number) => number,
    toSY: (worldY: number) => number,
    timeSec: number
  ): void {
    ctx.save();

    // 繪製宿敵爆倉點旗標（讓玩家清楚看見超車目標）
    if (this.recording.crashX > 0) {
      const flagSX = toSX(this.recording.crashX);
      const flagSY = toSY(this.recording.crashY);
      ctx.save();
      ctx.strokeStyle = this.avenged ? '#00ff88' : '#f43f5e';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(flagSX, flagSY - 70);
      ctx.lineTo(flagSX, flagSY + 70);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = this.avenged ? '#00ff88' : '#fb7185';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        this.avenged ? `🏆 已反超 ${this.recording.playerName}！` : `🚩 ${this.recording.playerName} 爆倉點`,
        flagSX,
        flagSY - 78
      );
      ctx.restore();
    }

    // 繪製半透明宿敵影分身火箭
    const gx = toSX(this.currentPose.x);
    const gy = toSY(this.currentPose.y);
    ctx.save();
    ctx.globalAlpha = this.currentPose.crashed ? 0.32 : 0.58 + Math.sin(timeSec * 8) * 0.08;
    ctx.translate(gx, gy);
    ctx.rotate(this.currentPose.angle);
    drawPilotSprite(ctx, getSkinById(this.recording.skinId), {
      timeSec,
      thrusting: this.currentPose.thrusting,
      trend: 'up',
      isRemote: true,
    });
    ctx.restore();

    // 宿敵名牌
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(gx - 48, gy - 44, 96, 18, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e9d5ff';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`👻 ${this.recording.playerName}`, gx, gy - 35);

    // 欠扁嘴砲氣泡
    if (this.tauntLifeSec > 0 && this.activeTauntText) {
      const bubbleW = Math.max(108, this.activeTauntText.length * 12 + 24);
      ctx.fillStyle = 'rgba(88, 28, 135, 0.92)';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(gx - bubbleW / 2, gy - 76, bubbleW, 24, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(`💬 ${this.activeTauntText}`, gx, gy - 64);
    }

    ctx.restore();
  }
}

/**
 * 繪製 1080×1350 爆笑《珍奶討債打臉證書》PNG 圖卡
 */
export function renderBobaRevengeCertificateCanvas(
  canvas: HTMLCanvasElement,
  info: BobaRevengeCertificateInfo
): void {
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();

  // 1. 奶茶金 × 暗夜霓虹尊榮證書底色
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#1e130c');
  bg.addColorStop(0.5, '#2d1c10');
  bg.addColorStop(1, '#120b07');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 金色邊框
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(42, 42, W - 84, H - 84, 30);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(253, 224, 71, 0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(62, 62, W - 124, H - 124, 22);
  ctx.stroke();

  // 2. 證書主標
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('🧋 STOCK ROCKET 宿敵踢館・官方討債認證', W / 2, 136);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 66px sans-serif';
  ctx.fillText('珍奶討債打臉證書', W / 2, 224);

  // 3. 勝負分數對決卡
  const diff = Math.max(1, info.challengerScore - info.rivalScore);
  const rivalSkin = getSkinById(info.rivalSkinId);

  ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(96, 300, W - 192, 310, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 32px sans-serif';
  ctx.fillText(`🏆 勝者【${info.challengerName}】成功反超踢館！`, W / 2, 366);

  ctx.fillStyle = '#00ff88';
  ctx.font = '900 72px monospace';
  ctx.fillText(`${info.challengerScore.toLocaleString()} 分`, W / 2, 452);

  ctx.fillStyle = '#fca5a5';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(
    `狠甩 ${rivalSkin.badge} ${info.rivalName}（${info.rivalScore.toLocaleString()} 分）整整 +${diff.toLocaleString()} 分！`,
    W / 2,
    538
  );

  // 4. 當年宿敵嘴砲留證
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.strokeStyle = 'rgba(192, 132, 252, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(96, 650, W - 192, 170, 20);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#d8b4fe';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`📜 敗者【${info.rivalName}】賽前欠扁發言存證：`, W / 2, 700);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText(`「${info.rivalTaunt}」`, W / 2, 766);

  // 5. 珍奶欠債結算區
  const cups = Math.max(1, Math.floor(info.bobaCupsOwed));
  ctx.fillStyle = '#fef3c7';
  ctx.font = '900 54px sans-serif';
  ctx.fillText(`🧋 應付打臉珍奶：${cups} 杯`, W / 2, 930);

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('（半糖微冰加珍珠，請於今日下班前準時交割！）', W / 2, 995);

  // 6. 旋轉打臉印章
  ctx.save();
  ctx.translate(W - 190, 355);
  ctx.rotate(-0.2);
  ctx.strokeStyle = '#00ff88';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(0, 0, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(0, 255, 136, 0.16)';
  ctx.fill();
  ctx.fillStyle = '#00ff88';
  ctx.font = '900 34px sans-serif';
  ctx.fillText('完美打臉', 0, -12);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('請客認證', 0, 26);
  ctx.restore();

  // 7. 簽收區
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(130, 1175);
  ctx.lineTo(460, 1175);
  ctx.moveTo(620, 1175);
  ctx.lineTo(950, 1175);
  ctx.stroke();

  ctx.fillStyle = '#d6d3d1';
  ctx.font = '24px sans-serif';
  ctx.fillText(`討債人：${info.challengerName}`, 295, 1212);
  ctx.fillText(`欠飲料人：${info.rivalName}`, 785, 1212);

  const dateText = info.dateText ?? new Date().toLocaleString('zh-TW', { hour12: false });
  ctx.fillStyle = '#a8a29e';
  ctx.font = '22px monospace';
  ctx.fillText(`認證時間：${dateText}  |  STOCK ROCKET v3.0`, W / 2, 1280);

  ctx.restore();
}
