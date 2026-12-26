import './style.css';
import { ACHIEVEMENTS, evaluateRunGrade } from './game/achievements';
import { DIFFICULTY_PRESETS, GAME_CONFIG, MARKET_EVENTS } from './game/config';
import { GameEngine } from './game/engine';
import {
  fetchDailyLeaderboard,
  fetchGlobalLeaderboard,
  getLocalVisitorId,
  type CloudLeaderboardEntry,
} from './game/globalLeaderboard';
import { formatRecordDateTime, pickRandomTraderName } from './game/leaderboard';
import { MARKET_PALETTES } from './game/marketTheme';
import { buildInviteUrl, getInviteRoomCodeFromUrl } from './game/multiplayer';
import { SCENARIO_MAP, getTodayDailyDateKey } from './game/scenarios';
import {
  renderShareCardCanvas,
  shareOrDownloadCard,
  type ShareCardPayload,
} from './game/shareCard';
import { SKIN_CATALOG, drawPilotSprite, getSkinById } from './game/skins';
import {
  KNOWLEDGE_CARDS,
  KNOWLEDGE_CARD_MAP,
  KNOWLEDGE_CATEGORY_META,
  TRADER_QUOTES,
  type KnowledgeCategory,
  type QuizQuestion,
} from './game/stockKnowledge';
import type {
  DifficultyId,
  EmoteId,
  HudSnapshot,
  MultiPartyMode,
  RoomSnapshot,
  ScenarioId,
  SkinId,
  V3LabConfig,
} from './game/types';
import { renderMarginCallNoticeCanvas } from './game/v3/anchorReplay';
import {
  renderBreakupContractCanvas,
  type BondLeverageTier,
} from './game/v3/coPilotBond';
import type { LeverageTier } from './game/v3/leverageSlider';
import type { LiveTickerSymbol } from './game/v3/liveTickerTrack';
import {
  computeWhatIfReceipt,
  renderThermalReceiptCanvas,
  resolveMacroWeather,
  type MacroWeatherKind,
} from './game/v3/macroWeatherReceipt';
import {
  getRivalGhostFromUrl,
  renderBobaRevengeCertificateCanvas,
} from './game/v3/rivalGhost';
import type { ContractId } from './game/v3/roguelikeContracts';
import {
  decodeCustomChart,
  encodeCustomChart,
  extractCurveFromImageData,
  normalizeHandDrawnCurve,
  type CustomChartCurve,
  type Point2D,
} from './game/v3/snapChartTrack';
import {
  ENGINE_SOUND_CATALOG,
  HQ_DECOR_CATALOG,
  ROCKET_TRAIL_CATALOG,
  type EngineSoundStyleId,
  type HqDecorId,
  type RocketTrailStyleId,
} from './game/v3/tycoonHq';

function formatTime(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`找不到必要介面元素 #${id}`);
  }
  return el as T;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const canvas = getEl<HTMLCanvasElement>('game-canvas');

// HUD 元素
const hudPrice = getEl<HTMLSpanElement>('hud-price');
const hudChange = getEl<HTMLSpanElement>('hud-change');
const hudPlayerName = getEl<HTMLSpanElement>('hud-player-name');
const hudScore = getEl<HTMLSpanElement>('hud-score');
const hudBest = getEl<HTMLSpanElement>('hud-best');
const hudEvent = getEl<HTMLDivElement>('hud-event');
const hudEventIcon = getEl<HTMLSpanElement>('hud-event-icon');
const hudEventTitle = getEl<HTMLSpanElement>('hud-event-title');
const hudEventSub = getEl<HTMLSpanElement>('hud-event-sub');
const hudComboCard = getEl<HTMLDivElement>('hud-combo-card');
const hudCombo = getEl<HTMLSpanElement>('hud-combo');
const hudComboFill = getEl<HTMLDivElement>('hud-combo-fill');
const hudTime = getEl<HTMLSpanElement>('hud-time');
const launchHint = getEl<HTMLDivElement>('launch-hint');
const countdownOverlay = getEl<HTMLDivElement>('countdown-overlay');
const countdownNumber = getEl<HTMLSpanElement>('countdown-number');
const spectateBanner = getEl<HTMLDivElement>('spectate-banner');
const spectateTarget = getEl<HTMLElement>('spectate-target');
const buffBar = getEl<HTMLDivElement>('buff-bar');
const multiLiveBoard = getEl<HTMLElement>('multi-live-board');
const multiLiveList = getEl<HTMLDivElement>('multi-live-list');
const multiEmoteBar = getEl<HTMLDivElement>('multi-emote-bar');
const achievementToast = getEl<HTMLDivElement>('achievement-toast');

// Overlays
const overlayStart = getEl<HTMLElement>('overlay-start');
const overlayLobby = getEl<HTMLElement>('overlay-lobby');
const overlaySkins = getEl<HTMLElement>('overlay-skins');
const overlayLeaderboard = getEl<HTMLElement>('overlay-leaderboard');
const overlayCodex = getEl<HTMLElement>('overlay-codex');
const overlayShare = getEl<HTMLElement>('overlay-share');
const overlayQuiz = getEl<HTMLElement>('overlay-quiz');
const overlayPause = getEl<HTMLElement>('overlay-pause');
const overlayGameOver = getEl<HTMLElement>('overlay-gameover');
const startBest = getEl<HTMLElement>('start-best');
const startCodexProgress = getEl<HTMLElement>('start-codex-progress');
const inputStartName = getEl<HTMLInputElement>('input-start-name');
const btnRandomName = getEl<HTMLButtonElement>('btn-random-name');
const btnOpenSkins = getEl<HTMLButtonElement>('btn-open-skins');
const btnLobbySkins = getEl<HTMLButtonElement>('btn-lobby-skins');
const btnMarketTheme = getEl<HTMLButtonElement>('btn-market-theme');
const btnStartMarketTheme = getEl<HTMLButtonElement>('btn-start-market-theme');
const panelModeClassic = getEl<HTMLDivElement>('panel-mode-classic');
const panelModeDaily = getEl<HTMLDivElement>('panel-mode-daily');
const panelModeScenario = getEl<HTMLDivElement>('panel-mode-scenario');
const dailyDateLabel = getEl<HTMLSpanElement>('daily-date-label');
const btnStartLabel = getEl<HTMLSpanElement>('btn-start-label');
const startSkinPreview = getEl<HTMLCanvasElement>('start-skin-preview');
const skinStageCanvas = getEl<HTMLCanvasElement>('skin-stage-canvas');
const btnSkinTestThrust = getEl<HTMLButtonElement>('btn-skin-test-thrust');
const skinDetailName = getEl<HTMLElement>('skin-detail-name');
const skinDetailFlame = getEl<HTMLSpanElement>('skin-detail-flame');
const skinDetailTagline = getEl<HTMLParagraphElement>('skin-detail-tagline');
const skinGrid = getEl<HTMLDivElement>('skin-grid');
const btnSkinsDone = getEl<HTMLButtonElement>('btn-skins-done');
const quoteTicker = getEl<HTMLButtonElement>('quote-ticker');
const quoteText = getEl<HTMLSpanElement>('quote-text');

// 股海知識圖鑑 ＆ 段位成就元素
const codexHeaderArea = getEl<HTMLDivElement>('codex-header-area');
const codexProgressText = getEl<HTMLSpanElement>('codex-progress-text');
const codexProgressFill = getEl<HTMLDivElement>('codex-progress-fill');
const codexList = getEl<HTMLDivElement>('codex-list');
const achievementsPanel = getEl<HTMLDivElement>('achievements-panel');
const rankBannerCard = getEl<HTMLDivElement>('rank-banner-card');
const achievementsList = getEl<HTMLDivElement>('achievements-list');
const btnOpenCodex = getEl<HTMLButtonElement>('btn-open-codex');
const btnCodexQuiz = getEl<HTMLButtonElement>('btn-codex-quiz');
const btnCodexClose = getEl<HTMLButtonElement>('btn-codex-close');

// 戰報圖卡分享彈窗元素
const sharePreviewCanvas = getEl<HTMLCanvasElement>('share-preview-canvas');
const shareStatusHint = getEl<HTMLParagraphElement>('share-status-hint');
const btnShareCard = getEl<HTMLButtonElement>('btn-share-card');
const btnShareDownload = getEl<HTMLButtonElement>('btn-share-download');
const btnShareClose = getEl<HTMLButtonElement>('btn-share-close');

const quizBadge = getEl<HTMLDivElement>('quiz-badge');
const quizHeading = getEl<HTMLElement>('quiz-heading');
const quizQuestionEl = getEl<HTMLParagraphElement>('quiz-question');
const quizOptionsEl = getEl<HTMLDivElement>('quiz-options');
const quizFeedback = getEl<HTMLDivElement>('quiz-feedback');
const quizFeedbackTitle = getEl<HTMLDivElement>('quiz-feedback-title');
const quizFeedbackExplain = getEl<HTMLParagraphElement>('quiz-feedback-explain');
const btnQuizAction = getEl<HTMLButtonElement>('btn-quiz-action');
const btnQuizCancel = getEl<HTMLButtonElement>('btn-quiz-cancel');

// 結算盤後復盤與復活
const goReviewCard = getEl<HTMLDivElement>('go-review-card');
const goReviewNew = getEl<HTMLSpanElement>('go-review-new');
const goReviewIcon = getEl<HTMLSpanElement>('go-review-icon');
const goReviewTitle = getEl<HTMLElement>('go-review-title');
const goReviewEn = getEl<HTMLSpanElement>('go-review-en');
const goReviewBody = getEl<HTMLParagraphElement>('go-review-body');
const goReviewTip = getEl<HTMLDivElement>('go-review-tip');
const btnQuizRevive = getEl<HTMLButtonElement>('btn-quiz-revive');

// Game Over 數據
const goBadge = getEl<HTMLElement>('go-badge');
const goReason = getEl<HTMLElement>('go-reason');
const goGradePill = getEl<HTMLSpanElement>('go-grade-pill');
const goNewRecord = getEl<HTMLElement>('go-new-record');
const goHistoryCard = getEl<HTMLDivElement>('go-history-card');
const goHistoryTitle = getEl<HTMLElement>('go-history-title');
const goHistoryBody = getEl<HTMLParagraphElement>('go-history-body');
const goMultiPanel = getEl<HTMLDivElement>('go-multi-panel');
const goMultiStandings = getEl<HTMLDivElement>('go-multi-standings');
const goScore = getEl<HTMLElement>('go-score');
const goBest = getEl<HTMLElement>('go-best');
const goPeakPrice = getEl<HTMLElement>('go-peak-price');
const goFinalPrice = getEl<HTMLElement>('go-final-price');
const goMaxCombo = getEl<HTMLElement>('go-max-combo');
const goTime = getEl<HTMLElement>('go-time');
const btnRestartLabel = getEl<HTMLSpanElement>('btn-restart-label');
const btnRestartHint = getEl<HTMLSpanElement>('btn-restart-hint');

// Lobby 元素
const lobbyEntry = getEl<HTMLDivElement>('lobby-entry');
const lobbyRoom = getEl<HTMLDivElement>('lobby-room');
const inputNickname = getEl<HTMLInputElement>('input-nickname');
const inputRoomCode = getEl<HTMLInputElement>('input-room-code');
const btnCreateRoom = getEl<HTMLButtonElement>('btn-create-room');
const btnJoinRoom = getEl<HTMLButtonElement>('btn-join-room');
const lobbyRoomCodeEl = getEl<HTMLElement>('lobby-room-code');
const btnCopyInvite = getEl<HTMLButtonElement>('btn-copy-invite');
const lobbyDiffControls = getEl<HTMLDivElement>('lobby-diff-controls');
const lobbyDiffReadonly = getEl<HTMLDivElement>('lobby-diff-readonly');
const lobbyDiffLabel = getEl<HTMLElement>('lobby-diff-label');
const lobbyPartyModes = getEl<HTMLDivElement>('lobby-party-modes');
const lobbyPartyDesc = getEl<HTMLDivElement>('lobby-party-desc');
const lobbyMemberCount = getEl<HTMLSpanElement>('lobby-member-count');
const lobbyMembersList = getEl<HTMLDivElement>('lobby-members-list');
const lobbyStatusMsg = getEl<HTMLDivElement>('lobby-status-msg');
const btnLobbyStart = getEl<HTMLButtonElement>('btn-lobby-start');
const lobbyWaitPill = getEl<HTMLDivElement>('lobby-wait-pill');
const btnLobbyClose = getEl<HTMLButtonElement>('btn-lobby-close');

// Leaderboard 元素
const lbDiffFilterRow = getEl<HTMLDivElement>('lb-diff-filter-row');
const leaderboardList = getEl<HTMLDivElement>('leaderboard-list');
const btnLbRefresh = getEl<HTMLButtonElement>('btn-lb-refresh');
const btnLbClear = getEl<HTMLButtonElement>('btn-lb-clear');
const btnLbClose = getEl<HTMLButtonElement>('btn-lb-close');

// 主按鈕
const btnStart = getEl<HTMLButtonElement>('btn-start');
const btnOpenLobby = getEl<HTMLButtonElement>('btn-open-lobby');
const btnOpenLeaderboard = getEl<HTMLButtonElement>('btn-open-leaderboard');
const btnBgm = getEl<HTMLButtonElement>('btn-bgm');
const btnSfx = getEl<HTMLButtonElement>('btn-sfx');
const btnPause = getEl<HTMLButtonElement>('btn-pause');
const btnResume = getEl<HTMLButtonElement>('btn-resume');
const btnPauseRestart = getEl<HTMLButtonElement>('btn-pause-restart');
const btnRestart = getEl<HTMLButtonElement>('btn-restart');
const btnGoLeaderboard = getEl<HTMLButtonElement>('btn-go-leaderboard');
const btnMenu = getEl<HTMLButtonElement>('btn-menu');

// ==================== V3 3.0 新增 DOM 元素（全部宣告於 new GameEngine 之前，嚴禁 TDZ） ====================
const panelModeLab = getEl<HTMLDivElement>('panel-mode-lab');
const btnLabQuickLive = getEl<HTMLButtonElement>('btn-lab-quick-live');
const btnLabQuickSnap = getEl<HTMLButtonElement>('btn-lab-quick-snap');
const btnLabQuickOpen = getEl<HTMLButtonElement>('btn-lab-quick-open');
const btnLabQuickAll = getEl<HTMLButtonElement>('btn-lab-quick-all');

const skinsPanelWardrobe = getEl<HTMLDivElement>('skins-panel-wardrobe');
const skinsPanelHq = getEl<HTMLDivElement>('skins-panel-hq');
const hqSummaryCard = getEl<HTMLDivElement>('hq-summary-card');
const hqDecorGrid = getEl<HTMLDivElement>('hq-decor-grid');
const hqTrailGrid = getEl<HTMLDivElement>('hq-trail-grid');
const hqSoundGrid = getEl<HTMLDivElement>('hq-sound-grid');

