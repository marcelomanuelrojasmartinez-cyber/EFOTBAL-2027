import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applyTournamentResult, createTournament, EMPTY_STATS, recordMatchResult, simulateTournamentRound } from './storage';

describe('EFOTBAL 2026 storage & tournament logic', () => {
  it('records wins, draws, losses, goals, and streak accurately', () => {
    let s = recordMatchResult(EMPTY_STATS, { homeClubId: 'real-madrid', awayClubId: 'arsenal', homeScore: 3, awayScore: 1, mode: 'quick' });
    assert.equal(s.played, 1); assert.equal(s.won, 1); assert.equal(s.goalsFor, 3); assert.equal(s.winStreak, 1);
    s = recordMatchResult(s, { homeClubId: 'real-madrid', awayClubId: 'barcelona', homeScore: 2, awayScore: 0, mode: 'tournament' });
    assert.equal(s.winStreak, 2); assert.equal(s.bestStreak, 2);
    s = recordMatchResult(s, { homeClubId: 'real-madrid', awayClubId: 'man-city', homeScore: 1, awayScore: 2, mode: 'quick' });
    assert.equal(s.played, 3); assert.equal(s.won, 2); assert.equal(s.lost, 1); assert.equal(s.winStreak, 0); assert.equal(s.bestStreak, 2);
  });
  it('creates valid 8-club knockout bracket containing user club', () => {
    const cup = createTournament('real-madrid', 'laliga', () => 0.42);
    assert.equal(cup.matches.length, 7);
    const quarters = cup.matches.filter((m) => m.round === 'quarter');
    assert.equal(quarters.length, 4); assert.equal(quarters[0].homeClubId, 'real-madrid');
    assert.equal(new Set(quarters.flatMap((m) => [m.homeClubId, m.awayClubId])).size, 8);
  });
  it('advances winners through quarters -> semis -> final to crown champion', () => {
    let cup = createTournament('arsenal', 'premier', () => 0.2);
    cup = applyTournamentResult(cup, 'qf-0', 2, 1); assert.equal(cup.matches.find((m) => m.id === 'sf-0')?.homeClubId, 'arsenal');
    cup = simulateTournamentRound(cup, false, () => 0.5); assert.ok(cup.matches.find((m) => m.id === 'sf-0')?.awayClubId);
    cup = applyTournamentResult(cup, 'sf-0', 1, 1); assert.equal(cup.matches.find((m) => m.id === 'fin-0')?.homeClubId, 'arsenal');
    cup = simulateTournamentRound(cup, false, () => 0.7); assert.ok(cup.matches.find((m) => m.id === 'fin-0')?.awayClubId);
    cup = applyTournamentResult(cup, 'fin-0', 3, 2); assert.equal(cup.championClubId, 'arsenal');
  });
});
