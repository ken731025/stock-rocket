import { addDoc, collection, doc, setDoc } from 'firebase/firestore';
import { formatTaipeiDateKey, type DeviceType, type TrafficSource } from '../admin/metrics';
import { getDbInstance, isFirebaseConfigured } from '../firebase/config';
import type { DifficultyId, GameMode, HitCause } from './types';

const VISITOR_ID_KEY = 'stock_rocket_visitor_id_v1';
const ADMIN_DEVICE_KEY = 'stock_rocket_admin_device_v1';
const SESSION_VISITED_KEY = 'stock_rocket_session_visit_logged_v1';

/**
 * 依據 Referrer 與網址參數自動歸因流量來源（Threads / 邀請房 / IG / FB / LINE / X / 直接造訪）
 */
export function classifyTrafficSource(
  referrer: string,
  search: string
): { source: TrafficSource; referrerHost: string } {
  const params = new URLSearchParams(search || '');
  if (params.get('room')) {
    return { source: 'invite_room', referrerHost: extractHost(referrer) || 'invite' };
  }

  const utm = (params.get('utm_source') || '').toLowerCase();
  const host = extractHost(referrer);
  const combined = `${utm} ${host}`;

  if (combined.includes('threads')) return { source: 'threads', referrerHost: host || 'threads' };
  if (combined.includes('instagram') || combined.includes('l.instagram')) {
    return { source: 'instagram', referrerHost: host || 'instagram' };
  }
  if (combined.includes('facebook') || combined.includes('fb.com') || combined.includes('l.facebook')) {
    return { source: 'facebook', referrerHost: host || 'facebook' };
  }
  if (combined.includes('line.me') || combined.includes('line')) {
    return { source: 'line', referrerHost: host || 'line' };
  }
  if (combined.includes('t.co') || combined.includes('twitter') || combined.includes('x.com')) {
    return { source: 'x', referrerHost: host || 'x.com' };
  }

  if (!host) {
    return { source: 'direct', referrerHost: '' };
  }

  // 同網域內跳轉不誤算外部來源
  if (host.includes('ken731025.github.io') || host === 'localhost' || host === '127.0.0.1') {
    return { source: 'direct', referrerHost: host };
  }

  return { source: 'other', referrerHost: host };
}

/**
 * 偵測玩家裝置類型（iOS / Android / Desktop）
 */
export function detectDeviceType(userAgent: string): DeviceType {
  const ua = (userAgent || '').toLowerCase();
  if (/iphone|ipad|ipod/.test(ua) || (ua.includes('macintosh') && ua.includes('mobile'))) {
    return 'ios';
  }
  if (ua.includes('android')) {
    return 'android';
  }
  return 'desktop';
}

function extractHost(urlStr: string): string {
  if (!urlStr) return '';
  try {
    return new URL(urlStr).hostname.toLowerCase();
  } catch {
    return '';
  }
}

export interface GameOverTelemetry {
  playerName: string;
  score: number;
  difficulty: DifficultyId;
  mode: GameMode;
  peakPrice: number;
  maxCombo: number;
  elapsedSec: number;
  hitCause: HitCause;
  hitReason: string;
}

/**
 * 非阻塞匿名流量與對局埋點器（僅寫入 Firestore，失敗靜默降級絕不影響遊戲）
 */
export class AnalyticsTracker {
  private visitorId: string;
  private source: TrafficSource;
  private referrerHost: string;
  private device: DeviceType;
  private playerName = '交易員';
  private presenceState: 'menu' | 'playing' | 'lobby' | 'gameover' = 'menu';
  private heartbeatTimer: number | null = null;

  constructor() {
    this.visitorId = this.getOrCreateVisitorId();
    const ref = typeof document !== 'undefined' ? document.referrer : '';
    const search = typeof window !== 'undefined' ? window.location.search : '';
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';

    const classified = classifyTrafficSource(ref, search);
    this.source = classified.source;
    this.referrerHost = classified.referrerHost;
    this.device = detectDeviceType(ua);
  }

