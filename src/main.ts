import './style.css';
import { DIFFICULTY_PRESETS, GAME_CONFIG, MARKET_EVENTS } from './game/config';
import { GameEngine } from './game/engine';
import { formatRecordDateTime, pickRandomTraderName } from './game/leaderboard';
import { buildInviteUrl, getInviteRoomCodeFromUrl } from './game/multiplayer';
import {
  KNOWLEDGE_CARDS,
  KNOWLEDGE_CARD_MAP,
  KNOWLEDGE_CATEGORY_META,
  TRADER_QUOTES,
  type KnowledgeCategory,
  type QuizQuestion,
} from './game/stockKnowledge';
import type { DifficultyId, HudSnapshot, RoomSnapshot } from './game/types';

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

// Overlays
const overlayStart = getEl<HTMLElement>('overlay-start');
const overlayLobby = getEl<HTMLElement>('overlay-lobby');
const overlayLeaderboard = getEl<HTMLElement>('overlay-leaderboard');
const overlayCodex = getEl<HTMLElement>('overlay-codex');
const overlayQuiz = getEl<HTMLElement>('overlay-quiz');
const overlayPause = getEl<HTMLElement>('overlay-pause');
const overlayGameOver = getEl<HTMLElement>('overlay-gameover');
const startBest = getEl<HTMLElement>('start-best');
const startCodexProgress = getEl<HTMLElement>('start-codex-progress');
const inputStartName = getEl<HTMLInputElement>('input-start-name');
const btnRandomName = getEl<HTMLButtonElement>('btn-random-name');
const quoteTicker = getEl<HTMLButtonElement>('quote-ticker');
const quoteText = getEl<HTMLSpanElement>('quote-text');

// 股海知識圖鑑 & 快問快答元素
const codexProgressText = getEl<HTMLSpanElement>('codex-progress-text');
const codexProgressFill = getEl<HTMLDivElement>('codex-progress-fill');
const codexList = getEl<HTMLDivElement>('codex-list');
const btnOpenCodex = getEl<HTMLButtonElement>('btn-open-codex');
const btnCodexQuiz = getEl<HTMLButtonElement>('btn-codex-quiz');
const btnCodexClose = getEl<HTMLButtonElement>('btn-codex-close');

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
const goNewRecord = getEl<HTMLElement>('go-new-record');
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
const lobbyMemberCount = getEl<HTMLSpanElement>('lobby-member-count');
const lobbyMembersList = getEl<HTMLDivElement>('lobby-members-list');
const lobbyStatusMsg = getEl<HTMLDivElement>('lobby-status-msg');
const btnLobbyStart = getEl<HTMLButtonElement>('btn-lobby-start');
const lobbyWaitPill = getEl<HTMLDivElement>('lobby-wait-pill');
const btnLobbyClose = getEl<HTMLButtonElement>('btn-lobby-close');

// Leaderboard 元素
const leaderboardList = getEl<HTMLDivElement>('leaderboard-list');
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
let currentLbFilter: DifficultyId | 'all' = 'all';
let currentCodexFilter: KnowledgeCategory | 'all' = 'all';
let clearConfirmPending = false;
let lobbyModalOpen = false;
let leaderboardModalOpen = false;
let codexModalOpen = false;
let quizModalOpen = false;
let activeQuiz: QuizQuestion | null = null;
let activeQuizIsRevive = false;
let activeQuizWonRevive = false;
let lastKnownPhase: HudSnapshot['phase'] = 'menu';
let quoteIndex = Math.floor(Math.random() * TRADER_QUOTES.length);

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

function renderLeaderboard(): void {
  const records = engine.getLeaderboardRecords(currentLbFilter);
  if (records.length === 0) {
    leaderboardList.innerHTML =
      '<div class="lb-empty">目前還沒有高分紀錄，快起飛創下第一筆歷史成績吧！</div>';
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

    lobbyDiffButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lobbyDiff === snap.difficulty);
    });

    lobbyMembersList.innerHTML = snap.members
      .map(
        (m) => `
          <div class="member-item">
            <div class="member-left">
              <span class="color-dot" style="background:${m.color}"></span>
              <span>${escapeHtml(m.name)}${m.id === snap.selfId ? '（你）' : ''}</span>
            </div>
            ${m.isHost ? '<span class="host-tag">HOST</span>' : '<span class="lb-pill">就緒</span>'}
          </div>
        `
      )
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

