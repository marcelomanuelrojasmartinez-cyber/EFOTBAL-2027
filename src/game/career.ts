import { CLUBS, getClubById } from '../data/clubs';
import type { CareerState, Club, Fixture, FormationId, LeagueId, PlayerCard, StandingRow } from './types';

const CAREER_STORAGE_KEY = 'estadio_total_career_v1';

export function generateRoundRobinFixtures(leagueClubIds: string[]): Fixture[] {
  const ids = [...leagueClubIds];
  if (ids.length % 2 === 1) ids.push('BYE');
  const n = ids.length, totalRounds = n - 1, half = n / 2;
  const fixtures: Fixture[] = [];
  for (let round = 0; round < totalRounds; round++) {
    for (let i = 0; i < half; i++) {
      const home = ids[i], away = ids[n - 1 - i];
      if (home === 'BYE' || away === 'BYE') continue;
      const flip = round % 2 === 1 && i === 0;
      const h = flip ? away : home, a = flip ? home : away;
      fixtures.push({ id: `md${round + 1}-${h}-${a}`, matchday: round + 1, homeClubId: h, awayClubId: a, played: false });
    }
    ids.splice(1, 0, ids.pop()!);
  }
  return fixtures;
}

export function createNewCareer(clubId: string, managerName = 'Mánager'): CareerState {
  const club = getClubById(clubId);
  const leagueClubs = CLUBS.filter((c) => c.league === club.league);
  const allClubs: CareerState['allClubs'] = {};
  for (const c of CLUBS) {
    if (c.league === 'nations') continue;
    allClubs[c.id] = { budgetM: c.budgetM, players: c.players.map((p) => ({ ...p })), rating: c.rating };
  }
  const standings: StandingRow[] = leagueClubs.map((c) => ({ clubId: c.id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 }));
  return {
    managerName: managerName.trim() || 'Mánager',
    season: club.league === 'laliga' ? '2026/2027' : '2024/2025',
    leagueId: club.league, clubId: club.id, budgetM: club.budgetM, formation: club.formation,
    matchday: 1, totalMatchdays: leagueClubs.length - 1, squad: allClubs[club.id].players.map((p) => ({ ...p })),
    allClubs, standings, fixtures: generateRoundRobinFixtures(leagueClubs.map((c) => c.id)),
    transfers: [], lastMessage: `Bienvenido al banquillo de ${club.name}.`,
  };
}

export function recalcClubRating(players: PlayerCard[]): number {
  const top11 = [...players].sort((a, b) => b.rating - a.rating).slice(0, 11);
  return top11.length === 0 ? 70 : Math.round(top11.reduce((s, p) => s + p.rating, 0) / top11.length);
}

export function sortStandings(rows: StandingRow[]): StandingRow[] {
  return [...rows].sort((a, b) => b.points - a.points || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || a.clubId.localeCompare(b.clubId));
}

function sampleGoals(lambda: number, rng: () => number): number {
  const L = Math.exp(-lambda); let k = 0, p = 1;
  do { k++; p *= rng(); } while (p > L && k < 7);
  return k - 1;
}

export function simulateScore(homeRating: number, awayRating: number, rng: () => number = Math.random) {
  const diff = (homeRating - awayRating) / 10;
  return {
    homeScore: sampleGoals(Math.max(0.45, Math.min(3.4, 1.45 + diff * 0.65)), rng),
    awayScore: sampleGoals(Math.max(0.35, Math.min(3.1, 1.15 - diff * 0.65)), rng),
  };
}

export function applyFixtureResult(career: CareerState, fixtureId: string, homeScore: number, awayScore: number): CareerState {
  const fixtures = career.fixtures.map((f) => (f.id === fixtureId ? { ...f, homeScore, awayScore, played: true } : f));
  const target = fixtures.find((f) => f.id === fixtureId);
  if (!target) return career;
  const standings = career.standings.map((row) => {
    if (row.clubId === target.homeClubId) {
      const won = homeScore > awayScore ? 1 : 0, drawn = homeScore === awayScore ? 1 : 0, lost = homeScore < awayScore ? 1 : 0;
      return { ...row, played: row.played + 1, won: row.won + won, drawn: row.drawn + drawn, lost: row.lost + lost, gf: row.gf + homeScore, ga: row.ga + awayScore, points: row.points + won * 3 + drawn };
    }
    if (row.clubId === target.awayClubId) {
      const won = awayScore > homeScore ? 1 : 0, drawn = awayScore === homeScore ? 1 : 0, lost = awayScore < homeScore ? 1 : 0;
      return { ...row, played: row.played + 1, won: row.won + won, drawn: row.drawn + drawn, lost: row.lost + lost, gf: row.gf + awayScore, ga: row.ga + homeScore, points: row.points + won * 3 + drawn };
    }
    return row;
  });
  let budgetM = career.budgetM;
  if (target.homeClubId === career.clubId || target.awayClubId === career.clubId) {
    const isHome = target.homeClubId === career.clubId;
    const my = isHome ? homeScore : awayScore, opp = isHome ? awayScore : homeScore;
    budgetM = Math.round((budgetM + (my > opp ? 4.5 : my === opp ? 2 : 1)) * 10) / 10;
  }
  return { ...career, fixtures, standings: sortStandings(standings), budgetM };
}

