import { ProfileStore, type PlayerProfileState, type RankTier } from './achievements';
import { AnalyticsTracker } from './analytics';
import { SoundEngine } from './audio';
import { CodexStore } from './codexStore';
import { DIFFICULTY_PRESETS, GAME_CONFIG, MARKET_EVENTS, formatHitCauseReason } from './config';
import {
  submitDailyLeaderboardScore,
  submitGlobalLeaderboardScore,
} from './globalLeaderboard';
import { LeaderboardStore } from './leaderboard';
import { StockMarketGenerator } from './marketGenerator';
import {
  applyMarketThemeToDocument,
  getActiveMarketTheme,
  toggleActiveMarketTheme,
} from './marketTheme';
import { EMOTE_CATALOG, MultiplayerManager, type PlayerNetState } from './multiplayer';
import { ObstacleGenerator } from './obstacles';
import { ParticleSystem } from './particles';
import {
  collectTouchingPowerups,
  createInitialPlayer,
  evaluateTrackCollision,
  findCollidingObstacle,
  getMultiplayerSpawnOffsetY,
  stepPlayerPhysics,
  updateAlphaCombo,
} from './physics';
import { POWERUP_META, PowerupGenerator, applyMagnetPull, createInitialBuffs } from './powerups';
import { generateRandomSeed } from './prng';
import { GameRenderer } from './renderer';
import {
  SCENARIO_MAP,
  getDailyChallengeSeed,
  getScenarioPhaseAt,
  getTodayDailyDateKey,
} from './scenarios';
import { getSkinById, loadSavedSkinId, normalizeSkinId, saveSkinId } from './skins';
import {
  KNOWLEDGE_CARD_MAP,
  QUIZ_QUESTION_MAP,
  pickQuizQuestion,
  pickReviewCardForRun,
  type QuizQuestion,
  type RunKnowledgeContext,
} from './stockKnowledge';
import type {
  ActiveBuffs,
  ActiveEmoteBubble,
  DifficultyId,
  EmoteId,
  FloatingText,
  GameMode,
  GamePhase,
  HitCause,
  HudSnapshot,
  MarketColorScheme,
  MarketEventType,
  PlayerState,
  PowerupItem,
  RemotePlayerState,
  RoomMember,
  RoomSnapshot,
  RunKind,
  ScenarioId,
  ScoreRecord,
  SkinId,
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
  private powerups: PowerupGenerator;
  private particles: ParticleSystem;
  private sound: SoundEngine;
  private leaderboard: LeaderboardStore;
  private codex: CodexStore;
  private profile: ProfileStore;
  private multiplayer: MultiplayerManager;
  private analytics: AnalyticsTracker;

  private buffs: ActiveBuffs = createInitialBuffs();
  private corridorScale = 1.0;
  private floatingTexts: FloatingText[] = [];
  private emoteBubbles: ActiveEmoteBubble[] = [];
  private emoteCooldownSec = 0;
  private fudAlertSec = 0;
  private fudAttackerName: string | null = null;
  private shieldSavesThisRun = 0;
  private obstaclesSmashedThisRun = 0;
  private newlyUnlockedAchievements: string[] = [];

  // 股票知識圖鑑與單人答題復活狀態
  private runSeenEvents: Set<MarketEventType> = new Set();
  private runSeenPowerups: Set<PowerupItem['kind']> = new Set();
  private usedQuizRevive = false;
  private reviewCardId: string | null = null;
  private reviewCardIsNew = false;
  private pendingRunCommit: {
    score: number;
    finalPrice: number;
    cause: HitCause;
    reason: string;
  } | null = null;

  private phase: GamePhase = 'menu';
  private mode: GameMode = 'solo';
  private runKind: RunKind = 'classic';
  private scenarioId: ScenarioId | null = null;
  private dailyDateKey = getTodayDailyDateKey();
  private difficulty: DifficultyId = 'trader';
  private player: PlayerState = createInitialPlayer();
  private playerName = '交易員';
  private skinId: SkinId = 'classic';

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
    this.powerups = new PowerupGenerator();
    this.particles = new ParticleSystem();
    this.sound = new SoundEngine();
    this.leaderboard = new LeaderboardStore();
    this.codex = new CodexStore();
    this.profile = new ProfileStore();
    this.analytics = new AnalyticsTracker();
    applyMarketThemeToDocument();
    this.bestScore = this.leaderboard.getBestScore();
    this.playerName = this.leaderboard.getSavedPlayerName();
    this.skinId = loadSavedSkinId();
    this.analytics.setPlayerName(this.playerName);
    this.analytics.start();

    this.multiplayer = new MultiplayerManager({
      onRoomUpdate: (snap) => {
        this.callbacks.onRoomUpdate(snap);
      },
      onMatchStart: ({ seed, difficulty, brawlMode, countdownMs }) => {
        this.startMultiplayerMatch(seed, difficulty, brawlMode, countdownMs);
      },
      onRemoteState: (st) => {
        this.applyRemoteState(st);
      },
      onRemoteEmote: ({ id, emoteId }) => {
        this.spawnEmoteBubble(id, emoteId);
      },
      onFudAttack: ({ fromName }) => {
        this.receiveFudAttack(fromName);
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
    this.analytics.setPlayerName(this.playerName);
    this.emitHudSnapshot(this.market.sampleAt(this.player.x));
    return this.playerName;
  }

  public getSkinId(): SkinId {
    return this.skinId;
  }

  public setSkinId(skinId: SkinId, playSound = true): SkinId {
    const safe = saveSkinId(skinId);
    const changed = safe !== this.skinId;
    this.skinId = safe;
    if (playSound) {
      this.sound.playSkinEquip();
    }
    if (changed && this.multiplayer.isInRoom()) {
      this.multiplayer.setLocalSkin(safe);
    }
    this.emitHudSnapshot(this.market.sampleAt(this.player.x));
    return safe;
  }

  public getMarketTheme(): MarketColorScheme {
    return getActiveMarketTheme();
  }

  public toggleMarketTheme(): MarketColorScheme {
    const next = toggleActiveMarketTheme();
    this.sound.playUiClick();
    this.emitHudSnapshot(this.market.sampleAt(this.player.x));
    return next;
  }

  public getProfileState(): PlayerProfileState {
    return this.profile.getState();
  }

  public getRankInfo(): { current: RankTier; next: RankTier | null; progressRatio: number } {
    return this.profile.getRankInfo();
  }

  public getEquippedTitle(): string | null {
    return this.profile.getEquippedTitle();
  }

  public equipAchievement(id: string | null): string | null {
    const res = this.profile.equipAchievement(id);
    this.sound.playSkinEquip();
    this.emitHudSnapshot(this.market.sampleAt(this.player.x));
    return res;
  }

  public getCurrentScenarioBanner(): { title: string; subtitle: string } | null {
    if (this.runKind !== 'scenario' || !this.scenarioId) return null;
    const scenario = SCENARIO_MAP[this.scenarioId];
    if (!scenario) return null;
    const phase = getScenarioPhaseAt(scenario, this.player.x);
    if (!phase) {
      return {
        title: `${scenario.icon} ${scenario.shortName}｜歷史自由延續盤`,
        subtitle: '已征服主劇本波段・繼續飛創下更高紀錄！',
      };
    }
    return { title: phase.bannerTitle, subtitle: phase.bannerSubtitle };
  }

  public setMultiplayerBrawlMode(enabled: boolean): void {
    this.multiplayer.setBrawlMode(enabled);
  }

  public sendEmote(emoteId: EmoteId): boolean {
    if (this.emoteCooldownSec > 0) return false;
    this.emoteCooldownSec = 2.4;
    const id = this.multiplayer.getSelfId() || 'local';
    this.spawnEmoteBubble(id, emoteId);
    if (this.mode === 'multi' && this.multiplayer.isInRoom()) {
      this.multiplayer.sendEmote(emoteId);
    }
    this.emitHudSnapshot(this.market.sampleAt(this.player.x));
    return true;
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

  public getCodexProgress(): { unlocked: number; total: number; totalCorrect: number } {
    return this.codex.getProgress();
  }

  public isCodexCardUnlocked(cardId: string): boolean {
    return this.codex.isUnlocked(cardId);
  }

  public pickQuizForRevive(): QuizQuestion {
    const ctx: RunKnowledgeContext = {
      hitCause: this.hitCause,
      seenEvents: Array.from(this.runSeenEvents),
      seenPowerups: Array.from(this.runSeenPowerups),
      maxCombo: this.player.maxCombo,
    };
    return pickQuizQuestion(ctx, this.codex.getAnsweredSet());
  }

  public pickQuizForPractice(): QuizQuestion {
    return pickQuizQuestion(null, this.codex.getAnsweredSet());
  }

  public submitQuizAnswer(
    questionId: string,
    selectedIndex: number,
    isReviveMode: boolean
  ): {
    correct: boolean;
    correctIndex: number;
    explanation: string;
    cardId: string;
    unlockedNewCard: boolean;
  } | null {
    const q = QUIZ_QUESTION_MAP[questionId];
    if (!q) return null;

    const correct = selectedIndex === q.correctIndex;
    let unlockedNewCard = false;

    if (correct) {
      this.sound.playQuizCorrect();
      const res = this.codex.recordCorrectAnswer(q.id, q.cardId);
      unlockedNewCard = res.unlockedNewCard;
      if (isReviveMode) {
        this.usedQuizRevive = true;
        this.pendingRunCommit = null; // 復活成功，延續本局不提前記帳
      }
    } else {
      this.sound.playQuizWrong();
      if (isReviveMode) {
        this.usedQuizRevive = true;
        this.commitPendingRunRecord(); // 答錯喪失復活機會，立即正式寫入本局紀錄
      }
    }

    this.emitHudSnapshot(this.market.sampleAt(this.player.x));
    return {
      correct,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      cardId: q.cardId,
      unlockedNewCard,
    };
  }

  /**
   * 單人模式答對知識題後滿血復活續飛（回到通道正中央並送 1.8s 無敵保護）
   */
  public executeQuizRevive(): void {
    if (this.mode !== 'solo' || this.phase !== 'gameover') return;
    const sample = this.market.sampleAt(this.player.x);
    this.phase = 'playing';
    this.localAlive = true;
    this.player.y = sample.centerY;
    this.player.vy = 0;
    this.player.angle = 0;
    this.buffs.invincibleSec = Math.max(this.buffs.invincibleSec, 1.8);
    this.keyThrustHeld = false;
    this.pointerThrustHeld = false;
    this.wasThrusting = false;
    this.hitCause = null;
    this.hitReason = '';
    this.lastFrameMs = performance.now();

    this.sound.playLaunch();
    this.sound.syncMusicState('playing', sample.eventType, false);
    this.analytics.setPresenceState('playing');
    this.particles.emitPowerupBurst(this.player.x, this.player.y, '#00ff88', 24);
    this.spawnFloatingText(this.player.x, this.player.y - 26, '🧠 知識復活・1.8s 無敵！', '#00ff88', 1.2);
    this.emitHudSnapshot(sample);
  }

  public commitPendingRunRecord(): void {
    if (!this.pendingRunCommit) return;
    const pending = this.pendingRunCommit;
    this.pendingRunCommit = null;

    const saveResult = this.leaderboard.addRecord({
      score: pending.score,
      difficulty: this.difficulty,
      mode: this.mode,
      playerName: this.playerName,
      peakPrice: this.peakPrice,
      finalPrice: pending.finalPrice,
      maxCombo: this.player.maxCombo,
      elapsedSec: this.elapsedSec,
      hitReason: pending.reason,
    });

    this.bestScore = this.leaderboard.getBestScore();
    this.isNewRecord = saveResult.isNewBest;

    // 結算投資人段位經驗值與 12 項成就稱號
    const achResult = this.profile.recordRun({
      score: pending.score,
      difficulty: this.difficulty,
      mode: this.mode,
      runKind: this.runKind,
      scenarioId: this.scenarioId,
      maxCombo: this.player.maxCombo,
      elapsedSec: this.elapsedSec,
      shieldSavesThisRun: this.shieldSavesThisRun,
      obstaclesSmashedThisRun: this.obstaclesSmashedThisRun,
      codexUnlockedCount: this.codex.getProgress().unlocked,
    });

    const toastItems: string[] = [];
    if (achResult.rankedUpTo) {
      toastItems.push(`段位晉升：${achResult.rankedUpTo.icon} ${achResult.rankedUpTo.name}`);
    }
    for (const def of achResult.newlyUnlocked) {
      toastItems.push(`解鎖稱號：${def.icon} ${def.badgeText}`);
    }
    this.newlyUnlockedAchievements = toastItems;
    if (toastItems.length > 0) {
      this.sound.playAchievementUnlock();
    }

    this.callbacks.onRecordsChange?.();

    // 非阻塞提交全球排行榜與今日統一盤排行榜
    const rankCurrent = this.profile.getRankInfo().current;
    const cloudInput = {
      playerName: this.playerName,
      skinId: this.skinId,
      rankIcon: rankCurrent.icon,
      rankName: rankCurrent.name,
      titleText: this.profile.getEquippedTitle() ?? '',
      score: pending.score,
      difficulty: this.difficulty,
      mode: this.mode,
      peakPrice: this.peakPrice,
      maxCombo: this.player.maxCombo,
      elapsedSec: this.elapsedSec,
    };
    void submitGlobalLeaderboardScore(cloudInput);
    if (this.runKind === 'daily') {
      void submitDailyLeaderboardScore(this.dailyDateKey, cloudInput);
    }

    this.analytics.trackGameOver({
      playerName: this.playerName,
      score: pending.score,
      difficulty: this.difficulty,
      mode: this.mode,
      peakPrice: this.peakPrice,
      maxCombo: this.player.maxCombo,
      elapsedSec: this.elapsedSec,
      hitCause: pending.cause,
      hitReason: pending.reason,
    });
  }

  public createMultiplayerRoom(name: string): void {
    this.sound.unlock();
    const cleanName = this.setPlayerName(name);
    this.analytics.setPresenceState('lobby');
    this.multiplayer.createRoom(cleanName, this.difficulty, this.skinId);
  }

  public joinMultiplayerRoom(code: string, name: string): void {
    this.sound.unlock();
    const cleanName = this.setPlayerName(name);
    this.analytics.setPresenceState('lobby');
    this.multiplayer.joinRoom(code, cleanName, this.skinId);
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
   * 開始單人經典對局
   */
  public startNewGame(autoLaunch = false): void {
    this.commitPendingRunRecord();
    this.sound.unlock();
    if (this.multiplayer.isInRoom()) {
      this.multiplayer.leaveRoom(true);
    }
    this.mode = 'solo';
    this.runKind = 'classic';
    this.scenarioId = null;
    this.remotePlayers.clear();
    this.finalStandings = [];
    this.spectatingName = null;
    this.countdownRemainSec = 0;
    this.lastCountdownInt = 0;

    const seed = generateRandomSeed();
    this.setupMatchWorld(this.difficulty, seed, !autoLaunch, null, false);
  }

  /**
   * 開始「📅 每日統一挑戰盤」（全服同日同種子 K 線）
   */
  public startDailyChallenge(autoLaunch = false): void {
    this.commitPendingRunRecord();
    this.sound.unlock();
    if (this.multiplayer.isInRoom()) {
      this.multiplayer.leaveRoom(true);
    }
    this.mode = 'solo';
    this.runKind = 'daily';
    this.scenarioId = null;
    this.difficulty = 'trader';
    this.dailyDateKey = getTodayDailyDateKey();
    this.remotePlayers.clear();
    this.finalStandings = [];
    this.spectatingName = null;
    this.countdownRemainSec = 0;
    this.lastCountdownInt = 0;

    const seed = getDailyChallengeSeed(this.dailyDateKey);
    this.setupMatchWorld('trader', seed, !autoLaunch, null, false);
  }

  /**
   * 開始「📈 真實金融史名場面戰役」
   */
  public startScenarioGame(scenarioId: ScenarioId, autoLaunch = false): void {
    const scenario = SCENARIO_MAP[scenarioId];
    if (!scenario) {
      this.startNewGame(autoLaunch);
      return;
    }
    this.commitPendingRunRecord();
    this.sound.unlock();
    if (this.multiplayer.isInRoom()) {
      this.multiplayer.leaveRoom(true);
    }
    this.mode = 'solo';
    this.runKind = 'scenario';
    this.scenarioId = scenario.id;
    this.difficulty = scenario.difficulty;
    this.remotePlayers.clear();
    this.finalStandings = [];
    this.spectatingName = null;
    this.countdownRemainSec = 0;
    this.lastCountdownInt = 0;

    this.setupMatchWorld(scenario.difficulty, scenario.seed, !autoLaunch, scenario.id, false);
  }

  /**
   * 依目前模式一鍵重開（經典 / 每日盤 / 同歷史戰役）
   */
  public restartCurrentSoloMode(): void {
    if (this.runKind === 'daily') {
      this.startDailyChallenge(false);
    } else if (this.runKind === 'scenario' && this.scenarioId) {
      this.startScenarioGame(this.scenarioId, false);
    } else {
      this.startNewGame(false);
    }
  }

  /**
   * 多人對局同步啟動（由房主廣播 seed 與倒數）
   */
  private startMultiplayerMatch(
    seed: number,
    difficulty: DifficultyId,
    brawlMode: boolean,
    countdownMs: number
  ): void {
    this.sound.unlock();
    this.mode = 'multi';
    this.runKind = 'classic';
    this.scenarioId = null;
    this.difficulty = difficulty;
    this.finalStandings = [];
    this.spectatingName = null;
    this.remotePlayers = this.multiplayer.createInitialRemotePlayers();
    this.netSyncAccumMs = 0;

    this.setupMatchWorld(difficulty, seed, false, null, brawlMode);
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
    awaitingLaunch: boolean,
    scenarioId: ScenarioId | null = null,
    enableBrawlPowerups = false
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
    this.shieldSavesThisRun = 0;
    this.obstaclesSmashedThisRun = 0;
    this.newlyUnlockedAchievements = [];
    this.emoteBubbles = [];
    this.emoteCooldownSec = 0;
    this.fudAlertSec = 0;
    this.fudAttackerName = null;

    this.market.reset(difficulty, seed, scenarioId);
    this.obstacles.reset(difficulty, seed);
    this.obstacles.ensureGeneratedAhead(2200, this.market, 0);
    this.powerups.reset(seed, enableBrawlPowerups);
    this.powerups.ensureGeneratedAhead(2200, this.market, this.obstacles.getObstacles());
    this.buffs = createInitialBuffs();
    this.corridorScale = 1.0;
    this.floatingTexts = [];
    this.runSeenEvents.clear();
    this.runSeenPowerups.clear();
    this.usedQuizRevive = false;
    this.reviewCardId = null;
    this.reviewCardIsNew = false;
    this.pendingRunCommit = null;
    this.sound.setMusicTempoModifier(0, 1.0);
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
    this.analytics.setPresenceState('playing');
    this.emitHudSnapshot(startSample);
  }

  public returnToMenu(): void {
    this.commitPendingRunRecord();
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
    this.commitPendingRunRecord();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.multiplayer.leaveRoom(false);
    this.analytics.stop();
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
    this.powerups.reset(demoSeed);
    this.powerups.ensureGeneratedAhead(2200, this.market, this.obstacles.getObstacles());
    this.buffs = createInitialBuffs();
    this.corridorScale = 1.0;
    this.floatingTexts = [];
    this.runSeenEvents.clear();
    this.runSeenPowerups.clear();
    this.usedQuizRevive = false;
    this.reviewCardId = null;
    this.reviewCardIsNew = false;
    this.pendingRunCommit = null;
    this.sound.setMusicTempoModifier(0, 1.0);
    this.particles.clear();
    this.player = createInitialPlayer();
    const s = this.market.sampleAt(0);
    this.player.y = s.centerY;
    this.cameraX = 0;
    this.cameraY = s.centerY;

    this.sound.syncMusicState('menu', 'NORMAL', true);
    this.analytics.setPresenceState('menu');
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
        // 若正在開著多人大廳、排行榜、圖鑑、問答或造型衣櫃彈窗，不直接按 Space 誤觸單人開始
        const lobbyOpen = !document.getElementById('overlay-lobby')?.classList.contains('hidden');
        const lbOpen = !document.getElementById('overlay-leaderboard')?.classList.contains('hidden');
        const codexOpen = !document.getElementById('overlay-codex')?.classList.contains('hidden');
        const quizOpen = !document.getElementById('overlay-quiz')?.classList.contains('hidden');
        const skinsOpen = !document.getElementById('overlay-skins')?.classList.contains('hidden');
        if (!e.repeat && !lobbyOpen && !lbOpen && !codexOpen && !quizOpen && !skinsOpen) {
          this.sound.playUiClick();
          this.startNewGame(false);
        }
        return;
      }

      if (this.phase === 'gameover') {
        const quizOpen = !document.getElementById('overlay-quiz')?.classList.contains('hidden');
        const codexOpen = !document.getElementById('overlay-codex')?.classList.contains('hidden');
        const lbOpen = !document.getElementById('overlay-leaderboard')?.classList.contains('hidden');
        const skinsOpen = !document.getElementById('overlay-skins')?.classList.contains('hidden');
        const shareOpen = !document.getElementById('overlay-share')?.classList.contains('hidden');
        if (quizOpen || codexOpen || lbOpen || skinsOpen || shareOpen) return;
        if (!e.repeat && performance.now() - this.gameOverAtMs >= GAME_CONFIG.restartLockoutMs) {
          if (this.mode === 'solo') {
            this.sound.playUiClick();
            this.restartCurrentSoloMode();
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
      return;
    }

    // 多人對戰中快捷發送 4 種表情彈幕 (數字鍵 1~4)
    if (this.mode === 'multi' && this.phase === 'playing' && !e.repeat) {
      if (e.code === 'Digit1') this.sendEmote('moon');
      else if (e.code === 'Digit2') this.sendEmote('diamond');
      else if (e.code === 'Digit3') this.sendEmote('panic');
      else if (e.code === 'Digit4') this.sendEmote('laugh');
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
        skinId: normalizeSkinId(st.skinId ?? member?.skinId),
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
      if (st.skinId) {
        rp.skinId = normalizeSkinId(st.skinId);
      }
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
      this.powerups.ensureGeneratedAhead(
        this.cameraX + this.width + 600,
        this.market,
        this.obstacles.getObstacles()
      );
      this.powerups.pruneBehind(this.cameraX - this.width);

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
      this.updateFloatingTexts(dt);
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

    // 本地玩家正式飛行物理更新（套用 ⚡ 槓桿加速 / 🐢 慢動作看盤速度倍率）
    this.stepBuffTimers(dt);
    this.updateFloatingTexts(dt);
    this.updateEmoteBubbles(dt);
    if (this.emoteCooldownSec > 0) {
      this.emoteCooldownSec = Math.max(0, this.emoteCooldownSec - dt);
    }
    if (this.fudAlertSec > 0) {
      this.fudAlertSec = Math.max(0, this.fudAlertSec - dt);
      if (this.fudAlertSec === 0) {
        this.fudAttackerName = null;
      }
    }

    const baseScrollSpeed = this.getCurrentScrollSpeed();
    const speedFactor =
      this.buffs.turboSec > 0
        ? GAME_CONFIG.powerups.turboSpeedScale
        : this.buffs.slowMoSec > 0
          ? GAME_CONFIG.powerups.slowMoSpeedScale
          : 1.0;
    const scrollSpeed = baseScrollSpeed * speedFactor;
    const isThrusting = this.keyThrustHeld || this.pointerThrustHeld;

    this.elapsedSec += dt;
    stepPlayerPhysics(this.player, isThrusting, scrollSpeed, dt);

    // 平滑更新 📈 量化寬鬆 QE 通道擴寬倍率
    const targetScale = this.buffs.qeSec > 0 ? GAME_CONFIG.powerups.qeWidthScale : 1.0;
    this.corridorScale += (targetScale - this.corridorScale) * Math.min(1, dt * 5.5);

    // 往右預先生成股票通道、華爾街障礙物與六大金融小道具
    this.market.ensureGeneratedAhead(
      this.player.x + this.width + 780,
      baseScrollSpeed,
      this.elapsedSec
    );
    this.market.pruneBehind(this.player.x - this.width);

    this.obstacles.ensureGeneratedAhead(
      this.player.x + this.width + 780,
      this.market,
      this.elapsedSec
    );
    this.obstacles.pruneBehind(this.player.x - this.width);

    this.powerups.ensureGeneratedAhead(
      this.player.x + this.width + 780,
      this.market,
      this.obstacles.getObstacles()
    );
    this.powerups.pruneBehind(this.player.x - this.width);

    // 🧲 籌碼磁鐵吸附附近金幣與道具
    if (this.buffs.magnetSec > 0) {
      applyMagnetPull(this.powerups.getItems(), this.player.x, this.player.y, dt);
    }

    // 拾取接觸到的金融小道具與股息金幣
    const picked = collectTouchingPowerups(this.player, this.powerups.getItems());
    for (const item of picked) {
      this.applyPickedPowerup(item);
    }

    const sample = this.market.sampleAt(this.player.x);
    this.peakPrice = Math.max(this.peakPrice, sample.price);

    // 偵測市場事件切換並自動解鎖對應股海知識圖鑑
    if (sample.eventType !== this.lastEventType) {
      this.lastEventType = sample.eventType;
      this.runSeenEvents.add(sample.eventType);
      this.sound.playEventAlert(sample.eventType);
      this.sound.syncMusicState('playing', sample.eventType, false);
      if (sample.eventType === 'SQUEEZE') this.tryUnlockCardInFlight('bollinger');
      else if (sample.eventType === 'BULL_RUN') this.tryUnlockCardInFlight('earnings');
      else if (sample.eventType === 'FLASH_CRASH') this.tryUnlockCardInFlight('fed_rate');
      else if (sample.eventType === 'WHIPSAW') this.tryUnlockCardInFlight('volume');
    }

    // 通道上下邊緣碰撞檢測（支援 QE 擴寬、⚡ 無敵衝刺防撞與 🛡️ 護盾免死一次！）
    const collision = evaluateTrackCollision(this.player, sample, this.corridorScale);
    this.player.dangerTop = collision.dangerTop;
    this.player.dangerBottom = collision.dangerBottom;

    if (collision.collided) {
      const effectiveHalf = sample.halfWidth * this.corridorScale;
      const safeMargin = this.player.hitboxRadius + 6;
      const clampedY =
        collision.hitCause === 'top'
          ? sample.centerY - effectiveHalf + safeMargin
          : sample.centerY + effectiveHalf - safeMargin;

      if (this.buffs.turboSec > 0 || this.buffs.invincibleSec > 0) {
        // 無敵衝刺或保護期內：自動安全貼邊回彈，絕不暴斃
        this.player.y = clampedY;
        this.player.vy = collision.hitCause === 'top' ? Math.max(40, -this.player.vy * 0.35) : Math.min(-40, -this.player.vy * 0.35);
      } else if (this.buffs.hasShield) {
        // 🛡️ 觸發停損護盾免死一次！
        this.consumeShieldSave(
          collision.hitCause === 'top' ? sample.centerY - effectiveHalf + 24 : sample.centerY + effectiveHalf - 24,
          collision.hitCause === 'top' ? 115 : -115,
          '🛡️ 觸發停損・免死一次！'
        );
      } else {
        this.triggerLocalCrash(collision.hitCause, sample);
        return;
      }
    }

    // 華爾街極限障礙物碰撞檢測（⚡ 無敵衝刺直接撞碎賺分 / 🛡️ 護盾擋下並震碎障礙）
    if (this.obstacles.isEnabled()) {
      const obsHit = findCollidingObstacle(
        this.player,
        this.obstacles.getObstacles(),
        this.elapsedSec
      );
      if (obsHit) {
        if (this.buffs.turboSec > 0) {
          this.obstacles.removeObstacleById(obsHit.obstacle.id);
          this.obstaclesSmashedThisRun += 1;
          const bonus = Math.round(GAME_CONFIG.powerups.turboSmashBonus * this.player.combo);
          this.score += bonus;
          this.shakeTime = 0.16;
          this.sound.playObstacleSmash();
          this.particles.emitPowerupBurst(obsHit.obstacle.x, this.player.y, '#fde047', 26);
          this.spawnFloatingText(this.player.x, this.player.y - 26, `⚡ 撞碎障礙 +${bonus}`, '#fde047', 1.15);
        } else if (this.buffs.invincibleSec > 0) {
          // 保護期內無敵穿過
        } else if (this.buffs.hasShield) {
          this.obstacles.removeObstacleById(obsHit.obstacle.id);
          this.consumeShieldSave(this.player.y, 0, '🛡️ 護盾擋下傷害！');
        } else {
          this.triggerLocalCrash(obsHit.cause, sample);
          return;
        }
      }
    }

    // 近邊危險雷達警示音（無敵期間不吵人）
    const maxDanger =
      this.buffs.turboSec > 0 || this.buffs.invincibleSec > 0
        ? 0
        : Math.max(collision.dangerTop, collision.dangerBottom);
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
      if (this.player.combo >= 2.0) {
        this.tryUnlockCardInFlight('moving_average');
      }
    } else if (this.player.combo < prevCombo) {
      this.sound.playComboDrop();
    }

    // 得分計算（⚡ 槓桿衝刺期間額外享 x2 倍分數！）
    const preset = DIFFICULTY_PRESETS[this.difficulty];
    const eventBonus = MARKET_EVENTS[sample.eventType].scoreBonus;
    const turboMult = this.buffs.turboSec > 0 ? GAME_CONFIG.powerups.turboScoreMult : 1.0;
    const basePointsPerSec = 18;
    this.score +=
      basePointsPerSec * preset.scoreMultiplier * this.player.combo * eventBonus * turboMult * dt;

    // 尾跡記錄
    this.player.trail.push({
      x: this.player.x,
      y: this.player.y,
      thrusting: isThrusting || this.buffs.turboSec > 0,
      alphaZone: collision.inAlphaZone || this.buffs.turboSec > 0,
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

    if (this.buffs.turboSec > 0) {
      this.particles.emitTurboTrail(this.player.x, this.player.y);
    } else if (isThrusting) {
      const localSkin = getSkinById(this.skinId);
      this.particles.emitRocketThrust(
        this.player.x,
        this.player.y,
        this.player.angle,
        localSkin.particleColors
      );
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
          skinId: this.skinId,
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

  private stepBuffTimers(dt: number): void {
    const wasTurbo = this.buffs.turboSec > 0;
    if (this.buffs.invincibleSec > 0) {
      this.buffs.invincibleSec = Math.max(0, this.buffs.invincibleSec - dt);
    }
    if (this.buffs.turboSec > 0) {
      this.buffs.turboSec = Math.max(0, this.buffs.turboSec - dt);
      if (wasTurbo && this.buffs.turboSec === 0) {
        // 加速結束附贈短暫保護，避免剛降速措手不及
        this.buffs.invincibleSec = Math.max(
          this.buffs.invincibleSec,
          GAME_CONFIG.powerups.turboEndGraceSec
        );
      }
    }
    if (this.buffs.qeSec > 0) {
      this.buffs.qeSec = Math.max(0, this.buffs.qeSec - dt);
    }
    if (this.buffs.magnetSec > 0) {
      this.buffs.magnetSec = Math.max(0, this.buffs.magnetSec - dt);
    }
    if (this.buffs.slowMoSec > 0) {
      this.buffs.slowMoSec = Math.max(0, this.buffs.slowMoSec - dt);
    }

    // 同步背景配樂動態變速（加速 +14 BPM / 慢動作 -18 BPM）
    if (this.buffs.turboSec > 0) {
      this.sound.setMusicTempoModifier(14, 1.2);
    } else if (this.buffs.slowMoSec > 0) {
      this.sound.setMusicTempoModifier(-18, 0.72);
    } else {
      this.sound.setMusicTempoModifier(0, 1.0);
    }
  }

  private applyPickedPowerup(item: PowerupItem): void {
    const meta = POWERUP_META[item.kind];
    this.runSeenPowerups.add(item.kind);
    this.sound.playPowerupPickup(item.kind);
    this.particles.emitPowerupBurst(item.x, item.y, meta.color, item.kind === 'DIVIDEND' ? 12 : 22);

    switch (item.kind) {
      case 'DIVIDEND': {
        const pts = Math.round(GAME_CONFIG.powerups.dividendBasePoints * this.player.combo);
        this.score += pts;
        this.spawnFloatingText(item.x, item.y - 14, `+$${pts}`, '#fde047', 1.0);
        this.tryUnlockCardInFlight('dividend');
        break;
      }
      case 'SHIELD': {
        if (this.buffs.hasShield) {
          const pts = Math.round(GAME_CONFIG.powerups.shieldDuplicateBonus * this.player.combo);
          this.score += pts;
          this.spawnFloatingText(item.x, item.y - 18, `🛡️ 護盾獎勵 +${pts}`, '#38bdf8', 1.05);
        } else {
          this.buffs.hasShield = true;
          this.spawnFloatingText(item.x, item.y - 18, '🛡️ 避險護盾啟動！', '#38bdf8', 1.12);
        }
        this.tryUnlockCardInFlight('stop_loss');
        break;
      }
      case 'TURBO': {
        this.buffs.turboSec = GAME_CONFIG.powerups.turboDurationSec;
        this.buffs.slowMoSec = 0; // 加速優先，直接解除慢動作
        this.shakeTime = 0.14;
        this.spawnFloatingText(item.x, item.y - 20, '⚡ 槓桿無敵衝刺 x2！', '#fde047', 1.2);
        this.tryUnlockCardInFlight('leverage');
        break;
      }
      case 'QE_EXPAND': {
        this.buffs.qeSec = GAME_CONFIG.powerups.qeDurationSec;
        this.spawnFloatingText(item.x, item.y - 18, '📈 量化寬鬆・通道 +35%！', '#00ff88', 1.12);
        this.tryUnlockCardInFlight('qe_expand');
        break;
      }
      case 'MAGNET': {
        this.buffs.magnetSec = GAME_CONFIG.powerups.magnetDurationSec;
        this.spawnFloatingText(item.x, item.y - 18, '🧲 籌碼磁鐵啟動！', '#f472b6', 1.1);
        this.tryUnlockCardInFlight('etf');
        break;
      }
      case 'SLOW_MO': {
        if (this.buffs.turboSec > 0) {
          // 衝刺期間免疫誤降速，改發豐厚獎勵分
          const pts = Math.round(GAME_CONFIG.powerups.slowMoDuringTurboBonus * this.player.combo);
          this.score += pts;
          this.spawnFloatingText(item.x, item.y - 18, `🐢 慢動作獎勵 +${pts}`, '#2dd4bf', 1.05);
        } else {
          this.buffs.slowMoSec = GAME_CONFIG.powerups.slowMoDurationSec;
          this.spawnFloatingText(item.x, item.y - 18, '🐢 慢動作看盤 -30%！', '#2dd4bf', 1.1);
        }
        this.tryUnlockCardInFlight('diversify');
        break;
      }
      case 'FUD_BOMB': {
        if (this.mode === 'multi') {
          this.multiplayer.sendFudAttack();
          this.spawnFloatingText(item.x, item.y - 20, '💣 散播假利空干擾全場！', '#fb7185', 1.15);
        } else {
          const pts = Math.round(120 * this.player.combo);
          this.score += pts;
          this.spawnFloatingText(item.x, item.y - 18, `💣 利空反殺 +${pts}`, '#fb7185', 1.05);
        }
        break;
      }
    }

    // 吃到道具立即同步一次 HUD Buff 列
    this.emitHudSnapshot(this.market.sampleAt(this.player.x));
  }

  private tryUnlockCardInFlight(cardId: string): void {
    if (this.codex.unlock(cardId)) {
      const card = KNOWLEDGE_CARD_MAP[cardId];
      if (card) {
        this.spawnFloatingText(
          this.player.x,
          this.player.y - 44,
          `📖 解鎖圖鑑：${card.title}`,
          '#fde047',
          0.95
        );
      }
    }
  }

  private consumeShieldSave(safeY: number, bounceVy: number, message: string): void {
    this.shieldSavesThisRun += 1;
    this.buffs.hasShield = false;
    this.buffs.invincibleSec = GAME_CONFIG.powerups.shieldInvincibleSec;
    this.player.y = safeY;
    if (bounceVy !== 0) {
      this.player.vy = bounceVy;
    }
    this.shakeTime = 0.24;
    this.sound.playShieldBreak();
    this.particles.emitShieldBreak(this.player.x, this.player.y);
    this.spawnFloatingText(this.player.x, this.player.y - 28, message, '#38bdf8', 1.22);
    this.emitHudSnapshot(this.market.sampleAt(this.player.x));
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1.0
  ): void {
    this.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 1.05,
      maxLife: 1.05,
      scale,
    });
    if (this.floatingTexts.length > 18) {
      this.floatingTexts.shift();
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y -= 42 * dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private spawnEmoteBubble(playerId: string, emoteId: EmoteId): void {
    const meta = EMOTE_CATALOG[emoteId];
    if (!meta) return;
    this.sound.playEmotePop();
    this.emoteBubbles = this.emoteBubbles.filter((b) => b.playerId !== playerId);
    this.emoteBubbles.push({
      playerId,
      emoteId,
      text: meta.bubbleText,
      life: 2.4,
      maxLife: 2.4,
    });
  }

  private updateEmoteBubbles(dt: number): void {
    for (let i = this.emoteBubbles.length - 1; i >= 0; i--) {
      this.emoteBubbles[i].life -= dt;
      if (this.emoteBubbles[i].life <= 0) {
        this.emoteBubbles.splice(i, 1);
      }
    }
  }

  private receiveFudAttack(fromName: string): void {
    if (this.phase !== 'playing' || !this.localAlive) return;
    this.fudAlertSec = 2.8;
    this.fudAttackerName = fromName;
    this.shakeTime = Math.max(this.shakeTime, 0.14);
    this.sound.playFudAlert();
    this.emitHudSnapshot(this.market.sampleAt(this.player.x));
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
    this.sound.setMusicTempoModifier(0, 1.0);
    this.particles.emitCrashExplosion(this.player.x, this.player.y);

    // 依本局情境智慧挑出「盤後復盤小卡」並自動解鎖該知識
    const reviewCard = pickReviewCardForRun(
      {
        hitCause: cause,
        seenEvents: Array.from(this.runSeenEvents),
        seenPowerups: Array.from(this.runSeenPowerups),
        maxCombo: this.player.maxCombo,
      },
      this.codex.getUnlockedSet()
    );
    this.reviewCardId = reviewCard.id;
    this.reviewCardIsNew = this.codex.unlock(reviewCard.id);

    const finalScore = Math.floor(this.score);
    const canReviveNow = this.mode === 'solo' && !this.usedQuizRevive && finalScore > 0;

    if (canReviveNow) {
      // 單人且尚可透過知識問答復活：先暫緩正式寫榜，避免復活後續飛重複計入兩筆成績
      this.pendingRunCommit = {
        score: finalScore,
        finalPrice: sample.price,
        cause,
        reason: this.hitReason,
      };
      this.isNewRecord = finalScore > this.leaderboard.getBestScore();
      if (this.isNewRecord && finalScore > 0) {
        this.sound.playNewRecord();
      }
    } else {
      // 多人模式或已復活過：直接寫入本機紀錄榜與站長雲端後台
      this.pendingRunCommit = {
        score: finalScore,
        finalPrice: sample.price,
        cause,
        reason: this.hitReason,
      };
      this.commitPendingRunRecord();
      if (this.isNewRecord && finalScore > 0) {
        this.sound.playNewRecord();
      }
    }

    this.analytics.setPresenceState('gameover');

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
      localSkinId: this.skinId,
      selfId: this.multiplayer.getSelfId() || 'local',
      selfSpotlightAlpha,
      isCountdown: this.countdownRemainSec > 0,
      corridorScale: this.corridorScale,
      buffs: { ...this.buffs },
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      playerScreenX,
      points: this.market.getPoints(),
      obstacles: this.obstacles.getObstacles(),
      powerups: this.powerups.getItems(),
      floatingTexts: this.floatingTexts,
      emoteBubbles: this.emoteBubbles,
      fudAlertSec: this.fudAlertSec,
      fudAttackerName: this.fudAttackerName,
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

    const rankInfo = this.profile.getRankInfo();
    let scenarioProgress = 0;
    if (this.runKind === 'scenario' && this.scenarioId) {
      const sc = SCENARIO_MAP[this.scenarioId];
      if (sc) {
        scenarioProgress = Math.max(0, Math.min(1, this.player.x / sc.targetSurviveX));
      }
    }

    this.callbacks.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      runKind: this.runKind,
      scenarioId: this.scenarioId,
      scenarioProgress,
      scenarioBanner: this.getCurrentScenarioBanner(),
      dailyDateKey: this.dailyDateKey,
      difficulty: this.difficulty,
      marketTheme: getActiveMarketTheme(),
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
      buffs: { ...this.buffs },
      canQuizRevive:
        this.phase === 'gameover' &&
        this.mode === 'solo' &&
        !this.usedQuizRevive &&
        Math.floor(this.score) > 0,
      reviewCardId: this.reviewCardId,
      reviewCardIsNew: this.reviewCardIsNew,
      codexUnlockedCount: this.codex.getProgress().unlocked,
      codexTotalCount: this.codex.getProgress().total,
      playerName: this.playerName,
      skinId: this.skinId,
      rankIcon: rankInfo.current.icon,
      rankName: rankInfo.current.name,
      equippedTitle: this.profile.getEquippedTitle(),
      newlyUnlockedAchievements: [...this.newlyUnlockedAchievements],
      fudAlertSec: this.fudAlertSec,
      fudAttackerName: this.fudAttackerName,
      emoteCooldownSec: this.emoteCooldownSec,
    });
  }
}
