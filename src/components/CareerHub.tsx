import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Play,
  FastForward,
  Trophy,
  Users,
  ShoppingBag,
  Calendar,
  Dumbbell,
  Search,
  RefreshCw,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { CLUBS, getClubById } from '../data/clubs';
import {
  buildMarketPlayers,
  clearCareer,
  createNewCareer,
  saveCareer,
  sellPlayer,
  setCareerFormation,
  signPlayer,
  simulateMatchday,
  swapStarter,
  trainSquad,
} from '../game/career';
import type { CareerState, FormationId, LeagueId, MatchConfig, Position } from '../game/types';
import { ClubCrest } from './ClubCrest';

interface CareerHubProps {
  career: CareerState | null;
  onUpdateCareer: (next: CareerState | null) => void;
  onBack: () => void;
  onPlayCareerMatch: (config: MatchConfig, homeSquad: CareerState['squad']) => void;
}

type CareerTab = 'overview' | 'standings' | 'squad' | 'market' | 'calendar';

export function CareerHub({
  career,
  onUpdateCareer,
  onBack,
  onPlayCareerMatch,
}: CareerHubProps) {
  const [tab, setTab] = useState<CareerTab>('overview');
  const [newLeague, setNewLeague] = useState<LeagueId>('laliga');
  const [managerName, setManagerName] = useState('Mánager');
  const [marketPos, setMarketPos] = useState<'ALL' | Position>('ALL');
  const [marketLeague, setMarketLeague] = useState<'all' | LeagueId>('all');
  const [marketSearch, setMarketSearch] = useState('');
  const [maxPrice, setMaxPrice] = useState(250);
  const [swapIdx, setSwapIdx] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const careerGridRef = useRef<HTMLDivElement | null>(null);
  const [careerScrollUp, setCareerScrollUp] = useState(false);
  const [careerScrollDown, setCareerScrollDown] = useState(true);

  const updateCareerScroll = useCallback(() => {
    const el = careerGridRef.current;
    if (!el) return;
    setCareerScrollUp(el.scrollTop > 8);
    setCareerScrollDown(el.scrollTop + el.clientHeight < el.scrollHeight - 8);
  }, []);

  useEffect(() => {
    updateCareerScroll();
    window.addEventListener('resize', updateCareerScroll);
    return () => window.removeEventListener('resize', updateCareerScroll);
  }, [career, newLeague, updateCareerScroll]);

  const scrollCareerGrid = (dir: 1 | -1) => {
    const el = careerGridRef.current;
    if (!el) return;
    el.scrollBy({ top: dir * Math.max(220, el.clientHeight * 0.78), behavior: 'smooth' });
  };

  const commit = (next: CareerState) => {
    saveCareer(next);
    onUpdateCareer(next);
  };

  // Market list computed safely even when career is null
  const marketList = useMemo(() => {
    if (!career) return [];
    const q = marketSearch.trim().toLowerCase();
    return buildMarketPlayers(career, marketLeague)
      .filter((p) => {
        if (marketPos !== 'ALL' && p.position !== marketPos) return false;
        if (p.valueM > maxPrice) return false;
        if (q && !p.name.toLowerCase().includes(q) && !p.clubName.toLowerCase().includes(q)) return false;
        return true;
      })
      .slice(0, 60);
  }, [career, marketLeague, marketPos, marketSearch, maxPrice]);

  // If no career exists yet -> New Career Club Selector
  if (!career) {
    const selectable = CLUBS.filter((c) => c.league === newLeague);
    return (
      <div className="fixed inset-0 z-30 flex flex-col bg-[#0b1117]/97 text-[#f3f5f4]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm text-white/80 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Volver
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide">
            Nuevo Modo Carrera · Elige Club
          </h1>
          <div className="w-16" />
        </div>

        <div className="flex-1 min-h-0 flex flex-col max-w-6xl w-full mx-auto p-6 gap-5 overflow-hidden">
          <div className="flex flex-wrap items-end justify-between gap-4 shrink-0">
            <label className="text-xs text-white/70">
              Nombre del Mánager
              <input
                type="text"
                value={managerName}
                onChange={(e) => setManagerName(e.target.value)}
                maxLength={24}
                className="mt-1 block w-64 px-3 py-2 rounded-lg bg-[#111921] border border-white/15 text-sm text-white"
              />
            </label>

            <div className="flex items-center gap-1 p-1 bg-[#111921] border border-white/10 rounded-lg">
              <button
                type="button"
                onClick={() => setNewLeague('laliga')}
                className={`px-4 py-2 rounded-md text-xs font-semibold cursor-pointer ${
                  newLeague === 'laliga' ? 'bg-[#10b981] text-[#051510]' : 'text-white/75 hover:text-white'
                }`}
              >
                LaLiga 2026/2027
              </button>
              <button
                type="button"
                onClick={() => setNewLeague('premier')}
                className={`px-4 py-2 rounded-md text-xs font-semibold cursor-pointer ${
                  newLeague === 'premier' ? 'bg-[#10b981] text-[#051510]' : 'text-white/75 hover:text-white'
                }`}
              >
                Premier League 2024/2025
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col">
            <div
              ref={careerGridRef}
              onScroll={updateCareerScroll}
              className="flex-1 min-h-0 overflow-y-auto scroll-sleek grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 content-start pr-1 pb-2"
            >
              {selectable.map((club) => (
                <button
                  key={club.id}
                  type="button"
                  onClick={() => commit(createNewCareer(club.id, managerName))}
                  className="p-4 rounded-xl bg-[#101820] hover:bg-[#17232f] border border-white/10 hover:border-[#10b981] text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <ClubCrest club={club} size={44} />
                    <div className="min-w-0">
                      <div className="font-display text-xl font-bold leading-tight truncate">{club.name}</div>
                      <div className="text-xs text-white/60 tabular-nums">MED {club.rating} · €{club.budgetM}M</div>
                    </div>
                  </div>
                  <div className="mt-3 text-xs text-white/55 truncate">{club.stadium}</div>
                </button>
              ))}
            </div>

            {(careerScrollUp || careerScrollDown) && (
              <div className="flex items-center justify-center gap-2 pt-3 shrink-0">
                <button
                  type="button"
                  onClick={() => scrollCareerGrid(-1)}
                  disabled={!careerScrollUp}
                  aria-label="Ver clubes anteriores"
                  className="p-2 rounded-lg bg-[#111921] hover:bg-[#192633] border border-white/15 text-white disabled:opacity-35 disabled:cursor-default cursor-pointer"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollCareerGrid(1)}
                  disabled={!careerScrollDown}
                  aria-label="Ver más clubes"
                  className="px-4 py-2 rounded-lg bg-[#111921] hover:bg-[#192633] border border-[#10b981]/55 text-[#10b981] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-35 disabled:border-white/15 disabled:text-white disabled:cursor-default cursor-pointer"
                >
                  Ver más equipos
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const myClub = getClubById(career.clubId);
  const myPosition = career.standings.findIndex((r) => r.clubId === career.clubId) + 1;
  const myNextFixture = career.fixtures.find(
    (f) => !f.played && (f.homeClubId === career.clubId || f.awayClubId === career.clubId),
  );
  const oppClub = myNextFixture
    ? getClubById(
        myNextFixture.homeClubId === career.clubId
          ? myNextFixture.awayClubId
          : myNextFixture.homeClubId,
      )
    : null;

  const handleBuy = (playerId: string, fromClubId: string, valueM: number) => {
    const res = signPlayer(career, playerId, fromClubId, valueM);
    if (!res.ok) {
      setFeedback({ text: res.error ?? 'No se pudo cerrar el fichaje.', isError: true });
      return;
    }
    commit(res.state);
    setFeedback({ text: res.state.lastMessage ?? 'Fichaje completado.', isError: false });
  };

  const handleSell = (playerId: string) => {
    const res = sellPlayer(career, playerId);
    if (!res.ok) {
      setFeedback({ text: res.error ?? 'No se pudo vender el jugador.', isError: true });
      return;
    }
    commit(res.state);
    setFeedback({ text: res.state.lastMessage ?? 'Jugador vendido.', isError: false });
  };

  const handleLaunchLive = () => {
    if (!myNextFixture || !oppClub) return;
    onPlayCareerMatch(
      {
        homeClubId: career.clubId,
        awayClubId: oppClub.id,
        durationMinutes: 4,
        difficulty: 'pro',
        timeOfDay: 'dusk',
        homeFormation: career.formation,
        awayFormation: oppClub.formation,
        isCareerMatch: true,
        careerFixtureId: myNextFixture.id,
      },
      career.squad,
    );
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#0a1016] text-[#f3f5f4]">
      {/* Header */}
      <header className="flex items-center justify-between gap-4 px-6 py-3.5 border-b border-white/10 shrink-0 bg-[#0d141c]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm text-white/75 hover:text-white cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Menú
          </button>
          <div className="w-px h-6 bg-white/12" />
          <ClubCrest club={myClub} size={36} />
          <div className="min-w-0">
            <div className="font-display text-2xl font-extrabold leading-none truncate">{myClub.name}</div>
            <div className="text-xs text-white/60 tabular-nums">
              {career.season} · Jornada {career.matchday}/{career.totalMatchdays} · Pos. {myPosition}º
            </div>
          </div>
        </div>

        <nav className="hidden md:flex items-center gap-1 bg-white/5 p-1 rounded-lg">
          {([
            ['overview', 'Resumen', Trophy],
            ['standings', 'Clasificación', Trophy],
            ['squad', 'Plantilla', Users],
            ['market', 'Mercado de Fichajes', ShoppingBag],
            ['calendar', 'Calendario', Calendar],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                tab === key ? 'bg-[#10b981] text-[#051510]' : 'text-white/75 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </nav>

        <div className="text-right shrink-0">
          <div className="text-[10px] uppercase text-white/50">Presupuesto</div>
          <div className="font-display text-2xl font-extrabold text-[#f59e0b] leading-none tabular-nums">
            €{career.budgetM.toFixed(1)}M
          </div>
        </div>
      </header>

      {/* Mobile Tab Strip */}
      <div className="flex md:hidden overflow-x-auto gap-1 px-4 py-2 border-b border-white/10 shrink-0 bg-[#0d141c]">
        {([
          ['overview', 'Resumen'],
          ['standings', 'Tabla'],
          ['squad', 'Plantilla'],
          ['market', 'Fichajes'],
          ['calendar', 'Calendario'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
              tab === key ? 'bg-[#10b981] text-[#051510]' : 'bg-white/5 text-white/75'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-6 py-2.5 text-sm font-medium flex items-center justify-between shrink-0 ${
            feedback.isError
              ? 'bg-red-950/75 text-red-200 border-b border-red-500/30'
              : 'bg-emerald-950/75 text-emerald-200 border-b border-emerald-500/30'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Content Area */}
      <main className="flex-1 min-h-0 overflow-y-auto scroll-sleek p-6">
        <div className="max-w-6xl mx-auto">
          {tab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Next Match Card */}
              <div className="lg:col-span-7 p-6 rounded-2xl bg-[#111921] border border-white/10 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-widest text-[#10b981]">
                    Próximo Partido · Jornada {myNextFixture?.matchday ?? career.totalMatchdays}
                  </div>
                  {myNextFixture && oppClub ? (
                    <div className="flex items-center justify-between gap-4 my-6">
                      <div className="flex items-center gap-3">
                        <ClubCrest club={myClub} size={64} />
                        <div>
                          <div className="font-display text-3xl font-extrabold">{myClub.shortName}</div>
                          <div className="text-xs text-white/60 tabular-nums">MED {career.allClubs[career.clubId]?.rating ?? myClub.rating}</div>
                        </div>
                      </div>
                      <span className="font-display text-3xl text-white/40">VS</span>
                      <div className="flex items-center gap-3 text-right">
                        <div>
                          <div className="font-display text-3xl font-extrabold">{oppClub.shortName}</div>
                          <div className="text-xs text-white/60 tabular-nums">MED {career.allClubs[oppClub.id]?.rating ?? oppClub.rating}</div>
                        </div>
                        <ClubCrest club={oppClub} size={64} />
                      </div>
                    </div>
                  ) : (
                    <div className="my-8 text-center">
                      <div className="font-display text-4xl font-extrabold text-[#f59e0b]">¡Temporada Completada!</div>
                      <div className="text-sm text-white/70 mt-1">Posición final: {myPosition}º puesto.</div>
                    </div>
                  )}
                </div>

                {myNextFixture && (
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={handleLaunchLive}
                      className="flex-1 py-3.5 px-5 rounded-xl bg-[#10b981] hover:bg-[#0ea372] text-[#051510] font-display text-2xl font-extrabold uppercase flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-5 h-5 fill-current" />
                      Jugar en 3D
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = simulateMatchday(career, true);
                        commit(next);
                        setFeedback({ text: next.lastMessage ?? 'Jornada simulada.', isError: false });
                      }}
                      className="py-3.5 px-5 rounded-xl bg-white/10 hover:bg-white/18 text-white font-display text-xl font-bold uppercase flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <FastForward className="w-5 h-5" />
                      Simular Jornada
                    </button>
                  </div>
                )}
              </div>

              {/* Right Summary Column */}
              <div className="lg:col-span-5 flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-3 tabular-nums">
                  <div className="p-4 rounded-xl bg-[#111921] border border-white/10">
                    <div className="text-xs text-white/55">Posición en Liga</div>
                    <div className="font-display text-4xl font-extrabold text-white mt-1">{myPosition}º</div>
                  </div>
                  <div className="p-4 rounded-xl bg-[#111921] border border-white/10">
                    <div className="text-xs text-white/55">Media Plantilla</div>
                    <div className="font-display text-4xl font-extrabold text-[#f59e0b] mt-1">
                      {career.allClubs[career.clubId]?.rating ?? myClub.rating}
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#111921] border border-white/10 flex flex-col gap-2.5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-white/60">Acciones Rápidas</div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const next = trainSquad(career);
                        commit(next);
                        setFeedback({ text: next.lastMessage ?? 'Plantilla entrenada.', isError: false });
                      }}
                      className="py-2.5 px-3 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Dumbbell className="w-4 h-4 text-[#10b981]" />
                      Entrenar Equipo
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('market')}
                      className="py-2.5 px-3 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ShoppingBag className="w-4 h-4 text-[#f59e0b]" />
                      Ir a Fichajes
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#111921] border border-white/10 flex items-center justify-between">
                  <div className="text-xs text-white/65">
                    Mánager: <strong className="text-white">{career.managerName}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      clearCareer();
                      onUpdateCareer(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-red-400 hover:text-red-300 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Nueva Carrera
                  </button>
                </div>
              </div>

              {/* Recent Transfers */}
              <div className="lg:col-span-12 p-5 rounded-2xl bg-[#111921] border border-white/10">
                <h2 className="font-display text-2xl font-bold mb-3">Últimos Movimientos del Mercado</h2>
                {career.transfers.length === 0 ? (
                  <p className="text-sm text-white/55">Aún no has realizado fichajes ni ventas esta temporada.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-sm">
                    {career.transfers.slice(0, 6).map((tr) => (
                      <div key={tr.id} className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-white/5 tabular-nums">
                        <div>
                          <span className="font-semibold">{tr.playerName}</span>
                          <span className="text-xs text-white/55 ml-2">
                            {tr.position} · {getClubById(tr.fromClubId).abbr} → {getClubById(tr.toClubId).abbr}
                          </span>
                        </div>
                        <span className="font-display text-lg font-bold text-[#f59e0b]">€{tr.feeM.toFixed(1)}M</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'standings' && (
            <div className="rounded-2xl bg-[#111921] border border-white/10 overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <thead className="bg-white/5 text-xs text-white/60 uppercase">
                  <tr>
                    <th className="py-3 px-4 text-left">#</th>
                    <th className="py-3 px-4 text-left">Club</th>
                    <th className="py-3 px-3 text-center">PJ</th>
                    <th className="py-3 px-3 text-center">G</th>
                    <th className="py-3 px-3 text-center">E</th>
                    <th className="py-3 px-3 text-center">P</th>
                    <th className="py-3 px-3 text-center">GF</th>
                    <th className="py-3 px-3 text-center">GC</th>
                    <th className="py-3 px-3 text-center">DG</th>
                    <th className="py-3 px-4 text-center font-bold text-white">PTS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {career.standings.map((row, idx) => {
                    const c = getClubById(row.clubId);
                    const isMine = row.clubId === career.clubId;
                    return (
                      <tr key={row.clubId} className={isMine ? 'bg-[#10b981]/12' : 'hover:bg-white/4'}>
                        <td className="py-2.5 px-4 font-semibold text-white/75">{idx + 1}</td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <ClubCrest club={c} size={26} />
                            <span className={isMine ? 'font-bold text-[#10b981]' : 'font-medium'}>{c.name}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center">{row.played}</td>
                        <td className="py-2.5 px-3 text-center">{row.won}</td>
                        <td className="py-2.5 px-3 text-center">{row.drawn}</td>
                        <td className="py-2.5 px-3 text-center">{row.lost}</td>
                        <td className="py-2.5 px-3 text-center">{row.gf}</td>
                        <td className="py-2.5 px-3 text-center">{row.ga}</td>
                        <td className="py-2.5 px-3 text-center">{row.gf - row.ga}</td>
                        <td className="py-2.5 px-4 text-center font-display text-xl font-extrabold text-white">{row.points}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'squad' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <label className="text-xs text-white/70 flex items-center gap-2">
                    Formación
                    <select
                      value={career.formation}
                      onChange={(e) => commit(setCareerFormation(career, e.target.value as FormationId))}
                      className="bg-[#111921] border border-white/15 rounded-md px-3 py-1.5 text-sm text-white"
                    >
                      <option value="4-3-3">4-3-3</option>
                      <option value="4-4-2">4-4-2</option>
                      <option value="4-2-3-1">4-2-3-1</option>
                      <option value="3-5-2">3-5-2</option>
                    </select>
                  </label>
                  <span className="text-xs text-white/55">
                    {swapIdx === null ? 'Pulsa dos jugadores para cambiar titular/suplente' : 'Elige el segundo jugador para intercambiar'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = trainSquad(career);
                    commit(next);
                    setFeedback({ text: next.lastMessage ?? 'Entrenamiento completado.', isError: false });
                  }}
                  className="px-4 py-2 rounded-lg bg-[#10b981] text-[#051510] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Dumbbell className="w-4 h-4" />
                  Entrenar Plantilla
                </button>
              </div>

              <div className="rounded-2xl bg-[#111921] border border-white/10 overflow-x-auto">
                <table className="w-full text-sm tabular-nums">
                  <thead className="bg-white/5 text-xs text-white/60 uppercase">
                    <tr>
                      <th className="py-3 px-4 text-left">Rol</th>
                      <th className="py-3 px-4 text-left">Jugador</th>
                      <th className="py-3 px-3 text-center">POS</th>
                      <th className="py-3 px-3 text-center">MED</th>
                      <th className="py-3 px-3 text-center">RIT</th>
                      <th className="py-3 px-3 text-center">TIR</th>
                      <th className="py-3 px-3 text-center">PAS</th>
                      <th className="py-3 px-3 text-center">DEF</th>
                      <th className="py-3 px-3 text-center">Valor</th>
                      <th className="py-3 px-4 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {career.squad.map((p, idx) => {
                      const isStarter = idx < 11;
                      const isPicked = swapIdx === idx;
                      return (
                        <tr
                          key={p.id}
                          className={isPicked ? 'bg-[#f59e0b]/18' : isStarter ? 'hover:bg-white/4' : 'bg-black/20 hover:bg-white/4'}
                        >
                          <td className="py-2.5 px-4 text-xs text-white/65">{isStarter ? 'Titular' : 'Sup.'}</td>
                          <td className="py-2.5 px-4 font-semibold">
                            <button
                              type="button"
                              onClick={() => {
                                if (swapIdx === null) setSwapIdx(idx);
                                else {
                                  commit(swapStarter(career, swapIdx, idx));
                                  setSwapIdx(null);
                                }
                              }}
                              className="hover:text-[#10b981] cursor-pointer text-left"
                            >
                              {p.number} · {p.name}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-center text-xs">{p.position}</td>
                          <td className="py-2.5 px-3 text-center font-display text-xl font-extrabold text-[#f59e0b]">{p.rating}</td>
                          <td className="py-2.5 px-3 text-center text-white/80">{p.pace}</td>
                          <td className="py-2.5 px-3 text-center text-white/80">{p.shooting}</td>
                          <td className="py-2.5 px-3 text-center text-white/80">{p.passing}</td>
                          <td className="py-2.5 px-3 text-center text-white/80">{p.defending}</td>
                          <td className="py-2.5 px-3 text-center text-white/80">€{p.valueM.toFixed(1)}M</td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleSell(p.id)}
                              className="px-3 py-1 rounded bg-white/8 hover:bg-red-500/25 text-xs text-white/80 hover:text-red-200 cursor-pointer"
                            >
                              Vender
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'market' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#111921] border border-white/10 flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-white/45 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={marketSearch}
                    onChange={(e) => setMarketSearch(e.target.value)}
                    placeholder="Buscar jugador o club..."
                    aria-label="Buscar en mercado"
                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0a1016] border border-white/15 text-sm text-white"
                  />
                </div>
                <select
                  value={marketPos}
                  onChange={(e) => setMarketPos(e.target.value as 'ALL' | Position)}
                  className="bg-[#0a1016] border border-white/15 rounded-lg px-3 py-2 text-sm text-white"
                >
                  <option value="ALL">Todas pos.</option>
                  <option value="POR">Porteros (POR)</option>
                  <option value="DEF">Defensas (DEF)</option>
                  <option value="MED">Medios (MED)</option>
                  <option value="DEL">Delanteros (DEL)</option>
                </select>
                <select
                  value={marketLeague}
                  onChange={(e) => setMarketLeague(e.target.value as 'all' | LeagueId)}
                  className="bg-[#0a1016] border border-white/15 rounded-lg px-3 py-2 text-sm text-white"
                >
                  <option value="all">Todas ligas</option>
                  <option value="premier">Premier League</option>
                  <option value="laliga">LaLiga</option>
                </select>
                <label className="text-xs text-white/70 flex items-center gap-2 tabular-nums">
                  Máx. €{maxPrice}M
                  <input
                    type="range"
                    min={10}
                    max={250}
                    step={5}
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(Number(e.target.value))}
                    className="accent-[#10b981]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {marketList.map((p) => {
                  const canAfford = career.budgetM >= p.valueM;
                  return (
                    <div
                      key={p.id}
                      className="p-4 rounded-xl bg-[#111921] border border-white/10 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-display text-2xl font-bold leading-tight">{p.name}</div>
                          <div className="text-xs text-white/60">
                            {p.clubName} · {p.position} · {p.age} años
                          </div>
                        </div>
                        <div className="font-display text-3xl font-extrabold text-[#f59e0b] tabular-nums">
                          {p.rating}
                        </div>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5 text-center text-xs tabular-nums bg-black/25 rounded-lg py-2">
                        <div><div className="text-white/50 text-[10px]">RIT</div><div className="font-bold">{p.pace}</div></div>
                        <div><div className="text-white/50 text-[10px]">TIR</div><div className="font-bold">{p.shooting}</div></div>
                        <div><div className="text-white/50 text-[10px]">PAS</div><div className="font-bold">{p.passing}</div></div>
                        <div><div className="text-white/50 text-[10px]">DEF</div><div className="font-bold">{p.defending}</div></div>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <div>
                          <div className="text-[10px] uppercase text-white/50">Cláusula</div>
                          <div className="font-display text-xl font-extrabold text-white tabular-nums">€{p.valueM.toFixed(1)}M</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleBuy(p.id, p.clubId, p.valueM)}
                          className={`px-4 py-2 rounded-lg text-xs font-bold uppercase cursor-pointer transition-colors ${
                            canAfford
                              ? 'bg-[#10b981] hover:bg-[#0ea372] text-[#051510]'
                              : 'bg-white/10 text-white/50 hover:bg-white/15'
                          }`}
                        >
                          Fichar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'calendar' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-bold">Calendario de tu Club</h2>
                {myNextFixture && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = simulateMatchday(career, true);
                      commit(next);
                    }}
                    className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-semibold cursor-pointer"
                  >
                    Simular Jornada {career.matchday}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 tabular-nums">
                {career.fixtures
                  .filter((f) => f.homeClubId === career.clubId || f.awayClubId === career.clubId)
                  .map((fx) => {
                    const hc = getClubById(fx.homeClubId);
                    const ac = getClubById(fx.awayClubId);
                    const isNext = myNextFixture?.id === fx.id;
                    return (
                      <div
                        key={fx.id}
                        className={`p-3.5 rounded-xl border flex items-center justify-between gap-2 ${
                          isNext ? 'bg-[#132520] border-[#10b981]' : 'bg-[#111921] border-white/10'
                        }`}
                      >
                        <div className="text-xs text-white/55 w-10">J{fx.matchday}</div>
                        <div className="flex-1 flex items-center justify-center gap-2 text-sm font-semibold">
                          <ClubCrest club={hc} size={22} />
                          <span className="truncate">{hc.shortName}</span>
                          <span className="font-display text-lg px-2 text-white/90">
                            {fx.played ? `${fx.homeScore} — ${fx.awayScore}` : 'vs'}
                          </span>
                          <span className="truncate">{ac.shortName}</span>
                          <ClubCrest club={ac} size={22} />
                        </div>
                        <div className="text-xs text-right w-16 text-white/55">
                          {fx.played ? 'Final' : isNext ? 'Próximo' : 'Pend.'}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
