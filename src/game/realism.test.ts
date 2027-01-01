import assert from 'node:assert/strict';
import test from 'node:test';
import { CommentaryEngine } from './commentator';
import { EMPTY_INPUT, MatchSimulation } from './matchSim';
import { BALL_RADIUS, stepBallPhysics } from './physics';
import {
  computePlayerMatchRating,
  createEmptyPlayerPerf,
  recordMatchIntoPlayerHistory,
} from './playerHistory';
import { TRAINING_DRILLS, TrainingSession, updateBestScore } from './training';
import { createInitialWeather, getWeatherModifiers, stepDynamicWeather } from './weather';
import type { BallState, PlayerMatchPerformance } from './types';

function makeBall(overrides: Partial<BallState> = {}): BallState {
  return {
    x: 0,
    y: BALL_RADIUS,
    z: 0,
    vx: 0,
    vy: 0,
    vz: -18,
    spinX: 0,
    spinY: 0,
    spinZ: 0,
    ownerId: null,
    lastTouchTeam: null,
    lastTouchPlayerId: null,
    lastKickTime: 0,
    ...overrides,
  };
}

test('weather physics: rain skips faster, snow resists more, wind drifts aerial balls', () => {
  const clearW = createInitialWeather('clear');
  const rainW = createInitialWeather('rain');
  const snowW = createInitialWeather('snow');
  const windW = createInitialWeather('wind');

  const dryMod = getWeatherModifiers(clearW);
  const rainMod = getWeatherModifiers(rainW);
  const snowMod = getWeatherModifiers(snowW);
  const windMod = getWeatherModifiers(windW);

  assert.ok(rainMod.rollFrictionMult < dryMod.rollFrictionMult, 'wet turf should have less rolling friction');
  assert.ok(snowMod.rollFrictionMult > dryMod.rollFrictionMult, 'snow should increase rolling friction');
  assert.ok(Math.hypot(windMod.windX, windMod.windZ) > 0.5, 'wind condition should generate lateral drift');

  const bDry = makeBall({ x: 0, y: 4.5, vz: -15 });
  const bWind = makeBall({ x: 0, y: 4.5, vz: -15 });
  for (let i = 0; i < 30; i++) {
    stepBallPhysics(bDry, 1 / 60, false, dryMod);
    stepBallPhysics(bWind, 1 / 60, false, windMod);
  }
  assert.notEqual(Math.round(bWind.x * 100), Math.round(bDry.x * 100), 'aerial ball should drift with wind');

  // Dynamic weather steps safely
  const evolving = createInitialWeather('clear');
  evolving.changeMinute = 10;
  stepDynamicWeather(evolving, 15, 0.5, () => 0.2);
  assert.equal(typeof evolving.wetness, 'number');
});

test('player rating calculation stays bounded [0, 10] and rewards performance', () => {
  const base = createEmptyPlayerPerf(
    { id: 'home-9', name: 'Mbappé', number: 9, team: 'home', position: 'DEL' },
    'real-madrid',
  );
  base.minutesPlayed = 90;
  base.goals = 2;
  base.assists = 1;
  base.passesAttempted = 20;
  base.passesCompleted = 18;
  const starRating = computePlayerMatchRating(base, 'DEL', 3, 1);
  assert.ok(starRating >= 8.0 && starRating <= 10, `expected high star rating, got ${starRating}`);

  const rough = createEmptyPlayerPerf(
    { id: 'away-4', name: 'Defensor', number: 4, team: 'away', position: 'DEF' },
    'arsenal',
  );
  rough.minutesPlayed = 60;
  rough.fouls = 4;
  rough.errors = 3;
  rough.redCard = true;
  const lowRating = computePlayerMatchRating(rough, 'DEF', 0, 3);
  assert.ok(lowRating >= 0 && lowRating <= 5.5, `expected low rating after red card & errors, got ${lowRating}`);
});

