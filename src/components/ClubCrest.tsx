import { useState } from 'react';
import type { Club } from '../game/types';

interface ClubCrestProps {
  club: Club;
  size?: number;
  className?: string;
}

function getLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return 0.5;
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function FallbackCrestSvg({ club, size, className }: Required<ClubCrestProps>) {
  const [c1, c2, c3] = club.crestColors;
  const clipId = `crest-${club.id}`;
  const textColor = getLuminance(c1) > 0.62 ? '#0f172a' : '#f8fafc';
  const strokeColor = c3 || '#d4af37';

  const shapePath = (() => {
    switch (club.crestShape) {
      case 'circle':
        return 'M50,6 A44,44 0 1,1 49.99,6 Z';
      case 'diamond':
        return 'M50,5 L93,50 L50,95 L7,50 Z';
      case 'flag':
        return 'M14,12 L86,12 L86,62 L50,92 L14,62 Z';
      case 'classic':
        return 'M18,12 Q50,4 82,12 L84,54 Q76,80 50,94 Q24,80 16,54 Z';
      case 'shield':
      default:
        return 'M15,10 L85,10 L85,52 Q85,78 50,94 Q15,78 15,52 Z';
    }
  })();

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <path d={shapePath} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="100" height="100" fill={c1} />
        <rect x="0" y="34" width="100" height="32" fill={c2} opacity="0.28" />
      </g>
      <path d={shapePath} fill="none" stroke={strokeColor} strokeWidth="5.5" />
      <rect x="14" y="36" width="72" height="26" rx="4" fill={c1} stroke={strokeColor} strokeWidth="2.5" opacity="0.96" />
      <text
        x="50"
        y="55"
        textAnchor="middle"
        fill={textColor}
        fontSize="19"
        fontWeight="800"
        fontFamily="Barlow Condensed, Arial Narrow, sans-serif"
        letterSpacing="1"
      >
        {club.abbr}
      </text>
    </svg>
  );
}

export function ClubCrest({ club, size = 48, className = '' }: ClubCrestProps) {
  const [failedClubId, setFailedClubId] = useState<string | null>(null);

  if (club.league === 'nations' && club.countryCode) {
    const showRank = typeof club.fifaRank === 'number' && size >= 44;
    return (
      <div
        style={className ? undefined : { width: size, height: size }}
        className={`relative flex flex-col items-center justify-center shrink-0 select-none pointer-events-none ${className}`}
        aria-label={club.shortName}
      >
        <div className="relative w-full aspect-[4/3] rounded-[5px] border border-white/35 bg-[#0b1320] shadow-[0_6px_18px_rgba(0,0,0,0.48)] overflow-hidden">
          <span
            className={`fi fi-${club.countryCode} block !w-full !h-full`}
            style={{ width: '100%', height: '100%', backgroundSize: 'cover', backgroundPosition: 'center' }}
          />
          {showRank && (
            <span className="absolute -bottom-[1px] -right-[1px] rounded-tl-[4px] bg-[#04070d]/95 px-1.5 py-[1px] font-display text-[10px] font-black leading-none text-[#00ff85] border-t border-l border-[#00ff85]/60 tabular-nums">
              #{club.fifaRank}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (failedClubId === club.id) {
    return <FallbackCrestSvg club={club} size={size} className={className} />;
  }

  return (
    <img
      src={`/assets/crests/${club.id}.png`}
      alt={club.shortName}
      width={size}
      height={size}
      style={className ? undefined : { width: size, height: size }}
      className={`object-contain shrink-0 select-none pointer-events-none ${className}`}
      draggable={false}
      onError={() => setFailedClubId(club.id)}
    />
  );
}
