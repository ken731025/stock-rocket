import { describe, expect, it } from 'vitest';
import { CodexStore } from '../game/codexStore';
import type { StorageLike } from '../game/leaderboard';
import {
  DEFAULT_UNLOCKED_CARD_IDS,
  KNOWLEDGE_CARDS,
  KNOWLEDGE_CARD_MAP,
  QUIZ_QUESTIONS,
  TRADER_QUOTES,
  pickQuizQuestion,
  pickReviewCardForRun,
} from '../game/stockKnowledge';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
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

describe('股票知識庫、問答題庫與股海圖鑑系統', () => {
  it('20 張知識卡、24 題選擇題與 16 則金句資料結構完整無重複', () => {
    expect(KNOWLEDGE_CARDS.length).toBe(20);
    expect(QUIZ_QUESTIONS.length).toBe(24);
    expect(TRADER_QUOTES.length).toBe(16);

    const cardIds = new Set(KNOWLEDGE_CARDS.map((c) => c.id));
    expect(cardIds.size).toBe(KNOWLEDGE_CARDS.length);

    const qIds = new Set<string>();
    for (const q of QUIZ_QUESTIONS) {
      expect(qIds.has(q.id)).toBe(false);
      qIds.add(q.id);
      expect(KNOWLEDGE_CARD_MAP[q.cardId]).toBeDefined();
      expect(q.options.length).toBe(3);
      expect([0, 1, 2]).toContain(q.correctIndex);
      expect(q.explanation.length).toBeGreaterThan(8);
    }
  });

  it('pickReviewCardForRun 依本局死因精準配對對應股市知識卡', () => {
    const empty = new Set<string>();

    expect(
      pickReviewCardForRun(
        { hitCause: 'obstacle_gate', seenEvents: [], seenPowerups: [], maxCombo: 1 },
        empty
      ).id
    ).toBe('circuit_breaker');

    expect(
      pickReviewCardForRun(
        { hitCause: 'obstacle_mine', seenEvents: [], seenPowerups: [], maxCombo: 1 },
        empty
      ).id
    ).toBe('black_swan');

    expect(
      pickReviewCardForRun(
        { hitCause: 'top', seenEvents: [], seenPowerups: [], maxCombo: 1 },
        empty
      ).id
    ).toBe('fomo');

    expect(
      pickReviewCardForRun(
        { hitCause: 'bottom', seenEvents: [], seenPowerups: [], maxCombo: 1 },
        empty
      ).id
    ).toBe('margin_call');
  });

  it('CodexStore 正確管理預設解鎖、新卡解鎖持久化與抽題優先未答對題目', () => {
    const storage = createMemoryStorage();
    const store = new CodexStore(storage);

    expect(store.getProgress().unlocked).toBe(DEFAULT_UNLOCKED_CARD_IDS.length);
    expect(store.isUnlocked('red_green')).toBe(true);
    expect(store.isUnlocked('circuit_breaker')).toBe(false);

    // 首次解鎖回傳 true，重複解鎖回傳 false
    expect(store.unlock('circuit_breaker')).toBe(true);
    expect(store.unlock('circuit_breaker')).toBe(false);

    const ans = store.recordCorrectAnswer('q_black_swan', 'black_swan');
    expect(ans.unlockedNewCard).toBe(true);
    expect(store.getProgress().totalCorrect).toBe(1);

    // 模擬重載頁面從 storage 讀取進度
    const reloaded = new CodexStore(storage);
    expect(reloaded.isUnlocked('circuit_breaker')).toBe(true);
    expect(reloaded.isUnlocked('black_swan')).toBe(true);
    expect(reloaded.getProgress().totalCorrect).toBe(1);

    // 驗證抽題優先避開已答對題目
    const q = pickQuizQuestion(
      { hitCause: 'obstacle_mine', seenEvents: [], seenPowerups: [], maxCombo: 1 },
      reloaded.getAnsweredSet(),
      () => 0
    );
    expect(q.id).not.toBe('q_black_swan');
  });
});