const v3NewsTicker = getEl<HTMLDivElement>('v3-news-ticker');
const v3NewsTickerBadge = getEl<HTMLSpanElement>('v3-news-ticker-badge');
const v3NewsTickerText = getEl<HTMLSpanElement>('v3-news-ticker-text');
const v3LeverageBar = getEl<HTMLDivElement>('v3-leverage-bar');
const v3LevStatus = getEl<HTMLSpanElement>('v3-lev-status');
const v3CopilotBar = getEl<HTMLDivElement>('v3-copilot-bar');
const v3CopilotRole = getEl<HTMLSpanElement>('v3-copilot-role');
const btnCopilotInsurance = getEl<HTMLButtonElement>('btn-copilot-insurance');
const v3MoleBar = getEl<HTMLDivElement>('v3-mole-bar');
const v3MoleRole = getEl<HTMLSpanElement>('v3-mole-role');
const v3MoleCap = getEl<HTMLSpanElement>('v3-mole-cap');
const v3MoleActions = getEl<HTMLDivElement>('v3-mole-actions');
const btnMoleSabotageCrash = getEl<HTMLButtonElement>('btn-mole-sabotage-crash');
const btnMoleSabotageFake = getEl<HTMLButtonElement>('btn-mole-sabotage-fake');
const v3BettingPanel = getEl<HTMLElement>('v3-betting-panel');
const v3BetChips = getEl<HTMLSpanElement>('v3-bet-chips');
const v3BetSnipeStatus = getEl<HTMLDivElement>('v3-bet-snipe-status');
const v3BetTargets = getEl<HTMLDivElement>('v3-bet-targets');

const overlayV3Lab = getEl<HTMLElement>('overlay-v3-lab');
const v3LabPanelGameplay = getEl<HTMLDivElement>('v3-lab-panel-gameplay');
const v3LabPanelMarket = getEl<HTMLDivElement>('v3-lab-panel-market');
const v3LabPanelSensors = getEl<HTMLDivElement>('v3-lab-panel-sensors');
const btnLabEnableAll = getEl<HTMLButtonElement>('btn-lab-enable-all');
const btnLabReset = getEl<HTMLButtonElement>('btn-lab-reset');
const btnLabStartRun = getEl<HTMLButtonElement>('btn-lab-start-run');
const btnLabDemoCopilot = getEl<HTMLButtonElement>('btn-lab-demo-copilot');
const btnLabDemoMole = getEl<HTMLButtonElement>('btn-lab-demo-mole');
const btnV3LabClose = getEl<HTMLButtonElement>('btn-v3-lab-close');
const inputSnapChartFile = getEl<HTMLInputElement>('input-snap-chart-file');
const snapDrawCanvas = getEl<HTMLCanvasElement>('snap-draw-canvas');
const btnSnapClear = getEl<HTMLButtonElement>('btn-snap-clear');
const snapChartStatus = getEl<HTMLDivElement>('snap-chart-status');
const btnSnapLaunch = getEl<HTMLButtonElement>('btn-snap-launch');
const btnSnapCopyUrl = getEl<HTMLButtonElement>('btn-snap-copy-url');
const btnSensorMic = getEl<HTMLButtonElement>('btn-sensor-mic');
const sensorMicMeterFill = getEl<HTMLDivElement>('sensor-mic-meter-fill');
const inputMicSens = getEl<HTMLInputElement>('input-mic-sens');
const sensorMicStatus = getEl<HTMLDivElement>('sensor-mic-status');
const btnSensorTilt = getEl<HTMLButtonElement>('btn-sensor-tilt');
const sensorTiltStatus = getEl<HTMLDivElement>('sensor-tilt-status');
const btnSensorVoice = getEl<HTMLButtonElement>('btn-sensor-voice');

const overlayRoguelike = getEl<HTMLElement>('overlay-roguelike');
const roguelikeChoicesEl = getEl<HTMLDivElement>('roguelike-choices');
const overlayMoleMeeting = getEl<HTMLElement>('overlay-mole-meeting');
const moleMeetingTitle = getEl<HTMLElement>('mole-meeting-title');
const moleMeetingTimer = getEl<HTMLDivElement>('mole-meeting-timer');
const moleMeetingList = getEl<HTMLDivElement>('mole-meeting-list');
const btnMoleVoteSkip = getEl<HTMLButtonElement>('btn-mole-vote-skip');

const overlayV3Media = getEl<HTMLElement>('overlay-v3-media');
const v3MediaCanvas = getEl<HTMLCanvasElement>('v3-media-canvas');
const v3MediaHint = getEl<HTMLParagraphElement>('v3-media-hint');
const btnV3MediaDownload = getEl<HTMLButtonElement>('btn-v3-media-download');
const btnV3MediaClose = getEl<HTMLButtonElement>('btn-v3-media-close');

const inputGoEpitaph = getEl<HTMLInputElement>('input-go-epitaph');
const btnGoPlantTombstone = getEl<HTMLButtonElement>('btn-go-plant-tombstone');
const goTombstoneFeedback = getEl<HTMLDivElement>('go-tombstone-feedback');
const btnGoReplay = getEl<HTMLButtonElement>('btn-go-replay');
const btnGoReceipt = getEl<HTMLButtonElement>('btn-go-receipt');
const btnGoGhostLink = getEl<HTMLButtonElement>('btn-go-ghost-link');

type StartTabKey = 'classic' | 'daily' | 'scenario' | 'lab';
type SkinsTabKey = 'wardrobe' | 'hq';
type V3LabTabKey = 'gameplay' | 'market' | 'sensors';
type V3MediaTabKey = 'replay' | 'receipt' | 'margin_call' | 'breakup' | 'boba';

let lastEventClass = 'event-normal';
let currentLbScope: 'global' | 'daily' | 'local' = 'global';
let currentLbFilter: DifficultyId | 'all' = 'all';
let currentCodexView: 'codex' | 'achievements' = 'codex';
let currentCodexFilter: KnowledgeCategory | 'all' = 'all';
let selectedRunTab: StartTabKey = 'classic';
let selectedScenarioId: ScenarioId = 'covid_2020';
let clearConfirmPending = false;
let lobbyModalOpen = false;
let skinsModalOpen = false;
let skinsReturnTarget: 'start' | 'lobby' = 'start';
let leaderboardModalOpen = false;
let codexModalOpen = false;
let shareModalOpen = false;
let quizModalOpen = false;
let v3LabModalOpen = false;
let v3MediaModalOpen = false;
let currentV3MediaTab: V3MediaTabKey = 'replay';
let activeCustomCurve: CustomChartCurve | null = null;
let handDrawPoints: Point2D[] = [];
let isDrawingSnap = false;
let v3ReplayRafId: number | null = null;
let lastRoguelikeSignature = '';
let lastMoleMeetingSignature = '';
let lastBetRenderSignature = '';
let lastGameOverSessionKey = '';
let activeQuiz: QuizQuestion | null = null;
let activeQuizIsRevive = false;
let activeQuizWonRevive = false;
let lastKnownPhase: HudSnapshot['phase'] = 'menu';
let lastHudSnapshot: HudSnapshot | null = null;
let lastSharePayload: ShareCardPayload | null = null;
let lastAchToastSignature = '';
let achToastTimer: number | null = null;
let quoteIndex = Math.floor(Math.random() * TRADER_QUOTES.length);

interface StageSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

let skinStageRafId: number | null = null;
let skinStageThrusting = false;
let skinStageSparks: StageSpark[] = [];
let lastDrawnAvatarSkin: SkinId | null = null;

function syncBuffBar(snap: HudSnapshot): void {
  if (snap.phase !== 'playing' || snap.awaitingLaunch || snap.countdownSec !== null) {
    buffBar.classList.add('hidden');
    return;
  }

  const b = snap.buffs;
  const pills: string[] = [];

  if (b.hasShield) {
    pills.push('<div class="buff-pill buff-shield"><span>🛡️ 避險護盾</span><span class="mono">免死x1</span></div>');
  }
  if (b.turboSec > 0) {
    const pct = Math.min(100, Math.round((b.turboSec / GAME_CONFIG.powerups.turboDurationSec) * 100));
    pills.push(
      `<div class="buff-pill buff-turbo"><span>⚡ 槓桿x2</span><span class="mono">${b.turboSec.toFixed(1)}s</span><span class="buff-bar-mini"><i style="width:${pct}%"></i></span></div>`
    );
  }
  if (b.qeSec > 0) {
    const pct = Math.min(100, Math.round((b.qeSec / GAME_CONFIG.powerups.qeDurationSec) * 100));
    pills.push(
      `<div class="buff-pill buff-qe"><span>📈 QE +35%</span><span class="mono">${b.qeSec.toFixed(1)}s</span><span class="buff-bar-mini"><i style="width:${pct}%"></i></span></div>`
    );
  }
  if (b.magnetSec > 0) {
    const pct = Math.min(100, Math.round((b.magnetSec / GAME_CONFIG.powerups.magnetDurationSec) * 100));
    pills.push(
      `<div class="buff-pill buff-magnet"><span>🧲 磁鐵</span><span class="mono">${b.magnetSec.toFixed(1)}s</span><span class="buff-bar-mini"><i style="width:${pct}%"></i></span></div>`
    );
  }
  if (b.slowMoSec > 0) {
    const pct = Math.min(100, Math.round((b.slowMoSec / GAME_CONFIG.powerups.slowMoDurationSec) * 100));
    pills.push(
      `<div class="buff-pill buff-slow"><span>🐢 慢動作</span><span class="mono">${b.slowMoSec.toFixed(1)}s</span><span class="buff-bar-mini"><i style="width:${pct}%"></i></span></div>`
    );
  }

  buffBar.classList.toggle('hidden', pills.length === 0);
  if (pills.length > 0) {
    buffBar.innerHTML = pills.join('');
  }
}

function syncAudioButtons(bgmOn: boolean, sfxOn: boolean): void {
  btnBgm.textContent = '🎵';
  btnBgm.classList.toggle('audio-on', bgmOn);
  btnBgm.classList.toggle('audio-off', !bgmOn);
  btnBgm.setAttribute('aria-pressed', String(bgmOn));
  btnBgm.title = bgmOn ? '關閉背景音樂 (B)' : '開啟背景音樂 (B)';

  btnSfx.textContent = sfxOn ? '🔊' : '🔇';
  btnSfx.classList.toggle('audio-on', sfxOn);
  btnSfx.classList.toggle('audio-off', !sfxOn);
  btnSfx.setAttribute('aria-pressed', String(sfxOn));
  btnSfx.title = sfxOn ? '關閉遊戲音效 (M)' : '開啟遊戲音效 (M)';
}

function renderCloudRows(
  entries: CloudLeaderboardEntry[],
  emptyText: string,
  offline: boolean
): void {
  if (offline) {
    leaderboardList.innerHTML =
      '<div class="lb-empty">目前無法連線至全服排行榜，請檢查網路或切至「📱 本機紀錄」檢視。</div>';
    return;
  }
  if (entries.length === 0) {
    leaderboardList.innerHTML = `<div class="lb-empty">${escapeHtml(emptyText)}</div>`;
    return;
  }

  const selfVisitorId = getLocalVisitorId();
  leaderboardList.innerHTML = entries
    .map((rec, idx) => {
      const rank = idx + 1;
      const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
      const skin = getSkinById(rec.skinId);
      const diffLabel = DIFFICULTY_PRESETS[rec.difficulty]?.label ?? rec.difficulty;
      const isSelf = rec.visitorId === selfVisitorId;
      const dateStr = formatRecordDateTime(new Date(rec.playedAtMs).toISOString());

      return `
        <div class="lb-row ${rank === 1 ? 'rank-1' : ''} ${isSelf ? 'is-self' : ''}">
          <div class="lb-rank">${medal}</div>
          <div class="lb-main">
            <div class="lb-top-line">
              <span class="mono lb-score">${rec.score.toLocaleString()}</span>
              <span class="lb-pill">${skin.badge} ${escapeHtml(rec.playerName)}${isSelf ? '（你）' : ''}</span>
              <span class="lb-pill">${rec.rankIcon} ${escapeHtml(rec.rankName)}</span>
              ${rec.titleText ? `<span class="lb-pill mode-multi">${escapeHtml(rec.titleText)}</span>` : ''}
            </div>
            <div class="lb-meta">
              <span class="lb-pill diff-${rec.difficulty}">${escapeHtml(diffLabel)}</span>
              <span>最高 $${rec.peakPrice.toFixed(2)}</span>
              <span>倍率 x${rec.maxCombo.toFixed(1)}</span>
              <span>存活 ${formatTime(rec.elapsedSec)}</span>
            </div>
          </div>
          <div class="lb-date">${dateStr}</div>
        </div>
      `;
    })
    .join('');
}

async function renderLeaderboard(forceRefresh = false): Promise<void> {
  const isLocal = currentLbScope === 'local';
  const isDaily = currentLbScope === 'daily';

  lbDiffFilterRow.classList.toggle('hidden', isDaily);
  btnLbClear.classList.toggle('hidden', !isLocal);
  btnLbRefresh.classList.toggle('hidden', isLocal);

  if (currentLbScope === 'global') {
    leaderboardList.innerHTML = '<div class="lb-empty">正在載入全球全服英雄榜…</div>';
    const res = await fetchGlobalLeaderboard(currentLbFilter, forceRefresh);
    renderCloudRows(
      res.entries,
      '目前尚無全服成績，快成為全球第一位上榜的股海傳奇！',
      res.offline
    );
    return;
  }

  if (currentLbScope === 'daily') {
    const today = getTodayDailyDateKey();
    leaderboardList.innerHTML = `<div class="lb-empty">正在載入 ${today} 今日統一挑戰榜…</div>`;
    const res = await fetchDailyLeaderboard(today, forceRefresh);
    renderCloudRows(
      res.entries,
      `${today} 今日挑戰盤還沒人登榜，馬上起飛搶下今日股神！`,
      res.offline
    );
    return;
  }

  const records = engine.getLeaderboardRecords(currentLbFilter);
  if (records.length === 0) {
    leaderboardList.innerHTML =
      '<div class="lb-empty">目前還沒有本機高分紀錄，快起飛創下第一筆歷史成績吧！</div>';
    return;
  }

  leaderboardList.innerHTML = records
    .map((rec, idx) => {
      const rank = idx + 1;
      const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
      const diffLabel = DIFFICULTY_PRESETS[rec.difficulty]?.label ?? rec.difficulty;
      const modeTag =
        rec.mode === 'multi'
          ? '<span class="lb-pill mode-multi">👥 多人</span>'
          : '<span class="lb-pill">單人</span>';
      const dateStr = formatRecordDateTime(rec.playedAtIso);

      return `
        <div class="lb-row ${rank === 1 ? 'rank-1' : ''}">
          <div class="lb-rank">${medal}</div>
          <div class="lb-main">
            <div class="lb-top-line">
              <span class="mono lb-score">${rec.score.toLocaleString()}</span>
              <span class="lb-pill diff-${rec.difficulty}">${escapeHtml(diffLabel)}</span>
              ${modeTag}
              <span class="lb-pill">${escapeHtml(rec.playerName)}</span>
            </div>
            <div class="lb-meta">
              <span>最高 $${rec.peakPrice.toFixed(2)}</span>
              <span>倍率 x${rec.maxCombo.toFixed(1)}</span>
              <span>存活 ${formatTime(rec.elapsedSec)}</span>
            </div>
          </div>
          <div class="lb-date">${dateStr}</div>
        </div>
      `;
    })
    .join('');
}

