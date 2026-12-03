import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  Bot,
  Check,
  Coins,
  Copy,
  Flame,
  History,
  Lightbulb,
  Play,
  ShieldCheck,
  Trophy,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  canBeat,
  evaluateCombo,
  findValidMoves,
  sortCardsByRank,
  sortCardsGrouped,
} from '../shared/samEngine';
import type { PlayerPublicState, RoomStateForClient } from '../shared/types';
import { formatChips, shortenHash } from '../utils/format';
import { soundEngine } from '../utils/soundEngine';
import { PlayingCard, PlayingCardBack } from './PlayingCard';

const TABLE_FELT_IMG = '/src/assets/images/sam_loc_table_felt_1796272981434.jpg';

interface GameTableProps {
  room: RoomStateForClient;
  errorBanner: string | null;
  muted: boolean;
  onClearError: () => void;
  onToggleMute: () => void;
  onLeaveRoom: () => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
  onStartGame: () => void;
  onDecideBaoSam: (declareSam: boolean) => void;
  onPlayCards: (cardIds: string[]) => void;
  onPassTurn: () => void;
  onOpenChipModal: () => void;
  onOpenLeaderboard: () => void;
  onOpenHistory: () => void;
  onResolveChipRequest: (requestId: string, approve: boolean) => void;
}

