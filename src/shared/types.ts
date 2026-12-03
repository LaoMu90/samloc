export type Suit = 'S' | 'C' | 'D' | 'H'; // Spades, Clubs, Diamonds, Hearts

// Rank values in Sâm Lốc: 3..10, 11=J, 12=Q, 13=K, 14=A, 15=2
export type Rank = 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;

export interface Card {
  id: string; // e.g., "3S", "15H"
  rank: Rank;
  suit: Suit;
}

export type ComboType =
  | 'SINGLE'
  | 'PAIR'
  | 'TRIPLE'
  | 'FOUR_OF_A_KIND'
  | 'STRAIGHT';

export interface EvaluatedCombo {
  type: ComboType;
  length: number;
  highValue: number; // Used for comparing same-type combos in Sâm Lốc
  label: string;
  cards: Card[];
}

export type RoomPhase = 'WAITING' | 'BAO_SAM' | 'PLAYING' | 'ROUND_SUMMARY';

export type WinReason = 'NORMAL' | 'BAO_SAM' | 'DEN_SAM' | 'AN_TRANG';

export interface PlayerPublicState {
  id: string;
  name: string;
  seatIndex: number;
  chips: number;
  cardCount: number;
  isHost: boolean;
  isBot: boolean;
  isConnected: boolean;
  hasPassed: boolean;
  hasPlayedAnyCard: boolean;
  baoSamChoice: 'PENDING' | 'SAM' | 'SKIP';
  revealedHand?: Card[]; // ONLY populated by server in ROUND_SUMMARY
  avatarColor: string;
}

export interface TablePlay {
  playerId: string;
  playerName: string;
  combo: EvaluatedCombo;
  playedAt: number;
  isChatHeo?: boolean;
}

export interface ChipRequest {
  id: string;
  playerId: string;
  playerName: string;
  currentChips: number;
  requestedAmount: number;
  note: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: number;
  resolvedAt?: number;
  resolvedBy?: string;
}

export interface ChipTransaction {
  id: string;
  playerId: string;
  playerName: string;
  amount: number;
  reason: string;
  approvedBy: string;
  createdAt: number;
}

export interface MatchActionLog {
  seq: number;
  timestamp: number;
  playerId: string;
  playerName: string;
  action: 'PLAY' | 'PASS' | 'BAO_SAM' | 'SKIP_SAM' | 'CHAT_HEO' | 'AN_TRANG' | 'AUTO_PASS';
  cards?: Card[];
  comboLabel?: string;
  note?: string;
}

export interface PlayerSettlement {
  playerId: string;
  playerName: string;
  isWinner: boolean;
  remainingCards: Card[];
  chipDelta: number;
  finalChips: number;
  breakdown: string[];
}

export interface MatchRecord {
  matchId: string;
  roomId: string;
  roomName: string;
  roundNumber: number;
  betAmount: number;
  startedAt: number;
  endedAt: number;
  winnerId: string;
  winnerName: string;
  winReason: WinReason;
  winReasonLabel: string;
  commitHash: string;
  serverSeed: string;
  deckOrder: string; // comma-separated 52 card IDs for SHA-256 verification
  initialHands: Record<string, { playerName: string; cards: Card[] }>;
  actions: MatchActionLog[];
  settlements: PlayerSettlement[];
  antiCheatStatus: 'VERIFIED_CLEAN';
}

export interface RoomSummary {
  id: string;
  name: string;
  hostName: string;
  betAmount: number;
  startingChips: number;
  hasPassword: boolean;
  playerCount: number;
  humanCount: number;
  maxPlayers: number;
  phase: RoomPhase;
  roundNumber: number;
  createdAt: number;
}

export interface AntiCheatBanner {
  commitHash: string | null;
  verifiedShuffles: number;
  blockedViolations: number;
}

export interface RoomStateForClient {
  id: string;
  name: string;
  hostId: string;
  betAmount: number;
  startingChips: number;
  hasPassword: boolean;
  maxPlayers: number;
  phase: RoomPhase;
  roundNumber: number;
  players: PlayerPublicState[];
  myPlayerId: string;
  myHand: Card[]; // Strictly only the receiving client's own hand
  currentTurnPlayerId: string | null;
  turnDeadline: number | null;
  baoSamDeadline: number | null;
  baoSamPlayerId: string | null;
  lastPlay: TablePlay | null;
  trickPlays: TablePlay[];
  lastRoundResult: MatchRecord | null;
  chipRequests: ChipRequest[];
  chipTransactions: ChipTransaction[];
  antiCheat: AntiCheatBanner;
  recentEventToast: {
    id: string;
    kind: 'INFO' | 'CHAT_HEO' | 'BAO_SAM' | 'ALERT' | 'CHIP';
    text: string;
  } | null;
}

export interface LeaderboardEntry {
  playerKey: string;
  playerName: string;
  wins: number;
  gamesPlayed: number;
  samWins: number;
  bestStreak: number;
  currentStreak: number;
  totalNetChips: number;
  lastPlayedAt: number;
}

// Client -> Server WebSocket messages
export type WSClientMessage =
  | { type: 'AUTH'; playerName: string; sessionToken?: string }
  | { type: 'LIST_ROOMS' }
  | {
      type: 'CREATE_ROOM';
      name: string;
      password?: string;
      betAmount: number;
      startingChips: number;
      maxPlayers: number;
    }
  | { type: 'JOIN_ROOM'; roomId: string; password?: string }
  | { type: 'LEAVE_ROOM' }
  | { type: 'ADD_BOT' }
  | { type: 'REMOVE_BOT'; botId: string }
  | { type: 'START_GAME' }
  | { type: 'BAO_SAM_DECISION'; declareSam: boolean }
  | { type: 'PLAY_CARDS'; cardIds: string[] }
  | { type: 'PASS_TURN' }
  | { type: 'REQUEST_CHIPS'; amount: number; note?: string }
  | { type: 'RESOLVE_CHIP_REQUEST'; requestId: string; approve: boolean }
  | { type: 'GET_LEADERBOARD' }
  | { type: 'GET_HISTORY'; roomId?: string }
  | { type: 'PING' };

// Server -> Client WebSocket messages
export type WSServerMessage =
  | { type: 'AUTH_OK'; playerId: string; playerName: string; sessionToken: string }
  | { type: 'ROOMS_LIST'; rooms: RoomSummary[] }
  | { type: 'ROOM_STATE'; room: RoomStateForClient }
  | { type: 'ROOM_LEFT' }
  | { type: 'LEADERBOARD_DATA'; entries: LeaderboardEntry[] }
  | { type: 'HISTORY_DATA'; matches: MatchRecord[] }
  | { type: 'ERROR'; code: string; message: string }
  | { type: 'PONG' };
