import { describe, expect, it } from 'vitest';
import {
  computeDashboardSummary,
  formatTaipeiDateKey,
  type GameDoc,
  type PresenceDoc,
  type VisitDoc,
} from '../admin/metrics';
import { classifyTrafficSource, detectDeviceType } from '../game/analytics';

describe('流量來源歸因與站長戰情室指標計算', () => {
  it('classifyTrafficSource 能精準辨識 Threads、邀請連結、IG、LINE 與直接造訪', () => {
    expect(classifyTrafficSource('https://www.threads.net/@user/post/123', '').source).toBe(
      'threads'
    );
    expect(classifyTrafficSource('https://www.threads.com/', '').source).toBe('threads');
    expect(classifyTrafficSource('https://l.instagram.com/', '').source).toBe('instagram');
    expect(classifyTrafficSource('https://liff.line.me/', '').source).toBe('line');
    expect(classifyTrafficSource('', '?room=K7M9P').source).toBe('invite_room');
    expect(classifyTrafficSource('', '').source).toBe('direct');
    expect(classifyTrafficSource('https://ken731025.github.io/stock-rocket/', '').source).toBe(
      'direct'
    );
  });

  it('detectDeviceType 能正確區分 iOS、Android 與電腦桌面', () => {
    expect(
      detectDeviceType(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15'
      )
    ).toBe('ios');
    expect(
      detectDeviceType('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36')
    ).toBe('android');
    expect(
      detectDeviceType('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0')
    ).toBe('desktop');
  });

  it('computeDashboardSummary 正確統計在線人數、PV/UV、死因分佈並支援排除站長自測流量', () => {
    const nowMs = Date.UTC(2026, 11, 24, 10, 0, 0); // 台灣 2026-12-24 18:00
    const todayKey = formatTaipeiDateKey(nowMs);
    expect(todayKey).toBe('2026-12-24');

    const visits: VisitDoc[] = [
      {
        id: 'v1',
        visitorId: 'u1',
        dateKey: todayKey,
        source: 'threads',
        referrerHost: 'threads.net',
        device: 'ios',
        screenSize: '390x844',
        isAdminSelf: false,
        createdAtMs: nowMs - 10000,
      },
      {
        id: 'v2',
        visitorId: 'u1', // 同訪客二次造訪 -> PV+1, UV 不重複計
        dateKey: todayKey,
        source: 'threads',
        referrerHost: 'threads.net',
        device: 'ios',
        screenSize: '390x844',
        isAdminSelf: false,
        createdAtMs: nowMs - 5000,
      },
      {
        id: 'v3',
        visitorId: 'admin1',
        dateKey: todayKey,
        source: 'direct',
        referrerHost: '',
        device: 'desktop',
        screenSize: '1920x1080',
        isAdminSelf: true,
        createdAtMs: nowMs - 2000,
      },
    ];

    const games: GameDoc[] = [
      {
        id: 'g1',
        visitorId: 'u1',
        dateKey: todayKey,
        playerName: '脆友阿豪',
        score: 880,
        difficulty: 'wallstreet',
        mode: 'multi',
        peakPrice: 145.5,
        maxCombo: 3.5,
        elapsedSec: 42.5,
        hitCause: 'obstacle_gate',
        hitReason: '觸發熔斷！（撞擊雷射閘）',
        device: 'ios',
        source: 'threads',
        isAdminSelf: false,
        createdAtMs: nowMs - 8000,
      },
      {
        id: 'g2',
        visitorId: 'admin1',
        dateKey: todayKey,
        playerName: '站長自測',
        score: 9999,
        difficulty: 'trader',
        mode: 'solo',
        peakPrice: 200,
        maxCombo: 5,
        elapsedSec: 90,
        hitCause: 'top',
        hitReason: '追高爆倉！（撞擊通道上緣）',
        device: 'desktop',
        source: 'direct',
        isAdminSelf: true,
        createdAtMs: nowMs - 1000,
      },
    ];

    const presence: PresenceDoc[] = [
      {
        visitorId: 'u1',
        lastSeenMs: nowMs - 30_000, // 30 秒前活躍 -> 在線
        device: 'ios',
        source: 'threads',
        state: 'playing',
        isAdminSelf: false,
      },
      {
        visitorId: 'u2',
        lastSeenMs: nowMs - 5 * 60_000, // 5 分鐘前 -> 已離線
        device: 'android',
        source: 'invite_room',
        state: 'menu',
        isAdminSelf: false,
      },
    ];

    // 排除站長自測流量
    const filtered = computeDashboardSummary(visits, games, presence, {
      excludeAdminSelf: true,
      nowMs,
      trendDays: 14,
    });
    expect(filtered.onlineTotal).toBe(1);
    expect(filtered.onlinePlaying).toBe(1);
    expect(filtered.todayPv).toBe(2);
    expect(filtered.todayUv).toBe(1);
    expect(filtered.totalGames).toBe(1);
    expect(filtered.multiGames).toBe(1);
    expect(filtered.topGame?.score).toBe(880);
    expect(filtered.dailySeries.length).toBe(14);
    expect(filtered.sourceBreakdown[0].key).toBe('threads');
    expect(filtered.deathBreakdown[0].key).toBe('obstacle_gate');

    // 包含站長自測流量
    const all = computeDashboardSummary(visits, games, presence, {
      excludeAdminSelf: false,
      nowMs,
      trendDays: 14,
    });
    expect(all.todayPv).toBe(3);
    expect(all.todayUv).toBe(2);
    expect(all.topGame?.score).toBe(9999);
  });
});
