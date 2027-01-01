import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  ChevronRight,
  Globe,
  Newspaper,
  Play,
  Settings,
  Shield,
  Target,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { getClubById } from '../data/clubs';
import { stadiumAudio } from '../game/audio';
import type { LeagueId, PlayerStatsSummary } from '../game/types';
import { EfotbalCrestSvg } from './EfotbalBrand';

interface TitleScreenProps {
  stats?: PlayerStatsSummary;
  onPlay: () => void;
  onCareer: () => void;
  onMultiplayer: () => void;
  onTournaments: () => void;
  onTraining: () => void;
  onQuickTournament?: (scope: 'mixed' | LeagueId) => void;
  onQuickLeague?: (league: 'laliga' | 'premier') => void;
  onOptions: () => void;
  onStats: () => void;
  onExit: () => void;
}

const MENU_HERO_IMAGE = '/assets/aistudio/file_000000003404920eafde40d432ed61e3_d72747d2.png';

const ChampionsStarballSvg: React.FC<{ className?: string }> = ({ className = 'h-10 w-10' }) => (
  <svg
    viewBox="0 0 64 64"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="uclBallGlow" cx="38%" cy="32%" r="65%">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="72%" stopColor="#e2eeff" />
        <stop offset="100%" stopColor="#9ec2ff" />
      </radialGradient>
      <clipPath id="uclBallClip">
        <circle cx="32" cy="32" r="24" />
      </clipPath>
    </defs>
    <circle cx="32" cy="32" r="25" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
    <g clipPath="url(#uclBallClip)">
      <circle cx="32" cy="32" r="24" fill="url(#uclBallGlow)" />
      {/* Interlocking dark-blue star panels forming classic starball silhouette */}
      <polygon points="32,20 35.1,28.5 44,28.5 36.8,33.7 39.5,42 32,36.8 24.5,42 27.2,33.7 20,28.5 28.9,28.5" fill="#08287c" />
      <polygon points="32,4 35,12 43,12 36.5,16.5 38.5,24 32,19.5 25.5,24 27.5,16.5 21,12 29,12" fill="#08287c" />
      <polygon points="56,22 52,30 58,36 49,35 45,42 44,33 36,30 44,26 45,18 50,24" fill="#08287c" />
      <polygon points="8,22 14,24 19,18 20,26 28,30 20,33 19,42 15,35 6,36 12,30" fill="#08287c" />
      <polygon points="20,58 22,50 14,45 23,44 26,36 31,43 39,43 33,49 36,57 28,52" fill="#08287c" />
      <polygon points="44,58 36,52 28,57 31,49 25,43 33,43 38,36 41,44 50,45 42,50" fill="#08287c" />
      {/* Clean white inner star connectors */}
      <circle cx="32" cy="32" r="24" fill="none" stroke="#ffffff" strokeWidth="1.4" opacity="0.9" />
    </g>
  </svg>
);

const LaLigaMarkSvg: React.FC<{ className?: string }> = ({ className = 'h-9 w-9' }) => (
  <svg viewBox="0 0 48 42" className={className} aria-hidden="true">
    {/* Iconic crisp white angular LL monogram */}
    <path d="M18 4 H25.5 L15.5 27 H28 L25 34 H5.5 Z" fill="#ffffff" />
    <path d="M31.5 11 H39 L28 34 H20.5 Z" fill="#ffffff" />
  </svg>
);

const PremierLionSvg: React.FC<{ className?: string }> = ({ className = 'h-10 w-10' }) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
    {/* Crisp crowned lion profile emblem */}
    <path
      d="M21 15 L17 7 L26 12 L32 5 L38 12 L47 7 L43 15 C41 16.5 23 16.5 21 15 Z"
      fill="#ffffff"
    />
    <path
      d="M19 18 C13 21 11 29 14 37 C11 40 12 45 16 46 C15 51 19 56 26 57 C27 54 27 51 25 49 C29 52 36 53 41 49 C46 45 49 38 48 31 C52 29 53 24 49 21 C46 19 41 20 37 19 C31 18 25 18 19 18 Z"
      fill="none"
      stroke="#ffffff"
      strokeWidth="3"
      strokeLinejoin="round"
      strokeLinecap="round"
    />
    <path
      d="M25 26 C29 24 36 24 41 27 L44 33 L39 36 C36 39 32 41 27 40 L25 36"
      fill="none"
      stroke="#ffffff"
      strokeWidth="2.4"
      strokeLinejoin="round"
      strokeLinecap="round"
    />
    <circle cx="33" cy="29.5" r="2.2" fill="#ffffff" />
    <path d="M40 33 L45 34 L42 37.5 Z" fill="#ffffff" />
    <path d="M21 24 C18 29 19 37 22 43" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M28 45 C32 47 36 46 39 43" fill="none" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