function syncRoomUi(snap: RoomSnapshot): void {
  const inRoom = snap.status === 'in_room' || snap.status === 'playing';
  lobbyEntry.classList.toggle('hidden', inRoom);
  lobbyRoom.classList.toggle('hidden', !inRoom);

  if (snap.status === 'playing') {
    lobbyModalOpen = false;
    overlayLobby.classList.add('hidden');
  }

  if (snap.status === 'connecting') {
    lobbyStatusMsg.textContent = snap.isHost
      ? '正在建立 P2P 房間並取得房號…'
      : `正在連線至房間 ${snap.roomCode}…`;
    lobbyStatusMsg.classList.remove('hidden', 'error');
  } else if (snap.status === 'error' && snap.errorMessage) {
    lobbyStatusMsg.textContent = snap.errorMessage;
    lobbyStatusMsg.classList.remove('hidden');
    lobbyStatusMsg.classList.add('error');
  } else if (inRoom) {
    lobbyStatusMsg.classList.add('hidden');
  }

  if (inRoom) {
    lobbyRoomCodeEl.textContent = snap.roomCode;
    lobbyMemberCount.textContent = `${snap.members.length} / 6`;

    lobbyDiffControls.classList.toggle('hidden', !snap.isHost);
    lobbyDiffReadonly.classList.toggle('hidden', snap.isHost);
    lobbyDiffLabel.textContent = DIFFICULTY_PRESETS[snap.difficulty].label;

    const partyDescMap: Record<MultiPartyMode, string> = {
      brawl: '加入「💣 利空炸彈」互整對手、淘汰可玩地下盤口，並支援 1~4 表情彈幕',
      copilot: '雙人綁繩共乘一艘火箭！一人控油門閃躲、一人狂拉 1x~100x 槓桿與保險，爆倉吐絕交協議書',
      mole: '秘密抽出 1 名主力內鬼暗中放閃崩割隊友，每 25 秒緊急股東大會 6 秒公投踢人！',
    };
    lobbyPartyDesc.textContent = partyDescMap[snap.partyMode] ?? partyDescMap.brawl;
    lobbyPartyModes.querySelectorAll<HTMLButtonElement>('.party-mode-btn').forEach((btn) => {
      btn.disabled = !snap.isHost;
      btn.classList.toggle('active', btn.dataset.partyMode === snap.partyMode);
    });

    lobbyDiffButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lobbyDiff === snap.difficulty);
    });

    lobbyMembersList.innerHTML = snap.members
      .map((m) => {
        const mSkin = getSkinById(m.skinId);
        return `
          <div class="member-item">
            <div class="member-left">
              <span class="color-dot" style="background:${m.color}"></span>
              <span>${escapeHtml(m.name)}${m.id === snap.selfId ? '（你）' : ''}</span>
              <span class="member-skin-pill">${mSkin.badge} ${escapeHtml(mSkin.name)}</span>
            </div>
            ${m.isHost ? '<span class="host-tag">HOST</span>' : '<span class="lb-pill">就緒</span>'}
          </div>
        `;
      })
      .join('');

    btnLobbyStart.classList.toggle('hidden', !snap.isHost);
    lobbyWaitPill.classList.toggle('hidden', snap.isHost);
    btnLobbyClose.textContent = '離開房間';
  } else {
    btnLobbyStart.classList.add('hidden');
    lobbyWaitPill.classList.add('hidden');
    btnLobbyClose.textContent = '返回首頁';
  }
}

function showAchievementToast(messages: string[]): void {
  if (messages.length === 0) return;
  const sig = messages.join('|');
  if (sig === lastAchToastSignature) return;
  lastAchToastSignature = sig;

  achievementToast.textContent = `🏆 ${messages.join(' ・ ')}`;
  achievementToast.classList.remove('hidden');
  if (achToastTimer !== null) {
    clearTimeout(achToastTimer);
  }
  achToastTimer = window.setTimeout(() => {
    achievementToast.classList.add('hidden');
  }, 4200);
}

function syncMarketThemeButtons(scheme: HudSnapshot['marketTheme']): void {
  const pal = MARKET_PALETTES[scheme];
  btnMarketTheme.textContent = scheme === 'tw' ? '🇹🇼' : '🇺🇸';
  btnStartMarketTheme.textContent = pal.shortLabel;
}

