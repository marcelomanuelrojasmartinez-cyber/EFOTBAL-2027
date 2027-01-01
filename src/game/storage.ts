import { CLUBS, getClubById } from '../data/clubs';
import { simulateScore } from './career';
import type { GameOptions, LeagueId, PlayerStatsSummary, RecentMatchRecord, TournamentMatch, TournamentState } from './types';

const OPTIONS_KEY = 'efotbal2026_options_v1';
const STATS_KEY = 'efotbal2026_stats_v1';
const TOURNAMENT_KEY = 'efotbal2026_tournament_v1';

export const DEFAULT_OPTIONS: GameOptions = {
  muted: false,
  uiSfx: true,
  volume: 0.85,
  defaultCamera: 'broadcast',
  graphicsQuality: 'high',
  touchControls: 'auto',
  commentatorEnabled: true,
  commentatorVolume: 0.9,
  commentatorEngine: 'neural',
  commentatorDuo: true,
};
export const EMPTY_STATS: PlayerStatsSummary = { played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, winStreak: 0, bestStreak: 0, recent: [] };

export function loadOptions(): GameOptions {
  try {
    const raw = localStorage.getItem(OPTIONS_KEY); if (!raw) return DEFAULT_OPTIONS;
    const p = JSON.parse(raw) as Partial<GameOptions>;
    return {
      muted: Boolean(p.muted), uiSfx: p.uiSfx !== false,
      volume: typeof p.volume === 'number' ? Math.max(0, Math.min(1, p.volume)) : DEFAULT_OPTIONS.volume,
      defaultCamera: p.defaultCamera === 'tele' || p.defaultCamera === 'behind' || p.defaultCamera === 'broadcast' ? p.defaultCamera : 'broadcast',
      graphicsQuality:
        p.graphicsQuality === 'low' ||
        p.graphicsQuality === 'medium' ||
        p.graphicsQuality === 'high' ||
        p.graphicsQuality === 'ultra'
          ? p.graphicsQuality
          : 'high',
      touchControls: p.touchControls === 'on' || p.touchControls === 'off' || p.touchControls === 'auto' ? p.touchControls : 'auto',
      commentatorEnabled: p.commentatorEnabled !== false,
      commentatorVolume: typeof p.commentatorVolume === 'number' ? Math.max(0, Math.min(1, p.commentatorVolume)) : 0.9,
      commentatorEngine: p.commentatorEngine === 'local' ? 'local' : 'neural',
      commentatorDuo: p.commentatorDuo !== false,
    };
  } catch { return DEFAULT_OPTIONS; }
}
export function saveOptions(opts: GameOptions): void { try { localStorage.setItem(OPTIONS_KEY, JSON.stringify(opts)); } catch { /* ignore */ } }

export function loadStats(): PlayerStatsSummary {
  try {
    const raw = localStorage.getItem(STATS_KEY); if (!raw) return EMPTY_STATS;
    const p = JSON.parse(raw) as Partial<PlayerStatsSummary>;
    return { played: Number(p.played) || 0, won: Number(p.won) || 0, drawn: Number(p.drawn) || 0, lost: Number(p.lost) || 0, goalsFor: Number(p.goalsFor) || 0, goalsAgainst: Number(p.goalsAgainst) || 0, winStreak: Number(p.winStreak) || 0, bestStreak: Number(p.bestStreak) || 0, recent: Array.isArray(p.recent) ? p.recent.slice(0, 12) : [] };
  } catch { return EMPTY_STATS; }
}
export function saveStats(stats: PlayerStatsSummary): void { try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch { /* ignore */ } }

export function recordMatchResult(prev: PlayerStatsSummary, record: Omit<RecentMatchRecord, 'id' | 'timestamp'>, userSide: 'home' | 'away' = 'home'): PlayerStatsSummary {
  const myGoals = userSide === 'home' ? record.homeScore : record.awayScore;
  const oppGoals = userSide === 'home' ? record.awayScore : record.homeScore;
  const won = myGoals > oppGoals ? 1 : 0, drawn = myGoals === oppGoals ? 1 : 0, lost = myGoals < oppGoals ? 1 : 0;
  const nextStreak = won ? prev.winStreak + 1 : 0;
  const entry: RecentMatchRecord = { ...record, id: `m-${Date.now()}-${prev.played}`, timestamp: Date.now() };
  return { played: prev.played + 1, won: prev.won + won, drawn: prev.drawn + drawn, lost: prev.lost + lost, goalsFor: prev.goalsFor + myGoals, goalsAgainst: prev.goalsAgainst + oppGoals, winStreak: nextStreak, bestStreak: Math.max(prev.bestStreak, nextStreak), recent: [entry, ...prev.recent].slice(0, 12) };
}

