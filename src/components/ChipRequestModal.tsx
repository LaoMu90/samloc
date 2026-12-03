import React, { useState } from 'react';
import { Check, Coins, ScrollText, Send, X } from 'lucide-react';
import type { RoomStateForClient } from '../shared/types';
import { formatExactChips, formatTime } from '../utils/format';

interface ChipRequestModalProps {
  room: RoomStateForClient;
  onRequestChips: (amount: number, note?: string) => void;
  onResolveChipRequest: (requestId: string, approve: boolean) => void;
  onClose: () => void;
}

export const ChipRequestModal: React.FC<ChipRequestModalProps> = ({
  room,
  onRequestChips,
  onResolveChipRequest,
  onClose,
}) => {
  const isHost = room.hostId === room.myPlayerId;
  const me = room.players.find((p) => p.id === room.myPlayerId);
  const [tab, setTab] = useState<'requests' | 'ledger'>('requests');
  const [amount, setAmount] = useState(room.startingChips);
  const [note, setNote] = useState('Xin thêm chip để tiếp tục chơi cùng bàn');
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  const pendingRequests = room.chipRequests.filter((r) => r.status === 'PENDING');
  const resolvedRequests = room.chipRequests.filter((r) => r.status !== 'PENDING');

  const quickPresets = [
    Math.max(room.betAmount * 10, Math.floor(room.startingChips / 2)),
    room.startingChips,
    room.startingChips * 2,
  ];

  const handleSubmitRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (amount < room.betAmount) return;
    onRequestChips(amount, note.trim() || undefined);
    setSubmittedNotice(
      isHost
        ? `Đã bổ sung +${formatExactChips(amount)} chip vào quỹ của bạn và ghi vào sổ minh bạch.`
        : `Đã gửi yêu cầu xin +${formatExactChips(amount)} chip tới chủ phòng. Đang chờ duyệt!`
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-xl max-h-[88dvh] flex flex-col rounded-2xl bg-[#16110E] border border-[#D4AF37]/30 overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="shrink-0 px-5 py-4 bg-[#1E1612] border-b border-[#D4AF37]/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Coins className="w-5 h-5 text-[#EAB308]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#FCFBF7]">
                {isHost ? 'Quản Lý & Duyệt Cấp Chip Chủ Phòng' : 'Yêu Cầu Thêm Chip Từ Hệ Thống'}
              </h2>
              <p className="text-xs text-[#A9A292]">
                Số dư hiện tại:{' '}
                <strong className="font-mono-num text-[#EAB308]">
                  {formatExactChips(me?.chips ?? 0)} chip
                </strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="h-9 w-9 rounded-lg bg-[#2A201B] hover:bg-[#382B24] border border-[#D4AF37]/20 flex items-center justify-center text-[#E5DEC9] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="shrink-0 px-5 pt-3 pb-2 bg-[#130E0C] border-b border-[#D4AF37]/15 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`h-9 px-3.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'requests'
                ? 'bg-[#D4AF37] text-[#140E08]'
                : 'bg-[#231B17] text-[#C9C2B2] hover:text-white'
            }`}
          >
            {isHost ? `Yêu Cầu Chờ Duyệt (${pendingRequests.length})` : 'Gửi Yêu Cầu Chip'}
          </button>
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'ledger'
                ? 'bg-[#D4AF37] text-[#140E08]'
                : 'bg-[#231B17] text-[#C9C2B2] hover:text-white'
            }`}
          >
            <ScrollText className="w-3.5 h-3.5" />
            <span>Sổ Cấp Chip Minh Bạch ({room.chipTransactions.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-5 space-y-5">
          {tab === 'requests' ? (
            <>
              {/* Host Approval Queue */}
              {isHost && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold text-[#F5E6B8] tracking-wide">
                    Yêu cầu xin thêm chip đang chờ bạn quyết định
                  </h3>
                  {pendingRequests.length === 0 ? (
                    <p className="text-xs text-[#9C9484] rounded-xl bg-[#1D1714] border border-[#D4AF37]/12 p-3.5">
                      Hiện không có người chơi nào đang chờ duyệt chip.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {pendingRequests.map((req) => (
                        <div
                          key={req.id}
                          className="rounded-xl p-3.5 bg-[#241B14] border border-[#D4AF37]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-sm font-bold text-[#FCFBF7]">
                              {req.playerName}{' '}
                              <span className="font-mono-num text-[#EAB308]">
                                +{formatExactChips(req.requestedAmount)} chip
                              </span>
                            </div>
                            <p className="text-xs text-[#C9C2B2]">“{req.note}”</p>
                            <p className="text-[11px] text-[#8F897B] font-mono-num">
                              Số dư lúc gửi: {formatExactChips(req.currentChips)} · {formatTime(req.createdAt)}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onResolveChipRequest(req.id, false)}
                              className="h-9 px-3.5 rounded-lg bg-[#3F1515] hover:bg-[#5B1C1C] border border-[#DC2626]/40 text-xs font-semibold text-[#FECACA] cursor-pointer"
                            >
                              Từ chối
                            </button>
                            <button
                              type="button"
                              onClick={() => onResolveChipRequest(req.id, true)}
                              className="h-9 px-4 rounded-lg bg-[#10B981] hover:bg-[#059669] text-xs font-bold text-[#041D15] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Đồng ý</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Request Chip Form (For players or Host self-refill) */}
              <form
                onSubmit={handleSubmitRequest}
                className="rounded-xl p-4 bg-[#1B1512] border border-[#D4AF37]/20 space-y-3.5"
              >
                <div>
                  <h3 className="text-sm font-bold text-[#FCFBF7]">
                    {isHost ? 'Bổ sung chip cho bản thân (Chủ phòng)' : 'Gửi yêu cầu xin thêm chip tới Chủ phòng'}
                  </h3>
                  <p className="text-xs text-[#A9A292] mt-0.5">
                    {isHost
                      ? 'Mọi lần bổ sung chip đều được ghi nhận công khai vào sổ giao dịch của bàn.'
                      : 'Khi hết tiền hoặc sắp hết chip, hãy chọn số lượng cần thêm để chủ phòng duyệt đồng ý.'}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {quickPresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmount(preset)}
                      className={`h-9 rounded-lg font-mono-num text-xs font-semibold border cursor-pointer ${
                        amount === preset
                          ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F5E6B8]'
                          : 'bg-[#120E0C] border-[#D4AF37]/15 text-[#B9B1A0]'
                      }`}
                    >
                      +{formatExactChips(preset)}
                    </button>
                  ))}
                </div>

                <div>
                  <label htmlFor="chip-req-amount" className="block text-xs text-[#C9C2B2] mb-1">
                    Số chip muốn thêm
                  </label>
                  <input
                    id="chip-req-amount"
                    type="number"
                    min={room.betAmount}
                    max={room.startingChips * 10}
                    step={room.betAmount}
                    value={amount}
                    onChange={(e) => setAmount(Math.max(room.betAmount, Number(e.target.value) || room.betAmount))}
                    className="w-full h-10 px-3 rounded-lg bg-[#0D1A14] border border-[#D4AF37]/25 font-mono-num text-sm text-white focus:outline-none focus:border-[#EAB308]"
                  />
                </div>

                <div>
                  <label htmlFor="chip-req-note" className="block text-xs text-[#C9C2B2] mb-1">
                    Lời nhắn cho chủ phòng
                  </label>
                  <input
                    id="chip-req-note"
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={80}
                    className="w-full h-10 px-3 rounded-lg bg-[#0D1A14] border border-[#D4AF37]/25 text-sm text-white focus:outline-none focus:border-[#EAB308]"
                  />
                </div>

                {submittedNotice && (
                  <p className="text-xs text-[#34D399] bg-[#0B2218] border border-[#10B981]/30 rounded-lg px-3 py-2">
                    {submittedNotice}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full h-11 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4A] text-[#140E08] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>{isHost ? 'Cấp Thêm Chip & Ghi Sổ' : 'Gửi Yêu Cầu Cho Chủ Phòng'}</span>
                </button>
              </form>

              {/* Recent Request Decisions */}
              {resolvedRequests.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#A9A292]">Yêu cầu đã xử lý gần đây</h3>
                  <div className="divide-y divide-[#D4AF37]/10 rounded-xl bg-[#130E0C] border border-[#D4AF37]/12">
                    {resolvedRequests.slice(0, 8).map((r) => (
                      <div key={r.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-semibold text-[#FCFBF7]">{r.playerName}</span>{' '}
                          <span className="font-mono-num text-[#EAB308]">
                            +{formatExactChips(r.requestedAmount)}
                          </span>
                        </div>
                        <span
                          className={
                            r.status === 'APPROVED'
                              ? 'text-[#34D399] font-semibold'
                              : 'text-[#F87171] font-semibold'
                          }
                        >
                          {r.status === 'APPROVED' ? 'Đã đồng ý' : 'Đã từ chối'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-2">
              {room.chipTransactions.length === 0 ? (
                <p className="text-xs text-[#9C9484] text-center py-8">Chưa có giao dịch cấp chip nào.</p>
              ) : (
                <div className="divide-y divide-[#D4AF37]/12 rounded-xl bg-[#130E0C] border border-[#D4AF37]/15">
                  {room.chipTransactions.map((tx) => (
                    <div key={tx.id} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-semibold text-[#FCFBF7]">
                          {tx.playerName} · <span className="text-[#A9A292] font-normal">{tx.reason}</span>
                        </div>
                        <div className="text-[11px] text-[#8F897B]">
                          Duyệt bởi: {tx.approvedBy} · {formatTime(tx.createdAt)}
                        </div>
                      </div>
                      <span className="font-mono-num font-bold text-[#34D399] shrink-0">
                        +{formatExactChips(tx.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
