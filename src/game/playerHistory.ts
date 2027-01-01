import type {
  FieldPlayerState,
  PlayerCareerHistoryEntry,
  PlayerCareerHistoryMap,
  PlayerMatchPerformance,
  Position,
} from './types';

const PLAYER_HISTORY_KEY = 'efotbal2026_player_history_v1';

export function createEmptyPlayerPerf(p: Pick<FieldPlayerState, 'id' | 'name' | 'number' | 'team' | 'position'>, clubId: string): PlayerMatchPerformance {
  return {
    playerId: p.id,
    name: p.name,
    number: p.number,
    team: p.team,
    clubId,
    position: p.position,
    goals: 0,
    assists: 0,
    passesCompleted: 0,
    passesAttempted: 0,
    tackles: 0,
    recoveries: 0,
    saves: 0,
    goalsConceded: 0,
    fouls: 0,
    yellowCards: 0,
    redCard: false,
    errors: 0,
    injuries: 0,
    minutesPlayed: 0,
    rating: 6.2,
    isMvp: false,
  };
}

/**
 * Computes a realistic 0.0 - 10.0 match rating tailored to the player's position
 * using actual events recorded during the match.
 */
export function computePlayerMatchRating(
  perf: PlayerMatchPerformance,
  position: Position,
  teamGoalsFor: number,
  teamGoalsAgainst: number,
): number {
  let score = 6.2;
  const won = teamGoalsFor > teamGoalsAgainst;
  const draw = teamGoalsFor === teamGoalsAgainst;

  if (won) score += 0.45;
  else if (!draw) score -= 0.35;

  // Offensive impact
  score += perf.goals * (position === 'DEF' || position === 'POR' ? 1.5 : 1.05);
  score += perf.assists * 0.72;

  // Passing contribution & accuracy
  if (perf.passesAttempted >= 3) {
    const acc = perf.passesCompleted / Math.max(1, perf.passesAttempted);
    score += (acc - 0.65) * 1.45;
    score += Math.min(0.6, perf.passesCompleted * 0.025);
  } else {
    score += perf.passesCompleted * 0.04;
  }

  // Defensive & GK work
  score += Math.min(1.4, perf.recoveries * 0.22);
  score += Math.min(1.0, perf.tackles * 0.2);

  if (position === 'POR') {
    score += Math.min(2.6, perf.saves * 0.62);
    score -= perf.goalsConceded * 0.42;
    if (teamGoalsAgainst === 0 && perf.minutesPlayed >= 30) score += 0.65;
  } else if (position === 'DEF' && teamGoalsAgainst === 0 && perf.minutesPlayed >= 30) {
    score += 0.45;
  }

  // Discipline & errors
  score -= perf.errors * 0.55;
  score -= perf.fouls * 0.14;
  score -= perf.yellowCards * 0.38;
  if (perf.redCard) score -= 1.8;

  // Small minute-participation normalization if subbed late
  if (perf.minutesPlayed < 10 && perf.goals === 0 && perf.assists === 0 && perf.saves === 0) {
    score = 6.0 + (score - 6.0) * 0.35;
  }

  return Math.round(Math.max(1.0, Math.min(10.0, score)) * 10) / 10;
}

export function loadPlayerHistory(): PlayerCareerHistoryMap {
  try {
    const raw = localStorage.getItem(PLAYER_HISTORY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PlayerCareerHistoryMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function savePlayerHistory(map: PlayerCareerHistoryMap): void {
  try {
    localStorage.setItem(PLAYER_HISTORY_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors gracefully
  }
}

export function getPlayerHistoryKey(clubId: string, name: string): string {
  return `${clubId}::${name.trim().toLowerCase()}`;
}

export function recordMatchIntoPlayerHistory(
  prev: PlayerCareerHistoryMap,
  performances: PlayerMatchPerformance[],
  opponentNameByTeam: { home: string; away: string },
  timestamp = Date.now(),
): PlayerCareerHistoryMap {
  const next: PlayerCareerHistoryMap = { ...prev };
  const topScorerGoals = Math.max(0, ...performances.map((p) => p.goals));

  for (const p of performances) {
    if (p.minutesPlayed <= 0 && p.goals === 0 && p.assists === 0 && p.saves === 0) continue;
    const key = getPlayerHistoryKey(p.clubId, p.name);
    const existing: PlayerCareerHistoryEntry = next[key] ?? {
      key,
      name: p.name,
      clubId: p.clubId,
      position: p.position,
      number: p.number,
      matchesPlayed: 0,
      goals: 0,
      assists: 0,
      yellowCards: 0,
      redCards: 0,
      injuries: 0,
      minutesPlayed: 0,
      totalRating: 0,
      bestRating: 0,
      awards: [],
      history: [],
    };

    const awards = [...existing.awards];
    if (p.isMvp) awards.push('MVP');
    if (topScorerGoals >= 2 && p.goals === topScorerGoals && !awards.includes('Goleador del Partido')) {
      awards.push('Goleador del Partido');
    }
    if (p.position === 'POR' && p.saves >= 4) {
      awards.push('Muralla');
    }

    const opp = p.team === 'home' ? opponentNameByTeam.away : opponentNameByTeam.home;
    const updated: PlayerCareerHistoryEntry = {
      ...existing,
      number: p.number,
      position: p.position,
      matchesPlayed: existing.matchesPlayed + 1,
      goals: existing.goals + p.goals,
      assists: existing.assists + p.assists,
      yellowCards: existing.yellowCards + p.yellowCards,
      redCards: existing.redCards + (p.redCard ? 1 : 0),
      injuries: existing.injuries + p.injuries,
      minutesPlayed: existing.minutesPlayed + Math.max(1, Math.round(p.minutesPlayed)),
      totalRating: Math.round((existing.totalRating + p.rating) * 10) / 10,
      bestRating: Math.max(existing.bestRating, p.rating),
      awards: awards.slice(-12),
      history: [
        {
          timestamp,
          opponent: opp,
          rating: p.rating,
          goals: p.goals,
          assists: p.assists,
          minutes: Math.max(1, Math.round(p.minutesPlayed)),
          mvp: Boolean(p.isMvp),
        },
        ...existing.history,
      ].slice(0, 10),
    };

    next[key] = updated;
  }

  return next;
}