const WorldCupTrophyArt: React.FC = () => (
  <svg
    viewBox="0 0 56 88"
    className="h-14 w-9 sm:h-[74px] sm:w-12 [@media(max-height:520px)]:h-11 [@media(max-height:520px)]:w-7 shrink-0 drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="wcGoldBody" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#8a5a05" />
        <stop offset="22%" stopColor="#f5c946" />
        <stop offset="44%" stopColor="#fff3b0" />
        <stop offset="68%" stopColor="#d9940c" />
        <stop offset="100%" stopColor="#6e4404" />
      </linearGradient>
      <radialGradient id="wcGlobe" cx="38%" cy="32%" r="65%">
        <stop offset="0%" stopColor="#fff7c4" />
        <stop offset="45%" stopColor="#eab308" />
        <stop offset="100%" stopColor="#7c4d03" />
      </radialGradient>
    </defs>
    {/* Sculpted globe */}
    <circle cx="28" cy="18" r="13.5" fill="url(#wcGlobe)" />
    <path d="M18 13 C23 11 33 11 38 14" fill="none" stroke="#7c4d03" strokeWidth="1.2" opacity="0.55" />
    <path d="M16 21 C23 18 33 19 40 22" fill="none" stroke="#7c4d03" strokeWidth="1.2" opacity="0.55" />
    <ellipse cx="28" cy="18" rx="6.5" ry="13" fill="none" stroke="#854d0e" strokeWidth="1.1" opacity="0.45" />
    {/* Rising winged torso */}
    <path
      d="M17.5 25 C15 36 18 46 19 56 C19.5 60 18.5 63 17.5 66 H38.5 C37.5 63 36.5 60 37 56 C38 46 41 36 38.5 25 C35 32 31.5 34 28 34 C24.5 34 21 32 17.5 25 Z"
      fill="url(#wcGoldBody)"
    />
    <path d="M22 33 C25 41 25 51 24 62" fill="none" stroke="#fff3b0" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
    <path d="M34 33 C31 41 31 51 32 62" fill="none" stroke="#78350f" strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
    {/* Base with twin malachite green bands */}
    <path d="M16.5 66 H39.5 L41 70 H15 Z" fill="url(#wcGoldBody)" />
    <rect x="14" y="70" width="28" height="3.2" rx="1" fill="#14532d" />
    <rect x="13.5" y="73.2" width="29" height="3.4" rx="0.8" fill="url(#wcGoldBody)" />
    <rect x="12.5" y="76.6" width="31" height="3.2" rx="1" fill="#15803d" />
    <rect x="11.5" y="79.8" width="33" height="4.2" rx="1.2" fill="url(#wcGoldBody)" />
  </svg>
);

