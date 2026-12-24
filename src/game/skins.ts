import { getActiveMarketPalette } from './marketTheme';
import type { SkinId, TrendDirection } from './types';

export const SKIN_STORAGE_KEY = 'stock_rocket_skin_v1';
export const DEFAULT_SKIN_ID: SkinId = 'classic';

export interface SkinDefinition {
  id: SkinId;
  name: string;
  badge: string;
  tagline: string;
  flameLabel: string;
  accentColor: string;
  suitPrimary: string;
  suitSecondary: string;
  suitOutline: string;
  /** [核心白/高光, 中層主焰, 外層尾焰] */
  flameStops: readonly [string, string, string];
  flameGlow: string;
  idleGlow: string;
  /** 噴射火焰粒子色盤 [核心色, 主火色, 副火色] */
  particleColors: readonly [string, string, string];
  /** 飛行尾跡 RGB（不含 alpha） */
  trailThrustRgb: string;
  trailGlideRgb: string;
}

export const SKIN_CATALOG: readonly SkinDefinition[] = [
  {
    id: 'classic',
    name: '太空交易員',
    badge: '🚀',
    tagline: '經典升級流線太空裝，護目鏡即時映射市場紅綠脈動。',
    flameLabel: '橘金烈焰',
    accentColor: '#38bdf8',
    suitPrimary: '#1e293b',
    suitSecondary: '#334155',
    suitOutline: '#38bdf8',
    flameStops: ['#ffffff', '#fde047', '#ff6b00'],
    flameGlow: '#ff7b00',
    idleGlow: 'rgba(56, 189, 248, 0.65)',
    particleColors: ['#fff7c2', '#ff7b00', '#ff3366'],
    trailThrustRgb: '255, 138, 0',
    trailGlideRgb: '56, 189, 248',
  },
  {
    id: 'bull',
    name: '華爾街金牛',
    badge: '🐂',
    tagline: '鎏金牛角搭配狂熱紅披風，天生只買多頭永不做空！',
    flameLabel: '熔岩暴漲焰',
    accentColor: '#f59e0b',
    suitPrimary: '#3b240b',
    suitSecondary: '#78350f',
    suitOutline: '#fbbf24',
    flameStops: ['#fffbeb', '#fbbf24', '#ef4444'],
    flameGlow: '#f97316',
    idleGlow: 'rgba(251, 191, 36, 0.72)',
    particleColors: ['#fef3c7', '#f59e0b', '#ef4444'],
    trailThrustRgb: '245, 158, 11',
    trailGlideRgb: '251, 191, 36',
  },
  {
    id: 'doge',
    name: '衝月柴犬',
    badge: '🐕',
    tagline: 'Much Rocket! Very Profit! 戴上墨鏡直接噴射 To The Moon！',
    flameLabel: '黃金彩虹焰',
    accentColor: '#facc15',
    suitPrimary: '#78350f',
    suitSecondary: '#b45309',
    suitOutline: '#fde047',
    flameStops: ['#ffffff', '#fde047', '#ec4899'],
    flameGlow: '#facc15',
    idleGlow: 'rgba(250, 204, 21, 0.7)',
    particleColors: ['#ffffff', '#fde047', '#f472b6'],
    trailThrustRgb: '250, 204, 21',
    trailGlideRgb: '244, 114, 182',
  },
  {
    id: 'lucky_cat',
    name: '招財貓操盤手',
    badge: '🐱',
    tagline: '額頭千萬兩金幣閃耀，左手招股息、右手拉漲停！',
    flameLabel: '喜氣赤金焰',
    accentColor: '#fb7185',
    suitPrimary: '#991b1b',
    suitSecondary: '#dc2626',
    suitOutline: '#fde047',
    flameStops: ['#fff7ed', '#facc15', '#e11d48'],
    flameGlow: '#fb7185',
    idleGlow: 'rgba(251, 113, 133, 0.65)',
    particleColors: ['#fef08a', '#fb7185', '#ef4444'],
    trailThrustRgb: '244, 63, 94',
    trailGlideRgb: '251, 191, 36',
  },
  {
    id: 'diamond_ninja',
    name: '鑽石手忍者',
    badge: '💎',
    tagline: '暴跌不賣、洗盤不抖，以極寒鑽石雙手死抱到底。',
    flameLabel: '極光冰鑽焰',
    accentColor: '#22d3ee',
    suitPrimary: '#0f172a',
    suitSecondary: '#1e3a5f',
    suitOutline: '#22d3ee',
    flameStops: ['#ffffff', '#a5f3fc', '#0284c7'],
    flameGlow: '#22d3ee',
    idleGlow: 'rgba(34, 211, 238, 0.75)',
    particleColors: ['#ecfeff', '#22d3ee', '#3b82f6'],
    trailThrustRgb: '34, 211, 238',
    trailGlideRgb: '96, 165, 250',
  },
  {
    id: 'quant_mecha',
    name: '量化 AI 機甲',
    badge: '🤖',
    tagline: '毫秒級高頻運算核心，LED 護目鏡即時掃描均線波段。',
    flameLabel: '矩陣離子焰',
    accentColor: '#00ff88',
    suitPrimary: '#111827',
    suitSecondary: '#1f2937',
    suitOutline: '#00ff88',
    flameStops: ['#ffffff', '#6ee7b7', '#059669'],
    flameGlow: '#00ff88',
    idleGlow: 'rgba(0, 255, 136, 0.72)',
    particleColors: ['#d1fae5', '#00ff88', '#06b6d4'],
    trailThrustRgb: '0, 255, 136',
    trailGlideRgb: '52, 211, 153',
  },
  {
    id: 'tycoon',
    name: '股神大亨爵士',
    badge: '🎩',
    tagline: '高禮帽配單片眼鏡與紅領帶，用複利思維優雅起飛。',
    flameLabel: '香檳鎏金焰',
    accentColor: '#eab308',
    suitPrimary: '#18181b',
    suitSecondary: '#27272a',
    suitOutline: '#eab308',
    flameStops: ['#ffffff', '#fef08a', '#ca8a04'],
    flameGlow: '#eab308',
    idleGlow: 'rgba(234, 179, 8, 0.68)',
    particleColors: ['#ffffff', '#fef08a', '#d97706'],
    trailThrustRgb: '234, 179, 8',
    trailGlideRgb: '253, 224, 71',
  },
  {
    id: 'phantom',
    name: '霓虹空頭幽靈',
    badge: '👻',
    tagline: '穿梭在黑天鵝與閃崩紅線間的賽博幽靈，冷靜收割波動。',
    flameLabel: '紫電幽冥焰',
    accentColor: '#c084fc',
    suitPrimary: '#1e1033',
    suitSecondary: '#3b1c63',
    suitOutline: '#c084fc',
    flameStops: ['#ffffff', '#e879f9', '#7c3aed'],
    flameGlow: '#c084fc',
    idleGlow: 'rgba(192, 132, 252, 0.78)',
    particleColors: ['#fae8ff', '#c084fc', '#8b5cf6'],
    trailThrustRgb: '192, 132, 252',
    trailGlideRgb: '139, 92, 246',
  },
];

