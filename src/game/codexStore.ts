import type { StorageLike } from './leaderboard';
import {
  DEFAULT_UNLOCKED_CARD_IDS,
  KNOWLEDGE_CARDS,
  KNOWLEDGE_CARD_MAP,
} from './stockKnowledge';

export const CODEX_STORAGE_KEY = 'stock_rocket_codex_v1';

interface StoredCodexData {
  unlockedCardIds: string[];
  answeredQuestionIds: string[];
  totalCorrect: number;
}

export class CodexStore {
  private storage: StorageLike | null;
  private unlocked: Set<string>;
  private answered: Set<string>;
  private totalCorrect = 0;

  constructor(storage?: StorageLike | null) {
    if (storage !== undefined) {
      this.storage = storage;
    } else if (typeof localStorage !== 'undefined') {
      this.storage = localStorage;
    } else {
      this.storage = null;
    }

    this.unlocked = new Set(DEFAULT_UNLOCKED_CARD_IDS);
    this.answered = new Set();
    this.load();
  }

  public isUnlocked(cardId: string): boolean {
    return this.unlocked.has(cardId);
  }

  public getUnlockedSet(): ReadonlySet<string> {
    return this.unlocked;
  }

  public getAnsweredSet(): ReadonlySet<string> {
    return this.answered;
  }

  public getProgress(): { unlocked: number; total: number; totalCorrect: number } {
    return {
      unlocked: this.unlocked.size,
      total: KNOWLEDGE_CARDS.length,
      totalCorrect: this.totalCorrect,
    };
  }

  /**
   * 解鎖指定知識卡，若為「首度解鎖」則回傳 true
   */
  public unlock(cardId: string): boolean {
    if (!KNOWLEDGE_CARD_MAP[cardId]) return false;
    if (this.unlocked.has(cardId)) return false;
    this.unlocked.add(cardId);
    this.persist();
    return true;
  }

  /**
   * 記錄答對一題知識問答，同步解鎖對應知識卡
   */
  public recordCorrectAnswer(questionId: string, cardId: string): { unlockedNewCard: boolean } {
    this.answered.add(questionId);
    this.totalCorrect++;
    const unlockedNewCard = this.unlock(cardId);
    this.persist();
    return { unlockedNewCard };
  }

  private load(): void {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(CODEX_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<StoredCodexData>;
      if (Array.isArray(parsed.unlockedCardIds)) {
        for (const id of parsed.unlockedCardIds) {
          if (typeof id === 'string' && KNOWLEDGE_CARD_MAP[id]) {
            this.unlocked.add(id);
          }
        }
      }
      if (Array.isArray(parsed.answeredQuestionIds)) {
        for (const qid of parsed.answeredQuestionIds) {
          if (typeof qid === 'string') {
            this.answered.add(qid);
          }
        }
      }
      if (typeof parsed.totalCorrect === 'number' && Number.isFinite(parsed.totalCorrect)) {
        this.totalCorrect = Math.max(0, Math.floor(parsed.totalCorrect));
      }
    } catch {
      // 忽略損壞快取
    }
  }

  private persist(): void {
    if (!this.storage) return;
    try {
      const data: StoredCodexData = {
        unlockedCardIds: Array.from(this.unlocked),
        answeredQuestionIds: Array.from(this.answered),
        totalCorrect: this.totalCorrect,
      };
      this.storage.setItem(CODEX_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // 忽略私密瀏覽限制
    }
  }
}
