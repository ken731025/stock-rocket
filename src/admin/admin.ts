import './admin.css';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { collection, limit, onSnapshot, orderBy, query, type Unsubscribe } from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  getDbInstance,
  getFirebaseApp,
  isFirebaseConfigured,
} from '../firebase/config';
import { markCurrentDeviceAsAdmin } from '../game/analytics';
import { formatRecordDateTime } from '../game/leaderboard';
import {
  DEVICE_META,
  DIFF_META,
  SOURCE_META,
  computeDashboardSummary,
  type BreakdownItem,
  type DailyPoint,
  type DashboardSummary,
  type GameDoc,
  type PresenceDoc,
  type VisitDoc,
} from './metrics';

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`找不到元素 #${id}`);
  return el as T;
}

function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}m ${rem}s` : `${sec.toFixed(1)}s`;
}

// DOM 元素
const authGate = getEl<HTMLElement>('auth-gate');
const dashboard = getEl<HTMLElement>('dashboard');
const btnGoogleLogin = getEl<HTMLButtonElement>('btn-google-login');
const authMessage = getEl<HTMLDivElement>('auth-message');
const btnLogout = getEl<HTMLButtonElement>('btn-logout');
const adminEmailEl = getEl<HTMLSpanElement>('admin-email');
const chkExcludeSelf = getEl<HTMLInputElement>('chk-exclude-self');
const dashStatus = getEl<HTMLDivElement>('dash-status');

// KPI
const kpiOnline = getEl<HTMLDivElement>('kpi-online');
const kpiOnlineSub = getEl<HTMLDivElement>('kpi-online-sub');
const kpiTodayPv = getEl<HTMLDivElement>('kpi-today-pv');
const kpiTodayGames = getEl<HTMLDivElement>('kpi-today-games');
const kpiTotalPv = getEl<HTMLDivElement>('kpi-total-pv');
const kpiTotalGames = getEl<HTMLDivElement>('kpi-total-games');
const kpiModeSplit = getEl<HTMLDivElement>('kpi-mode-split');
const kpiTopScore = getEl<HTMLDivElement>('kpi-top-score');
const kpiTopMeta = getEl<HTMLDivElement>('kpi-top-meta');
const kpiAvg = getEl<HTMLDivElement>('kpi-avg');
const kpiAvgSec = getEl<HTMLDivElement>('kpi-avg-sec');

// 圖表與分佈
const trendChart = getEl<HTMLDivElement>('trend-chart');
const chartHoverDetail = getEl<HTMLDivElement>('chart-hover-detail');
const bdSource = getEl<HTMLDivElement>('bd-source');
const bdDevice = getEl<HTMLDivElement>('bd-device');
const bdDifficulty = getEl<HTMLDivElement>('bd-difficulty');
const bdDeath = getEl<HTMLDivElement>('bd-death');

// 表格
const gamesTbody = getEl<HTMLTableSectionElement>('games-tbody');
const tableCount = getEl<HTMLSpanElement>('table-count');
const tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'));

let visitsCache: VisitDoc[] = [];
let gamesCache: GameDoc[] = [];
let presenceCache: PresenceDoc[] = [];
let activeTableTab: 'recent' | 'top' = 'recent';
let unsubscribers: Unsubscribe[] = [];
let refreshClockId: number | null = null;

function showAuthMsg(msg: string, isError = false): void {
  authMessage.textContent = msg;
  authMessage.classList.remove('hidden');
  authMessage.classList.toggle('error', isError);
}

function showDashError(msg: string): void {
  dashStatus.textContent = msg;
  dashStatus.classList.remove('hidden');
}

function stopSubscriptions(): void {
  unsubscribers.forEach((unsub) => unsub());
  unsubscribers = [];
  if (refreshClockId !== null) {
    clearInterval(refreshClockId);
    refreshClockId = null;
  }
}

function renderBreakdown(container: HTMLElement, items: BreakdownItem[]): void {
  if (items.length === 0) {
    container.innerHTML = '<div class="empty-note">尚無資料</div>';
    return;
  }

  container.innerHTML = items
    .map(
      (item) => `
        <div class="bar-item">
          <div class="bar-top">
            <span>${escapeHtml(item.label)}</span>
            <span class="mono">${item.count.toLocaleString()} (${item.pct}%)</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${Math.max(3, item.pct)}%;background:${item.color}"></div>
          </div>
        </div>
      `
    )
    .join('');
}

function renderTrendSvg(series: DailyPoint[]): void {
  const W = 760;
  const H = 220;
  const padL = 38;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;

  const maxVal = Math.max(
    4,
    ...series.map((d) => Math.max(d.pv, d.uv, d.games))
  );
  const stepX = chartW / Math.max(1, series.length);

  const yOf = (val: number) => padT + chartH - (val / maxVal) * chartH;

  // 水平參考線
  const gridLines = [0, 0.5, 1].map((ratio) => {
    const val = Math.round(maxVal * ratio);
    const y = yOf(val);
    return `
      <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(148,163,184,0.14)" stroke-dasharray="4 4" />
      <text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#94a3b8" font-size="10" font-family="JetBrains Mono, monospace">${val}</text>
    `;
  });

  // 每日 PV（藍）與 UV（綠）並列長條 + 互動區
  const bars = series.map((d, idx) => {
    const cx = padL + idx * stepX + stepX * 0.5;
    const barW = Math.min(13, stepX * 0.28);
    const pvY = yOf(d.pv);
    const pvH = Math.max(2, padT + chartH - pvY);
    const uvY = yOf(d.uv);
    const uvH = Math.max(2, padT + chartH - uvY);

    return `
      <g class="day-col" data-day-idx="${idx}">
        <rect x="${cx - barW - 1.5}" y="${pvY}" width="${barW}" height="${pvH}" rx="3" fill="rgba(56,189,248,0.72)" />
        <rect x="${cx + 1.5}" y="${uvY}" width="${barW}" height="${uvH}" rx="3" fill="rgba(0,255,136,0.85)" />
        <text x="${cx}" y="${H - 12}" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="JetBrains Mono, monospace">${d.label}</text>
        <rect x="${padL + idx * stepX}" y="${padT}" width="${stepX}" height="${chartH + 22}" fill="transparent" style="cursor:pointer" />
      </g>
    `;
  });

  // 每日完局場數紫線
  const linePts = series
    .map((d, idx) => {
      const cx = padL + idx * stepX + stepX * 0.5;
      return `${cx.toFixed(1)},${yOf(d.games).toFixed(1)}`;
    })
    .join(' ');

  const dots = series.map((d, idx) => {
    const cx = padL + idx * stepX + stepX * 0.5;
    const cy = yOf(d.games);
    return `<circle cx="${cx}" cy="${cy}" r="3.2" fill="#c084fc" stroke="#050811" stroke-width="1.4" />`;
  });

  trendChart.innerHTML = `
    <svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="近 14 天流量與開局趨勢圖">
      ${gridLines.join('')}
      ${bars.join('')}
      <polyline points="${linePts}" fill="none" stroke="#c084fc" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />
      ${dots.join('')}
    </svg>
  `;

  // 綁定滑鼠移入／點擊單日明細
  trendChart.querySelectorAll<SVGGElement>('.day-col').forEach((col) => {
    const idx = Number(col.dataset.dayIdx);
    const point = series[idx];
    if (!point) return;
    const show = () => {
      chartHoverDetail.textContent = `${point.dateKey}｜造訪 ${point.pv} PV・訪客 ${point.uv} UV・開局 ${point.games} 場`;
    };
    col.addEventListener('mouseenter', show);
    col.addEventListener('click', show);
  });
}

function renderGamesTable(summary: DashboardSummary): void {
  const rows = activeTableTab === 'recent' ? summary.recentGames : summary.topGames;
  tableCount.textContent = `${rows.length} 筆`;

  if (rows.length === 0) {
    gamesTbody.innerHTML = '<tr><td colspan="9" class="empty-note">尚無對局紀錄</td></tr>';
    return;
  }

  gamesTbody.innerHTML = rows
    .map((g, idx) => {
      const timeStr = formatRecordDateTime(new Date(g.createdAtMs).toISOString());
      const diffMeta = DIFF_META[g.difficulty] ?? { label: g.difficulty };
      const devLabel = DEVICE_META[g.device]?.label.split(' ')[0] ?? g.device;
      const srcLabel = SOURCE_META[g.source]?.label.split(' ')[0] ?? g.source;
      const rankPrefix =
        activeTableTab === 'top'
          ? idx === 0
            ? '🥇 '
            : idx === 1
              ? '🥈 '
              : idx === 2
                ? '🥉 '
                : `#${idx + 1} `
          : '';

      return `
        <tr>
          <td class="mono">${timeStr}</td>
          <td><strong>${rankPrefix}${escapeHtml(g.playerName)}</strong>${g.isAdminSelf ? ' <span class="pill">站長</span>' : ''}</td>
          <td class="mono"><strong>${g.score.toLocaleString()}</strong></td>
          <td><span class="pill diff-${g.difficulty}">${escapeHtml(diffMeta.label)}</span></td>
          <td><span class="pill ${g.mode === 'multi' ? 'mode-multi' : ''}">${g.mode === 'multi' ? '多人' : '單人'}</span></td>
          <td class="mono">$${g.peakPrice.toFixed(2)}</td>
          <td class="mono">${formatSec(g.elapsedSec)}</td>
          <td>${escapeHtml(g.hitReason || '-')}</td>
          <td><span class="pill">${escapeHtml(devLabel)}</span> <span class="pill">${escapeHtml(srcLabel)}</span></td>
        </tr>
      `;
    })
    .join('');
}