const SKIN_MAP: Record<SkinId, SkinDefinition> = SKIN_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SkinId, SkinDefinition>
);

export function isValidSkinId(value: unknown): value is SkinId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(SKIN_MAP, value);
}

export function normalizeSkinId(value: unknown): SkinId {
  return isValidSkinId(value) ? value : DEFAULT_SKIN_ID;
}

export function getSkinById(id: SkinId | string | undefined | null): SkinDefinition {
  return SKIN_MAP[normalizeSkinId(id)];
}

export function loadSavedSkinId(): SkinId {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_SKIN_ID;
    return normalizeSkinId(localStorage.getItem(SKIN_STORAGE_KEY));
  } catch {
    return DEFAULT_SKIN_ID;
  }
}

export function saveSkinId(skinId: SkinId): SkinId {
  const safe = normalizeSkinId(skinId);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SKIN_STORAGE_KEY, safe);
    }
  } catch {
    // 忽略私密瀏覽限制
  }
  return safe;
}

export interface PilotSpriteOptions {
  timeSec: number;
  thrusting: boolean;
  turbo?: boolean;
  trend?: TrendDirection;
  vy?: number;
  /** 放大倍率（遊戲中為 1，展示台可設 2.2+） */
  scale?: number;
  /** 是否為多人模式遠端玩家（精簡部分昂貴 shadowBlur 維持 60FPS） */
  isRemote?: boolean;
}

/**
 * 統一的高精細度火箭飛行員向量精靈繪製器
 * 呼叫前請先 translate 到角色中心並 rotate 到目標角度。
 * 造型中心與原本碰撞箱（半徑 11px）完全對齊，確保公平與手感一致。
 */
