import Peer, { type DataConnection } from 'peerjs';
import { GAME_CONFIG } from './config';
import { generateRandomSeed, generateRoomCode } from './prng';
import { DEFAULT_SKIN_ID, normalizeSkinId } from './skins';
import type {
  DifficultyId,
  EmoteId,
  LobbyStatus,
  MultiPartyMode,
  RemotePlayerState,
  RoomMember,
  RoomSnapshot,
  SkinId,
} from './types';
import type { BondLeverageTier } from './v3/coPilotBond';
import type { SabotageKind } from './v3/insiderMole';

const PEER_ROOM_PREFIX = 'stock-rocket-room-';

export const EMOTE_CATALOG: Record<EmoteId, { icon: string; label: string; bubbleText: string }> = {
  moon: { icon: '🚀', label: '衝月', bubbleText: '🚀 TO THE MOON!' },
  diamond: { icon: '💎', label: '鑽石手', bubbleText: '💎 鑽石手不賣!' },
  panic: { icon: '😱', label: '要爆倉', bubbleText: '😱 救命要爆倉了!' },
  laugh: { icon: '😂', label: '笑死', bubbleText: '😂 哈哈哈笑死!' },
};

export interface PlayerNetState {
  id: string;
  skinId?: SkinId;
  x: number;
  y: number;
  vy: number;
  angle: number;
  thrusting: boolean;
  score: number;
  elapsedSec: number;
  alive: boolean;
  hitReason: string;
}

export type CoPilotNetAction =
  | { kind: 'set_leverage'; tier: BondLeverageTier }
  | { kind: 'activate_insurance' };

export type BetNetAction =
  | { kind: 'place_bet'; fromId: string; fromName: string; targetId: string; amount: number }
  | { kind: 'snipe_fund'; fromId: string; fromName: string; targetId: string; amount: number };

export type MoleNetAction =
  | { kind: 'sabotage'; actorId: string; sabotageKind: SabotageKind }
  | { kind: 'vote'; voterId: string; targetId: string };

type NetMessage =
  | { type: 'join'; name: string; skinId?: SkinId }
  | { type: 'skin'; id: string; skinId: SkinId }
  | {
      type: 'roster';
      difficulty: DifficultyId;
      brawlMode?: boolean;
      partyMode?: MultiPartyMode;
      members: RoomMember[];
    }
  | {
      type: 'start';
      seed: number;
      difficulty: DifficultyId;
      brawlMode?: boolean;
      partyMode?: MultiPartyMode;
      countdownMs: number;
    }
  | { type: 'state'; state: PlayerNetState }
  | { type: 'emote'; id: string; emoteId: EmoteId }
  | { type: 'attack'; fromId: string; fromName: string; kind: 'FUD_BOMB' }
  | { type: 'copilot_action'; fromId: string; action: CoPilotNetAction }
  | { type: 'bet_action'; fromId: string; action: BetNetAction }
  | { type: 'mole_action'; fromId: string; action: MoleNetAction }
  | { type: 'crash'; id: string; score: number; elapsedSec: number; hitReason: string; x: number; y: number }
  | { type: 'room_full' }
  | { type: 'kick'; reason: string };

export interface MultiplayerCallbacks {
  onRoomUpdate: (snapshot: RoomSnapshot) => void;
  onMatchStart: (payload: {
    seed: number;
    difficulty: DifficultyId;
    brawlMode: boolean;
    partyMode: MultiPartyMode;
    countdownMs: number;
  }) => void;
  onRemoteState: (state: PlayerNetState) => void;
  onRemoteEmote?: (payload: { id: string; emoteId: EmoteId }) => void;
  onFudAttack?: (payload: { fromId: string; fromName: string }) => void;
  onCoPilotAction?: (payload: { fromId: string; action: CoPilotNetAction }) => void;
  onBetAction?: (payload: { fromId: string; action: BetNetAction }) => void;
  onMoleAction?: (payload: { fromId: string; action: MoleNetAction }) => void;
  onRemoteCrash: (payload: {
    id: string;
    name: string;
    x: number;
    y: number;
    score: number;
    elapsedSec: number;
    hitReason: string;
  }) => void;
  onAllFinished: (standings: RoomMember[]) => void;
}

export function roomCodeToPeerId(code: string): string {
  return `${PEER_ROOM_PREFIX}${code.trim().toUpperCase()}`;
}