function renderAll(): void {
  const summary = computeDashboardSummary(visitsCache, gamesCache, presenceCache, {
    excludeAdminSelf: chkExcludeSelf.checked,
    nowMs: Date.now(),
    trendDays: 14,
  });

  kpiOnline.textContent = summary.onlineTotal.toLocaleString();
  kpiOnlineSub.textContent = `目前 ${summary.onlinePlaying} 人飛行中`;

  kpiTodayPv.textContent = `${summary.todayPv} / ${summary.todayUv}`;
  kpiTodayGames.textContent = `今日開局 ${summary.todayGames} 場`;

  kpiTotalPv.textContent = `${summary.totalPv.toLocaleString()} / ${summary.totalUv.toLocaleString()}`;
  kpiTotalGames.textContent = summary.totalGames.toLocaleString();
  kpiModeSplit.textContent = `單人 ${summary.soloGames} ・ 多人 ${summary.multiGames}`;

  if (summary.topGame) {
    kpiTopScore.textContent = summary.topGame.score.toLocaleString();
    kpiTopMeta.textContent = `${summary.topGame.playerName}（${DIFF_META[summary.topGame.difficulty]?.label ?? summary.topGame.difficulty}）`;
  } else {
    kpiTopScore.textContent = '0';
    kpiTopMeta.textContent = '尚無紀錄';
  }

  kpiAvg.textContent = summary.avgScore.toLocaleString();
  kpiAvgSec.textContent = `平均存活 ${summary.avgSurvivalSec.toFixed(1)} 秒`;

  renderTrendSvg(summary.dailySeries);
  renderBreakdown(bdSource, summary.sourceBreakdown);
  renderBreakdown(bdDevice, summary.deviceBreakdown);
  renderBreakdown(bdDifficulty, summary.difficultyBreakdown);
  renderBreakdown(bdDeath, summary.deathBreakdown);
  renderGamesTable(summary);
}

