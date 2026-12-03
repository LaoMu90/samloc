import React, { useState } from 'react';
import { isRedSuit, RANK_LABEL, SUIT_SYMBOL } from '../shared/samEngine';
import type { Card } from '../shared/types';

export const CARD_BACK_IMAGE = '/src/assets/images/sam_loc_card_back_1796272981592.jpg';

interface PlayingCardProps {
  card: Card;
  selected?: boolean;
  dimmed?: boolean;
  highlighted?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
  onClick?: () => void;
  onPointerEnter?: (e: React.PointerEvent) => void;
  onPointerDown?: (e: React.PointerEvent) => void;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PlayingCardProps['size']>, string> = {
  xs: 'w-9 h-[52px] rounded-[5px] text-[10px]',
  sm: 'w-12 h-[68px] sm:w-14 sm:h-[80px] rounded-[7px] text-xs',
  md: 'w-[56px] h-[82px] sm:w-[70px] sm:h-[100px] md:w-[78px] md:h-[112px] rounded-[9px] text-sm sm:text-base',
  lg: 'w-[60px] h-[90px] sm:w-[76px] sm:h-[112px] md:w-[86px] md:h-[126px] rounded-[10px] text-base sm:text-lg',
};

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  selected = false,
  dimmed = false,
  highlighted = false,
  size = 'lg',
  interactive = false,
  onClick,
  onPointerEnter,
  onPointerDown,
  className = '',
}) => {
  const red = isRedSuit(card.suit);
  const rankText = RANK_LABEL[card.rank];
  const suitSymbol = SUIT_SYMBOL[card.suit];
  const isTwo = card.rank === 15;

  const textColor = red ? 'text-[#C81E1E]' : 'text-[#18181B]';

  const baseClasses = [
    'relative select-none shrink-0 bg-[#FCFBF7] border transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]',
    SIZE_CLASSES[size],
    selected
      ? '-translate-y-4 sm:-translate-y-5 border-[#D4AF37] ring-2 ring-[#D4AF37]/80 shadow-[0_12px_24px_rgba(0,0,0,0.45)] z-20'
      : highlighted
      ? 'border-[#EAB308]/80 shadow-[0_4px_14px_rgba(234,179,8,0.28)]'
      : 'border-[#D6CFC2] shadow-[0_4px_12px_rgba(0,0,0,0.32)]',
    dimmed ? 'opacity-55 saturate-50' : 'opacity-100',
    interactive ? 'cursor-pointer active:scale-[0.98] hover:border-[#D4AF37]/70' : '',
    className,
  ].join(' ');

  return (
    <button
      type="button"
      disabled={!interactive}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerEnter={onPointerEnter}
      aria-label={`Lá ${rankText} ${suitSymbol}`}
      aria-pressed={interactive ? selected : undefined}
      className={baseClasses}
    >
      {/* Subtle ivory paper sheen */}
      <div className="pointer-events-none absolute inset-0 rounded-[inherit] bg-gradient-to-br from-white/70 via-transparent to-[#E9E2D0]/45" />

      {/* Top-Left Corner Index */}
      <div
        className={`absolute top-1 left-1.5 flex flex-col items-center leading-none font-bold ${textColor}`}
      >
        <span className="font-mono-num tracking-tighter">{rankText}</span>
        <span className={size === 'xs' ? 'text-[9px]' : 'text-[0.85em] -mt-0.5'}>{suitSymbol}</span>
      </div>

      {/* Center Pip / Crown Accent for 2 (Heo) and Royal cards */}
      <div className={`absolute inset-0 flex items-center justify-center pointer-events-none ${textColor}`}>
        {size === 'xs' ? (
          <span className="text-sm opacity-90 mt-2">{suitSymbol}</span>
        ) : (
          <div className="flex flex-col items-center justify-center">
            <span
              className={
                size === 'sm'
                  ? 'text-xl sm:text-2xl leading-none'
                  : 'text-2xl sm:text-3xl md:text-4xl leading-none drop-shadow-[0_1px_0_rgba(255,255,255,0.8)]'
              }
            >
              {suitSymbol}
            </span>
            {isTwo && size !== 'sm' && (
              <span className="text-[9px] font-bold tracking-wider text-[#B45309] mt-0.5">
                HEO
              </span>
            )}
          </div>
        )}
      </div>

      {/* Bottom-Right Mirrored Corner Index (hidden on xs) */}
      {size !== 'xs' && (
        <div
          className={`absolute bottom-1 right-1.5 flex flex-col items-center leading-none font-bold rotate-180 ${textColor}`}
        >
          <span className="font-mono-num tracking-tighter">{rankText}</span>
          <span className="text-[0.85em] -mt-0.5">{suitSymbol}</span>
        </div>
      )}
    </button>
  );
};

interface CardBackProps {
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export const PlayingCardBack: React.FC<CardBackProps> = ({ size = 'sm', className = '' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  const dim =
    size === 'xs'
      ? 'w-7 h-10 rounded-[4px]'
      : size === 'sm'
      ? 'w-10 h-14 sm:w-12 sm:h-[68px] rounded-[6px]'
      : 'w-14 h-20 rounded-[8px]';

  return (
    <div
      className={`relative overflow-hidden select-none shrink-0 border border-[#D4AF37]/50 bg-[#2C0B0E] shadow-[0_3px_10px_rgba(0,0,0,0.4)] ${dim} ${className}`}
    >
      {!imgFailed ? (
        <img
          src={CARD_BACK_IMAGE}
          alt="Mặt sau lá bài Sâm Lốc"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#5B0F17] via-[#2C0B0E] to-[#1A0709] p-1">
          <div className="w-full h-full border border-[#D4AF37]/60 rounded-[3px] flex items-center justify-center">
            <span className="text-[#D4AF37] text-xs font-display">❖</span>
          </div>
        </div>
      )}
    </div>
  );
};