function syncHud(snap: HudSnapshot): void {
  lastKnownPhase = snap.phase;
  lastHudSnapshot = snap;
  syncMarketThemeButtons(snap.marketTheme);

  // 股價與漲跌幅
  hudPrice.textContent = `$${snap.price.toFixed(2)}`;
  const isPositive = snap.changePct >= 0;
  hudChange.textContent = `${isPositive ? '▲' : '▼'} ${isPositive ? '+' : ''}${snap.changePct.toFixed(2)}%`;
  hudChange.classList.toggle('up', isPositive);
  hudChange.classList.toggle('down', !isPositive);

  // 分數、最高分、玩家代號、皮膚頭像與圖鑑解鎖進度
  hudScore.textContent = snap.score.toLocaleString();
  hudBest.textContent = snap.bestScore.toLocaleString();
  startBest.textContent = snap.bestScore.toLocaleString();
  const activeSkin = getSkinById(snap.skinId);
  hudPlayerName.textContent = `${activeSkin.badge} ${snap.playerName} ${snap.rankIcon}`;
  startCodexProgress.textContent = `${snap.codexUnlockedCount}/${snap.codexTotalCount}`;
  drawStartAvatarPreview(snap.skinId);

  // 市場事件快訊（歷史戰役模式優先顯示歷史波段標題）
  const meta = MARKET_EVENTS[snap.eventType];
  if (lastEventClass !== meta.cssClass) {
    hudEvent.classList.remove(lastEventClass);
    hudEvent.classList.add(meta.cssClass);
    lastEventClass = meta.cssClass;
  }
  const scBanner = snap.scenarioBanner;
  if (scBanner && snap.phase === 'playing') {
    const sc = snap.scenarioId ? SCENARIO_MAP[snap.scenarioId] : null;
    hudEventIcon.textContent = sc ? sc.icon : meta.icon;
    hudEventTitle.textContent = `${scBanner.title} (${Math.round(snap.scenarioProgress * 100)}%)`;
    hudEventSub.textContent = scBanner.subtitle;
  } else {
    hudEventIcon.textContent = snap.runKind === 'daily' && snap.phase === 'playing' ? '📅' : meta.icon;
    hudEventTitle.textContent =
      snap.runKind === 'daily' && snap.phase === 'playing'
        ? `每日統一盤 ${snap.dailyDateKey}｜${meta.title}`
        : meta.title;
    hudEventSub.textContent = meta.subtitle;
  }

  // 跟單倍率與進度條
  hudCombo.textContent = `x${snap.combo.toFixed(1)}`;
  hudComboFill.style.width = `${Math.round(snap.comboCharge * 100)}%`;
  hudComboCard.classList.toggle('active-alpha', snap.inAlphaZone);

  // 存活時間
  hudTime.textContent = formatTime(snap.elapsedSec);

  // 起飛引導條、同步倒數與觀戰提示
  launchHint.classList.toggle('hidden', !snap.awaitingLaunch);

  const showCountdown = snap.phase === 'playing' && snap.countdownSec !== null;
  countdownOverlay.classList.toggle('hidden', !showCountdown);
  if (showCountdown && snap.countdownSec !== null) {
    countdownNumber.textContent = String(snap.countdownSec);
  }

  const showSpectate = snap.phase === 'playing' && Boolean(snap.spectatingName);
  spectateBanner.classList.toggle('hidden', !showSpectate);
  if (snap.spectatingName) {
    spectateTarget.textContent = snap.spectatingName;
  }

  // 生效中金融道具 Buff 狀態列
  syncBuffBar(snap);

  // 多人模式右側即時存活排行
  const showLiveMulti = snap.mode === 'multi' && snap.phase === 'playing' && snap.liveStandings.length > 0;
  multiLiveBoard.classList.toggle('hidden', !showLiveMulti);
  if (showLiveMulti) {
    multiLiveList.innerHTML = snap.liveStandings
      .map((m) => {
        const isSelf = m.id === snap.selfId;
        return `
          <div class="multi-live-row ${m.alive ? '' : 'dead'} ${isSelf ? 'is-self' : ''}">
            <span class="multi-live-name">
              <span class="color-dot" style="background:${m.color}"></span>
              <span>${escapeHtml(m.name)}${isSelf ? ' (你)' : ''}</span>
            </span>
            <span class="mono">${m.alive ? '🚀' : '✕'} ${m.score}</span>
          </div>
        `;
      })
      .join('');
  }

  // 多人對戰底部表情快捷列（僅多人進行中且未觀戰時顯示）
  const showEmotes =
    snap.mode === 'multi' &&
    snap.phase === 'playing' &&
    !snap.spectatingName &&
    snap.countdownSec === null;
  multiEmoteBar.classList.toggle('hidden', !showEmotes);
  if (showEmotes) {
    const cooling = snap.emoteCooldownSec > 0;
    multiEmoteBar.querySelectorAll<HTMLButtonElement>('.emote-btn').forEach((b) => {
      b.disabled = cooling;
    });
  }

  // 新解鎖成就／段位晉升通知
  if (snap.newlyUnlockedAchievements.length > 0) {
    showAchievementToast(snap.newlyUnlockedAchievements);
  } else if (snap.phase === 'playing') {
    lastAchToastSignature = '';
  }

  // 覆蓋層管理
  overlayStart.classList.toggle(
    'hidden',
    snap.phase !== 'menu' ||
      lobbyModalOpen ||
      skinsModalOpen ||
      leaderboardModalOpen ||
      codexModalOpen ||
      shareModalOpen ||
      quizModalOpen ||
      v3LabModalOpen ||
      v3MediaModalOpen
  );
  overlayPause.classList.toggle('hidden', snap.phase !== 'paused');
  overlayGameOver.classList.toggle(
    'hidden',
    snap.phase !== 'gameover' ||
      skinsModalOpen ||
      leaderboardModalOpen ||
      codexModalOpen ||
      shareModalOpen ||
      quizModalOpen ||
      v3LabModalOpen ||
      v3MediaModalOpen
  );

  // ==================== 3.0 飛行中精巧 HUD（僅讀取 snap，絕不調用 engine） ====================
  const isActivelyPlaying = snap.phase === 'playing' && snap.countdownSec === null;

  // 1. 頂部新聞跑馬燈（優先序：鮑爾 > 對講機 > 財報雙岔路 > 實盤行情 > 台味名嘴）
  let tickerBadge = '';
  let tickerText = '';
  if (isActivelyPlaying) {
    if (snap.powellActive && snap.powellQuote) {
      tickerBadge = snap.powellPivotSec > 0 ? '💰 降息' : `🏦 鮑爾 (${snap.powellHits}/3)`;
      tickerText = snap.powellQuote;
    } else if (snap.squawkHeadline) {
      tickerBadge =
        snap.squawkCountdownSec > 0
          ? `📻 ${Math.ceil(snap.squawkCountdownSec)}s`
          : '📻 異變';
      tickerText = snap.squawkHeadline;
    } else if (snap.earningsForkBanner) {
      tickerBadge = '🎲 財報';
      tickerText = snap.earningsForkBanner;
    } else if (snap.liveTickerSymbol) {
      const liveTag = snap.liveTickerStatus === 'LIVE' ? '📡 LIVE' : '📡 SIM';
      tickerBadge = `${liveTag} ${snap.liveTickerSymbol}`;
      tickerText =
        snap.liveTickerPrice !== null
          ? `實盤參考價 $${snap.liveTickerPrice.toLocaleString(undefined, { maximumFractionDigits: 2 })}・${snap.macroWeatherIcon} ${snap.macroWeatherLabel}`
          : '連線實盤行情中…';
    } else if (snap.customChartName) {
      tickerBadge = '📸 套牢圖';
      tickerText = `正在飛行自訂地獄線：${snap.customChartName}`;
    } else if (snap.rivalGhostName) {
      tickerBadge = snap.rivalGhostAvenged ? '🧋 已打臉' : '👻 踢館';
      tickerText = snap.rivalGhostAvenged
        ? `你已成功反超宿敵 ${snap.rivalGhostName}！結算可領珍奶討債證書！`
        : `正在追擊宿敵影分身：${snap.rivalGhostName}`;
    } else if (snap.anchorTickerText) {
      tickerBadge = '📺 名嘴';
      tickerText = snap.anchorTickerText;
    }
  }
  v3NewsTicker.classList.toggle('hidden', !tickerText);
  if (tickerText) {
    v3NewsTickerBadge.textContent = tickerBadge;
    v3NewsTickerText.textContent = tickerText;
  }

  // 2. 1x~100x 槓桿拉桿
  const showLevBar =
    isActivelyPlaying &&
    !snap.spectatingName &&
    snap.v3LabConfig.enableLeverageSlider &&
    !snap.coPilotActive;
  v3LeverageBar.classList.toggle('hidden', !showLevBar);
  if (showLevBar) {
    v3LeverageBar.querySelectorAll<HTMLButtonElement>('.lev-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.lev) === snap.leverageTier);
    });
    v3LevStatus.textContent = snap.leverageWolfAura
      ? '🐺 華爾街之狼!'
      : snap.leverageSlippingDown
        ? '⏳ 滑價中'
        : snap.shortInvertActive
          ? `🙃 做空 ${snap.shortMarginCallSec.toFixed(1)}s`
          : '';
  }

  // 3. 雙人連帶保證船控制列
  const showCoPilot = isActivelyPlaying && snap.coPilotActive && !snap.spectatingName;
  v3CopilotBar.classList.toggle('hidden', !showCoPilot);
  if (showCoPilot) {
    v3CopilotRole.textContent =
      snap.coPilotRole === 'leverager' ? '⛓️ 槓桿手' : '⛓️ 連帶船';
    v3CopilotBar.querySelectorAll<HTMLButtonElement>('.copilot-lev-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.cplev) === snap.coPilotLeverage);
    });
    btnCopilotInsurance.disabled = snap.coPilotHasInsurance;
    btnCopilotInsurance.textContent = snap.coPilotHasInsurance ? '🛡️ 保險生效中' : '🛡️ 啟動保險';
  }

  // 4. 盤中內鬼狼人殺 HUD 與技能列
  const moleHud = snap.moleHud;
  const showMoleBar = isActivelyPlaying && snap.moleActive && Boolean(moleHud);
  v3MoleBar.classList.toggle('hidden', !showMoleBar);
  if (showMoleBar && moleHud) {
    const isMole = moleHud.viewerRole === 'insider_mole';
    v3MoleRole.textContent = isMole ? '🕵️ 你是主力內鬼' : '🐂 你是多頭散戶';
    v3MoleCap.textContent = `市值 ${Math.floor(moleHud.teamMarketCap)}/${moleHud.targetMarketCap}`;
    v3MoleActions.classList.toggle('hidden', !isMole);
    if (isMole) {
      const cd = moleHud.sabotageCooldownSec;
      const disabled = cd > 0;
      btnMoleSabotageCrash.disabled = disabled;
      btnMoleSabotageFake.disabled = disabled;
      btnMoleSabotageCrash.textContent = disabled ? `💣 閃崩 (${Math.ceil(cd)}s)` : '💣 偷襲閃崩';
      btnMoleSabotageFake.textContent = disabled ? `🎭 假突破 (${Math.ceil(cd)}s)` : '🎭 假突破';
    }
  }

  // 5. Roguelike 契約三選一彈窗
  const showRoguelike =
    snap.phase === 'playing' &&
    snap.roguelikeDraftPending &&
    snap.roguelikeDraftChoices.length > 0;
  overlayRoguelike.classList.toggle('hidden', !showRoguelike);
  if (showRoguelike) {
    const sig = snap.roguelikeDraftChoices.map((c) => c.id).join('|');
    if (sig !== lastRoguelikeSignature) {
      lastRoguelikeSignature = sig;
      roguelikeChoicesEl.innerHTML = snap.roguelikeDraftChoices
        .map(
          (c) => `
            <button type="button" class="roguelike-choice-card" data-contract-id="${c.id}" style="border-color:${c.themeColor}">
              <div class="rg-choice-head">
                <span>${c.icon} ${escapeHtml(c.name)}</span>
                <span class="lb-pill" style="color:${c.themeColor}">${c.rarity.toUpperCase()}</span>
              </div>
              <div class="rg-choice-buff">✦ 強化：${escapeHtml(c.buffDesc)}</div>
              <div class="rg-choice-drawback">⚠ 副作用：${escapeHtml(c.drawbackDesc)}</div>
            </button>
          `
        )
        .join('');
    }
  } else {
    lastRoguelikeSignature = '';
  }

  // 6. 緊急股東大會投票彈窗
  const showMoleMeeting =
    snap.phase === 'playing' && Boolean(moleHud && moleHud.meeting.active);
  overlayMoleMeeting.classList.toggle('hidden', !showMoleMeeting);
  if (showMoleMeeting && moleHud) {
    moleMeetingTitle.textContent = `第 ${moleHud.meeting.meetingNumber} 次緊急股東大會`;
    moleMeetingTimer.textContent = `剩餘 ${Math.max(0, Math.ceil(moleHud.meeting.remainingSec))} 秒`;
    const candidates = moleHud.participants.filter((p) => p.alive && !p.ejected);
    const votedTarget = moleHud.meeting.votes[snap.selfId] ?? moleHud.meeting.votes.local ?? '';
    const sig = `${moleHud.meeting.meetingNumber}|${votedTarget}|${candidates.map((c) => c.id).join(',')}`;
    if (sig !== lastMoleMeetingSignature) {
      lastMoleMeetingSignature = sig;
      moleMeetingList.innerHTML = candidates
        .map(
          (p) => `
            <button type="button" class="mole-vote-btn" data-vote-id="${p.id}" ${votedTarget ? 'disabled' : ''}>
              <span>${escapeHtml(p.name)}${p.id === snap.selfId || p.id === 'local' ? '（你）' : ''}</span>
              <span class="lb-pill">${votedTarget === p.id ? '✓ 已投他' : '投票踢出'}</span>
            </button>
          `
        )
        .join('');
      btnMoleVoteSkip.disabled = Boolean(votedTarget);
    }
  } else {
    lastMoleMeetingSignature = '';
  }

  // 7. 華爾街地下盤口（多人淘汰觀戰時）
  const showBetting =
    snap.mode === 'multi' && snap.phase === 'playing' && Boolean(snap.spectatingName);
  v3BettingPanel.classList.toggle('hidden', !showBetting);
  if (showBetting) {
    v3BetChips.textContent = `${snap.spectatorChips.toLocaleString()} 籌碼`;
    v3BetSnipeStatus.classList.toggle('hidden', !snap.activeSpotlightTargetName);
    if (snap.activeSpotlightTargetName) {
      v3BetSnipeStatus.textContent = `🔦 證交所聚光燈正鎖定：${snap.activeSpotlightTargetName}`;
    }
    const aliveTargets = snap.liveStandings.filter((m) => m.alive && m.id !== snap.selfId);
    const betSig = `${snap.spectatorChips}|${aliveTargets.map((m) => m.id).join(',')}`;
    if (betSig !== lastBetRenderSignature) {
      lastBetRenderSignature = betSig;
      v3BetTargets.innerHTML =
        aliveTargets.length === 0
          ? '<div class="v3-sensor-sub">等待本局結算…</div>'
          : aliveTargets
              .map(
                (m) => `
                  <div class="v3-bet-row">
                    <span>${escapeHtml(m.name)}</span>
                    <div class="v3-bet-btns">
                      <button type="button" class="v3-bet-action-btn" data-bet-crash="${m.id}">押爆倉 200</button>
                      <button type="button" class="v3-bet-action-btn" data-bet-snipe="${m.id}">🔦 狙擊 250</button>
                    </div>
                  </div>
                `
              )
              .join('');
    }
  } else {
    lastBetRenderSignature = '';
  }

  // 8. 體感麥克風即時音量條同步
  if (v3LabModalOpen) {
    sensorMicMeterFill.style.width = `${Math.round(Math.min(1, snap.micVolume) * 100)}%`;
    btnSensorMic.classList.toggle('active', snap.micModeActive);
    btnSensorMic.textContent = snap.micModeActive ? '收音中' : '未啟用';
    btnSensorTilt.classList.toggle('active', snap.tiltModeActive);
    btnSensorTilt.textContent = snap.tiltModeActive ? '已啟用' : '未啟用';
    btnSensorVoice.classList.toggle('active', snap.v3LabConfig.enableVoiceComments);
    btnSensorVoice.textContent = snap.v3LabConfig.enableVoiceComments ? '已開啟' : '已關閉';
  }

  // 暫停按鈕在多人模式下隱藏
  btnPause.classList.toggle('hidden', snap.mode === 'multi');
  btnPause.textContent = snap.phase === 'paused' ? '▶' : '⏸';
  syncAudioButtons(snap.bgmEnabled, snap.sfxEnabled);

  if (snap.phase === 'gameover') {
    const sessionKey = `${snap.score}|${snap.elapsedSec.toFixed(1)}|${snap.hitReason}`;
    if (sessionKey !== lastGameOverSessionKey) {
      lastGameOverSessionKey = sessionKey;
      inputGoEpitaph.value = '';
      btnGoPlantTombstone.disabled = false;
      btnGoPlantTombstone.textContent = '立碑';
      goTombstoneFeedback.classList.add('hidden');
      btnGoGhostLink.textContent = '👻 踢館連結';
    }
    const isMulti = snap.mode === 'multi';
    const sc = snap.runKind === 'scenario' && snap.scenarioId ? SCENARIO_MAP[snap.scenarioId] : null;
    goBadge.textContent = isMulti
      ? 'MULTIPLAYER MATCH // 多人對戰結算'
      : snap.runKind === 'daily'
        ? `DAILY MARKET // ${snap.dailyDateKey} 今日統一盤`
        : sc
          ? `HISTORY SCENARIO // ${sc.name}`
          : 'LIQUIDATED // 爆倉出局';
    goReason.textContent = snap.hitReason || '偏離軌跡・爆倉出局';

    const gradeRes = evaluateRunGrade(snap.score, snap.maxCombo, snap.elapsedSec);
    goGradePill.textContent = `操盤評級 ${gradeRes.grade}`;
    goGradePill.style.borderColor = gradeRes.color;
    goGradePill.style.color = gradeRes.color;

    goNewRecord.classList.toggle('hidden', !snap.isNewRecord);

    // 歷史戰役真相小卡
    goHistoryCard.classList.toggle('hidden', !sc);
    if (sc) {
      goHistoryTitle.textContent = `${sc.icon} ${sc.name}（${sc.year}）`;
      goHistoryBody.textContent = sc.historyFact;
    }
    goScore.textContent = snap.score.toLocaleString();
    goBest.textContent = snap.bestScore.toLocaleString();
    goPeakPrice.textContent = `$${snap.peakPrice.toFixed(2)}`;
    goFinalPrice.textContent = `$${snap.price.toFixed(2)}`;
    goFinalPrice.classList.toggle('up-text', snap.price >= 100);
    goFinalPrice.classList.toggle('down-text', snap.price < 100);
    goMaxCombo.textContent = `x${snap.maxCombo.toFixed(1)}`;
    goTime.textContent = formatTime(snap.elapsedSec);

    // 盤後復盤股票知識小卡
    const reviewCard = snap.reviewCardId ? KNOWLEDGE_CARD_MAP[snap.reviewCardId] : null;
    goReviewCard.classList.toggle('hidden', !reviewCard);
    if (reviewCard) {
      goReviewNew.classList.toggle('hidden', !snap.reviewCardIsNew);
      goReviewIcon.textContent = reviewCard.icon;
      goReviewTitle.textContent = reviewCard.title;
      goReviewEn.textContent = reviewCard.enName;
      goReviewBody.textContent = `${reviewCard.oneLiner} ${reviewCard.plainExplain}`;
      goReviewTip.textContent = `💡 ${reviewCard.rookieTip}`;
    }

    // 單人模式爆倉「知識問答復活一次」按鈕
    btnQuizRevive.classList.toggle('hidden', !snap.canQuizRevive);

    // 多人結算名次表
    goMultiPanel.classList.toggle('hidden', !isMulti || snap.liveStandings.length === 0);
    if (isMulti && snap.liveStandings.length > 0) {
      goMultiStandings.innerHTML = snap.liveStandings
        .map((m, idx) => {
          const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
          return `
            <div class="go-standing-row ${idx === 0 ? 'winner' : ''}">
              <div class="go-standing-left">
                <span>${medal}</span>
                <span class="color-dot" style="background:${m.color}"></span>
                <span>${escapeHtml(m.name)}</span>
              </div>
              <div class="go-standing-right">
                <span>${m.score.toLocaleString()}</span>
                <span class="lb-pill">${formatTime(m.elapsedSec)}</span>
              </div>
            </div>
          `;
        })
        .join('');
    }

    if (isMulti) {
      btnRestart.disabled = !snap.isHost;
      btnRestartLabel.textContent = snap.isHost ? '全員再戰一局' : '等待房主開下一局…';
      btnRestartHint.classList.toggle('hidden', !snap.isHost);
      btnRestartHint.textContent = 'SPACE';
      btnMenu.textContent = '離開房間';
    } else {
      btnRestart.disabled = false;
      btnRestartLabel.textContent = '一鍵重來';
      btnRestartHint.classList.remove('hidden');
      btnRestartHint.textContent = 'SPACE / R';
      btnMenu.textContent = '首頁';
    }
  }
}

const engine = new GameEngine(canvas, {
  onHudUpdate: syncHud,
  onRoomUpdate: syncRoomUi,
  onRecordsChange: () => {
    if (leaderboardModalOpen) {
      renderLeaderboard();
    }
  },
});

// 預填上次儲存的玩家暱稱（首頁與多人大廳雙向即時同步）與首頁金句
function syncNameInputs(savedName: string, skipEl?: HTMLInputElement): void {
  if (skipEl !== inputStartName) {
    inputStartName.value = savedName === '交易員' ? '' : savedName;
  }
  if (skipEl !== inputNickname) {
    inputNickname.value = savedName;
  }
}

syncNameInputs(engine.getPlayerName());
quoteText.textContent = TRADER_QUOTES[quoteIndex];

inputStartName.addEventListener('input', () => {
  const saved = engine.setPlayerName(inputStartName.value);
  inputNickname.value = saved;
});

inputStartName.addEventListener('blur', () => {
  const saved = engine.setPlayerName(inputStartName.value);
  syncNameInputs(saved);
});

inputStartName.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    const saved = engine.setPlayerName(inputStartName.value);
    syncNameInputs(saved);
    inputStartName.blur();
    engine.playUiClick();
    engine.startNewGame(false);
  }
});

inputNickname.addEventListener('input', () => {
  const saved = engine.setPlayerName(inputNickname.value);
  inputStartName.value = saved === '交易員' ? '' : saved;
});

btnRandomName.addEventListener('click', () => {
  engine.playUiClick();
  const next = pickRandomTraderName(engine.getPlayerName());
  const saved = engine.setPlayerName(next);
  inputStartName.value = saved;
  inputNickname.value = saved;
});

quoteTicker.addEventListener('click', () => {
  engine.playUiClick();
  quoteIndex = (quoteIndex + 1) % TRADER_QUOTES.length;
  quoteText.textContent = TRADER_QUOTES[quoteIndex];
});

// ==================== 人物造型與皮膚衣櫃 ====================

function drawStartAvatarPreview(skinId: SkinId): void {
  if (lastDrawnAvatarSkin === skinId) return;
  lastDrawnAvatarSkin = skinId;
  const ctx = startSkinPreview.getContext('2d');
  if (!ctx) return;

  const w = startSkinPreview.width;
  const h = startSkinPreview.height;
  ctx.clearRect(0, 0, w, h);

  const skin = getSkinById(skinId);
  ctx.save();
  ctx.translate(w * 0.54, h * 0.58);
  ctx.rotate(-0.12);
  drawPilotSprite(ctx, skin, {
    timeSec: 1.2,
    thrusting: true,
    trend: 'up',
    vy: -40,
    scale: 1.15,
  });
  ctx.restore();
}

