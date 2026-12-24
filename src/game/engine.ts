import { SoundEngine } from './audio';
import { DIFFICULTY_PRESETS, GAME_CONFIG, MARKET_EVENTS, formatHitCauseReason } from './config';
import { LeaderboardStore } from './leaderboard';
import { StockMarketGenerator } from './marketGenerator';
import { MultiplayerManager, type PlayerNetState } from './multiplayer';
import { ObstacleGenerator } from './obstacles';
import { ParticleSystem } from './particles';
import {
  createInitialPlayer,
  evaluateObstacleCollision,
  evaluateTrackCollision,
  getMultiplayerSpawnOffsetY,
  stepPlayerPhysics,
  updateAlphaCombo,
} from './physics';
import { generateRandomSeed } from './prng';
import { GameRenderer } from './renderer';
import type {
  DifficultyId,
  GameMode,
  GamePhase,
  HitCause,
  HudSnapshot,
  MarketEventType,
  PlayerState,
  RemotePlayerState,
  RoomMember,
  RoomSnapshot,
  ScoreRecord,
  TrackSample,
} from './types';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRoomUpdate: (snapshot: RoomSnapshot) => void;
  onRecordsChange?: () => void;
}

export class GameEngine {
  private renderer: GameRenderer;
  private market: StockMarketGenerator;
  private obstacles: ObstacleGenerator;
  private particles: ParticleSystem;
  private sound: SoundEngine;
  private leaderboard: LeaderboardStore;
  private multiplayer: MultiplayerManager;

  private phase: GamePhase = 'menu';
  private mode: GameMode = 'solo';
  private difficulty: DifficultyId = 'trader';
  private player: PlayerState = createInitialPlayer();
  private playerName = '交易員';

  private awaitingLaunch = true;
  private localAlive = true;
  private countdownRemainSec = 0;
  private lastCountdownInt = 0;

  // 多人遠端玩家與觀戰資訊
  private remotePlayers: Map<string, RemotePlayerState> = new Map();
  private netSyncAccumMs = 0;
  private spectatingName: string | null = null;
  private finalStandings: RoomMember[] = [];
  private spawnBaseY = 0;
  private localPlayerColor = '#00ff88';

  private width = 1280;
  private height = 720;
  private cameraX = 0;
  private cameraY = 0;

  private timeSec = 0;
  private elapsedSec = 0;
  private score = 0;
  private bestScore = 0;
  private peakPrice: number = GAME_CONFIG.startPrice;
  private hitCause: HitCause = null;
  private hitReason = '';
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
  private callbacks: EngineCallbacks;

  constructor(
    private canvas: HTMLCanvasElement,
    callbacks: EngineCallbacks
  ) {
    this.callbacks = callbacks;
    this.renderer = new GameRenderer(canvas);
    this.market = new StockMarketGenerator({ difficulty: this.difficulty });
    this.obstacles = new ObstacleGenerator();
    this.particles = new ParticleSystem();
    this.sound = new SoundEngine();
    this.leaderboard = new LeaderboardStore();
    this.bestScore = this.leaderboard.getBestScore();
    this.playerName = this.leaderboard.getSavedPlayerName();

    this.multiplayer = new MultiplayerManager({
      onRoomUpdate: (snap) => {
        this.callbacks.onRoomUpdate(snap);
      },
      onMatchStart: ({ seed, difficulty, countdownMs }) => {
        this.startMultiplayerMatch(seed, difficulty, countdownMs);
      },
      onRemoteState: (st) => {
        this.applyRemoteState(st);
      },
      onRemoteCrash: (payload) => {
        this.handleRemoteCrash(payload);
      },
      onAllFinished: (standings) => {
        this.handleMultiplayerAllFinished(standings);
      },
    });

    this.handleResize();
    this.resetWorldToMenu();
    this.bindEvents();
    this.startLoop();
  }

  // ==================== 公開控制 API ====================

  public setDifficulty(diff: DifficultyId): void {
    this.difficulty = diff;
    if (this.multiplayer.isInRoom() && this.multiplayer.getIsHost()) {
      this.multiplayer.setRoomDifficulty(diff);
    }
    if (this.phase === 'menu') {
      this.resetWorldToMenu();
    }
  }

