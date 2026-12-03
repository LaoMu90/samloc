import crypto from 'crypto';
import type { WebSocket } from 'ws';
import {
  canBeat,
  checkInstantWin,
  createStandardDeck,
  evaluateCombo,
  findValidMoves,
  isEndingOnTwo,
  sortCardsByRank,
} from '../src/shared/samEngine.ts';
import type {
  Card,
  ChipRequest,
  ChipTransaction,
  MatchActionLog,
  MatchRecord,
  PlayerPublicState,
  PlayerSettlement,
  RoomPhase,
  RoomStateForClient,
  RoomSummary,
  TablePlay,
  WinReason,
  WSClientMessage,
  WSServerMessage,
} from '../src/shared/types.ts';
import { store } from './store.ts';

interface ClientSession {
  playerId: string;
  playerName: string;
  sessionToken: string;
  socket: WebSocket | null;
  roomId: string | null;
  msgTimestamps: number[];
  failedPasswordAttempts: number;
  passwordLockUntil: number;
}

interface InternalPlayer {
  id: string;
  name: string;
  seatIndex: number;
  chips: number;
  hand: Card[];
  isHost: boolean;
  isBot: boolean;
  isConnected: boolean;
  hasPassed: boolean;
  hasPlayedAnyCard: boolean;
  baoSamChoice: 'PENDING' | 'SAM' | 'SKIP';
  avatarColor: string;
}

interface InternalRoom {
  id: string;
  name: string;
  hostId: string;
  betAmount: number;
  startingChips: number;
  passwordSalt: string | null;
  passwordHash: string | null;
  maxPlayers: number;
  phase: RoomPhase;
  roundNumber: number;
  players: InternalPlayer[];
  currentTurnPlayerId: string | null;
  turnDeadline: number | null;
  baoSamDeadline: number | null;
  baoSamPlayerId: string | null;
  lastWinnerId: string | null;
  lastPlay: TablePlay | null;
  trickPlays: TablePlay[];
  // Provably fair server-only secrets for current round
  roundStartedAt: number;
  currentCommitHash: string | null;
  currentServerSeed: string | null;
  currentDeckOrder: string | null;
  currentInitialHands: Record<string, { playerName: string; cards: Card[] }>;
  currentActions: MatchActionLog[];
  roundHotChipDeltas: Record<string, number>;
  lastRoundResult: MatchRecord | null;
  chipRequests: ChipRequest[];
  chipTransactions: ChipTransaction[];
  verifiedShuffles: number;
  blockedViolations: number;
  recentEventToast: RoomStateForClient['recentEventToast'];
  createdAt: number;
  turnTimer: ReturnType<typeof setTimeout> | null;
  baoSamTimer: ReturnType<typeof setTimeout> | null;
  botTimers: ReturnType<typeof setTimeout>[];
}

const AVATAR_COLORS = ['#D4AF37', '#C81E1E', '#0F766E', '#7C3AED', '#B45309', '#1D4ED8'];
const BOT_NAMES = ['Cao Thủ Minh', 'Bà Trùm Lan', 'Lão Hạc', 'Kỳ Thủ Tuấn'];
const TURN_TIMEOUT_MS = 25000;
const BAO_SAM_TIMEOUT_MS = 12000;

function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

function hashRoomPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