function updateSkinDetailPanel(skinId: SkinId): void {
  const skin = getSkinById(skinId);
  skinDetailName.textContent = `${skin.badge} ${skin.name}`;
  skinDetailFlame.textContent = `🔥 ${skin.flameLabel}`;
  skinDetailFlame.style.borderColor = skin.accentColor;
  skinDetailFlame.style.color = skin.accentColor;
  skinDetailTagline.textContent = skin.tagline;
}

function renderSkinGrid(): void {
  const currentId = engine.getSkinId();
  skinGrid.innerHTML = SKIN_CATALOG.map((skin) => {
    const isActive = skin.id === currentId;
    return `
      <button
        type="button"
        class="skin-tile ${isActive ? 'active' : ''}"
        data-skin-id="${skin.id}"
        role="radio"
        aria-checked="${isActive}"
      >
        ${isActive ? '<span class="skin-equipped-badge">已裝備</span>' : ''}
        <canvas class="skin-tile-canvas" data-thumb-skin="${skin.id}" width="104" height="104"></canvas>
        <span class="skin-tile-name">${escapeHtml(skin.name)}</span>
        <span class="skin-tile-flame">${escapeHtml(skin.flameLabel)}</span>
      </button>
    `;
  }).join('');

  skinGrid.querySelectorAll<HTMLCanvasElement>('canvas[data-thumb-skin]').forEach((cv) => {
    const sId = cv.dataset.thumbSkin as SkinId | undefined;
    if (!sId) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.save();
    ctx.translate(cv.width * 0.55, cv.height * 0.58);
    ctx.rotate(-0.14);
    drawPilotSprite(ctx, getSkinById(sId), {
      timeSec: 0.9,
      thrusting: sId === currentId,
      trend: 'up',
      vy: -30,
      scale: 1.48,
    });
    ctx.restore();
  });

  skinGrid.querySelectorAll<HTMLButtonElement>('.skin-tile').forEach((tile) => {
    tile.addEventListener('click', () => {
      const sId = tile.dataset.skinId as SkinId | undefined;
      if (!sId) return;
      engine.setSkinId(sId, true);
      updateSkinDetailPanel(sId);
      renderSkinGrid();
      skinStageSparks = [];
    });
  });
}

function startSkinStageLoop(): void {
  stopSkinStageLoop();
  let lastMs = performance.now();
  let t = 0;

  const tick = (now: number) => {
    if (!skinsModalOpen) {
      skinStageRafId = null;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000));
    lastMs = now;
    t += dt;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = skinStageCanvas.getBoundingClientRect();
    const cssW = Math.max(240, Math.round(rect.width || 480));
    const cssH = Math.max(120, Math.round(rect.height || 158));
    if (skinStageCanvas.width !== Math.round(cssW * dpr) || skinStageCanvas.height !== Math.round(cssH * dpr)) {
      skinStageCanvas.width = Math.round(cssW * dpr);
      skinStageCanvas.height = Math.round(cssH * dpr);
    }

    const ctx = skinStageCanvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const skin = getSkinById(engine.getSkinId());

      // 背景暗黑交易格線
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      const gridStep = 28;
      const offsetX = -((t * (skinStageThrusting ? 95 : 42)) % gridStep);
      ctx.beginPath();
      for (let x = offsetX; x < cssW; x += gridStep) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, cssH);
      }
      for (let y = 24; y < cssH; y += gridStep) {
        ctx.moveTo(0, y);
        ctx.lineTo(cssW, y);
      }
      ctx.stroke();

      // 動態霓虹股票折線背景
      ctx.save();
      ctx.strokeStyle = skinStageThrusting ? 'rgba(0, 255, 136, 0.45)' : 'rgba(56, 189, 248, 0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= cssW; x += 12) {
        const waveY =
          cssH * 0.56 +
          Math.sin(x * 0.025 + t * (skinStageThrusting ? 5.2 : 2.6)) * 18 +
          Math.cos(x * 0.012 - t * 1.4) * 10;
        if (x === 0) ctx.moveTo(x, waveY);
        else ctx.lineTo(x, waveY);
      }
      ctx.stroke();
      ctx.restore();

      const cx = cssW * 0.5;
      const bobY = Math.sin(t * (skinStageThrusting ? 8 : 3.5)) * (skinStageThrusting ? 4 : 7);
      const cy = cssH * 0.54 + bobY - (skinStageThrusting ? 8 : 0);
      const angle = skinStageThrusting ? -0.24 + Math.sin(t * 16) * 0.03 : -0.06 + Math.sin(t * 3.5) * 0.05;

      // 點火測試火花粒子
      if (skinStageThrusting) {
        const [c0, c1, c2] = skin.particleColors;
        for (let i = 0; i < 3; i++) {
          skinStageSparks.push({
            x: cx - 34 + (Math.random() - 0.5) * 8,
            y: cy + 20 + (Math.random() - 0.5) * 8,
            vx: -110 - Math.random() * 140,
            vy: 60 + Math.random() * 110,
            life: 0.25 + Math.random() * 0.25,
            maxLife: 0.5,
            size: 2.5 + Math.random() * 3.5,
            color: i === 0 ? c0 : Math.random() < 0.5 ? c1 : c2,
          });
        }
      }

      for (let i = skinStageSparks.length - 1; i >= 0; i--) {
        const p = skinStageSparks[i];
        p.life -= dt;
        if (p.life <= 0) {
          skinStageSparks.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 柔和聚光光暈
      const halo = ctx.createRadialGradient(cx, cy, 8, cx, cy, 74);
      halo.addColorStop(0, `${skin.accentColor}38`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, 74, 0, Math.PI * 2);
      ctx.fill();

      // 主角放大繪製（2.15 倍精細呈現）
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      drawPilotSprite(ctx, skin, {
        timeSec: t,
        thrusting: skinStageThrusting,
        trend: skinStageThrusting ? 'up' : Math.sin(t * 1.4) >= 0 ? 'up' : 'down',
        vy: skinStageThrusting ? -220 : 60,
        scale: 2.15,
      });
      ctx.restore();
    }

    skinStageRafId = requestAnimationFrame(tick);
  };

  skinStageRafId = requestAnimationFrame(tick);
}

function stopSkinStageLoop(): void {
  if (skinStageRafId !== null) {
    cancelAnimationFrame(skinStageRafId);
    skinStageRafId = null;
  }
  skinStageThrusting = false;
  skinStageSparks = [];
  btnSkinTestThrust.classList.remove('firing');
}

function openSkinsModal(from: 'start' | 'lobby'): void {
  engine.playUiClick();
  skinsReturnTarget = from;
  skinsModalOpen = true;
  overlayStart.classList.add('hidden');
  overlayLobby.classList.add('hidden');
  overlaySkins.classList.remove('hidden');
  switchSkinsTab('wardrobe');
  updateSkinDetailPanel(engine.getSkinId());
  renderSkinGrid();
  startSkinStageLoop();
}

function switchSkinsTab(tab: SkinsTabKey): void {
  document.querySelectorAll<HTMLButtonElement>('.skins-top-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.skinsTab === tab);
  });
  skinsPanelWardrobe.classList.toggle('hidden', tab !== 'wardrobe');
  skinsPanelHq.classList.toggle('hidden', tab !== 'hq');
  if (tab === 'hq') {
    renderTycoonHqPanel();
  }
}

function renderTycoonHqPanel(): void {
  const hqState = engine.getTycoonHqState();
  const levelInfo = engine.getTycoonHqLevelInfo();
  const pending = engine.getPendingOfflineDividends();

  const nextHint = levelInfo.next
    ? `下一階 ${levelInfo.next.icon} ${levelInfo.next.name}（需總資產 $${levelInfo.next.minNetWorth.toLocaleString()}）`
    : '已達最高跨星球總部等級！';

  hqSummaryCard.innerHTML = `
    <div class="hq-summary-top">
      <span class="hq-level-name">${levelInfo.current.icon} ${escapeHtml(levelInfo.current.name)}</span>
      <span class="mono hq-cash-val">$${hqState.cashUsd.toLocaleString()}</span>
    </div>
    <div class="hq-summary-meta">
      <span>累計淨值 $${levelInfo.netWorth.toLocaleString()}</span>
      <span>股息率 $${levelInfo.hourlyDividend.toLocaleString()}/hr</span>
    </div>
    <div class="hq-summary-meta">
      <span>${escapeHtml(nextHint)}</span>
    </div>
    <button id="btn-hq-claim-dividends" type="button" class="hq-claim-btn" ${pending.amount <= 0 ? 'disabled' : ''}>
      ${pending.amount > 0 ? `💰 一鍵領取離線股息 +$${pending.amount.toLocaleString()}（${pending.elapsedHours}h）` : '💰 離線股息累積中（每小時持續生息）'}
    </button>
  `;

  const claimBtn = document.getElementById('btn-hq-claim-dividends');
  claimBtn?.addEventListener('click', () => {
    const res = engine.claimOfflineDividends();
    if (res.claimed > 0) {
      showAchievementToast([`領取離線股息 +$${res.claimed.toLocaleString()} USD`]);
    }
    renderTycoonHqPanel();
  });

  hqDecorGrid.innerHTML = HQ_DECOR_CATALOG.map((d) => {
    const owned = hqState.ownedDecorIds.includes(d.id);
    const canAfford = hqState.cashUsd >= d.price;
    return `
      <div class="hq-item-card ${owned ? 'owned' : ''}">
        <div>
          <div class="hq-item-name">${d.icon} ${escapeHtml(d.name)}</div>
          <div class="hq-item-desc">${escapeHtml(d.description)}</div>
        </div>
        <button type="button" class="hq-buy-btn ${owned ? 'equipped' : ''}" data-hq-decor="${d.id}" ${owned || !canAfford ? 'disabled' : ''}>
          ${owned ? '✓ 已擺放於背景' : `購買 $${d.price.toLocaleString()}`}
        </button>
      </div>
    `;
  }).join('');

  hqTrailGrid.innerHTML = ROCKET_TRAIL_CATALOG.map((t) => {
    const owned = hqState.ownedTrailIds.includes(t.id);
    const equipped = hqState.equippedTrailId === t.id;
    const canAfford = hqState.cashUsd >= t.price;
    return `
      <div class="hq-item-card ${owned ? 'owned' : ''} ${equipped ? 'equipped' : ''}">
        <div>
          <div class="hq-item-name">${t.icon} ${escapeHtml(t.name)}</div>
          <div class="hq-item-desc">${escapeHtml(t.description)}</div>
        </div>
        <button type="button" class="hq-buy-btn ${equipped ? 'equipped' : ''}" data-hq-trail="${t.id}" ${!owned && !canAfford ? 'disabled' : ''}>
          ${equipped ? '✓ 裝備中' : owned ? '點擊裝備' : `解鎖 $${t.price.toLocaleString()}`}
        </button>
      </div>
    `;
  }).join('');

  hqSoundGrid.innerHTML = ENGINE_SOUND_CATALOG.map((s) => {
    const owned = hqState.ownedEngineSoundIds.includes(s.id);
    const equipped = hqState.equippedEngineSoundId === s.id;
    const canAfford = hqState.cashUsd >= s.price;
    return `
      <div class="hq-item-card ${owned ? 'owned' : ''} ${equipped ? 'equipped' : ''}">
        <div>
          <div class="hq-item-name">${s.icon} ${escapeHtml(s.name)}</div>
          <div class="hq-item-desc">${escapeHtml(s.description)}</div>
        </div>
        <button type="button" class="hq-buy-btn ${equipped ? 'equipped' : ''}" data-hq-sound="${s.id}" ${!owned && !canAfford ? 'disabled' : ''}>
          ${equipped ? '✓ 使用中' : owned ? '點擊套用' : `解鎖 $${s.price.toLocaleString()}`}
        </button>
      </div>
    `;
  }).join('');

  hqDecorGrid.querySelectorAll<HTMLButtonElement>('[data-hq-decor]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.hqDecor as HqDecorId | undefined;
      if (!id) return;
      engine.buyHqDecor(id);
      renderTycoonHqPanel();
    });
  });

  hqTrailGrid.querySelectorAll<HTMLButtonElement>('[data-hq-trail]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.hqTrail as RocketTrailStyleId | undefined;
      if (!id) return;
      engine.buyOrEquipTrail(id);
      renderTycoonHqPanel();
    });
  });

  hqSoundGrid.querySelectorAll<HTMLButtonElement>('[data-hq-sound]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.hqSound as EngineSoundStyleId | undefined;
      if (!id) return;
      engine.buyOrEquipEngineSound(id);
      renderTycoonHqPanel();
    });
  });
}

document.querySelectorAll<HTMLButtonElement>('.skins-top-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.skinsTab as SkinsTabKey | undefined;
    if (!tab) return;
    engine.playUiClick();
    switchSkinsTab(tab);
  });
});

function closeSkinsModal(): void {
  engine.playUiClick();
  skinsModalOpen = false;
  stopSkinStageLoop();
  overlaySkins.classList.add('hidden');
  if (skinsReturnTarget === 'lobby' && lobbyModalOpen) {
    overlayLobby.classList.remove('hidden');
  } else if (lastKnownPhase === 'menu') {
    overlayStart.classList.remove('hidden');
  }
}

function setStageThrust(firing: boolean): void {
  skinStageThrusting = firing;
  btnSkinTestThrust.classList.toggle('firing', firing);
}

btnOpenSkins.addEventListener('click', () => openSkinsModal('start'));
btnLobbySkins.addEventListener('click', () => openSkinsModal('lobby'));
btnSkinsDone.addEventListener('click', closeSkinsModal);

for (const el of [btnSkinTestThrust, skinStageCanvas]) {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    setStageThrust(true);
  });
}
window.addEventListener('pointerup', () => {
  if (skinStageThrusting) setStageThrust(false);
});
window.addEventListener('pointercancel', () => {
  if (skinStageThrusting) setStageThrust(false);
});
window.addEventListener('keydown', (e) => {
  if (!skinsModalOpen) return;
  if (e.code === 'Space') {
    e.preventDefault();
    setStageThrust(true);
  } else if (e.code === 'Escape') {
    closeSkinsModal();
  }
});
window.addEventListener('keyup', (e) => {
  if (skinsModalOpen && e.code === 'Space') {
    setStageThrust(false);
  }
});

// 初始化繪製首頁迷你人物頭像
drawStartAvatarPreview(engine.getSkinId());

// ==================== 股海知識圖鑑 & 快問快答 ====================