function startRealtimeDashboard(): void {
  const db = getDbInstance();
  if (!db) {
    showDashError('Firebase 尚未完成設定');
    return;
  }

  stopSubscriptions();
  dashStatus.classList.add('hidden');

  // 1. 訂閱最近 2000 筆造訪紀錄
  const qVisits = query(collection(db, 'visits'), orderBy('createdAtMs', 'desc'), limit(2000));
  unsubscribers.push(
    onSnapshot(
      qVisits,
      (snap) => {
        visitsCache = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<VisitDoc, 'id'>),
        }));
        renderAll();
      },
      (err) => {
        showDashError(`無法讀取造訪資料：${err.message}`);
      }
    )
  );

  // 2. 訂閱最近 1000 筆對局紀錄
  const qGames = query(collection(db, 'games'), orderBy('createdAtMs', 'desc'), limit(1000));
  unsubscribers.push(
    onSnapshot(
      qGames,
      (snap) => {
        gamesCache = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GameDoc, 'id'>),
        }));
        renderAll();
      },
      (err) => {
        showDashError(`無法讀取對局資料：${err.message}`);
      }
    )
  );

  // 3. 訂閱即時在線心跳
  const qPresence = query(collection(db, 'presence'), orderBy('lastSeenMs', 'desc'), limit(200));
  unsubscribers.push(
    onSnapshot(
      qPresence,
      (snap) => {
        presenceCache = snap.docs.map((d) => ({
          visitorId: d.id,
          ...(d.data() as Omit<PresenceDoc, 'visitorId'>),
        }));
        renderAll();
      },
      (err) => {
        showDashError(`無法讀取在線狀態：${err.message}`);
      }
    )
  );

  // 每 20 秒刷新一次「近 2 分鐘在線」判定視窗
  refreshClockId = window.setInterval(() => {
    renderAll();
  }, 20000);
}

