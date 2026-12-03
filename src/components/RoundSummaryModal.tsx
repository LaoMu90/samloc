import React, { useEffect, useState } from 'react';
import { CheckCircle2, Coins, History, Play, ShieldCheck, Trophy } from 'lucide-react';
import type { RoomStateForClient } from '../shared/types';
import { verifyProvablyFairHash } from '../utils/fairVerify';
import { formatExactChips, shortenHash } from '../utils/format';
import { soundEngine } from '../utils/soundEngine';
import { PlayingCard } from './PlayingCard';

interface RoundSummaryModalProps {
  room: RoomStateForClient;
  onStartNextRound: () => void;
  onOpenChipModal: () => void;
  onOpenHistory: () => void;
}

export const RoundSummaryModal: React.FC<RoundSummaryModalProps> = ({
  room,
  onStartNextRound,
  onOpenChipModal,
  onOpenHistory,
}) => {
  const result = room.lastRoundResult;
  const [verifyState, setVerifyState] = useState<'idle' | 'verified' | 'mismatch'>('idle');

  const isHost = room.hostId === room.myPlayerId;
  const me = room.players.find((p) => p.id === room.myPlayerId);
  const amIBroke = me ? me.chips < room.betAmount : false;
  const anyHumanBroke = room.players.some((p) => !p.isBot && p.chips < room.betAmount);

  useEffect(() => {
    if (!result) return;
    if (result.winnerId === room.myPlayerId) {
      soundEngine.playWinFanfare();
    }
    setVerifyState('idle');
  }, [result, room.myPlayerId]);

  if (!result) return null;

  const handleVerifyNow = async () => {
    const check = await verifyProvablyFairHash(
      result.commitHash,
      result.serverSeed,
      result.deckOrder
    );
    setVerifyState(check.verified ? 'verified' : 'mismatch');
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl bg-[#16110E] border border-[#D4AF37]/35 shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-5 sm:px-6 py-4 bg-[#1E1612] border-b border-[#D4AF37]/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#EAB308] shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#FCFBF7] truncate">
                Kết Quả Ván #{result.roundNumber} — {result.winnerName} Thắng
              </h2>
              <p className="text-xs text-[#D4AF37] truncate">{result.winReasonLabel}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenHistory}
            className="h-9 px-3 rounded-lg bg-[#2A201B] hover:bg-[#382B24] border border-[#D4AF37]/20 text-xs text-[#E5DEC9] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <History className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Xem Nhật Ký</span>
          </button>
        </div>

        {/* Settlements List */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-4 sm:p-6 space-y-3">
          {result.settlements.map((s) => (
            <div
              key={s.playerId}
              className={`rounded-xl p-3.5 sm:p-4 border ${
                s.isWinner
                  ? 'bg-[#0C2B1E]/85 border-[#10B981]/45'
                  : 'bg-[#1D1714] border-[#D4AF37]/15'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm sm:text-base font-bold text-[#FCFBF7] truncate">
                      {s.playerName}
                    </span>
                    <span className="text-xs text-[#A9A292]">
                      {s.isWinner ? '· Về nhất' : `· Còn ${s.remainingCards.length} lá`}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#B9B1A0] mt-0.5 space-y-0.5">
                    {s.breakdown.map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div
                    className={`font-mono-num text-base sm:text-lg font-bold ${
                      s.chipDelta > 0
                        ? 'text-[#34D399]'
                        : s.chipDelta < 0
                        ? 'text-[#F87171]'
                        : 'text-[#C9C2B2]'
                    }`}
                  >
                    {s.chipDelta > 0 ? '+' : ''}
                    {formatExactChips(s.chipDelta)}
                  </div>
                  <div className="font-mono-num text-[11px] text-[#9C9484]">
                    Còn: {formatExactChips(s.finalChips)}
                  </div>
                </div>
              </div>

              {/* Revealed Remaining Cards (Transparency) */}
              {s.remainingCards.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 mt-2.5 pt-2 border-t border-white/8">
                  {s.remainingCards.map((c) => (
                    <PlayingCard key={c.id} card={c} size="xs" />
                  ))}
                </div>
              )}
            </div>
          ))}

          {/* Provably Fair SHA-256 Verification Strip */}
          <div className="rounded-xl p-3.5 bg-[#0D1E17] border border-[#10B981]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5 text-[#34D399] font-semibold">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Chứng Chỉ Chia Bài Công Bằng SHA-256</span>
              </div>
              <p className="font-mono-num text-[11px] text-[#9EB8AA] truncate">
                Hash: {shortenHash(result.commitHash)} · Seed: {shortenHash(result.serverSeed)}
              </p>
            </div>
            <button
              type="button"
              onClick={handleVerifyNow}
              className={`h-9 px-3.5 rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                verifyState === 'verified'
                  ? 'bg-[#065F46] text-[#D1FAE5]'
                  : 'bg-[#1D3B2E] hover:bg-[#264E3D] text-[#A7F3D0]'
              }`}
            >
              {verifyState === 'verified' ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Khớp 100% SHA-256</span>
                </>
              ) : (
                <span>Kiểm Chứng Ngay</span>
              )}
            </button>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="shrink-0 px-5 sm:px-6 py-4 bg-[#1E1612] border-t border-[#D4AF37]/20 flex flex-wrap items-center justify-between gap-3">
          {amIBroke ? (
            <button
              type="button"
              onClick={onOpenChipModal}
              className="h-11 px-4 rounded-xl bg-[#7C2D12] hover:bg-[#9A3412] border border-[#F59E0B]/60 text-sm font-bold text-[#FEF3C7] inline-flex items-center gap-2 cursor-pointer"
            >
              <Coins className="w-4 h-4" />
              <span>Bạn đã hết chip — Gửi yêu cầu xin chip</span>
            </button>
          ) : anyHumanBroke && isHost ? (
            <button
              type="button"
              onClick={onOpenChipModal}
              className="h-11 px-4 rounded-xl bg-[#271F1B] hover:bg-[#352A24] border border-[#D4AF37]/40 text-xs sm:text-sm font-semibold text-[#F5E6B8] inline-flex items-center gap-2 cursor-pointer"
            >
              <Coins className="w-4 h-4 text-[#EAB308]" />
              <span>Có người hết chip — Mở Quỹ Duyệt Chip</span>
            </button>
          ) : (
            <span className="text-xs text-[#A9A292]">
              {isHost ? 'Sẵn sàng chia bài cho ván kế tiếp' : 'Đang chờ chủ phòng chia ván mới...'}
            </span>
          )}

          {isHost && (
            <button
              type="button"
              onClick={onStartNextRound}
              className="h-11 px-6 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4A] text-[#140E08] font-bold text-sm inline-flex items-center gap-2 cursor-pointer whitespace-nowrap ml-auto"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Ván Tiếp Theo</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