export const GameTable: React.FC<GameTableProps> = ({
  room,
  errorBanner,
  muted,
  onClearError,
  onToggleMute,
  onLeaveRoom,
  onAddBot,
  onRemoveBot,
  onStartGame,
  onDecideBaoSam,
  onPlayCards,
  onPassTurn,
  onOpenChipModal,
  onOpenLeaderboard,
  onOpenHistory,
  onResolveChipRequest,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sortMode, setSortMode] = useState<'rank' | 'group'>('rank');
  const [feltFailed, setFeltFailed] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const [impactShake, setImpactShake] = useState(false);
  const [hintIndex, setHintIndex] = useState(0);

  // Drag-select state for effortless mobile/desktop multi-card selection
  const isPointerDraggingRef = useRef(false);
  const dragSelectModeRef = useRef<'select' | 'deselect'>('select');
  const prevTurnRef = useRef<string | null>(null);
  const prevPlayTimeRef = useRef<number>(0);
  const prevToastIdRef = useRef<string | null>(null);

  const me = useMemo(
    () => room.players.find((p) => p.id === room.myPlayerId) ?? null,
    [room.players, room.myPlayerId]
  );

  const isHost = room.hostId === room.myPlayerId;
  const isMyTurn = room.phase === 'PLAYING' && room.currentTurnPlayerId === room.myPlayerId;
  const pendingChipRequests = useMemo(
    () => room.chipRequests.filter((r) => r.status === 'PENDING'),
    [room.chipRequests]
  );

  // Live 250ms ticker for turn & Báo Sâm countdowns
  useEffect(() => {
    if (room.phase !== 'PLAYING' && room.phase !== 'BAO_SAM') return;
    const timer = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(timer);
  }, [room.phase]);

  // Clear selections when hand changes
  useEffect(() => {
    const validIdSet = new Set(room.myHand.map((c) => c.id));
    setSelectedIds((prev) => prev.filter((id) => validIdSet.has(id)));
    setHintIndex(0);
  }, [room.myHand]);

  // Audio & visual impact feedback on real-time server events
  useEffect(() => {
    if (room.currentTurnPlayerId === room.myPlayerId && prevTurnRef.current !== room.myPlayerId && room.phase === 'PLAYING') {
      soundEngine.playYourTurn();
    }
    prevTurnRef.current = room.currentTurnPlayerId;
  }, [room.currentTurnPlayerId, room.myPlayerId, room.phase]);

  useEffect(() => {
    if (room.lastPlay && room.lastPlay.playedAt !== prevPlayTimeRef.current) {
      prevPlayTimeRef.current = room.lastPlay.playedAt;
      if (room.lastPlay.isChatHeo) {
        soundEngine.playImpact();
        setImpactShake(true);
        const t = setTimeout(() => setImpactShake(false), 340);
        return () => clearTimeout(t);
      } else {
        soundEngine.playCardThrow(room.lastPlay.combo.length);
      }
    }
  }, [room.lastPlay]);

  useEffect(() => {
    if (room.recentEventToast && room.recentEventToast.id !== prevToastIdRef.current) {
      prevToastIdRef.current = room.recentEventToast.id;
      if (room.recentEventToast.kind === 'CHIP') {
        soundEngine.playChipClink();
      } else if (room.recentEventToast.kind === 'BAO_SAM') {
        soundEngine.playImpact();
      }
    }
  }, [room.recentEventToast]);

  // Reset drag state on pointerup anywhere
  useEffect(() => {
    const onUp = () => {
      isPointerDraggingRef.current = false;
    };
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  // Ordered hand according to user's sort preference
  const displayHand = useMemo(() => {
    return sortMode === 'rank' ? sortCardsByRank(room.myHand) : sortCardsGrouped(room.myHand);
  }, [room.myHand, sortMode]);

  // Determine next player (clockwise) to detect Báo 1 lá
  const nextPlayer = useMemo(() => {
    const myIdx = room.players.findIndex((p) => p.id === room.myPlayerId);
    if (myIdx === -1 || room.players.length < 2) return null;
    return room.players[(myIdx + 1) % room.players.length];
  }, [room.players, room.myPlayerId]);

  const mustBlockOneCard = Boolean(nextPlayer && nextPlayer.cardCount === 1);

  // Compute legal candidate moves for hints & playable highlighting
  const validMoves = useMemo(() => {
    if (!isMyTurn) return [];
    return findValidMoves(room.myHand, room.lastPlay ? room.lastPlay.combo : null, mustBlockOneCard);
  }, [isMyTurn, room.myHand, room.lastPlay, mustBlockOneCard]);

  // Evaluate currently selected cards
  const selectedEvaluation = useMemo(() => {
    if (selectedIds.length === 0) return null;
    const cards = room.myHand.filter((c) => selectedIds.includes(c.id));
    const combo = evaluateCombo(cards);
    if (!combo) {
      return { valid: false, label: 'Bộ bài chưa hợp lệ', isChatHeo: false };
    }
    const beat = canBeat(combo, room.lastPlay ? room.lastPlay.combo : null);
    return {
      valid: beat.valid,
      label: beat.valid ? combo.label : beat.reason ?? 'Chưa chặn được',
      isChatHeo: beat.isChatHeo,
    };
  }, [selectedIds, room.myHand, room.lastPlay]);

  const canPlaySelected = Boolean(isMyTurn && selectedEvaluation?.valid);
  const canPass = Boolean(isMyTurn && room.lastPlay);

  const toggleCard = useCallback((cardId: string) => {
    soundEngine.playCardSelect();
    setSelectedIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
    );
  }, []);

  const handleCardPointerDown = (cardId: string) => {
    isPointerDraggingRef.current = true;
    const alreadySelected = selectedIds.includes(cardId);
    dragSelectModeRef.current = alreadySelected ? 'deselect' : 'select';
    toggleCard(cardId);
  };

  const handleCardPointerEnter = (cardId: string) => {
    if (!isPointerDraggingRef.current) return;
    setSelectedIds((prev) => {
      const has = prev.includes(cardId);
      if (dragSelectModeRef.current === 'select' && !has) {
        soundEngine.playCardSelect();
        return [...prev, cardId];
      }
      if (dragSelectModeRef.current === 'deselect' && has) {
        soundEngine.playCardSelect();
        return prev.filter((id) => id !== cardId);
      }
      return prev;
    });
  };

  const handlePlaySubmit = useCallback(() => {
    if (!canPlaySelected) return;
    onClearError();
    onPlayCards(selectedIds);
    setSelectedIds([]);
  }, [canPlaySelected, onClearError, onPlayCards, selectedIds]);

  const handlePassSubmit = useCallback(() => {
    if (!canPass) return;
    soundEngine.playPass();
    onClearError();
    setSelectedIds([]);
    onPassTurn();
  }, [canPass, onClearError, onPassTurn]);

  const handleHint = useCallback(() => {
    if (!isMyTurn || validMoves.length === 0) return;
    soundEngine.playCardSelect();
    const move = validMoves[hintIndex % validMoves.length];
    setSelectedIds(move.cards.map((c) => c.id));
    setHintIndex((i) => i + 1);
  }, [isMyTurn, validMoves, hintIndex]);

  const handleToggleSort = useCallback(() => {
    soundEngine.playCardSelect();
    setSortMode((m) => (m === 'rank' ? 'group' : 'rank'));
  }, []);

  // Desktop keyboard shortcuts (Enter = Play, Space = Pass, S = Sort, H = Hint)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Enter' && canPlaySelected) {
        e.preventDefault();
        handlePlaySubmit();
      } else if (e.key === ' ' && canPass) {
        e.preventDefault();
        handlePassSubmit();
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleToggleSort();
      } else if (e.key.toLowerCase() === 'h' && isMyTurn) {
        e.preventDefault();
        handleHint();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canPlaySelected, canPass, isMyTurn, handlePlaySubmit, handlePassSubmit, handleToggleSort, handleHint]);

  // Arrange opponents clockwise relative to current player
  const opponents = useMemo(() => {
    const myIdx = room.players.findIndex((p) => p.id === room.myPlayerId);
    if (myIdx === -1) return room.players.filter((p) => p.id !== room.myPlayerId);
    const ordered: PlayerPublicState[] = [];
    for (let i = 1; i < room.players.length; i++) {
      ordered.push(room.players[(myIdx + i) % room.players.length]);
    }
    return ordered;
  }, [room.players, room.myPlayerId]);

  // Map opponent positions around the felt:
  // 1 opponent -> top
  // 2 opponents -> left, right (with top empty)
  // 3 opponents -> right (next clockwise), top, left
  const seatSlots = useMemo(() => {
    if (opponents.length === 1) {
      return { left: null, top: opponents[0], right: null };
    }
    if (opponents.length === 2) {
      return { right: opponents[0], top: null, left: opponents[1] };
    }
    if (opponents.length >= 3) {
      return { right: opponents[0], top: opponents[1], left: opponents[2] };
    }
    return { left: null, top: null, right: null };
  }, [opponents]);

  const turnRemainingSec = room.turnDeadline
    ? Math.max(0, Math.ceil((room.turnDeadline - nowMs) / 1000))
    : 0;
  const baoSamRemainingSec = room.baoSamDeadline
    ? Math.max(0, Math.ceil((room.baoSamDeadline - nowMs) / 1000))
    : 0;

  const isLowOnChips = me ? me.chips < room.betAmount * 5 : false;
  const isOutOfChips = me ? me.chips < room.betAmount : false;

  const handleCopyRoomId = () => {
    navigator.clipboard?.writeText(room.id).catch(() => {});
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  return (
    <div
      className={`relative h-dvh w-full overflow-hidden flex flex-col bg-[#061D14] text-[#F5F1E6] select-none ${
        impactShake ? 'animate-impact-shake' : ''
      }`}
    >
      {/* Background Emerald Felt Texture */}
      <div className="absolute inset-0 pointer-events-none">
        {!feltFailed ? (
          <img
            src={TABLE_FELT_IMG}
            alt="Mặt bàn nỉ xanh Sâm Lốc"
            referrerPolicy="no-referrer"
            onError={() => setFeltFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-[radial-gradient(ellipse_at_center,#0F5132_0%,#093522_58%,#04170F_100%)]" />
        )}
        {/* Subtle rosewood vignette so perimeter HUD stays crisp */}
        <div className="absolute inset-0 shadow-[inset_0_0_90px_rgba(12,7,5,0.82)]" />
      </div>

      {/* Top Perimeter HUD (Low occlusion, single compact row) */}
      <header className="relative z-20 shrink-0 safe-top px-3 sm:px-5 py-2 bg-[#140E0C]/85 border-b border-[#D4AF37]/20 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onLeaveRoom}
            aria-label="Rời bàn"
            className="h-9 px-2.5 sm:px-3 rounded-lg bg-[#231B17] hover:bg-[#312520] border border-[#D4AF37]/20 text-xs font-medium text-[#E5DEC9] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Rời bàn</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold text-[#FCFBF7] truncate max-w-[140px] sm:max-w-[240px]">
                {room.name}
              </h1>
              <button
                type="button"
                onClick={handleCopyRoomId}
                title="Sao chép mã phòng"
                className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono-num text-[#D4AF37] hover:text-[#F5E6B8] cursor-pointer shrink-0"
              >
                <span>{room.id}</span>
                {copiedId ? <Check className="w-3 h-3 text-[#34D399]" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-[#B9B1A0] whitespace-nowrap">
              <span className="font-mono-num text-[#EAB308]">Cược {formatChips(room.betAmount)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">Ván #{room.roundNumber || 1}</span>
              {room.antiCheat.commitHash && (
                <>
                  <span aria-hidden="true" className="hidden md:inline">·</span>
                  <button
                    type="button"
                    onClick={onOpenHistory}
                    title="Mã cam kết SHA-256 chống tráo bài"
                    className="hidden md:inline-flex items-center gap-1 text-[#34D399] hover:underline font-mono-num cursor-pointer"
                  >
                    <ShieldCheck className="w-3 h-3" />
                    <span>{shortenHash(room.antiCheat.commitHash)}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right HUD Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Chip Request / Host Approval Button */}
          <button
            type="button"
            onClick={onOpenChipModal}
            className={`relative h-9 px-2.5 sm:px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              pendingChipRequests.length > 0 && isHost
                ? 'bg-[#D4AF37] border-[#F5E6B8] text-[#140E08]'
                : isLowOnChips
                ? 'bg-[#7C2D12]/90 border-[#F59E0B] text-[#FEF3C7]'
                : 'bg-[#231B17] hover:bg-[#312520] border-[#D4AF37]/25 text-[#E5DEC9]'
            }`}
          >
            <Coins className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">
              {isHost
                ? pendingChipRequests.length > 0
                  ? `Duyệt chip (${pendingChipRequests.length})`
                  : 'Quỹ Chip'
                : 'Xin Chip'}
            </span>
            {pendingChipRequests.length > 0 && isHost && (
              <span className="sm:hidden font-mono-num font-bold">{pendingChipRequests.length}</span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenHistory}
            title="Lịch sử ván cược & kiểm chứng SHA-256"
            className="h-9 px-2.5 rounded-lg bg-[#231B17] hover:bg-[#312520] border border-[#D4AF37]/20 text-xs text-[#E5DEC9] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <History className="w-4 h-4 text-[#D4AF37]" />
            <span className="hidden md:inline">Lịch sử</span>
          </button>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            title="Bảng xếp hạng số ván thắng"
            className="h-9 px-2.5 rounded-lg bg-[#231B17] hover:bg-[#312520] border border-[#D4AF37]/20 text-xs text-[#E5DEC9] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-[#D4AF37]" />
            <span className="hidden md:inline">Xếp hạng</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className="h-9 w-9 rounded-lg bg-[#231B17] hover:bg-[#312520] border border-[#D4AF37]/20 flex items-center justify-center text-[#E5DEC9] cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Live Host Quick-Approval Strip (Non-blocking, only shown to Host when a player requests chips!) */}
      {isHost && pendingChipRequests.length > 0 && (
        <div className="relative z-20 shrink-0 bg-[#271B0D]/95 border-b border-[#D4AF37]/40 px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#FEF3C7]">
            <Coins className="w-4 h-4 text-[#EAB308] shrink-0" />
            <span>
              <strong>{pendingChipRequests[0].playerName}</strong> xin thêm{' '}
              <strong className="font-mono-num text-[#EAB308]">
                +{pendingChipRequests[0].requestedAmount.toLocaleString('vi-VN')} chip
              </strong>{' '}
              <span className="text-[#D6CFC0]">— “{pendingChipRequests[0].note}”</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onResolveChipRequest(pendingChipRequests[0].id, false)}
              className="h-8 px-3 rounded-lg bg-[#3F1515] hover:bg-[#581C1C] border border-[#DC2626]/40 text-[#FECACA] font-semibold cursor-pointer"
            >
              Từ chối
            </button>
            <button
              type="button"
              onClick={() => onResolveChipRequest(pendingChipRequests[0].id, true)}
              className="h-8 px-3.5 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#041D15] font-bold cursor-pointer"
            >
              Đồng ý cấp
            </button>
          </div>
        </div>
      )}

      {/* Error Toast */}
      {errorBanner && (
        <div className="relative z-30 mx-auto mt-2 px-4 py-2 rounded-xl bg-[#5C1212]/95 border border-[#EF4444]/50 text-xs sm:text-sm text-[#FEE2E2] flex items-center gap-2.5 shadow-lg max-w-[92vw]">
          <AlertTriangle className="w-4 h-4 text-[#FCA5A5] shrink-0" />
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={onClearError}
            className="p-0.5 text-[#FCA5A5] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* MAIN PLAYFIELD ARENA (Unobstructed Emerald Felt) */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col justify-between px-2 sm:px-6 py-2">
        {/* Top Opponent Seat */}
        <div className="flex justify-center min-h-[58px] sm:min-h-[68px]">
          {seatSlots.top && (
            <OpponentSeat
              player={seatSlots.top}
              isActiveTurn={room.currentTurnPlayerId === seatSlots.top.id && room.phase === 'PLAYING'}
              isBaoSam={room.baoSamPlayerId === seatSlots.top.id}
              turnRemainingSec={turnRemainingSec}
              canRemoveBot={isHost && seatSlots.top.isBot && (room.phase === 'WAITING' || room.phase === 'ROUND_SUMMARY')}
              onRemoveBot={() => onRemoveBot(seatSlots.top!.id)}
              position="top"
            />
          )}
        </div>

        {/* Middle Row: Left Opponent — Center Battle Felt — Right Opponent */}
        <div className="flex-1 min-h-0 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left Seat */}
          <div className="w-[88px] sm:w-[155px] flex justify-start">
            {seatSlots.left && (
              <OpponentSeat
                player={seatSlots.left}
                isActiveTurn={room.currentTurnPlayerId === seatSlots.left.id && room.phase === 'PLAYING'}
                isBaoSam={room.baoSamPlayerId === seatSlots.left.id}
                turnRemainingSec={turnRemainingSec}
                canRemoveBot={isHost && seatSlots.left.isBot && (room.phase === 'WAITING' || room.phase === 'ROUND_SUMMARY')}
                onRemoveBot={() => onRemoveBot(seatSlots.left!.id)}
                position="left"
              />
            )}
          </div>

          {/* Center Battle Zone */}
          <div className="flex-1 min-w-0 flex flex-col items-center justify-center gap-2.5 sm:gap-3">
            {/* Subtle Event Callout Strip */}
            {room.recentEventToast && room.phase !== 'WAITING' && (
              <div
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-center max-w-md border ${
                  room.recentEventToast.kind === 'CHAT_HEO' || room.recentEventToast.kind === 'BAO_SAM'
                    ? 'bg-[#5A1111]/90 border-[#F59E0B]/70 text-[#FEF3C7]'
                    : room.recentEventToast.kind === 'ALERT'
                    ? 'bg-[#78350F]/90 border-[#F59E0B]/60 text-[#FEF3C7]'
                    : 'bg-[#12100E]/75 border-[#D4AF37]/25 text-[#E8DFC8]'
                }`}
              >
                {room.recentEventToast.text}
              </div>
            )}

            {/* WAITING STATE */}
            {room.phase === 'WAITING' && (
              <div className="bg-[#140F0D]/88 border border-[#D4AF37]/30 rounded-2xl p-5 sm:p-6 text-center max-w-md w-full space-y-4 shadow-[0_14px_40px_rgba(0,0,0,0.45)]">
                <div className="space-y-1">
                  <p className="font-display text-lg sm:text-xl font-bold text-[#FCFBF7]">
                    Bàn Đang Chờ Người Chơi
                  </p>
                  <p className="text-xs text-[#B9B1A0]">
                    Hiện có <span className="font-mono-num text-[#EAB308] font-semibold">{room.players.length}/{room.maxPlayers}</span> ghế ·
                    Chip khởi đầu <span className="font-mono-num text-[#34D399]">{formatChips(room.startingChips)}</span>
                  </p>
                </div>

                <div className="flex items-center justify-center gap-2 text-xs text-[#D6CFC0] bg-[#0B2218] border border-[#D4AF37]/20 rounded-xl px-3 py-2">
                  <span>Mã bàn:</span>
                  <strong className="font-mono-num text-[#EAB308] tracking-wider">{room.id}</strong>
                  <button
                    type="button"
                    onClick={handleCopyRoomId}
                    className="ml-1 text-[#D4AF37] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId ? 'Đã chép' : 'Sao chép'}</span>
                  </button>
                </div>

                {isHost ? (
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                    {room.players.length < room.maxPlayers && (
                      <button
                        type="button"
                        onClick={onAddBot}
                        className="w-full sm:w-auto h-11 px-4 rounded-xl bg-[#241C18] hover:bg-[#332721] border border-[#D4AF37]/30 text-sm font-semibold text-[#F5E6B8] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <UserPlus className="w-4 h-4 text-[#D4AF37]" />
                        <span>Thêm Bot Tập</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onStartGame}
                      disabled={room.players.length < 2}
                      className="w-full sm:w-auto h-11 px-6 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4A] disabled:bg-[#3A3222] disabled:text-[#8E8677] text-[#140E08] font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Chia Bài Bắt Đầu</span>
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-[#A9A292]">
                    Đang chờ chủ phòng chia bài bắt đầu ván mới...
                  </p>
                )}
              </div>
            )}

            {/* BÁO SÂM PHASE */}
            {room.phase === 'BAO_SAM' && (
              <div className="bg-[#18100E]/92 border border-[#D4AF37]/45 rounded-2xl p-5 text-center max-w-sm w-full space-y-3.5 shadow-[0_14px_40px_rgba(0,0,0,0.55)]">
                <div className="flex items-center justify-center gap-2 text-[#EAB308]">
                  <Flame className="w-5 h-5" />
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#FCFBF7]">
                    Giai Đoạn Báo Sâm
                  </h2>
                </div>
                <p className="text-xs text-[#D6CFC0]">
                  Tự tin đánh hết 10 lá không ai chặn? Báo Sâm thắng ×20 mức cược (bị chặn sẽ Đền Sâm).
                </p>
                <div className="font-mono-num text-2xl font-bold text-[#EAB308]">
                  {baoSamRemainingSec}s
                </div>
                {me?.baoSamChoice === 'PENDING' ? (
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onDecideBaoSam(false)}
                      className="h-11 rounded-xl bg-[#271F1B] hover:bg-[#362B25] border border-[#D4AF37]/25 text-sm font-semibold text-[#E5DEC9] cursor-pointer"
                    >
                      Không Báo
                    </button>
                    <button
                      type="button"
                      onClick={() => onDecideBaoSam(true)}
                      className="h-11 rounded-xl bg-[#C81E1E] hover:bg-[#DC2626] border border-[#F59E0B]/60 text-sm font-bold text-white shadow-[0_6px_18px_rgba(200,30,30,0.4)] cursor-pointer"
                    >
                      BÁO SÂM!
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-[#34D399] font-medium">
                    Bạn đã chọn: {me?.baoSamChoice === 'SAM' ? 'Báo Sâm' : 'Không Báo'} — Đang chờ người khác...
                  </p>
                )}
              </div>
            )}

            {/* ACTIVE BATTLE FELT (PLAYING) */}
            {room.phase === 'PLAYING' && (
              <div className="flex flex-col items-center justify-center min-h-[120px] sm:min-h-[150px] w-full">
                {room.lastPlay ? (
                  <div
                    key={room.lastPlay.playedAt}
                    className="flex flex-col items-center gap-2 animate-card-drop"
                  >
                    <div className="flex items-center justify-center">
                      {room.lastPlay.combo.cards.map((card, idx) => (
                        <div
                          key={card.id}
                          className={idx === 0 ? '' : '-ml-5 sm:-ml-6'}
                          style={{
                            transform: `rotate(${(idx - (room.lastPlay!.combo.cards.length - 1) / 2) * 2.5}deg)`,
                          }}
                        >
                          <PlayingCard card={card} size="md" />
                        </div>
                      ))}
                    </div>
                    <div className="text-xs text-[#E5DEC9] bg-[#120D0B]/75 border border-[#D4AF37]/25 px-3 py-1 rounded-lg flex items-center gap-2">
                      <span className="font-semibold text-[#F5E6B8]">{room.lastPlay.playerName}</span>
                      <span aria-hidden="true">·</span>
                      <span className={room.lastPlay.isChatHeo ? 'text-[#F87171] font-bold' : 'text-[#D7D2C5]'}>
                        {room.lastPlay.isChatHeo ? `CHẶT! ${room.lastPlay.combo.label}` : room.lastPlay.combo.label}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="text-center space-y-1 px-4 py-3 rounded-xl border border-dashed border-[#D4AF37]/25 bg-[#071D14]/45">
                    <p className="text-xs sm:text-sm font-medium text-[#E5DEC9]">
                      Vòng đánh mới
                    </p>
                    <p className="text-[11px] text-[#A9A292]">
                      {isMyTurn
                        ? 'Bạn cầm cái — chọn bài bất kỳ để mở vòng!'
                        : `Đang chờ ${room.players.find((p) => p.id === room.currentTurnPlayerId)?.name ?? '...'} ra bài`}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Seat */}
          <div className="w-[88px] sm:w-[155px] flex justify-end">
            {seatSlots.right && (
              <OpponentSeat
                player={seatSlots.right}
                isActiveTurn={room.currentTurnPlayerId === seatSlots.right.id && room.phase === 'PLAYING'}
                isBaoSam={room.baoSamPlayerId === seatSlots.right.id}
                turnRemainingSec={turnRemainingSec}
                canRemoveBot={isHost && seatSlots.right.isBot && (room.phase === 'WAITING' || room.phase === 'ROUND_SUMMARY')}
                onRemoveBot={() => onRemoveBot(seatSlots.right!.id)}
                position="right"
              />
            )}
          </div>
        </div>

        {/* BOTTOM PLAYER ZONE: Action Bar + Interactive Hand */}
        <div className="relative z-20 shrink-0 safe-bottom pt-1 space-y-2">
          {/* Action Controls Row */}
          {room.phase === 'PLAYING' && (
            <div className="flex flex-wrap items-center justify-center gap-2 px-1">
              <button
                type="button"
                onClick={handleToggleSort}
                className="h-10 sm:h-11 px-3 sm:px-4 rounded-xl bg-[#1C1512]/90 hover:bg-[#2B201C] border border-[#D4AF37]/25 text-xs sm:text-sm font-medium text-[#E8DFC8] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>{sortMode === 'rank' ? 'Xếp bộ' : 'Xếp số'}</span>
              </button>

              {isMyTurn && (
                <button
                  type="button"
                  onClick={handleHint}
                  disabled={validMoves.length === 0}
                  className="h-10 sm:h-11 px-3 sm:px-4 rounded-xl bg-[#1C1512]/90 hover:bg-[#2B201C] disabled:opacity-45 border border-[#D4AF37]/25 text-xs sm:text-sm font-medium text-[#F5E6B8] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-[#EAB308]" />
                  <span>Gợi ý</span>
                </button>
              )}

              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="h-10 sm:h-11 px-3 rounded-xl bg-[#1C1512]/90 hover:bg-[#2B201C] border border-[#D4AF37]/20 text-xs sm:text-sm text-[#B9B1A0] cursor-pointer whitespace-nowrap"
                >
                  Bỏ chọn
                </button>
              )}

              {isMyTurn && (
                <>
                  <button
                    type="button"
                    onClick={handlePassSubmit}
                    disabled={!canPass}
                    className="h-10 sm:h-11 px-4 sm:px-5 rounded-xl bg-[#3D1515] hover:bg-[#521C1C] disabled:bg-[#261D1A] disabled:text-[#6E675C] border border-[#DC2626]/40 disabled:border-[#D4AF37]/10 text-xs sm:text-sm font-bold text-[#FECACA] cursor-pointer whitespace-nowrap"
                  >
                    Bỏ lượt
                  </button>

                  <button
                    type="button"
                    onClick={handlePlaySubmit}
                    disabled={!canPlaySelected}
                    className="h-10 sm:h-11 px-5 sm:px-7 rounded-xl bg-[#D4AF37] hover:bg-[#E5C251] disabled:bg-[#3A3324] disabled:text-[#847C6E] text-[#140E08] font-bold text-xs sm:text-sm shadow-[0_6px_18px_rgba(212,175,55,0.3)] transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
                  >
                    Đánh bài
                  </button>
                </>
              )}
            </div>
          )}

          {/* Selected Combo Live Feedback / Turn Status Strip */}
          <div className="flex items-center justify-center gap-3 text-xs min-h-[20px]">
            {isMyTurn ? (
              <div className="flex items-center gap-2 text-[#FCFBF7] bg-[#140E0C]/80 border border-[#D4AF37]/40 px-3 py-0.5 rounded-lg">
                <span className="font-semibold text-[#EAB308]">Lượt của bạn</span>
                <span aria-hidden="true">·</span>
                <span className={`font-mono-num font-bold ${turnRemainingSec <= 6 ? 'text-[#F87171]' : 'text-[#34D399]'}`}>
                  {turnRemainingSec}s
                </span>
                {selectedEvaluation && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className={selectedEvaluation.valid ? 'text-[#34D399] font-semibold' : 'text-[#FCA5A5]'}>
                      {selectedEvaluation.label}
                    </span>
                  </>
                )}
                {mustBlockOneCard && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#FBBF24] font-semibold">Nhà dưới báo 1 lá!</span>
                  </>
                )}
              </div>
            ) : room.phase === 'PLAYING' && me?.hasPassed ? (
              <span className="text-[#A9A292]">Bạn đã bỏ lượt vòng này — đang chờ vòng mới</span>
            ) : null}
          </div>

          {/* Player's Fanned Hand (Responsive overlap fits 10 cards on 375px iOS/Android & Desktop) */}
          {displayHand.length > 0 && (
            <div className="flex items-end justify-center pt-4 pb-1 px-1 overflow-visible">
              <div className="flex items-end justify-center max-w-full">
                {displayHand.map((card, idx) => {
                  const isSelected = selectedIds.includes(card.id);
                  const overlapClass =
                    idx === 0
                      ? ''
                      : displayHand.length >= 9
                      ? '-ml-[26px] sm:-ml-[22px] md:-ml-[16px]'
                      : displayHand.length >= 7
                      ? '-ml-[20px] sm:-ml-[16px] md:-ml-[12px]'
                      : '-ml-[12px] sm:-ml-[8px]';
                  return (
                    <div key={card.id} className={overlapClass}>
                      <PlayingCard
                        card={card}
                        size="lg"
                        selected={isSelected}
                        interactive={room.phase === 'PLAYING' || room.phase === 'BAO_SAM'}
                        onPointerDown={() => handleCardPointerDown(card.id)}
                        onPointerEnter={() => handleCardPointerEnter(card.id)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Player's Personal Footer Bar (Name, Chips, Out-of-chips Request CTA) */}
          {me && (
            <div className="flex items-center justify-between gap-3 max-w-2xl mx-auto px-3 py-1.5 rounded-xl bg-[#140E0C]/85 border border-[#D4AF37]/25">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-[#140E08] shrink-0"
                  style={{ backgroundColor: me.avatarColor }}
                >
                  {me.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#FCFBF7]">
                    <span className="truncate">{me.name}</span>
                    {me.isHost && <span className="text-[11px] text-[#D4AF37]">· Chủ bàn</span>}
                    {room.baoSamPlayerId === me.id && (
                      <span className="text-[11px] text-[#F87171] font-bold">· BÁO SÂM</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className={`font-mono-num font-bold ${isOutOfChips ? 'text-[#F87171]' : 'text-[#EAB308]'}`}>
                      {me.chips.toLocaleString('vi-VN')} chip
                    </span>
                    <span className="text-[#8F897B]">·</span>
                    <span className="text-[#A9A292] font-mono-num">{me.cardCount} lá</span>
                  </div>
                </div>
              </div>

              {(isLowOnChips || isOutOfChips) && (
                <button
                  type="button"
                  onClick={onOpenChipModal}
                  className="h-9 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#E2BF4A] text-[#140E08] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span>{isOutOfChips ? 'Hết chip! Xin thêm' : 'Xin thêm chip'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

interface OpponentSeatProps {
  player: PlayerPublicState;
  isActiveTurn: boolean;
  isBaoSam: boolean;
  turnRemainingSec: number;
  canRemoveBot: boolean;
  onRemoveBot: () => void;
  position: 'top' | 'left' | 'right';
}

const OpponentSeat: React.FC<OpponentSeatProps> = ({
  player,
  isActiveTurn,
  isBaoSam,
  turnRemainingSec,
  canRemoveBot,
  onRemoveBot,
  position,
}) => {
  const oneCardAlert = player.cardCount === 1;

  return (
    <div
      className={`relative rounded-xl px-2.5 py-2 bg-[#140E0C]/85 border transition-colors ${
        isActiveTurn
          ? 'border-[#EAB308] shadow-[0_0_20px_rgba(234,179,8,0.28)]'
          : oneCardAlert
          ? 'border-[#EF4444]'
          : 'border-[#D4AF37]/20'
      } ${position === 'top' ? 'flex items-center gap-3' : 'flex flex-col items-center text-center gap-1.5 w-full'}`}
    >
      {canRemoveBot && (
        <button
          type="button"
          onClick={onRemoveBot}
          title="Mời Bot rời bàn"
          className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[#3F1515] border border-[#EF4444]/50 text-[#FECACA] flex items-center justify-center hover:bg-[#5B1C1C] cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      )}

      {/* Avatar + Name + Chips */}
      <div className={position === 'top' ? 'flex items-center gap-2.5' : 'flex flex-col items-center gap-1'}>
        <div className="relative">
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-[#140E08]"
            style={{ backgroundColor: player.avatarColor }}
          >
            {player.isBot ? <Bot className="w-4 h-4" /> : player.name.slice(0, 1).toUpperCase()}
          </div>
          {isActiveTurn && (
            <span className="absolute -bottom-1 -right-1 px-1 rounded bg-[#EAB308] text-[#140E08] font-mono-num text-[10px] font-bold">
              {turnRemainingSec}s
            </span>
          )}
        </div>

        <div className="min-w-0">
          <div className="text-xs font-semibold text-[#FCFBF7] truncate max-w-[78px] sm:max-w-[120px]">
            {player.name}
          </div>
          <div className="font-mono-num text-[11px] text-[#EAB308]">
            {formatChips(player.chips)}
          </div>
        </div>
      </div>

      {/* Card Back Count + Status */}
      <div className="flex items-center gap-1.5">
        {player.cardCount > 0 && (
          <div className="relative flex items-center">
            <PlayingCardBack size="xs" />
            <span
              className={`ml-1.5 font-mono-num text-xs font-bold ${
                oneCardAlert ? 'text-[#F87171]' : 'text-[#FCFBF7]'
              }`}
            >
              {player.cardCount}
            </span>
          </div>
        )}
      </div>

      {/* Explicit non-hue status text */}
      {(isBaoSam || oneCardAlert || player.hasPassed || !player.isConnected) && (
        <div className="text-[10px] font-bold tracking-wide">
          {isBaoSam && <span className="text-[#F87171]">BÁO SÂM</span>}
          {!isBaoSam && oneCardAlert && <span className="text-[#FBBF24]">BÁO 1 LÁ!</span>}
          {!isBaoSam && !oneCardAlert && player.hasPassed && (
            <span className="text-[#9C9484]">Bỏ lượt</span>
          )}
          {!player.isConnected && !player.isBot && (
            <span className="text-[#F87171]">Mất kết nối</span>
          )}
        </div>
      )}
    </div>
  );
};