  public getDifficulty(): DifficultyId {
    return this.difficulty;
  }

  public getPlayerName(): string {
    return this.playerName;
  }

  public setPlayerName(name: string): string {
    this.playerName = this.leaderboard.savePlayerName(name);
    return this.playerName;
  }

  public getLeaderboardRecords(filter: DifficultyId | 'all' = 'all'): ScoreRecord[] {
    return this.leaderboard.getRecords(filter);
  }

  public clearLeaderboard(): void {
    this.leaderboard.clearAll();
    this.bestScore = 0;
    this.callbacks.onRecordsChange?.();
    this.emitHudSnapshot(this.market.sampleAt(this.player.x));
  }

  public createMultiplayerRoom(name: string): void {
    this.sound.unlock();
    const cleanName = this.setPlayerName(name);
    this.multiplayer.createRoom(cleanName, this.difficulty);
  }

  public joinMultiplayerRoom(code: string, name: string): void {
    this.sound.unlock();
    const cleanName = this.setPlayerName(name);
    this.multiplayer.joinRoom(code, cleanName);
  }

  public startMultiplayerFromHost(): void {
    this.sound.unlock();
    this.multiplayer.hostStartMatch();
  }

  public leaveMultiplayerRoom(): void {
    this.multiplayer.leaveRoom(true);
    this.mode = 'solo';
    this.remotePlayers.clear();
    this.finalStandings = [];
    this.spectatingName = null;
    if (this.phase !== 'menu') {
      this.resetWorldToMenu();
    }
  }