export function createTournament(userClubId: string, scope: 'mixed' | LeagueId, rng: () => number = Math.random): TournamentState {
  const userClub = getClubById(userClubId);
  const candidates = CLUBS.filter((c) => c.id !== userClub.id && (scope === 'mixed' ? c.league !== 'nations' : c.league === scope)).sort((a, b) => b.rating - a.rating).slice(0, 14);
  for (let i = candidates.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [candidates[i], candidates[j]] = [candidates[j], candidates[i]]; }
  const seeds = [userClub.id, ...candidates.slice(0, 7).map((c) => c.id)];
  const matches: TournamentMatch[] = [
    { id: 'qf-0', round: 'quarter', slot: 0, homeClubId: seeds[0], awayClubId: seeds[1], played: false },
    { id: 'qf-1', round: 'quarter', slot: 1, homeClubId: seeds[2], awayClubId: seeds[3], played: false },
    { id: 'qf-2', round: 'quarter', slot: 2, homeClubId: seeds[4], awayClubId: seeds[5], played: false },
    { id: 'qf-3', round: 'quarter', slot: 3, homeClubId: seeds[6], awayClubId: seeds[7], played: false },
    { id: 'sf-0', round: 'semi', slot: 0, homeClubId: null, awayClubId: null, played: false },
    { id: 'sf-1', round: 'semi', slot: 1, homeClubId: null, awayClubId: null, played: false },
    { id: 'fin-0', round: 'final', slot: 0, homeClubId: null, awayClubId: null, played: false },
  ];
  const name = scope === 'laliga' ? 'Copa LaLiga EFOTBAL 2026' : scope === 'premier' ? 'Copa Premier EFOTBAL 2026' : scope === 'nations' ? 'Copa Mundial FIFA 2026' : 'Copa Mundial de Clubes EFOTBAL 2026';
  return { id: `cup-${Date.now()}`, name, scope, userClubId: userClub.id, matches, championClubId: null, createdAt: Date.now() };
}

export function applyTournamentResult(state: TournamentState, matchId: string, homeScore: number, awayScore: number): TournamentState {
  const matches = state.matches.map((m) => ({ ...m }));
  const target = matches.find((m) => m.id === matchId);
  if (!target || !target.homeClubId || !target.awayClubId) return state;
  let h = homeScore, a = awayScore, winner = h > a ? target.homeClubId : a > h ? target.awayClubId : '';
  if (!winner) {
    if (target.homeClubId === state.userClubId) winner = target.homeClubId;
    else if (target.awayClubId === state.userClubId) winner = target.awayClubId;
    else winner = getClubById(target.homeClubId).rating >= getClubById(target.awayClubId).rating ? target.homeClubId : target.awayClubId;
    if (winner === target.homeClubId) h += 1; else a += 1;
  }
  target.homeScore = h; target.awayScore = a; target.winnerClubId = winner; target.played = true;
  if (target.round === 'quarter') {
    const sf = matches.find((m) => m.id === (target.slot < 2 ? 'sf-0' : 'sf-1'));
    if (sf) { if (target.slot % 2 === 0) sf.homeClubId = winner; else sf.awayClubId = winner; }
  } else if (target.round === 'semi') {
    const fin = matches.find((m) => m.id === 'fin-0');
    if (fin) { if (target.slot === 0) fin.homeClubId = winner; else fin.awayClubId = winner; }
  }
  const fin = matches.find((m) => m.id === 'fin-0');
  return { ...state, matches, championClubId: fin?.played ? (fin.winnerClubId ?? null) : null };
}

export function simulateTournamentRound(state: TournamentState, includeUserMatch: boolean, rng: () => number = Math.random): TournamentState {
  let next = state;
  for (const m of state.matches) {
    if (m.played || !m.homeClubId || !m.awayClubId) continue;
    if (!includeUserMatch && (m.homeClubId === state.userClubId || m.awayClubId === state.userClubId)) continue;
    const res = simulateScore(getClubById(m.homeClubId).rating, getClubById(m.awayClubId).rating, rng);
    next = applyTournamentResult(next, m.id, res.homeScore, res.awayScore);
  }
  return next;
}
export function saveTournament(state: TournamentState | null): void { try { if (!state) localStorage.removeItem(TOURNAMENT_KEY); else localStorage.setItem(TOURNAMENT_KEY, JSON.stringify(state)); } catch { /* ignore */ } }
export function loadTournament(): TournamentState | null { try { const raw = localStorage.getItem(TOURNAMENT_KEY); if (!raw) return null; const p = JSON.parse(raw) as TournamentState; return p?.id && Array.isArray(p.matches) ? p : null; } catch { return null; } }