function renderCodex(): void {
  const prog = engine.getCodexProgress();
  codexProgressText.textContent = `已解鎖 ${prog.unlocked} / ${prog.total}（答對 ${prog.totalCorrect} 題）`;
  codexProgressFill.style.width = `${Math.round((prog.unlocked / Math.max(1, prog.total)) * 100)}%`;

  const isAch = currentCodexView === 'achievements';
  codexHeaderArea.classList.toggle('hidden', isAch);
  codexList.classList.toggle('hidden', isAch);
  achievementsPanel.classList.toggle('hidden', !isAch);
  btnCodexQuiz.classList.toggle('hidden', isAch);

  if (isAch) {
    renderAchievementsView();
    return;
  }

  const cards =
    currentCodexFilter === 'all'
      ? KNOWLEDGE_CARDS
      : KNOWLEDGE_CARDS.filter((c) => c.category === currentCodexFilter);

  codexList.innerHTML = cards
    .map((card) => {
      const unlocked = engine.isCodexCardUnlocked(card.id);
      const catMeta = KNOWLEDGE_CATEGORY_META[card.category];
      if (!unlocked) {
        return `
          <article class="codex-item locked">
            <div class="codex-item-head">
              <div class="codex-item-title">
                <span>🔒</span>
                <span>${escapeHtml(card.title)}</span>
              </div>
              <span class="lb-pill" style="color:${catMeta.color}">${catMeta.label}</span>
            </div>
            <p class="codex-unlock-hint">解鎖方式：${escapeHtml(card.unlockHint)}</p>
          </article>
        `;
      }

      return `
        <article class="codex-item">
          <div class="codex-item-head">
            <div class="codex-item-title">
              <span>${card.icon}</span>
              <span>${escapeHtml(card.title)}</span>
              <span class="mono codex-en">${escapeHtml(card.enName)}</span>
            </div>
            <span class="lb-pill" style="color:${catMeta.color}">${catMeta.label}</span>
          </div>
          <p class="codex-one-liner">${escapeHtml(card.oneLiner)}</p>
          <p class="codex-explain">${escapeHtml(card.plainExplain)}</p>
          <div class="codex-tip">💡 ${escapeHtml(card.rookieTip)}</div>
        </article>
      `;
    })
    .join('');
}

function openCodexModal(): void {
  engine.playUiClick();
  codexModalOpen = true;
  quizModalOpen = false;
  leaderboardModalOpen = false;
  overlayStart.classList.add('hidden');
  overlayGameOver.classList.add('hidden');
  overlayQuiz.classList.add('hidden');
  overlayCodex.classList.remove('hidden');
  renderCodex();
}

function closeCodexModal(): void {
  engine.playUiClick();
  codexModalOpen = false;
  overlayCodex.classList.add('hidden');
  if (lastKnownPhase === 'gameover') {
    overlayGameOver.classList.remove('hidden');
  } else if (lastKnownPhase === 'menu') {
    overlayStart.classList.remove('hidden');
  }
}

function openQuizModal(isReviveMode: boolean): void {
  engine.playUiClick();
  activeQuizIsRevive = isReviveMode;
  activeQuizWonRevive = false;
  activeQuiz = isReviveMode ? engine.pickQuizForRevive() : engine.pickQuizForPractice();

  quizModalOpen = true;
  overlayStart.classList.add('hidden');
  overlayGameOver.classList.add('hidden');
  overlayCodex.classList.add('hidden');
  overlayQuiz.classList.remove('hidden');

  quizBadge.textContent = isReviveMode
    ? 'KNOWLEDGE REVIVE // 單人答題復活'
    : 'MARKET QUIZ // 知識挑戰解鎖圖鑑';
  quizHeading.textContent = isReviveMode
    ? '答對 1 題，免費復活續飛！'
    : '答對立即解鎖對應股海圖鑑卡！';
  quizQuestionEl.textContent = activeQuiz.question;

  quizFeedback.classList.add('hidden');
  quizFeedback.classList.remove('wrong');
  btnQuizAction.classList.add('hidden');
  btnQuizCancel.textContent = isReviveMode ? '放棄復活・返回結算' : '返回圖鑑';

  const labels = ['A', 'B', 'C'];
  quizOptionsEl.innerHTML = activeQuiz.options
    .map(
      (opt, idx) => `
        <button type="button" class="quiz-opt-btn" data-opt-idx="${idx}">
          <span class="quiz-opt-tag">${labels[idx]}</span>
          <span>${escapeHtml(opt)}</span>
        </button>
      `
    )
    .join('');

  quizOptionsEl.querySelectorAll<HTMLButtonElement>('.quiz-opt-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!activeQuiz) return;
      const idx = Number(btn.dataset.optIdx);
      const res = engine.submitQuizAnswer(activeQuiz.id, idx, activeQuizIsRevive);
      if (!res) return;

      // 鎖定選項並標示正誤
      const allBtns = Array.from(
        quizOptionsEl.querySelectorAll<HTMLButtonElement>('.quiz-opt-btn')
      );
      allBtns.forEach((b, bIdx) => {
        b.disabled = true;
        if (bIdx === res.correctIndex) b.classList.add('correct');
        else if (bIdx === idx && !res.correct) b.classList.add('wrong');
      });

      const unlockedCard = KNOWLEDGE_CARD_MAP[res.cardId];
      const unlockMsg =
        res.unlockedNewCard && unlockedCard ? `（📖 新解鎖圖鑑：${unlockedCard.title}！）` : '';

      quizFeedback.classList.remove('hidden');
      quizFeedback.classList.toggle('wrong', !res.correct);
      quizFeedbackTitle.textContent = res.correct
        ? `✓ 答對了！${unlockMsg}`
        : '✕ 差一點！記起來下次就會了：';
      quizFeedbackExplain.textContent = res.explanation;

      if (activeQuizIsRevive) {
        if (res.correct) {
          activeQuizWonRevive = true;
          btnQuizAction.textContent = '🚀 立即滿血復活續飛！';
          btnQuizAction.classList.remove('hidden');
          btnQuizCancel.classList.add('hidden');
        } else {
          btnQuizCancel.textContent = '知道了・返回結算';
          btnQuizCancel.classList.remove('hidden');
        }
      } else {
        btnQuizAction.textContent = '🧠 再挑戰下一題';
        btnQuizAction.classList.remove('hidden');
        btnQuizCancel.textContent = '回圖鑑查看';
      }
    });
  });
}

btnQuizAction.addEventListener('click', () => {
  if (activeQuizIsRevive && activeQuizWonRevive) {
    quizModalOpen = false;
    overlayQuiz.classList.add('hidden');
    btnQuizCancel.classList.remove('hidden');
    engine.executeQuizRevive();
  } else {
    openQuizModal(false);
  }
});

btnQuizCancel.addEventListener('click', () => {
  engine.playUiClick();
  quizModalOpen = false;
  overlayQuiz.classList.add('hidden');
  btnQuizCancel.classList.remove('hidden');
  if (activeQuizIsRevive) {
    overlayGameOver.classList.remove('hidden');
  } else {
    openCodexModal();
  }
});

function renderAchievementsView(): void {
  const profile = engine.getProfileState();
  const rank = engine.getRankInfo();
  const pct = Math.round(rank.progressRatio * 100);
  const nextLabel = rank.next
    ? `距下一段位 ${rank.next.icon} ${rank.next.name} 還差 ${(rank.next.minXp - profile.totalXp).toLocaleString()} XP`
    : '已達最高傳奇段位！';

  rankBannerCard.innerHTML = `
    <div class="rank-banner-top">
      <span class="rank-title-big">${rank.current.icon} ${escapeHtml(rank.current.name)}</span>
      <span class="mono" style="color:${rank.current.color};font-weight:900">${profile.totalXp.toLocaleString()} XP</span>
    </div>
    <div class="rank-xp-track">
      <div class="rank-xp-fill" style="width:${pct}%"></div>
    </div>
    <div class="rank-sub-meta">
      <span>累計場次：${profile.gamesPlayed} 場・已解鎖稱號 ${profile.unlockedIds.length}/${ACHIEVEMENTS.length}</span>
      <span>${escapeHtml(nextLabel)}</span>
    </div>
  `;

  achievementsList.innerHTML = ACHIEVEMENTS.map((def) => {
    const unlocked = profile.unlockedIds.includes(def.id);
    const equipped = profile.equippedAchievementId === def.id;
    return `
      <div class="ach-item ${unlocked ? '' : 'locked'} ${equipped ? 'equipped' : ''}">
        <div class="ach-info">
          <div class="ach-name">${unlocked ? def.icon : '🔒'} ${escapeHtml(def.title)} · 【${escapeHtml(def.badgeText)}】</div>
          <div class="ach-desc">${escapeHtml(def.description)}</div>
        </div>
        ${
          unlocked
            ? `<button type="button" class="ach-equip-btn ${equipped ? 'equipped' : ''}" data-ach-equip="${def.id}">${equipped ? '✓ 配戴中' : '配戴稱號'}</button>`
            : '<span class="lb-pill">未解鎖</span>'
        }
      </div>
    `;
  }).join('');

  achievementsList.querySelectorAll<HTMLButtonElement>('.ach-equip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.achEquip;
      if (!id) return;
      const cur = engine.getProfileState().equippedAchievementId;
      engine.equipAchievement(cur === id ? null : id);
      renderAchievementsView();
    });
  });
}

// 圖鑑／段位成就分頁切換
const codexModeTabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.codex-mode-tab'));
codexModeTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const view = tab.dataset.codexView as 'codex' | 'achievements' | undefined;
    if (!view) return;
    engine.playUiClick();
    currentCodexView = view;
    codexModeTabs.forEach((t) => t.classList.toggle('active', t === tab));
    renderCodex();
  });
});

// ==================== 戰報圖卡預覽與一鍵分享 ====================

function openShareCardModal(): void {
  if (!lastHudSnapshot) return;
  engine.playUiClick();
  const s = lastHudSnapshot;
  const sc = s.runKind === 'scenario' && s.scenarioId ? SCENARIO_MAP[s.scenarioId] : null;
  const modeLabel =
    s.mode === 'multi'
      ? '多人連線對戰'
      : s.runKind === 'daily'
        ? `每日統一盤 ${s.dailyDateKey}`
        : sc
          ? sc.name
          : DIFFICULTY_PRESETS[s.difficulty].label;

  lastSharePayload = {
    playerName: s.playerName,
    skinId: s.skinId,
    rankIcon: s.rankIcon,
    rankName: s.rankName,
    equippedTitle: s.equippedTitle,
    modeLabel,
    score: s.score,
    bestScore: s.bestScore,
    isNewRecord: s.isNewRecord,
    peakPrice: s.peakPrice,
    finalPrice: s.price,
    maxCombo: s.maxCombo,
    elapsedSec: s.elapsedSec,
    hitReason: s.hitReason || '完成飛行',
    marketTheme: s.marketTheme,
    dateText: formatRecordDateTime(new Date().toISOString()),
  };

  renderShareCardCanvas(sharePreviewCanvas, lastSharePayload);
  shareStatusHint.textContent = '可一鍵下載 PNG 或分享至 Threads、IG 限動與 LINE 群組挑戰朋友！';
  shareModalOpen = true;
  overlayGameOver.classList.add('hidden');
  overlayShare.classList.remove('hidden');
}

function closeShareCardModal(): void {
  engine.playUiClick();
  shareModalOpen = false;
  overlayShare.classList.add('hidden');
  if (lastKnownPhase === 'gameover') {
    overlayGameOver.classList.remove('hidden');
  }
}

btnShareCard.addEventListener('click', openShareCardModal);
btnShareClose.addEventListener('click', closeShareCardModal);
btnShareDownload.addEventListener('click', async () => {
  if (!lastSharePayload) return;
  engine.playUiClick();
  const res = await shareOrDownloadCard(sharePreviewCanvas, lastSharePayload);
  shareStatusHint.textContent =
    res === 'shared'
      ? '✓ 已開啟系統分享面板！快貼給朋友炫耀吧！'
      : '✓ 戰報圖卡 PNG 已下載完成！快發到 Threads／LINE 炫耀吧！';
});

// 圖鑑分類篩選 Tabs
const codexTabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.codex-tab'));
codexTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const cat = tab.dataset.codexCat as KnowledgeCategory | 'all' | undefined;
    if (!cat) return;
    engine.playUiClick();
    currentCodexFilter = cat;
    codexTabs.forEach((t) => t.classList.toggle('active', t === tab));
    renderCodex();
  });
});

btnOpenCodex.addEventListener('click', openCodexModal);
btnCodexClose.addEventListener('click', closeCodexModal);
btnCodexQuiz.addEventListener('click', () => openQuizModal(false));
btnQuizRevive.addEventListener('click', () => openQuizModal(true));

// 綁定首頁難度按鈕
const diffButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>('.diff-btn[data-difficulty]')
);
diffButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const diff = btn.dataset.difficulty as DifficultyId | undefined;
    if (!diff) return;
    engine.playUiClick();
    diffButtons.forEach((b) => b.classList.toggle('active', b === btn));
    engine.setDifficulty(diff);
  });
});

// 綁定大廳房主難度按鈕
const lobbyDiffButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>('.lobby-diff-btn[data-lobby-diff]')
);
lobbyDiffButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const diff = btn.dataset.lobbyDiff as DifficultyId | undefined;
    if (!diff) return;
    engine.playUiClick();
    diffButtons.forEach((b) => b.classList.toggle('active', b.dataset.difficulty === diff));
    engine.setDifficulty(diff);
  });
});

// 開關多人大廳與歷史紀錄榜彈窗
function openLobbyModal(prefillRoomCode?: string): void {
  lobbyModalOpen = true;
  leaderboardModalOpen = false;
  overlayLeaderboard.classList.add('hidden');
  overlayStart.classList.add('hidden');
  overlayLobby.classList.remove('hidden');

  if (prefillRoomCode) {
    inputRoomCode.value = prefillRoomCode;
    lobbyStatusMsg.textContent = `已帶入朋友邀請房號 ${prefillRoomCode}，點擊「加入房間」即可連線！`;
    lobbyStatusMsg.classList.remove('hidden', 'error');
  }
}

function closeLobbyModal(): void {
  engine.playUiClick();
  engine.leaveMultiplayerRoom();
  lobbyModalOpen = false;
  overlayLobby.classList.add('hidden');
  overlayStart.classList.remove('hidden');
}

function openLeaderboardModal(): void {
  engine.playUiClick();
  clearConfirmPending = false;
  btnLbClear.textContent = '清除紀錄';
  leaderboardModalOpen = true;
  renderLeaderboard();
  overlayStart.classList.add('hidden');
  overlayGameOver.classList.add('hidden');
  overlayLeaderboard.classList.remove('hidden');
}

