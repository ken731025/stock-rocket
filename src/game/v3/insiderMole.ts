import { createSeededRng } from '../prng';
import type { SkinId } from '../types';

export type MoleRole = 'bull_retail' | 'insider_mole';
export type SabotageKind = 'STEALTH_CRASH' | 'FAKE_BREAKOUT';
export type MoleWinnerFaction = 'bull_retail' | 'insider_mole' | null;

export const SABOTAGE_COOLDOWN_SEC = 12;
export const MEETING_INTERVAL_SEC = 25;
export const MEETING_DURATION_SEC = 6;

export interface MoleParticipantInput {
  id: string;
  name: string;
  skinId?: SkinId;
  isBot?: boolean;
}

export interface MoleParticipant {
  id: string;
  name: string;
  skinId: SkinId;
  isBot: boolean;
  role: MoleRole;
  alive: boolean;
  ejected: boolean;
  /** 可疑行為指數（僅供 AI 推理與事後復盤，不直接暴露） */
  suspicionScore: number;
}

export interface SabotageEvent {
  id: string;
  actorId: string;
  kind: SabotageKind;
  label: string;
  durationSec: number;
  intensity: number;
  triggeredAtSec: number;
}

export interface ShareholderMeetingState {
  active: boolean;
  meetingNumber: number;
  remainingSec: number;
  /** voterId -> targetId | 'skip' */
  votes: Record<string, string>;
  lastResult: MeetingResolution | null;
}

export interface MeetingResolution {
  meetingNumber: number;
  ejectedId: string | null;
  ejectedName: string | null;
  ejectedRole: MoleRole | null;
  tally: Record<string, number>;
  bannerText: string;
  isTie: boolean;
}

export interface MoleMatchOutcome {
  finished: boolean;
  winner: MoleWinnerFaction;
  reason: string;
  moles: Array<{ id: string; name: string }>;
  teamMarketCap: number;
  targetMarketCap: number;
  ejectedInnocents: number;
}

export interface MoleHudSnapshot {
  viewerRole: MoleRole | null;
  teamMarketCap: number;
  targetMarketCap: number;
  elapsedSec: number;
  nextMeetingInSec: number;
  sabotageCooldownSec: number;
  meeting: ShareholderMeetingState;
  participants: Array<{
    id: string;
    name: string;
    skinId: SkinId;
    alive: boolean;
    ejected: boolean;
    revealedRole: MoleRole | null;
  }>;
  outcome: MoleMatchOutcome;
}

const AI_BOT_NAMES = ['散戶小陳', '當沖阿芳', '抄底凱文', '存股阿嬤', '歐印大雄'];
const AI_BOT_SKINS: readonly SkinId[] = ['classic', 'doge', 'lucky_cat', 'bull', 'diamond_ninja'];

/**
 * #10 盤中內鬼大作戰（散戶 vs 主力出貨臥底）
 * 支援 2~6 人（含單人練習自動補齊 AI 隊友）、秘密分配 1 名主力內鬼、
 * 12 秒冷卻暗中破壞技能、每 25 秒觸發 6 秒緊急股東大會公投踢人與陣營結算。
 */
export class InsiderMoleManager {
  private participants: MoleParticipant[] = [];
  private elapsedSec = 0;
  private meetingTimerSec = MEETING_INTERVAL_SEC;
  private sabotageCooldownSec = 0;
  private teamMarketCap = 0;
  private targetMarketCap = 6000;
  private maxMatchSec = 120;
  private meetingCount = 0;
  private sabotageSeq = 0;
  private ejectedInnocents = 0;
  private activeMeeting: ShareholderMeetingState = {
    active: false,
    meetingNumber: 0,
    remainingSec: 0,
    votes: {},
    lastResult: null,
  };
  private outcome: MoleMatchOutcome = {
    finished: false,
    winner: null,
    reason: '',
    moles: [],
    teamMarketCap: 0,
    targetMarketCap: 6000,
    ejectedInnocents: 0,
  };
  private rng: () => number = () => 0.5;