export function simulateMatchday(career: CareerState, includeUserMatch: boolean, rng: () => number = Math.random): CareerState {
  let next = career;
  for (const fx of career.fixtures.filter((f) => f.matchday === career.matchday && !f.played)) {
    const isUser = fx.homeClubId === career.clubId || fx.awayClubId === career.clubId;
    if (isUser && !includeUserMatch) continue;
    const hr = next.allClubs[fx.homeClubId]?.rating ?? getClubById(fx.homeClubId).rating;
    const ar = next.allClubs[fx.awayClubId]?.rating ?? getClubById(fx.awayClubId).rating;
    const res = simulateScore(hr, ar, rng);
    next = applyFixtureResult(next, fx.id, res.homeScore, res.awayScore);
  }
  if (!next.fixtures.some((f) => f.matchday === next.matchday && !f.played) && next.matchday < next.totalMatchdays) {
    next = {
      ...next,
      matchday: next.matchday + 1,
      squad: next.squad.map((p) => ({ ...p, stamina: Math.min(100, p.stamina + 6) })),
      lastMessage: `Jornada ${next.matchday} completada. Comienza la jornada ${next.matchday + 1}.`,
    };
  }
  return next;
}

export function signPlayer(career: CareerState, playerId: string, fromClubId: string, offerFeeM: number) {
  if (fromClubId === career.clubId) return { ok: false, error: 'Este jugador ya pertenece a tu plantilla.', state: career };
  const seller = career.allClubs[fromClubId];
  const target = seller?.players.find((p) => p.id === playerId);
  if (!seller || !target) return { ok: false, error: 'El jugador ya no está disponible.', state: career };
  if (offerFeeM > career.budgetM) return { ok: false, error: 'Presupuesto insuficiente para completar el fichaje.', state: career };
  if (offerFeeM < target.valueM * 0.9) return { ok: false, error: `${getClubById(fromClubId).shortName} rechazó la oferta. Piden al menos €${Math.ceil(target.valueM * 0.95)}M.`, state: career };
  if (seller.players.length <= 12) return { ok: false, error: 'El club vendedor no tiene suficientes efectivos para dejarlo salir.', state: career };
  const moved: PlayerCard = { ...target, clubId: career.clubId };
  const newSellerPlayers = seller.players.filter((p) => p.id !== playerId);
  const newUserSquad = [...career.squad, moved];
  const allClubs = {
    ...career.allClubs,
    [fromClubId]: { budgetM: Math.round((seller.budgetM + offerFeeM) * 10) / 10, players: newSellerPlayers, rating: recalcClubRating(newSellerPlayers) },
    [career.clubId]: { budgetM: Math.round((career.budgetM - offerFeeM) * 10) / 10, players: newUserSquad, rating: recalcClubRating(newUserSquad) },
  };
  const transfer = { id: `tr-${Date.now()}-${playerId}`, playerName: moved.name, position: moved.position, rating: moved.rating, fromClubId, toClubId: career.clubId, feeM: Math.round(offerFeeM * 10) / 10, matchday: career.matchday, timestamp: Date.now() };
  return { ok: true, state: { ...career, budgetM: allClubs[career.clubId].budgetM, squad: newUserSquad, allClubs, transfers: [transfer, ...career.transfers].slice(0, 40), lastMessage: `¡Fichaje cerrado! ${moved.name} se une al club por €${offerFeeM.toFixed(1)}M.` } };
}