function closeLeaderboardModal(): void {
  engine.playUiClick();
  leaderboardModalOpen = false;
  overlayLeaderboard.classList.add('hidden');
  if (lastKnownPhase === 'gameover') {
    overlayGameOver.classList.remove('hidden');
  } else if (lobbyModalOpen) {
    overlayLobby.classList.remove('hidden');
  } else if (lastKnownPhase === 'menu') {
    overlayStart.classList.remove('hidden');
  }
}

// 排行榜分類切換（全球榜 / 今日挑戰 / 本機紀錄）
const lbScopeTabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.lb-scope-tab'));
lbScopeTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const scope = tab.dataset.lbScope as 'global' | 'daily' | 'local' | undefined;
    if (!scope) return;
    engine.playUiClick();
    currentLbScope = scope;
    lbScopeTabs.forEach((t) => t.classList.toggle('active', t === tab));
    void renderLeaderboard(false);
  });
});

btnLbRefresh.addEventListener('click', () => {
  engine.playUiClick();
  void renderLeaderboard(true);
});

// 排行榜篩選 Tabs
const filterTabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.filter-tab[data-lb-filter]'));
filterTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const f = tab.dataset.lbFilter as DifficultyId | 'all' | undefined;
    if (!f) return;
    engine.playUiClick();
    currentLbFilter = f;
    filterTabs.forEach((t) => t.classList.toggle('active', t === tab));
    void renderLeaderboard(false);
  });
});

btnLbClear.addEventListener('click', () => {
  engine.playUiClick();
  if (!clearConfirmPending) {
    clearConfirmPending = true;
    btnLbClear.textContent = '確定清除？';
    return;
  }
  clearConfirmPending = false;
  btnLbClear.textContent = '清除紀錄';
  engine.clearLeaderboard();
  renderLeaderboard();
});

btnLbClose.addEventListener('click', closeLeaderboardModal);

// 綁定大廳按鈕
btnOpenLobby.addEventListener('click', () => {
  engine.playUiClick();
  openLobbyModal();
});
btnOpenLeaderboard.addEventListener('click', openLeaderboardModal);
btnGoLeaderboard.addEventListener('click', openLeaderboardModal);
btnLobbyClose.addEventListener('click', closeLobbyModal);

btnCreateRoom.addEventListener('click', () => {
  engine.playUiClick();
  engine.createMultiplayerRoom(inputNickname.value);
});

btnJoinRoom.addEventListener('click', () => {
  engine.playUiClick();
  engine.joinMultiplayerRoom(inputRoomCode.value, inputNickname.value);
});

inputRoomCode.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    engine.playUiClick();
    engine.joinMultiplayerRoom(inputRoomCode.value, inputNickname.value);
  }
});

btnLobbyStart.addEventListener('click', () => {
  engine.playUiClick();
  engine.startMultiplayerFromHost();
});

btnCopyInvite.addEventListener('click', async () => {
  engine.playUiClick();
  const code = engine.getRoomSnapshot().roomCode;
  if (!code) return;
  const inviteUrl = buildInviteUrl(code);
  try {
    await navigator.clipboard.writeText(inviteUrl);
    btnCopyInvite.textContent = '✓ 已複製邀請連結！';
    setTimeout(() => {
      btnCopyInvite.textContent = '📋 複製邀請連結';
    }, 2000);
  } catch {
    lobbyStatusMsg.textContent = `請手動複製邀請連結：${inviteUrl}`;
    lobbyStatusMsg.classList.remove('hidden', 'error');
  }
});

// 綁定美股／台股配色一鍵切換
btnMarketTheme.addEventListener('click', () => engine.toggleMarketTheme());
btnStartMarketTheme.addEventListener('click', () => engine.toggleMarketTheme());

// 綁定首頁 4 模式 Tab（經典 / 每日 / 歷史 / 3.0）
dailyDateLabel.textContent = getTodayDailyDateKey();
const modeTabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.mode-tab[data-run-tab]'));
const scenarioBtns = Array.from(
  document.querySelectorAll<HTMLButtonElement>('.scenario-btn[data-scenario]')
);

function syncStartModePanels(): void {
  panelModeClassic.classList.toggle('hidden', selectedRunTab !== 'classic');
  panelModeDaily.classList.toggle('hidden', selectedRunTab !== 'daily');
  panelModeScenario.classList.toggle('hidden', selectedRunTab !== 'scenario');
  panelModeLab.classList.toggle('hidden', selectedRunTab !== 'lab');

  if (selectedRunTab === 'daily') {
    btnStartLabel.textContent = '📅 啟動今日統一挑戰盤';
  } else if (selectedRunTab === 'scenario') {
    const sc = SCENARIO_MAP[selectedScenarioId];
    btnStartLabel.textContent = `${sc.icon} 挑戰：${sc.shortName}`;
  } else if (selectedRunTab === 'lab') {
    btnStartLabel.textContent = '🧪 開啟 3.0 狂想實驗室';
  } else {
    btnStartLabel.textContent = '啟動火箭・單人開飛';
  }
}

modeTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const next = tab.dataset.runTab as StartTabKey | undefined;
    if (!next) return;
    engine.playUiClick();
    selectedRunTab = next;
    modeTabs.forEach((t) => t.classList.toggle('active', t === tab));
    syncStartModePanels();
  });
});

scenarioBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const scId = btn.dataset.scenario as ScenarioId | undefined;
    if (!scId) return;
    engine.playUiClick();
    selectedScenarioId = scId;
    scenarioBtns.forEach((b) => b.classList.toggle('active', b === btn));
    syncStartModePanels();
  });
});

// 綁定多人派對 3 模式切換（互整大亂鬥 / 雙人連帶船 / 內鬼狼人殺）
lobbyPartyModes.querySelectorAll<HTMLButtonElement>('.party-mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.disabled) return;
    const mode = btn.dataset.partyMode as MultiPartyMode | undefined;
    if (!mode) return;
    engine.playUiClick();
    engine.setMultiplayerPartyMode(mode);
  });
});

multiEmoteBar.querySelectorAll<HTMLButtonElement>('.emote-btn').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const emote = btn.dataset.emote as EmoteId | undefined;
    if (emote) {
      engine.sendEmote(emote);
    }
  });
});

// ==================== 3.0 狂想實驗室彈窗＆體感＆實盤＆套牢照妖鏡 ====================

function syncV3LabTogglesUi(): void {
  const cfg = engine.getV3LabConfig();
  document.querySelectorAll<HTMLButtonElement>('.v3-toggle-btn[data-lab-key]').forEach((btn) => {
    const key = btn.dataset.labKey as keyof V3LabConfig | undefined;
    if (!key) return;
    btn.classList.toggle('active', Boolean(cfg[key]));
  });
  btnSensorVoice.classList.toggle('active', cfg.enableVoiceComments);
  btnSensorVoice.textContent = cfg.enableVoiceComments ? '已開啟' : '已關閉';
}

function switchV3LabTab(tab: V3LabTabKey): void {
  document.querySelectorAll<HTMLButtonElement>('.v3-lab-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.labTab === tab);
  });
  v3LabPanelGameplay.classList.toggle('hidden', tab !== 'gameplay');
  v3LabPanelMarket.classList.toggle('hidden', tab !== 'market');
  v3LabPanelSensors.classList.toggle('hidden', tab !== 'sensors');
}

function openV3LabModal(tab: V3LabTabKey = 'gameplay'): void {
  engine.playUiClick();
  v3LabModalOpen = true;
  overlayStart.classList.add('hidden');
  overlayV3Lab.classList.remove('hidden');
  switchV3LabTab(tab);
  syncV3LabTogglesUi();
  drawSnapCurvePreview();
}

function closeV3LabModal(): void {
  engine.playUiClick();
  v3LabModalOpen = false;
  overlayV3Lab.classList.add('hidden');
  if (lastKnownPhase === 'menu') {
    overlayStart.classList.remove('hidden');
  }
}

document.querySelectorAll<HTMLButtonElement>('.v3-lab-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.labTab as V3LabTabKey | undefined;
    if (!tab) return;
    engine.playUiClick();
    switchV3LabTab(tab);
  });
});

document.querySelectorAll<HTMLButtonElement>('.v3-toggle-btn[data-lab-key]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.labKey as keyof V3LabConfig | undefined;
    if (!key) return;
    engine.playUiClick();
    const cur = engine.getV3LabConfig();
    engine.setV3LabConfig({ [key]: !cur[key] });
    syncV3LabTogglesUi();
  });
});

const ALL_V3_CHAOS_CONFIG: Partial<V3LabConfig> = {
  enablePowellBoss: true,
  enableShortInvert: true,
  enableLeverageSlider: true,
  enableEtfFleet: true,
  enableEarningsFork: true,
  enableRoguelike: true,
  enableTombstones: true,
  enableAnchorNews: true,
  enableSquawkBox: true,
  enableMacroWeather: true,
};

btnLabEnableAll.addEventListener('click', () => {
  engine.playUiClick();
  engine.setV3LabConfig(ALL_V3_CHAOS_CONFIG);
  syncV3LabTogglesUi();
});

btnLabReset.addEventListener('click', () => {
  engine.playUiClick();
  engine.resetV3LabConfig();
  syncV3LabTogglesUi();
});

btnLabStartRun.addEventListener('click', () => {
  const saved = engine.setPlayerName(inputStartName.value);
  syncNameInputs(saved);
  v3LabModalOpen = false;
  overlayV3Lab.classList.add('hidden');
  engine.playUiClick();
  engine.startLabGame(undefined, false);
});

btnLabDemoCopilot.addEventListener('click', () => {
  v3LabModalOpen = false;
  overlayV3Lab.classList.add('hidden');
  engine.playUiClick();
  engine.startCoPilotDemoGame('pilot', false);
});

btnLabDemoMole.addEventListener('click', () => {
  v3LabModalOpen = false;
  overlayV3Lab.classList.add('hidden');
  engine.playUiClick();
  engine.startInsiderMoleGame(false);
});

btnV3LabClose.addEventListener('click', closeV3LabModal);

// 首頁 🧪 3.0 快捷 4 按鈕
btnLabQuickLive.addEventListener('click', () => {
  const saved = engine.setPlayerName(inputStartName.value);
  syncNameInputs(saved);
  engine.playUiClick();
  engine.startLiveTickerGame('BTCUSDT', false);
});
btnLabQuickSnap.addEventListener('click', () => openV3LabModal('market'));
btnLabQuickOpen.addEventListener('click', () => openV3LabModal('gameplay'));
btnLabQuickAll.addEventListener('click', () => {
  const saved = engine.setPlayerName(inputStartName.value);
  syncNameInputs(saved);
  engine.playUiClick();
  engine.startLabGame(ALL_V3_CHAOS_CONFIG, false);
});

// Tab 2：實盤天梯 5 大標的直連啟動
document.querySelectorAll<HTMLButtonElement>('.v3-ticker-btn[data-ticker]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const sym = btn.dataset.ticker as LiveTickerSymbol | undefined;
    if (!sym) return;
    const saved = engine.setPlayerName(inputStartName.value);
    syncNameInputs(saved);
    v3LabModalOpen = false;
    overlayV3Lab.classList.add('hidden');
    engine.playUiClick();
    engine.startLiveTickerGame(sym, false);
  });
});

// Tab 2：套牢照妖鏡（手繪＋圖片上傳解析＋URL 分享）
function drawSnapCurvePreview(): void {
  const ctx = snapDrawCanvas.getContext('2d');
  if (!ctx) return;
  const w = snapDrawCanvas.width;
  const h = snapDrawCanvas.height;
  ctx.clearRect(0, 0, w, h);

  // 格線
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 42) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = 0; y <= h; y += 35) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  if (activeCustomCurve && activeCustomCurve.samples.length >= 2) {
    const samples = activeCustomCurve.samples;
    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < samples.length; i++) {
      const px = (i / (samples.length - 1)) * (w - 20) + 10;
      const py = h * 0.5 - samples[i] * (h * 0.38);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // 標註最高套牢點與最大斷崖點
    for (const mk of activeCustomCurve.markers) {
      const mx = mk.normalizedX * (w - 20) + 10;
      const my = h * 0.5 - mk.value * (h * 0.38);
      ctx.fillStyle = mk.kind === 'baghold_peak' ? '#fbbf24' : '#ff3366';
      ctx.beginPath();
      ctx.arc(mx, my, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    btnSnapLaunch.disabled = false;
    btnSnapCopyUrl.disabled = false;
    snapChartStatus.textContent = `✓ 已解析【${activeCustomCurve.name}】（💀 套牢高點 #${activeCustomCurve.bagholdPeakIndex}・📉 斷崖點 #${activeCustomCurve.cliffDropIndex}）`;
  } else if (handDrawPoints.length >= 2) {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    handDrawPoints.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
  } else {
    btnSnapLaunch.disabled = true;
    btnSnapCopyUrl.disabled = true;
  }
}

function getCanvasPoint(e: PointerEvent): Point2D {
  const rect = snapDrawCanvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * snapDrawCanvas.width,
    y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * snapDrawCanvas.height,
  };
}

snapDrawCanvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  isDrawingSnap = true;
  activeCustomCurve = null;
  handDrawPoints = [getCanvasPoint(e)];
  drawSnapCurvePreview();
});

snapDrawCanvas.addEventListener('pointermove', (e) => {
  if (!isDrawingSnap) return;
  handDrawPoints.push(getCanvasPoint(e));
  drawSnapCurvePreview();
});

function finishHandDraw(): void {
  if (!isDrawingSnap) return;
  isDrawingSnap = false;
  if (handDrawPoints.length >= 4) {
    activeCustomCurve = normalizeHandDrawnCurve(handDrawPoints, 64, '我的手繪地獄線');
    drawSnapCurvePreview();
  }
}

snapDrawCanvas.addEventListener('pointerup', finishHandDraw);
snapDrawCanvas.addEventListener('pointerleave', finishHandDraw);

btnSnapClear.addEventListener('click', () => {
  engine.playUiClick();
  activeCustomCurve = null;
  handDrawPoints = [];
  snapChartStatus.textContent = '在上方畫布由左往右畫一條走勢線，或上傳截圖即時解析套牢點！';
  drawSnapCurvePreview();
});

inputSnapChartFile.addEventListener('change', () => {
  const file = inputSnapChartFile.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const off = document.createElement('canvas');
      const maxW = 320;
      const scale = Math.min(1, maxW / Math.max(1, img.width));
      off.width = Math.max(32, Math.round(img.width * scale));
      off.height = Math.max(32, Math.round(img.height * scale));
      const octx = off.getContext('2d');
      if (!octx) return;
      octx.drawImage(img, 0, 0, off.width, off.height);
      const imgData = octx.getImageData(0, 0, off.width, off.height);
      const shortName = file.name.replace(/\.[^.]+$/, '').slice(0, 16) || '截圖套牢圖';
      activeCustomCurve = extractCurveFromImageData(imgData, 64, shortName);
      drawSnapCurvePreview();
    };
    img.src = String(reader.result);
  };
  reader.readAsDataURL(file);
  inputSnapChartFile.value = '';
});

