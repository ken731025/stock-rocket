import { SoundEngine } from './audio';
import { DIFFICULTY_PRESETS, GAME_CONFIG, MARKET_EVENTS } from './config';
import { StockMarketGenerator } from './marketGenerator';
import { ParticleSystem } from './particles';
import { createInitialPlayer, evaluateTrackCollision, stepPlayerPhysics, updateAlphaCombo } from './physics';
import { GameRenderer } from './renderer';
import type {
  DifficultyId,
  GamePhase,
  HudSnapshot,
  MarketEventType,
  PlayerState,
  TrackSample,
} from './types';

const BEST_SCORE_STORAGE_KEY = 'stock_rocket_best_score_v1';

export class GameEngine {
  private renderer: GameRenderer;
  private market: StockMarketGenerator;
  private particles: ParticleSystem;
  private sound: SoundEngine;

  private phase: GamePhase = 'menu';
  private difficulty: DifficultyId = 'trader';
  private player: PlayerState = createInitialPlayer();
  private awaitingLaunch = true;

  private width = 1280;
  private height = 720;
  private cameraX = 0;
  private cameraY = 0;

  private timeSec = 0;
  private elapsedSec = 0;
  private score = 0;
  private bestScore = 0;
  private peakPrice: number = GAME_CONFIG.startPrice;
  private hitSide: 'top' | 'bottom' | null = null;
  private isNewRecord = false;
  private lastEventType: MarketEventType = 'NORMAL';

  private shakeTime = 0;
  private crashFlash = 0;
  private gameOverAtMs = 0;
  private wasThrusting = false;
  private wasInAlphaZone = false;

  // 輸入狀態（分離鍵盤與指標，避免放開其中一個中斷另一個）
  private keyThrustHeld = false;
  private pointerThrustHeld = false;

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private hudThrottleAccum = 0;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  constructor(
    private canvas: HTMLCanvasElement,
    onHudUpdate: (snapshot: HudSnapshot) => void
  ) {
    this.onHudUpdate = onHudUpdate;
    this.renderer = new GameRenderer(canvas);
    this.market = new StockMarketGenerator({ difficulty: this.difficulty });
    this.particles = new ParticleSystem();
    this.sound = new SoundEngine();
    this.bestScore = this.loadBestScore();

    this.handleResize();
    this.resetWorldToMenu();
    this.bindEvents();
    this.startLoop();
  }

  public setDifficulty(diff: DifficultyId): void {
    this.difficulty = diff;
    if (this.phase === 'menu') {
      this.resetWorldToMenu();
    }
  }

  public getDifficulty(): DifficultyId {
    return this.difficulty;
  }

  public toggleBgm(): boolean {
    const enabled = this.sound.toggleBgm();
    this.emitHudSnapshot(this.market.sampleAt(this.player.x));
    return enabled;
  }

  public toggleSfx(): boolean {
    const enabled = this.sound.toggleSfx();
    if (enabled) {
      this.sound.playUiClick();
    }
    this.emitHudSnapshot(this.market.sampleAt(this.player.x));
    return enabled;
  }

  public isBgmEnabled(): boolean {
    return this.sound.isBgmEnabled();
  }

  public isSfxEnabled(): boolean {
    return this.sound.isSfxEnabled();
  }

  public playUiClick(): void {
    this.sound.unlock();
    this.sound.playUiClick();
  }

  public startNewGame(autoLaunch = false): void {
    this.sound.unlock();
    this.phase = 'playing';
    this.awaitingLaunch = !autoLaunch;
    this.elapsedSec = 0;
    this.score = 0;
    this.peakPrice = GAME_CONFIG.startPrice;
    this.hitSide = null;
    this.isNewRecord = false;
    this.shakeTime = 0;
    this.crashFlash = 0;
    this.lastEventType = 'NORMAL';
    this.wasThrusting = false;
    this.wasInAlphaZone = false;

    this.market.reset(this.difficulty);
    this.particles.clear();
    this.player = createInitialPlayer();

    const startSample = this.market.sampleAt(0);
    this.player.y = startSample.centerY;
    this.cameraX = 0;
    this.cameraY = startSample.centerY;

    this.sound.setThrusting(false);
    this.sound.syncMusicState(this.phase, 'NORMAL', this.awaitingLaunch);
    this.emitHudSnapshot(startSample);
  }

  public returnToMenu(): void {
    this.sound.setThrusting(false);
    this.resetWorldToMenu();
  }