  /**
   * 初始化對局（若人數 < 2 自動補齊 AI 進行單人練習模擬；上限 6 人）
   */
  public setupMatch(
    players: readonly MoleParticipantInput[],
    options: {
      seed?: number;
      targetMarketCap?: number;
      maxMatchSec?: number;
      forcedMoleId?: string;
    } = {}
  ): MoleParticipant[] {
    const seed = options.seed ?? 20261226;
    this.rng = createSeededRng(seed);
    this.targetMarketCap = options.targetMarketCap ?? 6000;
    this.maxMatchSec = options.maxMatchSec ?? 120;
    this.elapsedSec = 0;
    this.meetingTimerSec = MEETING_INTERVAL_SEC;
    this.sabotageCooldownSec = 0;
    this.teamMarketCap = 0;
    this.meetingCount = 0;
    this.sabotageSeq = 0;
    this.ejectedInnocents = 0;

    const list: MoleParticipant[] = players.slice(0, 6).map((p, idx) => ({
      id: p.id,
      name: p.name.trim().slice(0, 14) || `交易員${idx + 1}`,
      skinId: p.skinId ?? AI_BOT_SKINS[idx % AI_BOT_SKINS.length],
      isBot: Boolean(p.isBot),
      role: 'bull_retail',
      alive: true,
      ejected: false,
      suspicionScore: 0,
    }));

    // 單人練習自動補滿至 4 人，馬上可體驗狼人殺投票
    let botIdx = 0;
    while (list.length < 4 && players.length <= 1) {
      list.push({
        id: `ai_trader_${botIdx + 1}`,
        name: AI_BOT_NAMES[botIdx % AI_BOT_NAMES.length],
        skinId: AI_BOT_SKINS[(botIdx + 1) % AI_BOT_SKINS.length],
        isBot: true,
        role: 'bull_retail',
        alive: true,
        ejected: false,
        suspicionScore: 0,
      });
      botIdx += 1;
    }

    // 至少 2 人
    if (list.length === 1) {
      list.push({
        id: 'ai_trader_1',
        name: AI_BOT_NAMES[0],
        skinId: 'doge',
        isBot: true,
        role: 'bull_retail',
        alive: true,
        ejected: false,
        suspicionScore: 0,
      });
    }

    // 秘密分配 1 名主力內鬼
    if (list.length > 0) {
      const forced = options.forcedMoleId
        ? list.find((p) => p.id === options.forcedMoleId)
        : undefined;
      const mole = forced ?? list[Math.floor(this.rng() * list.length)];
      mole.role = 'insider_mole';
    }

    this.participants = list;
    this.activeMeeting = {
      active: false,
      meetingNumber: 0,
      remainingSec: 0,
      votes: {},
      lastResult: null,
    };
    this.outcome = {
      finished: false,
      winner: null,
      reason: '',
      moles: this.participants
        .filter((p) => p.role === 'insider_mole')
        .map((p) => ({ id: p.id, name: p.name })),
      teamMarketCap: 0,
      targetMarketCap: this.targetMarketCap,
      ejectedInnocents: 0,
    };

    return this.getParticipants();
  }

  public getParticipants(): MoleParticipant[] {
    return this.participants.map((p) => ({ ...p }));
  }

  public getRoleOf(playerId: string): MoleRole | null {
    return this.participants.find((p) => p.id === playerId)?.role ?? null;
  }

  public getMeetingState(): ShareholderMeetingState {
    return {
      ...this.activeMeeting,
      votes: { ...this.activeMeeting.votes },
      lastResult: this.activeMeeting.lastResult
        ? {
            ...this.activeMeeting.lastResult,
            tally: { ...this.activeMeeting.lastResult.tally },
          }
        : null,
    };
  }

  public getOutcome(): MoleMatchOutcome {
    return {
      ...this.outcome,
      moles: this.outcome.moles.map((m) => ({ ...m })),
    };
  }

  /** 內鬼發動秘密破壞技能（冷卻 12 秒） */
  public triggerMoleSabotage(actorId: string, kind: SabotageKind): SabotageEvent | null {
    if (this.outcome.finished || this.activeMeeting.active) return null;
    const actor = this.participants.find((p) => p.id === actorId);
    if (!actor || !actor.alive || actor.role !== 'insider_mole') return null;
    if (this.sabotageCooldownSec > 0) return null;

    this.sabotageCooldownSec = SABOTAGE_COOLDOWN_SEC;
    actor.suspicionScore += 2.2;

    return {
      id: `sab_${++this.sabotageSeq}`,
      actorId: actor.id,
      kind,
      label: kind === 'STEALTH_CRASH' ? '📉 神秘主力倒貨・盤中閃崩！' : '🎭 外資假突破・誘多殺盤！',
      durationSec: kind === 'STEALTH_CRASH' ? 4.2 : 3.6,
      intensity: kind === 'STEALTH_CRASH' ? 1.0 : 0.85,
      triggeredAtSec: this.elapsedSec,
    };
  }

  /** 標記某位玩家因飛行爆倉出局 */
  public markPlayerCrashed(playerId: string): MoleMatchOutcome {
    const target = this.participants.find((p) => p.id === playerId);
    if (target && target.alive) {
      target.alive = false;
    }
    return this.evaluateOutcome();
  }

