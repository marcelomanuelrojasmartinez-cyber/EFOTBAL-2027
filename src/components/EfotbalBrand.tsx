import React from 'react';
import type { LeagueId } from '../game/types';

/* FC 26-inspired sleek inverted-triangle club emblem */
export const EfotbalCrestSvg: React.FC<{ className?: string }> = ({ className = 'h-16 w-16' }) => (
  <svg viewBox="0 0 110 100" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="fcVoltGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#80ffc2" />
        <stop offset="50%" stopColor="#00ff85" />
        <stop offset="100%" stopColor="#00b85c" />
      </linearGradient>
    </defs>
    {/* Crisp outer inverted triangle frame */}
    <polygon points="8,10 102,10 55,92" fill="#090e14" stroke="url(#fcVoltGrad)" strokeWidth="5.5" strokeLinejoin="miter" />
    {/* Minimal sharp geometric football core + crown chevron */}
    <polygon points="28,22 82,22 55,70" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="2.2" />
    <path d="M40 31 L47 22 L55 30 L63 22 L70 31 L67 36 L43 36 Z" fill="url(#fcVoltGrad)" />
    <circle cx="55" cy="52" r="14" fill="#f5faff" />
    <polygon points="55,44 62,49 59.5,57 50.5,57 48,49" fill="#0a0f16" />
    <line x1="55" y1="44" x2="55" y2="38.5" stroke="#0a0f16" strokeWidth="1.8" />
    <line x1="62" y1="49" x2="67" y2="46.5" stroke="#0a0f16" strokeWidth="1.8" />
    <line x1="48" y1="49" x2="43" y2="46.5" stroke="#0a0f16" strokeWidth="1.8" />
  </svg>
);

export const EfotbalWordmark: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  if (compact) {
    return (
      <div className="flex items-center gap-2 select-none">
        <EfotbalCrestSvg className="h-8 w-8 shrink-0" />
        <div className="flex items-baseline gap-1 leading-none">
          <span className="font-display text-2xl sm:text-3xl font-black italic tracking-tight text-white">EFOTBAL</span>
          <span className="font-display text-2xl sm:text-3xl font-black italic tracking-tight text-[#00ff85]">26</span>
        </div>
      </div>
    );
  }
  return (
    <div className="relative flex items-center gap-3 sm:gap-4 [@media(max-height:520px)]:gap-2.5 select-none">
      <EfotbalCrestSvg className="h-[60px] w-[60px] sm:h-[82px] sm:w-[82px] [@media(max-height:520px)]:h-[46px] [@media(max-height:520px)]:w-[46px] shrink-0 drop-shadow-[0_0_24px_rgba(0,255,133,0.38)]" />
      <div className="relative leading-none">
        <div className="flex items-baseline gap-2">
          <span
            className="font-display font-black italic tracking-tight text-white leading-[0.86] [@media(max-height:520px)]:!text-[2.25rem]"
            style={{ fontSize: 'clamp(2.5rem, 5.2vw, 4.65rem)' }}
          >
            EFOTBAL
          </span>
          <span
            className="font-display font-black italic tracking-tight text-[#00ff85] leading-[0.86] [@media(max-height:520px)]:!text-[2.25rem] drop-shadow-[0_0_20px_rgba(0,255,133,0.48)]"
            style={{ fontSize: 'clamp(2.5rem, 5.2vw, 4.65rem)' }}
          >
            26
          </span>
        </div>
        <div className="mt-1 flex items-center gap-2 [@media(max-height:520px)]:mt-0.5">
          <span className="h-[2px] w-7 bg-[#00ff85]" aria-hidden="true" />
          <span className="font-display text-xs sm:text-sm [@media(max-height:520px)]:text-[10px] font-bold tracking-[0.28em] text-white/80 uppercase">
            FÚTBOL SIN LÍMITES · 2026
          </span>
        </div>
      </div>
    </div>
  );
};

export const CountryFlag: React.FC<{ league: LeagueId; countryCode?: string; className?: string }> = ({
  league,
  countryCode,
  className = 'w-6 h-4',
}) => {
  if (countryCode) {
    return (
      <span
        className={`fi fi-${countryCode} ${className} inline-block rounded-[2px] border border-white/25 shrink-0`}
        style={{ backgroundSize: 'cover', backgroundPosition: 'center' }}
        aria-label={countryCode.toUpperCase()}
      />
    );
  }
  return league === 'laliga' ? (
    <svg viewBox="0 0 24 16" className={`${className} rounded-[2px] border border-white/25 shrink-0`} aria-label="España">
      <rect width="24" height="16" fill="#c60b1e" /><rect y="4" width="24" height="8" fill="#ffc400" />
      <rect x="4" y="5.6" width="2.6" height="4.4" rx="1" fill="#c60b1e" stroke="#7f1d1d" strokeWidth="0.4" />
      <rect x="4.5" y="4.8" width="1.6" height="1" fill="#facc15" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 16" className={`${className} rounded-[2px] border border-white/25 shrink-0`} aria-label="Inglaterra">
      <rect width="24" height="16" fill="#f8fafc" /><rect x="10" width="4" height="16" fill="#cf142b" /><rect y="6" width="24" height="4" fill="#cf142b" />
    </svg>
  );
};

export const LaLigaEmblem: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 36 36" className={className} aria-hidden="true"><path d="M13 6 H19 L14 21 H24 L22 27 H7 Z" fill="#ff4b44" /><path d="M22 6 H28 L22 21 H16 Z" fill="#ff4b44" /></svg>
);

export const PremierEmblem: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
    <path d="M11 11 L9 6 L14 9 L18 5 L22 9 L27 6 L25 11 Z" fill="#ffffff" />
    <path d="M10 13 C10 11 26 11 26 13 C27 19 25 26 18 31 C11 26 9 19 10 13 Z" fill="#e9d5ff" stroke="#581c87" strokeWidth="1.5" />
    <circle cx="15" cy="18" r="1.4" fill="#3b0764" /><circle cx="21" cy="18" r="1.4" fill="#3b0764" />
    <path d="M15 23 Q18 25.5 21 23" fill="none" stroke="#3b0764" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const FifaNationsEmblem: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
    <circle cx="18" cy="18" r="13.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
    <ellipse cx="18" cy="18" rx="6.2" ry="13.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
    <line x1="4.8" y1="18" x2="31.2" y2="18" stroke="currentColor" strokeWidth="1.8" />
    <path d="M6.8 11.5 H29.2 M6.8 24.5 H29.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);
