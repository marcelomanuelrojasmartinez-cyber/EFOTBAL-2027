import React, { useEffect } from 'react';
import { getClubById } from '../data/clubs';
import type { MatchConfig } from '../game/types';
import { ClubCrest } from './ClubCrest';
import { CountryFlag, EfotbalWordmark } from './EfotbalBrand';

export const PreMatchIntro: React.FC<{ config: MatchConfig; onComplete: () => void }> = ({ config, onComplete }) => {
  const home = getClubById(config.homeClubId);
  const away = getClubById(config.awayClubId);

  useEffect(() => {
    const t = window.setTimeout(onComplete, 2500);
    return () => window.clearTimeout(t);
  }, [onComplete]);

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col items-center justify-between bg-[#05080d]/90 fc-mesh-pattern px-6 py-8 select-none"
      data-testid="prematch-intro"
    >
      <div className="flex flex-col items-center gap-1.5 ef-pop-in">
        <EfotbalWordmark compact />
        <div className="flex items-center gap-2 font-display text-xs sm:text-sm font-extrabold tracking-[0.26em] text-[#00ff85] uppercase">
          <span className="h-[2px] w-6 bg-[#00ff85]" />
          {config.isTournamentMatch ? 'COPA EFOTBAL 26' : 'DÍA DE PARTIDO 11 VS 11'} · {config.durationMinutes} MIN · {config.homeFormation}
          <span className="h-[2px] w-6 bg-[#00ff85]" />
        </div>
      </div>

      <div className="flex w-full max-w-4xl items-center justify-center gap-5 sm:gap-12 ef-pop-in">
        <div className="flex flex-1 flex-col items-center gap-3 text-center">
          <div className="fc-cut border border-[#00ff85]/60 bg-[#0b1518]/92 p-4 sm:p-6 shadow-[0_0_40px_rgba(0,255,133,0.22)]">
            <ClubCrest club={home} size={112} className="w-[82px] h-[82px] sm:w-[116px] sm:h-[116px]" />
          </div>
          <div className="font-display text-2xl sm:text-4xl font-black italic tracking-wide text-white leading-none">{home.name}</div>
          <div className="flex items-center gap-2.5 text-sm text-white/80">
            <CountryFlag league={home.league} className="w-6 h-4" />
            <span className="font-display text-sm font-black tracking-widest text-[#00ff85]">OVR {home.rating}</span>
          </div>
        </div>

        <div className="relative flex items-center justify-center">
          <span aria-hidden="true" className="absolute h-44 w-[2px] rotate-[20deg] bg-gradient-to-b from-[#00ff85] via-white to-[#ff385c]" />
          <span
            className="ef-vs-anim relative font-display text-5xl sm:text-7xl font-black italic text-white"
            style={{ WebkitTextStroke: '2px #05080d' }}
          >
            VS
          </span>
        </div>

        <div className="flex flex-1 flex-col items-center gap-3 text-center">
          <div className="fc-cut border border-[#ff385c]/60 bg-[#1a0c12]/92 p-4 sm:p-6 shadow-[0_0_40px_rgba(255,56,92,0.24)]">
            <ClubCrest club={away} size={112} className="w-[82px] h-[82px] sm:w-[116px] sm:h-[116px]" />
          </div>
          <div className="font-display text-2xl sm:text-4xl font-black italic tracking-wide text-white leading-none">{away.name}</div>
          <div className="flex items-center gap-2.5 text-sm text-white/80">
            <CountryFlag league={away.league} className="w-6 h-4" />
            <span className="font-display text-sm font-black tracking-widest text-[#ff5c79]">OVR {away.rating}</span>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onComplete}
        data-testid="btn-skip-intro"
        className="cursor-pointer fc-cut-sm border border-white/25 bg-[#0e141c] px-6 py-2 font-display text-sm sm:text-base font-extrabold tracking-[0.2em] text-white transition hover:border-[#00ff85] hover:text-[#00ff85]"
      >
        SALTAR PRESENTACIÓN
      </button>
    </div>
  );
};