  public togglePause(): void {
    if (this.phase === 'playing' && !this.awaitingLaunch) {
      this.phase = 'paused';
      this.keyThrustHeld = false;
      this.pointerThrustHeld = false;
      this.wasThrusting = false;
      this.sound.setThrusting(false);
      this.sound.playPauseToggle(true);
      this.sound.syncMusicState(this.phase, this.lastEventType, false);
      this.emitHudSnapshot(this.market.sampleAt(this.player.x));
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastFrameMs = performance.now();
      this.sound.playPauseToggle(false);
      this.sound.syncMusicState(this.phase, this.lastEventType, false);
      this.emitHudSnapshot(this.market.sampleAt(this.player.x));
    }
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.sound.dispose();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
  }

  private resetWorldToMenu(): void {
    this.phase = 'menu';
    this.awaitingLaunch = true;
    this.elapsedSec = 0;
    this.score = 0;
    this.peakPrice = GAME_CONFIG.startPrice;
    this.hitSide = null;
    this.isNewRecord = false;
    this.lastEventType = 'NORMAL';
    this.keyThrustHeld = false;
    this.pointerThrustHeld = false;
    this.wasThrusting = false;
    this.wasInAlphaZone = false;

    this.market.reset(this.difficulty);
    this.particles.clear();
    this.player = createInitialPlayer();
    const s = this.market.sampleAt(0);
    this.player.y = s.centerY;
    this.cameraX = 0;
    this.cameraY = s.centerY;

    this.sound.syncMusicState('menu', 'NORMAL', true);
    this.emitHudSnapshot(s);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);

