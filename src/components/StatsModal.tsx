import React, { useMemo, useState } from 'react';
import { Award, Flame, RotateCcw, Trophy, X } from 'lucide-react';
import { getClubById } from '../data/clubs';
import { stadiumAudio } from '../game/audio';
import type { PlayerCareerHistoryMap, PlayerStatsSummary } from '../game/types';
import { ClubCrest } from './ClubCrest';

interface StatsModalProps {
  stats: PlayerStatsSummary;
  playerHistory?: PlayerCareerHistoryMap;
  onReset: () => void;
  onClose: () => void;
}

const MODE_LABELS: Record<'quick' | 'career' | 'tournament' | 'online', string> = {
  quick: 'Partido rápido',
  career: 'Modo Carrera',
  tournament: 'Torneo',
  online: 'Online',
};

export const StatsModal: React.FC<StatsModalProps> = ({ stats, playerHistory, onReset, onClose }) => {
  const [tab, setTab] = useState<'team' | 'players'>('team');
  const winRate = stats.played > 0 ? Math.round((stats.won / stats.played) * 100) : 0;
  const playersList = useMemo(() => {
    const entries = Object.values(playerHistory ?? {});
    return entries.sort((a, b) => {
      const avgA = a.matchesPlayed > 0 ? a.totalRating / a.matchesPlayed : 0;
      const avgB = b.matchesPlayed > 0 ? b.totalRating / b.matchesPlayed : 0;
      if (b.goals !== a.goals) return b.goals - a.goals;
      return avgB - avgA;
    });
  }, [playerHistory]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#04070d]/84 p-3 sm:p-4"
      onClick={() => {
        stadiumAudio.playUi('back');
        onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden fc-cut border border-[#00ff85]/40 bg-[#0b1017] shadow-[0_24px_60px_rgba(0,0,0,0.88)] ef-pop-in"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Estadísticas"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-5 w-5 text-[#00ff85]" />
            <h2 className="font-display text-2xl sm:text-3xl font-black italic tracking-wider text-white">
              ESTADÍSTICAS
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              stadiumAudio.playUi('back');
              onClose();
            }}
            aria-label="Cerrar estadísticas"
            className="flex h-9 w-9 cursor-pointer items-center justify-center bg-white/8 text-white hover:bg-[#00ff85] hover:text-[#04100a] transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center gap-1 border-b border-white/10 bg-[#080d14] px-5 py-2">
          <button
            type="button"
            onClick={() => setTab('team')}
            className={`px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider cursor-pointer transition ${
              tab === 'team' ? 'bg-[#00ff85] text-[#04100a]' : 'text-white/70 hover:text-white bg-white/5'
            }`}
          >
            Equipo
          </button>
          <button
            type="button"
            onClick={() => setTab('players')}
            className={`px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider cursor-pointer transition ${
              tab === 'players' ? 'bg-[#00ff85] text-[#04100a]' : 'text-white/70 hover:text-white bg-white/5'
            }`}
          >
            Futbolistas ({playersList.length})
          </button>
        </div>

        <div className="scroll-sleek flex flex-col gap-4 overflow-y-auto p-4 sm:p-5">
          {tab === 'team' ? (
          <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="border border-white/12 bg-[#101720] p-3 text-center">
              <div className="font-display text-3xl font-black tabular-nums text-white">{stats.played}</div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-white/55">Partidos</div>
            </div>
            <div className="border border-[#00ff85]/40 bg-[#0a1d17] p-3 text-center">
              <div className="font-display text-3xl font-black tabular-nums text-[#00ff85]">{stats.won}</div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#00ff85]/80">Victorias</div>
            </div>
            <div className="border border-white/12 bg-[#101720] p-3 text-center">
              <div className="font-display text-3xl font-black tabular-nums text-amber-300">{stats.drawn}</div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-white/55">Empates</div>
            </div>
            <div className="border border-[#ff385c]/40 bg-[#1f0d14] p-3 text-center">
              <div className="font-display text-3xl font-black tabular-nums text-[#ff4d6d]">{stats.lost}</div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-rose-200/75">Derrotas</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="flex items-center gap-2.5 border border-white/10 bg-[#101720] px-3.5 py-2.5">
              <Award className="h-5 w-5 text-[#00ff85] shrink-0" />
              <div>
                <div className="font-display text-xl font-black tabular-nums text-white">{winRate}%</div>
                <div className="text-[10px] uppercase tracking-wider text-white/55">Efectividad</div>
              </div>
            </div>
            <div className="flex items-center gap-2.5 border border-white/10 bg-[#101720] px-3.5 py-2.5">
              <Flame className="h-5 w-5 text-amber-400 shrink-0" />
              <div>
                <div className="font-display text-xl font-black tabular-nums text-white">
                  {stats.winStreak} <span className="text-xs text-white/50">/ {stats.bestStreak}</span>
                </div>
                <div className="text-[10px] uppercase tracking-wider text-white/55">Racha / Mejor</div>
              </div>
            </div>
            <div className="flex items-center gap-2.5 border border-white/10 bg-[#101720] px-3.5 py-2.5">
              <div>
                <div className="font-display text-xl font-black tabular-nums text-white">
                  {stats.goalsFor} <span className="text-xs text-white/50">: {stats.goalsAgainst}</span>
                </div>
                <div className="text-[10px] uppercase tracking-wider text-white/55">Goles F / C</div>
              </div>
            </div>
          </div>

          <div>
            <h3 className="font-display text-lg font-extrabold italic tracking-wider text-[#00ff85]">
              ÚLTIMOS PARTIDOS
            </h3>
            {stats.recent.length === 0 ? (
              <div className="mt-2 border border-dashed border-white/15 bg-white/5 px-4 py-6 text-center text-sm text-white/60">
                Aún no has finalizado ningún partido. ¡Salta al campo para inaugurar tu historial!
              </div>
            ) : (
              <div className="mt-2 flex flex-col gap-2">
                {stats.recent.map((m) => {
                  const home = getClubById(m.homeClubId);
                  const away = getClubById(m.awayClubId);
                  const win = m.homeScore > m.awayScore;
                  const draw = m.homeScore === m.awayScore;
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 border border-white/10 bg-[#101720] px-3 py-2"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <ClubCrest club={home} size={26} />
                        <span className="truncate font-display text-sm sm:text-base font-bold text-white">
                          {home.shortName}
                        </span>
                      </div>
                      <div className="flex flex-col items-center px-2">
                        <span
                          className={`font-display text-lg font-black tabular-nums leading-none ${
                            win ? 'text-[#00ff85]' : draw ? 'text-amber-300' : 'text-[#ff4d6d]'
                          }`}
                        >
                          {m.homeScore} — {m.awayScore}
                        </span>
                        <span className="text-[10px] uppercase text-white/50">{MODE_LABELS[m.mode]}</span>
                      </div>
                      <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
                        <span className="truncate font-display text-sm sm:text-base font-bold text-white">
                          {away.shortName}
                        </span>
                        <ClubCrest club={away} size={26} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          </>
          ) : playersList.length === 0 ? (
            <div className="border border-dashed border-white/15 bg-white/5 px-4 py-8 text-center text-sm text-white/60">
              Completa un partido para empezar a registrar el historial individual de tus futbolistas.
            </div>
          ) : (
            <div className="overflow-x-auto border border-white/10 bg-[#101720]">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="text-[10px] uppercase tracking-wider text-white/55 border-b border-white/10">
                  <tr>
                    <th className="py-2 px-3">Jugador</th>
                    <th className="py-2 px-2 text-center">PJ</th>
                    <th className="py-2 px-2 text-center">G</th>
                    <th className="py-2 px-2 text-center">A</th>
                    <th className="py-2 px-2 text-center">Min</th>
                    <th className="py-2 px-2 text-center">TA/TR</th>
                    <th className="py-2 px-2 text-center">Les</th>
                    <th className="py-2 px-3 text-right">Prom</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {playersList.slice(0, 60).map((pl) => {
                    const avg = pl.matchesPlayed > 0 ? pl.totalRating / pl.matchesPlayed : 0;
                    return (
                      <tr key={pl.key} className="hover:bg-white/5">
                        <td className="py-2 px-3">
                          <div className="font-semibold text-white whitespace-nowrap">
                            #{pl.number} {pl.name}
                            <span className="ml-1.5 text-[10px] text-white/45">{pl.position}</span>
                          </div>
                          {pl.awards.length > 0 && (
                            <div className="text-[10px] text-amber-300 mt-0.5 truncate max-w-[200px]">
                              {pl.awards.slice(0, 2).join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2 text-center text-white/80">{pl.matchesPlayed}</td>
                        <td className="py-2 px-2 text-center font-bold text-[#00ff85]">{pl.goals}</td>
                        <td className="py-2 px-2 text-center">{pl.assists}</td>
                        <td className="py-2 px-2 text-center text-white/70">{Math.round(pl.minutesPlayed)}&apos;</td>
                        <td className="py-2 px-2 text-center">{pl.yellowCards}/{pl.redCards}</td>
                        <td className="py-2 px-2 text-center text-rose-300">{pl.injuries}</td>
                        <td className="py-2 px-3 text-right font-display text-base font-black text-amber-300">
                          {avg.toFixed(1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/10 bg-[#080c12] px-5 py-3">
          <button
            type="button"
            onClick={() => {
              stadiumAudio.playUi('switch');
              onReset();
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 bg-white/8 px-3 py-2 font-display text-sm font-bold text-white/80 hover:bg-[#ff385c]/30 hover:text-white"
          >
            <RotateCcw className="h-4 w-4" />
            Borrar historial
          </button>
          <button
            type="button"
            onClick={() => {
              stadiumAudio.playUi('confirm');
              onClose();
            }}
            className="cursor-pointer fc-cut-sm bg-[#00ff85] px-7 py-2 font-display text-lg font-black italic tracking-wider text-[#05110c] hover:brightness-110"
          >
            CERRAR
          </button>
        </div>
      </div>
    </div>
  );
};