export function buildInviteUrl(roomCode: string): string {
  if (typeof window === 'undefined') return `?room=${roomCode}`;
  const url = new URL(window.location.href);
  url.searchParams.set('room', roomCode.trim().toUpperCase());
  return url.toString();
}

export function getInviteRoomCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('room');
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return cleaned.length >= 4 && cleaned.length <= 8 ? cleaned : null;
}

/**
 * 免伺服器 WebRTC P2P 多人連線對戰管理器（星狀拓撲：房主中繼，支援 2~6 人）
 */
export class MultiplayerManager {
  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private clientConns: Map<string, DataConnection> = new Map();

  private status: LobbyStatus = 'idle';
  private roomCode = '';
  private isHost = false;
  private selfId = '';
  private selfName = '交易員';
  private selfSkinId: SkinId = DEFAULT_SKIN_ID;
  private difficulty: DifficultyId = 'trader';
  private brawlMode = true;
  private partyMode: MultiPartyMode = 'brawl';
  private members: RoomMember[] = [];
  private errorMessage = '';
  private joinTimeoutId: number | null = null;
  private hostRetryCount = 0;

  private callbacks: MultiplayerCallbacks;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  public getSnapshot(): RoomSnapshot {
    return {
      status: this.status,
      roomCode: this.roomCode,
      isHost: this.isHost,
      selfId: this.selfId,
      difficulty: this.difficulty,
      brawlMode: this.brawlMode,
      partyMode: this.partyMode,
      members: this.members.map((m) => ({ ...m })),
      errorMessage: this.errorMessage,
    };
  }

  public isInRoom(): boolean {
    return this.status === 'in_room' || this.status === 'playing';
  }

  public getIsHost(): boolean {
    return this.isHost;
  }

  public getSelfId(): string {
    return this.selfId;
  }

  public getMembers(): RoomMember[] {
    return this.members.map((m) => ({ ...m }));
  }

  /**
   * 建立新房間（成為房主）
   */
  public createRoom(
    playerName: string,
    difficulty: DifficultyId,
    skinId: SkinId = DEFAULT_SKIN_ID
  ): void {
    this.leaveRoom(false);
    this.selfName = playerName.trim().slice(0, 14) || '房主';
    this.selfSkinId = normalizeSkinId(skinId);
    this.difficulty = difficulty;
    this.isHost = true;
    this.hostRetryCount = 0;
    this.openHostPeer(generateRoomCode(5));
  }

  /**
   * 透過 5 碼房號加入朋友房間
   */
  public joinRoom(
    roomCode: string,
    playerName: string,
    skinId: SkinId = DEFAULT_SKIN_ID
  ): void {
    const cleanCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 4) {
      this.status = 'error';
      this.errorMessage = '請輸入正確的房間代碼（至少 4 碼）';
      this.emitSnapshot();
      return;
    }

    this.leaveRoom(false);
    this.selfName = playerName.trim().slice(0, 14) || '挑戰者';
    this.selfSkinId = normalizeSkinId(skinId);
    this.isHost = false;
    this.roomCode = cleanCode;
    this.status = 'connecting';
    this.errorMessage = '';
    this.emitSnapshot();

    const peer = this.createPeerInstance();
    this.peer = peer;

    this.joinTimeoutId = window.setTimeout(() => {
      if (this.status === 'connecting') {
        this.failAndClose('連線逾時：找不到該房間，或網路防火牆阻擋 P2P 連線');
      }
    }, 11000);

    peer.on('open', (id) => {
      this.selfId = id;
      const targetPeerId = roomCodeToPeerId(cleanCode);
      const conn = peer.connect(targetPeerId, { reliable: true });
      this.hostConn = conn;

      conn.on('open', () => {
        this.clearJoinTimeout();
        this.status = 'in_room';
        this.errorMessage = '';
        conn.send({
          type: 'join',
          name: this.selfName,
          skinId: this.selfSkinId,
        } satisfies NetMessage);
        this.emitSnapshot();
      });

      conn.on('data', (raw) => {
        this.handleClientMessage(raw as NetMessage);
      });

      conn.on('close', () => {
        if (this.status !== 'idle') {
          this.failAndClose('房主已關閉房間或連線中斷');
        }
      });

      conn.on('error', () => {
        this.failAndClose('與房主連線失敗，請確認房號是否正確');
      });
    });

