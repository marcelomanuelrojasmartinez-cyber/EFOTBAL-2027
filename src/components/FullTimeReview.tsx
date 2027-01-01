import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Home, RotateCcw } from 'lucide-react';
import type { Club, MatchEventItem, MatchHudSnapshot } from '../game/types';
import { ClubCrest } from './ClubCrest';

interface FullTimeReviewProps {
  hud: MatchHudSnapshot;
  homeClub: Club;
  awayClub: Club;
  onRestart: () => void;
  onExitToMenu: () => void;
}

interface StatBarRow {
  label: string;
  homeVal: number;
  awayVal: number;
  homeText: string;
  awayText: string;
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function getLuminance([r, g, b]: [number, number, number]): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function colorDistance(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function liftForDarkBg(rgb: [number, number, number]): [number, number, number] {
  const lum = getLuminance(rgb);
  if (lum >= 0.28) return rgb;
  // Blend dark kit colors upward so comparative bars stay vivid on dark stadium glass
  const factor = Math.min(0.62, (0.34 - lum) * 1.9);
  return [
    rgb[0] + (235 - rgb[0]) * factor,
    rgb[1] + (235 - rgb[1]) * factor,
    rgb[2] + (235 - rgb[2]) * factor,
  ];
}

/**
 * Picks high-contrast comparative bar colors derived from the two clubs' kits,
 * falling back cleanly to the reference broadcast red (#e6332f) and yellow (#f5df38)
 * when a color is missing or both teams look too similar.
 */
function pickBarColors(homeHex: string, awayHex: string): { home: string; away: string } {
  const rawHome = parseHexRgb(homeHex);
  const rawAway = parseHexRgb(awayHex);
  if (!rawHome || !rawAway) return { home: '#e6332f', away: '#f5df38' };

  const h = liftForDarkBg(rawHome);
  const a = liftForDarkBg(rawAway);
  if (colorDistance(h, a) < 95) {
    return { home: '#e6332f', away: '#f5df38' };
  }
  return { home: rgbToHex(h[0], h[1], h[2]), away: rgbToHex(a[0], a[1], a[2]) };
}

function BallIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      className="shrink-0 text-white"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" fill="currentColor" opacity="0.96" />
      <polygon points="12,6.5 16,9.4 14.5,14 9.5,14 8,9.4" fill="#17191c" />
      <path d="M12 2v4.5M16 9.4l4.8-1.4M14.5 14l2.8 5.2M9.5 14l-2.8 5.2M8 9.4L3.2 8" stroke="#17191c" strokeWidth="1.5" />
    </svg>
  );
}

function CardIcon({ color }: { color: 'yellow' | 'red' }) {
  return (
    <span
      className={`inline-block h-[13px] w-[10px] shrink-0 rounded-[2px] -rotate-[8deg] shadow-sm ${
        color === 'yellow' ? 'bg-[#f5d538]' : 'bg-[#ea2b36]'
      }`}
      aria-hidden="true"
    />
  );
}

function EventIcon({ item }: { item: MatchEventItem }) {
  if (item.type === 'goal') return <BallIcon />;
  if (item.type === 'yellow_card') return <CardIcon color="yellow" />;
  return <CardIcon color="red" />;
}

function formatEventTag(item: MatchEventItem): string | null {
  if (item.type === 'goal') {
    if (item.goalKind === 'penalty') return 'Pen.';
    if (item.goalKind === 'free_kick') return 'T. libre';
    return null;
  }
  if (item.type === 'red_card') {
    return item.isDoubleYellow ? '2ª amarilla' : 'Roja';
  }
  if (item.type === 'yellow_card') return 'Amarilla';
  return null;
}

