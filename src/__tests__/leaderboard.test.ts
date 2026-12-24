import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PLAYER_NAME,
  LEGACY_BEST_SCORE_KEY,
  LeaderboardStore,
  MAX_STORED_RECORDS,
  RANDOM_TRADER_NAMES,
  formatRecordDateTime,
  pickRandomTraderName,
  sanitizePlayerName,
  type StorageLike,
} from '../game/leaderboard';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('歷史高分紀錄榜 (LeaderboardStore)', () => {
  it('formatRecordDateTime 正確輸出 YYYY/MM/DD HH:mm:ss 格式', () => {
    const dt = new Date(2026, 11, 24, 9, 5, 7); // 2026/12/24 09:05:07
    expect(formatRecordDateTime(dt.toISOString())).toBe('2026/12/24 09:05:07');
  });

  it('自動依分數降序保留前 20 筆紀錄並支援難度篩選', () => {
    const storage = createMemoryStorage();
    const store = new LeaderboardStore(storage);

    for (let i = 1; i <= 25; i++) {
      store.addRecord({
        score: i * 100,
        difficulty: i % 3 === 0 ? 'wallstreet' : i % 2 === 0 ? 'trader' : 'retail',
        mode: i % 4 === 0 ? 'multi' : 'solo',
        playerName: `玩家${i}`,
        peakPrice: 120 + i,
        finalPrice: 110,
        maxCombo: 2.5,
        elapsedSec: 30,
        hitReason: '測試',
        playedAt: new Date(2026, 11, 24, 14, 0, i),
      });
    }

    const all = store.getRecords('all');
    expect(all.length).toBe(MAX_STORED_RECORDS);
    expect(all[0].score).toBe(2500);
    expect(all[all.length - 1].score).toBe(600);
    expect(store.getBestScore()).toBe(2500);

    const extremeOnly = store.getRecords('wallstreet');
    expect(extremeOnly.length).toBeGreaterThan(0);
    expect(extremeOnly.every((r) => r.difficulty === 'wallstreet')).toBe(true);
  });

  it('能自動遷移舊版單一最高分紀錄至新歷史紀錄榜', () => {
    const storage = createMemoryStorage({
      [LEGACY_BEST_SCORE_KEY]: '1759',
    });
    const store = new LeaderboardStore(storage);

    expect(store.getBestScore()).toBe(1759);
    const records = store.getRecords('all');
    expect(records.length).toBe(1);
    expect(records[0].score).toBe(1759);
    expect(records[0].playedAtIso).toBeTruthy();
  });

  it('sanitizePlayerName 與 pickRandomTraderName 正確正規化與產生不重複代號', () => {
    expect(sanitizePlayerName('   ')).toBe(DEFAULT_PLAYER_NAME);
    expect(sanitizePlayerName('  Ken   Pro  ')).toBe('Ken Pro');
    expect(sanitizePlayerName('一二三四五六七八九十甲乙丙丁戊己')).toHaveLength(14);

    const picked = pickRandomTraderName('華爾街火箭', () => 0);
    expect(RANDOM_TRADER_NAMES).toContain(picked);
    expect(picked).not.toBe('華爾街火箭');
  });
});
