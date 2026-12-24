import type { DifficultyId, GameMode, ScoreRecord } from './types';

export const RECORDS_STORAGE_KEY = 'stock_rocket_records_v1';
export const LEGACY_BEST_SCORE_KEY = 'stock_rocket_best_score_v1';
export const PLAYER_NAME_STORAGE_KEY = 'stock_rocket_player_name_v1';
export const MAX_STORED_RECORDS = 20;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface NewScoreInput {
  score: number;
  difficulty: DifficultyId;
  mode: GameMode;
  playerName: string;
  peakPrice: number;
  finalPrice: number;
  maxCombo: number;
  elapsedSec: number;
  hitReason: string;
  playedAt?: Date;
}

/**
 * 將 ISO 時間格式化為清晰易讀的本地日期與精確時間：YYYY/MM/DD HH:mm:ss
 */
export function formatRecordDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '--/--/-- --:--:--';
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${y}/${m}/${d} ${hh}:${mm}:${ss}`;
}

export class LeaderboardStore {
  private storage: StorageLike | null;
  private records: ScoreRecord[] = [];

  constructor(storage?: StorageLike | null) {
    if (storage !== undefined) {
      this.storage = storage;
    } else if (typeof localStorage !== 'undefined') {
      this.storage = localStorage;
    } else {
      this.storage = null;
    }
    this.records = this.loadAndMigrate();
  }

  public getRecords(filter: DifficultyId | 'all' = 'all'): ScoreRecord[] {
    if (filter === 'all') {
      return [...this.records];
    }
    return this.records.filter((r) => r.difficulty === filter);
  }

  public getBestScore(): number {
    if (this.records.length === 0) return 0;
    return this.records[0].score;
  }

  /**
   * 寫入一筆新成績，依分數降序保留前 20 筆；回傳是否刷新最高分與新增紀錄
   */
  public addRecord(input: NewScoreInput): {
    isNewBest: boolean;
    record: ScoreRecord | null;
  } {
    const cleanScore = Math.max(0, Math.floor(input.score));
    if (cleanScore <= 0) {
      return { isNewBest: false, record: null };
    }

    const prevBest = this.getBestScore();
    const playedAt = input.playedAt ?? new Date();
    const record: ScoreRecord = {
      id: `${playedAt.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
      score: cleanScore,
      difficulty: input.difficulty,
      mode: input.mode,
      playerName: (input.playerName || '交易員').trim().slice(0, 14) || '交易員',
      peakPrice: Math.round(input.peakPrice * 100) / 100,
      finalPrice: Math.round(input.finalPrice * 100) / 100,
      maxCombo: Math.round(input.maxCombo * 10) / 10,
      elapsedSec: Math.max(0, Math.round(input.elapsedSec * 10) / 10),
      hitReason: input.hitReason,
      playedAtIso: playedAt.toISOString(),
    };

    this.records = [...this.records, record]
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return new Date(b.playedAtIso).getTime() - new Date(a.playedAtIso).getTime();
      })
      .slice(0, MAX_STORED_RECORDS);

    this.persist();
    return {
      isNewBest: cleanScore > prevBest,
      record,
    };
  }

  public clearAll(): void {
    this.records = [];
    this.persist();
  }

  public getSavedPlayerName(): string {
    try {
      const saved = this.storage?.getItem(PLAYER_NAME_STORAGE_KEY);
      if (saved && saved.trim().length > 0) {
        return saved.trim().slice(0, 14);
      }
    } catch {
      // 忽略私密瀏覽限制
    }
    return '交易員';
  }

  public savePlayerName(name: string): string {
    const clean = name.trim().slice(0, 14) || '交易員';
    try {
      this.storage?.setItem(PLAYER_NAME_STORAGE_KEY, clean);
    } catch {
      // 忽略私密瀏覽限制
    }
    return clean;
  }

  private loadAndMigrate(): ScoreRecord[] {
    if (!this.storage) return [];

    try {
      const raw = this.storage.getItem(RECORDS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed
            .filter(
              (item): item is ScoreRecord =>
                item &&
                typeof item.score === 'number' &&
                Number.isFinite(item.score) &&
                item.score > 0 &&
                typeof item.playedAtIso === 'string'
            )
            .sort((a, b) => b.score - a.score)
            .slice(0, MAX_STORED_RECORDS);
        }
      }

      // 向後相容：若只有舊版單一最高分，自動遷移成為首筆紀錄
      const legacyRaw = this.storage.getItem(LEGACY_BEST_SCORE_KEY);
      const legacyScore = legacyRaw ? parseInt(legacyRaw, 10) : 0;
      if (Number.isFinite(legacyScore) && legacyScore > 0) {
        const migrated: ScoreRecord = {
          id: 'legacy-migrated',
          score: legacyScore,
          difficulty: 'trader',
          mode: 'solo',
          playerName: this.getSavedPlayerName(),
          peakPrice: 100,
          finalPrice: 100,
          maxCombo: 1.0,
          elapsedSec: 0,
          hitReason: '既有歷史最高分紀錄',
          playedAtIso: new Date().toISOString(),
        };
        this.records = [migrated];
        this.persist();
        return [migrated];
      }
    } catch {
      return [];
    }

    return [];
  }

  private persist(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(this.records));
      this.storage.setItem(LEGACY_BEST_SCORE_KEY, String(this.getBestScore()));
    } catch {
      // 忽略私密瀏覽限制
    }
  }
}