    // 畫布指標輸入（滑鼠左鍵與手機觸控按壓）
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.sound.unlock();
      if (this.phase === 'playing') {
        this.pointerThrustHeld = true;
        if (this.awaitingLaunch) {
          this.beginFlightLaunch();
        }
      }
    });

    // iOS Safari 觸控長按防誤觸選取與同步解鎖音效
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        this.sound.unlock();
        if (this.phase === 'playing') {
          e.preventDefault();
          this.pointerThrustHeld = true;
          if (this.awaitingLaunch) {
            this.beginFlightLaunch();
          }
        }
      },
      { passive: false }
    );

    const releasePointer = () => {
      this.pointerThrustHeld = false;
    };
    const releaseTouch = (e: TouchEvent) => {
      if (e.touches.length === 0) {
        this.pointerThrustHeld = false;
      }
    };
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
    window.addEventListener('touchend', releaseTouch);
    window.addEventListener('touchcancel', releasePointer);
  }

  private handleResize = (): void => {
    const size = this.renderer.resize();
    this.width = size.width;
    this.height = size.height;
  };

  private handleWindowBlur = (): void => {
    this.keyThrustHeld = false;
    this.pointerThrustHeld = false;
    this.wasThrusting = false;
    this.sound.setThrusting(false);
    if (this.phase === 'playing' && !this.awaitingLaunch) {
      this.phase = 'paused';
      this.sound.syncMusicState('paused', this.lastEventType, false);
      this.emitHudSnapshot(this.market.sampleAt(this.player.x));
    }
  };

  private beginFlightLaunch(): void {
    this.awaitingLaunch = false;
    this.wasThrusting = true;
    this.sound.playLaunch();
    this.sound.resetMusicMeasure();
    this.sound.syncMusicState('playing', 'NORMAL', false);
    this.emitHudSnapshot(this.market.sampleAt(this.player.x));
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const isThrustKey = e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW';

    if (isThrustKey) {
      e.preventDefault();
      this.sound.unlock();

      if (this.phase === 'menu') {
        if (!e.repeat) {
          this.sound.playUiClick();
          this.startNewGame(false);
        }
        return;
      }

      if (this.phase === 'gameover') {
        if (!e.repeat && performance.now() - this.gameOverAtMs >= GAME_CONFIG.restartLockoutMs) {
          this.sound.playUiClick();
          this.startNewGame(false);
        }
        return;
      }

      if (this.phase === 'playing') {
        this.keyThrustHeld = true;
        if (this.awaitingLaunch) {
          this.beginFlightLaunch();
        }
      }
      return;
    }

    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (!e.repeat && (this.phase === 'playing' || this.phase === 'paused')) {
        e.preventDefault();
        this.togglePause();
      }
      return;
    }

    if (e.code === 'KeyR') {
      if (!e.repeat && (this.phase === 'gameover' || this.phase === 'paused')) {
        e.preventDefault();
        this.sound.playUiClick();
        this.startNewGame(false);
      }
      return;
    }

    if (e.code === 'KeyB' && !e.repeat) {
      this.toggleBgm();
      return;
    }

    if (e.code === 'KeyM' && !e.repeat) {
      this.toggleSfx();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      this.keyThrustHeld = false;
    }
  };

  private startLoop(): void {
    this.lastFrameMs = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastFrameMs) / 1000;
      this.lastFrameMs = now;
      // 防止切換分頁後出現過大時間步長
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private getCurrentScrollSpeed(): number {
    const preset = DIFFICULTY_PRESETS[this.difficulty];
    return Math.min(
      preset.maxScrollSpeed,
      preset.baseScrollSpeed + this.elapsedSec * preset.speedRampPerSec
    );
  }

  private update(dt: number): void {
    this.timeSec += dt;

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }
    if (this.crashFlash > 0) {
      this.crashFlash = Math.max(0, this.crashFlash - dt * 2.2);
    }

    // 選單背景動態巡航展示：讓開始畫面背後就有即時流動的股市光帶
    if (this.phase === 'menu') {
      const demoSpeed = 140;
      this.cameraX += demoSpeed * dt;
      this.market.ensureGeneratedAhead(this.cameraX + this.width + 600, demoSpeed, 0);
      this.market.pruneBehind(this.cameraX - this.width);

      const sample = this.market.sampleAt(this.cameraX);
      this.player.x = this.cameraX;
      this.player.y = sample.centerY + Math.sin(this.timeSec * 3.2) * 14;
      this.player.angle = Math.atan2(sample.slope, 1) * 0.5;
      this.player.thrusting = sample.trend === 'up';
      if (this.player.thrusting) {
        this.particles.emitRocketThrust(this.player.x, this.player.y, this.player.angle);
      }
      this.particles.update(dt);

      const lookSample = this.market.sampleAt(this.cameraX + GAME_CONFIG.cameraLookAheadPx);
      this.cameraY += (lookSample.centerY - this.cameraY) * Math.min(1, dt * 4);
      return;
    }

    if (this.phase === 'paused') {
      return;
    }

    if (this.phase === 'gameover') {
      this.particles.update(dt);
      return;
    }

    // 遊戲中，尚未按下第一次空白鍵：角色平穩懸浮於跑道起點等待起飛
    if (this.awaitingLaunch) {
      const startSample = this.market.sampleAt(this.player.x);
      this.player.y = startSample.centerY + Math.sin(this.timeSec * 4.5) * 6;
      this.player.angle = Math.sin(this.timeSec * 4.5) * 0.05;
      this.player.thrusting = false;
      this.cameraX = this.player.x;
      this.cameraY += (startSample.centerY - this.cameraY) * Math.min(1, dt * 6);
      this.particles.update(dt);
      return;
    }

    // 正式飛行物理更新
    const scrollSpeed = this.getCurrentScrollSpeed();
    const isThrusting = this.keyThrustHeld || this.pointerThrustHeld;

    this.elapsedSec += dt;
    stepPlayerPhysics(this.player, isThrusting, scrollSpeed, dt);

    // 往右預先生成通道並回收左側舊節點
    this.market.ensureGeneratedAhead(
      this.player.x + this.width + 720,
      scrollSpeed,
      this.elapsedSec
    );
    this.market.pruneBehind(this.player.x - this.width);

    const sample = this.market.sampleAt(this.player.x);
    this.peakPrice = Math.max(this.peakPrice, sample.price);

    // 偵測新市場事件切換（播放專屬快訊音並即時切換動態配樂風格）
    if (sample.eventType !== this.lastEventType) {
      this.lastEventType = sample.eventType;
      this.sound.playEventAlert(sample.eventType);
      this.sound.syncMusicState('playing', sample.eventType, false);
    }

    // 碰撞與危險評估
    const collision = evaluateTrackCollision(this.player, sample);
    this.player.dangerTop = collision.dangerTop;
    this.player.dangerBottom = collision.dangerBottom;

    if (collision.collided) {
      this.triggerGameOver(collision.hitSide, sample);
      return;
    }

    // 近邊危險雷達警示音
    const maxDanger = Math.max(collision.dangerTop, collision.dangerBottom);
    this.sound.updateDangerProximity(maxDanger, dt);

    // 精準跟單進入與倍率升降音效
    if (collision.inAlphaZone && !this.wasInAlphaZone) {
      this.sound.playAlphaEnter();
    }
    this.wasInAlphaZone = collision.inAlphaZone;

    const prevCombo = this.player.combo;
    const leveledUp = updateAlphaCombo(this.player, collision.inAlphaZone, dt);
    if (leveledUp) {
      this.sound.playComboUp(this.player.combo);
    } else if (this.player.combo < prevCombo) {
      this.sound.playComboDrop();
    }

    // 得分計算：隨飛行距離 × 難度係數 × 跟單倍率 × 事件獎勵
    const preset = DIFFICULTY_PRESETS[this.difficulty];
    const eventBonus = MARKET_EVENTS[sample.eventType].scoreBonus;
    const basePointsPerSec = 18;
    this.score += basePointsPerSec * preset.scoreMultiplier * this.player.combo * eventBonus * dt;

    // 記錄尾跡節點
    this.player.trail.push({
      x: this.player.x,
      y: this.player.y,
      thrusting: isThrusting,
      alphaZone: collision.inAlphaZone,
      trend: sample.trend,
    });
    if (this.player.trail.length > GAME_CONFIG.maxTrailLength) {
      this.player.trail.shift();
    }

    // 火箭點火衝擊音、持續噴射與粒子發射
    if (isThrusting && !this.wasThrusting) {
      this.sound.playThrustIgnite();
    }
    this.wasThrusting = isThrusting;

    const climbIntensity = Math.max(
      0,
      Math.min(1, (-this.player.vy + 120) / (GAME_CONFIG.maxUpSpeed + 120))
    );
    this.sound.setThrusting(isThrusting, climbIntensity);
    if (isThrusting) {
      this.particles.emitRocketThrust(this.player.x, this.player.y, this.player.angle);
    }
    if (collision.inAlphaZone) {
      this.particles.emitAlphaSpark(this.player.x, this.player.y);
    }
    this.particles.update(dt);

    // 平滑攝影機跟隨前方一點的股價中心，確保漲跌都能延續且視野清晰
    this.cameraX = this.player.x;
    const lookSample = this.market.sampleAt(this.player.x + GAME_CONFIG.cameraLookAheadPx);
    const targetCamY = lookSample.centerY * 0.78 + this.player.y * 0.22;
    this.cameraY += (targetCamY - this.cameraY) * Math.min(1, dt * GAME_CONFIG.cameraLerpRate);

    // 約 20Hz 節流更新 DOM HUD，避免每幀重繪 DOM 影響效能
    this.hudThrottleAccum += dt;
    if (this.hudThrottleAccum >= 0.05) {
      this.hudThrottleAccum = 0;
      this.emitHudSnapshot(sample);
    }
  }

  private triggerGameOver(hitSide: 'top' | 'bottom' | null, sample: TrackSample): void {
    this.phase = 'gameover';
    this.hitSide = hitSide;
    this.keyThrustHeld = false;
    this.pointerThrustHeld = false;
    this.wasThrusting = false;
    this.gameOverAtMs = performance.now();

    this.shakeTime = 0.42;
    this.crashFlash = 1.0;

    this.sound.playCrash();
    this.sound.syncMusicState('gameover', sample.eventType, false);
    this.particles.emitCrashExplosion(this.player.x, this.player.y);

    const finalScore = Math.floor(this.score);
    if (finalScore > this.bestScore) {
      this.bestScore = finalScore;
      this.isNewRecord = true;
      this.saveBestScore(this.bestScore);
      if (finalScore > 0) {
        this.sound.playNewRecord();
      }
    }

    this.emitHudSnapshot(sample);
  }

  private render(): void {
    const playerScreenX = Math.round(this.width * GAME_CONFIG.playerScreenXRatio);
    const sample = this.market.sampleAt(this.player.x);

    this.renderer.render({
      width: this.width,
      height: this.height,
      timeSec: this.timeSec,
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      playerScreenX,
      points: this.market.getPoints(),
      player: this.player,
      currentSample: sample,
      particles: this.particles.particles,
      shakeTime: this.shakeTime,
      crashFlash: this.crashFlash,
      isDead: this.phase === 'gameover',
      awaitingLaunch: this.phase === 'playing' && this.awaitingLaunch,
    });
  }

  private emitHudSnapshot(sample: TrackSample): void {
    const changePct =
      ((sample.price - GAME_CONFIG.startPrice) / GAME_CONFIG.startPrice) * 100;

    this.onHudUpdate({
      phase: this.phase,
      awaitingLaunch: this.phase === 'playing' && this.awaitingLaunch,
      price: sample.price,
      changePct,
      trend: sample.trend,
      score: Math.floor(this.score),
      bestScore: Math.max(this.bestScore, Math.floor(this.score)),
      combo: this.player.combo,
      comboCharge: this.player.comboCharge,
      inAlphaZone: this.player.inAlphaZone,
      elapsedSec: this.elapsedSec,
      eventType: sample.eventType,
      peakPrice: this.peakPrice,
      maxCombo: this.player.maxCombo,
      hitSide: this.hitSide,
      isNewRecord: this.isNewRecord,
      bgmEnabled: this.sound.isBgmEnabled(),
      sfxEnabled: this.sound.isSfxEnabled(),
    });
  }

  private loadBestScore(): number {
    try {
      const saved = localStorage.getItem(BEST_SCORE_STORAGE_KEY);
      const parsed = saved ? parseInt(saved, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  private saveBestScore(value: number): void {
    try {
      localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(value));
    } catch {
      // 忽略私密瀏覽模式下的儲存限制
    }
  }
}
