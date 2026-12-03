import React from 'react';
import { Flame, RefreshCw, Trophy, X } from 'lucide-react';
import type { LeaderboardEntry } from '../shared/types';
import { formatChips, formatDateTime } from '../utils/format';

interface LeaderboardModalProps {
  entries: LeaderboardEntry[];
  currentPlayerName?: string;
  onRefresh: () => void;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  entries,
  currentPlayerName,
  onRefresh,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-3xl max-h-[88dvh] flex flex-col rounded-2xl bg-[#16110E] border border-[#D4AF37]/30 overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="shrink-0 px-5 sm:px-6 py-4 bg-[#1E1612] border-b border-[#D4AF37]/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Trophy className="w-5 h-5 text-[#EAB308]" />
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#FCFBF7]">
                Bảng Xếp Hạng Cao Thủ Sâm Lốc
              </h2>
              <p className="text-xs text-[#A9A292]">
                Xếp hạng theo tổng số ván thắng hợp lệ đã xác thực chống gian lận
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Làm mới bảng xếp hạng"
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

        {/* Table Body */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-4 sm:p-6">
          {entries.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <p className="text-base font-semibold text-[#E5DEC9]">Chưa có dữ liệu xếp hạng</p>
              <p className="text-xs text-[#9C9484]">
                Hoàn thành ván đấu đầu tiên để ghi danh lên bảng vàng Sâm Lốc Hoàng Gia!
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D4AF37]/20 text-[11px] font-semibold text-[#A9A292]">
                    <th className="py-2.5 pr-3">Hạng</th>
                    <th className="py-2.5 px-3">Người chơi</th>
                    <th className="py-2.5 px-3 text-right text-[#EAB308]">Số Ván Thắng</th>
                    <th className="py-2.5 px-3 text-right">Tổng Ván</th>
                    <th className="py-2.5 px-3 text-right">Tỷ Lệ</th>
                    <th className="py-2.5 px-3 text-right hidden sm:table-cell">Báo Sâm</th>
                    <th className="py-2.5 px-3 text-right hidden md:table-cell">Chuỗi Cao Nhất</th>
                    <th className="py-2.5 pl-3 text-right hidden md:table-cell">Lãi/Lỗ Chip</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D4AF37]/10 text-sm">
                  {entries.map((entry, idx) => {
                    const rank = idx + 1;
                    const winRate =
                      entry.gamesPlayed > 0
                        ? Math.round((entry.wins / entry.gamesPlayed) * 100)
                        : 0;
                    const isMe =
                      currentPlayerName &&
                      entry.playerName.toLowerCase() === currentPlayerName.toLowerCase();

                    return (
                      <tr
                        key={entry.playerKey}
                        className={isMe ? 'bg-[#0C2B1E]/60' : 'hover:bg-white/[0.02]'}
                      >
                        <td className="py-3 pr-3 font-mono-num font-bold">
                          <span
                            className={
                              rank === 1
                                ? 'text-[#FACC15]'
                                : rank === 2
                                ? 'text-[#E2E8F0]'
                                : rank === 3
                                ? 'text-[#F59E0B]'
                                : 'text-[#8F897B]'
                            }
                          >
                            #{rank}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#FCFBF7] flex items-center gap-1.5">
                            <span>{entry.playerName}</span>
                            {isMe && <span className="text-[11px] text-[#34D399]">(Bạn)</span>}
                          </div>
                          <div className="text-[11px] text-[#8F897B]">
                            Gần nhất: {formatDateTime(entry.lastPlayedAt)}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num font-bold text-base text-[#EAB308]">
                          {entry.wins}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-[#D6CFC0]">
                          {entry.gamesPlayed}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-[#34D399]">
                          {winRate}%
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-[#F87171] hidden sm:table-cell">
                          {entry.samWins > 0 ? (
                            <span className="inline-flex items-center gap-1">
                              <Flame className="w-3.5 h-3.5" />
                              {entry.samWins}
                            </span>
                          ) : (
                            '0'
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-[#D6CFC0] hidden md:table-cell">
                          {entry.bestStreak}
                        </td>
                        <td
                          className={`py-3 pl-3 text-right font-mono-num font-semibold hidden md:table-cell ${
                            entry.totalNetChips >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'
                          }`}
                        >
                          {entry.totalNetChips >= 0 ? '+' : ''}
                          {formatChips(entry.totalNetChips)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