export const TitleScreen: React.FC<TitleScreenProps> = ({
  stats,
  onPlay,
  onCareer,
  onMultiplayer,
  onTournaments,
  onTraining,
  onQuickTournament,
  onQuickLeague,
  onOptions,
  onStats,
  onExit,
}) => {
  const [heroLoaded, setHeroLoaded] = useState(true);
  const [showNews, setShowNews] = useState(false);

  useEffect(() => {
    if (!showNews) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowNews(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showNews]);

  const trigger = (fn: () => void, sfx: 'start' | 'click' = 'click') => {
    stadiumAudio.unlock();
    stadiumAudio.playUi(sfx);
    fn();
  };
  const hover = () => stadiumAudio.playUi('hover');

  const navItems = [
    { label: 'Modo Carrera', icon: Shield, onClick: () => trigger(onCareer), testId: 'btn-career' },
    { label: 'Multijugador', icon: Users, onClick: () => trigger(onMultiplayer), testId: 'btn-multiplayer' },
    { label: 'Torneos', icon: Trophy, onClick: () => trigger(onTournaments), testId: 'btn-tournaments' },
    { label: 'Entrenamiento', icon: Target, onClick: () => trigger(onTraining), testId: 'btn-training' },
    { label: 'Noticias', icon: Newspaper, onClick: () => trigger(() => setShowNews(true)), testId: 'btn-news' },
  ];

  const handleChampions = () => {
    if (onQuickTournament) onQuickTournament('mixed');
    else onTournaments();
  };
  const handleLaLiga = () => {
    if (onQuickLeague) onQuickLeague('laliga');
    else onPlay();
  };
  const handlePremier = () => {
    if (onQuickLeague) onQuickLeague('premier');
    else onPlay();
  };
  const handleWorldCup = () => {
    if (onQuickTournament) onQuickTournament('nations');
    else onTournaments();
  };

  return (
    <div className="fixed inset-0 z-10 overflow-y-auto sm:overflow-hidden bg-[#04080e] text-white select-none">
      {/* Full-bleed Hero Artwork (stadium + footballer) */}
      {heroLoaded ? (
        <img
          src={MENU_HERO_IMAGE}
          alt="Estadio y futbolista EFOTBAL 26"
          onError={() => setHeroLoaded(false)}
          referrerPolicy="no-referrer"
          className="pointer-events-none fixed inset-0 h-full w-full object-cover object-[60%_18%] sm:object-[54%_18%]"
          draggable={false}
        />
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_68%_28%,rgba(14,72,140,0.45)_0%,rgba(4,10,20,0.95)_58%,#03060a_100%)]"
        />
      )}

      {/* Portrait full-width balanced scrim so the footballer stays centered without harsh vertical cut */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 sm:hidden"
        style={{
          background:
            'linear-gradient(180deg, rgba(4,8,14,0.78) 0%, rgba(4,8,14,0.42) 32%, rgba(4,8,14,0.74) 58%, rgba(3,6,10,0.99) 76%, rgba(3,6,10,1) 100%)',
        }}
      />

      {/* Landscape & Desktop left rail scrim concealing baked-in left menu cleanly */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-y-0 left-0 hidden sm:block sm:w-[44%] md:w-[40%] lg:w-[37%]"
        style={{
          background:
            'linear-gradient(90deg, rgba(3,6,10,0.99) 0%, rgba(4,8,14,0.98) 62%, rgba(5,10,16,0.88) 80%, rgba(5,10,16,0) 100%)',
        }}
      />

      {/* Bottom card strip scrim cleanly concealing baked-in competition cards */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 hidden sm:block h-[40%] lg:h-[38%] [@media(max-height:520px)]:h-[44%]"
        style={{
          background:
            'linear-gradient(0deg, rgba(3,6,10,1) 0%, rgba(3,6,10,0.99) 68%, rgba(4,8,14,0.88) 84%, rgba(5,10,16,0) 100%)',
        }}
      />

      {/* Top-right vignette cleanly concealing baked-in circular stats/settings icons */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed right-0 top-0 h-24 w-44 sm:h-28 sm:w-52"
        style={{
          background:
            'radial-gradient(circle at 82% 28%, rgba(4,7,12,0.96) 0%, rgba(4,7,12,0.78) 52%, rgba(4,7,12,0) 100%)',
        }}
      />

      {/* Electric green diagonal accent slashes matching the visual energy */}
      <svg
        className="pointer-events-none fixed left-0 top-0 h-36 w-36 sm:h-48 sm:w-48 opacity-95"
        viewBox="0 0 180 180"
        aria-hidden="true"
      >
        <polygon points="0,0 28,0 0,36" fill="#00ff85" />
        <polygon points="40,0 58,0 0,78 0,56" fill="#00ff85" opacity="0.88" />
        <polygon points="68,0 74,0 0,100 0,92" fill="#00e676" opacity="0.52" />
      </svg>
      <svg
        className="pointer-events-none fixed bottom-0 right-0 h-28 w-36 sm:h-36 sm:w-44 opacity-90"
        viewBox="0 0 160 128"
        aria-hidden="true"
      >
        <polygon points="160,52 160,128 92,128" fill="#00ff85" opacity="0.28" />
        <polygon points="160,82 160,128 118,128" fill="#00ff85" opacity="0.68" />
      </svg>

      {/* Interactive Main Menu Layout */}
      <div className="relative z-10 flex min-h-full sm:h-full flex-col justify-between px-3.5 sm:px-6 lg:px-8 pt-3 sm:pt-4 lg:pt-5 pb-3 sm:pb-3.5 [@media(max-height:520px)]:px-3.5 [@media(max-height:520px)]:pt-2 [@media(max-height:520px)]:pb-1.5">
        {/* Top Row: Brand Lockup (left) + Stats & Settings Circular Controls (right) */}
        <header className="flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3.5 [@media(max-height:520px)]:gap-2">
            <div className="flex h-12 w-12 sm:h-16 sm:w-16 [@media(max-height:520px)]:h-9 [@media(max-height:520px)]:w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-[0_6px_22px_rgba(0,0,0,0.6)]">
              <EfotbalCrestSvg className="h-8 w-8 sm:h-11 sm:w-11 [@media(max-height:520px)]:h-6 [@media(max-height:520px)]:w-6" />
            </div>
            <div className="leading-[0.86] ef-pop-in">
              <div className="font-display text-3xl sm:text-5xl [@media(max-height:520px)]:text-2xl font-black italic tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.7)]">
                EFOTBAL
              </div>
              <div className="font-display text-3xl sm:text-5xl [@media(max-height:520px)]:text-2xl font-black italic tracking-tight text-[#00ff85] drop-shadow-[0_0_18px_rgba(0,255,133,0.45)]">
                26
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => trigger(onStats)}
              onMouseEnter={hover}
              aria-label="Estadísticas"
              data-testid="icon-stats"
              className="flex h-10 w-10 sm:h-11 sm:w-11 [@media(max-height:520px)]:h-8 [@media(max-height:520px)]:w-8 cursor-pointer items-center justify-center rounded-full border border-white/45 bg-[#0a121b]/82 backdrop-blur-sm text-white transition hover:border-[#00ff85] hover:text-[#00ff85] active:scale-95 shadow-[0_4px_14px_rgba(0,0,0,0.5)]"
            >
              <BarChart3 className="h-5 w-5 sm:h-5.5 sm:w-5.5 [@media(max-height:520px)]:h-4 [@media(max-height:520px)]:w-4" />
            </button>
            <button
              type="button"
              onClick={() => trigger(onOptions)}
              onMouseEnter={hover}
              aria-label="Opciones"
              data-testid="icon-options"
              className="flex h-10 w-10 sm:h-11 sm:w-11 [@media(max-height:520px)]:h-8 [@media(max-height:520px)]:w-8 cursor-pointer items-center justify-center rounded-full border border-white/45 bg-[#0a121b]/82 backdrop-blur-sm text-white transition hover:border-[#00ff85] hover:text-[#00ff85] active:scale-95 shadow-[0_4px_14px_rgba(0,0,0,0.5)]"
            >
              <Settings className="h-5 w-5 sm:h-5.5 sm:w-5.5 [@media(max-height:520px)]:h-4 [@media(max-height:520px)]:w-4" />
            </button>
          </div>
        </header>

        {/* Left Navigation Stack */}
        <main className="flex flex-1 items-center py-3 sm:py-1 [@media(max-height:520px)]:py-0.5">
          <nav
            aria-label="Menú principal"
            className="flex w-full max-w-[300px] sm:max-w-[328px] [@media(max-height:520px)]:max-w-[248px] flex-col gap-1.5 sm:gap-2 [@media(max-height:520px)]:gap-0.5"
          >
            {/* Primary Neon-Green Hero Button: Jugar */}
            <button
              type="button"
              onClick={() => trigger(onPlay, 'start')}
              onMouseEnter={hover}
              data-testid="btn-play"
              className="group flex h-[56px] sm:h-[64px] [@media(max-height:520px)]:h-[42px] w-full cursor-pointer items-center justify-between rounded-lg border-2 border-[#b7ffd8]/95 bg-gradient-to-r from-[#00df6f] via-[#00ff85] to-[#1cf58a] px-4 sm:px-5 text-left text-[#04110b] shadow-[0_0_28px_rgba(0,255,133,0.45)] transition duration-150 hover:scale-[1.02] hover:brightness-105 active:scale-[0.99]"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Play className="h-5 w-5 sm:h-6 sm:w-6 [@media(max-height:520px)]:h-4.5 [@media(max-height:520px)]:w-4.5 fill-[#04110b] text-[#04110b] shrink-0" />
                <div className="min-w-0 leading-tight">
                  <div className="font-display text-2xl sm:text-[1.95rem] [@media(max-height:520px)]:text-xl font-black tracking-wide leading-none whitespace-nowrap">
                    Jugar
                  </div>
                  <div className="text-[11px] sm:text-xs [@media(max-height:520px)]:hidden font-semibold text-[#052917]/90 mt-0.5 whitespace-nowrap">
                    Disfruta del fútbol
                  </div>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 sm:h-6 sm:w-6 stroke-[3] text-[#04110b] shrink-0 transition-transform group-hover:translate-x-1" />
            </button>

            {/* Secondary Clean Navigation Rows */}
            <div className="mt-1 flex flex-col gap-0.5 sm:gap-1 [@media(max-height:520px)]:mt-0.5 [@media(max-height:520px)]:gap-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    onMouseEnter={hover}
                    data-testid={item.testId}
                    className="group flex h-[42px] sm:h-[44px] [@media(max-height:520px)]:h-[29px] w-full cursor-pointer items-center gap-3.5 rounded-md px-3 sm:px-4 text-left text-white/95 transition duration-150 hover:bg-white/10 hover:translate-x-1 active:scale-[0.99]"
                  >
                    <Icon className="h-5 w-5 [@media(max-height:520px)]:h-4 [@media(max-height:520px)]:w-4 shrink-0 text-white transition group-hover:text-[#00ff85]" />
                    <span className="font-display text-lg sm:text-[1.35rem] [@media(max-height:520px)]:text-base font-bold tracking-wide whitespace-nowrap transition group-hover:text-[#00ff85]">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        </main>

        {/* Bottom Competition Shortcut Strip (Exact Order & Distinct Identities) + A / B Controls */}
        <footer className="flex flex-col gap-2 sm:gap-2.5 [@media(max-height:520px)]:gap-1.5 shrink-0">
          <div className="grid grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1.2fr] [@media(max-height:520px)]:grid-cols-[1fr_1fr_1fr_1.2fr] gap-2 sm:gap-3 [@media(max-height:520px)]:gap-2">
            {/* 1. UEFA Champions League (Royal Blue + Starball) */}
            <button
              type="button"
              onClick={() => trigger(handleChampions, 'start')}
              onMouseEnter={hover}
              data-testid="card-champions"
              aria-label="UEFA Champions League - Compite en la Champions"
              className="group relative flex h-[104px] sm:h-[124px] [@media(max-height:520px)]:h-[70px] min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-lg border border-sky-400/75 bg-gradient-to-br from-[#05164f] via-[#0b41c9] to-[#041440] px-2.5 sm:px-3.5 pt-2 sm:pt-2.5 pb-1.5 sm:pb-2 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:pt-1.5 [@media(max-height:520px)]:pb-1 text-left shadow-[0_10px_24px_rgba(0,0,0,0.65)] transition duration-150 hover:scale-[1.02] hover:border-sky-300"
            >
              {/* Glossy royal-blue diagonal highlight */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rotate-45 bg-gradient-to-b from-sky-300/35 to-transparent"
              />
              <div className="relative flex flex-1 min-h-0 flex-col items-center justify-center gap-0.5 [@media(max-height:520px)]:flex-row [@media(max-height:520px)]:gap-1.5">
                <ChampionsStarballSvg className="h-9 w-9 sm:h-11 sm:w-11 [@media(max-height:520px)]:h-7 [@media(max-height:520px)]:w-7 shrink-0 drop-shadow-[0_2px_10px_rgba(255,255,255,0.35)]" />
                <div className="font-display text-center [@media(max-height:520px)]:text-left leading-[0.95] uppercase tracking-wider text-white">
                  <div className="text-[11px] sm:text-[13px] [@media(max-height:520px)]:text-[10px] font-black whitespace-nowrap">
                    CHAMPIONS
                  </div>
                  <div className="text-[10px] sm:text-[12px] [@media(max-height:520px)]:text-[9px] font-bold text-sky-100 whitespace-nowrap">
                    LEAGUE
                  </div>
                </div>
              </div>
              <div className="relative flex items-center justify-between gap-1 text-[10.5px] sm:text-xs [@media(max-height:520px)]:text-[9.5px] font-bold text-white leading-none">
                <span className="truncate">Compite en la Champions</span>
                <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 [@media(max-height:520px)]:h-3 [@media(max-height:520px)]:w-3 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>

            {/* 2. LaLiga (Crimson Red + Angular White LL Emblem) */}
            <button
              type="button"
              onClick={() => trigger(handleLaLiga, 'start')}
              onMouseEnter={hover}
              data-testid="card-laliga"
              aria-label="LaLiga - Vive LaLiga"
              className="group relative flex h-[104px] sm:h-[124px] [@media(max-height:520px)]:h-[70px] min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-lg border border-rose-400/70 bg-gradient-to-br from-[#3a0512] via-[#b8112a] to-[#4b0615] px-2.5 sm:px-3.5 pt-2 sm:pt-2.5 pb-1.5 sm:pb-2 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:pt-1.5 [@media(max-height:520px)]:pb-1 text-left shadow-[0_10px_24px_rgba(0,0,0,0.65)] transition duration-150 hover:scale-[1.02] hover:border-rose-300"
            >
              {/* Glossy crimson diagonal highlight */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-5 -top-5 h-24 w-24 rotate-45 bg-gradient-to-b from-rose-300/40 to-transparent"
              />
              <div className="relative flex flex-1 min-h-0 flex-col items-center justify-center gap-0.5 [@media(max-height:520px)]:flex-row [@media(max-height:520px)]:gap-1.5">
                <LaLigaMarkSvg className="h-9 w-10 sm:h-11 sm:w-12 [@media(max-height:520px)]:h-7 [@media(max-height:520px)]:w-8 shrink-0 drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]" />
                <span className="font-display text-lg sm:text-[22px] [@media(max-height:520px)]:text-sm font-black tracking-[0.06em] text-white leading-none whitespace-nowrap">
                  LALIGA
                </span>
              </div>
              <div className="relative flex items-center justify-between gap-1 text-[10.5px] sm:text-xs [@media(max-height:520px)]:text-[9.5px] font-bold text-white leading-none">
                <span className="truncate">Vive LaLiga</span>
                <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 [@media(max-height:520px)]:h-3 [@media(max-height:520px)]:w-3 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>

            {/* 3. Premier League (Royal Violet / Purple + Crowned Lion Emblem) */}
            <button
              type="button"
              onClick={() => trigger(handlePremier, 'start')}
              onMouseEnter={hover}
              data-testid="card-premier"
              aria-label="Premier League - Juega la Premier"
              className="group relative flex h-[104px] sm:h-[124px] [@media(max-height:520px)]:h-[70px] min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-lg border border-purple-400/75 bg-gradient-to-br from-[#240742] via-[#7c18b5] to-[#340b59] px-2.5 sm:px-3.5 pt-2 sm:pt-2.5 pb-1.5 sm:pb-2 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:pt-1.5 [@media(max-height:520px)]:pb-1 text-left shadow-[0_10px_24px_rgba(0,0,0,0.65)] transition duration-150 hover:scale-[1.02] hover:border-purple-300"
            >
              {/* Glossy magenta-violet diagonal highlight */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rotate-45 bg-gradient-to-b from-fuchsia-300/38 to-transparent"
              />
              <div className="relative flex flex-1 min-h-0 items-center justify-center gap-1.5 sm:gap-2.5">
                <PremierLionSvg className="h-9 w-9 sm:h-12 sm:w-12 [@media(max-height:520px)]:h-7 [@media(max-height:520px)]:w-7 shrink-0 drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]" />
                <div className="font-display text-[17px] sm:text-[23px] [@media(max-height:520px)]:text-sm font-black leading-[0.94] text-white">
                  <div className="whitespace-nowrap">Premier</div>
                  <div className="whitespace-nowrap">League</div>
                </div>
              </div>
              <div className="relative flex items-center justify-between gap-1 text-[10.5px] sm:text-xs [@media(max-height:520px)]:text-[9.5px] font-bold text-white leading-none">
                <span className="truncate">Juega la Premier</span>
                <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 [@media(max-height:520px)]:h-3 [@media(max-height:520px)]:w-3 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>

            {/* 4. Copa del Mundo 2026 (Gold / Amber + Golden World Cup Trophy) */}
            <button
              type="button"
              onClick={() => trigger(handleWorldCup, 'start')}
              onMouseEnter={hover}
              data-testid="card-worldcup"
              aria-label="Copa del Mundo 2026 - Vive el Mundial"
              className="group relative flex h-[104px] sm:h-[124px] [@media(max-height:520px)]:h-[70px] min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-lg border border-amber-300/85 bg-gradient-to-br from-[#5d4307] via-[#c79210] to-[#281d05] px-2.5 sm:px-3.5 pt-2 sm:pt-2.5 pb-1.5 sm:pb-2 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:pt-1.5 [@media(max-height:520px)]:pb-1 text-left shadow-[0_10px_24px_rgba(0,0,0,0.65)] transition duration-150 hover:scale-[1.02] hover:border-amber-200"
            >
              {/* Warm golden radial halo behind trophy */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-4 top-0 h-full w-28 bg-[radial-gradient(circle_at_40%_45%,rgba(254,240,138,0.45)_0%,rgba(234,179,8,0)_70%)]"
              />
              {/* Subtle top-right diagonal dark-gold sheen */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-5 -top-5 h-24 w-24 rotate-45 bg-gradient-to-b from-amber-200/35 to-transparent"
              />
              <div className="relative flex flex-1 min-h-0 items-center justify-center gap-1.5 sm:gap-3">
                <WorldCupTrophyArt />
                <div className="min-w-0 leading-none text-center sm:text-left">
                  <div className="font-display text-[9px] sm:text-[13px] [@media(max-height:520px)]:text-[8.5px] font-black tracking-wide text-white uppercase whitespace-nowrap">
                    COPA DEL MUNDIAL
                  </div>
                  <div className="font-display text-2xl sm:text-[34px] [@media(max-height:520px)]:text-lg font-black text-white tabular-nums leading-[0.95] mt-0.5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]">
                    2026
                  </div>
                </div>
              </div>
              <div className="relative flex items-center justify-between gap-1 text-[10.5px] sm:text-xs [@media(max-height:520px)]:text-[9.5px] font-bold text-white leading-none">
                <span className="truncate">Vive el Mundial</span>
                <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 [@media(max-height:520px)]:h-3 [@media(max-height:520px)]:w-3 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>
          </div>

          {/* Bottom Console Hints (Clickable: A = Seleccionar, B = Salir) */}
          <div className="flex items-center justify-between gap-3 pt-0.5">
            <div className="flex items-center gap-4 sm:gap-5">
              <button
                type="button"
                onClick={() => trigger(onPlay, 'start')}
                onMouseEnter={hover}
                data-testid="hint-select"
                className="flex min-h-[32px] cursor-pointer items-center gap-2 text-xs sm:text-sm font-semibold text-white/95 transition hover:text-white"
              >
                <span className="flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-full bg-[#00e65b] font-display text-xs font-black text-[#04110b] shadow-[0_0_10px_rgba(0,230,91,0.45)]">
                  A
                </span>
                <span>Seleccionar</span>
              </button>
              <button
                type="button"
                onClick={() => trigger(onExit)}
                onMouseEnter={hover}
                data-testid="btn-exit"
                className="flex min-h-[32px] cursor-pointer items-center gap-2 text-xs sm:text-sm font-semibold text-white/95 transition hover:text-white"
              >
                <span className="flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-full bg-[#e11d48] font-display text-xs font-black text-white shadow-[0_0_10px_rgba(225,29,72,0.45)]">
                  B
                </span>
                <span>Salir</span>
              </button>
            </div>
            <div className="hidden sm:flex items-center gap-2 text-[11px] font-medium text-white/65 whitespace-nowrap">
              <Globe className="h-3.5 w-3.5 text-[#00ff85]" />
              <span>LaLiga · Premier League · 62 Selecciones FIFA 2026</span>
            </div>
          </div>
        </footer>
      </div>

      {/* Noticias Modal (Real highlights & user match summary) */}
      {showNews && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
          onClick={() => setShowNews(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Noticias EFOTBAL 26"
        >
          <div
            className="w-full max-w-2xl rounded-xl border border-white/15 bg-[#090f17] p-5 sm:p-6 shadow-2xl ef-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-black italic uppercase tracking-wide text-white leading-none">
                  Noticias <span className="text-[#00ff85]">EFOTBAL 26</span>
                </h2>
                <p className="text-xs text-white/60 mt-1">Novedades de temporada y tu resumen de resultados</p>
              </div>
              <button
                type="button"
                onClick={() => setShowNews(false)}
                aria-label="Cerrar noticias"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/5 text-white hover:border-[#00ff85] hover:text-[#00ff85]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="mt-4 max-h-[60vh] overflow-y-auto scroll-sleek space-y-3 pr-1">
              <div className="rounded-lg border border-amber-300/35 bg-gradient-to-r from-[#2b2006]/90 to-[#11151d] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-widest text-amber-300">Mundial 2026</div>
                  <div className="font-display text-xl font-black text-white mt-0.5">62 selecciones del ranking FIFA junio 2026</div>
                  <p className="text-xs text-white/70 mt-1">Ya puedes competir en eliminación directa con Argentina, Francia, España, Inglaterra, Brasil, Túnez, Irak y más.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowNews(false);
                    trigger(handleWorldCup, 'start');
                  }}
                  className="cursor-pointer rounded-md bg-amber-400 px-3.5 py-2 font-display text-sm font-black uppercase text-[#171103] hover:brightness-105 whitespace-nowrap"
                >
                  Ir al Mundial
                </button>
              </div>

              <div className="rounded-lg border border-[#00ff85]/30 bg-[#0d1518] p-4">
                <div className="text-[11px] font-bold uppercase tracking-widest text-[#00ff85]">Jugabilidad</div>
                <div className="font-display text-xl font-black text-white mt-0.5">Tiros libres y penales táctiles + nuevos controles</div>
                <p className="text-xs text-white/70 mt-1">Toca la portería o un compañero para apuntar tu falta y dispara con los botones circulares. En partido, disfruta el nuevo panel de acciones y placa del jugador controlado.</p>
              </div>

              {stats && stats.played > 0 && (
                <div className="rounded-lg border border-white/12 bg-white/5 p-4">
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="text-[11px] font-bold uppercase tracking-widest text-sky-300">Tu Historial</div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNews(false);
                        trigger(onStats);
                      }}
                      className="cursor-pointer text-xs font-bold text-[#00ff85] hover:underline whitespace-nowrap"
                    >
                      Ver todo
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
                    <div>
                      <div className="font-display text-2xl font-black text-white leading-none">{stats.played}</div>
                      <div className="text-[10px] text-white/55 mt-0.5">Partidos</div>
                    </div>
                    <div>
                      <div className="font-display text-2xl font-black text-[#00ff85] leading-none">{stats.won}</div>
                      <div className="text-[10px] text-white/55 mt-0.5">Victorias</div>
                    </div>
                    <div>
                      <div className="font-display text-2xl font-black text-amber-300 leading-none">{stats.drawn}</div>
                      <div className="text-[10px] text-white/55 mt-0.5">Empates</div>
                    </div>
                    <div>
                      <div className="font-display text-2xl font-black text-white leading-none">{stats.goalsFor}</div>
                      <div className="text-[10px] text-white/55 mt-0.5">Goles</div>
                    </div>
                  </div>
                  {stats.recent.length > 0 && (
                    <div className="mt-3 border-t border-white/10 pt-2.5 space-y-1 text-xs text-white/80 tabular-nums">
                      {stats.recent.slice(0, 3).map((m) => (
                        <div key={m.id} className="flex items-center justify-between">
                          <span className="truncate">{getClubById(m.homeClubId).shortName} vs {getClubById(m.awayClubId).shortName}</span>
                          <span className="font-display text-sm font-black text-white">{m.homeScore} — {m.awayScore}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