  /** 在股東大會投票階段投下一票（targetId 可為玩家 ID 或 'skip'） */
  public castVote(voterId: string, targetId: string): boolean {
    if (!this.activeMeeting.active || this.outcome.finished) return false;
    const voter = this.participants.find((p) => p.id === voterId);
    if (!voter || !voter.alive) return false;

    if (targetId !== 'skip') {
      const target = this.participants.find((p) => p.id === targetId);
      if (!target || !target.alive) return false;
    }

    this.activeMeeting.votes[voterId] = targetId;
    return true;
  }

  /** 推進時間、累計全隊市值、觸發／結算 25 秒一次的 6 秒緊急股東大會 */
  public update(
    dt: number,
    teamMarketCapDelta = 0
  ): {
    meetingStarted: boolean;
    meetingResolved: MeetingResolution | null;
    aiSabotage: SabotageEvent | null;
    outcome: MoleMatchOutcome;
  } {
    if (this.outcome.finished || dt <= 0) {
      return {
        meetingStarted: false,
        meetingResolved: null,
        aiSabotage: null,
        outcome: this.getOutcome(),
      };
    }

    this.elapsedSec += dt;
    if (teamMarketCapDelta > 0) {
      this.teamMarketCap += teamMarketCapDelta;
    }
    if (this.sabotageCooldownSec > 0) {
      this.sabotageCooldownSec = Math.max(0, this.sabotageCooldownSec - dt);
    }

    let meetingStarted = false;
    let meetingResolved: MeetingResolution | null = null;
    let aiSabotage: SabotageEvent | null = null;

    if (this.activeMeeting.active) {
      this.activeMeeting.remainingSec = Math.max(0, this.activeMeeting.remainingSec - dt);
      if (this.activeMeeting.remainingSec <= 0) {
        meetingResolved = this.resolveCurrentMeeting();
      }
    } else {
      // 單人練習時，若內鬼是 AI 且冷卻完成，適時暗中發動破壞
      const aiMole = this.participants.find(
        (p) => p.isBot && p.alive && p.role === 'insider_mole'
      );
      if (aiMole && this.sabotageCooldownSec <= 0 && this.elapsedSec >= 6) {
        const kind: SabotageKind = this.rng() < 0.55 ? 'STEALTH_CRASH' : 'FAKE_BREAKOUT';
        aiSabotage = this.triggerMoleSabotage(aiMole.id, kind);
      }

      this.meetingTimerSec -= dt;
      if (this.meetingTimerSec <= 0) {
        this.startShareholderMeeting();
        meetingStarted = true;
      }
    }

    const outcome = this.evaluateOutcome();
    return { meetingStarted, meetingResolved, aiSabotage, outcome };
  }

  /** 強制開啟一次緊急股東大會（供測試或手動召集使用） */
  public startShareholderMeeting(): ShareholderMeetingState {
    this.meetingCount += 1;
    this.meetingTimerSec = MEETING_INTERVAL_SEC;
    this.activeMeeting = {
      active: true,
      meetingNumber: this.meetingCount,
      remainingSec: MEETING_DURATION_SEC,
      votes: {},
      lastResult: this.activeMeeting.lastResult,
    };
    this.castBotVotes();
    return this.getMeetingState();
  }

  /** 立即結算目前股東大會投票（亦可由 update 倒數歸零自動呼叫） */
  public resolveCurrentMeeting(): MeetingResolution {
    const tally: Record<string, number> = {};
    for (const targetId of Object.values(this.activeMeeting.votes)) {
      tally[targetId] = (tally[targetId] ?? 0) + 1;
    }

    let topTarget: string | null = null;
    let topVotes = 0;
    let isTie = false;

    for (const [targetId, count] of Object.entries(tally)) {
      if (count > topVotes) {
        topVotes = count;
        topTarget = targetId;
        isTie = false;
      } else if (count === topVotes && count > 0) {
        isTie = true;
      }
    }

    let ejectedId: string | null = null;
    let ejectedName: string | null = null;
    let ejectedRole: MoleRole | null = null;
    let bannerText = '📋 股東大會平票／棄權流局，無人遭強制下市！';

    if (!isTie && topTarget && topTarget !== 'skip' && topVotes > 0) {
      const victim = this.participants.find((p) => p.id === topTarget && p.alive);
      if (victim) {
        victim.alive = false;
        victim.ejected = true;
        ejectedId = victim.id;
        ejectedName = victim.name;
        ejectedRole = victim.role;
        if (victim.role === 'insider_mole') {
          bannerText = `🎯 抓到了！「${victim.name}」正是暗中倒貨的主力內鬼，當場踢出市場！`;
        } else {
          this.ejectedInnocents += 1;
          bannerText = `💀 冤案啦！「${victim.name}」是無辜的多頭散戶，含冤下市！`;
        }
      }
    }

    const resolution: MeetingResolution = {
      meetingNumber: this.activeMeeting.meetingNumber,
      ejectedId,
      ejectedName,
      ejectedRole,
      tally,
      bannerText,
      isTie,
    };

    this.activeMeeting = {
      active: false,
      meetingNumber: this.activeMeeting.meetingNumber,
      remainingSec: 0,
      votes: {},
      lastResult: resolution,
    };

    this.evaluateOutcome();
    return resolution;
  }