export function FullTimeReview({
  hud,
  homeClub,
  awayClub,
  onRestart,
  onExitToMenu,
}: FullTimeReviewProps) {
  const [barsReady, setBarsReady] = useState(false);
  const [reviewTab, setReviewTab] = useState<'summary' | 'ratings'>('summary');

  useEffect(() => {
    const raf = requestAnimationFrame(() => setBarsReady(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const barColors = useMemo(
    () => pickBarColors(hud.homePrimary || homeClub.kit.primary, hud.awayPrimary || awayClub.kit.primary),
    [hud.homePrimary, hud.awayPrimary, homeClub.kit.primary, awayClub.kit.primary],
  );

  const totalPoss = hud.stats.homePossessionTime + hud.stats.awayPossessionTime;
  const homePossPct = totalPoss > 0 ? Math.round((hud.stats.homePossessionTime / totalPoss) * 100) : 50;
  const awayPossPct = totalPoss > 0 ? 100 - homePossPct : 50;

  const homePassAtt = Math.max(hud.stats.homePasses, hud.stats.homePassAttempts ?? 0);
  const awayPassAtt = Math.max(hud.stats.awayPasses, hud.stats.awayPassAttempts ?? 0);
  const homePassAcc = homePassAtt > 0 ? Math.round((hud.stats.homePasses / homePassAtt) * 100) : 0;
  const awayPassAcc = awayPassAtt > 0 ? Math.round((hud.stats.awayPasses / awayPassAtt) * 100) : 0;

  const homeRecoveries = hud.stats.homeRecoveries ?? 0;
  const awayRecoveries = hud.stats.awayRecoveries ?? 0;
  const homeBlocks = hud.stats.homeBlocks ?? 0;
  const awayBlocks = hud.stats.awayBlocks ?? 0;

  const statRows: StatBarRow[] = [
    {
      label: 'Tiros',
      homeVal: hud.stats.homeShots,
      awayVal: hud.stats.awayShots,
      homeText: `${hud.stats.homeShots}`,
      awayText: `${hud.stats.awayShots}`,
    },
    {
      label: 'Tiros a puerta',
      homeVal: hud.stats.homeShotsOnTarget,
      awayVal: hud.stats.awayShotsOnTarget,
      homeText: `${hud.stats.homeShotsOnTarget}`,
      awayText: `${hud.stats.awayShotsOnTarget}`,
    },
    {
      label: 'Faltas',
      homeVal: hud.stats.homeFouls,
      awayVal: hud.stats.awayFouls,
      homeText: `${hud.stats.homeFouls}`,
      awayText: `${hud.stats.awayFouls}`,
    },
    {
      label: 'Tarjetas amarillas',
      homeVal: hud.stats.homeYellowCards,
      awayVal: hud.stats.awayYellowCards,
      homeText: `${hud.stats.homeYellowCards}`,
      awayText: `${hud.stats.awayYellowCards}`,
    },
    {
      label: 'Tarjetas rojas',
      homeVal: hud.stats.homeRedCards,
      awayVal: hud.stats.awayRedCards,
      homeText: `${hud.stats.homeRedCards}`,
      awayText: `${hud.stats.awayRedCards}`,
    },
    {
      label: 'Posesión',
      homeVal: homePossPct,
      awayVal: awayPossPct,
      homeText: `${homePossPct}%`,
      awayText: `${awayPossPct}%`,
    },
    {
      label: 'Pases completados',
      homeVal: hud.stats.homePasses,
      awayVal: hud.stats.awayPasses,
      homeText: `${hud.stats.homePasses}`,
      awayText: `${hud.stats.awayPasses}`,
    },
    {
      label: 'Precisión de pases',
      homeVal: homePassAcc,
      awayVal: awayPassAcc,
      homeText: `${homePassAcc}%`,
      awayText: `${awayPassAcc}%`,
    },
    {
      label: 'Córners',
      homeVal: hud.stats.homeCorners,
      awayVal: hud.stats.awayCorners,
      homeText: `${hud.stats.homeCorners}`,
      awayText: `${hud.stats.awayCorners}`,
    },
    {
      label: 'Paradas del portero',
      homeVal: hud.stats.homeSaves,
      awayVal: hud.stats.awaySaves,
      homeText: `${hud.stats.homeSaves}`,
      awayText: `${hud.stats.awaySaves}`,
    },
    {
      label: 'Recuperaciones',
      homeVal: homeRecoveries,
      awayVal: awayRecoveries,
      homeText: `${homeRecoveries}`,
      awayText: `${awayRecoveries}`,
    },
    {
      label: 'Bloqueos',
      homeVal: homeBlocks,
      awayVal: awayBlocks,
      homeText: `${homeBlocks}`,
      awayText: `${awayBlocks}`,
    },
    {
      label: 'Fueras de juego',
      homeVal: hud.stats.homeOffsides,
      awayVal: hud.stats.awayOffsides,
      homeText: `${hud.stats.homeOffsides}`,
      awayText: `${hud.stats.awayOffsides}`,
    },
  ];

  // Real chronological match events (never truncated)
  const sortedTimeline = useMemo(() => {
    const source =
      hud.timeline && hud.timeline.length > 0
        ? hud.timeline
        : [...hud.events]
            .reverse()
            .filter((e) => e.type === 'goal' || e.type === 'yellow_card' || e.type === 'red_card');
    return source
      .map((item, idx) => ({ item, idx }))
      .sort((a, b) => a.item.minute - b.item.minute || a.idx - b.idx)
      .map((x) => x.item);
  }, [hud.timeline, hud.events]);

  const homeEvents = sortedTimeline.filter((e) => e.team === 'home');
  const awayEvents = sortedTimeline.filter((e) => e.team === 'away');
  const hasAnyEvent = homeEvents.length > 0 || awayEvents.length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Final del partido"
      className="fixed inset-0 z-40 pointer-events-auto flex flex-col bg-[#0d0e11]/80 backdrop-blur-md text-white select-none ef-pop-in"
    >
      {/* Subtle dark stadium vignette matching broadcast review aesthetic */}
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            'radial-gradient(ellipse at 50% 18%, rgba(245, 223, 56, 0.08) 0%, rgba(12, 13, 16, 0.45) 48%, rgba(7, 8, 10, 0.90) 100%)',
        }}
      />

      {/* Vertically Scrollable Review Container */}
      <div className="flex-1 overflow-y-auto scroll-sleek px-4 sm:px-8 pt-5 pb-6">
        <div className="mx-auto w-full max-w-4xl">
          {/* 1. Top Broadcast Title */}
          <header className="text-center">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-[0.14em] text-[#f5df38]">
              Final del Partido
            </h1>
            <div className="mt-1.5 flex items-center justify-center gap-2 text-xs text-white/65 tabular-nums">
              <span>{homeClub.shortName} vs {awayClub.shortName}</span>
              <span aria-hidden="true">·</span>
              <span>{hud.minute}&apos;</span>
              {hud.shootoutSummary && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#f5df38] font-semibold">{hud.shootoutSummary}</span>
                </>
              )}
            </div>
            {(hud.playerRatings?.length ?? 0) > 0 && (
              <div className="mt-4 inline-flex items-center gap-1 p-1 rounded-lg bg-white/8 border border-white/10">
                <button
                  type="button"
                  onClick={() => setReviewTab('summary')}
                  className={`min-h-[36px] px-4 rounded-md text-xs font-bold uppercase tracking-wider cursor-pointer transition ${
                    reviewTab === 'summary' ? 'bg-[#f5df38] text-[#121210]' : 'text-white/75 hover:text-white'
                  }`}
                >
                  Resumen
                </button>
                <button
                  type="button"
                  onClick={() => setReviewTab('ratings')}
                  className={`min-h-[36px] px-4 rounded-md text-xs font-bold uppercase tracking-wider cursor-pointer transition ${
                    reviewTab === 'ratings' ? 'bg-[#f5df38] text-[#121210]' : 'text-white/75 hover:text-white'
                  }`}
                >
                  Calificaciones (0–10)
                </button>
              </div>
            )}
          </header>

          {reviewTab === 'summary' ? (
          <>
          {/* 2. Scoreboard Hero Row */}
          <section
            aria-label="Resultado final"
            className="mt-6 sm:mt-8 grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-7"
          >
            {/* Home Team */}
            <div className="flex items-center justify-end gap-2.5 sm:gap-4 min-w-0">
              <span className="font-display text-xl sm:text-3xl font-bold tracking-wide text-white text-right truncate">
                {homeClub.shortName}
              </span>
              <ClubCrest
                club={homeClub}
                size={60}
                className="w-11 h-11 sm:w-[60px] sm:h-[60px] drop-shadow-[0_6px_16px_rgba(0,0,0,0.65)]"
              />
            </div>

            {/* Big Center Score */}
            <div className="text-center px-1 sm:px-4">
              <div className="font-display text-5xl sm:text-7xl font-black leading-none tracking-tight text-white tabular-nums whitespace-nowrap">
                {hud.homeScore}
                <span className="mx-2 sm:mx-3.5 text-white/55 font-bold">-</span>
                {hud.awayScore}
              </div>
              {hud.shootoutSummary && (
                <div className="mt-1.5 font-display text-sm sm:text-base font-bold uppercase tracking-wider text-[#f5df38] tabular-nums">
                  {hud.shootoutSummary}
                </div>
              )}
            </div>

            {/* Away Team */}
            <div className="flex items-center justify-start gap-2.5 sm:gap-4 min-w-0">
              <ClubCrest
                club={awayClub}
                size={60}
                className="w-11 h-11 sm:w-[60px] sm:h-[60px] drop-shadow-[0_6px_16px_rgba(0,0,0,0.65)]"
              />
              <span className="font-display text-xl sm:text-3xl font-bold tracking-wide text-white text-left truncate">
                {awayClub.shortName}
              </span>
            </div>
          </section>

          {/* 3. Two-Column Chronological Scorers & Cards */}
          <section
            aria-label="Goleadores y tarjetas"
            className="mt-6 sm:mt-8 max-w-3xl mx-auto"
          >
            {!hasAnyEvent ? (
              <div className="py-4 text-center text-sm text-white/45 border-y border-white/10">
                Sin goles ni tarjetas registrados en este partido
              </div>
            ) : (
              <div className="grid grid-cols-[1fr_1px_1fr] gap-x-4 sm:gap-x-7 py-2">
                {/* Left Column: Home */}
                <div className="flex flex-col gap-2.5 min-w-0">
                  {homeEvents.length === 0 ? (
                    <div className="text-right text-xs text-white/35 py-1">—</div>
                  ) : (
                    homeEvents.map((ev) => {
                      const tag = formatEventTag(ev);
                      const isCard = ev.type === 'yellow_card' || ev.type === 'red_card';
                      return (
                        <div
                          key={ev.id}
                          className={`flex items-center justify-end gap-2 text-xs sm:text-sm min-w-0 ${
                            ev.type === 'yellow_card'
                              ? 'text-[#f5df38]'
                              : ev.type === 'red_card'
                                ? 'text-[#ff6b72]'
                                : 'text-white'
                          }`}
                        >
                          <span className="truncate text-right tabular-nums">
                            <span className={isCard ? 'font-medium' : 'font-semibold'}>
                              {ev.playerName ?? homeClub.shortName}
                            </span>
                            {tag && (
                              <span className="ml-1.5 text-[11px] opacity-80">
                                {tag}
                              </span>
                            )}
                            <span className="ml-1.5 opacity-80">({ev.minute}&apos;)</span>
                          </span>
                          <EventIcon item={ev} />
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Center Vertical Hairline Divider */}
                <div className="bg-white/25 self-stretch min-h-[40px]" aria-hidden="true" />

                {/* Right Column: Away */}
                <div className="flex flex-col gap-2.5 min-w-0">
                  {awayEvents.length === 0 ? (
                    <div className="text-left text-xs text-white/35 py-1">—</div>
                  ) : (
                    awayEvents.map((ev) => {
                      const tag = formatEventTag(ev);
                      const isCard = ev.type === 'yellow_card' || ev.type === 'red_card';
                      return (
                        <div
                          key={ev.id}
                          className={`flex items-center justify-start gap-2 text-xs sm:text-sm min-w-0 ${
                            ev.type === 'yellow_card'
                              ? 'text-[#f5df38]'
                              : ev.type === 'red_card'
                                ? 'text-[#ff6b72]'
                                : 'text-white'
                          }`}
                        >
                          <EventIcon item={ev} />
                          <span className="truncate text-left tabular-nums">
                            <span className={isCard ? 'font-medium' : 'font-semibold'}>
                              {ev.playerName ?? awayClub.shortName}
                            </span>
                            {tag && (
                              <span className="ml-1.5 text-[11px] opacity-80">
                                {tag}
                              </span>
                            )}
                            <span className="ml-1.5 opacity-80">({ev.minute}&apos;)</span>
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </section>

          {/* 4. Comparative Match Stats */}
          <section
            aria-label="Estadísticas del partido"
            className="mt-8 sm:mt-10 max-w-2xl mx-auto"
          >
            <h2 className="flex items-center justify-center gap-1 font-display text-lg sm:text-xl font-extrabold uppercase tracking-[0.12em] text-[#f5df38]">
              <span>Estadísticas del Partido</span>
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </h2>

            <div className="mt-5 flex flex-col gap-4 sm:gap-5">
              {statRows.map((row) => {
                const total = row.homeVal + row.awayVal;
                const homeShare = total > 0 ? row.homeVal / total : 0.5;
                const awayShare = total > 0 ? row.awayVal / total : 0.5;
                return (
                  <div key={row.label} className="space-y-1.5">
                    <div className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-3 text-sm sm:text-[15px] tabular-nums">
                      <span className="font-bold text-white text-left">{row.homeText}</span>
                      <span className="text-xs sm:text-sm font-medium text-white/85 text-center whitespace-nowrap">
                        {row.label}
                      </span>
                      <span className="font-bold text-white text-right">{row.awayText}</span>
                    </div>
                    <div className="flex h-[5px] w-full overflow-hidden rounded-full bg-white/12">
                      <div
                        className="h-full origin-left transition-transform duration-500 ease-out"
                        style={{
                          width: `${homeShare * 100}%`,
                          backgroundColor: total > 0 ? barColors.home : 'rgba(255,255,255,0.22)',
                          transform: barsReady ? 'scaleX(1)' : 'scaleX(0)',
                        }}
                      />
                      <div className="w-[2px] shrink-0 bg-[#0d0e11]" aria-hidden="true" />
                      <div
                        className="h-full origin-right transition-transform duration-500 ease-out"
                        style={{
                          width: `${awayShare * 100}%`,
                          backgroundColor: total > 0 ? barColors.away : 'rgba(255,255,255,0.22)',
                          transform: barsReady ? 'scaleX(1)' : 'scaleX(0)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
          </>
          ) : (
            <section aria-label="Calificaciones individuales" className="mt-6 space-y-4">
              {(['home', 'away'] as const).map((side) => {
                const club = side === 'home' ? homeClub : awayClub;
                const rows = (hud.playerRatings ?? [])
                  .filter((p) => p.team === side)
                  .sort((a, b) => b.rating - a.rating);
                return (
                  <div key={side} className="rounded-xl bg-white/5 border border-white/10 overflow-hidden">
                    <div className="px-4 py-2.5 bg-white/5 border-b border-white/10 flex items-center gap-2.5">
                      <ClubCrest club={club} size={24} />
                      <h2 className="font-display text-lg font-black uppercase tracking-wider text-white">
                        {club.shortName}
                      </h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs tabular-nums">
                        <thead className="text-[10px] uppercase tracking-wider text-white/50 border-b border-white/10">
                          <tr>
                            <th className="py-2 px-3">Pos</th>
                            <th className="py-2 px-3">Jugador</th>
                            <th className="py-2 px-2 text-center">Min</th>
                            <th className="py-2 px-2 text-center">G</th>
                            <th className="py-2 px-2 text-center">A</th>
                            <th className="py-2 px-2 text-center">Pas</th>
                            <th className="py-2 px-2 text-center">Rec</th>
                            <th className="py-2 px-2 text-center">Atj</th>
                            <th className="py-2 px-2 text-center">Tarj</th>
                            <th className="py-2 px-3 text-right">Nota</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {rows.map((p) => {
                            const scoreColor =
                              p.rating >= 8.0
                                ? 'text-[#00ff85]'
                                : p.rating >= 6.8
                                  ? 'text-amber-300'
                                  : 'text-rose-300';
                            return (
                              <tr key={p.playerId} className="hover:bg-white/5">
                                <td className="py-2 px-3 font-bold text-white/60">{p.position}</td>
                                <td className="py-2 px-3 font-semibold text-white whitespace-nowrap">
                                  #{p.number} {p.name}
                                  {p.isMvp && (
                                    <span className="ml-2 inline-block px-1.5 py-0.5 rounded bg-[#f5df38] text-[#121210] text-[9px] font-black uppercase">
                                      MVP
                                    </span>
                                  )}
                                  {p.injuries > 0 && (
                                    <span className="ml-1.5 text-[10px] text-rose-400 font-bold">LES</span>
                                  )}
                                </td>
                                <td className="py-2 px-2 text-center text-white/70">{Math.round(p.minutesPlayed)}&apos;</td>
                                <td className="py-2 px-2 text-center font-bold">{p.goals}</td>
                                <td className="py-2 px-2 text-center">{p.assists}</td>
                                <td className="py-2 px-2 text-center">{p.passesCompleted}/{p.passesAttempted}</td>
                                <td className="py-2 px-2 text-center">{p.recoveries}</td>
                                <td className="py-2 px-2 text-center">{p.saves}</td>
                                <td className="py-2 px-2 text-center">
                                  {p.redCard ? 'R' : p.yellowCards > 0 ? `${p.yellowCards}A` : '—'}
                                </td>
                                <td className={`py-2 px-3 text-right font-display text-base font-black ${scoreColor}`}>
                                  {p.rating.toFixed(1)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </div>
      </div>

      {/* 5. Bottom Action Bar (REVANCHA / CONTINUAR) */}
      <footer className="shrink-0 border-t border-white/10 bg-[#0a0b0e]/92 px-4 sm:px-8 py-3.5">
        <div className="mx-auto flex w-full max-w-2xl items-center gap-3 sm:gap-4">
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md bg-[#f5df38] hover:bg-[#ffec59] active:scale-[0.985] px-5 py-2.5 font-display text-lg sm:text-xl font-black uppercase tracking-wider text-[#121210] transition cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
            <span>Revancha</span>
          </button>
          <button
            type="button"
            onClick={onExitToMenu}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md border border-white/25 bg-white/8 hover:bg-white/15 active:scale-[0.985] px-5 py-2.5 font-display text-lg sm:text-xl font-bold uppercase tracking-wider text-white transition cursor-pointer whitespace-nowrap"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>Continuar</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