  public getRoomSnapshot(): RoomSnapshot {
    return this.multiplayer.getSnapshot();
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

  /**
   * 開始單人對局
   */
  public startNewGame(autoLaunch = false): void {
    this.sound.unlock();
    if (this.multiplayer.isInRoom()) {
      this.multiplayer.leaveRoom(true);
    }
    this.mode = 'solo';
    this.remotePlayers.clear();
    this.finalStandings = [];
    this.spectatingName = null;
    this.countdownRemainSec = 0;
    this.lastCountdownInt = 0;

    const seed = generateRandomSeed();
    this.setupMatchWorld(this.difficulty, seed, !autoLaunch);
  }

  /**
   * 多人對局同步啟動（由房主廣播 seed 與倒數）
   */
  private startMultiplayerMatch(
    seed: number,
    difficulty: DifficultyId,
    countdownMs: number
  ): void {
    this.sound.unlock();
    this.mode = 'multi';
    this.difficulty = difficulty;
    this.finalStandings = [];
    this.spectatingName = null;
    this.remotePlayers = this.multiplayer.createInitialRemotePlayers();
    this.netSyncAccumMs = 0;

    this.setupMatchWorld(difficulty, seed, false);
    this.countdownRemainSec = Math.max(0, countdownMs / 1000);
    this.lastCountdownInt = Math.ceil(this.countdownRemainSec);
    if (this.lastCountdownInt > 0) {
      this.sound.playCountdownTick(false);
    }
    this.sound.syncMusicState('playing', 'NORMAL', true);
    this.emitHudSnapshot(this.market.sampleAt(0));
  }

  private setupMatchWorld(
    difficulty: DifficultyId,
    seed: number,
    awaitingLaunch: boolean
  ): void {
    this.phase = 'playing';
    this.awaitingLaunch = awaitingLaunch;
    this.localAlive = true;
    this.elapsedSec = 0;
    this.score = 0;
    this.peakPrice = GAME_CONFIG.startPrice;
    this.hitCause = null;
    this.hitReason = '';
    this.isNewRecord = false;
    this.shakeTime = 0;
    this.crashFlash = 0;
    this.lastEventType = 'NORMAL';
    this.wasThrusting = false;
    this.wasInAlphaZone = false;
    this.keyThrustHeld = false;
    this.pointerThrustHeld = false;

    this.market.reset(difficulty, seed);
    this.obstacles.reset(difficulty, seed);
    this.obstacles.ensureGeneratedAhead(2200, this.market, 0);
    this.particles.clear();
    this.player = createInitialPlayer();

    const startSample = this.market.sampleAt(0);
    this.spawnBaseY = startSample.centerY;
    this.localPlayerColor = '#00ff88';

    // 多人模式：依房間成員順序進行垂直錯位起飛編隊，徹底消除開局重疊
    if (this.mode === 'multi') {
      const members = this.multiplayer.getMembers();
      const selfId = this.multiplayer.getSelfId();
      const total = members.length;

      members.forEach((m, idx) => {
        const offsetY = getMultiplayerSpawnOffsetY(idx, total, startSample.halfWidth);
        const startY = startSample.centerY + offsetY;
        if (m.id === selfId) {
          this.spawnBaseY = startY;
          this.localPlayerColor = m.color;
        } else {
          const rp = this.remotePlayers.get(m.id);
          if (rp) {
            rp.x = 0;
            rp.y = startY;
            rp.targetX = 0;
            rp.targetY = startY;
          }
        }
      });
    }

    this.player.y = this.spawnBaseY;
    this.cameraX = 0;
    this.cameraY = startSample.centerY;

    this.sound.setThrusting(false);
    this.sound.syncMusicState(this.phase, 'NORMAL', awaitingLaunch);
    this.emitHudSnapshot(startSample);
  }

  public returnToMenu(): void {
    this.sound.setThrusting(false);
    if (this.multiplayer.isInRoom()) {
      this.multiplayer.leaveRoom(true);
    }
    this.mode = 'solo';
    this.remotePlayers.clear();
    this.finalStandings = [];
    this.spectatingName = null;
    this.resetWorldToMenu();
  }

  public togglePause(): void {
    // 多人即時對戰中禁止暫停，避免與朋友脫節
    if (this.mode === 'multi') return;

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
    this.multiplayer.leaveRoom(false);
    this.sound.dispose();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
  }

  // ==================== 內部狀態與事件綁定 ====================

  private resetWorldToMenu(): void {
    this.phase = 'menu';
    this.awaitingLaunch = true;
    this.localAlive = true;
    this.countdownRemainSec = 0;
    this.elapsedSec = 0;
    this.score = 0;
    this.peakPrice = GAME_CONFIG.startPrice;
    this.hitCause = null;
    this.hitReason = '';
    this.isNewRecord = false;
    this.lastEventType = 'NORMAL';
    this.keyThrustHeld = false;
    this.pointerThrustHeld = false;
    this.wasThrusting = false;
    this.wasInAlphaZone = false;

    const demoSeed = generateRandomSeed();
    this.market.reset(this.difficulty, demoSeed);
    this.obstacles.reset(this.difficulty, demoSeed);
    this.obstacles.ensureGeneratedAhead(2200, this.market, 0);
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

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.sound.unlock();
      if (this.phase === 'playing' && this.localAlive && this.countdownRemainSec <= 0) {
        this.pointerThrustHeld = true;
        if (this.awaitingLaunch) {
          this.beginFlightLaunch();
        }
      }
    });

    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        this.sound.unlock();
        if (this.phase === 'playing' && this.localAlive && this.countdownRemainSec <= 0) {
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
    if (this.mode === 'solo' && this.phase === 'playing' && !this.awaitingLaunch) {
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

  private isTypingInInput(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    // 若使用者正在大廳輸入暱稱或房號，絕不攔截空白鍵或字母快捷鍵
    if (this.isTypingInInput(e.target)) return;

    const isThrustKey = e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW';

    if (isThrustKey) {
      e.preventDefault();
      this.sound.unlock();

      if (this.phase === 'menu') {
        // 若正在開著多人大廳或排行榜彈窗，不直接按 Space 誤觸單人開始
        const lobbyOpen = !document.getElementById('overlay-lobby')?.classList.contains('hidden');
        const lbOpen = !document.getElementById('overlay-leaderboard')?.classList.contains('hidden');
        if (!e.repeat && !lobbyOpen && !lbOpen) {
          this.sound.playUiClick();
          this.startNewGame(false);
        }
        return;
      }

      if (this.phase === 'gameover') {
        if (!e.repeat && performance.now() - this.gameOverAtMs >= GAME_CONFIG.restartLockoutMs) {
          if (this.mode === 'solo') {
            this.sound.playUiClick();
            this.startNewGame(false);
          } else if (this.multiplayer.getIsHost()) {
            this.sound.playUiClick();
            this.startMultiplayerFromHost();
          }
        }
        return;
      }

      if (this.phase === 'playing' && this.localAlive && this.countdownRemainSec <= 0) {
        this.keyThrustHeld = true;
        if (this.awaitingLaunch) {
          this.beginFlightLaunch();
        }
      }
      return;
    }

    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (!e.repeat && this.mode === 'solo' && (this.phase === 'playing' || this.phase === 'paused')) {
        e.preventDefault();
        this.togglePause();
      }
      return;
    }

    if (e.code === 'KeyR') {
      if (!e.repeat && this.mode === 'solo' && (this.phase === 'gameover' || this.phase === 'paused')) {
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

  // ==================== 多人狀態同步回呼 ====================

  private applyRemoteState(st: PlayerNetState): void {
    let rp = this.remotePlayers.get(st.id);
    if (!rp) {
      const member = this.multiplayer.getMembers().find((m) => m.id === st.id);
      rp = {
        id: st.id,
        name: member?.name ?? '對手',
        color: member?.color ?? '#38bdf8',
        x: st.x,
        y: st.y,
        targetX: st.x,
        targetY: st.y,
        vy: st.vy,
        angle: st.angle,
        targetAngle: st.angle,
        thrusting: st.thrusting,
        alive: st.alive,
        score: st.score,
        elapsedSec: st.elapsedSec,
        hitReason: st.hitReason,
        trail: [],
      };
      this.remotePlayers.set(st.id, rp);
    } else {
      rp.targetX = st.x;
      rp.targetY = st.y;
      rp.vy = st.vy;
      rp.targetAngle = st.angle;
      rp.thrusting = st.thrusting;
      rp.alive = st.alive;
      rp.score = st.score;
      rp.elapsedSec = st.elapsedSec;
      rp.hitReason = st.hitReason;
    }
  }

  private handleRemoteCrash(payload: {
    id: string;
    name: string;
    x: number;
    y: number;
    score: number;
    elapsedSec: number;
    hitReason: string;
  }): void {
    const rp = this.remotePlayers.get(payload.id);
    if (rp) {
      rp.alive = false;
      rp.score = payload.score;
      rp.elapsedSec = payload.elapsedSec;
      rp.hitReason = payload.hitReason;
      this.particles.emitCrashExplosion(payload.x || rp.x, payload.y || rp.y);
    }
    this.emitHudSnapshot(this.market.sampleAt(this.cameraX));
  }

  private handleMultiplayerAllFinished(standings: RoomMember[]): void {
    this.finalStandings = standings;
    this.phase = 'gameover';
    this.spectatingName = null;
    this.gameOverAtMs = performance.now();
    this.sound.setThrusting(false);
    this.sound.syncMusicState('gameover', this.lastEventType, false);
    this.emitHudSnapshot(this.market.sampleAt(this.cameraX));
  }

  // ==================== 主迴圈 ====================

  private startLoop(): void {
    this.lastFrameMs = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastFrameMs) / 1000;
      this.lastFrameMs = now;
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

    // 選單背景動態巡航展示
    if (this.phase === 'menu') {
      const demoSpeed = 140;
      this.cameraX += demoSpeed * dt;
      this.market.ensureGeneratedAhead(this.cameraX + this.width + 600, demoSpeed, 0);
      this.market.pruneBehind(this.cameraX - this.width);
      this.obstacles.ensureGeneratedAhead(this.cameraX + this.width + 600, this.market, 0);
      this.obstacles.pruneBehind(this.cameraX - this.width);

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

    // 多人同步 3-2-1 倒數階段
    if (this.countdownRemainSec > 0) {
      this.countdownRemainSec = Math.max(0, this.countdownRemainSec - dt);
      const nextInt = Math.ceil(this.countdownRemainSec);
      if (nextInt < this.lastCountdownInt && nextInt > 0) {
        this.lastCountdownInt = nextInt;
        this.sound.playCountdownTick(false);
        this.emitHudSnapshot(this.market.sampleAt(this.player.x));
      } else if (this.countdownRemainSec <= 0) {
        this.lastCountdownInt = 0;
        this.sound.playCountdownTick(true);
        this.sound.playLaunch();
        this.sound.resetMusicMeasure();
        this.sound.syncMusicState('playing', 'NORMAL', false);
        this.emitHudSnapshot(this.market.sampleAt(this.player.x));
      }

      const startSample = this.market.sampleAt(this.player.x);
      // 倒數時在各自的錯位編隊高度微幅懸浮，讓每個人一眼鎖定自己
      this.player.y = this.spawnBaseY + Math.sin(this.timeSec * 5) * 4;
      this.cameraX = this.player.x;
      this.cameraY = startSample.centerY;
      this.particles.update(dt);
      return;
    }

    // 單人起飛等待中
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

    // 更新遠端玩家插值平滑
    this.updateRemotePlayersInterpolation(dt);

    // 若處於多人觀戰模式（自己已爆倉但朋友還在飛）
    if (this.mode === 'multi' && !this.localAlive) {
      this.elapsedSec += dt;
      this.particles.update(dt);

      const leader = this.findLeadingAliveRemote();
      if (leader) {
        this.spectatingName = leader.name;
        const speed = this.getCurrentScrollSpeed();
        this.market.ensureGeneratedAhead(leader.x + this.width + 720, speed, this.elapsedSec);
        this.market.pruneBehind(leader.x - this.width);
        this.obstacles.ensureGeneratedAhead(leader.x + this.width + 720, this.market, this.elapsedSec);
        this.obstacles.pruneBehind(leader.x - this.width);

        this.cameraX += (leader.x - this.cameraX) * Math.min(1, dt * 8);
        const lookSample = this.market.sampleAt(this.cameraX + GAME_CONFIG.cameraLookAheadPx);
        this.cameraY += (lookSample.centerY - this.cameraY) * Math.min(1, dt * 5);
      }

      this.hudThrottleAccum += dt;
      if (this.hudThrottleAccum >= 0.08) {
        this.hudThrottleAccum = 0;
        this.emitHudSnapshot(this.market.sampleAt(this.cameraX));
      }
      return;
    }

    // 本地玩家正式飛行物理更新
    const scrollSpeed = this.getCurrentScrollSpeed();
    const isThrusting = this.keyThrustHeld || this.pointerThrustHeld;

    this.elapsedSec += dt;
    stepPlayerPhysics(this.player, isThrusting, scrollSpeed, dt);

    // 往右預先生成股票通道與華爾街障礙物
    this.market.ensureGeneratedAhead(
      this.player.x + this.width + 720,
      scrollSpeed,
      this.elapsedSec
    );
    this.market.pruneBehind(this.player.x - this.width);

    this.obstacles.ensureGeneratedAhead(
      this.player.x + this.width + 720,
      this.market,
      this.elapsedSec
    );
    this.obstacles.pruneBehind(this.player.x - this.width);

    const sample = this.market.sampleAt(this.player.x);
    this.peakPrice = Math.max(this.peakPrice, sample.price);

    // 偵測市場事件切換
    if (sample.eventType !== this.lastEventType) {
      this.lastEventType = sample.eventType;
      this.sound.playEventAlert(sample.eventType);
      this.sound.syncMusicState('playing', sample.eventType, false);
    }

    // 通道上下邊緣碰撞檢測
    const collision = evaluateTrackCollision(this.player, sample);
    this.player.dangerTop = collision.dangerTop;
    this.player.dangerBottom = collision.dangerBottom;

    if (collision.collided) {
      this.triggerLocalCrash(collision.hitCause, sample);
      return;
    }

    // 華爾街極限障礙物碰撞檢測
    if (this.obstacles.isEnabled()) {
      const obsHit = evaluateObstacleCollision(
        this.player,
        this.obstacles.getObstacles(),
        this.elapsedSec
      );
      if (obsHit) {
        this.triggerLocalCrash(obsHit, sample);
        return;
      }
    }

    // 近邊危險雷達警示音
    const maxDanger = Math.max(collision.dangerTop, collision.dangerBottom);
    this.sound.updateDangerProximity(maxDanger, dt);

    // 精準跟單倍率與音效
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

    // 得分計算
    const preset = DIFFICULTY_PRESETS[this.difficulty];
    const eventBonus = MARKET_EVENTS[sample.eventType].scoreBonus;
    const basePointsPerSec = 18;
    this.score += basePointsPerSec * preset.scoreMultiplier * this.player.combo * eventBonus * dt;

    // 尾跡記錄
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

    // 火箭音效與粒子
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

    // 多人模式 20Hz 節流廣播自身狀態
    if (this.mode === 'multi') {
      this.netSyncAccumMs += dt * 1000;
      if (this.netSyncAccumMs >= GAME_CONFIG.multiSyncIntervalMs) {
        this.netSyncAccumMs = 0;
        this.multiplayer.sendLocalState({
          x: this.player.x,
          y: this.player.y,
          vy: this.player.vy,
          angle: this.player.angle,
          thrusting: isThrusting,
          score: Math.floor(this.score),
          elapsedSec: this.elapsedSec,
          alive: true,
          hitReason: '',
        });
      }
    }

    // 平滑攝影機跟隨
    this.cameraX = this.player.x;
    const lookSample = this.market.sampleAt(this.player.x + GAME_CONFIG.cameraLookAheadPx);
    const targetCamY = lookSample.centerY * 0.78 + this.player.y * 0.22;
    this.cameraY += (targetCamY - this.cameraY) * Math.min(1, dt * GAME_CONFIG.cameraLerpRate);

    this.hudThrottleAccum += dt;
    if (this.hudThrottleAccum >= 0.05) {
      this.hudThrottleAccum = 0;
      this.emitHudSnapshot(sample);
    }
  }

  private updateRemotePlayersInterpolation(dt: number): void {
    const smooth = Math.min(1, dt * 16);
    this.remotePlayers.forEach((rp) => {
      if (!rp.alive) return;
      rp.x += (rp.targetX - rp.x) * smooth;
      rp.y += (rp.targetY - rp.y) * smooth;
      rp.angle += (rp.targetAngle - rp.angle) * smooth;
      rp.trail.push({ x: rp.x, y: rp.y });
      if (rp.trail.length > 22) {
        rp.trail.shift();
      }
    });
  }

  private findLeadingAliveRemote(): RemotePlayerState | null {
    let best: RemotePlayerState | null = null;
    this.remotePlayers.forEach((rp) => {
      if (!rp.alive) return;
      if (!best || rp.score > best.score) {
        best = rp;
      }
    });
    return best;
  }

  private triggerLocalCrash(cause: HitCause, sample: TrackSample): void {
    this.localAlive = false;
    this.hitCause = cause;
    this.hitReason = formatHitCauseReason(cause);
    this.keyThrustHeld = false;
    this.pointerThrustHeld = false;
    this.wasThrusting = false;
    this.shakeTime = 0.42;
    this.crashFlash = 1.0;

    this.sound.playCrash();
    this.particles.emitCrashExplosion(this.player.x, this.player.y);

    // 寫入含精確日期時間的歷史高分紀錄榜
    const finalScore = Math.floor(this.score);
    const saveResult = this.leaderboard.addRecord({
      score: finalScore,
      difficulty: this.difficulty,
      mode: this.mode,
      playerName: this.playerName,
      peakPrice: this.peakPrice,
      finalPrice: sample.price,
      maxCombo: this.player.maxCombo,
      elapsedSec: this.elapsedSec,
      hitReason: this.hitReason,
    });

    this.bestScore = this.leaderboard.getBestScore();
    this.isNewRecord = saveResult.isNewBest;
    if (this.isNewRecord && finalScore > 0) {
      this.sound.playNewRecord();
    }
    this.callbacks.onRecordsChange?.();

    if (this.mode === 'multi') {
      this.multiplayer.sendLocalCrash({
        score: finalScore,
        elapsedSec: this.elapsedSec,
        hitReason: this.hitReason,
        x: this.player.x,
        y: this.player.y,
      });

      const leader = this.findLeadingAliveRemote();
      if (leader) {
        // 還有朋友活著 -> 進入觀戰模式，等全員結束再跳出頒獎台
        this.spectatingName = leader.name;
        this.emitHudSnapshot(sample);
        return;
      }
      // 否則自己就是最後一位 -> 若 onAllFinished 尚未立即觸發則直接呈現結算
      this.finalStandings = this.buildLiveStandings();
    }

    this.phase = 'gameover';
    this.gameOverAtMs = performance.now();
    this.sound.syncMusicState('gameover', sample.eventType, false);
    this.emitHudSnapshot(sample);
  }

  private buildLiveStandings(): RoomMember[] {
    if (this.mode !== 'multi') return [];
    if (this.phase === 'gameover' && this.finalStandings.length > 0) {
      return this.finalStandings;
    }
    const members = this.multiplayer.getMembers();
    const selfId = this.multiplayer.getSelfId();
    const enriched = members.map((m) =>
      m.id === selfId
        ? {
            ...m,
            alive: this.localAlive,
            score: Math.floor(this.score),
            elapsedSec: this.elapsedSec,
            hitReason: this.hitReason,
          }
        : m
    );
    return enriched.sort((a, b) => {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      if (b.score !== a.score) return b.score - a.score;
      return b.elapsedSec - a.elapsedSec;
    });
  }

  private render(): void {
    const playerScreenX = Math.round(this.width * GAME_CONFIG.playerScreenXRatio);
    const sample = this.market.sampleAt(this.cameraX);

    // 多人模式開局聚焦強度：倒數全程與起飛後 2.2 秒滿亮，2.2~3.2 秒平滑淡出
    let selfSpotlightAlpha = 0;
    if (this.mode === 'multi' && this.phase === 'playing' && this.localAlive) {
      if (this.countdownRemainSec > 0 || this.elapsedSec < 2.2) {
        selfSpotlightAlpha = 1;
      } else if (this.elapsedSec < 3.2) {
        selfSpotlightAlpha = Math.max(0, 1 - (this.elapsedSec - 2.2));
      }
    }

    this.renderer.render({
      width: this.width,
      height: this.height,
      timeSec: this.timeSec,
      elapsedSec: this.elapsedSec,
      mode: this.mode,
      localPlayerColor: this.localPlayerColor,
      selfSpotlightAlpha,
      isCountdown: this.countdownRemainSec > 0,
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      playerScreenX,
      points: this.market.getPoints(),
      obstacles: this.obstacles.getObstacles(),
      remotePlayers: Array.from(this.remotePlayers.values()),
      player: this.player,
      currentSample: sample,
      particles: this.particles.particles,
      shakeTime: this.shakeTime,
      crashFlash: this.crashFlash,
      isDead: !this.localAlive || this.phase === 'gameover',
      awaitingLaunch: this.phase === 'playing' && (this.awaitingLaunch || this.countdownRemainSec > 0),
    });
  }

  private emitHudSnapshot(sample: TrackSample): void {
    const changePct =
      ((sample.price - GAME_CONFIG.startPrice) / GAME_CONFIG.startPrice) * 100;

    this.callbacks.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      difficulty: this.difficulty,
      awaitingLaunch: this.phase === 'playing' && this.awaitingLaunch && this.countdownRemainSec <= 0,
      countdownSec: this.countdownRemainSec > 0 ? Math.ceil(this.countdownRemainSec) : null,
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
      hitCause: this.hitCause,
      hitReason: this.hitReason,
      isNewRecord: this.isNewRecord,
      bgmEnabled: this.sound.isBgmEnabled(),
      sfxEnabled: this.sound.isSfxEnabled(),
      spectatingName: this.spectatingName,
      liveStandings: this.buildLiveStandings(),
      isHost: this.multiplayer.getIsHost(),
      selfId: this.multiplayer.getSelfId(),
    });
  }
}
