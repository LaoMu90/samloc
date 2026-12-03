import React, { useState } from 'react';
import {
  BookOpen,
  Coins,
  Eye,
  EyeOff,
  History,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { RoomSummary } from '../shared/types';
import { formatChips } from '../utils/format';

interface LobbyViewProps {
  playerName: string;
  rooms: RoomSummary[];
  errorBanner: string | null;
  muted: boolean;
  onClearError: () => void;
  onToggleMute: () => void;
  onRefreshRooms: () => void;
  onCreateRoom: (payload: {
    name: string;
    password?: string;
    betAmount: number;
    startingChips: number;
    maxPlayers: number;
  }) => void;
  onJoinRoom: (roomId: string, password?: string) => void;
  onOpenLeaderboard: () => void;
  onOpenHistory: () => void;
  onOpenRules: () => void;
  onLogout: () => void;
}

const BET_PRESETS = [1000, 5000, 10000, 50000, 100000];
const STARTING_CHIP_PRESETS = [50000, 100000, 500000, 1000000, 5000000];

export const LobbyView: React.FC<LobbyViewProps> = ({
  playerName,
  rooms,
  errorBanner,
  muted,
  onClearError,
  onToggleMute,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onOpenLeaderboard,
  onOpenHistory,
  onOpenRules,
  onLogout,
}) => {
  const [mobileTab, setMobileTab] = useState<'rooms' | 'create'>('rooms');

  // Create room form state
  const [roomName, setRoomName] = useState(`Bàn Sâm của ${playerName}`);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [betAmount, setBetAmount] = useState(5000);
  const [startingChips, setStartingChips] = useState(100000);
  const [maxPlayers, setMaxPlayers] = useState(4);

  // Join password modal state
  const [passwordPromptRoom, setPasswordPromptRoom] = useState<RoomSummary | null>(null);
  const [joinPassword, setJoinPassword] = useState('');

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onClearError();
    onCreateRoom({
      name: roomName.trim() || `Bàn Sâm của ${playerName}`,
      password: password.trim() || undefined,
      betAmount,
      startingChips,
      maxPlayers,
    });
  };

  const handleRoomClick = (room: RoomSummary) => {
    onClearError();
    if (room.hasPassword) {
      setPasswordPromptRoom(room);
      setJoinPassword('');
    } else {
      onJoinRoom(room.id);
    }
  };

  const handleConfirmJoinPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordPromptRoom) return;
    onJoinRoom(passwordPromptRoom.id, joinPassword);
    setPasswordPromptRoom(null);
  };

  return (
    <div className="h-dvh w-full flex flex-col bg-[#082217] text-[#F5F1E6] overflow-hidden">
      {/* Compact Salon Header (3-zone structure) */}
      <header className="shrink-0 safe-top bg-[#140F0D] border-b border-[#D4AF37]/20 px-4 sm:px-8 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display text-lg sm:text-xl font-bold text-[#F5E6B8] whitespace-nowrap shrink-0">
            Sâm Lốc Hoàng Gia
          </span>
          <span className="hidden md:inline text-xs text-[#9C9484] truncate">
            Xin chào, <strong className="text-[#FCFBF7] font-semibold">{playerName}</strong>
          </span>
        </div>

        <nav className="hidden lg:flex items-center gap-6 text-sm text-[#D6CFC0]">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="inline-flex items-center gap-1.5 hover:text-[#EAB308] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trophy className="w-4 h-4 text-[#D4AF37]" />
            <span>Bảng Xếp Hạng</span>
          </button>
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 hover:text-[#EAB308] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <History className="w-4 h-4 text-[#D4AF37]" />
            <span>Lịch Sử Ván Cược</span>
          </button>
          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex items-center gap-1.5 hover:text-[#EAB308] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-4 h-4 text-[#D4AF37]" />
            <span>Luật & Chống Gian Lận</span>
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            aria-label="Bảng xếp hạng"
            className="lg:hidden h-10 w-10 rounded-lg border border-[#D4AF37]/20 bg-[#1E1714] flex items-center justify-center text-[#D4AF37] cursor-pointer"
          >
            <Trophy className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenHistory}
            aria-label="Lịch sử ván cược"
            className="lg:hidden h-10 w-10 rounded-lg border border-[#D4AF37]/20 bg-[#1E1714] flex items-center justify-center text-[#D4AF37] cursor-pointer"
          >
            <History className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className="h-10 w-10 rounded-lg border border-[#D4AF37]/20 bg-[#1E1714] hover:bg-[#2A201C] flex items-center justify-center text-[#E5DEC9] cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="h-10 px-3 rounded-lg border border-[#D4AF37]/20 bg-[#1E1714] hover:bg-[#2A201C] text-xs font-medium text-[#E5DEC9] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Đổi tên</span>
          </button>
        </div>
      </header>

      {/* Error alert strip if present */}
      {errorBanner && (
        <div className="shrink-0 bg-[#450A0A] border-b border-[#DC2626]/50 px-4 sm:px-8 py-2.5 flex items-center justify-between gap-3 text-sm text-[#FECACA]">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={onClearError}
            aria-label="Đóng thông báo"
            className="p-1 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Mobile Tab Switcher (Rooms / Create Room) */}
      <div className="lg:hidden shrink-0 px-4 pt-3 pb-1">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#140F0D] border border-[#D4AF37]/20">
          <button
            type="button"
            onClick={() => setMobileTab('rooms')}
            className={`h-10 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
              mobileTab === 'rooms'
                ? 'bg-[#D4AF37] text-[#140E08]'
                : 'text-[#C9C2B2] hover:text-white'
            }`}
          >
            Bàn Đang Mở ({rooms.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('create')}
            className={`h-10 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
              mobileTab === 'create'
                ? 'bg-[#D4AF37] text-[#140E08]'
                : 'text-[#C9C2B2] hover:text-white'
            }`}
          >
            Tạo Bàn Mới
          </button>
        </div>
      </div>

      {/* Main Content Grid */}
      <main className="flex-1 min-h-0 overflow-y-auto custom-scroll px-4 sm:px-8 py-4 sm:py-6 safe-bottom">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Active Multiplayer Rooms List */}
          <section
            className={`lg:col-span-7 bg-[#140F0D]/90 border border-[#D4AF37]/20 rounded-2xl p-5 sm:p-6 ${
              mobileTab === 'rooms' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#D4AF37]/15">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#FCFBF7]">
                  Sảnh Bàn Chơi Trực Tuyến
                </h2>
                <p className="text-xs text-[#A9A292] mt-0.5">
                  Chọn bàn có sẵn để tham gia ngay cùng người chơi khác
                </p>
              </div>
              <button
                type="button"
                onClick={onRefreshRooms}
                className="h-10 px-3.5 rounded-lg border border-[#D4AF37]/25 bg-[#1E1714] hover:bg-[#2A201C] text-xs font-medium text-[#E8DFC8] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Làm mới</span>
              </button>
            </div>

            {rooms.length === 0 ? (
              <div className="py-14 text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-full bg-[#0B3B28]/60 border border-[#D4AF37]/25 flex items-center justify-center text-[#D4AF37]">
                  <Users className="w-5 h-5" />
                </div>
                <p className="text-base font-medium text-[#E5DEC9]">
                  Chưa có bàn chơi nào đang mở
                </p>
                <p className="text-sm text-[#9C9484] max-w-sm mx-auto">
                  Hãy tạo bàn Sâm Lốc mới ngay bên cạnh, đặt mức cược và số chip khởi đầu, sau đó mời bạn bè vào chơi hoặc thêm Bot luyện tập!
                </p>
                <button
                  type="button"
                  onClick={() => setMobileTab('create')}
                  className="lg:hidden mt-2 h-11 px-5 rounded-xl bg-[#D4AF37] text-[#140E08] font-bold text-sm cursor-pointer"
                >
                  Tạo Bàn Ngay
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#D4AF37]/12 mt-2">
                {rooms.map((room) => {
                  const isWaiting = room.phase === 'WAITING' || room.phase === 'ROUND_SUMMARY';
                  return (
                    <div
                      key={room.id}
                      className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          {room.hasPassword && (
                            <Lock
                              className="w-3.5 h-3.5 text-[#D4AF37] shrink-0"
                              aria-label="Phòng có mật khẩu"
                            />
                          )}
                          <h3 className="text-base font-semibold text-[#FCFBF7] truncate">
                            {room.name}
                          </h3>
                          <span className="font-mono-num text-xs text-[#9C9484] shrink-0">
                            {room.id}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#B9B1A0]">
                          <span>Chủ bàn: {room.hostName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num text-[#EAB308]">
                            Cược {formatChips(room.betAmount)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            Chip đầu {formatChips(room.startingChips)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {room.playerCount}/{room.maxPlayers} người
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={isWaiting ? 'text-[#34D399]' : 'text-[#FBBF24]'}>
                            {isWaiting ? 'Đang chờ' : `Đang chơi ván #${room.roundNumber}`}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRoomClick(room)}
                        disabled={!isWaiting}
                        className="h-11 px-5 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4A] disabled:bg-[#2B241E] disabled:text-[#7D7567] text-[#140E08] font-bold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {isWaiting ? (room.hasPassword ? 'Nhập Mật Khẩu' : 'Vào Bàn') : 'Đang Đấu'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right Column: Create Custom Room Panel */}
          <section
            className={`lg:col-span-5 bg-[#140F0D]/90 border border-[#D4AF37]/20 rounded-2xl p-5 sm:p-6 ${
              mobileTab === 'create' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="pb-4 border-b border-[#D4AF37]/15">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#FCFBF7]">
                Tạo Bàn Chơi Mới
              </h2>
              <p className="text-xs text-[#A9A292] mt-0.5">
                Chủ phòng quyết định mức cược, số chip ban đầu và mật khẩu bảo mật
              </p>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4 mt-4">
              {/* Room Name */}
              <div>
                <label htmlFor="room-name" className="block text-xs font-medium text-[#C9C2B2] mb-1.5">
                  Tên phòng
                </label>
                <input
                  id="room-name"
                  type="text"
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  maxLength={36}
                  required
                  className="w-full h-11 px-3.5 rounded-xl bg-[#0D1A14] border border-[#D4AF37]/25 text-sm text-[#FCFBF7] focus:outline-none focus:border-[#EAB308]"
                />
              </div>

              {/* Password (Optional) */}
              <div>
                <label htmlFor="room-pass" className="block text-xs font-medium text-[#C9C2B2] mb-1.5">
                  Mật khẩu phòng (để trống nếu công khai)
                </label>
                <div className="relative">
                  <input
                    id="room-pass"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu bảo mật..."
                    maxLength={32}
                    className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-[#0D1A14] border border-[#D4AF37]/25 text-sm text-[#FCFBF7] placeholder:text-[#787266] focus:outline-none focus:border-[#EAB308]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 flex items-center justify-center text-[#A9A292] hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Bet Amount */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="room-bet" className="text-xs font-medium text-[#C9C2B2]">
                    Mức cược mỗi lá (Chip)
                  </label>
                  <span className="font-mono-num text-xs text-[#EAB308]">
                    {betAmount.toLocaleString('vi-VN')} chip
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5 mb-2">
                  {BET_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setBetAmount(preset);
                        if (startingChips < preset * 10) {
                          setStartingChips(preset * 20);
                        }
                      }}
                      className={`h-9 rounded-lg text-xs font-mono-num font-semibold border transition-colors cursor-pointer ${
                        betAmount === preset
                          ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F5E6B8]'
                          : 'bg-[#1C1613] border-[#D4AF37]/15 text-[#B9B1A0] hover:border-[#D4AF37]/40'
                      }`}
                    >
                      {formatChips(preset)}
                    </button>
                  ))}
                </div>
                <input
                  id="room-bet"
                  type="number"
                  min={100}
                  max={10000000}
                  step={100}
                  value={betAmount}
                  onChange={(e) => setBetAmount(Math.max(100, Number(e.target.value) || 100))}
                  className="w-full h-10 px-3.5 rounded-xl bg-[#0D1A14] border border-[#D4AF37]/25 font-mono-num text-sm text-[#FCFBF7] focus:outline-none focus:border-[#EAB308]"
                />
              </div>

              {/* Starting Chips set by Host */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="room-chips" className="text-xs font-medium text-[#C9C2B2] inline-flex items-center gap-1">
                    <Coins className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Số chip ban đầu mỗi người chơi</span>
                  </label>
                  <span className="font-mono-num text-xs text-[#34D399]">
                    {startingChips.toLocaleString('vi-VN')} chip
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5 mb-2">
                  {STARTING_CHIP_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setStartingChips(preset)}
                      className={`h-9 rounded-lg text-xs font-mono-num font-semibold border transition-colors cursor-pointer ${
                        startingChips === preset
                          ? 'bg-[#0F5132]/60 border-[#34D399] text-[#ECFDF5]'
                          : 'bg-[#1C1613] border-[#D4AF37]/15 text-[#B9B1A0] hover:border-[#D4AF37]/40'
                      }`}
                    >
                      {formatChips(preset)}
                    </button>
                  ))}
                </div>
                <input
                  id="room-chips"
                  type="number"
                  min={betAmount * 5}
                  max={1000000000}
                  step={1000}
                  value={startingChips}
                  onChange={(e) => setStartingChips(Math.max(betAmount * 5, Number(e.target.value) || betAmount * 5))}
                  className="w-full h-10 px-3.5 rounded-xl bg-[#0D1A14] border border-[#D4AF37]/25 font-mono-num text-sm text-[#FCFBF7] focus:outline-none focus:border-[#EAB308]"
                />
                <p className="text-[11px] text-[#8F897B] mt-1">
                  Khi hết chip, người chơi gửi yêu cầu và bạn (chủ phòng) duyệt đồng ý hoặc từ chối.
                </p>
              </div>

              {/* Max Players */}
              <div>
                <span className="block text-xs font-medium text-[#C9C2B2] mb-1.5">
                  Số người chơi tối đa
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {[2, 3, 4].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setMaxPlayers(count)}
                      className={`h-10 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                        maxPlayers === count
                          ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#FCFBF7]'
                          : 'bg-[#1C1613] border-[#D4AF37]/15 text-[#B9B1A0] hover:border-[#D4AF37]/40'
                      }`}
                    >
                      {count} người
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full h-12 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4A] text-[#140E08] font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(212,175,55,0.25)] transition-all active:scale-[0.99] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo Bàn & Vào Chơi Ngay</span>
              </button>

              <div className="flex items-center gap-2 pt-1 text-[11px] text-[#9C9484]">
                <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
                <span>Mật khẩu mã hóa scrypt · Bộ bài tráo CSPRNG có cam kết SHA-256 minh bạch</span>
              </div>
            </form>
          </section>
        </div>
      </main>

      {/* Password Prompt Modal */}
      {passwordPromptRoom && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#181210] border border-[#D4AF37]/30 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#D4AF37]" />
                <h3 className="font-display text-lg font-bold text-[#FCFBF7]">
                  Phòng Có Mật Khẩu
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPasswordPromptRoom(null)}
                className="p-1 text-[#9C9484] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#C9C2B2]">
              Nhập mật khẩu để tham gia <strong className="text-white">{passwordPromptRoom.name}</strong>.
            </p>
            <form onSubmit={handleConfirmJoinPassword} className="space-y-3">
              <input
                type="password"
                value={joinPassword}
                onChange={(e) => setJoinPassword(e.target.value)}
                placeholder="Mật khẩu phòng..."
                autoFocus
                required
                className="w-full h-11 px-3.5 rounded-xl bg-[#0D1A14] border border-[#D4AF37]/30 text-sm text-white focus:outline-none focus:border-[#EAB308]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPasswordPromptRoom(null)}
                  className="h-10 px-4 rounded-xl bg-[#261E1A] text-sm text-[#D6CFC0] hover:text-white cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4A] text-[#140E08] font-bold text-sm cursor-pointer"
                >
                  Vào Bàn
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
