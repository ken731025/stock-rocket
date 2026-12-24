import './style.css';
import { MARKET_EVENTS } from './game/config';
import { GameEngine } from './game/engine';
import type { DifficultyId, HudSnapshot } from './game/types';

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

const canvas = getEl<HTMLCanvasElement>('game-canvas');

// HUD 元素
const hudPrice = getEl<HTMLSpanElement>('hud-price');
const hudChange = getEl<HTMLSpanElement>('hud-change');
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

// Overlays
const overlayStart = getEl<HTMLElement>('overlay-start');
const overlayPause = getEl<HTMLElement>('overlay-pause');
const overlayGameOver = getEl<HTMLElement>('overlay-gameover');
const startBest = getEl<HTMLElement>('start-best');

// Game Over 數據
const goReason = getEl<HTMLElement>('go-reason');
const goNewRecord = getEl<HTMLElement>('go-new-record');
const goScore = getEl<HTMLElement>('go-score');
const goBest = getEl<HTMLElement>('go-best');
const goPeakPrice = getEl<HTMLElement>('go-peak-price');
const goFinalPrice = getEl<HTMLElement>('go-final-price');
const goMaxCombo = getEl<HTMLElement>('go-max-combo');
const goTime = getEl<HTMLElement>('go-time');

// 按鈕
const btnStart = getEl<HTMLButtonElement>('btn-start');
const btnBgm = getEl<HTMLButtonElement>('btn-bgm');
const btnSfx = getEl<HTMLButtonElement>('btn-sfx');
const btnPause = getEl<HTMLButtonElement>('btn-pause');
const btnResume = getEl<HTMLButtonElement>('btn-resume');
const btnPauseRestart = getEl<HTMLButtonElement>('btn-pause-restart');
const btnRestart = getEl<HTMLButtonElement>('btn-restart');
const btnMenu = getEl<HTMLButtonElement>('btn-menu');

let lastEventClass = 'event-normal';

function syncHud(snap: HudSnapshot): void {
  // 股價與漲跌幅
  hudPrice.textContent = `$${snap.price.toFixed(2)}`;
  const isPositive = snap.changePct >= 0;
  hudChange.textContent = `${isPositive ? '▲' : '▼'} ${isPositive ? '+' : ''}${snap.changePct.toFixed(2)}%`;
  hudChange.classList.toggle('up', isPositive);
  hudChange.classList.toggle('down', !isPositive);

  // 分數與最高分
  hudScore.textContent = snap.score.toLocaleString();
  hudBest.textContent = snap.bestScore.toLocaleString();
  startBest.textContent = snap.bestScore.toLocaleString();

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

  // 起飛引導條
  launchHint.classList.toggle('hidden', !snap.awaitingLaunch);

  // 切換覆蓋層顯示
  overlayStart.classList.toggle('hidden', snap.phase !== 'menu');
  overlayPause.classList.toggle('hidden', snap.phase !== 'paused');
  overlayGameOver.classList.toggle('hidden', snap.phase !== 'gameover');

  // 暫停與音訊按鈕狀態同步
  btnPause.textContent = snap.phase === 'paused' ? '▶' : '⏸';
  syncAudioButtons(snap.bgmEnabled, snap.sfxEnabled);

  if (snap.phase === 'gameover') {
    goReason.textContent =
      snap.hitSide === 'top'
        ? '追高爆倉！（撞擊通道上緣）'
        : snap.hitSide === 'bottom'
          ? '斷頭墜毀！（撞擊通道下緣）'
          : '偏離軌跡・觸碰通道邊緣';
    goNewRecord.classList.toggle('hidden', !snap.isNewRecord);
    goScore.textContent = snap.score.toLocaleString();
    goBest.textContent = snap.bestScore.toLocaleString();
    goPeakPrice.textContent = `$${snap.peakPrice.toFixed(2)}`;
    goFinalPrice.textContent = `$${snap.price.toFixed(2)}`;
    goFinalPrice.classList.toggle('up-text', snap.price >= 100);
    goFinalPrice.classList.toggle('down-text', snap.price < 100);
    goMaxCombo.textContent = `x${snap.maxCombo.toFixed(1)}`;
    goTime.textContent = formatTime(snap.elapsedSec);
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

const engine = new GameEngine(canvas, syncHud);

// 綁定難度按鈕
const diffButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.diff-btn'));
diffButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const diff = btn.dataset.difficulty as DifficultyId | undefined;
    if (!diff) return;
    engine.playUiClick();
    diffButtons.forEach((b) => b.classList.toggle('active', b === btn));
    engine.setDifficulty(diff);
  });
});

// 綁定控制按鈕
btnStart.addEventListener('click', () => {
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
  engine.startNewGame(false);
});
btnMenu.addEventListener('click', () => {
  engine.playUiClick();
  engine.returnToMenu();
});

btnBgm.addEventListener('click', () => {
  engine.toggleBgm();
});

btnSfx.addEventListener('click', () => {
  engine.toggleSfx();
});
