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
  RoomSnapshot,
  RunKind,
  ScenarioId,
  SkinId,
} from './game/types';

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
const btnLobbyBrawl = getEl<HTMLButtonElement>('btn-lobby-brawl');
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

let lastEventClass = 'event-normal';
let currentLbScope: 'global' | 'daily' | 'local' = 'global';
let currentLbFilter: DifficultyId | 'all' = 'all';
let currentCodexView: 'codex' | 'achievements' = 'codex';
let currentCodexFilter: KnowledgeCategory | 'all' = 'all';
let selectedRunTab: RunKind = 'classic';
let selectedScenarioId: ScenarioId = 'covid_2020';
let clearConfirmPending = false;
let lobbyModalOpen = false;
let skinsModalOpen = false;
let skinsReturnTarget: 'start' | 'lobby' = 'start';
let leaderboardModalOpen = false;
let codexModalOpen = false;
let shareModalOpen = false;
let quizModalOpen = false;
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

    btnLobbyBrawl.disabled = !snap.isHost;
    btnLobbyBrawl.classList.toggle('active', snap.brawlMode);
    btnLobbyBrawl.setAttribute('aria-pressed', String(snap.brawlMode));
    btnLobbyBrawl.textContent = snap.brawlMode ? '已開啟' : '已關閉';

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
      quizModalOpen
  );
  overlayPause.classList.toggle('hidden', snap.phase !== 'paused');
  overlayGameOver.classList.toggle(
    'hidden',
    snap.phase !== 'gameover' ||
      skinsModalOpen ||
      leaderboardModalOpen ||
      codexModalOpen ||
      shareModalOpen ||
      quizModalOpen
  );

  // 暫停按鈕在多人模式下隱藏
  btnPause.classList.toggle('hidden', snap.mode === 'multi');
  btnPause.textContent = snap.phase === 'paused' ? '▶' : '⏸';
  syncAudioButtons(snap.bgmEnabled, snap.sfxEnabled);

  if (snap.phase === 'gameover') {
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
  updateSkinDetailPanel(engine.getSkinId());
  renderSkinGrid();
  startSkinStageLoop();
}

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

// 綁定首頁 3 模式 Tab（經典 / 每日挑戰 / 歷史戰役）
dailyDateLabel.textContent = getTodayDailyDateKey();
const modeTabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.mode-tab[data-run-tab]'));
const scenarioBtns = Array.from(
  document.querySelectorAll<HTMLButtonElement>('.scenario-btn[data-scenario]')
);

function syncStartModePanels(): void {
  panelModeClassic.classList.toggle('hidden', selectedRunTab !== 'classic');
  panelModeDaily.classList.toggle('hidden', selectedRunTab !== 'daily');
  panelModeScenario.classList.toggle('hidden', selectedRunTab !== 'scenario');

  if (selectedRunTab === 'daily') {
    btnStartLabel.textContent = '📅 啟動今日統一挑戰盤';
  } else if (selectedRunTab === 'scenario') {
    const sc = SCENARIO_MAP[selectedScenarioId];
    btnStartLabel.textContent = `${sc.icon} 挑戰：${sc.shortName}`;
  } else {
    btnStartLabel.textContent = '啟動火箭・單人開飛';
  }
}

modeTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const next = tab.dataset.runTab as RunKind | undefined;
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

// 綁定多人大亂鬥開關與即時表情按鈕
btnLobbyBrawl.addEventListener('click', () => {
  if (btnLobbyBrawl.disabled) return;
  engine.playUiClick();
  const next = !engine.getRoomSnapshot().brawlMode;
  engine.setMultiplayerBrawlMode(next);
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

// 綁定核心遊戲控制按鈕
btnStart.addEventListener('click', () => {
  const saved = engine.setPlayerName(inputStartName.value);
  syncNameInputs(saved);
  engine.playUiClick();
  if (selectedRunTab === 'daily') {
    engine.startDailyChallenge(false);
  } else if (selectedRunTab === 'scenario') {
    engine.startScenarioGame(selectedScenarioId, false);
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

// 若網址帶有 ?room=XXXXX 邀請參數，自動開啟加入房間視窗
const inviteCode = getInviteRoomCodeFromUrl();
if (inviteCode) {
  openLobbyModal(inviteCode);
}
