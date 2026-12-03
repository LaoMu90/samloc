import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  History,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { cardDisplayLabel } from '../shared/samEngine';
import type { MatchRecord } from '../shared/types';
import { verifyProvablyFairHash } from '../utils/fairVerify';
import { formatDateTime, formatExactChips, formatTime } from '../utils/format';
import { PlayingCard } from './PlayingCard';

interface HistoryModalProps {
  matches: MatchRecord[];
  currentRoomId?: string;
  onRefresh: (roomId?: string) => void;
  onClose: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  matches,
  currentRoomId,
  onRefresh,
  onClose,
}) => {
  const [filterRoomOnly, setFilterRoomOnly] = useState(Boolean(currentRoomId));
  const [selectedMatch, setSelectedMatch] = useState<MatchRecord | null>(null);
  const [verifyResult, setVerifyResult] = useState<{
    matchId: string;
    verified: boolean;
    computedHash: string;
  } | null>(null);

  const visibleMatches =
    filterRoomOnly && currentRoomId
      ? matches.filter((m) => m.roomId === currentRoomId)
      : matches;

  const handleToggleFilter = (roomOnly: boolean) => {
    setFilterRoomOnly(roomOnly);
    setSelectedMatch(null);
    onRefresh(roomOnly ? currentRoomId : undefined);
  };

  const handleVerify = async (match: MatchRecord) => {
    const res = await verifyProvablyFairHash(match.commitHash, match.serverSeed, match.deckOrder);
    setVerifyResult({
      matchId: match.matchId,
      verified: res.verified,
      computedHash: res.computedHash,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[90dvh] flex flex-col rounded-2xl bg-[#16110E] border border-[#D4AF37]/30 overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="shrink-0 px-5 sm:px-6 py-4 bg-[#1E1612] border-b border-[#D4AF37]/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <History className="w-5 h-5 text-[#EAB308] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#FCFBF7] truncate">
                Lịch Sử Ván Cược & Kiểm Chứng Minh Bạch
              </h2>
              <p className="text-xs text-[#A9A292] truncate">
                Xem lại từng lá bài chia ban đầu, nhật ký từng lượt đánh và đối chiếu mã SHA-256
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onRefresh(filterRoomOnly ? currentRoomId : undefined)}
              aria-label="Làm mới lịch sử"
              className="h-9 w-9 rounded-lg bg-[#2A201B] hover:bg-[#382B24] border border-[#D4AF37]/20 flex items-center justify-center text-[#E5DEC9] cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="h-9 w-9 rounded-lg bg-[#2A201B] hover:bg-[#382B24] border border-[#D4AF37]/20 flex items-center justify-center text-[#E5DEC9] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Bar when inside a room */}
        {currentRoomId && !selectedMatch && (
          <div className="shrink-0 px-5 sm:px-6 py-2.5 bg-[#120E0C] border-b border-[#D4AF37]/15 flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleToggleFilter(true)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                filterRoomOnly
                  ? 'bg-[#D4AF37] text-[#140E08]'
                  : 'bg-[#231B17] text-[#C9C2B2] hover:text-white'
              }`}
            >
              Chỉ bàn hiện tại
            </button>
            <button
              type="button"
              onClick={() => handleToggleFilter(false)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                !filterRoomOnly
                  ? 'bg-[#D4AF37] text-[#140E08]'
                  : 'bg-[#231B17] text-[#C9C2B2] hover:text-white'
              }`}
            >
              Toàn bộ hệ thống
            </button>
          </div>
        )}

        {/* Body: List or Detailed Match Replay */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-4 sm:p-6">
          {!selectedMatch ? (
            visibleMatches.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <p className="text-base font-semibold text-[#E5DEC9]">Chưa có ván đấu nào được lưu</p>
                <p className="text-xs text-[#9C9484]">
                  Mọi ván Sâm Lốc sau khi kết thúc sẽ tự động lưu trọn bộ bài chia, diễn biến và mã SHA-256 tại đây.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#D4AF37]/12">
                {visibleMatches.map((m) => (
                  <button
                    key={m.matchId}
                    type="button"
                    onClick={() => {
                      setSelectedMatch(m);
                      setVerifyResult(null);
                    }}
                    className="w-full py-3.5 px-3 hover:bg-white/[0.03] rounded-xl text-left flex items-center justify-between gap-4 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-mono-num text-xs text-[#D4AF37] font-semibold">
                          {m.matchId}
                        </span>
                        <span className="text-sm font-bold text-[#FCFBF7] truncate">
                          {m.roomName} · Ván #{m.roundNumber}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#B9B1A0]">
                        <span className="text-[#34D399] font-semibold">
                          Thắng: {m.winnerName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{m.winReasonLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">Cược {formatExactChips(m.betAmount)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateTime(m.endedAt)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-xs text-[#D4AF37]">
                      <span className="hidden sm:inline">Chi tiết & SHA-256</span>
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </button>
                ))}
              </div>
            )
          ) : (
            <div className="space-y-5">
              {/* Back button */}
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedMatch(null)}
                  className="text-xs font-semibold text-[#D4AF37] hover:underline cursor-pointer"
                >
                  ← Quay lại danh sách ván cược
                </button>
                <span className="font-mono-num text-xs text-[#9C9484]">
                  {selectedMatch.matchId} · {formatDateTime(selectedMatch.endedAt)}
                </span>
              </div>

              {/* Provably Fair Verification Box */}
              <div className="rounded-xl p-4 bg-[#0B2218] border border-[#10B981]/30 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-[#34D399] font-semibold text-sm">
                    <ShieldCheck className="w-5 h-5 shrink-0" />
                    <span>Kiểm Chứng Chống Gian Lận SHA-256 (Provably Fair)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleVerify(selectedMatch)}
                    className="h-9 px-4 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#041D15] font-bold text-xs cursor-pointer whitespace-nowrap"
                  >
                    Tự Băm SHA-256 Đối Chiếu
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-1.5 text-[11px] font-mono-num text-[#B5CEC0] break-all">
                  <div>
                    <span className="text-[#7EA190]">Commit Hash (công bố đầu ván): </span>
                    {selectedMatch.commitHash}
                  </div>
                  <div>
                    <span className="text-[#7EA190]">Server Seed (mở khóa cuối ván): </span>
                    {selectedMatch.serverSeed}
                  </div>
                  <div>
                    <span className="text-[#7EA190]">Thứ tự 52 lá bài tráo CSPRNG: </span>
                    {selectedMatch.deckOrder}
                  </div>
                </div>

                {verifyResult && verifyResult.matchId === selectedMatch.matchId && (
                  <div
                    className={`rounded-lg p-3 text-xs flex items-start gap-2 ${
                      verifyResult.verified
                        ? 'bg-[#065F46]/60 text-[#D1FAE5] border border-[#34D399]/40'
                        : 'bg-[#7F1D1D]/70 text-[#FECACA] border border-[#EF4444]/50'
                    }`}
                  >
                    {verifyResult.verified ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#34D399]" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#F87171]" />
                    )}
                    <div className="break-all">
                      <strong>
                        {verifyResult.verified
                          ? 'XÁC MINH THÀNH CÔNG 100%: Bộ bài không bị can thiệp hay tráo đổi trong suốt ván đấu.'
                          : 'Cảnh báo: Mã băm không trùng khớp!'}
                      </strong>
                      <div className="font-mono-num text-[11px] opacity-85 mt-0.5">
                        SHA-256 trình duyệt tính được: {verifyResult.computedHash}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Settlement Summary */}
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[#F5E6B8]">
                  Biến Động Chip & Chi Tiết Phạt
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selectedMatch.settlements.map((s) => (
                    <div
                      key={s.playerId}
                      className="rounded-xl p-3 bg-[#1D1714] border border-[#D4AF37]/15 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#FCFBF7]">
                          {s.playerName} {s.isWinner && <span className="text-xs text-[#34D399]">(Thắng)</span>}
                        </div>
                        <div className="text-[11px] text-[#A9A292] mt-0.5">
                          {s.breakdown.join(' · ')}
                        </div>
                      </div>
                      <div
                        className={`font-mono-num text-sm font-bold shrink-0 ${
                          s.chipDelta >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'
                        }`}
                      >
                        {s.chipDelta >= 0 ? '+' : ''}
                        {formatExactChips(s.chipDelta)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Initial 10-card hands dealt */}
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[#F5E6B8]">
                  Bài Chia Ban Đầu (10 lá mỗi người)
                </h3>
                <div className="space-y-2.5">
                  {Object.entries(selectedMatch.initialHands).map(([pid, entry]) => (
                    <div
                      key={pid}
                      className="rounded-xl p-3 bg-[#1D1714] border border-[#D4AF37]/15 space-y-2"
                    >
                      <div className="text-xs font-semibold text-[#E5DEC9]">{entry.playerName}</div>
                      <div className="flex flex-wrap gap-1">
                        {entry.cards.map((c) => (
                          <PlayingCard key={c.id} card={c} size="xs" />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Turn-by-Turn Action Replay Log */}
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[#F5E6B8]">
                  Nhật Ký Từng Lượt Đánh ({selectedMatch.actions.length} lượt)
                </h3>
                <div className="rounded-xl bg-[#120E0C] border border-[#D4AF37]/15 divide-y divide-[#D4AF37]/10 max-h-64 overflow-y-auto custom-scroll">
                  {selectedMatch.actions.map((act) => (
                    <div
                      key={act.seq}
                      className="px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-[#8F897B]">#{act.seq}</span>
                        <span className="font-semibold text-[#FCFBF7]">{act.playerName}</span>
                        <span
                          className={
                            act.action === 'CHAT_HEO' || act.action === 'BAO_SAM' || act.action === 'AN_TRANG'
                              ? 'text-[#F87171] font-bold'
                              : act.action === 'PASS' || act.action === 'AUTO_PASS'
                              ? 'text-[#9C9484]'
                              : 'text-[#EAB308]'
                          }
                        >
                          {act.action === 'PLAY' && `Đánh ${act.comboLabel ?? ''}`}
                          {act.action === 'CHAT_HEO' && `CHẶT! ${act.note ?? act.comboLabel}`}
                          {act.action === 'PASS' && 'Bỏ lượt'}
                          {act.action === 'AUTO_PASS' && 'Hết giờ (Tự bỏ lượt)'}
                          {act.action === 'BAO_SAM' && 'BÁO SÂM!'}
                          {act.action === 'SKIP_SAM' && 'Không báo Sâm'}
                          {act.action === 'AN_TRANG' && act.comboLabel}
                        </span>
                        {act.cards && act.cards.length > 0 && (
                          <span className="font-mono-num text-[#D6CFC0]">
                            [{act.cards.map(cardDisplayLabel).join(' ')}]
                          </span>
                        )}
                      </div>
                      <span className="font-mono-num text-[11px] text-[#7D7567]">
                        {formatTime(act.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