export function drawPilotSprite(
  ctx: CanvasRenderingContext2D,
  skin: SkinDefinition,
  opts: PilotSpriteOptions
): void {
  const {
    timeSec,
    thrusting,
    turbo = false,
    trend = 'up',
    vy = 0,
    scale = 1,
    isRemote = false,
  } = opts;

  const wave = Math.sin(timeSec * (thrusting ? 18 : 9));
  const wave2 = Math.cos(timeSec * (thrusting ? 15 : 7.5));
  const legSwing = Math.max(-3.5, Math.min(3.5, vy * 0.008)) + wave * (thrusting ? 1.4 : 0.7);
  const jitterX = thrusting || turbo ? Math.sin(timeSec * 85) * 0.55 : 0;
  const jitterY = thrusting || turbo ? Math.cos(timeSec * 92) * 0.45 : 0;

  ctx.save();
  if (scale !== 1) {
    ctx.scale(scale, scale);
  }
  ctx.translate(jitterX, jitterY);

  // 1. 動態飄動配件（位於角色身後：披風 / 圍巾 / 頭帶 / 貓尾 / 鬼火帶）
  drawDynamicBackAccessory(ctx, skin, timeSec, thrusting || turbo, wave, wave2);

  // 2. 尾焰層（位於火箭筒後方）
  drawJetFlame(ctx, skin, timeSec, thrusting, turbo, isRemote);

  // 3. 主題火箭推進背包
  drawRocketPack(ctx, skin, timeSec, thrusting || turbo);

  // 4. 飛行員下肢與推進靴（動態微擺）
  drawLegsAndBoots(ctx, skin, legSwing, timeSec);

  // 5. 飛行員軀幹與胸甲能量核心
  drawTorso(ctx, skin, trend, timeSec);

  // 6. 前伸飛行手臂（動態姿態）
  drawFrontArm(ctx, skin, thrusting || turbo, wave);

  // 7. 角色專屬高精細頭部與標誌配件
  drawCharacterHead(ctx, skin, trend, timeSec, isRemote);

  ctx.restore();
}

function drawDynamicBackAccessory(
  ctx: CanvasRenderingContext2D,
  skin: SkinDefinition,
  timeSec: number,
  activeThrust: boolean,
  wave: number,
  wave2: number
): void {
  const flowLen = activeThrust ? 23 : 16;

  ctx.save();
  if (skin.id === 'bull') {
    // 華爾街紅斗篷
    const capeGrad = ctx.createLinearGradient(-4, -3, -4 - flowLen, 10);
    capeGrad.addColorStop(0, '#ef4444');
    capeGrad.addColorStop(0.65, '#b91c1c');
    capeGrad.addColorStop(1, 'rgba(153, 27, 27, 0.7)');
    ctx.fillStyle = capeGrad;
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.quadraticCurveTo(-14, -4 + wave * 3.5, -8 - flowLen, 3 + wave2 * 4.5);
    ctx.lineTo(-10 - flowLen * 0.85, 13 + wave * 4);
    ctx.quadraticCurveTo(-12, 10 - wave2 * 2, -5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else if (skin.id === 'diamond_ninja') {
    // 雙股飄動極光忍者頭帶
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-5, -11);
    ctx.quadraticCurveTo(-15, -13 + wave * 3.5, -9 - flowLen, -8 + wave2 * 4.5);
    ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-5, -9);
    ctx.quadraticCurveTo(-14, -6 - wave2 * 3, -7 - flowLen * 0.82, -1 + wave * 4);
    ctx.stroke();
  } else if (skin.id === 'lucky_cat') {
    // 可愛搖擺白貓尾（帶紅尾尖）
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, 9);
    ctx.bezierCurveTo(-16, 13 + wave * 3, -22, 4 + wave2 * 4, -26, 7 + wave * 4);
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(-26, 7 + wave * 4, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (skin.id === 'quant_mecha') {
    // 賽博電容能源翼（發光鰭片）
    ctx.fillStyle = 'rgba(0, 255, 136, 0.25)';
    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-12, -7);
    ctx.lineTo(-27, -15 + wave * 1.4);
    ctx.lineTo(-22, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (skin.id === 'phantom') {
    // 飄浮幽能靈帶
    const ghostGrad = ctx.createLinearGradient(-4, 0, -28, 12);
    ghostGrad.addColorStop(0, 'rgba(192, 132, 252, 0.72)');
    ghostGrad.addColorStop(1, 'rgba(124, 58, 237, 0)');
    ctx.fillStyle = ghostGrad;
    ctx.beginPath();
    ctx.moveTo(-5, -2);
    ctx.quadraticCurveTo(-17, 2 + wave * 4, -29, 8 + wave2 * 5);
    ctx.quadraticCurveTo(-18, 14 - wave * 3, -4, 12);
    ctx.closePath();
    ctx.fill();
  } else {
    // classic / doge / tycoon：飄動圍巾／領巾／紅領帶
    const scarfColor =
      skin.id === 'doge' ? '#ef4444' : skin.id === 'tycoon' ? '#dc2626' : '#38bdf8';
    ctx.strokeStyle = scarfColor;
    ctx.lineWidth = skin.id === 'tycoon' ? 2.4 : 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3, -3);
    ctx.quadraticCurveTo(-13, -1 + wave * 3, -7 - flowLen * 0.78, 4 + wave2 * 3.8);
    ctx.stroke();

    if (skin.id === 'classic') {
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.75)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-4, -3);
      ctx.quadraticCurveTo(-13, -1.5 + wave * 3, -7 - flowLen * 0.7, 3.5 + wave2 * 3.5);
      ctx.stroke();
    }
  }
  // 確保 timeSec 有用
  void timeSec;
  ctx.restore();
}

