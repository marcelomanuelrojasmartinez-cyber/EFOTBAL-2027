import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyFixtureResult,
  buildMarketPlayers,
  createNewCareer,
  generateRoundRobinFixtures,
  sellPlayer,
  signPlayer,
  simulateMatchday,
  sortStandings,
} from './career';
import { CLUBS } from '../data/clubs';

test('generateRoundRobinFixtures creates 190 unique matches across 19 matchdays for 20 clubs', () => {
  const laligaIds = CLUBS.filter((c) => c.league === 'laliga').map((c) => c.id);
  assert.equal(laligaIds.length, 20);
  const fixtures = generateRoundRobinFixtures(laligaIds);
  assert.equal(fixtures.length, 190);
  const maxRound = Math.max(...fixtures.map((f) => f.matchday));
  assert.equal(maxRound, 19);
  for (const fx of fixtures) {
    assert.notEqual(fx.homeClubId, fx.awayClubId);
  }
});

test('applyFixtureResult awards 3 points to winner and sorts standings properly', () => {
  const career = createNewCareer('real-madrid', 'Carlos');
  const firstFx = career.fixtures[0];
  const updated = applyFixtureResult(career, firstFx.id, 3, 1);
  const homeRow = updated.standings.find((r) => r.clubId === firstFx.homeClubId)!;
  const awayRow = updated.standings.find((r) => r.clubId === firstFx.awayClubId)!;
  assert.equal(homeRow.points, 3);
  assert.equal(homeRow.won, 1);
  assert.equal(homeRow.gf, 3);
  assert.equal(homeRow.ga, 1);
  assert.equal(awayRow.points, 0);
  assert.equal(awayRow.lost, 1);
  const sorted = sortStandings(updated.standings);
  assert.equal(sorted[0].points, 3);
});

test('signPlayer validates budget and minimum fee before transferring player', () => {
  const career = createNewCareer('real-madrid', 'Carlos');
  const market = buildMarketPlayers(career, 'premier');
  const target = market.find((p) => p.valueM <= career.budgetM * 0.5)!;
  assert.ok(target, 'should find an affordable target');

  const rejectedLow = signPlayer(career, target.id, target.clubId, target.valueM * 0.5);
  assert.equal(rejectedLow.ok, false);

  const rejectedBudget = signPlayer(
    { ...career, budgetM: 1 },
    target.id,
    target.clubId,
    target.valueM,
  );
  assert.equal(rejectedBudget.ok, false);

  const fee = Math.ceil(target.valueM);
  const accepted = signPlayer(career, target.id, target.clubId, fee);
  assert.equal(accepted.ok, true);
  assert.equal(accepted.state.squad.length, career.squad.length + 1);
  assert.ok(Math.abs(accepted.state.budgetM - (career.budgetM - fee)) < 0.05);
  assert.equal(accepted.state.transfers.length, 1);
});

test('sellPlayer removes player from squad and increases club budget', () => {
  const career = createNewCareer('arsenal', 'Mikel');
  const target = career.squad[career.squad.length - 1];
  const res = sellPlayer(career, target.id);
  assert.equal(res.ok, true);
  assert.equal(res.state.squad.length, career.squad.length - 1);
  assert.ok(res.state.budgetM > career.budgetM);
  assert.equal(res.state.transfers.length, 1);
});

test('simulateMatchday plays all fixtures in matchday 1 and advances to matchday 2', () => {
  const career = createNewCareer('barcelona', 'Hansi');
  const next = simulateMatchday(career, true, () => 0.42);
  assert.equal(next.matchday, 2);
  const md1 = next.fixtures.filter((f) => f.matchday === 1);
  assert.equal(md1.every((f) => f.played), true);
  const totalPlayed = next.standings.reduce((s, r) => s + r.played, 0);
  assert.equal(totalPlayed, 20);
});