test('player career history accumulates matches, goals, assists, awards, and ratings', () => {
  const perf: PlayerMatchPerformance = {
    ...createEmptyPlayerPerf(
      { id: 'home-9', name: 'Mbappé', number: 9, team: 'home', position: 'DEL' },
      'real-madrid',
    ),
    minutesPlayed: 90,
    goals: 2,
    assists: 1,
    rating: 9.2,
    isMvp: true,
  };
  const h1 = recordMatchIntoPlayerHistory({}, [perf], { home: 'Real Madrid', away: 'Arsenal' });
  const key = Object.keys(h1)[0];
  assert.ok(key);
  assert.equal(h1[key].matchesPlayed, 1);
  assert.equal(h1[key].goals, 2);
  assert.equal(h1[key].assists, 1);
  assert.ok(h1[key].awards.length >= 1);

  const h2 = recordMatchIntoPlayerHistory(
    h1,
    [{ ...perf, goals: 1, assists: 0, rating: 8.4, isMvp: false }],
    { home: 'Real Madrid', away: 'Barcelona' },
  );
  assert.equal(h2[key].matchesPlayed, 2);
  assert.equal(h2[key].goals, 3);
  assert.equal(h2[key].history.length, 2);
});

test('match simulation supports 7 tactics, weather switching, entrance skip, and ratings', () => {
  const sim = new MatchSimulation({
    homeClubId: 'real-madrid',
    awayClubId: 'barcelona',
    homeFormation: '4-3-3',
    awayFormation: '4-3-3',
    durationMinutes: 5,
    difficulty: 'pro',
    weather: 'rain',
    importance: 'final',
  });
  assert.equal(sim.weather.condition, 'rain');
  assert.equal(sim.matchImportance, 'final');
  assert.equal(sim.entranceState?.isMajorMatch, true);

  sim.skipEntrance();
  assert.notEqual(sim.status, 'entrance');

  for (const tac of ['high_press', 'balanced', 'park_bus', 'counter', 'possession', 'wing_play', 'center_attack'] as const) {
    sim.setTeamTactic('home', tac);
    assert.equal(sim.homeTactic, tac);
    sim.step(1 / 60, EMPTY_INPUT, EMPTY_INPUT);
  }

  const ratings = sim.getPlayerRatings();
  assert.ok(ratings.length >= 22, 'should emit ratings for all active players');
  assert.ok(ratings.every((r) => r.rating >= 0 && r.rating <= 10));
});

test('commentator maps new VAR, injury, and weather_change events', () => {
  const eng = new CommentaryEngine(() => 0.1);
  const ctx = {
    minute: 55,
    half: 2 as const,
    status: 'playing' as const,
    homeTeamName: 'Real Madrid',
    awayTeamName: 'Barcelona',
    homeScore: 1,
    awayScore: 1,
  };
  const varLine = eng.consumeMatchEvent(
    { id: 'ev-var-1', minute: 55, type: 'var_check', team: 'home', text: 'Revisión de gol por posible fuera de juego' },
    ctx,
    10_000,
  );
  assert.ok(varLine && varLine.category === 'var_check');

  const injLine = eng.consumeMatchEvent(
    { id: 'ev-inj-1', minute: 58, type: 'injury', team: 'away', playerName: 'Pedri', text: 'Lesión de Pedri' },
    ctx,
    20_000,
  );
  assert.ok(injLine && injLine.category === 'injury');

  const wxLine = eng.consumeMatchEvent(
    { id: 'ev-wx-1', minute: 62, type: 'weather_change', text: 'Comienza a llover sobre el estadio' },
    ctx,
    35_000,
  );
  assert.ok(wxLine && wxLine.category === 'weather_change');
});

test('training mode provides 8 playable drills and tracks best scores', () => {
  assert.equal(TRAINING_DRILLS.length, 8);
  for (const drill of TRAINING_DRILLS) {
    const sess = new TrainingSession(drill.id, 'real-madrid', {});
    sess.step(1 / 60, { ...EMPTY_INPUT, moveX: 0.4, moveZ: -0.6 });
    const hud = sess.getHudState();
    assert.equal(hud.drillId, drill.id);
    assert.ok(hud.timeLeft > 0);
  }
  const upd = updateBestScore({ shooting: 200 }, 'shooting', 450);
  assert.equal(upd.improved, true);
  assert.equal(upd.scores.shooting, 450);
});