function drawJetFlame(
  ctx: CanvasRenderingContext2D,
  skin: SkinDefinition,
  timeSec: number,
  thrusting: boolean,
  turbo: boolean,
  isRemote: boolean
): void {
  if (turbo) {
    const turboLen = 38 + Math.sin(timeSec * 65) * 9;
    const tGrad = ctx.createLinearGradient(-15, 7, -15 - turboLen, 7);
    tGrad.addColorStop(0, '#ffffff');
    tGrad.addColorStop(0.32, '#fde047');
    tGrad.addColorStop(0.68, '#c084fc');
    tGrad.addColorStop(1, 'rgba(192, 132, 252, 0)');
    ctx.save();
    ctx.fillStyle = tGrad;
    if (!isRemote) {
      ctx.shadowColor = '#c084fc';
      ctx.shadowBlur = 18;
    }
    ctx.beginPath();
    ctx.moveTo(-19, 1);
    ctx.lineTo(-19, 14);
    ctx.lineTo(-19 - turboLen, 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  if (thrusting) {
    const flicker = Math.sin(timeSec * 58) * 6 + Math.cos(timeSec * 93) * 3;
    const flameLen = 23 + flicker;
    const [c0, c1, c2] = skin.flameStops;

    // 外層主火舌
    const flameGrad = ctx.createLinearGradient(-15, 8, -15 - flameLen * 0.72, 10 + flameLen);
    flameGrad.addColorStop(0, c0);
    flameGrad.addColorStop(0.3, c1);
    flameGrad.addColorStop(0.72, c2);
    flameGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.save();
    ctx.fillStyle = flameGrad;
    if (!isRemote) {
      ctx.shadowColor = skin.flameGlow;
      ctx.shadowBlur = 16;
    }
    ctx.beginPath();
    ctx.moveTo(-20.5, 9);
    ctx.lineTo(-9.5, 9);
    ctx.lineTo(-15 - flameLen * 0.45, 11 + flameLen);
    ctx.closePath();
    ctx.fill();

    // 內層高溫白芯
    ctx.fillStyle = c0;
    ctx.beginPath();
    ctx.moveTo(-17.8, 9.5);
    ctx.lineTo(-12.2, 9.5);
    ctx.lineTo(-15 - flameLen * 0.22, 10 + flameLen * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else {
    // 待機低功率離子光
    const idleLen = 7.5 + Math.sin(timeSec * 12) * 2.2;
    ctx.save();
    ctx.fillStyle = skin.idleGlow;
    ctx.beginPath();
    ctx.moveTo(-18, 10);
    ctx.lineTo(-12, 10);
    ctx.lineTo(-15, 10 + idleLen);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawRocketPack(
  ctx: CanvasRenderingContext2D,
  skin: SkinDefinition,
  timeSec: number,
  activeThrust: boolean
): void {
  ctx.save();

  if (skin.id === 'phantom') {
    // 霓虹幽靈：懸浮雙幽能水晶推進核心
    const bob = Math.sin(timeSec * 8) * 1.4;
    ctx.fillStyle = '#4c1d95';
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-15, -10 + bob);
    ctx.lineTo(-9, 1 + bob);
    ctx.lineTo(-15, 11 + bob);
    ctx.lineTo(-21, 1 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = activeThrust ? '#ffffff' : '#c084fc';
    ctx.beginPath();
    ctx.arc(-15, 1 + bob, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // 主火箭筒身配色依造型變化
  const packGrad = ctx.createLinearGradient(-21, -10, -8, 10);
  if (skin.id === 'bull' || skin.id === 'doge' || skin.id === 'tycoon') {
    packGrad.addColorStop(0, '#fef08a');
    packGrad.addColorStop(0.5, '#eab308');
    packGrad.addColorStop(1, '#854d0e');
  } else if (skin.id === 'lucky_cat') {
    packGrad.addColorStop(0, '#fca5a5');
    packGrad.addColorStop(0.45, '#dc2626');
    packGrad.addColorStop(1, '#7f1d1d');
  } else if (skin.id === 'diamond_ninja') {
    packGrad.addColorStop(0, '#cffafe');
    packGrad.addColorStop(0.5, '#0891b2');
    packGrad.addColorStop(1, '#164e63');
  } else if (skin.id === 'quant_mecha') {
    packGrad.addColorStop(0, '#475569');
    packGrad.addColorStop(0.5, '#1e293b');
    packGrad.addColorStop(1, '#0f172a');
  } else {
    packGrad.addColorStop(0, '#f1f5f9');
    packGrad.addColorStop(0.5, '#94a3b8');
    packGrad.addColorStop(1, '#475569');
  }

  // 側邊輔助小推進管
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(-22.5, -3, 4, 11, 2);
  ctx.fill();

  // 主火箭筒
  ctx.fillStyle = packGrad;
  ctx.beginPath();
  ctx.roundRect(-20.5, -8, 11.5, 17.5, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // 中段金屬裝飾環
  ctx.fillStyle = skin.accentColor;
  ctx.fillRect(-20, -1, 10.5, 2.4);

  // 頂部尖錐
  ctx.fillStyle =
    skin.id === 'quant_mecha'
      ? '#00ff88'
      : skin.id === 'diamond_ninja'
        ? '#22d3ee'
        : skin.id === 'lucky_cat'
          ? '#fde047'
          : '#ff3366';
  ctx.beginPath();
  ctx.moveTo(-20.5, -6);
  ctx.lineTo(-14.75, -14.5);
  ctx.lineTo(-9, -6);
  ctx.closePath();
  ctx.fill();

  // 雙噴嘴底座
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(-19.5, 9);
  ctx.lineTo(-15.2, 9);
  ctx.lineTo(-14.6, 12.6);
  ctx.lineTo(-20.2, 12.6);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-14.4, 9);
  ctx.lineTo(-10, 9);
  ctx.lineTo(-9.3, 12.6);
  ctx.lineTo(-15, 12.6);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawLegsAndBoots(
  ctx: CanvasRenderingContext2D,
  skin: SkinDefinition,
  legSwing: number,
  timeSec: number
): void {
  ctx.save();

  if (skin.id === 'phantom') {
    // 幽靈漂浮鋸齒下擺（無雙腳）
    const sway = Math.sin(timeSec * 10) * 1.8;
    ctx.fillStyle = '#3b1c63';
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-7, 10);
    ctx.lineTo(-9 + sway, 18);
    ctx.lineTo(-3, 14.5);
    ctx.lineTo(1 + sway, 19);
    ctx.lineTo(6, 14.5);
    ctx.lineTo(8 + sway * 0.7, 17.5);
    ctx.lineTo(7, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  // 後腿
  ctx.strokeStyle = skin.suitSecondary;
  ctx.lineWidth = 3.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3, 11);
  ctx.lineTo(-7 - legSwing * 0.5, 17);
  ctx.stroke();

  // 前腿
  ctx.strokeStyle = skin.suitOutline;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(3.5, 11);
  ctx.lineTo(1.5 - legSwing * 0.35, 17.8);
  ctx.stroke();

  // 推進靴靴頭
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(-6.5 - legSwing * 0.5, 17.5, 2.8, 1.7, 0.25, 0, Math.PI * 2);
  ctx.ellipse(2.3 - legSwing * 0.35, 18.2, 2.9, 1.7, 0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawTorso(
  ctx: CanvasRenderingContext2D,
  skin: SkinDefinition,
  trend: TrendDirection,
  timeSec: number
): void {
  ctx.save();

  // 軀幹主體漸層
  const bodyGrad = ctx.createLinearGradient(-8, -4, 9, 13);
  bodyGrad.addColorStop(0, skin.suitSecondary);
  bodyGrad.addColorStop(1, skin.suitPrimary);
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = skin.suitOutline;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-8, -4, 16, 16.5, 6);
  ctx.fill();
  ctx.stroke();

  // 造型專屬胸口細節
  if (skin.id === 'tycoon') {
    // 白色 V 領襯衫＋紅領帶
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-2, -4);
    ctx.lineTo(6, -4);
    ctx.lineTo(3, 5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(2, -3);
    ctx.lineTo(4.2, -3);
    ctx.lineTo(3.5, 8.5);
    ctx.lineTo(1.6, 7);
    ctx.closePath();
    ctx.fill();
  } else if (skin.id === 'lucky_cat') {
    // 招財金鈴鐺項圈
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-6, -2);
    ctx.lineTo(7, -2);
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(3.5, 0.5, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  } else if (skin.id === 'diamond_ninja') {
    // 胸口發光鑽石菱形徽章
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.moveTo(2.5, 0);
    ctx.lineTo(6.2, 4);
    ctx.lineTo(2.5, 8);
    ctx.lineTo(-1.2, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(2.5, 1.5);
    ctx.lineTo(4.4, 4);
    ctx.lineTo(2.5, 4);
    ctx.closePath();
    ctx.fill();
  } else {
    // 呼吸式漲跌能量核心（動態連動美股／台股配色）
    const pulse = 0.85 + Math.sin(timeSec * 8) * 0.15;
    const palette = getActiveMarketPalette();
    const coreColor = trend === 'up' ? palette.upMain : palette.downMain;
    ctx.fillStyle = coreColor;
    ctx.beginPath();
    ctx.arc(2.5, 4, 2.9 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(1.7, 3.2, 1, 0, Math.PI * 2);
    ctx.fill();
  }

  // 腰帶反光條
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fillRect(-7, 9, 14, 1.8);

  ctx.restore();
}

function drawFrontArm(
  ctx: CanvasRenderingContext2D,
  skin: SkinDefinition,
  activeThrust: boolean,
  wave: number
): void {
  ctx.save();
  const handY = activeThrust ? 1 + wave * 0.9 : 5 + wave * 0.6;
  ctx.strokeStyle = skin.suitSecondary;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(2, 1);
  ctx.quadraticCurveTo(8, 3, 11.5, handY);
  ctx.stroke();

  // 手套（鑽石手忍者為發光鑽石拳）
  ctx.fillStyle = skin.id === 'diamond_ninja' ? '#67e8f9' : skin.accentColor;
  ctx.beginPath();
  ctx.arc(12, handY, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCharacterHead(
  ctx: CanvasRenderingContext2D,
  skin: SkinDefinition,
  trend: TrendDirection,
  timeSec: number,
  isRemote: boolean
): void {
  ctx.save();

  switch (skin.id) {
    case 'classic':
      drawClassicHead(ctx, trend, isRemote);
      break;
    case 'bull':
      drawBullHead(ctx, trend);
      break;
    case 'doge':
      drawDogeHead(ctx);
      break;
    case 'lucky_cat':
      drawLuckyCatHead(ctx);
      break;
    case 'diamond_ninja':
      drawNinjaHead(ctx, timeSec);
      break;
    case 'quant_mecha':
      drawMechaHead(ctx, trend, timeSec);
      break;
    case 'tycoon':
      drawTycoonHead(ctx);
      break;
    case 'phantom':
      drawPhantomHead(ctx, timeSec, isRemote);
      break;
  }

  ctx.restore();
}

function drawClassicHead(
  ctx: CanvasRenderingContext2D,
  trend: TrendDirection,
  isRemote: boolean
): void {
  // 流線太空頭盔
  ctx.save();
  const helmGrad = ctx.createRadialGradient(-2, -14, 2, 1, -10, 11);
  helmGrad.addColorStop(0, '#ffffff');
  helmGrad.addColorStop(0.75, '#e2e8f0');
  helmGrad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = helmGrad;
  if (!isRemote) {
    ctx.shadowColor = 'rgba(56, 189, 248, 0.45)';
    ctx.shadowBlur = 10;
  }
  ctx.beginPath();
  ctx.arc(1, -10.5, 10.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 頭盔天線小通訊桿
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-4, -18.5);
  ctx.lineTo(-7, -23);
  ctx.stroke();
  ctx.fillStyle = '#00ff88';
  ctx.beginPath();
  ctx.arc(-7, -23.5, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // 市場反光護目鏡（動態連動美股／台股漲跌配色）
  const palette = getActiveMarketPalette();
  const visorGrad = ctx.createLinearGradient(0, -16, 11.5, -5);
  if (trend === 'up') {
    visorGrad.addColorStop(0, palette.scheme === 'tw' ? '#4c0519' : '#064e3b');
    visorGrad.addColorStop(0.5, palette.upMain);
    visorGrad.addColorStop(1, '#0284c7');
  } else {
    visorGrad.addColorStop(0, palette.scheme === 'tw' ? '#064e3b' : '#4c0519');
    visorGrad.addColorStop(0.5, palette.downMain);
    visorGrad.addColorStop(1, '#f97316');
  }
  ctx.fillStyle = visorGrad;
  ctx.beginPath();
  ctx.roundRect(1, -15.5, 10.8, 9.6, 4.6);
  ctx.fill();

  // 護目鏡反光條
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.beginPath();
  ctx.ellipse(6.5, -13.1, 3.4, 1.3, -0.25, 0, Math.PI * 2);
  ctx.fill();
}

function drawBullHead(ctx: CanvasRenderingContext2D, trend: TrendDirection): void {
  // 鎏金霸氣牛角
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3, -17);
  ctx.quadraticCurveTo(-11, -21, -8, -27);
  ctx.moveTo(5, -17);
  ctx.quadraticCurveTo(13, -22, 12, -27.5);
  ctx.stroke();

  // 銅金牛頭
  const headGrad = ctx.createRadialGradient(0, -13, 2, 1, -10, 11);
  headGrad.addColorStop(0, '#f59e0b');
  headGrad.addColorStop(0.65, '#b45309');
  headGrad.addColorStop(1, '#78350f');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.arc(1, -10.5, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 堅定發光眼
  ctx.fillStyle = trend === 'up' ? '#00ff88' : '#fef08a';
  ctx.beginPath();
  ctx.ellipse(6.2, -12.2, 2.3, 1.6, -0.15, 0, Math.PI * 2);
  ctx.fill();

  // 粗眉
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(3, -15.2);
  ctx.lineTo(9.5, -14.2);
  ctx.stroke();

  // 牛吻部＋黃金鼻環
  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.ellipse(8.2, -7.2, 4.4, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(10.5, -4.6, 2.6, 0, Math.PI * 2);
  ctx.stroke();
}

function drawDogeHead(ctx: CanvasRenderingContext2D): void {
  // 柴犬豎耳（後耳＋前耳）
  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.moveTo(-6, -15);
  ctx.lineTo(-9, -24.5);
  ctx.lineTo(-1, -18.5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(1, -17);
  ctx.lineTo(5, -25.5);
  ctx.lineTo(8.5, -16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.moveTo(2.8, -17.5);
  ctx.lineTo(5, -22.5);
  ctx.lineTo(7, -16.8);
  ctx.closePath();
  ctx.fill();

  // 圓潤柴犬頭
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(1, -10.5, 10, 0, Math.PI * 2);
  ctx.fill();

  // 奶油白柴犬臉頰與吻部
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.ellipse(4.8, -7.5, 6.8, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 酷炫賽博墨鏡（Deal With It 風）
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(1, -14.2, 10.6, 4.2, 1.4);
  ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(2.5, -13.2, 3, 1.2);
  ctx.fillRect(7.4, -13.2, 3, 1.2);

  // 黑鼻子與招牌柴犬微笑
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.ellipse(10.2, -8.5, 1.7, 1.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(8.2, -6.5, 2, 0.1, Math.PI * 0.85);
  ctx.stroke();
}

function drawLuckyCatHead(ctx: CanvasRenderingContext2D): void {
  // 招財貓雙耳（白外紅內）
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-6, -15.5);
  ctx.lineTo(-8, -24);
  ctx.lineTo(-0.5, -18.5);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(2, -17.5);
  ctx.lineTo(6.5, -24.5);
  ctx.lineTo(9, -15.5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f43f5e';
  ctx.beginPath();
  ctx.moveTo(3.4, -17.5);
  ctx.lineTo(6.2, -22);
  ctx.lineTo(7.7, -16.5);
  ctx.closePath();
  ctx.fill();

  // 雪白貓頭
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(1, -10.5, 9.8, 0, Math.PI * 2);
  ctx.fill();

  // 額頭閃亮小判金幣
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.ellipse(2, -16.8, 2.3, 3.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 彎彎笑眼＋粉紅腮紅
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(6.5, -10.5, 2.5, Math.PI * 1.12, Math.PI * 1.9);
  ctx.stroke();

  ctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
  ctx.beginPath();
  ctx.ellipse(4.5, -7.8, 2.2, 1.3, 0, 0, Math.PI * 2);
  ctx.fill();

  // 小巧貓鬚
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(8, -8.8);
  ctx.lineTo(12, -9.8);
  ctx.moveTo(8, -7.2);
  ctx.lineTo(12, -6.5);
  ctx.stroke();
}

function drawNinjaHead(ctx: CanvasRenderingContext2D, timeSec: number): void {
  // 深藍暗影忍巾頭罩
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(1, -10.5, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 額頭護額金屬板
  ctx.fillStyle = '#22d3ee';
  ctx.beginPath();
  ctx.roundRect(-8, -15.5, 17, 3, 1.5);
  ctx.fill();

  // 眼部狹縫
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(0.5, -13, 10, 4.6, 2);
  ctx.fill();

  // 發光鑽石眼瞳
  const glowPulse = 0.8 + Math.sin(timeSec * 10) * 0.2;
  ctx.fillStyle = `rgba(103, 232, 249, ${glowPulse})`;
  ctx.beginPath();
  ctx.moveTo(4.2, -10.7);
  ctx.lineTo(9.2, -11.7);
  ctx.lineTo(8.5, -9.6);
  ctx.closePath();
  ctx.fill();
}

function drawMechaHead(
  ctx: CanvasRenderingContext2D,
  trend: TrendDirection,
  timeSec: number
): void {
  // 雙量子天線
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-2, -19);
  ctx.lineTo(-5, -25);
  ctx.moveTo(4, -19);
  ctx.lineTo(7, -25);
  ctx.stroke();

  ctx.fillStyle = '#00ff88';
  ctx.beginPath();
  ctx.arc(-5, -25.4, 1.7, 0, Math.PI * 2);
  ctx.arc(7, -25.4, 1.7, 0, Math.PI * 2);
  ctx.fill();

  // 稜角機甲頭殼
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#00ff88';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-8.5, -19.5, 19.5, 17.5, 4);
  ctx.fill();
  ctx.stroke();

  // LED 螢幕面罩
  ctx.fillStyle = '#020617';
  ctx.beginPath();
  ctx.roundRect(-1.5, -16, 11.5, 10, 2.5);
  ctx.fill();

  // 動態波形掃描眼睛（動態連動美股／台股漲跌配色）
  const palette = getActiveMarketPalette();
  const scanY = -11 + Math.sin(timeSec * 8) * 1.8;
  ctx.strokeStyle = trend === 'up' ? palette.upMain : palette.downMain;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, scanY);
  ctx.lineTo(3, scanY - 2.2);
  ctx.lineTo(6, scanY + 2);
  ctx.lineTo(9, scanY - 1);
  ctx.stroke();
}

function drawTycoonHead(ctx: CanvasRenderingContext2D): void {
  // 溫潤臉龐
  ctx.fillStyle = '#fed7aa';
  ctx.beginPath();
  ctx.arc(1, -10, 9.2, 0, Math.PI * 2);
  ctx.fill();

  // 招牌黑色高禮帽＋金色帽帶
  ctx.fillStyle = '#18181b';
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 1;
  // 帽簷
  ctx.beginPath();
  ctx.roundRect(-10.5, -18.5, 22.5, 3.2, 1.6);
  ctx.fill();
  ctx.stroke();
  // 帽筒
  ctx.beginPath();
  ctx.roundRect(-6.8, -30, 14.5, 12.2, 2);
  ctx.fill();
  // 金帶
  ctx.fillStyle = '#eab308';
  ctx.fillRect(-6.8, -21, 14.5, 2.6);

  // 復古單片金框眼鏡
  ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(6.5, -11.2, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 眼瞳
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.arc(7, -11.2, 1.1, 0, Math.PI * 2);
  ctx.fill();

  // 雪白紳士八字鬍
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(8.2, -6.5, 4.2, 1.8, -0.15, 0, Math.PI * 2);
  ctx.ellipse(4.5, -6.3, 3.2, 1.5, 0.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawPhantomHead(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  isRemote: boolean
): void {
  // 賽博紫尖帽兜
  ctx.save();
  ctx.fillStyle = '#3b0764';
  ctx.strokeStyle = '#c084fc';
  ctx.lineWidth = 1.5;
  if (!isRemote) {
    ctx.shadowColor = 'rgba(192, 132, 252, 0.55)';
    ctx.shadowBlur = 10;
  }
  ctx.beginPath();
  ctx.moveTo(-11, -7);
  ctx.quadraticCurveTo(-9, -22, 2, -23);
  ctx.quadraticCurveTo(12, -21, 11.5, -8.5);
  ctx.quadraticCurveTo(6, -1.5, -6, -2.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 帽兜內深淵黑影
  ctx.fillStyle = '#090414';
  ctx.beginPath();
  ctx.ellipse(3.5, -10.8, 6.8, 7.2, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // 發光雙眼（隨呼吸閃爍）
  const eyeAlpha = 0.78 + Math.sin(timeSec * 9) * 0.22;
  ctx.fillStyle = `rgba(232, 121, 249, ${eyeAlpha})`;
  ctx.beginPath();
  ctx.ellipse(4.2, -11.6, 1.8, 2.3, -0.15, 0, Math.PI * 2);
  ctx.ellipse(8.5, -11.4, 1.6, 2.1, 0.15, 0, Math.PI * 2);
  ctx.fill();
}
