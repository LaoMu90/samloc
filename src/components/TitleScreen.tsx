import React, { useEffect, useState } from 'react';
import { BookOpen, History, ShieldCheck, Trophy, Volume2, VolumeX } from 'lucide-react';

const HERO_BACKDROP = '/src/assets/images/sam_loc_hero_backdrop_1796272980961.jpg';

interface TitleScreenProps {
  connected: boolean;
  errorBanner: string | null;
  muted: boolean;
  onToggleMute: () => void;
  onEnterLobby: (playerName: string) => void;
  onOpenLeaderboard: () => void;
  onOpenHistory: () => void;
  onOpenRules: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  connected,
  errorBanner,
  muted,
  onToggleMute,
  onEnterLobby,
  onOpenLeaderboard,
  onOpenHistory,
  onOpenRules,
}) => {
  const [name, setName] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (cleaned.length < 2) return;
    onEnterLobby(cleaned);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && document.activeElement?.tagName !== 'INPUT' && name.trim().length >= 2) {
        onEnterLobby(name.trim());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [name, onEnterLobby]);

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#071E14] text-[#F5F1E6] flex flex-col justify-between">
      {/* Full-viewport atmospheric key-art backdrop */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {!imgFailed ? (
          <img
            src={HERO_BACKDROP}
            alt="Chiếu bài Sâm Lốc Hoàng Gia"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center animate-ken-burns"
          />
        ) : (
          <div className="w-full h-full bg-[radial-gradient(ellipse_at_70%_50%,#0F4C33_0%,#071E14_65%,#04120C_100%)]" />
        )}
        {/* Measured scrim ensuring >= 4.5:1 WCAG AA contrast on left/center */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#05140E]/95 via-[#061A12]/78 to-[#05140E]/35" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#04110B]/92 via-transparent to-[#04110B]/60" />
      </div>

      {/* Minimal top-right utility controls */}
      <div className="relative z-10 flex items-center justify-between px-5 sm:px-10 pt-4 safe-top">
        <div className="flex items-center gap-2 text-xs text-[#D4AF37]/85 tracking-wide">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span className="whitespace-nowrap">Chia bài công bằng SHA-256 · Đa nền tảng</span>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          className="h-10 w-10 rounded-lg border border-[#D4AF37]/25 bg-[#120E0C]/70 hover:bg-[#1E1714] flex items-center justify-center text-[#E8DFC8] transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Main Left-Aligned Game Lockup & Entry CTA */}
      <main className="relative z-10 flex-1 flex items-center px-5 sm:px-12 lg:px-20">
        <div className="w-full max-w-lg space-y-6">
          {/* Bespoke inline SVG crest & title lockup */}
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <svg
                width="44"
                height="44"
                viewBox="0 0 48 48"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
                className="shrink-0"
              >
                <rect
                  x="3"
                  y="3"
                  width="42"
                  height="42"
                  rx="10"
                  fill="#1A120E"
                  stroke="#D4AF37"
                  strokeWidth="1.5"
                />
                <path
                  d="M24 9L28.5 18.5L38 24L28.5 29.5L24 39L19.5 29.5L10 24L19.5 18.5L24 9Z"
                  fill="#D4AF37"
                  fillOpacity="0.18"
                  stroke="#D4AF37"
                  strokeWidth="1.4"
                />
                <path
                  d="M24 14.5C24 14.5 18.5 20.5 18.5 24.5C18.5 27.3 20.7 29 22.8 28.5C22.4 30.8 21.5 32.3 20.5 33.2H27.5C26.5 32.3 25.6 30.8 25.2 28.5C27.3 29 29.5 27.3 29.5 24.5C29.5 20.5 24 14.5 24 14.5Z"
                  fill="#EAB308"
                />
              </svg>
              <div>
                <p className="text-xs font-medium text-[#D4AF37] tracking-widest uppercase">
                  Chiếu Bài Trực Tuyến
                </p>
                <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#FCFBF7] leading-[1.08] [text-wrap:balance]">
                  Sâm Lốc Hoàng Gia
                </h1>
              </div>
            </div>

            <p className="text-sm sm:text-base text-[#D7D2C5] leading-relaxed max-w-md">
              Đấu bài Sâm Lốc trực tuyến cùng bạn bè trên iOS, Android và máy tính. Tự lập bàn
              đặt mật khẩu, cài đặt chip khởi đầu, duyệt cấp chip và kiểm chứng lịch sử ván bài minh bạch.
            </p>
          </div>

          {/* Nickname Entry & Primary CTA */}
          <form onSubmit={handleSubmit} className="space-y-3 max-w-sm">
            <div>
              <label htmlFor="player-name-input" className="block text-xs font-medium text-[#C9C2B2] mb-1.5">
                Biệt danh của bạn trên bàn
              </label>
              <input
                id="player-name-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nhập tên (VD: Hoàng Minh)..."
                maxLength={20}
                autoFocus
                className="w-full h-12 px-4 rounded-xl bg-[#130F0D]/90 border border-[#D4AF37]/30 text-[#FCFBF7] placeholder:text-[#8E8778] text-base focus:outline-none focus:border-[#EAB308] focus:ring-2 focus:ring-[#EAB308]/30 transition-colors"
              />
            </div>

            {errorBanner && (
              <p className="text-xs text-[#FCA5A5] bg-[#450A0A]/80 border border-[#DC2626]/40 rounded-lg px-3 py-2">
                {errorBanner}
              </p>
            )}

            <button
              type="submit"
              disabled={!connected || name.trim().length < 2}
              className="w-full h-12 px-6 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4A] disabled:bg-[#574C2A] disabled:text-[#A89F8A] text-[#140E08] font-bold text-base tracking-wide shadow-[0_8px_24px_rgba(212,175,55,0.28)] transition-all duration-150 active:scale-[0.99] cursor-pointer whitespace-nowrap"
            >
              {connected ? 'Vào Sảnh Chơi' : 'Đang kết nối máy chủ...'}
            </button>
          </form>

          {/* Clean unboxed secondary navigation links */}
          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-sm text-[#DDD6C7]">
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="inline-flex items-center gap-1.5 hover:text-[#EAB308] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trophy className="w-4 h-4 text-[#D4AF37]" />
              <span>Bảng Xếp Hạng</span>
            </button>
            <button
              type="button"
              onClick={onOpenHistory}
              className="inline-flex items-center gap-1.5 hover:text-[#EAB308] transition-colors cursor-pointer whitespace-nowrap"
            >
              <History className="w-4 h-4 text-[#D4AF37]" />
              <span>Lịch Sử Minh Bạch</span>
            </button>
            <button
              type="button"
              onClick={onOpenRules}
              className="inline-flex items-center gap-1.5 hover:text-[#EAB308] transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-[#D4AF37]" />
              <span>Luật Chơi & Bảo Mật</span>
            </button>
          </nav>
        </div>
      </main>

      {/* Single flat control-hint line */}
      <footer className="relative z-10 px-5 sm:px-12 lg:px-20 pb-4 safe-bottom flex flex-wrap items-center justify-between gap-2 text-xs text-[#A9A292]">
        <p className="whitespace-nowrap overflow-hidden text-ellipsis">
          Chạm / kéo chọn lá · Enter Đánh bài · Space Bỏ lượt · S Xếp bài · H Gợi ý
        </p>
        <p className="hidden sm:block text-[#8F897B]">
          Tối ưu cho iOS · Android · Trình duyệt Máy Tính
        </p>
      </footer>
    </div>
  );
};
