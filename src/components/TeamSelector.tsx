import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Gamepad2,
  LayoutGrid,
  Star,
  X,
} from 'lucide-react';
import { CLUBS, getClubById } from '../data/clubs';
import { stadiumAudio } from '../game/audio';
import type { Club, Difficulty, FormationId, LeagueId, MatchConfig } from '../game/types';
import { ClubCrest } from './ClubCrest';
import {
  CountryFlag,
  EfotbalWordmark,
  FifaNationsEmblem,
  LaLigaEmblem,
  PremierEmblem,
} from './EfotbalBrand';

interface TeamSelectorProps {
  config: MatchConfig;
  onChange: (config: MatchConfig) => void;
  onStart: () => void;
  onBack: () => void;
  onOpenControls: () => void;
}

const FORMATIONS: FormationId[] = ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '4-1-4-1', '5-3-2'];
const DURATIONS: number[] = [4, 5, 6, 8, 10];
const DIFFICULTIES: Array<{ id: Difficulty; label: string }> = [
  { id: 'easy', label: 'Fácil' },
  { id: 'amateur', label: 'Amateur' },
  { id: 'pro', label: 'Profesional' },
  { id: 'legend', label: 'Leyenda' },
];

const getCountryName = (club: Club): string => {
  if (club.league === 'laliga') return 'España';
  if (club.league === 'premier') return 'Inglaterra';
  return club.fifaRank ? `FIFA #${club.fifaRank}` : 'Selección';
};

const getStarCount = (rating: number): number => {
  const raw = (rating - 60) / 6;
  return Math.max(1, Math.min(5, Math.round(raw * 2) / 2));
};

const SoccerBallIcon: React.FC<{ className?: string }> = ({ className = 'h-6 w-6' }) => (
  <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
    <circle cx="14" cy="14" r="12.5" fill="#060f0b" stroke="#060f0b" strokeWidth="1" />
    <polygon points="14,8 19,11.6 17.1,17.5 10.9,17.5 9,11.6" fill="#00ff85" />
    <line x1="14" y1="8" x2="14" y2="2" stroke="#00ff85" strokeWidth="1.5" />
    <line x1="19" y1="11.6" x2="25" y2="9.4" stroke="#00ff85" strokeWidth="1.5" />
    <line x1="9" y1="11.6" x2="3" y2="9.4" stroke="#00ff85" strokeWidth="1.5" />
    <line x1="17.1" y1="17.5" x2="20.8" y2="23" stroke="#00ff85" strokeWidth="1.5" />
    <line x1="10.9" y1="17.5" x2="7.2" y2="23" stroke="#00ff85" strokeWidth="1.5" />
  </svg>
);

const StarRow: React.FC<{ rating: number; side: 'home' | 'away' }> = ({ rating, side }) => {
  const stars = getStarCount(rating);
  const full = Math.floor(stars);
  const hasHalf = stars - full >= 0.5;
  const fillClass = side === 'home' ? 'fill-[#ffd447] text-[#ffd447]' : 'fill-[#ffd447] text-[#ffd447]';

  return (
    <div className="flex items-center gap-0.5" aria-label={`${stars} estrellas`}>
      {Array.from({ length: 5 }).map((_, idx) => {
        if (idx < full) {
          return (
            <Star
              key={idx}
              className={`h-3.5 w-3.5 sm:h-4 sm:w-4 [@media(max-height:520px)]:h-3 [@media(max-height:520px)]:w-3 ${fillClass}`}
            />
          );
        }
        if (idx === full && hasHalf) {
          return (
            <span key={idx} className="relative inline-flex h-3.5 w-3.5 sm:h-4 sm:w-4 [@media(max-height:520px)]:h-3 [@media(max-height:520px)]:w-3">
              <Star className="h-full w-full text-white/25 fill-white/10" />
              <span className="absolute inset-0 overflow-hidden" style={{ width: '50%' }}>
                <Star className={`h-full w-full ${fillClass}`} />
              </span>
            </span>
          );
        }
        return (
          <Star
            key={idx}
            className="h-3.5 w-3.5 sm:h-4 sm:w-4 [@media(max-height:520px)]:h-3 [@media(max-height:520px)]:w-3 text-white/25 fill-white/10"
          />
        );
      })}
    </div>
  );
};