export function sellPlayer(career: CareerState, playerId: string) {
  if (career.squad.length <= 12) return { ok: false, error: 'Necesitas al menos 12 jugadores en plantilla.', state: career };
  const target = career.squad.find((p) => p.id === playerId);
  if (!target) return { ok: false, error: 'Jugador no encontrado en tu plantilla.', state: career };
  const candidates = Object.keys(career.allClubs).filter((id) => id !== career.clubId);
  const buyerId = candidates[Math.floor(target.rating) % candidates.length];
  const buyer = career.allClubs[buyerId];
  const saleFee = Math.round(target.valueM * 0.96 * 10) / 10;
  const newUserSquad = career.squad.filter((p) => p.id !== playerId);
  const soldCard: PlayerCard = { ...target, clubId: buyerId };
  const newBuyerPlayers = [...buyer.players, soldCard];
  const allClubs = {
    ...career.allClubs,
    [career.clubId]: { budgetM: Math.round((career.budgetM + saleFee) * 10) / 10, players: newUserSquad, rating: recalcClubRating(newUserSquad) },
    [buyerId]: { budgetM: Math.max(5, Math.round((buyer.budgetM - saleFee) * 10) / 10), players: newBuyerPlayers, rating: recalcClubRating(newBuyerPlayers) },
  };
  return { ok: true, state: { ...career, budgetM: allClubs[career.clubId].budgetM, squad: newUserSquad, allClubs, transfers: [{ id: `tr-sell-${Date.now()}-${playerId}`, playerName: soldCard.name, position: soldCard.position, rating: soldCard.rating, fromClubId: career.clubId, toClubId: buyerId, feeM: saleFee, matchday: career.matchday, timestamp: Date.now() }, ...career.transfers].slice(0, 40), lastMessage: `${target.name} vendido a ${getClubById(buyerId).shortName} por €${saleFee.toFixed(1)}M.` } };
}

export function trainSquad(career: CareerState): CareerState {
  const trained = career.squad.map((p) => {
    const g = p.rating < 93 && p.age <= 27 && Math.random() < 0.35;
    return { ...p, rating: g ? p.rating + 1 : p.rating, pace: g ? Math.min(98, p.pace + 1) : p.pace, shooting: g ? Math.min(98, p.shooting + 1) : p.shooting, passing: g ? Math.min(98, p.passing + 1) : p.passing, defending: g ? Math.min(98, p.defending + 1) : p.defending, stamina: Math.max(72, p.stamina - 4) };
  });
  const upgraded = trained.filter((p, i) => p.rating > career.squad[i].rating).length;
  return {
    ...career, squad: trained,
    allClubs: { ...career.allClubs, [career.clubId]: { ...career.allClubs[career.clubId], players: trained, rating: recalcClubRating(trained) } },
    lastMessage: upgraded > 0 ? `Entrenamiento completado: ${upgraded} jugador${upgraded > 1 ? 'es subieron' : ' subió'} de media.` : 'Entrenamiento completado: ritmo táctico óptimo.',
  };
}

export function setCareerFormation(career: CareerState, formation: FormationId): CareerState { return { ...career, formation }; }
export function swapStarter(career: CareerState, idxA: number, idxB: number): CareerState {
  if (idxA === idxB || idxA < 0 || idxB < 0 || idxA >= career.squad.length || idxB >= career.squad.length) return career;
  const squad = [...career.squad]; const t = squad[idxA]; squad[idxA] = squad[idxB]; squad[idxB] = t;
  return { ...career, squad, allClubs: { ...career.allClubs, [career.clubId]: { ...career.allClubs[career.clubId], players: squad, rating: recalcClubRating(squad) } } };
}
export function saveCareer(career: CareerState): void { try { localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(career)); } catch {} }
export function loadCareer(): CareerState | null {
  try {
    const raw = localStorage.getItem(CAREER_STORAGE_KEY); if (!raw) return null;
    const p = JSON.parse(raw) as CareerState;
    return p?.clubId && Array.isArray(p.squad) && Array.isArray(p.standings) ? p : null;
  } catch { return null; }
}
export function clearCareer(): void { try { localStorage.removeItem(CAREER_STORAGE_KEY); } catch {} }
export function buildMarketPlayers(career: CareerState, leagueFilter?: LeagueId | 'all') {
  const result: Array<PlayerCard & { clubName: string; clubAbbr: string; league: LeagueId }> = [];
  for (const [clubId, data] of Object.entries(career.allClubs)) {
    if (clubId === career.clubId) continue;
    const club: Club = getClubById(clubId);
    if (leagueFilter && leagueFilter !== 'all' && club.league !== leagueFilter) continue;
    for (const p of data.players) result.push({ ...p, clubName: club.shortName, clubAbbr: club.abbr, league: club.league });
  }
  return result.sort((a, b) => b.rating - a.rating);
}