  private castBotVotes(): void {
    const alive = this.participants.filter((p) => p.alive);
    for (const bot of alive) {
      if (!bot.isBot) continue;
      const candidates = alive.filter((c) => c.id !== bot.id);
      if (candidates.length === 0) continue;

      if (bot.role === 'insider_mole') {
        // 內鬼故意把票灌給無辜散戶
        const innocents = candidates.filter((c) => c.role === 'bull_retail');
        const pickPool = innocents.length > 0 ? innocents : candidates;
        const pick = pickPool[Math.floor(this.rng() * pickPool.length)];
        this.activeMeeting.votes[bot.id] = pick.id;
      } else {
        // 散戶優先懷疑 suspicionScore 較高者，否則隨機猜
        const sorted = [...candidates].sort((a, b) => b.suspicionScore - a.suspicionScore);
        const target =
          sorted[0].suspicionScore > 0 && this.rng() < 0.7
            ? sorted[0]
            : candidates[Math.floor(this.rng() * candidates.length)];
        this.activeMeeting.votes[bot.id] = target.id;
      }
    }
  }

  /** 判定勝負陣營 */
  public evaluateOutcome(): MoleMatchOutcome {
    if (this.outcome.finished) return this.getOutcome();

    const aliveBulls = this.participants.filter((p) => p.alive && p.role === 'bull_retail');
    const aliveMoles = this.participants.filter((p) => p.alive && p.role === 'insider_mole');

    let winner: MoleWinnerFaction = null;
    let reason = '';

    if (aliveMoles.length === 0) {
      winner = 'bull_retail';
      reason = '所有主力內鬼已遭踢出市場，多頭散戶團結勝出！';
    } else if (this.teamMarketCap >= this.targetMarketCap) {
      winner = 'bull_retail';
      reason = `散戶合力將全隊市值推破 ${this.targetMarketCap.toLocaleString()} 目標價，軋爆內鬼！`;
    } else if (aliveBulls.length === 0) {
      winner = 'insider_mole';
      reason = '多頭散戶全軍覆沒，主力內鬼完美割完最後一根韭菜！';
    } else if (this.participants.length >= 3 && aliveMoles.length >= aliveBulls.length) {
      winner = 'insider_mole';
      reason = '主力內鬼取得股東大會多數股權，直接惡意併購清場！';
    } else if (this.elapsedSec >= this.maxMatchSec) {
      winner = 'insider_mole';
      reason = '收盤鐘響仍未達標，主力內鬼成功拖盤獲勝！';
    }

    this.outcome = {
      finished: winner !== null,
      winner,
      reason,
      moles: this.participants
        .filter((p) => p.role === 'insider_mole')
        .map((p) => ({ id: p.id, name: p.name })),
      teamMarketCap: Math.floor(this.teamMarketCap),
      targetMarketCap: this.targetMarketCap,
      ejectedInnocents: this.ejectedInnocents,
    };

    return this.getOutcome();
  }

  /** 取得給指定玩家看的 HUD 快照（嚴格保密他人隱藏身份，直到出局或結束） */
  public getHudSnapshot(viewerId: string): MoleHudSnapshot {
    const viewer = this.participants.find((p) => p.id === viewerId);
    const revealAll = this.outcome.finished;
    return {
      viewerRole: viewer?.role ?? null,
      teamMarketCap: Math.floor(this.teamMarketCap),
      targetMarketCap: this.targetMarketCap,
      elapsedSec: this.elapsedSec,
      nextMeetingInSec: this.activeMeeting.active ? 0 : Math.max(0, this.meetingTimerSec),
      sabotageCooldownSec: this.sabotageCooldownSec,
      meeting: this.getMeetingState(),
      participants: this.participants.map((p) => ({
        id: p.id,
        name: p.name,
        skinId: p.skinId,
        alive: p.alive,
        ejected: p.ejected,
        revealedRole:
          revealAll || p.id === viewerId || p.ejected ? p.role : null,
      })),
      outcome: this.getOutcome(),
    };
  }
}
