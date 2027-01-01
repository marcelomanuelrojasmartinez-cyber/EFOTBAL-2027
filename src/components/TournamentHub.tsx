import React, { useMemo, useState } from 'react';
import { ArrowLeft, Play, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { CLUBS, getClubById } from '../data/clubs';
import { stadiumAudio } from '../game/audio';
import type { LeagueId, TournamentMatch, TournamentState } from '../game/types';
import { ClubCrest } from './ClubCrest';
import { CountryFlag, EfotbalWordmark } from './EfotbalBrand';

interface TournamentHubProps { tournament: TournamentState | null; initialScope?: 'mixed' | LeagueId; onCreate: (userClubId: string, scope: 'mixed' | LeagueId) => void; onSimulateOthers: () => void; onPlayMatch: (match: TournamentMatch) => void; onReset: () => void; onBack: () => void; }

export const TournamentHub: React.FC<TournamentHubProps> = ({ tournament, initialScope = 'mixed', onCreate, onSimulateOthers, onPlayMatch, onReset, onBack }) => {
  const [scope, setScope] = useState<'mixed' | LeagueId>(initialScope);
  const [selectedClubId, setSelectedClubId] = useState<string>(initialScope === 'nations' ? 'nat-arg' : 'real-madrid');
  const clubPool = useMemo(() => {
    const filtered = CLUBS.filter((c) => (scope === 'mixed' ? c.league !== 'nations' : c.league === scope));
    return scope === 'nations'
      ? filtered.sort((a, b) => (a.fifaRank ?? 99) - (b.fifaRank ?? 99))
      : filtered.sort((a, b) => b.rating - a.rating);
  }, [scope]);
  const safeClubId = clubPool.some((c) => c.id === selectedClubId) ? selectedClubId : clubPool[0].id;

  const renderMatch = (m: TournamentMatch, t: TournamentState) => {
    const home = m.homeClubId ? getClubById(m.homeClubId) : null;
    const away = m.awayClubId ? getClubById(m.awayClubId) : null;
    const isUser = m.homeClubId === t.userClubId || m.awayClubId === t.userClubId;
    const canPlay = Boolean(home && away && !m.played && isUser);
    return (
      <div key={m.id} className={`rounded-xl border p-3 transition ${canPlay ? 'border-[#16d947] bg-[#0a291f]/90 shadow-[0_0_20px_rgba(22,217,71,0.22)]' : isUser ? 'border-sky-400/50 bg-[#081d40]/90' : 'border-white/12 bg-[#07142b]/88'}`}>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2"><div className="flex items-center gap-2 min-w-0">{home ? <ClubCrest club={home} size={24} /> : <span className="h-6 w-6 rounded-full bg-white/10" />}<span className={`truncate font-display text-base font-bold ${m.played && m.winnerClubId === m.homeClubId ? 'text-[#59ff7b]' : 'text-white'}`}>{home ? home.shortName : 'Por definir'}</span></div><span className="font-display text-lg font-extrabold tabular-nums text-white">{m.played ? m.homeScore : '—'}</span></div>
          <div className="flex items-center justify-between gap-2"><div className="flex items-center gap-2 min-w-0">{away ? <ClubCrest club={away} size={24} /> : <span className="h-6 w-6 rounded-full bg-white/10" />}<span className={`truncate font-display text-base font-bold ${m.played && m.winnerClubId === m.awayClubId ? 'text-[#59ff7b]' : 'text-white'}`}>{away ? away.shortName : 'Por definir'}</span></div><span className="font-display text-lg font-extrabold tabular-nums text-white">{m.played ? m.awayScore : '—'}</span></div>
        </div>
        {canPlay && (
          <button type="button" onClick={() => { stadiumAudio.unlock(); stadiumAudio.playUi('start'); onPlayMatch(m); }} data-testid="btn-play-cup-match" className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#16c63d] py-1.5 font-display text-base font-black italic tracking-wider text-[#031c08] transition hover:brightness-110"><Play className="h-4 w-4 fill-current" />JUGAR PARTIDO</button>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col bg-[#040c1e]/94 text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/12 bg-[#06132b] px-4 py-3 sm:px-7">
        <div className="flex items-center gap-3 sm:gap-4">
          <button type="button" onClick={() => { stadiumAudio.playUi('back'); onBack(); }} className="flex cursor-pointer items-center gap-2 rounded-full border border-sky-300/40 bg-[#0b2350] px-4 py-1.5 font-display text-base font-bold tracking-wider hover:bg-[#12336f]"><ArrowLeft className="h-4 w-4" />ATRÁS</button>
          <EfotbalWordmark compact />
        </div>
        <div className="flex items-center gap-2.5"><Trophy className="h-6 w-6 text-[#facc15]" /><span className="font-display text-xl sm:text-2xl font-black italic tracking-wider">{tournament ? tournament.name : 'COPA EFOTBAL 2026'}</span></div>
      </header>
      <main className="scroll-sleek flex-1 overflow-y-auto px-4 py-5 sm:px-8">
        {!tournament ? (
          <div className="mx-auto max-w-4xl">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sky-400/35 bg-[#081a38]/92 p-5">
              <div><h2 className="font-display text-3xl font-black italic tracking-wide text-white">NUEVO TORNEO ELIMINATORIO</h2><p className="text-sm text-sky-200/80">8 clubes, eliminación directa: Cuartos → Semifinal → Final.</p></div>
              <div className="flex flex-wrap gap-2">{([{ id: 'mixed', label: 'Mixta (Europa)' }, { id: 'laliga', label: 'LaLiga' }, { id: 'premier', label: 'Premier' }, { id: 'nations', label: 'Selecciones (FIFA)' }] as const).map((s) => (<button key={s.id} type="button" onClick={() => { stadiumAudio.playUi('switch'); setScope(s.id); }} className={`cursor-pointer rounded-lg border px-3.5 py-2 font-display text-base font-bold transition ${scope === s.id ? 'border-sky-300 bg-[#1465e8] text-white' : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10'}`}>{s.label}</button>))}</div>
            </div>
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
              {clubPool.map((club) => (
                <button key={club.id} type="button" onClick={() => { stadiumAudio.playUi('click'); setSelectedClubId(club.id); }} className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition ${club.id === safeClubId ? 'border-[#16d947] bg-[#0a2c20] shadow-[0_0_16px_rgba(22,217,71,0.3)]' : 'border-white/10 bg-[#07152e]/85 hover:border-sky-400'}`}>
                  <ClubCrest club={club} size={44} /><span className="font-display text-sm font-bold leading-tight">{club.shortName}</span>
                  <div className="flex items-center gap-1.5 text-[11px] text-white/70 tabular-nums"><CountryFlag league={club.league} countryCode={club.countryCode} className="h-3 w-4" /><span>{club.fifaRank ? `#${club.fifaRank} · ` : ''}MED {club.rating}</span></div>
                </button>
              ))}
            </div>
            <div className="mt-6 flex justify-center">
              <button type="button" onClick={() => { stadiumAudio.playUi('start'); onCreate(safeClubId, scope); }} data-testid="btn-create-tournament" className="ef-btn-skew ef-btn-green flex h-14 cursor-pointer items-center gap-3 px-10">
                <div className="ef-btn-unskew flex items-center gap-3"><Trophy className="h-6 w-6 text-white" /><span className="font-display text-2xl font-black italic tracking-wider text-white">CREAR COPA EFOTBAL 2026</span></div>
              </button>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-6xl">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/12 bg-[#081936] px-5 py-3.5">
              <div className="flex items-center gap-3"><ClubCrest club={getClubById(tournament.userClubId)} size={36} /><div><div className="font-display text-xl font-black italic tracking-wide">{tournament.championClubId ? (tournament.championClubId === tournament.userClubId ? '¡CAMPEÓN DE LA COPA EFOTBAL 2026!' : `Campeón: ${getClubById(tournament.championClubId).name}`) : `Tu club: ${getClubById(tournament.userClubId).name}`}</div><div className="text-xs text-sky-200/75">{tournament.championClubId ? 'Torneo finalizado' : 'Eliminatoria directa en curso'}</div></div></div>
              <div className="flex items-center gap-2.5">
                {!tournament.championClubId && <button type="button" onClick={() => { stadiumAudio.playUi('confirm'); onSimulateOthers(); }} className="flex cursor-pointer items-center gap-2 rounded-lg border border-sky-300/40 bg-[#1255c2] px-4 py-2 font-display text-base font-bold tracking-wide hover:bg-[#1967e4]"><Sparkles className="h-4 w-4" />Simular otros partidos</button>}
                <button type="button" onClick={() => { stadiumAudio.playUi('click'); onReset(); }} className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 py-2 font-display text-base font-bold tracking-wide hover:bg-white/20"><RotateCcw className="h-4 w-4" />Nuevo torneo</button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="flex flex-col gap-3"><h3 className="font-display text-lg font-black italic tracking-widest text-sky-300 uppercase">Cuartos de Final</h3>{tournament.matches.filter((m) => m.round === 'quarter').map((m) => renderMatch(m, tournament))}</div>
              <div className="flex flex-col gap-4 md:justify-around"><h3 className="font-display text-lg font-black italic tracking-widest text-sky-300 uppercase">Semifinales</h3>{tournament.matches.filter((m) => m.round === 'semi').map((m) => renderMatch(m, tournament))}</div>
              <div className="flex flex-col gap-4 md:justify-center"><h3 className="font-display text-lg font-black italic tracking-widest text-[#facc15] uppercase">Gran Final</h3>{tournament.matches.filter((m) => m.round === 'final').map((m) => renderMatch(m, tournament))}
                {tournament.championClubId && (<div className="mt-4 flex flex-col items-center gap-2 rounded-2xl border-2 border-[#facc15] bg-[#2a2104]/85 p-5 text-center shadow-[0_0_32px_rgba(250,204,21,0.3)] ef-pop-in"><Trophy className="h-10 w-10 text-[#facc15]" /><ClubCrest club={getClubById(tournament.championClubId)} size={66} /><div className="font-display text-2xl font-black italic text-[#fde047]">{getClubById(tournament.championClubId).name}</div></div>)}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