export const TeamSelector: React.FC<TeamSelectorProps> = ({
  config,
  onChange,
  onStart,
  onBack,
  onOpenControls,
}) => {
  const initialLeague: LeagueId = getClubById(config.homeClubId).league;
  const [leagueFilter, setLeagueFilter] = useState<LeagueId>(initialLeague);
  const [pickerSide, setPickerSide] = useState<'home' | 'away' | null>(null);
  const [homeFlash, setHomeFlash] = useState(0);
  const [awayFlash, setAwayFlash] = useState(0);

  const homeClub = useMemo(() => getClubById(config.homeClubId), [config.homeClubId]);
  const awayClub = useMemo(() => getClubById(config.awayClubId), [config.awayClubId]);
  const pool = useMemo(() => {
    const filtered = CLUBS.filter((c) => c.league === leagueFilter);
    return leagueFilter === 'nations'
      ? [...filtered].sort((a, b) => (a.fifaRank ?? 99) - (b.fifaRank ?? 99))
      : filtered;
  }, [leagueFilter]);

  const applyClubChange = (side: 'home' | 'away', club: Club) => {
    if (side === 'home') setHomeFlash((n) => n + 1);
    else setAwayFlash((n) => n + 1);
    onChange({
      ...config,
      homeClubId: side === 'home' ? club.id : config.homeClubId,
      awayClubId: side === 'away' ? club.id : config.awayClubId,
    });
  };

  const cycleClub = (side: 'home' | 'away', dir: 1 | -1) => {
    if (pool.length === 0) return;
    stadiumAudio.unlock();
    stadiumAudio.playUi('switch');
    const currentId = side === 'home' ? config.homeClubId : config.awayClubId;
    const otherId = side === 'home' ? config.awayClubId : config.homeClubId;
    const idx = pool.findIndex((c) => c.id === currentId);
    let nextIdx = idx === -1 ? (dir === 1 ? 0 : pool.length - 1) : (idx + dir + pool.length) % pool.length;
    if (pool[nextIdx].id === otherId && pool.length > 1) {
      nextIdx = (nextIdx + dir + pool.length) % pool.length;
    }
    applyClubChange(side, pool[nextIdx]);
  };

  const selectLeague = (league: LeagueId) => {
    if (league === leagueFilter) return;
    stadiumAudio.unlock();
    stadiumAudio.playUi('switch');
    setLeagueFilter(league);
  };

  const pickClubFromDrawer = (club: Club) => {
    if (!pickerSide || club.id === (pickerSide === 'home' ? config.awayClubId : config.homeClubId)) return;
    stadiumAudio.unlock();
    stadiumAudio.playUi('confirm');
    applyClubChange(pickerSide, club);
    setPickerSide(null);
  };

  const cycleFormation = () => {
    stadiumAudio.unlock();
    stadiumAudio.playUi('click');
    const next = FORMATIONS[(FORMATIONS.indexOf(config.homeFormation) + 1) % FORMATIONS.length];
    onChange({ ...config, homeFormation: next, awayFormation: next });
  };

  const cycleDuration = () => {
    stadiumAudio.unlock();
    stadiumAudio.playUi('click');
    const i = DURATIONS.indexOf(config.durationMinutes);
    onChange({ ...config, durationMinutes: DURATIONS[(i === -1 ? 1 : i + 1) % DURATIONS.length] });
  };

  const cycleDifficulty = () => {
    stadiumAudio.unlock();
    stadiumAudio.playUi('click');
    const i = DIFFICULTIES.findIndex((d) => d.id === config.difficulty);
    onChange({ ...config, difficulty: DIFFICULTIES[(i === -1 ? 2 : i + 1) % DIFFICULTIES.length].id });
  };

  const diffLabel = DIFFICULTIES.find((d) => d.id === config.difficulty)?.label ?? 'Profesional';
  const sameTeam = config.homeClubId === config.awayClubId;

  const renderStatRow = (label: string, val: number, side: 'home' | 'away') => (
    <div className="flex items-center gap-2 [@media(max-height:520px)]:gap-1.5">
      <span className="w-8 [@media(max-height:520px)]:w-7 font-display text-xs sm:text-sm [@media(max-height:520px)]:text-[11px] font-bold tracking-[0.14em] text-white/65">
        {label}
      </span>
      <div className="h-1.5 sm:h-2 [@media(max-height:520px)]:h-1.5 flex-1 overflow-hidden bg-white/10">
        <div
          className={`h-full transition-[width] duration-300 ease-out ${
            side === 'home'
              ? 'bg-gradient-to-r from-[#0ea5e9] via-[#00e69a] to-[#00ff85]'
              : 'bg-gradient-to-r from-[#b91c1c] via-[#ff385c] to-[#ff859d]'
          }`}
          style={{ width: `${Math.max(18, Math.min(100, val))}%` }}
        />
      </div>
      <span className="w-7 [@media(max-height:520px)]:w-6 text-right font-display text-base sm:text-lg [@media(max-height:520px)]:text-sm font-black tabular-nums leading-none text-white">
        {val}
      </span>
    </div>
  );

  const renderLeaguePlate = (club: Club, side: 'home' | 'away') => {
    const isLaLiga = club.league === 'laliga';
    const isPremier = club.league === 'premier';
    const accent = side === 'home' ? 'border-t-[#38bdf8]/45' : 'border-t-[#ff385c]/45';
    return (
      <div
        className={`fc-select-plate fc-cut-sm ${accent} mt-1.5 [@media(max-height:520px)]:mt-1 flex items-center justify-center gap-2 px-3 py-1.5 sm:py-2 [@media(max-height:520px)]:py-1`}
      >
        {isLaLiga ? (
          <>
            <LaLigaEmblem className="h-4 w-4 sm:h-5 sm:w-5 [@media(max-height:520px)]:h-3.5 [@media(max-height:520px)]:w-3.5 shrink-0" />
            <span className="font-display text-xs sm:text-sm [@media(max-height:520px)]:text-[11px] font-black italic tracking-[0.16em] text-white/90 whitespace-nowrap">
              LALIGA
            </span>
          </>
        ) : isPremier ? (
          <>
            <PremierEmblem className="h-4 w-4 sm:h-5 sm:w-5 [@media(max-height:520px)]:h-3.5 [@media(max-height:520px)]:w-3.5 shrink-0" />
            <span className="font-display text-xs sm:text-sm [@media(max-height:520px)]:text-[11px] font-black italic tracking-[0.14em] text-white/90 whitespace-nowrap">
              PREMIER LEAGUE
            </span>
          </>
        ) : (
          <>
            <FifaNationsEmblem className="h-4 w-4 sm:h-5 sm:w-5 [@media(max-height:520px)]:h-3.5 [@media(max-height:520px)]:w-3.5 shrink-0 text-[#00ff85]" />
            <span className="font-display text-xs sm:text-sm [@media(max-height:520px)]:text-[11px] font-black italic tracking-[0.14em] text-white/90 whitespace-nowrap">
              {club.fifaRank ? `SELECCIÓN · #${club.fifaRank}` : 'SELECCIÓN NACIONAL'}
            </span>
          </>
        )}
      </div>
    );
  };

  const renderTeamPanel = (side: 'home' | 'away') => {
    const isHome = side === 'home';
    const club = isHome ? homeClub : awayClub;
    const flashKey = isHome ? homeFlash : awayFlash;
    const countryName = getCountryName(club);
    const arrowHover = isHome
      ? 'hover:border-[#00ff85] hover:bg-[#00ff85] hover:text-[#04100a] active:bg-[#00d46e]'
      : 'hover:border-[#ff385c] hover:bg-[#ff385c] hover:text-white active:bg-[#d91d42]';
    const ovrAccent = isHome ? 'text-[#38e8ff]' : 'text-[#ff6b85]';

    return (
      <section
        className="pointer-events-auto relative flex w-full min-w-0 max-w-[430px] flex-col ef-pop-in"
        aria-label={isHome ? 'Tu equipo local' : 'Rival visitante'}
      >
        {/* Top country + role strip (inspired by EA FC reference header above card) */}
        <div
          className={`fc-select-plate fc-cut-sm mb-1.5 [@media(max-height:520px)]:mb-1 flex items-center justify-between gap-2 px-3 py-1 sm:py-1.5 [@media(max-height:520px)]:py-0.5 ${
            isHome ? 'border-l-2 border-l-[#0ea5e9]' : 'flex-row-reverse border-r-2 border-r-[#ff385c]'
          }`}
        >
          <span
            className={`font-display text-[11px] sm:text-xs [@media(max-height:520px)]:text-[10px] font-black italic tracking-[0.16em] uppercase whitespace-nowrap ${
              isHome ? 'text-[#38e8ff]' : 'text-[#ff6b85]'
            }`}
          >
            {isHome ? 'TU EQUIPO · LOCAL' : 'RIVAL · VISITANTE'}
          </span>
          <div className={`flex items-center gap-1.5 min-w-0 ${isHome ? '' : 'flex-row-reverse'}`}>
            <span className="truncate font-display text-xs sm:text-sm [@media(max-height:520px)]:text-[11px] font-bold tracking-wide text-white/90">
              {countryName}
            </span>
            <CountryFlag
              league={club.league}
              countryCode={club.countryCode}
              className="w-5 h-3.5 sm:w-6 sm:h-4 [@media(max-height:520px)]:w-4 [@media(max-height:520px)]:h-3"
            />
          </div>
        </div>

        {/* Main translucent glass club card */}
        <div
          className={`${
            isHome ? 'fc-select-card-home' : 'fc-select-card-away'
          } fc-cut relative flex flex-col justify-between overflow-hidden px-2.5 sm:px-5 pt-2.5 sm:pt-4 pb-2.5 sm:pb-3.5 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:py-1.5`}
        >
          {/* Top accent light line */}
          <div
            className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] ${
              isHome
                ? 'bg-gradient-to-r from-[#0ea5e9] via-[#00ff85] to-transparent'
                : 'bg-gradient-to-l from-[#ff385c] via-[#dc2626] to-transparent'
            }`}
          />

          {/* Luminous switch flash overlay */}
          {flashKey > 0 && (
            <div
              key={`${side}-flash-${flashKey}`}
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 ${
                isHome ? 'ef-flash-home' : 'ef-flash-away'
              }`}
            />
          )}

          {/* Club name */}
          <button
            type="button"
            onClick={() => {
              stadiumAudio.playUi('click');
              setPickerSide(side);
            }}
            data-testid={isHome ? 'home-club-name' : 'away-club-name'}
            className={`relative z-10 mx-auto max-w-full cursor-pointer truncate text-center font-display text-xl sm:text-3xl [@media(max-height:520px)]:text-lg font-black italic tracking-wide text-white leading-tight transition ${
              isHome ? 'hover:text-[#00ff85]' : 'hover:text-[#ff6b85]'
            }`}
          >
            {club.shortName}
          </button>

          {/* Center showcase: always-visible LEFT & RIGHT arrows flanking large crest */}
          <div className="relative z-10 my-2 sm:my-3.5 [@media(max-height:520px)]:my-1 flex items-center justify-between gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => cycleClub(side, -1)}
              aria-label={isHome ? 'Equipo local anterior' : 'Rival anterior'}
              data-testid={isHome ? 'home-prev' : 'away-prev'}
              className={`flex h-10 w-9 sm:h-11 sm:w-11 [@media(max-height:520px)]:h-9 [@media(max-height:520px)]:w-8 shrink-0 cursor-pointer items-center justify-center fc-cut-sm border border-white/18 bg-black/45 text-white transition ${arrowHover}`}
            >
              <ChevronLeft className="h-5 w-5 sm:h-6 sm:w-6" />
            </button>

            <button
              type="button"
              onClick={() => {
                stadiumAudio.playUi('click');
                setPickerSide(side);
              }}
              aria-label={`Cambiar ${isHome ? 'equipo local' : 'rival'}`}
              className="group relative flex flex-1 cursor-pointer items-center justify-center py-0.5 transition hover:scale-105"
            >
              <div
                key={`${side}-crest-${club.id}`}
                className="ef-crest-swap flex items-center justify-center"
              >
                <ClubCrest
                  club={club}
                  size={128}
                  className="h-[76px] w-[76px] sm:h-[118px] sm:w-[118px] md:h-[132px] md:w-[132px] [@media(max-height:520px)]:h-[58px] [@media(max-height:520px)]:w-[58px] drop-shadow-[0_12px_26px_rgba(0,0,0,0.65)]"
                />
              </div>
            </button>

            <button
              type="button"
              onClick={() => cycleClub(side, 1)}
              aria-label={isHome ? 'Siguiente equipo local' : 'Siguiente rival'}
              data-testid={isHome ? 'home-next' : 'away-next'}
              className={`flex h-10 w-9 sm:h-11 sm:w-11 [@media(max-height:520px)]:h-9 [@media(max-height:520px)]:w-8 shrink-0 cursor-pointer items-center justify-center fc-cut-sm border border-white/18 bg-black/45 text-white transition ${arrowHover}`}
            >
              <ChevronRight className="h-5 w-5 sm:h-6 sm:w-6" />
            </button>
          </div>

          {/* Stars + Prominent OVR */}
          <div className="relative z-10 mb-2 sm:mb-3 [@media(max-height:520px)]:mb-1 flex items-center justify-center gap-3 [@media(max-height:520px)]:gap-2">
            <StarRow rating={club.rating} side={side} />
            <div className="h-4 w-[1px] bg-white/18" aria-hidden="true" />
            <div className="flex items-baseline gap-1 leading-none">
              <span className={`font-display text-[11px] sm:text-xs font-extrabold tracking-[0.16em] ${ovrAccent}`}>
                OVR
              </span>
              <span className="font-display text-2xl sm:text-3xl [@media(max-height:520px)]:text-xl font-black tabular-nums text-white">
                {club.rating}
              </span>
            </div>
          </div>

          {/* Animated ATA / MED / DEF stat bars */}
          <div className="relative z-10 flex flex-col gap-1 sm:gap-1.5 [@media(max-height:520px)]:gap-0.5 border-t border-white/10 pt-2 sm:pt-2.5 [@media(max-height:520px)]:pt-1 px-0.5 sm:px-2">
            {renderStatRow('ATA', club.attack, side)}
            {renderStatRow('MED', club.midfield, side)}
            {renderStatRow('DEF', club.defense, side)}
          </div>
        </div>

        {/* Dedicated League Plate beneath the card */}
        {renderLeaguePlate(club, side)}
      </section>
    );
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between overflow-hidden select-none">
      {/* Night-lit 3D stadium atmospheric overlay preserving live pitch behind */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(4,9,16,0.12)_0%,rgba(4,7,14,0.68)_100%)]" />
      <div className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-[radial-gradient(ellipse_at_0%_50%,rgba(14,165,233,0.16)_0%,transparent_70%)]" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-1/3 bg-[radial-gradient(ellipse_at_100%_50%,rgba(255,56,92,0.16)_0%,transparent_70%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#050810]/88 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#050810]/94 via-[#060a14]/72 to-transparent" />

      {/* Quiet vertical edge labels echoing broadcast / EA FC selection framing */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden xl:flex absolute left-4 top-1/2 -translate-y-1/2 -rotate-90 font-display text-5xl font-black italic tracking-[0.26em] text-[#38bdf8]/20"
      >
        LOCAL
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none hidden xl:flex absolute right-4 top-1/2 -translate-y-1/2 rotate-90 font-display text-5xl font-black italic tracking-[0.26em] text-[#ff385c]/20"
      >
        VISITANTE
      </div>

      {/* Header */}
      <header className="relative z-20 flex items-center justify-between gap-2 px-3 pt-2.5 sm:px-7 sm:pt-3.5 [@media(max-height:520px)]:pt-1.5">
        <div className="pointer-events-auto flex items-center gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={() => {
              stadiumAudio.playUi('back');
              onBack();
            }}
            data-testid="btn-back"
            className="flex h-9 sm:h-10 [@media(max-height:520px)]:h-8 cursor-pointer items-center gap-1.5 fc-cut-sm border border-white/18 bg-[#090f1a]/88 px-3 sm:px-4 font-display text-sm sm:text-base font-extrabold tracking-widest text-white whitespace-nowrap transition hover:border-[#00ff85] hover:text-[#00ff85]"
          >
            <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
            <span>ATRÁS</span>
          </button>
          <EfotbalWordmark compact />
          <div className="hidden md:flex items-center gap-3 pl-2 border-l border-white/18">
            <span className="font-display text-lg font-bold tracking-[0.16em] text-white/85 uppercase whitespace-nowrap">
              SELECCIÓN DE EQUIPOS
            </span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <span className="md:hidden font-display text-xs sm:text-sm font-black italic tracking-[0.14em] text-white/80 whitespace-nowrap">
            ELIGE EQUIPOS
          </span>
          <button
            type="button"
            onClick={() => {
              stadiumAudio.playUi('click');
              onOpenControls();
            }}
            aria-label="Controles"
            data-testid="btn-controls"
            className="flex h-9 w-10 sm:h-10 sm:w-12 [@media(max-height:520px)]:h-8 [@media(max-height:520px)]:w-10 cursor-pointer items-center justify-center fc-cut-sm border border-white/18 bg-[#090f1a]/88 text-white transition hover:border-[#00ff85] hover:text-[#00ff85]"
          >
            <Gamepad2 className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Main Split Stage: Home Panel — Animated VS — Away Panel */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-2.5 sm:px-8 lg:px-14 [@media(max-height:520px)]:px-2 min-h-0">
        <div className="grid w-full max-w-[1160px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-5 md:gap-8 [@media(max-height:520px)]:gap-2">
          <div className="flex justify-end">{renderTeamPanel('home')}</div>

          {/* Center Animated VS */}
          <div className="relative flex shrink-0 flex-col items-center justify-center px-1 sm:px-2">
            <span
              aria-hidden="true"
              className="pointer-events-none h-32 sm:h-60 [@media(max-height:520px)]:h-24 w-[2px] bg-gradient-to-b from-[#0ea5e9] via-white/80 to-[#ff385c] rotate-[16deg] opacity-85"
            />
            <span
              className="ef-vs-clash absolute font-display font-black italic leading-none text-white select-none"
              style={{
                fontSize: 'clamp(2.2rem, 5.4vw, 4.75rem)',
                WebkitTextStroke: '1.5px #050810',
              }}
            >
              VS
            </span>
          </div>

          <div className="flex justify-start">{renderTeamPanel('away')}</div>
        </div>
      </main>

      {/* Bottom Controls: Match Settings + LALIGA / PREMIER LEAGUE Selector + INICIAR PARTIDO */}
      <footer className="relative z-20 flex flex-col items-center gap-2 [@media(max-height:520px)]:gap-1 px-2.5 pb-2.5 sm:px-7 sm:pb-4 [@media(max-height:520px)]:pb-1.5">
        {/* Row 1: Formation, Duration, Difficulty */}
        <div className="pointer-events-auto grid w-full max-w-[1160px] grid-cols-3 gap-2 sm:gap-3.5 [@media(max-height:520px)]:gap-1.5">
          <button
            type="button"
            onClick={cycleFormation}
            data-testid="opt-formation"
            className="flex cursor-pointer items-center justify-between gap-2 fc-cut-sm border border-white/14 bg-[#080d16]/90 px-2.5 sm:px-4 py-1.5 sm:py-2 [@media(max-height:520px)]:py-1 text-left transition hover:border-[#00ff85]"
          >
            <LayoutGrid className="hidden sm:block h-5 w-5 [@media(max-height:520px)]:h-4 [@media(max-height:520px)]:w-4 text-[#38e8ff] shrink-0" />
            <div className="min-w-0 flex-1 text-center">
              <div className="font-display text-[10px] sm:text-xs font-bold tracking-[0.14em] text-white/55 uppercase whitespace-nowrap">
                Formación
              </div>
              <div className="font-display text-sm sm:text-xl [@media(max-height:520px)]:text-sm font-black tabular-nums text-white leading-tight whitespace-nowrap">
                {config.homeFormation}
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-white/50 shrink-0" />
          </button>

          <button
            type="button"
            onClick={cycleDuration}
            data-testid="opt-duration"
            className="flex cursor-pointer items-center justify-between gap-2 fc-cut-sm border border-white/14 bg-[#080d16]/90 px-2.5 sm:px-4 py-1.5 sm:py-2 [@media(max-height:520px)]:py-1 text-left transition hover:border-[#00ff85]"
          >
            <Clock className="hidden sm:block h-5 w-5 [@media(max-height:520px)]:h-4 [@media(max-height:520px)]:w-4 text-[#00ff85] shrink-0" />
            <div className="min-w-0 flex-1 text-center">
              <div className="font-display text-[10px] sm:text-xs font-bold tracking-[0.14em] text-white/55 uppercase whitespace-nowrap">
                Duración
              </div>
              <div className="font-display text-sm sm:text-xl [@media(max-height:520px)]:text-sm font-black tabular-nums text-white leading-tight whitespace-nowrap">
                {config.durationMinutes} min
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-white/50 shrink-0" />
          </button>

          <button
            type="button"
            onClick={cycleDifficulty}
            data-testid="opt-difficulty"
            className="flex cursor-pointer items-center justify-between gap-2 fc-cut-sm border border-white/14 bg-[#080d16]/90 px-2.5 sm:px-4 py-1.5 sm:py-2 [@media(max-height:520px)]:py-1 text-left transition hover:border-[#00ff85]"
          >
            <BarChart2 className="hidden sm:block h-5 w-5 [@media(max-height:520px)]:h-4 [@media(max-height:520px)]:w-4 text-[#ff6b85] shrink-0" />
            <div className="min-w-0 flex-1 text-center">
              <div className="font-display text-[10px] sm:text-xs font-bold tracking-[0.14em] text-white/55 uppercase whitespace-nowrap">
                Dificultad IA
              </div>
              <div className="font-display text-sm sm:text-xl [@media(max-height:520px)]:text-sm font-black text-white leading-tight whitespace-nowrap">
                {diffLabel}
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-white/50 shrink-0" />
          </button>
        </div>

        {/* Row 2: LALIGA / PREMIER LEAGUE / SELECCIONES + Big INICIAR PARTIDO */}
        <div className="pointer-events-auto flex w-full max-w-[1160px] items-center justify-between gap-2 sm:gap-5">
          <div className="flex flex-1 overflow-hidden fc-cut-sm border border-white/16 bg-[#080d16]/92 max-w-[740px]">
            <button
              type="button"
              onClick={() => selectLeague('laliga')}
              data-testid="league-laliga"
              aria-pressed={leagueFilter === 'laliga'}
              className={`flex flex-1 h-11 sm:h-13 [@media(max-height:520px)]:h-9 cursor-pointer items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4 transition ${
                leagueFilter === 'laliga'
                  ? 'bg-[#f4f8ff] text-[#080d16]'
                  : 'bg-transparent text-white/65 hover:bg-white/8 hover:text-white'
              }`}
            >
              <LaLigaEmblem className="h-4 w-4 sm:h-6 sm:w-6 [@media(max-height:520px)]:h-4 [@media(max-height:520px)]:w-4 shrink-0" />
              <span className="font-display text-xs sm:text-lg [@media(max-height:520px)]:text-xs font-black italic tracking-wider whitespace-nowrap">
                LALIGA
              </span>
            </button>
            <button
              type="button"
              onClick={() => selectLeague('premier')}
              data-testid="league-premier"
              aria-pressed={leagueFilter === 'premier'}
              className={`flex flex-1 h-11 sm:h-13 [@media(max-height:520px)]:h-9 cursor-pointer items-center justify-center gap-1.5 sm:gap-2 border-l border-white/14 px-2 sm:px-4 transition ${
                leagueFilter === 'premier'
                  ? 'bg-[#5b21b6] text-white'
                  : 'bg-transparent text-white/65 hover:bg-white/8 hover:text-white'
              }`}
            >
              <PremierEmblem className="h-4 w-4 sm:h-6 sm:w-6 [@media(max-height:520px)]:h-4 [@media(max-height:520px)]:w-4 shrink-0" />
              <span className="font-display text-xs sm:text-lg [@media(max-height:520px)]:text-xs font-black italic tracking-wide whitespace-nowrap">
                PREMIER
              </span>
            </button>
            <button
              type="button"
              onClick={() => selectLeague('nations')}
              data-testid="league-nations"
              aria-pressed={leagueFilter === 'nations'}
              className={`flex flex-1 h-11 sm:h-13 [@media(max-height:520px)]:h-9 cursor-pointer items-center justify-center gap-1.5 sm:gap-2 border-l border-white/14 px-2 sm:px-4 transition ${
                leagueFilter === 'nations'
                  ? 'bg-[#00ff85] text-[#04100a]'
                  : 'bg-transparent text-white/65 hover:bg-white/8 hover:text-white'
              }`}
            >
              <FifaNationsEmblem className="h-4 w-4 sm:h-6 sm:w-6 [@media(max-height:520px)]:h-4 [@media(max-height:520px)]:w-4 shrink-0" />
              <span className="font-display text-xs sm:text-lg [@media(max-height:520px)]:text-xs font-black italic tracking-wide whitespace-nowrap">
                SELECCIONES
              </span>
            </button>
          </div>

          <button
            type="button"
            disabled={sameTeam}
            onClick={() => {
              if (!sameTeam) {
                stadiumAudio.unlock();
                stadiumAudio.playUi('start');
                onStart();
              }
            }}
            data-testid="btn-start-match"
            className={`fc-nav-primary fc-cut flex h-11 sm:h-14 [@media(max-height:520px)]:h-9 min-w-[165px] sm:min-w-[280px] [@media(max-height:520px)]:min-w-[180px] shrink-0 cursor-pointer items-center justify-center gap-2 sm:gap-3 px-4 sm:px-8 ${
              sameTeam ? 'opacity-45 cursor-not-allowed' : ''
            }`}
          >
            <SoccerBallIcon className="h-5 w-5 sm:h-7 sm:w-7 [@media(max-height:520px)]:h-4 [@media(max-height:520px)]:w-4 shrink-0" />
            <span className="font-display text-base sm:text-2xl [@media(max-height:520px)]:text-base font-black italic tracking-wider text-[#050d0a] whitespace-nowrap">
              INICIAR PARTIDO
            </span>
          </button>
        </div>
      </footer>

      {/* Quick Club Drawer (LALIGA, PREMIER LEAGUE y SELECCIONES FIFA) */}
      {pickerSide && (
        <div
          className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#04070d]/84 p-3 sm:p-4"
          onClick={() => setPickerSide(null)}
        >
          <div
            className={`w-full max-w-4xl max-h-[84vh] flex flex-col overflow-hidden fc-cut border bg-[#090f19] shadow-[0_24px_60px_rgba(0,0,0,0.88)] ef-pop-in ${
              pickerSide === 'home' ? 'border-[#38bdf8]/50' : 'border-[#ff385c]/55'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 sm:px-5 py-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-display text-lg sm:text-xl font-black italic tracking-wider text-white whitespace-nowrap">
                  {pickerSide === 'home' ? 'ELEGIR EQUIPO LOCAL' : 'ELEGIR RIVAL VISITANTE'}
                </span>
                <div className="flex overflow-hidden fc-cut-sm border border-white/14">
                  <button
                    type="button"
                    onClick={() => selectLeague('laliga')}
                    className={`cursor-pointer px-3 py-1 font-display text-xs sm:text-sm font-extrabold whitespace-nowrap transition ${
                      leagueFilter === 'laliga'
                        ? 'bg-[#f4f8ff] text-[#080d16]'
                        : 'bg-white/5 text-white/70 hover:bg-white/12'
                    }`}
                  >
                    LALIGA
                  </button>
                  <button
                    type="button"
                    onClick={() => selectLeague('premier')}
                    className={`cursor-pointer border-l border-white/14 px-3 py-1 font-display text-xs sm:text-sm font-extrabold whitespace-nowrap transition ${
                      leagueFilter === 'premier'
                        ? 'bg-[#5b21b6] text-white'
                        : 'bg-white/5 text-white/70 hover:bg-white/12'
                    }`}
                  >
                    PREMIER LEAGUE
                  </button>
                  <button
                    type="button"
                    onClick={() => selectLeague('nations')}
                    className={`cursor-pointer border-l border-white/14 px-3 py-1 font-display text-xs sm:text-sm font-extrabold whitespace-nowrap transition ${
                      leagueFilter === 'nations'
                        ? 'bg-[#00ff85] text-[#04100a]'
                        : 'bg-white/5 text-white/70 hover:bg-white/12'
                    }`}
                  >
                    SELECCIONES ({CLUBS.filter((c) => c.league === 'nations').length})
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPickerSide(null)}
                aria-label="Cerrar selector"
                className="flex h-8 w-8 cursor-pointer items-center justify-center bg-white/10 text-white transition hover:bg-[#00ff85] hover:text-[#04100a]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="scroll-sleek grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5 overflow-y-auto p-3.5 sm:p-4">
              {pool.map((club) => {
                const blocked =
                  club.id === (pickerSide === 'home' ? config.awayClubId : config.homeClubId);
                const selected =
                  club.id === (pickerSide === 'home' ? config.homeClubId : config.awayClubId);
                const selectedCls =
                  pickerSide === 'home'
                    ? 'border-[#38bdf8] bg-[#0ea5e9]/18'
                    : 'border-[#ff385c] bg-[#ff385c]/18';
                return (
                  <button
                    key={club.id}
                    type="button"
                    disabled={blocked}
                    onClick={() => pickClubFromDrawer(club)}
                    className={`flex flex-col items-center gap-1.5 fc-cut-sm border p-2.5 text-center transition ${
                      selected
                        ? selectedCls
                        : blocked
                          ? 'border-white/5 bg-white/5 opacity-35 cursor-not-allowed'
                          : 'border-white/10 bg-[#101724] hover:border-[#00ff85]/70 hover:bg-[#162032] cursor-pointer'
                    }`}
                  >
                    <ClubCrest club={club} size={46} />
                    <span className="font-display text-sm font-bold leading-tight text-white">
                      {club.shortName}
                    </span>
                    <span
                      className={`text-[11px] font-bold tabular-nums ${
                        pickerSide === 'home' ? 'text-[#38e8ff]/90' : 'text-[#ff859d]/95'
                      }`}
                    >
                      {club.fifaRank ? `#${club.fifaRank} · ` : ''}OVR {club.rating} · ATA {club.attack}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