function handleAuthenticatedUser(user: User | null): void {
  const app = getFirebaseApp();
  const auth = app ? getAuth(app) : null;
  if (!user) {
    stopSubscriptions();
    dashboard.classList.add('hidden');
    authGate.classList.remove('hidden');
    return;
  }

  if (user.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
    stopSubscriptions();
    dashboard.classList.add('hidden');
    authGate.classList.remove('hidden');
    showAuthMsg(`權限不足：${user.email ?? '未知帳號'} 非站長帳號，已拒絕存取。`, true);
    if (auth) {
      void signOut(auth);
    }
    return;
  }

  // 驗證通過：標記本裝置為站長裝置並開啟即時戰情室
  markCurrentDeviceAsAdmin();
  adminEmailEl.textContent = user.email ?? ADMIN_EMAIL;
  authGate.classList.add('hidden');
  dashboard.classList.remove('hidden');
  startRealtimeDashboard();
}

function bootstrap(): void {
  if (!isFirebaseConfigured()) {
    showAuthMsg('Firebase 設定尚未填入，無法連線後台。', true);
    btnGoogleLogin.disabled = true;
    return;
  }

  const app = getFirebaseApp();
  const auth = app ? getAuth(app) : null;
  if (!auth) {
    showAuthMsg('無法初始化認證服務。', true);
    return;
  }

  onAuthStateChanged(auth, handleAuthenticatedUser);

  btnGoogleLogin.addEventListener('click', async () => {
    btnGoogleLogin.disabled = true;
    showAuthMsg('正在開啟 Google 安全登入視窗…', false);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed')) {
        showAuthMsg('請先在 Firebase Console → Authentication → Sign-in method 開啟 Google 登入！', true);
      } else if (msg.includes('unauthorized-domain')) {
        showAuthMsg('請將目前網域加入 Firebase Console → Authentication → Settings → Authorized domains！', true);
      } else {
        showAuthMsg(`登入失敗或已取消：${msg}`, true);
      }
    } finally {
      btnGoogleLogin.disabled = false;
    }
  });

  btnLogout.addEventListener('click', async () => {
    stopSubscriptions();
    await signOut(auth);
    showAuthMsg('已安全登出站長後台。', false);
  });

  chkExcludeSelf.addEventListener('change', () => {
    renderAll();
  });

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tableTab as 'recent' | 'top' | undefined;
      if (!tab) return;
      activeTableTab = tab;
      tabButtons.forEach((b) => b.classList.toggle('active', b === btn));
      renderAll();
    });
  });
}

bootstrap();