    peer.on('error', (err) => {
      const msg =
        err.type === 'peer-unavailable'
          ? `找不到房間 ${cleanCode}，請確認房主已開房且房號正確`
          : `無法連線至信令伺服器 (${err.type})`;
      this.failAndClose(msg);
    });
  }

  /**
   * 房主變更房間難度
   */
  public setRoomDifficulty(difficulty: DifficultyId): void {
    if (!this.isHost || !this.isInRoom()) return;
    this.difficulty = difficulty;
    this.broadcastRoster();
  }

  /**
   * 房主切換「⚔️ 互整大亂鬥模式」開關
   */
  public setBrawlMode(enabled: boolean): void {
    if (!this.isHost || !this.isInRoom()) return;
    this.brawlMode = Boolean(enabled);
    this.broadcastRoster();
  }

  public isBrawlMode(): boolean {
    return this.brawlMode;
  }

  public setPartyMode(mode: MultiPartyMode): void {
    if (!this.isHost || !this.isInRoom()) return;
    this.partyMode = mode;
    this.broadcastRoster();
  }

  public getPartyMode(): MultiPartyMode {
    return this.partyMode;
  }

  public sendCoPilotAction(action: CoPilotNetAction): void {
    if (!this.isInRoom() || !this.selfId) return;
    const msg: NetMessage = { type: 'copilot_action', fromId: this.selfId, action };
    if (this.isHost) this.broadcastToClients(msg);
    else if (this.hostConn && this.hostConn.open) this.hostConn.send(msg);
  }

  public sendBetAction(action: BetNetAction): void {
    if (!this.isInRoom() || !this.selfId) return;
    const msg: NetMessage = { type: 'bet_action', fromId: this.selfId, action };
    if (this.isHost) this.broadcastToClients(msg);
    else if (this.hostConn && this.hostConn.open) this.hostConn.send(msg);
  }

  public sendMoleAction(action: MoleNetAction): void {
    if (!this.isInRoom() || !this.selfId) return;
    const msg: NetMessage = { type: 'mole_action', fromId: this.selfId, action };
    if (this.isHost) this.broadcastToClients(msg);
    else if (this.hostConn && this.hostConn.open) this.hostConn.send(msg);
  }

  /**
   * 發送多人即時表情彈幕
   */
  public sendEmote(emoteId: EmoteId): void {
    if (!this.isInRoom() || !this.selfId) return;
    const msg: NetMessage = { type: 'emote', id: this.selfId, emoteId };
    if (this.isHost) {
      this.broadcastToClients(msg);
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(msg);
    }
  }

  /**
   * 吃到多人利空炸彈後向其他存活對手發送假利空快訊干擾
   */
  public sendFudAttack(): void {
    if (this.status !== 'playing' || !this.selfId || !this.brawlMode) return;
    const msg: NetMessage = {
      type: 'attack',
      fromId: this.selfId,
      fromName: this.selfName,
      kind: 'FUD_BOMB',
    };
    if (this.isHost) {
      this.broadcastToClients(msg);
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(msg);
    }
  }

  /**
   * 在房間內即時變更自身造型並同步給所有朋友
   */
  public setLocalSkin(skinId: SkinId): void {
    const safe = normalizeSkinId(skinId);
    this.selfSkinId = safe;
    if (!this.isInRoom() || !this.selfId) return;

    const selfMember = this.members.find((m) => m.id === this.selfId);
    if (selfMember) {
      selfMember.skinId = safe;
    }

    if (this.isHost) {
      this.broadcastRoster();
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({
        type: 'skin',
        id: this.selfId,
        skinId: safe,
      } satisfies NetMessage);
      this.emitSnapshot();
    }
  }

  /**
   * 房主發起全員倒數開跑（支援開賽與賽後重戰）
   */
  public hostStartMatch(): void {
    if (!this.isHost || !this.isInRoom()) return;

    const seed = generateRandomSeed();
    const countdownMs = GAME_CONFIG.multiCountdownMs;

    this.status = 'playing';
    this.members = this.members.map((m) => ({
      ...m,
      alive: true,
      score: 0,
      elapsedSec: 0,
      hitReason: '',
    }));

    this.broadcastRoster();
    this.broadcastToClients({
      type: 'start',
      seed,
      difficulty: this.difficulty,
      brawlMode: this.brawlMode,
      partyMode: this.partyMode,
      countdownMs,
    });

    this.callbacks.onMatchStart({
      seed,
      difficulty: this.difficulty,
      brawlMode: this.brawlMode,
      partyMode: this.partyMode,
      countdownMs,
    });
  }

  /**
   * 廣播自身即時飛行座標與分數
   */
  public sendLocalState(state: Omit<PlayerNetState, 'id'>): void {
    if (this.status !== 'playing' || !this.selfId) return;
    const fullState: PlayerNetState = { ...state, id: this.selfId };

    // 同步更新本地成員分數
    const selfMember = this.members.find((m) => m.id === this.selfId);
    if (selfMember) {
      selfMember.score = fullState.score;
      selfMember.elapsedSec = fullState.elapsedSec;
      selfMember.alive = fullState.alive;
    }

    const msg: NetMessage = { type: 'state', state: fullState };
    if (this.isHost) {
      this.broadcastToClients(msg);
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(msg);
    }
  }

  /**
   * 立即通知所有玩家：自己已爆倉
   */
  public sendLocalCrash(payload: {
    score: number;
    elapsedSec: number;
    hitReason: string;
    x: number;
    y: number;
  }): void {
    if (!this.isInRoom() || !this.selfId) return;

    const selfMember = this.members.find((m) => m.id === this.selfId);
    if (selfMember) {
      selfMember.alive = false;
      selfMember.score = payload.score;
      selfMember.elapsedSec = payload.elapsedSec;
      selfMember.hitReason = payload.hitReason;
    }

    const msg: NetMessage = {
      type: 'crash',
      id: this.selfId,
      score: payload.score,
      elapsedSec: payload.elapsedSec,
      hitReason: payload.hitReason,
      x: payload.x,
      y: payload.y,
    };

    if (this.isHost) {
      this.broadcastToClients(msg);
      this.broadcastRoster();
      this.checkIfAllFinished();
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(msg);
    }
  }

  public leaveRoom(emit = true): void {
    this.clearJoinTimeout();
    this.clientConns.forEach((conn) => {
      try {
        conn.close();
      } catch {
        // 忽略關閉例外
      }
    });
    this.clientConns.clear();

    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // 忽略
      }
      this.hostConn = null;
    }

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // 忽略
      }
      this.peer = null;
    }

    this.status = 'idle';
    this.roomCode = '';
    this.isHost = false;
    this.selfId = '';
    this.members = [];
    this.errorMessage = '';

    if (emit) {
      this.emitSnapshot();
    }
  }

  /**
   * 將目前其他成員初始化成 RemotePlayerState Map 供遊戲引擎渲染
   */
  public createInitialRemotePlayers(): Map<string, RemotePlayerState> {
    const map = new Map<string, RemotePlayerState>();
    for (const m of this.members) {
      if (m.id === this.selfId) continue;
      map.set(m.id, {
        id: m.id,
        name: m.name,
        color: m.color,
        skinId: normalizeSkinId(m.skinId),
        x: 0,
        y: 0,
        targetX: 0,
        targetY: 0,
        vy: 0,
        angle: 0,
        targetAngle: 0,
        thrusting: false,
        alive: true,
        score: 0,
        elapsedSec: 0,
        hitReason: '',
        trail: [],
      });
    }
    return map;
  }

  private openHostPeer(code: string): void {
    this.roomCode = code;
    this.status = 'connecting';
    this.errorMessage = '';
    this.emitSnapshot();

    const peer = this.createPeerInstance(roomCodeToPeerId(code));
    this.peer = peer;

    peer.on('open', (id) => {
      this.selfId = id;
      this.status = 'in_room';
      this.members = [
        {
          id,
          name: this.selfName,
          color: GAME_CONFIG.playerPalette[0],
          skinId: this.selfSkinId,
          isHost: true,
          alive: true,
          score: 0,
          elapsedSec: 0,
          hitReason: '',
        },
      ];
      this.emitSnapshot();
    });

    peer.on('connection', (conn) => {
      this.handleIncomingClient(conn);
    });

    peer.on('error', (err) => {
      if (err.type === 'unavailable-id' && this.hostRetryCount < 3) {
        this.hostRetryCount++;
        try {
          peer.destroy();
        } catch {
          // ignore
        }
        this.openHostPeer(generateRoomCode(5));
        return;
      }
      this.failAndClose(`建立房間失敗：${err.type}（請檢查網路連線）`);
    });
  }

  private handleIncomingClient(conn: DataConnection): void {
    conn.on('open', () => {
      if (this.members.length >= GAME_CONFIG.maxRoomPlayers) {
        conn.send({ type: 'room_full' } satisfies NetMessage);
        setTimeout(() => conn.close(), 150);
        return;
      }
      this.clientConns.set(conn.peer, conn);
    });

    conn.on('data', (raw) => {
      this.handleHostMessage(conn, raw as NetMessage);
    });

    conn.on('close', () => {
      this.clientConns.delete(conn.peer);
      if (this.status === 'playing') {
        const member = this.members.find((m) => m.id === conn.peer);
        if (member && member.alive) {
          member.alive = false;
          member.hitReason = '連線中斷';
          this.broadcastToClients({
            type: 'crash',
            id: member.id,
            score: member.score,
            elapsedSec: member.elapsedSec,
            hitReason: '連線中斷',
            x: 0,
            y: 0,
          });
          this.checkIfAllFinished();
        }
      } else {
        this.members = this.members.filter((m) => m.id !== conn.peer);
      }
      this.broadcastRoster();
    });
  }

  private handleHostMessage(conn: DataConnection, msg: NetMessage): void {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'join') {
      const existing = this.members.find((m) => m.id === conn.peer);
      if (!existing) {
        const usedColors = new Set(this.members.map((m) => m.color));
        const nextColor =
          GAME_CONFIG.playerPalette.find((c) => !usedColors.has(c)) ??
          GAME_CONFIG.playerPalette[this.members.length % GAME_CONFIG.playerPalette.length];

        this.members.push({
          id: conn.peer,
          name: (msg.name || '挑戰者').trim().slice(0, 14) || '挑戰者',
          color: nextColor,
          skinId: normalizeSkinId(msg.skinId),
          isHost: false,
          alive: this.status !== 'playing',
          score: 0,
          elapsedSec: 0,
          hitReason: this.status === 'playing' ? '觀戰等待中' : '',
        });
      }
      this.broadcastRoster();
      return;
    }

    if (msg.type === 'skin') {
      const member = this.members.find((m) => m.id === conn.peer);
      if (member) {
        member.skinId = normalizeSkinId(msg.skinId);
        this.broadcastRoster();
      }
      return;
    }

    if (msg.type === 'emote') {
      this.callbacks.onRemoteEmote?.({ id: msg.id, emoteId: msg.emoteId });
      this.broadcastToClients(msg, conn.peer);
      return;
    }

    if (msg.type === 'attack') {
      this.callbacks.onFudAttack?.({ fromId: msg.fromId, fromName: msg.fromName });
      this.broadcastToClients(msg, conn.peer);
      return;
    }

    if (msg.type === 'copilot_action') {
      this.callbacks.onCoPilotAction?.({ fromId: msg.fromId, action: msg.action });
      this.broadcastToClients(msg, conn.peer);
      return;
    }

    if (msg.type === 'bet_action') {
      this.callbacks.onBetAction?.({ fromId: msg.fromId, action: msg.action });
      this.broadcastToClients(msg, conn.peer);
      return;
    }

    if (msg.type === 'mole_action') {
      this.callbacks.onMoleAction?.({ fromId: msg.fromId, action: msg.action });
      this.broadcastToClients(msg, conn.peer);
      return;
    }

    if (msg.type === 'state') {
      const st = msg.state;
      const member = this.members.find((m) => m.id === st.id);
      if (member) {
        member.score = st.score;
        member.elapsedSec = st.elapsedSec;
        member.alive = st.alive;
      }
      this.callbacks.onRemoteState(st);
      // 中繼轉發給其他所有 Client
      this.broadcastToClients(msg, conn.peer);
      return;
    }

    if (msg.type === 'crash') {
      const member = this.members.find((m) => m.id === msg.id);
      if (member) {
        member.alive = false;
        member.score = msg.score;
        member.elapsedSec = msg.elapsedSec;
        member.hitReason = msg.hitReason;
      }
      this.callbacks.onRemoteCrash({
        id: msg.id,
        name: member?.name ?? '玩家',
        x: msg.x,
        y: msg.y,
        score: msg.score,
        elapsedSec: msg.elapsedSec,
        hitReason: msg.hitReason,
      });
      this.broadcastToClients(msg, conn.peer);
      this.broadcastRoster();
      this.checkIfAllFinished();
    }
  }

  private handleClientMessage(msg: NetMessage): void {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'room_full') {
      this.failAndClose(`房間已滿（最多 ${GAME_CONFIG.maxRoomPlayers} 人）`);
      return;
    }

    if (msg.type === 'roster') {
      this.difficulty = msg.difficulty;
      if (typeof msg.brawlMode === 'boolean') {
        this.brawlMode = msg.brawlMode;
      }
      if (msg.partyMode) {
        this.partyMode = msg.partyMode;
      }
      this.members = msg.members;
      this.emitSnapshot();
      this.checkIfAllFinished();
      return;
    }

    if (msg.type === 'start') {
      this.status = 'playing';
      this.difficulty = msg.difficulty;
      if (typeof msg.brawlMode === 'boolean') {
        this.brawlMode = msg.brawlMode;
      }
      if (msg.partyMode) {
        this.partyMode = msg.partyMode;
      }
      this.members = this.members.map((m) => ({
        ...m,
        alive: true,
        score: 0,
        elapsedSec: 0,
        hitReason: '',
      }));
      this.emitSnapshot();
      this.callbacks.onMatchStart({
        seed: msg.seed,
        difficulty: msg.difficulty,
        brawlMode: this.brawlMode,
        partyMode: this.partyMode,
        countdownMs: msg.countdownMs,
      });
      return;
    }

    if (msg.type === 'emote') {
      if (msg.id === this.selfId) return;
      this.callbacks.onRemoteEmote?.({ id: msg.id, emoteId: msg.emoteId });
      return;
    }

    if (msg.type === 'attack') {
      if (msg.fromId === this.selfId) return;
      this.callbacks.onFudAttack?.({ fromId: msg.fromId, fromName: msg.fromName });
      return;
    }

    if (msg.type === 'copilot_action') {
      if (msg.fromId === this.selfId) return;
      this.callbacks.onCoPilotAction?.({ fromId: msg.fromId, action: msg.action });
      return;
    }

    if (msg.type === 'bet_action') {
      if (msg.fromId === this.selfId) return;
      this.callbacks.onBetAction?.({ fromId: msg.fromId, action: msg.action });
      return;
    }

    if (msg.type === 'mole_action') {
      if (msg.fromId === this.selfId) return;
      this.callbacks.onMoleAction?.({ fromId: msg.fromId, action: msg.action });
      return;
    }

    if (msg.type === 'state') {
      if (msg.state.id === this.selfId) return;
      const member = this.members.find((m) => m.id === msg.state.id);
      if (member) {
        member.score = msg.state.score;
        member.elapsedSec = msg.state.elapsedSec;
        member.alive = msg.state.alive;
      }
      this.callbacks.onRemoteState(msg.state);
      return;
    }

    if (msg.type === 'crash') {
      if (msg.id === this.selfId) return;
      const member = this.members.find((m) => m.id === msg.id);
      if (member) {
        member.alive = false;
        member.score = msg.score;
        member.elapsedSec = msg.elapsedSec;
        member.hitReason = msg.hitReason;
      }
      this.callbacks.onRemoteCrash({
        id: msg.id,
        name: member?.name ?? '玩家',
        x: msg.x,
        y: msg.y,
        score: msg.score,
        elapsedSec: msg.elapsedSec,
        hitReason: msg.hitReason,
      });
      this.checkIfAllFinished();
    }
  }

  private checkIfAllFinished(): void {
    if (this.status !== 'playing' || this.members.length === 0) return;
    const anyAlive = this.members.some((m) => m.alive);
    if (!anyAlive) {
      this.status = 'in_room';
      const sorted = [...this.members].sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return b.elapsedSec - a.elapsedSec;
      });
      this.emitSnapshot();
      this.callbacks.onAllFinished(sorted);
    }
  }

  private broadcastRoster(): void {
    this.emitSnapshot();
    this.broadcastToClients({
      type: 'roster',
      difficulty: this.difficulty,
      brawlMode: this.brawlMode,
      partyMode: this.partyMode,
      members: this.members,
    });
  }

  private broadcastToClients(msg: NetMessage, excludePeerId?: string): void {
    this.clientConns.forEach((conn, peerId) => {
      if (peerId === excludePeerId) return;
      if (conn.open) {
        try {
          conn.send(msg);
        } catch {
          // 忽略單一斷線傳送錯誤
        }
      }
    });
  }

  private createPeerInstance(customId?: string): Peer {
    const opts = {
      debug: 0,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun.cloudflare.com:3478' },
        ],
      },
    };
    return customId ? new Peer(customId, opts) : new Peer(opts);
  }

  private failAndClose(message: string): void {
    this.leaveRoom(false);
    this.status = 'error';
    this.errorMessage = message;
    this.emitSnapshot();
  }

  private clearJoinTimeout(): void {
    if (this.joinTimeoutId !== null) {
      clearTimeout(this.joinTimeoutId);
      this.joinTimeoutId = null;
    }
  }

  private emitSnapshot(): void {
    this.callbacks.onRoomUpdate(this.getSnapshot());
  }
}
