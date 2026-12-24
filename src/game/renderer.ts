import { GAME_CONFIG } from './config';
import { getGateRect, getMineCurrentY } from './obstacles';
import type { Particle } from './particles';
import { POWERUP_META } from './powerups';
import type {
  ActiveBuffs,
  FloatingText,
  GameMode,
  Obstacle,
  PlayerState,
  PowerupItem,
  RemotePlayerState,
  TrackPoint,
  TrackSample,
} from './types';

export interface RenderContextState {
  width: number;
  height: number;
  timeSec: number;
  elapsedSec: number;
  mode: GameMode;
  localPlayerColor: string;
  selfSpotlightAlpha: number;
  isCountdown: boolean;
  corridorScale: number;
  buffs: ActiveBuffs;
  cameraX: number;
  cameraY: number;
  playerScreenX: number;
  points: readonly TrackPoint[];
  obstacles: readonly Obstacle[];
  powerups: readonly PowerupItem[];
  floatingTexts: readonly FloatingText[];
  remotePlayers: readonly RemotePlayerState[];
  player: PlayerState;
  currentSample: TrackSample;
  particles: readonly Particle[];
  shakeTime: number;
  crashFlash: number;
  isDead: boolean;
  awaitingLaunch: boolean;
}

export class GameRenderer {
  private ctx: CanvasRenderingContext2D;
  private hatchPattern: CanvasPattern | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('無法取得 2D Canvas 繪圖環境');
    }
    this.ctx = ctx;
    this.hatchPattern = this.createDangerHatchPattern();
  }

  public resize(): { width: number; height: number } {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vp = window.visualViewport;
    const width = Math.round(vp?.width || window.innerWidth);
    const height = Math.round(vp?.height || window.innerHeight);
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width, height };
  }

  public render(state: RenderContextState): void {
    const { ctx } = this;
    const { width, height } = state;

    ctx.save();

    // 失敗碰撞時的鏡頭震動
    if (state.shakeTime > 0) {
      const mag = Math.min(14, state.shakeTime * 34);
      const sx = (Math.random() - 0.5) * mag * 2;
      const sy = (Math.random() - 0.5) * mag * 2;
      ctx.translate(sx, sy);
    }

    const worldToScreenX = (wx: number) => wx - state.cameraX + state.playerScreenX;
    const worldToScreenY = (wy: number) => wy - state.cameraY + height * 0.5;

    // 1. 深色金融終端背景、格線、價格軸與成交量柱
    this.drawTerminalBackground(state, worldToScreenX, worldToScreenY);

    // 取出畫面可見範圍內的軌道點
    const visiblePts = this.sliceVisiblePoints(state.points, state.cameraX, state.playerScreenX, width);

    if (visiblePts.length >= 2) {
      // 2. 布林通道內部光帶與外部危險區遮罩
      this.drawCorridorAndDangerZones(
        state,
        visiblePts,
        worldToScreenX,
        worldToScreenY
      );

      // 3. 股票主折線（上漲霓虹綠、下跌霓虹紅）與即時現價虛線
      this.drawStockLine(state, visiblePts, worldToScreenX, worldToScreenY);
    }

    // 3.5 華爾街極限障礙物（熔斷雷射閘 & 空頭黑天鵝地雷）
    if (state.obstacles.length > 0) {
      this.drawObstacles(state, worldToScreenX, worldToScreenY);
    }

    // 3.8 六大金融主題小道具與股息金幣
    if (state.powerups.length > 0) {
      this.drawPowerups(state, worldToScreenX, worldToScreenY);
    }

    // 4. 多人遠端朋友火箭、本地飛行尾跡、粒子特效與本地角色
    if (state.remotePlayers.length > 0) {
      this.drawRemotePlayers(state, worldToScreenX, worldToScreenY);
    }
    this.drawPlayerTrail(state, worldToScreenX, worldToScreenY);
    this.drawParticles(state.particles, worldToScreenX, worldToScreenY);

    if (!state.isDead) {
      this.drawRocketPilot(state, worldToScreenX, worldToScreenY);
    }

    // 4.5 吃到道具／免死觸發時的上升發光飄字
    if (state.floatingTexts.length > 0) {
      this.drawFloatingTexts(state.floatingTexts, worldToScreenX, worldToScreenY);
    }

    // 4.8 全螢幕速度線（⚡ 槓桿衝刺）或子彈時間淡冰藍框（🐢 慢動作）
    this.drawBuffScreenEffects(state);

    // 5. 價格軸現價浮動標籤（最上層避免被遮罩蓋住）
    this.drawLivePriceTag(state, worldToScreenY);

    // 6. 碰撞紅光閃爍衝擊層
    if (state.crashFlash > 0) {
      const grad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.2,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72
      );
      grad.addColorStop(0, `rgba(255, 51, 102, ${state.crashFlash * 0.1})`);
      grad.addColorStop(1, `rgba(255, 30, 80, ${state.crashFlash * 0.55})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  private drawTerminalBackground(
    state: RenderContextState,
    toSX: (wx: number) => number,
    toSY: (wy: number) => number
  ): void {
    const { ctx } = this;
    const { width, height, cameraX, cameraY } = state;

    // 深藍黑漸層底色
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, GAME_CONFIG.colors.bgTop);
    bgGrad.addColorStop(1, GAME_CONFIG.colors.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(-20, -20, width + 40, height + 40);

    // 垂直時間軸格線
    const timeStep = 120;
    const firstWorldX = Math.floor((cameraX - state.playerScreenX) / timeStep) * timeStep;
    const lastWorldX = cameraX - state.playerScreenX + width + timeStep;

    ctx.lineWidth = 1;
    for (let wx = firstWorldX; wx <= lastWorldX; wx += timeStep) {
      const sx = Math.round(toSX(wx)) + 0.5;
      const isMajor = Math.round(wx / timeStep) % 3 === 0;
      ctx.strokeStyle = isMajor ? GAME_CONFIG.colors.gridMajor : GAME_CONFIG.colors.gridMinor;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
      ctx.stroke();
    }

    // 水平股價刻度格線（每 $5 一條，每 $10 為主線並顯示右側股價標籤）
    const priceStep = 5;
    const topWorldY = cameraY - height * 0.55;
    const bottomWorldY = cameraY + height * 0.55;
    const maxPrice = Math.ceil((GAME_CONFIG.startPrice - topWorldY / GAME_CONFIG.pixelsPerDollar) / priceStep) * priceStep;
    const minPrice = Math.floor((GAME_CONFIG.startPrice - bottomWorldY / GAME_CONFIG.pixelsPerDollar) / priceStep) * priceStep;

    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (let price = minPrice; price <= maxPrice; price += priceStep) {
      if (price < 0) continue;
      const wy = (GAME_CONFIG.startPrice - price) * GAME_CONFIG.pixelsPerDollar;
      const sy = Math.round(toSY(wy)) + 0.5;
      if (sy < -10 || sy > height + 10) continue;

      const isMajor = price % 10 === 0;
      ctx.strokeStyle = isMajor ? GAME_CONFIG.colors.gridMajor : GAME_CONFIG.colors.gridMinor;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(width - 66, sy);
      ctx.stroke();

      if (isMajor) {
        ctx.fillStyle = GAME_CONFIG.colors.axisText;
        ctx.fillText(`$${price.toFixed(0)}`, width - 10, sy);
      }
    }

    // 底部成交量柱狀圖（裝飾強化看盤終端感）
    const pts = state.points;
    const barMaxH = Math.min(76, height * 0.12);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const sx = toSX(p.x);
      if (sx < -20 || sx > width + 20) continue;
      const bh = p.volume * barMaxH;
      ctx.fillStyle =
        p.trend === 'up'
          ? 'rgba(0, 255, 136, 0.08)'
          : 'rgba(255, 51, 102, 0.09)';
      ctx.fillRect(sx - 6, height - bh, 12, bh);
    }
  }

  private drawCorridorAndDangerZones(
    state: RenderContextState,
    pts: TrackPoint[],
    toSX: (wx: number) => number,
    toSY: (wy: number) => number
  ): void {
    const { ctx } = this;
    const { width, height, corridorScale } = state;

    // A. 通道內部分段光帶填充（上漲淡綠、下跌淡紅；套用 QE 擴張係數）
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const ax = toSX(a.x);
      const bx = toSX(b.x);
      const aHalf = a.halfWidth * corridorScale;
      const bHalf = b.halfWidth * corridorScale;
      const aTop = toSY(a.y - aHalf);
      const aBot = toSY(a.y + aHalf);
      const bTop = toSY(b.y - bHalf);
      const bBot = toSY(b.y + bHalf);

      ctx.beginPath();
      ctx.moveTo(ax, aTop);
      ctx.lineTo(bx + 0.6, bTop);
      ctx.lineTo(bx + 0.6, bBot);
      ctx.lineTo(ax, aBot);
      ctx.closePath();

      ctx.fillStyle = b.trend === 'up' ? GAME_CONFIG.colors.upFill : GAME_CONFIG.colors.downFill;
      ctx.fill();
    }

    // B. 通道中央精準跟單安全提示帶（柔和虛線邊）
    ctx.save();
    ctx.setLineDash([6, 8]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = state.player.inAlphaZone
      ? 'rgba(251, 191, 36, 0.34)'
      : 'rgba(251, 191, 36, 0.12)';
    const alphaRatio = GAME_CONFIG.alphaZoneThreshold;

    ctx.beginPath();
    pts.forEach((p, idx) => {
      const sx = toSX(p.x);
      const sy = toSY(p.y - p.halfWidth * corridorScale * alphaRatio);
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.stroke();

    ctx.beginPath();
    pts.forEach((p, idx) => {
      const sx = toSX(p.x);
      const sy = toSY(p.y + p.halfWidth * corridorScale * alphaRatio);
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
    ctx.restore();

    // C. 通道上下外部的危險區域暗化遮罩 + 警示斜紋
    const firstX = Math.min(-20, toSX(pts[0].x));
    const lastX = Math.max(width + 20, toSX(pts[pts.length - 1].x));

    // 上危險區多邊形
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(firstX, -30);
    ctx.lineTo(lastX, -30);
    for (let i = pts.length - 1; i >= 0; i--) {
      ctx.lineTo(toSX(pts[i].x), toSY(pts[i].y - pts[i].halfWidth * corridorScale));
    }
    ctx.closePath();
    ctx.fillStyle = GAME_CONFIG.colors.dangerMask;
    ctx.fill();
    if (this.hatchPattern) {
      ctx.fillStyle = this.hatchPattern;
      ctx.fill();
    }

    // 下危險區多邊形
    ctx.beginPath();
    ctx.moveTo(firstX, height + 30);
    ctx.lineTo(lastX, height + 30);
    for (let i = pts.length - 1; i >= 0; i--) {
      ctx.lineTo(toSX(pts[i].x), toSY(pts[i].y + pts[i].halfWidth * corridorScale));
    }
    ctx.closePath();
    ctx.fillStyle = GAME_CONFIG.colors.dangerMask;
    ctx.fill();
    if (this.hatchPattern) {
      ctx.fillStyle = this.hatchPattern;
      ctx.fill();
    }
    ctx.restore();

    // D. 發光的布林通道上下邊界線（QE 生效時散發翡翠光輝，結束前 1.2s 微閃提醒）
    const qeActive = state.buffs.qeSec > 0;
    const qeEndingFlash = qeActive && state.buffs.qeSec < 1.2 && Math.sin(state.timeSec * 22) > 0;
    this.drawCorridorBoundaryEdge(
      pts,
      toSX,
      toSY,
      'top',
      state.player.dangerTop,
      state.timeSec,
      corridorScale,
      qeActive,
      qeEndingFlash
    );
    this.drawCorridorBoundaryEdge(
      pts,
      toSX,
      toSY,
      'bottom',
      state.player.dangerBottom,
      state.timeSec,
      corridorScale,
      qeActive,
      qeEndingFlash
    );

    // E. 當角色過於貼近上緣或下緣時，在該側局部綻放強烈警示紅光
    const effectiveHalf = state.currentSample.halfWidth * corridorScale;
    if (state.player.dangerTop > 0.05) {
      this.drawProximityAlertGlow(
        state.playerScreenX,
        toSY(state.currentSample.centerY - effectiveHalf),
        state.player.dangerTop,
        state.timeSec
      );
    }
    if (state.player.dangerBottom > 0.05) {
      this.drawProximityAlertGlow(
        state.playerScreenX,
        toSY(state.currentSample.centerY + effectiveHalf),
        state.player.dangerBottom,
        state.timeSec
      );
    }
  }

  private drawCorridorBoundaryEdge(
    pts: TrackPoint[],
    toSX: (wx: number) => number,
    toSY: (wy: number) => number,
    side: 'top' | 'bottom',
    dangerLevel: number,
    timeSec: number,
    corridorScale: number,
    qeActive: boolean,
    qeEndingFlash: boolean
  ): void {
    const { ctx } = this;
    const sign = side === 'top' ? -1 : 1;
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 14);
    const alertMix = dangerLevel > 0.1 ? dangerLevel * (0.65 + 0.35 * pulse) : 0;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const ax = toSX(a.x);
      const ay = toSY(a.y + sign * a.halfWidth * corridorScale);
      const bx = toSX(b.x);
      const by = toSY(b.y + sign * b.halfWidth * corridorScale);

      const isUp = b.trend === 'up';
      const glowColor =
        alertMix > 0.25
          ? `rgba(255, 60, 80, ${0.42 + alertMix * 0.45})`
          : qeEndingFlash
            ? 'rgba(251, 191, 36, 0.5)'
            : qeActive
              ? 'rgba(0, 255, 168, 0.42)'
              : isUp
                ? 'rgba(0, 255, 136, 0.28)'
                : 'rgba(255, 51, 102, 0.32)';
      const coreColor =
        alertMix > 0.35
          ? '#ff5277'
          : qeEndingFlash
            ? '#fde047'
            : qeActive
              ? '#4dffb8'
              : isUp
                ? 'rgba(74, 255, 178, 0.9)'
                : 'rgba(255, 92, 132, 0.92)';

      // 外光暈層
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 8 + alertMix * 5 + (qeActive ? 2 : 0);
      ctx.stroke();

      // 高亮核心邊線
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.strokeStyle = coreColor;
      ctx.lineWidth = 2.4 + alertMix * 1.1;
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawProximityAlertGlow(
    sx: number,
    sy: number,
    intensity: number,
    timeSec: number
  ): void {
    const { ctx } = this;
    const pulse = 0.75 + 0.25 * Math.sin(timeSec * 22);
    const r = 46 + intensity * 38;
    const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, r);
    grad.addColorStop(0, `rgba(255, 45, 85, ${intensity * 0.75 * pulse})`);
    grad.addColorStop(0.5, `rgba(255, 110, 40, ${intensity * 0.32 * pulse})`);
    grad.addColorStop(1, 'rgba(255, 45, 85, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawStockLine(
    state: RenderContextState,
    pts: TrackPoint[],
    toSX: (wx: number) => number,
    toSY: (wy: number) => number
  ): void {
    const { ctx } = this;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 現價參考水平虛線
    const liveY = toSY(state.currentSample.centerY);
    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle =
      state.currentSample.trend === 'up'
        ? 'rgba(0, 255, 136, 0.34)'
        : 'rgba(255, 51, 102, 0.36)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(state.playerScreenX, liveY);
    ctx.lineTo(state.width - 66, liveY);
    ctx.stroke();
    ctx.restore();

    // 股票折線（上漲霓虹綠往右上延伸、下跌霓虹紅往右下延伸）
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const ax = toSX(a.x);
      const ay = toSY(a.y);
      const bx = toSX(b.x);
      const by = toSY(b.y);
      const isUp = b.trend === 'up';

      // 外發光層
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.strokeStyle = isUp ? GAME_CONFIG.colors.upGlow : GAME_CONFIG.colors.downGlow;
      ctx.lineWidth = 9;
      ctx.stroke();

      // 明亮核心線
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.strokeStyle = isUp ? GAME_CONFIG.colors.upMain : GAME_CONFIG.colors.downMain;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      // 白亮高光中心絲
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 在漲跌反轉拐點加上明亮小節點
    for (let i = 1; i < pts.length - 1; i++) {
      const prev = pts[i];
      const next = pts[i + 1];
      if (prev.trend !== next.trend) {
        const sx = toSX(prev.x);
        const sy = toSY(prev.y);
        ctx.fillStyle = next.trend === 'up' ? GAME_CONFIG.colors.upMain : GAME_CONFIG.colors.downMain;
        ctx.beginPath();
        ctx.arc(sx, sy, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 目前市場基準點游標
    const dotX = state.playerScreenX;
    ctx.fillStyle =
      state.currentSample.trend === 'up' ? GAME_CONFIG.colors.upMain : GAME_CONFIG.colors.downMain;
    ctx.beginPath();
    ctx.arc(dotX, liveY, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * 繪製華爾街極限難度專屬障礙物：熔斷雷射閘 + 空頭黑天鵝地雷
   */
  private drawObstacles(
    state: RenderContextState,
    toSX: (wx: number) => number,
    toSY: (wy: number) => number
  ): void {
    const { ctx } = this;
    const { width, timeSec, elapsedSec, obstacles } = state;

    ctx.save();
    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      const sx = toSX(obs.x);
      if (sx < -60 || sx > width + 60) continue;

      if (obs.kind === 'CIRCUIT_BREAKER') {
        const rect = getGateRect(obs);
        const topY = toSY(rect.top);
        const botY = toSY(rect.bottom);
        const beamH = Math.max(4, botY - topY);
        const pulse = 0.75 + 0.25 * Math.sin(timeSec * 16 + obs.id);

        // 外發光電漿霧
        ctx.save();
        ctx.shadowColor = GAME_CONFIG.colors.obstacleGateCore;
        ctx.shadowBlur = 18;
        ctx.fillStyle = `rgba(255, 46, 136, ${0.28 + pulse * 0.16})`;
        ctx.beginPath();
        ctx.roundRect(sx - obs.width * 0.68, topY, obs.width * 1.36, beamH, 8);
        ctx.fill();

        // 雷射主體光柱
        const grad = ctx.createLinearGradient(sx - obs.width * 0.5, 0, sx + obs.width * 0.5, 0);
        grad.addColorStop(0, '#c026d3');
        grad.addColorStop(0.5, '#ff2e88');
        grad.addColorStop(1, '#c026d3');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(sx - obs.width * 0.45, topY, obs.width * 0.9, beamH, 6);
        ctx.fill();

        // 中心高壓白熾電弧
        ctx.strokeStyle = 'rgba(255, 240, 248, 0.92)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        const steps = Math.max(4, Math.floor(beamH / 16));
        for (let s = 0; s <= steps; s++) {
          const py = topY + (beamH * s) / steps;
          const jitter =
            s === 0 || s === steps ? 0 : Math.sin(timeSec * 36 + obs.id * 3 + s * 2.1) * 3.2;
          if (s === 0) ctx.moveTo(sx + jitter, py);
          else ctx.lineTo(sx + jitter, py);
        }
        ctx.stroke();

        // 閘門金屬發射底座與前端發光端點
        const baseScreenY = toSY(obs.anchorY);
        const tipScreenY = obs.side === 'top' ? botY : topY;
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#ff5c9e';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(sx - obs.width * 0.78, baseScreenY - 7, obs.width * 1.56, 14, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fff0f6';
        ctx.shadowColor = '#ff2e88';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(sx, tipScreenY, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (obs.kind === 'BEAR_MINE') {
        const wy = getMineCurrentY(obs, elapsedSec);
        const sy = toSY(wy);

        // 若為巡航地雷，繪製淡虛線軌道提示移動範圍
        if (obs.patrolAmp > 0) {
          ctx.save();
          ctx.setLineDash([4, 5]);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.24)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(sx, toSY(obs.baseY - obs.patrolAmp));
          ctx.lineTo(sx, toSY(obs.baseY + obs.patrolAmp));
          ctx.stroke();
          ctx.restore();
        }

        const pulse = 0.72 + 0.28 * Math.sin(timeSec * 12 + obs.id);
        const rot = timeSec * 1.4 + obs.id;

        ctx.save();
        ctx.translate(sx, sy);

        // 外圍危險光暈
        const aura = ctx.createRadialGradient(0, 0, 3, 0, 0, obs.radius * 2.1);
        aura.addColorStop(0, `rgba(255, 59, 48, ${0.42 * pulse})`);
        aura.addColorStop(1, 'rgba(255, 59, 48, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, obs.radius * 2.1, 0, Math.PI * 2);
        ctx.fill();

        // 旋轉尖刺金屬外環
        ctx.save();
        ctx.rotate(rot);
        ctx.strokeStyle = '#ff4d6d';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        for (let k = 0; k < 8; k++) {
          const a = (Math.PI * 2 * k) / 8;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * (obs.radius - 2), Math.sin(a) * (obs.radius - 2));
          ctx.lineTo(Math.cos(a) * (obs.radius + 5.5), Math.sin(a) * (obs.radius + 5.5));
          ctx.stroke();
        }
        ctx.restore();

        // 地雷球體本體
        const bodyGrad = ctx.createRadialGradient(-4, -4, 2, 0, 0, obs.radius);
        bodyGrad.addColorStop(0, '#475569');
        bodyGrad.addColorStop(0.65, '#1e1b2e');
        bodyGrad.addColorStop(1, '#0f0a19');
        ctx.fillStyle = bodyGrad;
        ctx.strokeStyle = 'rgba(255, 77, 109, 0.85)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, obs.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 中心閃爍空頭核心紅燈
        ctx.fillStyle = pulse > 0.86 ? '#fde047' : '#ff2e63';
        ctx.shadowColor = '#ff2e63';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(0, 0, 4.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }
    ctx.restore();
  }

  /**
   * 繪製六大金融主題小道具與股息金幣
   */
  private drawPowerups(
    state: RenderContextState,
    toSX: (wx: number) => number,
    toSY: (wy: number) => number
  ): void {
    const { ctx } = this;
    const { width, timeSec, powerups } = state;

    for (let i = 0; i < powerups.length; i++) {
      const item = powerups[i];
      if (item.collected) continue;

      const sx = toSX(item.x);
      if (sx < -45 || sx > width + 45) continue;

      const bob = Math.sin(timeSec * 4.2 + item.bobPhase) * 4.5;
      const sy = toSY(item.y) + bob;
      const meta = POWERUP_META[item.kind];

      ctx.save();
      ctx.translate(sx, sy);

      if (item.kind === 'DIVIDEND') {
        // 閃耀立體股息金幣
        const spinX = 0.72 + 0.28 * Math.abs(Math.cos(timeSec * 3.8 + item.bobPhase));
        const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, item.radius * 1.9);
        aura.addColorStop(0, 'rgba(251, 191, 36, 0.45)');
        aura.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, item.radius * 1.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.scale(spinX, 1);
        const coinGrad = ctx.createRadialGradient(-3, -4, 1, 0, 0, item.radius);
        coinGrad.addColorStop(0, '#fef08a');
        coinGrad.addColorStop(0.55, '#fbbf24');
        coinGrad.addColorStop(1, '#d97706');
        ctx.fillStyle = coinGrad;
        ctx.strokeStyle = '#fffbeb';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, item.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#451a03';
        ctx.font = '900 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', 0, 0.8);
        ctx.restore();
      } else {
        // 功能型發光霓虹道具膠囊（帶旋轉光圈與底部名稱小標）
        const aura = ctx.createRadialGradient(0, 0, 3, 0, 0, item.radius * 2.1);
        aura.addColorStop(0, meta.glow);
        aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, item.radius * 2.1, 0, Math.PI * 2);
        ctx.fill();

        // 旋轉虛線能量外環
        ctx.save();
        ctx.rotate(timeSec * 2.2 + item.bobPhase);
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, item.radius + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // 深色玻璃球核 + 霓虹主色框
        ctx.fillStyle = 'rgba(8, 15, 32, 0.9)';
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 2.2;
        ctx.shadowColor = meta.color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(0, 0, item.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 中央圖示
        ctx.shadowBlur = 0;
        ctx.font = '700 15px "Noto Sans TC", "Segoe UI Emoji", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(meta.icon, 0, 0.5);

        // 底部迷你識別字樣（護盾 / 槓桿x2 / QE寬通道 / 磁鐵 / 慢動作）
        ctx.font = '800 9.5px "Noto Sans TC", sans-serif';
        ctx.fillStyle = meta.color;
        ctx.strokeStyle = 'rgba(4, 7, 16, 0.9)';
        ctx.lineWidth = 2.6;
        ctx.strokeText(meta.shortLabel, 0, item.radius + 12);
        ctx.fillText(meta.shortLabel, 0, item.radius + 12);
      }

      ctx.restore();
    }
  }

  /**
   * 繪製吃到道具／護盾免死時的發光上升飄字
   */
  private drawFloatingTexts(
    texts: readonly FloatingText[],
    toSX: (wx: number) => number,
    toSY: (wy: number) => number
  ): void {
    const { ctx } = this;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < texts.length; i++) {
      const ft = texts[i];
      const alpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      const sx = toSX(ft.x);
      const sy = toSY(ft.y);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${Math.round(14 * ft.scale)}px "Noto Sans TC", "JetBrains Mono", sans-serif`;
      ctx.strokeStyle = 'rgba(4, 7, 16, 0.92)';
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, sx, sy);

      ctx.fillStyle = ft.color;
      ctx.shadowColor = ft.color;
      ctx.shadowBlur = 10;
      ctx.fillText(ft.text, sx, sy);
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * 全螢幕 Buff 氛圍層：⚡ 槓桿衝刺紫金速度線 / 🐢 慢動作子彈時間冰藍微光
   */
  private drawBuffScreenEffects(state: RenderContextState): void {
    const { ctx } = this;
    const { width, height, timeSec, buffs } = state;

    if (buffs.turboSec > 0) {
      ctx.save();
      const lineCount = 14;
      ctx.lineCap = 'round';
      for (let i = 0; i < lineCount; i++) {
        const y = ((i * 97 + Math.floor(timeSec * 30) * 19) % height);
        const speedOffset = ((timeSec * 1500 + i * 211) % (width + 260)) - 130;
        const x = width - speedOffset;
        const len = 70 + (i % 4) * 35;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(253, 224, 71, 0.22)' : 'rgba(192, 132, 252, 0.24)';
        ctx.lineWidth = 1.6 + (i % 3) * 0.7;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + len, y);
        ctx.stroke();
      }
      ctx.restore();
    } else if (buffs.slowMoSec > 0) {
      ctx.save();
      const grad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.3,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72
      );
      grad.addColorStop(0, 'rgba(45, 212, 191, 0)');
      grad.addColorStop(1, 'rgba(45, 212, 191, 0.16)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  /**
   * 繪製多人連線遠端朋友的半透明幽靈火箭與精簡頭頂暱稱標籤
   * - 倒數期間透明度降至 0.38、平時 0.54，避免搶走本地角色焦點
   * - 當朋友飛到距離自己 < 54px 時自動再平滑淡化至 0.22，絕不遮擋本體
   */
  private drawRemotePlayers(
    state: RenderContextState,
    toSX: (wx: number) => number,
    toSY: (wy: number) => number
  ): void {
    const { ctx } = this;
    const { width, timeSec, remotePlayers, player, isDead, isCountdown } = state;
    const baseAlpha = isCountdown ? 0.38 : 0.54;

    for (let i = 0; i < remotePlayers.length; i++) {
      const rp = remotePlayers[i];
      if (!rp.alive) continue;

      const sx = toSX(rp.x);
      const sy = toSY(rp.y);
      if (sx < -120 || sx > width + 120) continue;

      // 近距離自動淡化（貼近本地玩家時主動禮讓視線）
      let alpha = baseAlpha;
      if (!isDead) {
        const dist = Math.hypot(rp.x - player.x, rp.y - player.y);
        if (dist < 54) {
          const proximityRatio = Math.max(0, dist / 54);
          alpha = 0.22 + (baseAlpha - 0.22) * proximityRatio;
        }
      }

      // 淡色專屬尾跡
      if (rp.trail.length >= 2) {
        ctx.save();
        ctx.lineCap = 'round';
        for (let j = 1; j < rp.trail.length; j++) {
          const prev = rp.trail[j - 1];
          const curr = rp.trail[j];
          const ratio = j / rp.trail.length;
          ctx.globalAlpha = ratio * alpha * 0.48;
          ctx.strokeStyle = rp.color;
          ctx.lineWidth = 1.4 + ratio * 2.6;
          ctx.beginPath();
          ctx.moveTo(toSX(prev.x), toSY(prev.y));
          ctx.lineTo(toSX(curr.x), toSY(curr.y));
          ctx.stroke();
        }
        ctx.restore();
      }

      // 半透明遠端幽靈飛行員
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sx, sy);
      ctx.rotate(rp.angle);

      if (rp.thrusting) {
        const flameLen = 15 + Math.sin(timeSec * 48 + i) * 4;
        ctx.fillStyle = rp.color;
        ctx.shadowColor = rp.color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(-17, 7);
        ctx.lineTo(-9, 7);
        ctx.lineTo(-14 - flameLen * 0.4, 9 + flameLen);
        ctx.closePath();
        ctx.fill();
      }

      // 火箭背包
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.roundRect(-18, -7, 10, 15, 3);
      ctx.fill();

      // 身體（使用該玩家代表色外框）
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-7, -3, 14, 15, 5);
      ctx.fill();
      ctx.stroke();

      // 頭盔與代表色護目鏡
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(1, -9, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rp.color;
      ctx.beginPath();
      ctx.roundRect(1, -13.5, 9.5, 8.5, 4);
      ctx.fill();
      ctx.restore();

      // 精簡半透明遠端暱稱標籤（低於本地「你」標記的視覺權重）
      ctx.save();
      ctx.globalAlpha = Math.min(0.72, alpha + 0.16);
      ctx.font = '600 10px "Noto Sans TC", "Space Grotesk", sans-serif';
      const label = rp.name;
      const textW = ctx.measureText(label).width;
      const pillW = textW + 18;
      const pillH = 18;
      const px = sx - pillW * 0.5;
      const py = sy - 37;

      ctx.fillStyle = 'rgba(8, 13, 26, 0.78)';
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(px, py, pillW, pillH, 999);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = rp.color;
      ctx.beginPath();
      ctx.arc(px + 7.5, py + pillH * 0.5, 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, px + 13.5, py + pillH * 0.5 + 0.5);
      ctx.restore();
    }
  }

  private drawPlayerTrail(
    state: RenderContextState,
    toSX: (wx: number) => number,
    toSY: (wy: number) => number
  ): void {
    const trail = state.player.trail;
    if (trail.length < 2) return;

    const { ctx } = this;
    ctx.save();
    ctx.lineCap = 'round';

    for (let i = 1; i < trail.length; i++) {
      const prev = trail[i - 1];
      const curr = trail[i];
      const ratio = i / trail.length;

      ctx.beginPath();
      ctx.moveTo(toSX(prev.x), toSY(prev.y));
      ctx.lineTo(toSX(curr.x), toSY(curr.y));

      if (curr.alphaZone) {
        ctx.strokeStyle = `rgba(251, 191, 36, ${ratio * 0.72})`;
        ctx.lineWidth = 2 + ratio * 5.5;
      } else if (curr.thrusting) {
        ctx.strokeStyle = `rgba(255, 138, 0, ${ratio * 0.6})`;
        ctx.lineWidth = 1.8 + ratio * 4.5;
      } else {
        ctx.strokeStyle = `rgba(56, 189, 248, ${ratio * 0.45})`;
        ctx.lineWidth = 1.5 + ratio * 3.2;
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawParticles(
    particles: readonly Particle[],
    toSX: (wx: number) => number,
    toSY: (wy: number) => number
  ): void {
    const { ctx } = this;
    ctx.save();

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = Math.max(0, p.life / p.maxLife);
      const sx = toSX(p.x);
      const sy = toSY(p.y);

      ctx.globalAlpha = alpha;
      if (p.glow) {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
      } else {
        ctx.shadowBlur = 0;
      }
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(0.8, p.size * (p.kind === 'smoke' ? 1 : alpha * 0.7 + 0.3)), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * 繪製揹著雙噴口火箭的霓虹飛行員角色（含護盾罩、磁鐵波環、加速尾焰與閃爍無敵保護）
   */
  private drawRocketPilot(
    state: RenderContextState,
    toSX: (wx: number) => number,
    toSY: (wy: number) => number
  ): void {
    const { ctx } = this;
    const { player, timeSec, currentSample, buffs } = state;
    const sx = toSX(player.x);
    const sy = toSY(player.y);

    // 🧲 籌碼磁鐵向內收縮電磁波環
    if (buffs.magnetSec > 0) {
      ctx.save();
      const phase = (timeSec * 1.8) % 1;
      const r = 68 * (1 - phase) + 16;
      ctx.strokeStyle = `rgba(244, 114, 182, ${(1 - Math.abs(phase - 0.5) * 2) * 0.55})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(sx, sy);

    // 破盾或加速結束後的無敵保護閃爍效果
    if (buffs.invincibleSec > 0 && buffs.turboSec <= 0) {
      ctx.globalAlpha = Math.sin(timeSec * 42) > 0 ? 1 : 0.42;
    }

    // 精準跟單黃金光環
    if (player.inAlphaZone) {
      const pulse = 1 + 0.08 * Math.sin(timeSec * 12);
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.rotate(timeSec * 2.6);
      ctx.beginPath();
      ctx.arc(0, 0, 25 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // ⚡ 槓桿無敵衝刺紫金護體光環
    if (buffs.turboSec > 0) {
      ctx.save();
      const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, 38);
      aura.addColorStop(0, 'rgba(253, 224, 71, 0.35)');
      aura.addColorStop(0.65, 'rgba(192, 132, 252, 0.25)');
      aura.addColorStop(1, 'rgba(192, 132, 252, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#fde047';
      ctx.shadowColor = '#c084fc';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 27 + Math.sin(timeSec * 24) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(player.angle);

    // 1. 火箭噴射尾焰（⚡ 槓桿衝刺時變為超長紫金超音速火舌）
    if (buffs.turboSec > 0) {
      const turboLen = 36 + Math.sin(timeSec * 65) * 9;
      const tGrad = ctx.createLinearGradient(-15, 7, -15 - turboLen, 7);
      tGrad.addColorStop(0, '#ffffff');
      tGrad.addColorStop(0.35, '#fde047');
      tGrad.addColorStop(0.7, '#c084fc');
      tGrad.addColorStop(1, 'rgba(192, 132, 252, 0)');
      ctx.save();
      ctx.fillStyle = tGrad;
      ctx.shadowColor = '#c084fc';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(-19, 1);
      ctx.lineTo(-19, 14);
      ctx.lineTo(-19 - turboLen, 7.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (player.thrusting) {
      const flameLen = 22 + Math.sin(timeSec * 55) * 7 + Math.random() * 6;
      const flameGrad = ctx.createLinearGradient(-15, 7, -15 - flameLen * 0.7, 7 + flameLen);
      flameGrad.addColorStop(0, '#ffffff');
      flameGrad.addColorStop(0.28, '#fde047');
      flameGrad.addColorStop(0.68, '#ff6b00');
      flameGrad.addColorStop(1, 'rgba(255, 30, 80, 0)');

      ctx.save();
      ctx.fillStyle = flameGrad;
      ctx.shadowColor = '#ff7b00';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(-19, 8);
      ctx.lineTo(-10, 8);
      ctx.lineTo(-15 - flameLen * 0.45, 10 + flameLen);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      // 未按時微弱待機藍色離子光
      const idleLen = 7 + Math.sin(timeSec * 12) * 2;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.beginPath();
      ctx.moveTo(-17.5, 9);
      ctx.lineTo(-12.5, 9);
      ctx.lineTo(-15, 9 + idleLen);
      ctx.closePath();
      ctx.fill();
    }

    // 2. 背後火箭背包（金屬銀紅火箭筒）
    ctx.save();
    // 火箭筒身
    const packGrad = ctx.createLinearGradient(-20, -10, -8, 10);
    packGrad.addColorStop(0, '#e2e8f0');
    packGrad.addColorStop(0.5, '#94a3b8');
    packGrad.addColorStop(1, '#475569');
    ctx.fillStyle = packGrad;
    ctx.beginPath();
    ctx.roundRect(-20, -8, 11, 17, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 火箭頂部紅翼尖錐
    ctx.fillStyle = '#ff3366';
    ctx.beginPath();
    ctx.moveTo(-20, -6);
    ctx.lineTo(-14.5, -14);
    ctx.lineTo(-9, -6);
    ctx.closePath();
    ctx.fill();

    // 火箭底部噴嘴
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(-18.5, 9);
    ctx.lineTo(-10.5, 9);
    ctx.lineTo(-9.5, 12.5);
    ctx.lineTo(-19.5, 12.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 3. 飛行員身體（深色科技飛行服）
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-8, -4, 16, 17, 6);
    ctx.fill();
    ctx.stroke();

    // 胸口發光漲跌能量核心
    ctx.fillStyle =
      currentSample.trend === 'up' ? GAME_CONFIG.colors.upMain : GAME_CONFIG.colors.downMain;
    ctx.beginPath();
    ctx.arc(2, 4, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // 雙腳（微曲飛行姿態）
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3, 12);
    ctx.lineTo(-7, 17);
    ctx.moveTo(4, 12);
    ctx.lineTo(2, 18);
    ctx.stroke();

    // 4. 太空頭盔與霓虹發光護目鏡
    ctx.save();
    ctx.fillStyle = '#f8fafc';
    ctx.shadowColor = 'rgba(56, 189, 248, 0.45)';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(1, -10, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 護目鏡面（映射市場綠/紅霓虹反光）
    const visorGrad = ctx.createLinearGradient(0, -16, 11, -5);
    if (currentSample.trend === 'up') {
      visorGrad.addColorStop(0, '#064e3b');
      visorGrad.addColorStop(0.5, '#00ff88');
      visorGrad.addColorStop(1, '#0284c7');
    } else {
      visorGrad.addColorStop(0, '#4c0519');
      visorGrad.addColorStop(0.5, '#ff3366');
      visorGrad.addColorStop(1, '#f97316');
    }
    ctx.fillStyle = visorGrad;
    ctx.beginPath();
    ctx.roundRect(1, -15, 10.5, 9.5, 4.5);
    ctx.fill();

    // 護目鏡高光條
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(6.5, -12.8, 3.2, 1.3, -0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // 🛡️ 避險護盾（免死一次）：電光青六邊形能量保護罩
    if (buffs.hasShield) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(timeSec * 0.9);
      const r = 27 + Math.sin(timeSec * 6) * 1.5;

      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.strokeStyle = '#38bdf8';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let s = 0; s < 6; s++) {
        const a = (Math.PI / 3) * s;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 起飛等待中的柔和脈衝光圈提示（單人模式）
    if (state.awaitingLaunch && state.mode === 'solo') {
      const r = 28 + Math.sin(timeSec * 5) * 4;
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 255, 136, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 多人模式專屬「秒辨識自己」系統：開局雷達鎖定準星環 + 頭頂「▼ 你在這裡 / ▼ 你」指示標
    if (state.mode === 'multi') {
      this.drawLocalPlayerMarker(sx, sy, state);
    }
  }

  private drawLocalPlayerMarker(sx: number, sy: number, state: RenderContextState): void {
    const { ctx } = this;
    const { timeSec, selfSpotlightAlpha, localPlayerColor } = state;

    // 1. 開局倒數與前 3 秒：霓虹聚光燈 + 旋轉雷達鎖定準星環
    if (selfSpotlightAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = selfSpotlightAlpha;

      // 柔和霓虹底光暈讓主角從畫面跳出來
      const spotR = 46 + Math.sin(timeSec * 7) * 4;
      const spotGrad = ctx.createRadialGradient(sx, sy, 6, sx, sy, spotR);
      spotGrad.addColorStop(0, 'rgba(0, 255, 136, 0.28)');
      spotGrad.addColorStop(0.6, 'rgba(56, 189, 248, 0.12)');
      spotGrad.addColorStop(1, 'rgba(0, 255, 136, 0)');
      ctx.fillStyle = spotGrad;
      ctx.beginPath();
      ctx.arc(sx, sy, spotR, 0, Math.PI * 2);
      ctx.fill();

      // 外圈旋轉斷弧準星環
      const ringR = 30 + Math.sin(timeSec * 8) * 3;
      ctx.translate(sx, sy);
      ctx.rotate(timeSec * 1.9);
      ctx.strokeStyle = '#00ff88';
      ctx.shadowColor = '#00ff88';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2.4;
      for (let q = 0; q < 4; q++) {
        const startA = (q * Math.PI) / 2 + 0.22;
        const endA = startA + Math.PI / 2 - 0.44;
        ctx.beginPath();
        ctx.arc(0, 0, ringR, startA, endA);
        ctx.stroke();

        // 四方向內指準星短刻度
        const tickA = (q * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(tickA) * (ringR + 5), Math.sin(tickA) * (ringR + 5));
        ctx.lineTo(Math.cos(tickA) * (ringR - 4), Math.sin(tickA) * (ringR - 4));
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. 頭頂專屬高對比標牌：開局跳動「你在這裡」 -> 巡航平滑收斂為輕巧「▼ 你」
    const isStrong = selfSpotlightAlpha > 0.18;
    const bob = isStrong ? Math.sin(timeSec * 9) * 4.5 : Math.sin(timeSec * 4) * 1.5;
    const tipY = sy - (isStrong ? 34 : 26) + bob;

    ctx.save();
    // 實心下指亮綠箭頭
    ctx.fillStyle = '#00ff88';
    ctx.shadowColor = 'rgba(0, 255, 136, 0.75)';
    ctx.shadowBlur = isStrong ? 12 : 6;
    ctx.beginPath();
    ctx.moveTo(sx, tipY);
    ctx.lineTo(sx - (isStrong ? 6.5 : 5), tipY - (isStrong ? 8 : 6));
    ctx.lineTo(sx + (isStrong ? 6.5 : 5), tipY - (isStrong ? 8 : 6));
    ctx.closePath();
    ctx.fill();

    // 膠囊標牌本體
    const label = isStrong ? '你在這裡' : '你';
    ctx.font = isStrong
      ? '900 12px "Noto Sans TC", "Space Grotesk", sans-serif'
      : '800 11px "Noto Sans TC", "Space Grotesk", sans-serif';
    const textW = ctx.measureText(label).width;
    const padX = isStrong ? 12 : 9;
    const pillW = textW + padX * 2 + (isStrong ? 10 : 0);
    const pillH = isStrong ? 23 : 19;
    const px = sx - pillW * 0.5;
    const py = tipY - (isStrong ? 8 : 6) - pillH;

    ctx.fillStyle = isStrong ? '#00ff88' : 'rgba(0, 255, 136, 0.92)';
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 999);
    ctx.fill();

    ctx.shadowBlur = 0;
    if (isStrong) {
      // 玩家在房間中的代表色識別點
      ctx.fillStyle = localPlayerColor;
      ctx.strokeStyle = '#03150d';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px + 11, py + pillH * 0.5, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#03150d';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, px + 19, py + pillH * 0.5 + 0.5);
    } else {
      ctx.fillStyle = '#03150d';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, sx, py + pillH * 0.5 + 0.5);
    }
    ctx.restore();
  }

  private drawLivePriceTag(
    state: RenderContextState,
    toSY: (wy: number) => number
  ): void {
    const { ctx } = this;
    const { width, height, currentSample } = state;
    const sy = Math.max(76, Math.min(height - 26, toSY(currentSample.centerY)));
    const tagW = 64;
    const tagH = 22;
    const x = width - tagW - 4;
    const y = sy - tagH * 0.5;
    const isUp = currentSample.trend === 'up';

    ctx.save();
    ctx.fillStyle = isUp ? '#00d974' : '#ff2e63';
    ctx.beginPath();
    ctx.roundRect(x, y, tagW, tagH, 5);
    ctx.fill();

    ctx.fillStyle = '#04100b';
    ctx.font = '800 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`$${currentSample.price.toFixed(1)}`, x + tagW * 0.5, sy + 0.5);
    ctx.restore();
  }

  private sliceVisiblePoints(
    points: readonly TrackPoint[],
    cameraX: number,
    playerScreenX: number,
    width: number
  ): TrackPoint[] {
    const minX = cameraX - playerScreenX - GAME_CONFIG.segmentDx * 3;
    const maxX = cameraX - playerScreenX + width + GAME_CONFIG.segmentDx * 3;
    const result: TrackPoint[] = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (p.x >= minX && p.x <= maxX) {
        result.push(p);
      }
    }
    return result;
  }

  private createDangerHatchPattern(): CanvasPattern | null {
    if (typeof document === 'undefined') return null;
    const tile = document.createElement('canvas');
    tile.width = 18;
    tile.height = 18;
    const tctx = tile.getContext('2d');
    if (!tctx) return null;

    tctx.strokeStyle = GAME_CONFIG.colors.dangerHatch;
    tctx.lineWidth = 2;
    tctx.beginPath();
    tctx.moveTo(-4, 18);
    tctx.lineTo(18, -4);
    tctx.moveTo(0, 22);
    tctx.lineTo(22, 0);
    tctx.stroke();

    return this.ctx.createPattern(tile, 'repeat');
  }
}
