import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  LeaderboardEntry,
  MatchRecord,
  RoomStateForClient,
  RoomSummary,
  WSClientMessage,
  WSServerMessage,
} from '../shared/types';

export interface AuthState {
  playerId: string;
  playerName: string;
}

export function useGameSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  // Session token kept strictly in JS memory (never localStorage) for security
  const sessionTokenRef = useRef<string | null>(null);
  const desiredNameRef = useRef<string | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [connected, setConnected] = useState(false);
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [roomState, setRoomState] = useState<RoomStateForClient | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [history, setHistory] = useState<MatchRecord[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const clearError = useCallback(() => setErrorBanner(null), []);

  const sendMessage = useCallback((msg: WSClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }, []);

  const connect = useCallback(() => {
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      // Auto re-authenticate if user already logged in this session
      if (desiredNameRef.current) {
        ws.send(
          JSON.stringify({
            type: 'AUTH',
            playerName: desiredNameRef.current,
            sessionToken: sessionTokenRef.current ?? undefined,
          } satisfies WSClientMessage)
        );
      }
    };

    ws.onmessage = (evt) => {
      let msg: WSServerMessage;
      try {
        msg = JSON.parse(evt.data as string) as WSServerMessage;
      } catch {
        return;
      }

      switch (msg.type) {
        case 'AUTH_OK':
          sessionTokenRef.current = msg.sessionToken;
          desiredNameRef.current = msg.playerName;
          setAuth({ playerId: msg.playerId, playerName: msg.playerName });
          setErrorBanner(null);
          break;
        case 'ROOMS_LIST':
          setRooms(msg.rooms);
          break;
        case 'ROOM_STATE':
          setRoomState(msg.room);
          break;
        case 'ROOM_LEFT':
          setRoomState(null);
          break;
        case 'LEADERBOARD_DATA':
          setLeaderboard(msg.entries);
          break;
        case 'HISTORY_DATA':
          setHistory(msg.matches);
          break;
        case 'ERROR':
          setErrorBanner(msg.message);
          break;
        case 'PONG':
          break;
      }
    };

    ws.onclose = () => {
      setConnected(false);
      wsRef.current = null;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = setTimeout(() => {
        connect();
      }, 1800);
    };

    ws.onerror = () => {
      ws.close();
    };
  }, []);

  useEffect(() => {
    connect();
    // Keepalive ping every 20s
    const pingInterval = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'PING' }));
      }
    }, 20000);

    return () => {
      clearInterval(pingInterval);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
  }, [connect]);

  // Also fetch initial REST leaderboard & history so Title Screen can view them immediately
  const fetchPublicLeaderboard = useCallback(async () => {
    if (wsRef.current?.readyState === WebSocket.OPEN && auth) {
      sendMessage({ type: 'GET_LEADERBOARD' });
      return;
    }
    try {
      const res = await fetch('/api/leaderboard');
      if (res.ok) {
        const data = (await res.json()) as { entries: LeaderboardEntry[] };
        setLeaderboard(data.entries ?? []);
      }
    } catch {
      // Ignore network hiccup
    }
  }, [auth, sendMessage]);

  const fetchPublicHistory = useCallback(
    async (roomId?: string) => {
      if (wsRef.current?.readyState === WebSocket.OPEN && auth) {
        sendMessage({ type: 'GET_HISTORY', roomId });
        return;
      }
      try {
        const query = roomId ? `?roomId=${encodeURIComponent(roomId)}` : '';
        const res = await fetch(`/api/history${query}`);
        if (res.ok) {
          const data = (await res.json()) as { matches: MatchRecord[] };
          setHistory(data.matches ?? []);
        }
      } catch {
        // Ignore
      }
    },
    [auth, sendMessage]
  );

  const login = useCallback(
    (playerName: string) => {
      desiredNameRef.current = playerName.trim();
      setErrorBanner(null);
      if (!sendMessage({ type: 'AUTH', playerName: playerName.trim(), sessionToken: sessionTokenRef.current ?? undefined })) {
        connect();
      }
    },
    [connect, sendMessage]
  );

  const logoutToTitle = useCallback(() => {
    if (roomState) {
      sendMessage({ type: 'LEAVE_ROOM' });
    }
    setRoomState(null);
    setAuth(null);
    desiredNameRef.current = null;
    sessionTokenRef.current = null;
  }, [roomState, sendMessage]);

  return {
    connected,
    auth,
    rooms,
    roomState,
    leaderboard,
    history,
    errorBanner,
    clearError,
    login,
    logoutToTitle,
    refreshRooms: () => sendMessage({ type: 'LIST_ROOMS' }),
    createRoom: (payload: {
      name: string;
      password?: string;
      betAmount: number;
      startingChips: number;
      maxPlayers: number;
    }) => sendMessage({ type: 'CREATE_ROOM', ...payload }),
    joinRoom: (roomId: string, password?: string) =>
      sendMessage({ type: 'JOIN_ROOM', roomId, password }),
    leaveRoom: () => sendMessage({ type: 'LEAVE_ROOM' }),
    addBot: () => sendMessage({ type: 'ADD_BOT' }),
    removeBot: (botId: string) => sendMessage({ type: 'REMOVE_BOT', botId }),
    startGame: () => sendMessage({ type: 'START_GAME' }),
    decideBaoSam: (declareSam: boolean) =>
      sendMessage({ type: 'BAO_SAM_DECISION', declareSam }),
    playCards: (cardIds: string[]) => sendMessage({ type: 'PLAY_CARDS', cardIds }),
    passTurn: () => sendMessage({ type: 'PASS_TURN' }),
    requestChips: (amount: number, note?: string) =>
      sendMessage({ type: 'REQUEST_CHIPS', amount, note }),
    resolveChipRequest: (requestId: string, approve: boolean) =>
      sendMessage({ type: 'RESOLVE_CHIP_REQUEST', requestId, approve }),
    fetchLeaderboard: fetchPublicLeaderboard,
    fetchHistory: fetchPublicHistory,
  };
}