  public start(): void {
    if (!isFirebaseConfigured() || typeof window === 'undefined') return;
    this.trackPageVisitOncePerSession();
    this.sendPresenceHeartbeat();

    if (this.heartbeatTimer === null) {
      this.heartbeatTimer = window.setInterval(() => {
        if (document.visibilityState === 'visible') {
          this.sendPresenceHeartbeat();
        }
      }, 45000);
    }
  }

  public stop(): void {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  public setPlayerName(name: string): void {
    const clean = (name || '交易員').trim().slice(0, 14) || '交易員';
    if (this.playerName === clean) return;
    this.playerName = clean;
    this.sendPresenceHeartbeat();
  }

  public setPresenceState(state: 'menu' | 'playing' | 'lobby' | 'gameover'): void {
    if (this.presenceState === state) return;
    this.presenceState = state;
    this.sendPresenceHeartbeat();
  }

  public trackGameOver(data: GameOverTelemetry): void {
    const db = getDbInstance();
    if (!db) return;

    const nowMs = Date.now();
    const payload = {
      visitorId: this.visitorId,
      dateKey: formatTaipeiDateKey(nowMs),
      playerName: (data.playerName || '交易員').trim().slice(0, 14) || '交易員',
      score: Math.max(0, Math.min(9999999, Math.floor(data.score))),
      difficulty: data.difficulty,
      mode: data.mode,
      peakPrice: Math.round(data.peakPrice * 100) / 100,
      maxCombo: Math.round(data.maxCombo * 10) / 10,
      elapsedSec: Math.max(0, Math.round(data.elapsedSec * 10) / 10),
      hitCause: data.hitCause,
      hitReason: (data.hitReason || '').slice(0, 60),
      device: this.device,
      source: this.source,
      isAdminSelf: this.isAdminDevice(),
      createdAtMs: nowMs,
    };

    void addDoc(collection(db, 'games'), payload).catch(() => {
      // 網路離線或阻擋時靜默忽略
    });
  }

  private trackPageVisitOncePerSession(): void {
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(SESSION_VISITED_KEY)) {
        return;
      }
      sessionStorage?.setItem(SESSION_VISITED_KEY, '1');
    } catch {
      // 忽略私密瀏覽限制
    }

    const db = getDbInstance();
    if (!db) return;

    const nowMs = Date.now();
    const screenSize =
      typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown';

    void addDoc(collection(db, 'visits'), {
      visitorId: this.visitorId,
      dateKey: formatTaipeiDateKey(nowMs),
      source: this.source,
      referrerHost: this.referrerHost,
      device: this.device,
      screenSize,
      isAdminSelf: this.isAdminDevice(),
      createdAtMs: nowMs,
    }).catch(() => {
      // 靜默忽略
    });
  }

  private sendPresenceHeartbeat(): void {
    const db = getDbInstance();
    if (!db) return;

    void setDoc(
      doc(db, 'presence', this.visitorId),
      {
        lastSeenMs: Date.now(),
        device: this.device,
        source: this.source,
        state: this.presenceState,
        playerName: this.playerName,
        isAdminSelf: this.isAdminDevice(),
      },
      { merge: true }
    ).catch(() => {
      // 靜默忽略
    });
  }

  private getOrCreateVisitorId(): string {
    try {
      if (typeof localStorage !== 'undefined') {
        const existing = localStorage.getItem(VISITOR_ID_KEY);
        if (existing && existing.length >= 8 && existing.length <= 64) {
          return existing;
        }
        const generated =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem(VISITOR_ID_KEY, generated);
        return generated;
      }
    } catch {
      // 忽略
    }
    return `ephemeral-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  private isAdminDevice(): boolean {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem(ADMIN_DEVICE_KEY) === '1';
    } catch {
      return false;
    }
  }
}

export function markCurrentDeviceAsAdmin(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ADMIN_DEVICE_KEY, '1');
    }
  } catch {
    // 忽略
  }
}