function verifyRoomPassword(password: string, salt: string, storedHashHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 32);
  const stored = Buffer.from(storedHashHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

/**
 * Cryptographically secure Fisher-Yates shuffle + Provably Fair SHA-256 commitment
 */
function createFairShuffledDeck(): {
  deck: Card[];
  serverSeed: string;
  deckOrder: string;
  commitHash: string;
} {
  const deck = createStandardDeck();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  const serverSeed = crypto.randomBytes(32).toString('hex');
  const deckOrder = deck.map((c) => c.id).join(',');
  const commitHash = crypto
    .createHash('sha256')
    .update(`${serverSeed}:${deckOrder}`)
    .digest('hex');
  return { deck, serverSeed, deckOrder, commitHash };
}

export class RoomManager {
  private sessionsByToken = new Map<string, ClientSession>();
  private sessionsBySocket = new Map<WebSocket, ClientSession>();
  private rooms = new Map<string, InternalRoom>();

  private send(ws: WebSocket | null, msg: WSServerMessage): void {
    if (!ws || ws.readyState !== 1) return;
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Ignore closed socket
    }
  }

  private sendError(ws: WebSocket | null, code: string, message: string): void {
    this.send(ws, { type: 'ERROR', code, message });
  }

  public getRoomsList(): RoomSummary[] {
    const list: RoomSummary[] = [];
    for (const room of this.rooms.values()) {
      list.push({
        id: room.id,
        name: room.name,
        hostName: room.players.find((p) => p.id === room.hostId)?.name ?? 'Chủ phòng',
        betAmount: room.betAmount,
        startingChips: room.startingChips,
        hasPassword: Boolean(room.passwordHash),
        playerCount: room.players.length,
        humanCount: room.players.filter((p) => !p.isBot).length,
        maxPlayers: room.maxPlayers,
        phase: room.phase,
        roundNumber: room.roundNumber,
        createdAt: room.createdAt,
      });
    }
    return list.sort((a, b) => b.createdAt - a.createdAt);
  }

  private broadcastLobbyRooms(): void {
    const rooms = this.getRoomsList();
    for (const session of this.sessionsBySocket.values()) {
      if (!session.roomId) {
        this.send(session.socket, { type: 'ROOMS_LIST', rooms });
      }
    }
  }

  private buildClientRoomState(room: InternalRoom, viewerId: string): RoomStateForClient {
    const viewer = room.players.find((p) => p.id === viewerId);
    const revealHands = room.phase === 'ROUND_SUMMARY';

    const publicPlayers: PlayerPublicState[] = room.players.map((p) => ({
      id: p.id,
      name: p.name,
      seatIndex: p.seatIndex,
      chips: p.chips,
      cardCount: p.hand.length,
      isHost: p.isHost,
      isBot: p.isBot,
      isConnected: p.isConnected,
      hasPassed: p.hasPassed,
      hasPlayedAnyCard: p.hasPlayedAnyCard,
      baoSamChoice: p.baoSamChoice,
      // ANTI-CHEAT: Never leak opponents' cards while game is active!
      revealedHand: revealHands ? sortCardsByRank(p.hand) : undefined,
      avatarColor: p.avatarColor,
    }));

    return {
      id: room.id,
      name: room.name,
      hostId: room.hostId,
      betAmount: room.betAmount,
      startingChips: room.startingChips,
      hasPassword: Boolean(room.passwordHash),
      maxPlayers: room.maxPlayers,
      phase: room.phase,
      roundNumber: room.roundNumber,
      players: publicPlayers,
      myPlayerId: viewerId,
      myHand: viewer ? sortCardsByRank(viewer.hand) : [],
      currentTurnPlayerId: room.currentTurnPlayerId,
      turnDeadline: room.turnDeadline,
      baoSamDeadline: room.baoSamDeadline,
      baoSamPlayerId: room.baoSamPlayerId,
      lastPlay: room.lastPlay,
      trickPlays: room.trickPlays.slice(-4),
      lastRoundResult: room.lastRoundResult,
      chipRequests: room.chipRequests.slice(0, 20),
      chipTransactions: room.chipTransactions.slice(0, 30),
      antiCheat: {
        commitHash: room.currentCommitHash,
        verifiedShuffles: room.verifiedShuffles,
        blockedViolations: room.blockedViolations,
      },
      recentEventToast: room.recentEventToast,
    };
  }

  private broadcastRoomState(room: InternalRoom): void {
    for (const p of room.players) {
      if (p.isBot) continue;
      for (const session of this.sessionsBySocket.values()) {
        if (session.playerId === p.id && session.roomId === room.id) {
          this.send(session.socket, {
            type: 'ROOM_STATE',
            room: this.buildClientRoomState(room, p.id),
          });
        }
      }
    }
  }

  private setRoomToast(
    room: InternalRoom,
    kind: NonNullable<RoomStateForClient['recentEventToast']>['kind'],
    text: string
  ): void {
    room.recentEventToast = {
      id: `${Date.now()}-${crypto.randomInt(1000, 9999)}`,
      kind,
      text,
    };
  }

  private clearRoomTimers(room: InternalRoom): void {
    if (room.turnTimer) {
      clearTimeout(room.turnTimer);
      room.turnTimer = null;
    }
    if (room.baoSamTimer) {
      clearTimeout(room.baoSamTimer);
      room.baoSamTimer = null;
    }
    for (const t of room.botTimers) {
      clearTimeout(t);
    }
    room.botTimers = [];
  }

  private recordAntiCheatViolation(room: InternalRoom | null, ws: WebSocket | null, reason: string): void {
    if (room) {
      room.blockedViolations += 1;
    }
    store.incrementBlockedViolations();
    this.sendError(ws, 'ANTI_CHEAT_BLOCKED', reason);
  }

  public handleDisconnect(ws: WebSocket): void {
    const session = this.sessionsBySocket.get(ws);
    if (!session) return;
    this.sessionsBySocket.delete(ws);
    session.socket = null;

    if (session.roomId) {
      const room = this.rooms.get(session.roomId);
      if (room) {
        const player = room.players.find((p) => p.id === session.playerId);
        if (player) {
          player.isConnected = false;
          // If room is still waiting, remove disconnected human after brief grace? Or mark disconnected
          // Let's keep them in room for reconnect if game is playing, or remove if WAITING and empty
          if (room.phase === 'WAITING') {
            this.removePlayerFromRoom(room, session.playerId);
            session.roomId = null;
          } else {
            this.broadcastRoomState(room);
          }
        }
      }
    }
  }

  public handleMessage(ws: WebSocket, raw: string): void {
    let msg: WSClientMessage;
    try {
      msg = JSON.parse(raw) as WSClientMessage;
    } catch {
      this.sendError(ws, 'BAD_JSON', 'Dữ liệu gửi lên không hợp lệ.');
      return;
    }

    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'PING') {
      this.send(ws, { type: 'PONG' });
      return;
    }

    // Rate limiting check
    const existingSession = this.sessionsBySocket.get(ws);
    if (existingSession) {
      const now = Date.now();
      existingSession.msgTimestamps = existingSession.msgTimestamps.filter((t) => now - t < 2000);
      existingSession.msgTimestamps.push(now);
      if (existingSession.msgTimestamps.length > 30) {
        const room = existingSession.roomId ? this.rooms.get(existingSession.roomId) ?? null : null;
        this.recordAntiCheatViolation(room, ws, 'Hệ thống chống gian lận: Gửi thao tác quá nhanh.');
        return;
      }
    }

    if (msg.type === 'AUTH') {
      this.handleAuth(ws, msg.playerName, msg.sessionToken);
      return;
    }

    const session = this.sessionsBySocket.get(ws);
    if (!session) {
      this.sendError(ws, 'UNAUTHENTICATED', 'Vui lòng nhập tên người chơi trước khi thao tác.');
      return;
    }

    switch (msg.type) {
      case 'LIST_ROOMS':
        this.send(ws, { type: 'ROOMS_LIST', rooms: this.getRoomsList() });
        break;
      case 'CREATE_ROOM':
        this.handleCreateRoom(session, msg);
        break;
      case 'JOIN_ROOM':
        this.handleJoinRoom(session, msg.roomId, msg.password);
        break;
      case 'LEAVE_ROOM':
        this.handleLeaveRoom(session);
        break;
      case 'ADD_BOT':
        this.handleAddBot(session);
        break;
      case 'REMOVE_BOT':
        this.handleRemoveBot(session, msg.botId);
        break;
      case 'START_GAME':
        this.handleStartGame(session);
        break;
      case 'BAO_SAM_DECISION':
        this.handleBaoSamDecision(session, Boolean(msg.declareSam));
        break;
      case 'PLAY_CARDS':
        this.handlePlayCards(session, Array.isArray(msg.cardIds) ? msg.cardIds : []);
        break;
      case 'PASS_TURN':
        this.handlePassTurn(session);
        break;
      case 'REQUEST_CHIPS':
        this.handleRequestChips(session, msg.amount, msg.note);
        break;
      case 'RESOLVE_CHIP_REQUEST':
        this.handleResolveChipRequest(session, msg.requestId, Boolean(msg.approve));
        break;
      case 'GET_LEADERBOARD':
        this.send(ws, { type: 'LEADERBOARD_DATA', entries: store.getLeaderboard(50) });
        break;
      case 'GET_HISTORY':
        this.send(ws, { type: 'HISTORY_DATA', matches: store.getMatchHistory(msg.roomId, 50) });
        break;
    }
  }

  private handleAuth(ws: WebSocket, rawName: string, existingToken?: string): void {
    const cleanName = sanitizeText(rawName, 20);
    if (cleanName.length < 2) {
      this.sendError(ws, 'INVALID_NAME', 'Tên người chơi cần từ 2 đến 20 ký tự.');
      return;
    }

    // Reconnect existing session if valid token provided
    if (existingToken && this.sessionsByToken.has(existingToken)) {
      const session = this.sessionsByToken.get(existingToken)!;
      session.playerName = cleanName;
      session.socket = ws;
      this.sessionsBySocket.set(ws, session);
      this.send(ws, {
        type: 'AUTH_OK',
        playerId: session.playerId,
        playerName: session.playerName,
        sessionToken: session.sessionToken,
      });

      if (session.roomId && this.rooms.has(session.roomId)) {
        const room = this.rooms.get(session.roomId)!;
        const p = room.players.find((pl) => pl.id === session.playerId);
        if (p) {
          p.name = cleanName;
          p.isConnected = true;
          this.broadcastRoomState(room);
          return;
        }
        session.roomId = null;
      }

      this.send(ws, { type: 'ROOMS_LIST', rooms: this.getRoomsList() });
      return;
    }

    const playerId = `p_${crypto.randomBytes(6).toString('hex')}`;
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const session: ClientSession = {
      playerId,
      playerName: cleanName,
      sessionToken,
      socket: ws,
      roomId: null,
      msgTimestamps: [],
      failedPasswordAttempts: 0,
      passwordLockUntil: 0,
    };

    this.sessionsByToken.set(sessionToken, session);
    this.sessionsBySocket.set(ws, session);

    this.send(ws, {
      type: 'AUTH_OK',
      playerId,
      playerName: cleanName,
      sessionToken,
    });
    this.send(ws, { type: 'ROOMS_LIST', rooms: this.getRoomsList() });
  }

  private handleCreateRoom(
    session: ClientSession,
    msg: Extract<WSClientMessage, { type: 'CREATE_ROOM' }>
  ): void {
    if (session.roomId) {
      this.handleLeaveRoom(session);
    }

    const roomName = sanitizeText(msg.name, 36) || `Bàn Sâm của ${session.playerName}`;
    const betAmount = Math.floor(Number(msg.betAmount));
    const startingChips = Math.floor(Number(msg.startingChips));
    const maxPlayers = Math.floor(Number(msg.maxPlayers));
    const rawPassword = typeof msg.password === 'string' ? msg.password.trim().slice(0, 32) : '';

    if (!Number.isFinite(betAmount) || betAmount < 100 || betAmount > 10_000_000) {
      this.sendError(session.socket, 'INVALID_BET', 'Mức cược phải từ 100 đến 10.000.000 chip.');
      return;
    }

    if (!Number.isFinite(startingChips) || startingChips < betAmount * 5 || startingChips > 1_000_000_000) {
      this.sendError(
        session.socket,
        'INVALID_CHIPS',
        'Số chip ban đầu phải tối thiểu gấp 5 lần mức cược (tối đa 1 tỷ chip).'
      );
      return;
    }

    if (maxPlayers < 2 || maxPlayers > 4) {
      this.sendError(session.socket, 'INVALID_MAX_PLAYERS', 'Số người chơi mỗi bàn từ 2 đến 4 người.');
      return;
    }

    const roomId = `SAM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const passwordSalt = rawPassword ? crypto.randomBytes(16).toString('hex') : null;
    const passwordHash = rawPassword && passwordSalt ? hashRoomPassword(rawPassword, passwordSalt) : null;

    const hostPlayer: InternalPlayer = {
      id: session.playerId,
      name: session.playerName,
      seatIndex: 0,
      chips: startingChips,
      hand: [],
      isHost: true,
      isBot: false,
      isConnected: true,
      hasPassed: false,
      hasPlayedAnyCard: false,
      baoSamChoice: 'PENDING',
      avatarColor: AVATAR_COLORS[0],
    };

    const room: InternalRoom = {
      id: roomId,
      name: roomName,
      hostId: session.playerId,
      betAmount,
      startingChips,
      passwordSalt,
      passwordHash,
      maxPlayers,
      phase: 'WAITING',
      roundNumber: 0,
      players: [hostPlayer],
      currentTurnPlayerId: null,
      turnDeadline: null,
      baoSamDeadline: null,
      baoSamPlayerId: null,
      lastWinnerId: null,
      lastPlay: null,
      trickPlays: [],
      roundStartedAt: 0,
      currentCommitHash: null,
      currentServerSeed: null,
      currentDeckOrder: null,
      currentInitialHands: {},
      currentActions: [],
      roundHotChipDeltas: {},
      lastRoundResult: null,
      chipRequests: [],
      chipTransactions: [
        {
          id: `tx_${crypto.randomBytes(4).toString('hex')}`,
          playerId: hostPlayer.id,
          playerName: hostPlayer.name,
          amount: startingChips,
          reason: 'Khởi tạo chip ban đầu khi lập bàn',
          approvedBy: hostPlayer.name,
          createdAt: Date.now(),
        },
      ],
      verifiedShuffles: 0,
      blockedViolations: 0,
      recentEventToast: null,
      createdAt: Date.now(),
      turnTimer: null,
      baoSamTimer: null,
      botTimers: [],
    };

    this.rooms.set(roomId, room);
    session.roomId = roomId;

    this.setRoomToast(room, 'INFO', `Bàn "${room.name}" đã được tạo. Mời bạn bè vào hoặc thêm Bot luyện tập.`);
    this.broadcastRoomState(room);
    this.broadcastLobbyRooms();
  }

  private handleJoinRoom(session: ClientSession, roomId: string, password?: string): void {
    const room = this.rooms.get(roomId);
    if (!room) {
      this.sendError(session.socket, 'ROOM_NOT_FOUND', 'Phòng không tồn tại hoặc đã đóng.');
      return;
    }

    // Already inside?
    if (room.players.some((p) => p.id === session.playerId)) {
      session.roomId = room.id;
      this.broadcastRoomState(room);
      return;
    }

    // Password check with brute-force throttling
    if (room.passwordHash && room.passwordSalt) {
      const now = Date.now();
      if (session.passwordLockUntil > now) {
        this.sendError(
          session.socket,
          'PASSWORD_THROTTLED',
          'Bạn nhập sai mật khẩu quá nhiều lần. Vui lòng thử lại sau ít giây.'
        );
        return;
      }

      const candidate = typeof password === 'string' ? password.trim() : '';
      if (!candidate || !verifyRoomPassword(candidate, room.passwordSalt, room.passwordHash)) {
        session.failedPasswordAttempts += 1;
        if (session.failedPasswordAttempts >= 5) {
          session.passwordLockUntil = now + 15000;
          session.failedPasswordAttempts = 0;
        }
        this.sendError(session.socket, 'WRONG_PASSWORD', 'Mật khẩu phòng không chính xác.');
        return;
      }
      session.failedPasswordAttempts = 0;
    }

    if (room.phase !== 'WAITING' && room.phase !== 'ROUND_SUMMARY') {
      this.sendError(session.socket, 'GAME_IN_PROGRESS', 'Bàn đang trong ván đấu. Vui lòng đợi ván kết thúc.');
      return;
    }

    // If room is full with bots, allow replacing a bot if host hasn't started!
    if (room.players.length >= room.maxPlayers) {
      const removableBotIndex = room.players.findIndex((p) => p.isBot);
      if (removableBotIndex !== -1 && room.phase === 'WAITING') {
        room.players.splice(removableBotIndex, 1);
      } else {
        this.sendError(session.socket, 'ROOM_FULL', 'Phòng đã đủ người chơi.');
        return;
      }
    }

    if (session.roomId && session.roomId !== room.id) {
      this.handleLeaveRoom(session);
    }

    const usedSeats = new Set(room.players.map((p) => p.seatIndex));
    let seatIndex = 0;
    while (usedSeats.has(seatIndex)) seatIndex++;

    const newPlayer: InternalPlayer = {
      id: session.playerId,
      name: session.playerName,
      seatIndex,
      chips: room.startingChips,
      hand: [],
      isHost: false,
      isBot: false,
      isConnected: true,
      hasPassed: false,
      hasPlayedAnyCard: false,
      baoSamChoice: 'PENDING',
      avatarColor: AVATAR_COLORS[seatIndex % AVATAR_COLORS.length],
    };

    room.players.push(newPlayer);
    room.players.sort((a, b) => a.seatIndex - b.seatIndex);
    session.roomId = room.id;

    const hostName = room.players.find((p) => p.id === room.hostId)?.name ?? 'Chủ phòng';
    room.chipTransactions.unshift({
      id: `tx_${crypto.randomBytes(4).toString('hex')}`,
      playerId: newPlayer.id,
      playerName: newPlayer.name,
      amount: room.startingChips,
      reason: 'Nhận chip khởi đầu khi vào bàn',
      approvedBy: hostName,
      createdAt: Date.now(),
    });

    this.setRoomToast(room, 'INFO', `${newPlayer.name} đã vào bàn với ${room.startingChips.toLocaleString('vi-VN')} chip.`);
    this.broadcastRoomState(room);
    this.broadcastLobbyRooms();
  }

  private handleLeaveRoom(session: ClientSession): void {
    if (!session.roomId) return;
    const room = this.rooms.get(session.roomId);
    session.roomId = null;

    if (room) {
      this.removePlayerFromRoom(room, session.playerId);
    }

    this.send(session.socket, { type: 'ROOM_LEFT' });
    this.send(session.socket, { type: 'ROOMS_LIST', rooms: this.getRoomsList() });
  }

  private removePlayerFromRoom(room: InternalRoom, playerId: string): void {
    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return;
    const leaving = room.players[idx];
    room.players.splice(idx, 1);

    // If no human players left, destroy room
    const humansLeft = room.players.filter((p) => !p.isBot);
    if (humansLeft.length === 0) {
      this.clearRoomTimers(room);
      this.rooms.delete(room.id);
      this.broadcastLobbyRooms();
      return;
    }

    // Reassign host if host left
    if (room.hostId === playerId) {
      const nextHost = humansLeft[0];
      room.hostId = nextHost.id;
      for (const p of room.players) {
        p.isHost = p.id === nextHost.id;
      }
      this.setRoomToast(room, 'INFO', `${leaving.name} rời bàn. ${nextHost.name} trở thành Chủ phòng.`);
    } else {
      this.setRoomToast(room, 'INFO', `${leaving.name} đã rời bàn.`);
    }

    // If leaving mid-game, reset cleanly to WAITING if < 2 players remain
    if ((room.phase === 'PLAYING' || room.phase === 'BAO_SAM') && room.players.length < 2) {
      this.clearRoomTimers(room);
      room.phase = 'WAITING';
      room.currentTurnPlayerId = null;
      room.lastPlay = null;
      room.trickPlays = [];
    } else if (room.phase === 'PLAYING' && room.currentTurnPlayerId === playerId) {
      this.advanceTurn(room, idx % room.players.length);
    }

    this.broadcastRoomState(room);
    this.broadcastLobbyRooms();
  }

  private handleAddBot(session: ClientSession): void {
    const room = session.roomId ? this.rooms.get(session.roomId) : null;
    if (!room) return;
    if (room.hostId !== session.playerId) {
      this.sendError(session.socket, 'FORBIDDEN', 'Chỉ chủ phòng mới có quyền thêm người máy.');
      return;
    }
    if (room.phase !== 'WAITING' && room.phase !== 'ROUND_SUMMARY') {
      this.sendError(session.socket, 'INVALID_PHASE', 'Chỉ thêm Bot khi bàn chưa bắt đầu ván.');
      return;
    }
    if (room.players.length >= room.maxPlayers) {
      this.sendError(session.socket, 'ROOM_FULL', 'Bàn đã đủ số người tối đa.');
      return;
    }

    const usedSeats = new Set(room.players.map((p) => p.seatIndex));
    let seatIndex = 0;
    while (usedSeats.has(seatIndex)) seatIndex++;

    const usedNames = new Set(room.players.map((p) => p.name));
    const botName = BOT_NAMES.find((n) => !usedNames.has(n)) ?? `Bot Sâm ${seatIndex + 1}`;

    const bot: InternalPlayer = {
      id: `bot_${crypto.randomBytes(4).toString('hex')}`,
      name: botName,
      seatIndex,
      chips: room.startingChips,
      hand: [],
      isHost: false,
      isBot: true,
      isConnected: true,
      hasPassed: false,
      hasPlayedAnyCard: false,
      baoSamChoice: 'PENDING',
      avatarColor: AVATAR_COLORS[(seatIndex + 2) % AVATAR_COLORS.length],
    };

    room.players.push(bot);
    room.players.sort((a, b) => a.seatIndex - b.seatIndex);
    this.setRoomToast(room, 'INFO', `Đã thêm ${bot.name} (Bot) vào ghế số ${seatIndex + 1}.`);
    this.broadcastRoomState(room);
    this.broadcastLobbyRooms();
  }

  private handleRemoveBot(session: ClientSession, botId: string): void {
    const room = session.roomId ? this.rooms.get(session.roomId) : null;
    if (!room) return;
    if (room.hostId !== session.playerId) {
      this.sendError(session.socket, 'FORBIDDEN', 'Chỉ chủ phòng mới có quyền xóa Bot.');
      return;
    }
    if (room.phase !== 'WAITING' && room.phase !== 'ROUND_SUMMARY') {
      this.sendError(session.socket, 'INVALID_PHASE', 'Không thể xóa Bot giữa ván đấu.');
      return;
    }
    const idx = room.players.findIndex((p) => p.id === botId && p.isBot);
    if (idx === -1) return;
    const removed = room.players[idx];
    room.players.splice(idx, 1);
    this.setRoomToast(room, 'INFO', `Đã mời ${removed.name} rời bàn.`);
    this.broadcastRoomState(room);
    this.broadcastLobbyRooms();
  }

  private handleStartGame(session: ClientSession): void {
    const room = session.roomId ? this.rooms.get(session.roomId) : null;
    if (!room) return;

    if (room.hostId !== session.playerId) {
      this.sendError(session.socket, 'FORBIDDEN', 'Chỉ chủ phòng mới có thể chia bài bắt đầu ván.');
      return;
    }

    if (room.phase !== 'WAITING' && room.phase !== 'ROUND_SUMMARY') {
      this.sendError(session.socket, 'ALREADY_PLAYING', 'Ván đấu đang diễn ra.');
      return;
    }

    if (room.players.length < 2) {
      this.sendError(session.socket, 'NEED_MORE_PLAYERS', 'Cần tối thiểu 2 người chơi (hoặc thêm Bot) để bắt đầu.');
      return;
    }

    // Check broke players: if a bot is broke, automatically refill bot; if a human is broke, require chip approval!
    for (const p of room.players) {
      if (p.isBot && p.chips < room.betAmount) {
        p.chips = room.startingChips;
      }
    }

    const brokeHuman = room.players.find((p) => !p.isBot && p.chips < room.betAmount);
    if (brokeHuman) {
      this.sendError(
        session.socket,
        'PLAYER_OUT_OF_CHIPS',
        `${brokeHuman.name} đã hết chip (còn ${brokeHuman.chips.toLocaleString('vi-VN')}). Hãy đợi yêu cầu xin thêm chip và duyệt cấp chip để tiếp tục!`
      );
      return;
    }

    this.startNewRound(room);
  }

  private startNewRound(room: InternalRoom): void {
    this.clearRoomTimers(room);

    room.roundNumber += 1;
    room.roundStartedAt = Date.now();
    room.lastPlay = null;
    room.trickPlays = [];
    room.baoSamPlayerId = null;
    room.currentActions = [];
    room.roundHotChipDeltas = {};
    room.lastRoundResult = null;

    // Cryptographic Provably Fair Shuffle
    const { deck, serverSeed, deckOrder, commitHash } = createFairShuffledDeck();
    room.currentCommitHash = commitHash;
    room.currentServerSeed = serverSeed;
    room.currentDeckOrder = deckOrder;
    room.verifiedShuffles += 1;
    room.currentInitialHands = {};

    // Deal 10 cards per player
    let cursor = 0;
    for (const p of room.players) {
      const hand = sortCardsByRank(deck.slice(cursor, cursor + 10));
      cursor += 10;
      p.hand = hand;
      p.hasPassed = false;
      p.hasPlayedAnyCard = false;
      p.baoSamChoice = 'PENDING';
      room.roundHotChipDeltas[p.id] = 0;
      room.currentInitialHands[p.id] = {
        playerName: p.name,
        cards: [...hand],
      };
    }

    // Check Instant Win (Ăn trắng) in seat order
    for (const p of room.players) {
      const instant = checkInstantWin(p.hand);
      if (instant && instant.win) {
        room.currentActions.push({
          seq: 1,
          timestamp: Date.now(),
          playerId: p.id,
          playerName: p.name,
          action: 'AN_TRANG',
          cards: [...p.hand],
          comboLabel: instant.reasonLabel,
        });
        this.setRoomToast(room, 'BAO_SAM', `${p.name} ${instant.reasonLabel}!`);
        this.finishRound(room, p.id, 'AN_TRANG', instant.reasonLabel);
        return;
      }
    }

    // Enter BAO_SAM phase (12 seconds)
    room.phase = 'BAO_SAM';
    room.currentTurnPlayerId = null;
    room.turnDeadline = null;
    room.baoSamDeadline = Date.now() + BAO_SAM_TIMEOUT_MS;
    this.setRoomToast(
      room,
      'INFO',
      `Ván #${room.roundNumber} bắt đầu! Chọn "Báo Sâm" hoặc "Không Báo" trong 12 giây.`
    );

    this.broadcastRoomState(room);
    this.broadcastLobbyRooms();

    // Schedule bot Báo Sâm decisions
    for (const bot of room.players.filter((p) => p.isBot)) {
      const delay = 1000 + crypto.randomInt(0, 1500);
      const timer = setTimeout(() => {
        if (room.phase !== 'BAO_SAM') return;
        const shouldSam = this.botShouldDeclareSam(bot.hand);
        this.applyBaoSamChoice(room, bot, shouldSam);
      }, delay);
      room.botTimers.push(timer);
    }

    room.baoSamTimer = setTimeout(() => {
      if (room.phase === 'BAO_SAM') {
        this.beginPlayingPhase(room, null);
      }
    }, BAO_SAM_TIMEOUT_MS);
  }

  private botShouldDeclareSam(hand: Card[]): boolean {
    const twos = hand.filter((c) => c.rank === 15).length;
    const aces = hand.filter((c) => c.rank === 14).length;
    // Very conservative Báo Sâm heuristic
    return twos >= 3 && aces >= 2;
  }

  private handleBaoSamDecision(session: ClientSession, declareSam: boolean): void {
    const room = session.roomId ? this.rooms.get(session.roomId) : null;
    if (!room || room.phase !== 'BAO_SAM') return;
    const player = room.players.find((p) => p.id === session.playerId);
    if (!player) return;
    if (player.baoSamChoice !== 'PENDING') return;

    this.applyBaoSamChoice(room, player, declareSam);
  }

  private applyBaoSamChoice(room: InternalRoom, player: InternalPlayer, declareSam: boolean): void {
    if (room.phase !== 'BAO_SAM') return;
    player.baoSamChoice = declareSam ? 'SAM' : 'SKIP';

    room.currentActions.push({
      seq: room.currentActions.length + 1,
      timestamp: Date.now(),
      playerId: player.id,
      playerName: player.name,
      action: declareSam ? 'BAO_SAM' : 'SKIP_SAM',
      note: declareSam ? 'Xin làng Báo Sâm!' : 'Không báo Sâm',
    });

    if (declareSam) {
      // First player to declare Báo Sâm starts immediately!
      this.setRoomToast(room, 'BAO_SAM', `${player.name} đã BÁO SÂM! Cả bàn tập trung chặn!`);
      this.beginPlayingPhase(room, player.id);
      return;
    }

    // If everyone skipped, begin normal play immediately
    if (room.players.every((p) => p.baoSamChoice === 'SKIP')) {
      this.beginPlayingPhase(room, null);
    } else {
      this.broadcastRoomState(room);
    }
  }

  private beginPlayingPhase(room: InternalRoom, baoSamPlayerId: string | null): void {
    if (room.baoSamTimer) {
      clearTimeout(room.baoSamTimer);
      room.baoSamTimer = null;
    }
    room.phase = 'PLAYING';
    room.baoSamDeadline = null;
    room.baoSamPlayerId = baoSamPlayerId;

    let starterId: string;
    if (baoSamPlayerId) {
      starterId = baoSamPlayerId;
    } else if (room.lastWinnerId && room.players.some((p) => p.id === room.lastWinnerId)) {
      starterId = room.lastWinnerId;
    } else {
      // Find player with lowest card (smallest rank, then suit S < C < D < H)
      const suitOrder = { S: 0, C: 1, D: 2, H: 3 };
      let bestPlayer = room.players[0];
      let bestScore = Infinity;
      for (const p of room.players) {
        for (const c of p.hand) {
          const score = c.rank * 10 + suitOrder[c.suit];
          if (score < bestScore) {
            bestScore = score;
            bestPlayer = p;
          }
        }
      }
      starterId = bestPlayer.id;
    }

    room.currentTurnPlayerId = starterId;
    room.lastPlay = null;
    room.trickPlays = [];
    for (const p of room.players) {
      p.hasPassed = false;
    }

    const starter = room.players.find((p) => p.id === starterId);
    if (!baoSamPlayerId && starter) {
      this.setRoomToast(room, 'INFO', `Đến lượt ${starter.name} đánh mở màn.`);
    }

    this.scheduleTurn(room);
    this.broadcastRoomState(room);
  }

  private getNextPlayer(room: InternalRoom, fromPlayerId: string): InternalPlayer {
    const idx = room.players.findIndex((p) => p.id === fromPlayerId);
    const nextIdx = (idx + 1) % room.players.length;
    return room.players[nextIdx];
  }

  private handlePlayCards(session: ClientSession, cardIds: string[]): void {
    const room = session.roomId ? this.rooms.get(session.roomId) : null;
    if (!room || room.phase !== 'PLAYING') return;

    if (room.currentTurnPlayerId !== session.playerId) {
      this.recordAntiCheatViolation(room, session.socket, 'Không phải lượt đánh của bạn.');
      return;
    }

    const player = room.players.find((p) => p.id === session.playerId);
    if (!player) return;

    if (!Array.isArray(cardIds) || cardIds.length === 0 || cardIds.length > 10) {
      this.sendError(session.socket, 'INVALID_CARDS', 'Vui lòng chọn các lá bài hợp lệ.');
      return;
    }

    // ANTI-CHEAT: Verify every submitted card truly belongs to the player's server-side hand
    const uniqueIds = new Set(cardIds);
    if (uniqueIds.size !== cardIds.length) {
      this.recordAntiCheatViolation(room, session.socket, 'Phát hiện lá bài trùng lặp không hợp lệ.');
      return;
    }

    const selectedCards: Card[] = [];
    for (const id of cardIds) {
      const card = player.hand.find((c) => c.id === id);
      if (!card) {
        this.recordAntiCheatViolation(
          room,
          session.socket,
          'Hệ thống chống gian lận: Lá bài không tồn tại trên tay bạn.'
        );
        return;
      }
      selectedCards.push(card);
    }

    const combo = evaluateCombo(selectedCards);
    if (!combo) {
      this.sendError(session.socket, 'INVALID_COMBO', 'Các lá bài đã chọn không tạo thành bộ hợp lệ.');
      return;
    }

    const beatCheck = canBeat(combo, room.lastPlay ? room.lastPlay.combo : null);
    if (!beatCheck.valid) {
      this.sendError(session.socket, 'CANNOT_BEAT', beatCheck.reason ?? 'Bộ bài không chặn được bài trên bàn.');
      return;
    }

    // Thối 2 check: Cannot end game with 2 if player still holds non-2 cards
    if (isEndingOnTwo(player.hand, selectedCards) && !player.hand.every((c) => c.rank === 15)) {
      this.sendError(session.socket, 'NO_END_WITH_TWO', 'Luật Sâm Lốc không cho phép đánh lá 2 làm lá về nhất.');
      return;
    }

    // Báo 1 lá anti-feeding rule: if next active player has 1 card left and current player plays a SINGLE,
    // they must play their highest single card!
    const nextPlayer = this.getNextPlayer(room, player.id);
    if (nextPlayer.hand.length === 1 && combo.type === 'SINGLE') {
      const highestSingleRank = Math.max(...player.hand.map((c) => c.rank));
      if (combo.highValue < highestSingleRank) {
        this.sendError(
          session.socket,
          'MUST_BLOCK_ONE_CARD',
          `${nextPlayer.name} đã báo còn 1 lá! Nếu đánh lẻ, bạn bắt buộc phải đánh lá lớn nhất trên tay.`
        );
        return;
      }
    }

    this.executePlay(room, player, combo, beatCheck.isChatHeo);
  }

  private executePlay(
    room: InternalRoom,
    player: InternalPlayer,
    combo: ReturnType<typeof evaluateCombo> & {},
    isChatHeo: boolean
  ): void {
    if (room.turnTimer) {
      clearTimeout(room.turnTimer);
      room.turnTimer = null;
    }

    // Remove played cards from player's hand
    const playedIds = new Set(combo.cards.map((c) => c.id));
    player.hand = player.hand.filter((c) => !playedIds.has(c.id));
    player.hasPlayedAnyCard = true;

    // Hot Chặt 2 / Chặt Tứ quý settlement!
    if (isChatHeo && room.lastPlay) {
      const victim = room.players.find((p) => p.id === room.lastPlay!.playerId);
      if (victim && victim.id !== player.id) {
        const penalty = Math.min(victim.chips, room.betAmount * 10);
        victim.chips -= penalty;
        player.chips += penalty;
        room.roundHotChipDeltas[victim.id] = (room.roundHotChipDeltas[victim.id] ?? 0) - penalty;
        room.roundHotChipDeltas[player.id] = (room.roundHotChipDeltas[player.id] ?? 0) + penalty;

        room.currentActions.push({
          seq: room.currentActions.length + 1,
          timestamp: Date.now(),
          playerId: player.id,
          playerName: player.name,
          action: 'CHAT_HEO',
          cards: combo.cards,
          comboLabel: combo.label,
          note: `Chặt ${room.lastPlay.combo.label} của ${victim.name} (+${penalty.toLocaleString('vi-VN')} chip)`,
        });
        this.setRoomToast(
          room,
          'CHAT_HEO',
          `${player.name} dùng ${combo.label} CHẶT ${room.lastPlay.combo.label} của ${victim.name}! (+${penalty.toLocaleString('vi-VN')} chip)`
        );
      }
    } else {
      room.currentActions.push({
        seq: room.currentActions.length + 1,
        timestamp: Date.now(),
        playerId: player.id,
        playerName: player.name,
        action: 'PLAY',
        cards: combo.cards,
        comboLabel: combo.label,
      });
    }

    const tablePlay: TablePlay = {
      playerId: player.id,
      playerName: player.name,
      combo,
      playedAt: Date.now(),
      isChatHeo,
    };
    room.lastPlay = tablePlay;
    room.trickPlays.push(tablePlay);

    // Check Đền Sâm: If someone else just beat the Báo Sâm player!
    if (room.baoSamPlayerId && player.id !== room.baoSamPlayerId) {
      const samPlayer = room.players.find((p) => p.id === room.baoSamPlayerId);
      this.setRoomToast(
        room,
        'BAO_SAM',
        `${player.name} đã CHẶN THÀNH CÔNG cú Báo Sâm của ${samPlayer?.name ?? ''}! Đền Sâm!`
      );
      this.finishRound(
        room,
        player.id,
        'DEN_SAM',
        `${player.name} chặn Sâm thành công — ${samPlayer?.name ?? ''} Đền Sâm`
      );
      return;
    }

    // Check if player emptied their hand (WIN!)
    if (player.hand.length === 0) {
      if (room.baoSamPlayerId === player.id) {
        this.setRoomToast(room, 'BAO_SAM', `${player.name} BÁO SÂM THÀNH CÔNG!`);
        this.finishRound(room, player.id, 'BAO_SAM', `${player.name} Báo Sâm về nhất tuyệt đối`);
      } else {
        const endedWithTwo = combo.cards.every((c) => c.rank === 15);
        this.setRoomToast(
          room,
          'INFO',
          endedWithTwo
            ? `${player.name} về nhất nhưng bị phạt Thối 2 cuối ván!`
            : `${player.name} đã về nhất ván #${room.roundNumber}!`
        );
        this.finishRound(
          room,
          player.id,
          'NORMAL',
          endedWithTwo ? `${player.name} về nhất (Thối 2 cuối)` : `${player.name} về nhất`
        );
      }
      return;
    }

    // Alert if player is down to 1 card (Báo còn 1 lá)
    if (player.hand.length === 1 && !isChatHeo) {
      this.setRoomToast(room, 'ALERT', `${player.name} BÁO CÒN 1 LÁ! Người ngồi trên chú ý chặn bài.`);
    }

    const currentIdx = room.players.findIndex((p) => p.id === player.id);
    this.advanceTurn(room, (currentIdx + 1) % room.players.length);
  }

  private handlePassTurn(session: ClientSession): void {
    const room = session.roomId ? this.rooms.get(session.roomId) : null;
    if (!room || room.phase !== 'PLAYING') return;

    if (room.currentTurnPlayerId !== session.playerId) {
      this.recordAntiCheatViolation(room, session.socket, 'Không phải lượt của bạn.');
      return;
    }

    if (!room.lastPlay) {
      this.sendError(session.socket, 'MUST_OPEN', 'Bạn đang cầm cái vòng mới, không thể bỏ lượt.');
      return;
    }

    const player = room.players.find((p) => p.id === session.playerId);
    if (!player) return;

    this.executePass(room, player, false);
  }

  private executePass(room: InternalRoom, player: InternalPlayer, isAuto: boolean): void {
    if (room.turnTimer) {
      clearTimeout(room.turnTimer);
      room.turnTimer = null;
    }

    player.hasPassed = true;
    room.currentActions.push({
      seq: room.currentActions.length + 1,
      timestamp: Date.now(),
      playerId: player.id,
      playerName: player.name,
      action: isAuto ? 'AUTO_PASS' : 'PASS',
      note: isAuto ? 'Hết giờ, tự động bỏ lượt' : 'Bỏ lượt',
    });

    const currentIdx = room.players.findIndex((p) => p.id === player.id);
    this.advanceTurn(room, (currentIdx + 1) % room.players.length);
  }

  private advanceTurn(room: InternalRoom, startIndex: number): void {
    // Find next player who hasn't passed
    const n = room.players.length;
    for (let offset = 0; offset < n; offset++) {
      const idx = (startIndex + offset) % n;
      const candidate = room.players[idx];

      // If we circled all the way back to the owner of lastPlay -> Trick won! Reset trick!
      if (room.lastPlay && candidate.id === room.lastPlay.playerId) {
        room.lastPlay = null;
        room.trickPlays = [];
        for (const p of room.players) {
          p.hasPassed = false;
        }
        room.currentTurnPlayerId = candidate.id;
        this.scheduleTurn(room);
        this.broadcastRoomState(room);
        return;
      }

      if (!candidate.hasPassed) {
        room.currentTurnPlayerId = candidate.id;
        this.scheduleTurn(room);
        this.broadcastRoomState(room);
        return;
      }
    }

    // Fallback: start fresh trick with first player
    room.lastPlay = null;
    room.trickPlays = [];
    for (const p of room.players) p.hasPassed = false;
    room.currentTurnPlayerId = room.players[0].id;
    this.scheduleTurn(room);
    this.broadcastRoomState(room);
  }

  private scheduleTurn(room: InternalRoom): void {
    if (room.turnTimer) {
      clearTimeout(room.turnTimer);
      room.turnTimer = null;
    }

    const activePlayer = room.players.find((p) => p.id === room.currentTurnPlayerId);
    if (!activePlayer) return;

    room.turnDeadline = Date.now() + TURN_TIMEOUT_MS;

    if (activePlayer.isBot) {
      const delay = 750 + crypto.randomInt(0, 650);
      const t = setTimeout(() => {
        if (room.phase !== 'PLAYING' || room.currentTurnPlayerId !== activePlayer.id) return;
        this.performBotTurn(room, activePlayer);
      }, delay);
      room.botTimers.push(t);
      return;
    }

    room.turnTimer = setTimeout(() => {
      if (room.phase !== 'PLAYING' || room.currentTurnPlayerId !== activePlayer.id) return;
      if (room.lastPlay) {
        this.executePass(room, activePlayer, true);
      } else {
        // Must play a card to open trick
        const nextPlayer = this.getNextPlayer(room, activePlayer.id);
        const moves = findValidMoves(activePlayer.hand, null, nextPlayer.hand.length === 1);
        if (moves.length > 0) {
          this.executePlay(room, activePlayer, moves[0], false);
        } else {
          // Fallback single smallest card
          const fallback = evaluateCombo([activePlayer.hand[0]]);
          if (fallback) this.executePlay(room, activePlayer, fallback, false);
        }
      }
    }, TURN_TIMEOUT_MS);
  }

  private performBotTurn(room: InternalRoom, bot: InternalPlayer): void {
    const tableCombo = room.lastPlay ? room.lastPlay.combo : null;
    const nextPlayer = this.getNextPlayer(room, bot.id);
    const mustBlock = nextPlayer.hand.length === 1;
    const moves = findValidMoves(bot.hand, tableCombo, mustBlock);

    if (moves.length === 0) {
      if (tableCombo) {
        this.executePass(room, bot, false);
      } else if (bot.hand.length > 0) {
        const fallback = evaluateCombo([bot.hand[0]]);
        if (fallback) this.executePlay(room, bot, fallback, false);
      }
      return;
    }

    // Smart bot choice:
    // If opponent declared Báo Sâm, ALWAYS try to block with highest valid move
    let chosen = moves[0];
    if (room.baoSamPlayerId && room.baoSamPlayerId !== bot.id && tableCombo) {
      chosen = moves[moves.length - 1];
    } else if (!tableCombo) {
      // Opening: prefer longest non-2 combo, avoid leading single 2 unless only 2s left
      const nonTwo = moves.find((m) => !(m.type === 'SINGLE' && m.highValue === 15));
      chosen = nonTwo ?? moves[0];
    } else {
      // Chasing: prefer beating with cheapest legal combo, save 2s unless opponent has <= 3 cards
      const lastPlayer = room.players.find((p) => p.id === room.lastPlay?.playerId);
      const urgent = (lastPlayer?.hand.length ?? 10) <= 3 || mustBlock;
      if (!urgent) {
        const cheap = moves.find((m) => !(m.type === 'SINGLE' && m.highValue === 15));
        if (cheap) {
          chosen = cheap;
        } else if (bot.hand.length > 4 && crypto.randomInt(0, 100) < 45) {
          // Pass to save 2
          this.executePass(room, bot, false);
          return;
        }
      }
    }

    const beatCheck = canBeat(chosen, tableCombo);
    this.executePlay(room, bot, chosen, beatCheck.isChatHeo);
  }

  private finishRound(
    room: InternalRoom,
    winnerId: string,
    winReason: WinReason,
    winReasonLabel: string
  ): void {
    this.clearRoomTimers(room);
    room.phase = 'ROUND_SUMMARY';
    room.currentTurnPlayerId = null;
    room.turnDeadline = null;
    room.baoSamDeadline = null;
    room.lastWinnerId = winnerId;

    const winner = room.players.find((p) => p.id === winnerId)!;
    const settlementsMap = new Map<
      string,
      { chipDelta: number; breakdown: string[] }
    >();

    for (const p of room.players) {
      const hot = room.roundHotChipDeltas[p.id] ?? 0;
      const bd: string[] = [];
      if (hot !== 0) {
        bd.push(`Chặt 2 / Tứ quý trong ván: ${hot > 0 ? '+' : ''}${hot.toLocaleString('vi-VN')}`);
      }
      settlementsMap.set(p.id, { chipDelta: hot, breakdown: bd });
    }

    const bet = room.betAmount;
    const opponents = room.players.filter((p) => p.id !== winnerId);

    if (winReason === 'AN_TRANG' || winReason === 'BAO_SAM') {
      const mult = 20;
      let totalWon = 0;
      for (const opp of opponents) {
        const owe = Math.min(opp.chips, bet * mult);
        opp.chips -= owe;
        totalWon += owe;
        const entry = settlementsMap.get(opp.id)!;
        entry.chipDelta -= owe;
        entry.breakdown.push(
          `${winReason === 'AN_TRANG' ? 'Thua Ăn trắng' : 'Thua Báo Sâm'} (×20): -${owe.toLocaleString('vi-VN')}`
        );
      }
      winner.chips += totalWon;
      const wEntry = settlementsMap.get(winner.id)!;
      wEntry.chipDelta += totalWon;
      wEntry.breakdown.push(
        `${winReason === 'AN_TRANG' ? 'Thắng Ăn trắng' : 'Báo Sâm thành công'}: +${totalWon.toLocaleString('vi-VN')}`
      );
    } else if (winReason === 'DEN_SAM' && room.baoSamPlayerId) {
      const samLoser = room.players.find((p) => p.id === room.baoSamPlayerId);
      if (samLoser && samLoser.id !== winner.id) {
        const owe = Math.min(samLoser.chips, bet * 20 * (room.players.length - 1));
        samLoser.chips -= owe;
        winner.chips += owe;
        const lEntry = settlementsMap.get(samLoser.id)!;
        lEntry.chipDelta -= owe;
        lEntry.breakdown.push(`Đền Sâm cho cả bàn: -${owe.toLocaleString('vi-VN')}`);
        const wEntry = settlementsMap.get(winner.id)!;
        wEntry.chipDelta += owe;
        wEntry.breakdown.push(`Chặn Sâm thành công: +${owe.toLocaleString('vi-VN')}`);
      }
    } else {
      // NORMAL settlement
      let totalWon = 0;
      for (const opp of opponents) {
        const cardsLeft = opp.hand.length;
        const isCong = !opp.hasPlayedAnyCard && cardsLeft === 10;
        const twosHeld = opp.hand.filter((c) => c.rank === 15).length;

        // Count quads held
        const rankCounts = new Map<number, number>();
        for (const c of opp.hand) rankCounts.set(c.rank, (rankCounts.get(c.rank) ?? 0) + 1);
        let quadsHeld = 0;
        for (const cnt of rankCounts.values()) {
          if (cnt === 4) quadsHeld += 1;
        }

        let rawOwe = 0;
        const entry = settlementsMap.get(opp.id)!;
        if (isCong) {
          const congFee = bet * 15;
          rawOwe += congFee;
          entry.breakdown.push(`Cóng (chưa đánh lá nào, ×15): -${congFee.toLocaleString('vi-VN')}`);
        } else {
          const cardFee = bet * cardsLeft;
          rawOwe += cardFee;
          entry.breakdown.push(`Còn ${cardsLeft} lá: -${cardFee.toLocaleString('vi-VN')}`);
        }

        if (twosHeld > 0) {
          const twoFee = bet * 5 * twosHeld;
          rawOwe += twoFee;
          entry.breakdown.push(`Thối ${twosHeld} lá Heo (2): -${twoFee.toLocaleString('vi-VN')}`);
        }

        if (quadsHeld > 0) {
          const quadFee = bet * 10 * quadsHeld;
          rawOwe += quadFee;
          entry.breakdown.push(`Thối ${quadsHeld} Tứ quý: -${quadFee.toLocaleString('vi-VN')}`);
        }

        const actualOwe = Math.min(opp.chips, rawOwe);
        opp.chips -= actualOwe;
        totalWon += actualOwe;
        entry.chipDelta -= actualOwe;
      }

      winner.chips += totalWon;
      const wEntry = settlementsMap.get(winner.id)!;
      wEntry.chipDelta += totalWon;
      wEntry.breakdown.push(`Về nhất thu bài: +${totalWon.toLocaleString('vi-VN')}`);
    }

    const settlements: PlayerSettlement[] = room.players.map((p) => {
      const s = settlementsMap.get(p.id)!;
      return {
        playerId: p.id,
        playerName: p.name,
        isWinner: p.id === winnerId,
        remainingCards: sortCardsByRank(p.hand),
        chipDelta: s.chipDelta,
        finalChips: p.chips,
        breakdown: s.breakdown,
      };
    });

    const matchRecord: MatchRecord = {
      matchId: `M-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      roomId: room.id,
      roomName: room.name,
      roundNumber: room.roundNumber,
      betAmount: room.betAmount,
      startedAt: room.roundStartedAt,
      endedAt: Date.now(),
      winnerId: winner.id,
      winnerName: winner.name,
      winReason,
      winReasonLabel,
      commitHash: room.currentCommitHash ?? '',
      serverSeed: room.currentServerSeed ?? '',
      deckOrder: room.currentDeckOrder ?? '',
      initialHands: room.currentInitialHands,
      actions: room.currentActions,
      settlements,
      antiCheatStatus: 'VERIFIED_CLEAN',
    };

    room.lastRoundResult = matchRecord;

    // Persist match history & update leaderboard for human players
    const humanParticipants = room.players
      .filter((p) => !p.isBot)
      .map((p) => {
        const s = settlementsMap.get(p.id)!;
        return {
          playerName: p.name,
          isWinner: p.id === winnerId,
          chipDelta: s.chipDelta,
          isSamWin: p.id === winnerId && winReason === 'BAO_SAM',
        };
      });

    store.recordMatch(matchRecord, humanParticipants);

    this.broadcastRoomState(room);
    this.broadcastLobbyRooms();
  }

  private handleRequestChips(session: ClientSession, rawAmount: number, rawNote?: string): void {
    const room = session.roomId ? this.rooms.get(session.roomId) : null;
    if (!room) return;
    const player = room.players.find((p) => p.id === session.playerId);
    if (!player) return;

    const amount = Math.floor(Number(rawAmount));
    if (!Number.isFinite(amount) || amount < room.betAmount || amount > room.startingChips * 10) {
      this.sendError(
        session.socket,
        'INVALID_CHIP_AMOUNT',
        `Số chip yêu cầu phải từ ${room.betAmount.toLocaleString('vi-VN')} đến ${(room.startingChips * 10).toLocaleString('vi-VN')}.`
      );
      return;
    }

    // Check if player already has a pending request
    if (room.chipRequests.some((r) => r.playerId === player.id && r.status === 'PENDING')) {
      this.sendError(session.socket, 'DUPLICATE_REQUEST', 'Bạn đã có một yêu cầu xin chip đang chờ chủ phòng duyệt.');
      return;
    }

    const note = sanitizeText(rawNote ?? '', 80) || 'Xin thêm chip để tiếp tục chơi';

    // If the host themselves requests chips when out/low, log transparently as self-refill approved by host
    if (player.id === room.hostId) {
      player.chips += amount;
      const req: ChipRequest = {
        id: `cr_${crypto.randomBytes(4).toString('hex')}`,
        playerId: player.id,
        playerName: player.name,
        currentChips: player.chips - amount,
        requestedAmount: amount,
        note,
        status: 'APPROVED',
        createdAt: Date.now(),
        resolvedAt: Date.now(),
        resolvedBy: player.name,
      };
      room.chipRequests.unshift(req);
      room.chipTransactions.unshift({
        id: `tx_${crypto.randomBytes(4).toString('hex')}`,
        playerId: player.id,
        playerName: player.name,
        amount,
        reason: `Chủ phòng tự cấp thêm chip (${note})`,
        approvedBy: player.name,
        createdAt: Date.now(),
      });
      this.setRoomToast(
        room,
        'CHIP',
        `Chủ phòng ${player.name} đã bổ sung +${amount.toLocaleString('vi-VN')} chip (đã ghi sổ minh bạch).`
      );
      this.broadcastRoomState(room);
      return;
    }

    const request: ChipRequest = {
      id: `cr_${crypto.randomBytes(4).toString('hex')}`,
      playerId: player.id,
      playerName: player.name,
      currentChips: player.chips,
      requestedAmount: amount,
      note,
      status: 'PENDING',
      createdAt: Date.now(),
    };

    room.chipRequests.unshift(request);
    this.setRoomToast(
      room,
      'CHIP',
      `${player.name} vừa gửi yêu cầu xin thêm ${amount.toLocaleString('vi-VN')} chip. Chờ chủ phòng duyệt!`
    );
    this.broadcastRoomState(room);
  }

  private handleResolveChipRequest(
    session: ClientSession,
    requestId: string,
    approve: boolean
  ): void {
    const room = session.roomId ? this.rooms.get(session.roomId) : null;
    if (!room) return;

    // Strict server-side Host authorization
    if (room.hostId !== session.playerId) {
      this.recordAntiCheatViolation(room, session.socket, 'Chỉ chủ phòng mới có quyền duyệt yêu cầu cấp chip.');
      return;
    }

    const request = room.chipRequests.find((r) => r.id === requestId && r.status === 'PENDING');
    if (!request) {
      this.sendError(session.socket, 'REQUEST_NOT_FOUND', 'Yêu cầu cấp chip không tồn tại hoặc đã được xử lý.');
      return;
    }

    const host = room.players.find((p) => p.id === room.hostId);
    const targetPlayer = room.players.find((p) => p.id === request.playerId);

    request.status = approve ? 'APPROVED' : 'REJECTED';
    request.resolvedAt = Date.now();
    request.resolvedBy = host?.name ?? 'Chủ phòng';

    if (approve && targetPlayer) {
      targetPlayer.chips += request.requestedAmount;
      room.chipTransactions.unshift({
        id: `tx_${crypto.randomBytes(4).toString('hex')}`,
        playerId: targetPlayer.id,
        playerName: targetPlayer.name,
        amount: request.requestedAmount,
        reason: `Chủ phòng duyệt cấp chip: ${request.note}`,
        approvedBy: host?.name ?? 'Chủ phòng',
        createdAt: Date.now(),
      });
      this.setRoomToast(
        room,
        'CHIP',
        `Chủ phòng đã ĐỒNG Ý cấp +${request.requestedAmount.toLocaleString('vi-VN')} chip cho ${targetPlayer.name}.`
      );
    } else {
      this.setRoomToast(
        room,
        'INFO',
        `Chủ phòng đã từ chối yêu cầu xin ${request.requestedAmount.toLocaleString('vi-VN')} chip của ${request.playerName}.`
      );
    }

    this.broadcastRoomState(room);
  }
}

export const roomManager = new RoomManager();