btnSnapLaunch.addEventListener('click', () => {
  if (!activeCustomCurve) return;
  v3LabModalOpen = false;
  overlayV3Lab.classList.add('hidden');
  engine.playUiClick();
  engine.startCustomChartGame(activeCustomCurve, false);
});

btnSnapCopyUrl.addEventListener('click', async () => {
  if (!activeCustomCurve) return;
  engine.playUiClick();
  const code = encodeCustomChart(activeCustomCurve);
  const url = `${window.location.origin}${window.location.pathname}?chart=${encodeURIComponent(code)}`;
  try {
    await navigator.clipboard.writeText(url);
    snapChartStatus.textContent = '✓ 已複製 ?chart= 分享連結！快丟給朋友挑戰你的套牢地獄線！';
  } catch {
    snapChartStatus.textContent = `請手動複製：${url}`;
  }
});

// Tab 3：體感＆語音＆天象手動覆寫
btnSensorMic.addEventListener('click', async () => {
  engine.playUiClick();
  const cur = engine.getSensorSnapshot();
  if (cur.micEnabled) {
    engine.disableMicControl();
    sensorMicStatus.textContent = '已關閉麥克風吶喊模式。';
    return;
  }
  const res = await engine.enableMicControl();
  sensorMicStatus.textContent = res.ok
    ? '✓ 麥克風收音已啟動！大喊即可讓火箭向上噴射！'
    : res.error ?? '無法啟用麥克風。';
});

inputMicSens.addEventListener('input', () => {
  engine.setMicSensitivity(Number(inputMicSens.value) / 100);
});

btnSensorTilt.addEventListener('click', async () => {
  engine.playUiClick();
  const cur = engine.getSensorSnapshot();
  if (cur.tiltEnabled) {
    engine.disableTiltControl();
    sensorTiltStatus.textContent = '已關閉手機陀螺儀控盤。';
    return;
  }
  const res = await engine.enableTiltControl();
  sensorTiltStatus.textContent = res.ok
    ? '✓ 陀螺儀已啟動！抬高手機即點火噴射！'
    : res.error ?? '此裝置不支援陀螺儀。';
});

btnSensorVoice.addEventListener('click', () => {
  engine.playUiClick();
  const cur = engine.getV3LabConfig().enableVoiceComments;
  engine.setV3LabConfig({ enableVoiceComments: !cur });
  syncV3LabTogglesUi();
});

document.querySelectorAll<HTMLButtonElement>('.v3-weather-btn[data-weather]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const val = btn.dataset.weather;
    if (!val) return;
    engine.playUiClick();
    document.querySelectorAll<HTMLButtonElement>('.v3-weather-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    if (val === 'auto') {
      engine.setMacroWeatherOverride(null);
      return;
    }
    const kind = val as MacroWeatherKind;
    const presetMap: Record<MacroWeatherKind, [number, number]> = {
      BULL_FIREWORKS: [1.8, 68],
      BEAR_CYBER_STORM: [-2.4, 22],
      SIDEWAYS_FOG: [0.1, 50],
      MANIA_METEORS: [3.6, 88],
    };
    const [chg, fg] = presetMap[kind];
    engine.setMacroWeatherOverride(resolveMacroWeather(chg, fg));
  });
});

// ==================== 飛行中 3.0 互動按鈕（阻止冒泡避免觸發畫布噴射） ====================

v3LeverageBar.querySelectorAll<HTMLButtonElement>('.lev-btn').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const tier = Number(btn.dataset.lev) as LeverageTier;
    if (tier) engine.setLeverageTier(tier);
  });
});

v3CopilotBar.querySelectorAll<HTMLButtonElement>('.copilot-lev-btn').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const tier = Number(btn.dataset.cplev) as BondLeverageTier;
    if (tier) engine.coPilotSetLeverage(tier);
  });
});

btnCopilotInsurance.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  engine.coPilotActivateInsurance();
});

btnMoleSabotageCrash.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  engine.triggerMoleSabotage('STEALTH_CRASH');
});

btnMoleSabotageFake.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  engine.triggerMoleSabotage('FAKE_BREAKOUT');
});

roguelikeChoicesEl.addEventListener('click', (e) => {
  const target = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-contract-id]');
  const id = target?.dataset.contractId as ContractId | undefined;
  if (id) {
    engine.pickRoguelikeContract(id);
  }
});

moleMeetingList.addEventListener('click', (e) => {
  const target = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-vote-id]');
  const voteId = target?.dataset.voteId;
  if (voteId) {
    engine.castMoleVote(voteId);
  }
});

btnMoleVoteSkip.addEventListener('click', () => {
  engine.castMoleVote('skip');
});

v3BetTargets.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  const crashBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-bet-crash]');
  if (crashBtn?.dataset.betCrash) {
    engine.placeSpectatorBet(crashBtn.dataset.betCrash, 200);
    return;
  }
  const snipeBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-bet-snipe]');
  if (snipeBtn?.dataset.betSnipe) {
    engine.fundSpotlightSnipe(snipeBtn.dataset.betSnipe, 250);
  }
});

// ==================== 結算 3.0 神器（立碑 / 3秒鬼畜回放 / 對帳單 / 踢館連結） ====================

btnGoPlantTombstone.addEventListener('click', async () => {
  engine.playUiClick();
  const text = inputGoEpitaph.value.trim() || '我以為還會漲…';
  btnGoPlantTombstone.disabled = true;
  btnGoPlantTombstone.textContent = '立碑中…';
  const entry = await engine.plantLocalTombstone(text);
  btnGoPlantTombstone.textContent = '✓ 已立碑';
  goTombstoneFeedback.textContent = `🪦 已在賽道座標立下遺言：「${entry.epitaph}」，之後飛過都能踩碑上香！`;
  goTombstoneFeedback.classList.remove('hidden');
});

function stopV3ReplayLoop(): void {
  if (v3ReplayRafId !== null) {
    cancelAnimationFrame(v3ReplayRafId);
    v3ReplayRafId = null;
  }
}

function renderV3MediaTab(tab: V3MediaTabKey): void {
  currentV3MediaTab = tab;
  stopV3ReplayLoop();

  document.querySelectorAll<HTMLButtonElement>('.v3-media-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mediaTab === tab);
  });

  if (tab === 'replay') {
    v3MediaCanvas.width = 540;
    v3MediaCanvas.height = 340;
    v3MediaHint.textContent = '🎬 正在循環播放死前最後 3 秒慢動作鬼畜爆倉快訊！';
    const startMs = performance.now();
    const tick = (now: number) => {
      if (!v3MediaModalOpen || currentV3MediaTab !== 'replay') {
        v3ReplayRafId = null;
        return;
      }
      const ctx = v3MediaCanvas.getContext('2d');
      if (ctx) {
        engine.renderCrashReplayFrame(ctx, 540, 340, (now - startMs) / 1000);
      }
      v3ReplayRafId = requestAnimationFrame(tick);
    };
    v3ReplayRafId = requestAnimationFrame(tick);
    return;
  }

  if (tab === 'receipt') {
    stopV3ReplayLoop();
    const receipt =
      engine.getLastWhatIfReceipt() ??
      (lastHudSnapshot
        ? computeWhatIfReceipt(
            lastHudSnapshot.score,
            lastHudSnapshot.peakPrice,
            lastHudSnapshot.elapsedSec
          )
        : computeWhatIfReceipt(0, 100, 0));
    renderThermalReceiptCanvas(v3MediaCanvas, receipt);
    v3MediaHint.textContent = '🧾 平行時空券商對帳單已生成！';
    return;
  }

  if (tab === 'margin_call' && lastHudSnapshot) {
    renderMarginCallNoticeCanvas(v3MediaCanvas, {
      playerName: lastHudSnapshot.playerName,
      score: lastHudSnapshot.score,
      peakPrice: lastHudSnapshot.peakPrice,
      finalPrice: lastHudSnapshot.price,
      elapsedSec: lastHudSnapshot.elapsedSec,
      hitReason: lastHudSnapshot.hitReason || '追高撞頂・爆倉出局',
      anchorRoast: lastHudSnapshot.anchorTickerText || '老師早就叫你不要追高，哩嘛幫幫忙！',
      leverageUsed: lastHudSnapshot.leverageTier,
      dateText: formatRecordDateTime(new Date().toISOString()),
    });
    v3MediaHint.textContent = '⚠️ 券商違約交割追繳保證金通知單（純屬娛樂）已生成！';
    return;
  }

  if (tab === 'breakup') {
    const summary = engine.getLastBreakupContract();
    if (summary) {
      renderBreakupContractCanvas(v3MediaCanvas, summary);
      v3MediaHint.textContent = '💔 雙人連帶保證船《爆倉絕交協議書》已生成，快甩進群組公審豬隊友！';
    }
    return;
  }

  if (tab === 'boba' && lastHudSnapshot) {
    const runner = engine.getRivalGhostRunner();
    if (runner) {
      const rec = runner.getRecording();
      renderBobaRevengeCertificateCanvas(v3MediaCanvas, {
        challengerName: lastHudSnapshot.playerName,
        challengerScore: lastHudSnapshot.score,
        rivalName: rec.playerName,
        rivalScore: rec.finalScore,
        rivalSkinId: rec.skinId,
        rivalTaunt: rec.taunt,
        bobaCupsOwed: Math.max(1, Math.ceil((lastHudSnapshot.score - rec.finalScore) / 300)),
        dateText: formatRecordDateTime(new Date().toISOString()),
      });
      v3MediaHint.textContent = '🧋 珍奶討債打臉證書已生成，馬上貼給宿敵逼他買單！';
    }
  }
}

function openV3MediaModal(initialTab: V3MediaTabKey): void {
  engine.playUiClick();
  v3MediaModalOpen = true;
  overlayGameOver.classList.add('hidden');
  overlayV3Media.classList.remove('hidden');

  const hasBreakup = Boolean(engine.getLastBreakupContract());
  const hasBoba = Boolean(lastHudSnapshot?.rivalGhostAvenged && engine.getRivalGhostRunner());
  const breakupTabBtn = document.querySelector<HTMLButtonElement>('.v3-media-tab[data-media-tab="breakup"]');
  const bobaTabBtn = document.querySelector<HTMLButtonElement>('.v3-media-tab[data-media-tab="boba"]');
  breakupTabBtn?.classList.toggle('hidden', !hasBreakup);
  bobaTabBtn?.classList.toggle('hidden', !hasBoba);

  renderV3MediaTab(initialTab);
}

function closeV3MediaModal(): void {
  engine.playUiClick();
  stopV3ReplayLoop();
  v3MediaModalOpen = false;
  overlayV3Media.classList.add('hidden');
  if (lastKnownPhase === 'gameover') {
    overlayGameOver.classList.remove('hidden');
  }
}

document.querySelectorAll<HTMLButtonElement>('.v3-media-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.mediaTab as V3MediaTabKey | undefined;
    if (!tab) return;
    engine.playUiClick();
    renderV3MediaTab(tab);
  });
});

btnGoReplay.addEventListener('click', () => openV3MediaModal('replay'));
btnGoReceipt.addEventListener('click', () => openV3MediaModal('receipt'));
btnV3MediaClose.addEventListener('click', closeV3MediaModal);

btnV3MediaDownload.addEventListener('click', () => {
  engine.playUiClick();
  const a = document.createElement('a');
  a.href = v3MediaCanvas.toDataURL('image/png');
  a.download = `stock-rocket-${currentV3MediaTab}.png`;
  a.click();
  v3MediaHint.textContent = '✓ 已下載 PNG 圖片！快傳到 Threads／IG／LINE 群組炫耀！';
});

btnGoGhostLink.addEventListener('click', async () => {
  engine.playUiClick();
  const url = engine.buildLastRivalChallengeUrl('敢不敢超過我的影分身？');
  if (!url) {
    btnGoGhostLink.textContent = '無單人軌跡';
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    btnGoGhostLink.textContent = '✓ 已複製踢館連結！';
    setTimeout(() => {
      btnGoGhostLink.textContent = '👻 踢館連結';
    }, 2200);
  } catch {
    goTombstoneFeedback.textContent = `踢館連結：${url}`;
    goTombstoneFeedback.classList.remove('hidden');
  }
});

// 綁定核心遊戲控制按鈕
btnStart.addEventListener('click', () => {
  const saved = engine.setPlayerName(inputStartName.value);
  syncNameInputs(saved);
  engine.playUiClick();
  if (selectedRunTab === 'daily') {
    engine.startDailyChallenge(false);
  } else if (selectedRunTab === 'scenario') {
    engine.startScenarioGame(selectedScenarioId, false);
  } else if (selectedRunTab === 'lab') {
    openV3LabModal('gameplay');
  } else {
    engine.startNewGame(false);
  }
});
btnResume.addEventListener('click', () => engine.togglePause());
btnPause.addEventListener('click', () => engine.togglePause());
btnPauseRestart.addEventListener('click', () => {
  engine.playUiClick();
  engine.restartCurrentSoloMode();
});
btnRestart.addEventListener('click', () => {
  engine.playUiClick();
  if (engine.getRoomSnapshot().status === 'in_room' || engine.getRoomSnapshot().status === 'playing') {
    if (engine.getRoomSnapshot().isHost) {
      engine.startMultiplayerFromHost();
    }
    return;
  }
  engine.restartCurrentSoloMode();
});
btnMenu.addEventListener('click', () => {
  engine.playUiClick();
  engine.returnToMenu();
});

btnBgm.addEventListener('click', () => engine.toggleBgm());
btnSfx.addEventListener('click', () => engine.toggleSfx());

// URL 啟動參數自動偵測（?room= 邀請房 / ?ghost= 宿敵踢館 / ?chart= 套牢地獄圖）
const inviteCode = getInviteRoomCodeFromUrl();
const urlGhost = getRivalGhostFromUrl(window.location.search);
const urlChartParam = new URLSearchParams(window.location.search).get('chart');
const urlChart = urlChartParam ? decodeCustomChart(urlChartParam) : null;

if (inviteCode) {
  openLobbyModal(inviteCode);
} else if (urlGhost) {
  showAchievementToast([`👻 宿敵 ${urlGhost.playerName} 踢館挑戰載入成功！`]);
  engine.startRivalGhostChallenge(urlGhost, false);
} else if (urlChart) {
  activeCustomCurve = urlChart;
  showAchievementToast([`📸 好友套牢地獄線【${urlChart.name}】載入成功！`]);
  engine.startCustomChartGame(urlChart, false);
}