function syncHud(snap: HudSnapshot): void {
  lastKnownPhase = snap.phase;
  // 股價與漲跌幅
  hudPrice.textContent = `$${snap.price.toFixed(2)}`;
  const isPositive = snap.changePct >= 0;
  hudChange.textContent = `${isPositive ? '▲' : '▼'} ${isPositive ? '+' : ''}${snap.changePct.toFixed(2)}%`;
  hudChange.classList.toggle('up', isPositive);
  hudChange.classList.toggle('down', !isPositive);

  // 分數、最高分、玩家代號與圖鑑解鎖進度
  hudScore.textContent = snap.score.toLocaleString();
  hudBest.textContent = snap.bestScore.toLocaleString();
  startBest.textContent = snap.bestScore.toLocaleString();
  hudPlayerName.textContent = `👤 ${snap.playerName}`;
  startCodexProgress.textContent = `${snap.codexUnlockedCount}/${snap.codexTotalCount}`;

  // 市場事件快訊
  const meta = MARKET_EVENTS[snap.eventType];
  if (lastEventClass !== meta.cssClass) {
    hudEvent.classList.remove(lastEventClass);
    hudEvent.classList.add(meta.cssClass);
    lastEventClass = meta.cssClass;
  }
  hudEventIcon.textContent = meta.icon;
  hudEventTitle.textContent = meta.title;
  hudEventSub.textContent = meta.subtitle;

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

  // 覆蓋層管理
  overlayStart.classList.toggle(
    'hidden',
    snap.phase !== 'menu' ||
      lobbyModalOpen ||
      leaderboardModalOpen ||
      codexModalOpen ||
      quizModalOpen
  );
  overlayPause.classList.toggle('hidden', snap.phase !== 'paused');
  overlayGameOver.classList.toggle(
    'hidden',
    snap.phase !== 'gameover' || leaderboardModalOpen || codexModalOpen || quizModalOpen
  );

  // 暫停按鈕在多人模式下隱藏
  btnPause.classList.toggle('hidden', snap.mode === 'multi');
  btnPause.textContent = snap.phase === 'paused' ? '▶' : '⏸';
  syncAudioButtons(snap.bgmEnabled, snap.sfxEnabled);

  if (snap.phase === 'gameover') {
    const isMulti = snap.mode === 'multi';
    goBadge.textContent = isMulti
      ? 'MULTIPLAYER MATCH // 多人對戰結算'
      : 'LIQUIDATED // 爆倉出局';
    goReason.textContent = snap.hitReason || '偏離軌跡・爆倉出局';
    goNewRecord.classList.toggle('hidden', !snap.isNewRecord);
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

// ==================== 股海知識圖鑑 & 快問快答 ====================

function renderCodex(): void {
  const prog = engine.getCodexProgress();
  codexProgressText.textContent = `已解鎖 ${prog.unlocked} / ${prog.total}（答對 ${prog.totalCorrect} 題）`;
  codexProgressFill.style.width = `${Math.round((prog.unlocked / Math.max(1, prog.total)) * 100)}%`;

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

// 排行榜篩選 Tabs
const filterTabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.filter-tab'));
filterTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const f = tab.dataset.lbFilter as DifficultyId | 'all' | undefined;
    if (!f) return;
    engine.playUiClick();
    currentLbFilter = f;
    filterTabs.forEach((t) => t.classList.toggle('active', t === tab));
    renderLeaderboard();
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

// 綁定核心遊戲控制按鈕
btnStart.addEventListener('click', () => {
  const saved = engine.setPlayerName(inputStartName.value);
  syncNameInputs(saved);
  engine.playUiClick();
  engine.startNewGame(false);
});
btnResume.addEventListener('click', () => engine.togglePause());
btnPause.addEventListener('click', () => engine.togglePause());
btnPauseRestart.addEventListener('click', () => {
  engine.playUiClick();
  engine.startNewGame(false);
});
btnRestart.addEventListener('click', () => {
  engine.playUiClick();
  if (engine.getRoomSnapshot().status === 'in_room' || engine.getRoomSnapshot().status === 'playing') {
    if (engine.getRoomSnapshot().isHost) {
      engine.startMultiplayerFromHost();
    }
    return;
  }
  engine.startNewGame(false);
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
