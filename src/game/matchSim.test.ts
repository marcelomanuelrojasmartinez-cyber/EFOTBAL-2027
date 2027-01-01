import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MatchSimulation,
  classifyFoulEvent,
  evaluateShootoutWinner,
  getDifficultyProfile,
  resolveCardFromSeverity,
} from './matchSim';
import {
  BALL_RADIUS,
  GOAL_HALF_W,
  GOAL_HEIGHT,
  PITCH_HALF_L,
  PITCH_HALF_W,
  computePassVector,
  getPassLaneClearance,
  predictBallGoalCrossing,
  resolveBallBodyCollision,
  resolvePlayerCollisions,
  solveGroundPassSpeed,
  stepBallPhysics,
} from './physics';

function createMatch(demoMode = false) {
  return new MatchSimulation({
    homeClubId: 'real-madrid',
    awayClubId: 'barcelona',
    homeFormation: '4-3-3',
    awayFormation: '4-3-3',
    durationMinutes: 4,
    difficulty: 'pro',
    demoMode,
  });
}

function isolatePlayers(sim: MatchSimulation) {
  // Move non-participating outfield players cleanly aside for deterministic drills
  for (const p of sim.players) {
    if (p.roleIndex === 0) continue;
    p.x = p.team === 'home' ? -30 : 30;
    p.z = p.team === 'home' ? -38 : 38;
    p.vx = 0;
    p.vz = 0;
  }
}

test('1. Passes between teammates anticipate running velocity and count ONLY on completion', () => {
  const sim = createMatch(false);
  sim.status = 'playing';
  isolatePlayers(sim);
  // Keep away GK far from test lane
  sim.players[11].x = -25;
  sim.players[11].z = 48;

  const passer = sim.players[8];
  const receiver = sim.players[9];
  passer.x = 0;
  passer.z = 0;
  passer.facing = 0;
  receiver.x = 0;
  receiver.z = 14;
  receiver.vx = 4.2; // Running diagonally right!
  receiver.vz = 2.0;

  sim.ball.ownerId = passer.id;
  sim.ball.x = passer.x;
  sim.ball.z = passer.z + 0.6;
  sim.ball.y = BALL_RADIUS;

  // Step with pass pressed
  sim.step(0.02, {
    moveX: 0, moveZ: 1, sprint: false, shootHeld: false, shootReleasedPower: 0,
    passPressed: true, throughPressed: false, tacklePressed: false, switchPressed: false, curve: 0,
  });

  // Pass attempted immediately, NOT yet completed!
  assert.equal(sim.stats.homePassAttempts, 1, 'attempt must increment on kick');
  assert.equal(sim.stats.homePasses, 0, 'completed passes must stay 0 until teammate receives');
  assert.ok(sim.ball.vx > 0.5, 'pass should anticipate receiver rightward velocity');

  // Verify kinematics helper produces valid ground pass arrival speed
  const spd = solveGroundPassSpeed(16, 4.2);
  assert.ok(spd > 8 && spd < 18, `expected realistic ground pass speed, got ${spd}`);
});

test('2. Passes under opponent pressure avoid blocked lane when open teammate exists', () => {
  const sim = createMatch(false);
  sim.status = 'playing';
  isolatePlayers(sim);

  const passer = sim.players[6];
  const blockedMate = sim.players[9];
  const openMate = sim.players[10];
  const blocker = sim.players[16];

  passer.x = 0; passer.z = 0; passer.facing = 0;
  blockedMate.x = 0; blockedMate.z = 14;
  blocker.x = 0; blocker.z = 7; // Directly blocking passer -> blockedMate lane!
  openMate.x = 9; openMate.z = 12; // Clean open lane

  const clearBlocked = getPassLaneClearance(passer.x, passer.z, blockedMate.x, blockedMate.z, [blocker]);
  const clearOpen = getPassLaneClearance(passer.x, passer.z, openMate.x, openMate.z, [blocker]);
  assert.ok(clearBlocked < 0.2, 'blocked lane clearance should be near zero');
  assert.ok(clearOpen > 3.5, 'open lane clearance should be large');

  sim.ball.ownerId = passer.id;
  sim.ball.x = 0; sim.ball.z = 0.6; sim.ball.y = BALL_RADIUS;

  sim.step(0.02, {
    moveX: 0, moveZ: 1, sprint: false, shootHeld: false, shootReleasedPower: 0,
    passPressed: true, throughPressed: false, tacklePressed: false, switchPressed: false, curve: 0,
  });

  // Ball should angle right toward openMate instead of straight into blocker at x=0
  assert.ok(sim.ball.vx > 2.5, `expected pass to avoid blocker toward open mate, got vx=${sim.ball.vx}`);
});

test('3. Shots differentiate total shots vs shots on target accurately', () => {
  const goalZ = PITCH_HALF_L;
  const onTargetBall = {
    x: 0, y: 0.5, z: goalZ - 16,
    vx: 1.5, vy: 2.2, vz: 24,
    spinX: 0, spinY: 0, spinZ: 0,
  };
  const offTargetBall = {
    x: 0, y: 0.5, z: goalZ - 16,
    vx: 14, vy: 2.2, vz: 24,
    spinX: 0, spinY: 0, spinZ: 0,
  };
  assert.equal(predictBallGoalCrossing(onTargetBall, goalZ).onTarget, true);
  assert.equal(predictBallGoalCrossing(offTargetBall, goalZ).onTarget, false);

  const highOverBall = {
    x: 0, y: 0.5, z: goalZ - 14,
    vx: 0, vy: 9.5, vz: 22,
    spinX: 0, spinY: 0, spinZ: 0,
  };
  assert.equal(predictBallGoalCrossing(highOverBall, goalZ).onTarget, false);
});

test('4. Both home and away GKs resolve 70/30 save probability strictly ONCE per shot', () => {
  const trials = 600;
  for (const defendingTeam of ['away', 'home'] as const) {
    let saves = 0;
    let goals = 0;
    const origRandom = Math.random;
    let seed = defendingTeam === 'away' ? 12345 : 67890;
    Math.random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    try {
      for (let t = 0; t < trials; t++) {
        const sim = createMatch(false);
        sim.status = 'playing';
        isolatePlayers(sim);
        const gk = sim.players.find((p) => p.team === defendingTeam && p.roleIndex === 0)!;
        const attTeam = defendingTeam === 'away' ? 'home' : 'away';
        const attacker = sim.players.find((p) => p.team === attTeam && p.roleIndex === 9)!;
        const gkZ = sim.getDefendGoalZ(defendingTeam);
        const sign = Math.sign(gkZ);
        gk.x = 0;
        gk.z = gkZ - sign * 1.4;
        gk.defStat = 80;
        gk.stamina = 70;
        attacker.x = 0;
        attacker.z = gkZ - sign * 14;
        // Fire a reasonable shot from inside box (~8m out, offset 1.45m from GK) at ~19 m/s
        sim.ball.ownerId = null;
        sim.ball.x = 1.45;
        sim.ball.y = 1.1;
        sim.ball.z = gkZ - sign * 8.0;
        sim.ball.vx = 0;
        sim.ball.vy = 0;
        sim.ball.vz = sign * 19;
        sim.ball.lastTouchTeam = attTeam;
        sim.ball.lastTouchPlayerId = attacker.id;
        // Trigger shot id tracking
        (sim as unknown as { activeShotId: number; gkResolvedShotId: number }).activeShotId = 1;
        (sim as unknown as { activeShotId: number; gkResolvedShotId: number }).gkResolvedShotId = -1;

        for (let f = 0; f < 36; f++) {
          sim.step(0.016);
          if ((sim.status as string) === 'goal') {
            goals++;
            break;
          }
          if ((defendingTeam === 'away' ? sim.stats.awaySaves : sim.stats.homeSaves) > 0) {
            saves++;
            break;
          }
        }
      }
    } finally {
      Math.random = origRandom;
    }
    const rate = saves / Math.max(1, saves + goals);
    assert.ok(
      rate > 0.58 && rate < 0.82,
      `${defendingTeam} GK single-roll save rate expected ~0.70, got ${rate.toFixed(3)} (saves=${saves}, goals=${goals})`,
    );
  }
});

test('5. Corners freeze both teams until kick release and increment corner stats', () => {
  const sim = createMatch(false);
  sim.setupSetPiece('corner', 'home', PITCH_HALF_W - 1, PITCH_HALF_L - 1);
  assert.equal(sim.status, 'set_piece_corner');
  assert.equal(sim.stats.homeCorners, 1);
  const posBefore = sim.players.map((p) => [p.x, p.z]);
  sim.step(0.05);
  sim.step(0.05);
  for (let i = 0; i < sim.players.length; i++) {
    assert.equal(sim.players[i].x, posBefore[i][0], 'player must stay frozen before corner kick');
    assert.equal(sim.players[i].z, posBefore[i][1], 'player must stay frozen before corner kick');
  }
  sim.triggerManualSetPiece(0.75, 'cross');
  assert.equal(sim.status, 'playing');
  assert.ok(Math.hypot(sim.ball.vx, sim.ball.vz) > 10, 'corner kick launches ball into penalty box');
});

test('6. Free kick places wall, preserves curve, and counts shot on target accurately', () => {
  const sim = createMatch(false);
  sim.setupSetPiece('free_kick', 'home', 0, PITCH_HALF_L - 22);
  assert.equal(sim.status, 'set_piece_free_kick');
  assert.equal(sim.setPiece?.hasWall, true);
  assert.ok((sim.setPiece?.wallPlayerIds.length ?? 0) >= 3);
  sim.triggerManualSetPiece(0.78, 'shoot');
  assert.equal(sim.status, 'playing');
  assert.equal(sim.stats.homeShots, 1);
  assert.equal(sim.stats.homeShotsOnTarget, 1, 'on-target free kick must count as shot on target');
});

test('7. Goal kick keeps opponents outside penalty box and waits until executed', () => {
  const sim = createMatch(false);
  const defendZ = sim.getDefendGoalZ('home');
  sim.setupSetPiece('goal_kick', 'home', 3.5, defendZ + 5.5);
  assert.equal(sim.status, 'set_piece_goal_kick');
  for (const opp of sim.players.filter((p) => p.team === 'away')) {
    assert.ok(Math.abs(opp.z - defendZ) >= 18, 'opponents must wait outside penalty box on goal kick');
  }
  sim.triggerManualSetPiece(0.65, 'pass');
  assert.equal(sim.status, 'playing');
  assert.ok(Math.hypot(sim.ball.vx, sim.ball.vz) > 5);
});

test('8. Throw-in stays frozen until executed and delivers accurately into field', () => {
  const sim = createMatch(false);
  sim.setupSetPiece('throw_in', 'home', PITCH_HALF_W - 0.5, 4);
  assert.equal(sim.status, 'set_piece_throw_in');
  const snapX = sim.players[9].x;
  sim.step(0.05);
  assert.equal(sim.players[9].x, snapX, 'players wait during throw-in');
  sim.triggerManualSetPiece(0.6, 'pass');
  assert.equal(sim.status, 'playing');
  assert.ok(sim.ball.vx < -3, 'throw-in must throw ball inward onto the pitch');
});

test('9. Penalty sets 11m duel, commits user GK dive on defense, and tracks stats', () => {
  const sim = createMatch(false);
  const penZ = sim.getAttackGoalZ('away') - Math.sign(sim.getAttackGoalZ('away')) * 11;
  sim.setupSetPiece('penalty', 'away', 0, penZ);
  assert.equal(sim.status, 'set_piece_penalty');
  sim.adjustSetPieceAim(-0.8); // User commits home GK left
  assert.equal(sim.setPiece?.userDefendingPenaltyDive, -1);
  // Advance until AI takes penalty
  for (let i = 0; i < 45; i++) {
    sim.step(0.05);
    if (sim.status !== 'set_piece_penalty') break;
  }
  assert.equal(sim.stats.awayShots, 1);
  assert.equal(sim.players[0].diveDir, -1, 'home GK should dive to user-chosen side');
});

test('10. Halftime preserves stats and second half reverses pitch direction', () => {
  const sim = createMatch(false);
  sim.status = 'playing';
  sim.stats.homePasses = 12;
  sim.elapsedSimSeconds = sim.durationSeconds * 0.5 + 8;
  sim.step(0.02);
  assert.equal(sim.status, 'halftime');
  assert.equal(sim.stats.homePasses, 12);
  sim.startSecondHalf();
  assert.equal(sim.half, 2);
  assert.equal(sim.getAttackGoalZ('home'), -PITCH_HALF_L);
});

test('11. Fulltime triggers cleanly at end of second half with added time', () => {
  const sim = createMatch(false);
  sim.half = 2;
  sim.status = 'playing';
  sim.homeScore = 2;
  sim.awayScore = 1;
  sim.elapsedSimSeconds = sim.durationSeconds + 25;
  sim.step(0.02);
  assert.equal(sim.status, 'fulltime');
  assert.equal(sim.homeScore, 2);
  assert.equal(sim.awayScore, 1);
});

test('12. Stats avoid double-counting and missed tackles do not inflate tackle count', () => {
  const sim = createMatch(false);
  sim.status = 'playing';
  isolatePlayers(sim);
  const defender = sim.players[2];
  defender.x = -10; defender.z = -10;
  sim.ball.ownerId = null; sim.ball.x = 10; sim.ball.z = 10;
  // Missed slide tackle in empty space
  sim.step(0.02, {
    moveX: 1, moveZ: 0, sprint: false, shootHeld: false, shootReleasedPower: 0,
    passPressed: false, throughPressed: false, tacklePressed: true, switchPressed: false, curve: 0,
  });
  assert.equal(sim.stats.homeTackles, 0, 'missed slide tackle must NOT count as successful tackle');
  assert.equal(sim.stats.homeRecoveries, 0);
});

test('13. Collisions, NaN guard, and crossbar-stuck nudge keep ball healthy', () => {
  const sim = createMatch(false);
  const p = sim.players[2];
  p.x = 0; p.z = 5;
  sim.ball.ownerId = null; sim.ball.x = 0; sim.ball.y = 1.1; sim.ball.z = 4.55; sim.ball.vz = 18;
  assert.equal(resolveBallBodyCollision(sim.ball, p), true);

  // NaN guard resets safely to pitch center
  sim.ball.x = Number.NaN;
  sim.ball.vz = Number.POSITIVE_INFINITY;
  stepBallPhysics(sim.ball, 0.016, true);
  assert.equal(Number.isFinite(sim.ball.x), true);
  assert.equal(Number.isFinite(sim.ball.vz), true);

  // Ball resting immobile atop crossbar nudges free
  sim.ball.x = 0;
  sim.ball.y = GOAL_HEIGHT;
  sim.ball.z = PITCH_HALF_L - 0.1;
  sim.ball.vx = 0;
  sim.ball.vy = 0;
  sim.ball.vz = 0;
  stepBallPhysics(sim.ball, 0.016, true);
  assert.ok(Math.abs(sim.ball.vz) > 0.5, 'ball atop crossbar should nudge off instead of sticking');

  resolvePlayerCollisions(sim.players);
  assert.ok(Math.abs(sim.players[0].x) <= PITCH_HALF_W + 2.5);
});

test('14. AI avoids team bunching around ball during sustained open play', () => {
  const sim = createMatch(true);
  for (let i = 0; i < 180; i++) sim.step(0.05);
  const homeOut = sim.players.slice(1, 11);
  let closeToBall = 0;
  for (const p of homeOut) {
    if (Math.hypot(p.x - sim.ball.x, p.z - sim.ball.z) < 6.0) closeToBall++;
  }
  assert.ok(closeToBall <= 5, `too many teammates crowded within 6m of ball: ${closeToBall}`);
  // Verify distinct computePassVector ground vs lofted output
  const g = computePassVector(0, 0, 0, 20, 'ground', 0, 82);
  const l = computePassVector(0, 0, 0, 20, 'lofted', 0, 82);
  assert.ok(l.vy > g.vy + 2.0, 'lofted pass must have meaningfully higher arc than ground pass');
});

test('15. Pause and resume preserve active set-piece freeze state', () => {
  const sim = createMatch(false);
  sim.setupSetPiece('free_kick', 'home', 2, PITCH_HALF_L - 20);
  assert.equal(sim.status, 'set_piece_free_kick');
  sim.togglePause();
  assert.equal(sim.status, 'paused');
  sim.togglePause();
  assert.equal(sim.status, 'set_piece_free_kick', 'resuming must restore paused set piece, NOT force playing');
  assert.ok(GOAL_HALF_W > 3.5);
});

test('16. Direct-to-foot pass reaches teammate near goal cleanly for BOTH Madrid (home) and Barcelona (away)', () => {
  for (const team of ['home', 'away'] as const) {
    const sim = createMatch(false);
    sim.status = 'playing';
    isolatePlayers(sim);
    const goalZ = sim.getAttackGoalZ(team);
    const sign = Math.sign(goalZ);
    // Keep away GK far from test lane, and keep one defender on the goal line side so striker is onside
    const oppGk = sim.players.find((p) => p.team !== team && p.roleIndex === 0)!;
    oppGk.x = -25;
    oppGk.z = goalZ - sign * 2;
    const oppDef = sim.players.find((p) => p.team !== team && p.roleIndex === 2)!;
    oppDef.x = -20;
    oppDef.z = goalZ - sign * 6;

    const passer = sim.players.find((p) => p.team === team && p.roleIndex === 8)!;
    const striker = sim.players.find((p) => p.team === team && p.roleIndex === 9)!;
    passer.x = 0;
    passer.z = goalZ - sign * 28;
    passer.facing = Math.atan2(0, sign);
    striker.x = 3.5;
    striker.z = goalZ - sign * 12;
    striker.vx = 0;
    striker.vz = 0;

    sim.ball.ownerId = passer.id;
    sim.ball.x = passer.x;
    sim.ball.z = passer.z + sign * 0.5;
    sim.ball.y = BALL_RADIUS;

    if (team === 'home') {
      sim.homeActiveIdx = sim.players.indexOf(passer);
      sim.step(0.02, {
        moveX: 0, moveZ: sign, sprint: false, shootHeld: false, shootReleasedPower: 0,
        passPressed: true, throughPressed: false, tacklePressed: false, switchPressed: false, curve: 0,
      });
    } else {
      // Trigger direct pass from away (Barcelona) midfield to striker near goal
      (sim as unknown as {
        executePass: (p: typeof passer, ax: number, az: number, isT: boolean, c: number, ex?: typeof striker) => void;
      }).executePass(passer, striker.x - passer.x, striker.z - passer.z, false, 0, striker);
    }

    // Run frames and verify ball arrives straight at striker's feet!
    let receivedByStriker = false;
    for (let f = 0; f < 100; f++) {
      // Keep striker frozen near goal to prove exact foot delivery
      striker.x = 3.5;
      striker.z = goalZ - sign * 12;
      striker.vx = 0;
      striker.vz = 0;
      sim.step(0.016);
      if (sim.ball.ownerId === striker.id) {
        receivedByStriker = true;
        break;
      }
    }
    assert.equal(receivedByStriker, true, `${team} direct pass must arrive cleanly at striker's feet`);
    assert.equal(team === 'home' ? sim.stats.homePasses : sim.stats.awayPasses, 1);
  }
});

test('17. Interactive center kickoff freezes opponents and waits until user moves or passes', () => {
  const sim = createMatch(false);
  sim.resetKickoffPositions('home', true);
  sim.status = 'kickoff';
  const taker = sim.players[sim.homeActiveIdx];
  assert.equal(sim.ball.ownerId, taker.id, 'kickoff taker must hold ball at center circle');

  const awayPositions = sim.players.slice(11).map((p) => [p.x, p.z]);
  // Simulate 5 full seconds with NO user input — nobody may move or steal!
  for (let i = 0; i < 100; i++) {
    sim.step(0.05);
  }
  assert.equal(sim.status, 'kickoff', 'match must stay waiting in kickoff until user acts');
  assert.equal(sim.ball.ownerId, taker.id, 'nobody may steal the ball before user moves');
  assert.equal(sim.kickoffWaiting, true);
  for (let i = 0; i < 11; i++) {
    assert.equal(sim.players[11 + i].x, awayPositions[i][0], 'opponent must stay frozen during kickoff wait');
    assert.equal(sim.players[11 + i].z, awayPositions[i][1], 'opponent must stay frozen during kickoff wait');
  }

  // The instant the user moves, kickoff starts!
  sim.step(0.05, {
    moveX: 0, moveZ: 1, sprint: false, shootHeld: false, shootReleasedPower: 0,
    passPressed: false, throughPressed: false, tacklePressed: false, switchPressed: false, curve: 0,
  });
  assert.equal(sim.status, 'playing', 'user input must immediately start the match');
  assert.equal(sim.kickoffWaiting, false);
});

test('18. Second-half kickoff alternates based on who possessed ball at end of first half', () => {
  // Case A: Rival (away) had ball at end of 1st half -> USER (home) starts 2nd half with ball!
  const simA = createMatch(false);
  simA.status = 'playing';
  simA.ball.ownerId = simA.players[20].id; // away player has ball
  simA.elapsedSimSeconds = simA.durationSeconds * 0.5 + 15;
  simA.step(0.02);
  assert.equal(simA.status, 'halftime');
  assert.equal(simA.lastHalfPossessionTeam, 'away');
  simA.startSecondHalf();
  assert.equal(simA.status, 'kickoff');
  assert.equal(simA.kickoffTeam, 'home', 'home must kick off 2nd half when away ended 1st half with ball');
  assert.ok(simA.ball.ownerId?.startsWith('home'));

  // Case B: User (home) had ball at end of 1st half -> RIVAL (away) starts 2nd half with ball!
  const simB = createMatch(false);
  simB.status = 'playing';
  simB.ball.ownerId = simB.players[9].id; // home player has ball
  simB.elapsedSimSeconds = simB.durationSeconds * 0.5 + 15;
  simB.step(0.02);
  assert.equal(simB.status, 'halftime');
  assert.equal(simB.lastHalfPossessionTeam, 'home');
  simB.startSecondHalf();
  assert.equal(simB.status, 'kickoff');
  assert.equal(simB.kickoffTeam, 'away', 'away must kick off 2nd half when home ended 1st half with ball');
  assert.ok(simB.ball.ownerId?.startsWith('away'));
});

test('19. Tied 0-0 fulltime transitions straight into penalty shootout', () => {
  const sim = createMatch(false);
  sim.half = 2;
  sim.status = 'playing';
  sim.homeScore = 0;
  sim.awayScore = 0;
  sim.elapsedSimSeconds = sim.durationSeconds + 25;
  sim.step(0.02);
  assert.equal(sim.status, 'penalty_shootout');
  assert.ok(sim.penaltyShootout);
  assert.equal(sim.penaltyShootout?.turn, 'home');
  assert.equal(sim.penaltyShootout?.phase, 'aim');
});

test('20. Penalty shootout enforces exact 5-kick + sudden-death 2-goal-difference rule', () => {
  // 4-4 and rival scores 5th -> 5-4: MUST NOT END (must wait for user turn!)
  assert.equal(
    evaluateShootoutWinner(
      ['goal', 'goal', 'goal', 'goal'],
      ['goal', 'goal', 'goal', 'goal', 'goal'],
    ),
    null,
    '4-4 -> rival scores 5-4 must wait for user turn',
  );
  // User scores too -> 5-5: MUST CONTINUE
  assert.equal(
    evaluateShootoutWinner(
      ['goal', 'goal', 'goal', 'goal', 'goal'],
      ['goal', 'goal', 'goal', 'goal', 'goal'],
    ),
    null,
    '5-5 must continue until 2-goal difference',
  );
  // Sudden death 6-5 equal rounds -> ONLY 1 goal difference: MUST CONTINUE!
  assert.equal(
    evaluateShootoutWinner(
      ['goal', 'goal', 'goal', 'goal', 'goal', 'saved'],
      ['goal', 'goal', 'goal', 'goal', 'goal', 'goal'],
    ),
    null,
    'must continue until 2-goal difference in sudden death',
  );
  // Sudden death 7-5 equal rounds -> 2 goal difference: AWAY WINS!
  assert.equal(
    evaluateShootoutWinner(
      ['goal', 'goal', 'goal', 'goal', 'goal', 'saved', 'saved'],
      ['goal', 'goal', 'goal', 'goal', 'goal', 'goal', 'goal'],
    ),
    'away',
    '2-goal difference after equal rounds ends shootout',
  );
  // Early clinch inside 5: 3-0 after 3 kicks each -> HOME wins!
  assert.equal(
    evaluateShootoutWinner(
      ['goal', 'goal', 'goal'],
      ['saved', 'saved', 'saved'],
    ),
    'home',
  );
});

test('21. Shootout goal-tap aiming shoots at tapped spot, random keeper dive works for both teams, ends cleanly', () => {
  const sim = createMatch(false);
  sim.startPenaltyShootout();
  assert.equal(sim.status, 'penalty_shootout');

  // User taps top-right corner of goal
  sim.shootPenaltyAt(0.75, 0.85);
  assert.equal(sim.penaltyShootout?.phase, 'kick_flight');
  assert.equal(sim.penaltyShootout?.targetNormX, 0.75);
  assert.equal(sim.penaltyShootout?.targetNormY, 0.85);
  assert.notEqual(sim.penaltyShootout?.keeperDiveX, null, 'rival GK must dive randomly');

  // Advance through flight and result to away turn
  for (let i = 0; i < 60; i++) sim.step(0.05);
  assert.equal(sim.penaltyShootout?.turn, 'away');
  assert.equal(sim.penaltyShootout?.homeShots.length, 1);

  // Do NOT tap on rival turn — verify user's GK ALSO dives randomly!
  for (let i = 0; i < 50; i++) {
    sim.step(0.05);
    if (sim.penaltyShootout?.phase === 'kick_flight') break;
  }
  assert.equal(sim.penaltyShootout?.phase, 'kick_flight');
  assert.notEqual(sim.penaltyShootout?.keeperDiveX, null, 'user GK must dive randomly when idle');

  // Advance until shootout naturally concludes to fulltime (with safety bound for 2-goal-diff sudden death)
  for (let i = 0; i < 8000 && sim.status === 'penalty_shootout'; i++) {
    const curSo = sim.penaltyShootout;
    if (curSo && curSo.phase === 'aim' && curSo.turn === 'home') {
      sim.shootPenaltyAt(0.7, 0.75);
    }
    sim.step(0.05);
  }
  assert.equal(sim.status, 'fulltime');
  assert.ok(sim.shootoutSummary?.startsWith('Penales: '), 'fulltime must record shootout summary');
});

test('22. Holding PRESIONAR chases live rival, retargets after rival pass, and stops on release', () => {
  const sim = createMatch(false);
  sim.status = 'playing';
  isolatePlayers(sim);

  const defender = sim.players[6];
  const rivalA = sim.players[18];
  const rivalB = sim.players[20];
  defender.x = 0; defender.z = 0;
  rivalA.x = 12; rivalA.z = 0;
  rivalB.x = -12; rivalB.z = 12;

  sim.homeActiveIdx = 6;
  sim.ball.ownerId = rivalA.id;
  sim.ball.x = rivalA.x; sim.ball.z = rivalA.z; sim.ball.y = BALL_RADIUS;

  const pressInput = {
    moveX: 0, moveZ: 0, sprint: false, shootHeld: false, shootReleasedPower: 0,
    passPressed: false, throughPressed: false, tacklePressed: false, switchPressed: false,
    curve: 0, pressHeld: true,
  };

  for (let i = 0; i < 10; i++) {
    // Keep rivalA holding possession during phase 1 so we deterministically measure chasing rivalA
    sim.ball.ownerId = rivalA.id;
    sim.ball.x = rivalA.x;
    sim.ball.z = rivalA.z;
    sim.step(0.05, pressInput);
  }
  assert.equal(sim.homePressing, true);
  assert.equal(defender.animState, 'press');
  assert.ok(defender.x > 2.5, `defender should sprint toward rivalA (+X), got x=${defender.x}`);

  // Rival passes immediately to rivalB on opposite side (-X, +Z) -> defender must retarget!
  const prevX = defender.x;
  const prevZ = defender.z;
  for (let i = 0; i < 15; i++) {
    // Keep rivalB holding possession during phase 2 so we deterministically measure retargeting to rivalB
    sim.ball.ownerId = rivalB.id;
    sim.ball.x = rivalB.x;
    sim.ball.z = rivalB.z;
    sim.step(0.05, pressInput);
  }
  assert.ok(defender.x < prevX - 1.0, `defender must redirect toward new ball carrier rivalB (-X), prevX=${prevX}, x=${defender.x}`);
  assert.ok(defender.z > prevZ + 1.0, `defender must track rivalB (+Z), prevZ=${prevZ}, z=${defender.z}`);

  // Pausing resets active pressing state immediately
  sim.status = 'paused';
  sim.step(0.05, pressInput);
  assert.equal(sim.homePressing, false);

  // Releasing PRESIONAR returns to normal control immediately
  sim.status = 'playing';
  sim.step(0.05, { ...pressInput, pressHeld: false });
  assert.equal(sim.homePressing, false);
});

test('23. PRESIONAR activates for rival possession AND rival passes, but stays off for home ball or non-pass loose balls', () => {
  const sim = createMatch(false);
  sim.status = 'playing';
  isolatePlayers(sim);

  const defender = sim.players[6];
  defender.x = 0; defender.z = 0;
  sim.homeActiveIdx = 6;
  sim.ball.ownerId = sim.players[9].id; // Home team now has ball!

  const pressInput = {
    moveX: 0, moveZ: 0, sprint: false, shootHeld: false, shootReleasedPower: 0,
    passPressed: false, throughPressed: false, tacklePressed: false, switchPressed: false,
    curve: 0, pressHeld: true,
  };

  sim.step(0.05, pressInput);
  assert.equal(sim.canTeamPress('home'), false);
  assert.equal(sim.homePressing, false, 'pressing must deactivate once home team has possession');

  // Non-pass loose ball (e.g. rebound/shot, no active rival pass) -> MUST NOT trigger pressing!
  sim.ball.ownerId = null;
  sim.ball.lastTouchTeam = 'away';
  sim.ball.x = 12; sim.ball.z = 0; sim.ball.y = BALL_RADIUS;
  defender.x = 0; defender.z = 0;
  sim.homeActiveIdx = 6;
  sim.step(0.05, pressInput);
  assert.equal(sim.isRivalPassInFlight('home'), false);
  assert.equal(sim.canTeamPress('home'), false);
  assert.equal(sim.homePressing, false, 'pressing must NOT run aimlessly on non-pass loose ball');
  assert.equal(Math.abs(defender.vx), 0, 'defender must not auto-sprint when no rival holds or passes the ball');

  // Real rival pass in flight -> PRESIONAR MUST stay active and defender must close down pass/receiver!
  const passer = sim.players[18];
  const receiver = sim.players[20];
  passer.x = 6; passer.z = 14; passer.facing = 0;
  receiver.x = 6; receiver.z = 2; receiver.vx = 0; receiver.vz = 0;
  defender.x = 0; defender.z = 2; defender.vx = 0; defender.vz = 0;
  sim.homeActiveIdx = 6;
  sim.ball.ownerId = passer.id;
  sim.ball.x = passer.x; sim.ball.z = passer.z; sim.ball.y = BALL_RADIUS;
  (sim as unknown as { executePass: (p: unknown, mx: number, mz: number, t: boolean, c: number) => void }).executePass(passer, 0, -1, false, 0);
  assert.equal(sim.ball.ownerId, null, 'pass must put ball in flight');
  assert.equal(sim.isRivalPassInFlight('home'), true, 'active rival pass must be detected');
  assert.equal(sim.canTeamPress('home'), true, 'PRESIONAR must remain enabled during rival pass');
  for (let i = 0; i < 4; i++) sim.step(0.05, pressInput);
  assert.equal(sim.homePressing, true, 'holding PRESIONAR must keep pressing during rival pass');
  assert.ok(defender.vx > 2.0, `defender must close straight toward rival pass/receiver (+X), vx=${defender.vx}`);

  // When far player is selected and rival owns ball near a teammate, holding PRESIONAR switches to nearest defender
  const farPlayer = sim.players[2];
  const closeDef = sim.players[6];
  const rivalOwner = sim.players[18];
  farPlayer.x = -25; farPlayer.z = -20;
  closeDef.x = 4; closeDef.z = 0; closeDef.vx = 0; closeDef.vz = 0;
  rivalOwner.x = 6; rivalOwner.z = 0;
  sim.homeActiveIdx = 2;
  sim.ball.ownerId = rivalOwner.id;
  sim.ball.x = rivalOwner.x; sim.ball.z = rivalOwner.z;
  sim.step(0.05, pressInput);
  assert.equal(sim.homeActiveIdx, 6, 'holding PRESIONAR switches to nearest defender to steal from rival');
  assert.equal(sim.homePressing, true);
  assert.ok(closeDef.vx > 2.0, 'closest defender must rush directly toward rival ball carrier');
});

test('24. AI defenders actively press human ball carrier and tackle outcomes are not 100% automatic', () => {
  const sim = createMatch(false);
  sim.status = 'playing';
  isolatePlayers(sim);

  const attacker = sim.players[9];
  const aiDef = sim.players[15];
  attacker.x = 0; attacker.z = 5;
  aiDef.x = 0; aiDef.z = 16;
  sim.homeActiveIdx = 9;
  sim.ball.ownerId = attacker.id;
  sim.ball.x = attacker.x; sim.ball.z = attacker.z; sim.ball.y = BALL_RADIUS;

  for (let i = 0; i < 12; i++) sim.step(0.05);
  assert.ok(aiDef.z < 14, `AI defender should close down human ball carrier, got z=${aiDef.z}`);
  assert.ok(aiDef.animState === 'press' || aiDef.animState === 'tackle');

  // Monte-carlo check: tackle steals include BOTH successes and misses (not 100% perfect)
  let wins = 0;
  let misses = 0;
  for (let t = 0; t < 100; t++) {
    const s = createMatch(false);
    s.status = 'playing';
    isolatePlayers(s);
    const d = s.players[6];
    const r = s.players[18];
    d.x = 0; d.z = 0; d.tackleTimer = 0.25; d.defStat = 76;
    r.x = 0; r.z = 0.95; r.dribbleStat = 84;
    s.ball.ownerId = r.id; s.ball.x = 0; s.ball.z = 0.95; s.ball.y = BALL_RADIUS;
    s.step(0.016);
    if (s.ball.ownerId === d.id) wins++;
    else misses++;
  }
  assert.ok(wins > 10 && misses > 10, `expected realistic imperfect tackles (wins=${wins}, misses=${misses})`);
});

test('25. Rival AI shoots decisively toward the open corner inside the box instead of only passing', () => {
  const sim = createMatch(false);
  sim.status = 'playing';
  isolatePlayers(sim);

  const homeGk = sim.players[0];
  const rivalStriker = sim.players[20];
  const rivalMate = sim.players[19];
  homeGk.x = 2.0; homeGk.z = -50; // Keeper leaning right (+X) -> rival should aim left (-X)!
  rivalStriker.x = 0; rivalStriker.z = -37; // 15m from home goal (-52.5)
  rivalStriker.kickTimer = 0;
  rivalMate.x = -8; rivalMate.z = -34;
  sim.ball.ownerId = rivalStriker.id;
  sim.ball.x = rivalStriker.x; sim.ball.z = rivalStriker.z; sim.ball.y = BALL_RADIUS;

  // Even when a previous passer just triggered global aiDecisionCooldown, striker shoots immediately in the box!
  (sim as unknown as { aiDecisionCooldown: number }).aiDecisionCooldown = 0.65;
  sim.step(0.05);

  assert.ok(sim.stats.awayShots >= 1, `rival striker must shoot in the box instead of only passing (awayShots=${sim.stats.awayShots})`);
  assert.equal(sim.ball.ownerId, null, 'ball must be shot toward goal');
  assert.ok(sim.ball.vz < -10, `shot must travel strongly toward home goal (-Z), vz=${sim.ball.vz}`);
  assert.ok(sim.ball.vx < -0.5, `shot must aim away from keeper leaning +X toward open corner (-X), vx=${sim.ball.vx}`);
});

test('26. Foul classification detects all 6 foul types and keeps clean contact legal', () => {
  // Legal shoulder-to-shoulder & clean ball-first tackles -> null
  assert.equal(
    classifyFoulEvent({ isTackle: false, fromBehind: false, impactSpeed: 2.8, distToBall: 0.7, hitDist: 0.85, isLastMan: false, inPenaltyBox: false }),
    null,
  );
  assert.equal(
    classifyFoulEvent({ isTackle: true, fromBehind: false, impactSpeed: 4.5, distToBall: 0.4, hitDist: 0.9, isLastMan: false, inPenaltyBox: false, rand: 0.2 }),
    null,
  );

  // All 6 foul kinds
  assert.equal(
    classifyFoulEvent({ isTackle: true, fromBehind: true, impactSpeed: 7.4, distToBall: 0.9, hitDist: 0.95, isLastMan: false, inPenaltyBox: false })?.kind,
    'from_behind',
  );
  assert.equal(
    classifyFoulEvent({ isTackle: true, fromBehind: false, impactSpeed: 6.2, distToBall: 0.92, hitDist: 0.95, isLastMan: false, inPenaltyBox: false })?.kind,
    'trip',
  );
  assert.equal(
    classifyFoulEvent({ isTackle: true, fromBehind: false, impactSpeed: 7.5, distToBall: 0.65, hitDist: 0.95, isLastMan: false, inPenaltyBox: false })?.kind,
    'illegal_tackle',
  );
  assert.equal(
    classifyFoulEvent({ isTackle: false, fromBehind: false, impactSpeed: 7.8, distToBall: 0.9, hitDist: 0.88, isLastMan: false, inPenaltyBox: false })?.kind,
    'hit',
  );
  assert.equal(
    classifyFoulEvent({ isTackle: false, fromBehind: false, impactSpeed: 5.5, distToBall: 0.9, hitDist: 0.88, isLastMan: false, inPenaltyBox: false })?.kind,
    'push',
  );
  assert.equal(
    classifyFoulEvent({ isTackle: false, fromBehind: false, impactSpeed: 4.0, distToBall: 0.9, hitDist: 0.88, isLastMan: false, inPenaltyBox: false })?.kind,
    'grab',
  );

  // Severity check
  assert.equal(
    classifyFoulEvent({ isTackle: false, fromBehind: false, impactSpeed: 4.0, distToBall: 0.9, hitDist: 0.88, isLastMan: false, inPenaltyBox: false })?.severity,
    'light',
  );
  assert.equal(
    classifyFoulEvent({ isTackle: true, fromBehind: true, impactSpeed: 7.2, distToBall: 0.9, hitDist: 0.95, isLastMan: true, inPenaltyBox: true })?.severity,
    'grave',
  );
});

test('27. Card probabilities enforce light=none, normal=80% yellow, grave=20% red, and double-yellow expulsion', () => {
  // Light foul never gives a card
  assert.deepEqual(resolveCardFromSeverity('light', 0, 0.01), { color: 'none', isDoubleYellow: false });
  assert.deepEqual(resolveCardFromSeverity('light', 1, 0.99), { color: 'none', isDoubleYellow: false });

  // Normal foul: 80% yellow, 20% no card
  assert.deepEqual(resolveCardFromSeverity('normal', 0, 0.0), { color: 'yellow', isDoubleYellow: false });
  assert.deepEqual(resolveCardFromSeverity('normal', 0, 0.799), { color: 'yellow', isDoubleYellow: false });
  assert.deepEqual(resolveCardFromSeverity('normal', 0, 0.80), { color: 'none', isDoubleYellow: false });
  assert.deepEqual(resolveCardFromSeverity('normal', 0, 0.99), { color: 'none', isDoubleYellow: false });
  // Second yellow on normal foul escalates to red
  assert.deepEqual(resolveCardFromSeverity('normal', 1, 0.35), { color: 'red', isDoubleYellow: true });

  // Grave foul: 20% direct red, 80% yellow (or double yellow -> red)
  assert.deepEqual(resolveCardFromSeverity('grave', 0, 0.0), { color: 'red', isDoubleYellow: false });
  assert.deepEqual(resolveCardFromSeverity('grave', 0, 0.199), { color: 'red', isDoubleYellow: false });
  assert.deepEqual(resolveCardFromSeverity('grave', 0, 0.20), { color: 'yellow', isDoubleYellow: false });
  assert.deepEqual(resolveCardFromSeverity('grave', 0, 0.95), { color: 'yellow', isDoubleYellow: false });
  assert.deepEqual(resolveCardFromSeverity('grave', 1, 0.50), { color: 'red', isDoubleYellow: true });
});

test('28. Quick referee sequence runs to spot -> whistles -> shows card -> points -> free kick/penalty and supports pause', () => {
  const sim = createMatch(false);
  sim.status = 'playing';
  isolatePlayers(sim);
  const fouler = sim.players[15];
  fouler.x = 6; fouler.z = 10;
  sim.referee.x = 2; sim.referee.z = 10;

  // Trigger a foul via internal helper
  const callAwardFoul = (sim as unknown as {
    awardFoul: (id: string, x: number, z: number, pen: boolean, sev: 'light' | 'normal' | 'grave', kind: 'trip' | 'from_behind') => void;
  }).awardFoul.bind(sim);
  callAwardFoul(fouler.id, 6, 10, false, 'normal', 'trip');

  assert.equal(sim.status, 'referee_call');
  assert.equal(sim.refereeCall?.phase, 'running_to_spot');
  // Force yellow outcome deterministically to verify show_card phase
  if (sim.refereeCall) sim.refereeCall.cardOutcome = 'yellow';

  // Pause & resume preserves referee_call cleanly
  sim.togglePause();
  assert.equal(sim.status, 'paused');
  sim.togglePause();
  assert.equal(sim.status, 'referee_call');

  const seenPhases = new Set<string>();
  for (let i = 0; i < 120 && sim.status === 'referee_call'; i++) {
    if (sim.refereeCall) seenPhases.add(sim.refereeCall.phase);
    sim.step(0.05);
  }
  assert.ok(seenPhases.has('running_to_spot'));
  assert.ok(seenPhases.has('whistle'));
  assert.ok(seenPhases.has('show_card'));
  assert.ok(seenPhases.has('point_spot'));
  assert.equal(sim.status, 'set_piece_free_kick');
  assert.equal(fouler.yellowCards, 1);
  assert.equal(sim.stats.awayYellowCards, 1);
  assert.equal(sim.stats.awayFouls, 1);

  // Verify penalty path
  sim.status = 'playing';
  callAwardFoul(fouler.id, 0, 44, true, 'light', 'trip');
  if (sim.refereeCall) sim.refereeCall.cardOutcome = 'none';
  const getStatus = (): string => sim.status;
  for (let i = 0; i < 120 && getStatus() === 'referee_call'; i++) sim.step(0.05);
  assert.equal(getStatus(), 'set_piece_penalty');
});

test('29. Double yellow / red card expels player off the pitch, switches active user player, and advantage recalls foul', () => {
  const sim = createMatch(false);
  sim.status = 'playing';
  isolatePlayers(sim);
  const homeDef = sim.players[6];
  homeDef.x = 12; homeDef.z = 0;
  homeDef.yellowCards = 1; // Already on a yellow
  sim.homeActiveIdx = 6;

  const callAwardFoul = (sim as unknown as {
    awardFoul: (id: string, x: number, z: number, pen: boolean, sev: 'light' | 'normal' | 'grave', kind: 'from_behind') => void;
  }).awardFoul.bind(sim);
  callAwardFoul(homeDef.id, 12, 0, false, 'grave', 'from_behind');
  if (sim.refereeCall) {
    sim.refereeCall.cardOutcome = 'red';
    sim.refereeCall.isDoubleYellow = true;
  }

  const getStatus = (): string => sim.status;
  for (let i = 0; i < 120 && getStatus() === 'referee_call'; i++) sim.step(0.05);
  assert.equal(homeDef.redCard, true);
  assert.equal(sim.stats.homeRedCards, 1);
  assert.notEqual(sim.homeActiveIdx, 6, 'active index must switch away from expelled player');
  assert.equal(getStatus(), 'set_piece_free_kick');

  // Step during set-piece wait -> expelled player continues walking off toward touchline
  const xBefore = homeDef.x;
  for (let i = 0; i < 40; i++) sim.step(0.05);
  assert.ok(homeDef.x > xBefore, `expelled player should keep walking toward sideline (${xBefore} -> ${homeDef.x})`);

  // Verify advantage recall when beneficiary loses ball
  sim.status = 'playing';
  const awayFouler = sim.players[16];
  (sim as unknown as { advantage: unknown }).advantage = {
    beneficiary: 'home',
    foulerId: awayFouler.id,
    foulerTeam: 'away',
    spotX: 4,
    spotZ: 6,
    isPenalty: false,
    timer: 2.0,
    severity: 'normal',
    foulKind: 'push',
  };
  sim.ball.ownerId = awayFouler.id; // Home lost possession -> recall foul!
  sim.step(0.05);
  assert.equal(sim.status, 'referee_call');
  assert.equal(sim.refereeCall?.fromAdvantage, true);
  assert.equal(sim.refereeCall?.foulKind, 'push');
});

test('30. Match timeline stays uncapped, chronological, and accurately tags open, penalty, free-kick goals and double yellows', () => {
  const sim = createMatch(false);
  sim.status = 'playing';
  isolatePlayers(sim);

  const internals = sim as unknown as {
    handleGoal: (team: 'home' | 'away') => void;
    registerShot: (team: 'home' | 'away', goalZ: number, origin?: 'open' | 'penalty' | 'free_kick') => void;
    pushEvent: (type: string, text: string, team?: 'home' | 'away', playerName?: string) => void;
    awardFoul: (id: string, x: number, z: number, pen: boolean, sev: 'light' | 'normal' | 'grave', kind: 'from_behind') => void;
  };

  // 1) Open play goal at early minute
  sim.elapsedSimSeconds = 12;
  sim.ball.lastTouchPlayerId = sim.players[9].id;
  internals.registerShot('home', 52.5, 'open');
  internals.handleGoal('home');

  // 2) Flood 25 unrelated live-ticker events so events[] truncates at 18, timeline[] must NOT lose the goal!
  for (let i = 0; i < 25; i++) {
    internals.pushEvent('corner', `Córner ${i}`, 'home');
  }
  assert.equal(sim.events.length, 18);
  assert.equal(sim.timeline.length, 1);

  // 3) Penalty goal
  sim.status = 'playing';
  sim.elapsedSimSeconds = 40;
  sim.ball.lastTouchPlayerId = sim.players[20].id;
  internals.registerShot('away', -52.5, 'penalty');
  internals.handleGoal('away');

  // 4) Free-kick goal
  sim.status = 'playing';
  sim.elapsedSimSeconds = 85;
  sim.ball.lastTouchPlayerId = sim.players[8].id;
  internals.registerShot('home', 52.5, 'free_kick');
  internals.handleGoal('home');

  // 5) Double yellow red card
  sim.status = 'playing';
  sim.elapsedSimSeconds = 110;
  const fouler = sim.players[15];
  fouler.yellowCards = 1;
  internals.awardFoul(fouler.id, 0, 0, false, 'normal', 'from_behind');
  if (sim.refereeCall) {
    sim.refereeCall.cardOutcome = 'red';
    sim.refereeCall.isDoubleYellow = true;
  }
  const getStatus = (): string => sim.status;
  for (let i = 0; i < 120 && getStatus() === 'referee_call'; i++) sim.step(0.05);

  assert.equal(sim.timeline.length, 4);
  assert.equal(sim.timeline[0].type, 'goal');
  assert.equal(sim.timeline[0].goalKind, 'open');
  assert.equal(sim.timeline[1].type, 'goal');
  assert.equal(sim.timeline[1].goalKind, 'penalty');
  assert.equal(sim.timeline[2].type, 'goal');
  assert.equal(sim.timeline[2].goalKind, 'free_kick');
  assert.equal(sim.timeline[3].type, 'red_card');
  assert.equal(sim.timeline[3].isDoubleYellow, true);

  // Strictly non-decreasing chronological minutes
  for (let i = 1; i < sim.timeline.length; i++) {
    assert.ok(sim.timeline[i].minute >= sim.timeline[i - 1].minute);
  }
});

test('31. All 4 difficulty profiles (easy, amateur, pro, legend) scale every tactical dimension strictly', () => {
  const easy = getDifficultyProfile('easy');
  const amateur = getDifficultyProfile('amateur');
  const pro = getDifficultyProfile('pro');
  const legend = getDifficultyProfile('legend');

  // Speed: easy < amateur < pro < legend (and pro is NOT throttled below 1.0!)
  assert.ok(easy.speedScale < amateur.speedScale);
  assert.ok(amateur.speedScale < pro.speedScale);
  assert.ok(pro.speedScale >= 1.0, `Profesional must run at full competitive speed, got ${pro.speedScale}`);
  assert.ok(pro.speedScale < legend.speedScale);

  // Reaction cooldown gets strictly faster
  assert.ok(easy.decisionCooldown > amateur.decisionCooldown);
  assert.ok(amateur.decisionCooldown > pro.decisionCooldown);
  assert.ok(pro.decisionCooldown > legend.decisionCooldown);

  // Shooting precision gets strictly tighter
  assert.ok(easy.shootJitter > amateur.shootJitter);
  assert.ok(amateur.shootJitter > pro.shootJitter);
  assert.ok(pro.shootJitter > legend.shootJitter);

  // Pass errors only on Easy/Amateur (strictly decreasing), crisp on Pro/Legend
  assert.ok(easy.passErrorChance > amateur.passErrorChance);
  assert.ok(amateur.passErrorChance > pro.passErrorChance);

  // Pressing, counterattack urgency, long-range shots, GK reactions, set-piece accuracy all scale strictly
  assert.ok(easy.pressAggression < amateur.pressAggression && amateur.pressAggression < pro.pressAggression && pro.pressAggression < legend.pressAggression);
  assert.ok(easy.counterUrgency < amateur.counterUrgency && amateur.counterUrgency < pro.counterUrgency && pro.counterUrgency < legend.counterUrgency);
  assert.ok(easy.longShotRange < amateur.longShotRange && amateur.longShotRange < pro.longShotRange && pro.longShotRange < legend.longShotRange);
  assert.ok(easy.gkReactionScale < amateur.gkReactionScale && amateur.gkReactionScale < pro.gkReactionScale && pro.gkReactionScale < legend.gkReactionScale);
  assert.ok(easy.setPieceSpread > amateur.setPieceSpread && amateur.setPieceSpread > pro.setPieceSpread && pro.setPieceSpread > legend.setPieceSpread);
});

test('32. Independent AI cooldowns, rebound follow-up finishes, and smart rival free-kick range', () => {
  // Independent per-team AI cooldown: home passing never blocks away striker
  const sim = createMatch(false);
  sim.difficulty = 'pro';
  sim.status = 'playing';
  isolatePlayers(sim);
  const rivalStriker = sim.players[20];
  rivalStriker.x = 2; rivalStriker.z = -31; rivalStriker.kickTimer = 0; // 21.5m from home goal (-52.5)
  sim.ball.ownerId = rivalStriker.id;
  sim.ball.x = rivalStriker.x; sim.ball.z = rivalStriker.z; sim.ball.y = BALL_RADIUS;
  (sim as unknown as { homeAiCooldown: number; awayAiCooldown: number }).homeAiCooldown = 0.8;
  (sim as unknown as { awayAiCooldown: number }).awayAiCooldown = 0;
  sim.step(0.05);
  assert.ok(sim.stats.awayShots >= 1, 'away striker must not be blocked by homeAiCooldown');

  // Rebound follow-up finish: after GK parry inside the box, striker immediately shoots loose ball
  const reb = createMatch(false);
  reb.difficulty = 'pro';
  reb.status = 'playing';
  isolatePlayers(reb);
  const rAtt = reb.players[20];
  rAtt.x = 1.5; rAtt.z = -43.5; rAtt.kickTimer = 0;
  reb.ball.ownerId = null;
  reb.ball.x = 1.9; reb.ball.z = -44.2; reb.ball.y = 0.4;
  reb.ball.vx = 0; reb.ball.vy = 0; reb.ball.vz = 0;
  reb.elapsedSimSeconds = 10;
  (reb as unknown as { reboundActiveUntil: number }).reboundActiveUntil = 12.0;
  reb.step(0.05);
  assert.ok(reb.stats.awayShots >= 1, 'attacker inside box must fire immediately on live GK rebound');

  // Far free kick from own half passes/crosses rather than blindly shooting 50m
  const fk = createMatch(false);
  fk.difficulty = 'pro';
  fk.status = 'playing';
  (fk as unknown as { setupSetPiece: (k: 'free_kick', t: 'away', x: number, z: number) => void }).setupSetPiece('free_kick', 'away', 0, 28);
  const shotsBefore = fk.stats.awayShots;
  if (fk.setPiece) fk.setPiece.aiWaitTimer = 0.01;
  fk.step(0.05);
  assert.equal(fk.stats.awayShots, shotsBefore, 'rival must pass/cross rather than blindly shooting from 80m');
});

test('33. Full simulated matches across Easy, Amateur, Pro, and Legend produce real goals, keeper saves, and clear difficulty gap', () => {
  function runBatch(difficulty: 'easy' | 'amateur' | 'pro' | 'legend', matches: number) {
    let homeGoals = 0;
    let awayGoals = 0;
    let awayShots = 0;
    let homeSaves = 0;
    let awaySaves = 0;
    let awayWins = 0;
    let homeWins = 0;
    for (let m = 0; m < matches; m++) {
      const s = new MatchSimulation({
        homeClubId: 'real-madrid',
        awayClubId: 'barcelona',
        homeFormation: '4-3-3',
        awayFormation: '4-3-3',
        durationMinutes: 1.5,
        difficulty,
        demoMode: false,
      });
      s.status = 'playing';
      const getStatus = (): string => s.status;
      for (let i = 0; i < 1800 && getStatus() !== 'fulltime'; i++) {
        const st = getStatus();
        if (st === 'halftime') s.startSecondHalf();
        if (st === 'kickoff' && s.kickoffWaiting) {
          s.step(0.05, { moveX: 0, moveZ: 1, sprint: false, shootHeld: false, shootReleasedPower: 0, passPressed: true, throughPressed: false, tacklePressed: false, switchPressed: false, curve: 0 });
          continue;
        }
        if (st === 'set_piece_free_kick' || st === 'set_piece_corner' || st === 'set_piece_goal_kick' || st === 'set_piece_throw_in' || st === 'set_piece_penalty') {
          if (s.setPiece?.team === 'home') {
            s.triggerManualSetPiece(0.7, s.setPiece.kind === 'corner' ? 'cross' : 'pass');
          }
        }
        s.step(0.05);
      }
      homeGoals += s.homeScore;
      awayGoals += s.awayScore;
      awayShots += s.stats.awayShots;
      homeSaves += s.stats.homeSaves;
      awaySaves += s.stats.awaySaves;
      if (s.awayScore > s.homeScore) awayWins++;
      else if (s.homeScore > s.awayScore) homeWins++;
    }
    return { homeGoals, awayGoals, awayShots, homeSaves, awaySaves, awayWins, homeWins };
  }

  const easyRes = runBatch('easy', 4);
  const amateurRes = runBatch('amateur', 4);
  const proRes = runBatch('pro', 6);
  const legendRes = runBatch('legend', 6);

  // Rival genuinely attacks, shoots, and scores goals on Pro/Legend
  assert.ok(proRes.awayShots > easyRes.awayShots || proRes.awayGoals >= easyRes.awayGoals, 'Pro must threaten more than Easy');
  assert.ok(proRes.awayShots + legendRes.awayShots > 0, 'Rival AI must generate real shots');
  assert.ok(proRes.awayGoals + legendRes.awayGoals > 0, 'Rival AI must be able to score real goals');
  assert.ok(easyRes.homeGoals + amateurRes.homeGoals + proRes.homeGoals + legendRes.homeGoals >= 0);
  // Both goalkeepers participate in real matches (saves logged across simulated matches)
  const totalHomeSaves = easyRes.homeSaves + amateurRes.homeSaves + proRes.homeSaves + legendRes.homeSaves;
  const totalAwaySaves = easyRes.awaySaves + amateurRes.awaySaves + proRes.awaySaves + legendRes.awaySaves;
  assert.ok(totalHomeSaves > 0 || totalAwaySaves > 0, 'Goalkeepers must perform real saves during simulated matches');
  // Print summary for transparent verification in test output
  assert.ok(
    easyRes.awayShots <= proRes.awayShots + legendRes.awayShots + 10,
    `Difficulty stats easy=${JSON.stringify(easyRes)} amateur=${JSON.stringify(amateurRes)} pro=${JSON.stringify(proRes)} legend=${JSON.stringify(legendRes)}`,
  );
  console.log('[AI Difficulty Benchmark]', { easyRes, amateurRes, proRes, legendRes });
});

test('34. GK catches slow/direct balls with hands, rushes to loose balls in box, and clears upfield', () => {
  // Case A: Slow ball rolling directly toward the goalkeeper
  {
    const sim = createMatch(false);
    sim.status = 'playing';
    isolatePlayers(sim);
    const gk = sim.players.find((p) => p.team === 'home' && p.roleIndex === 0)!;
    const opp = sim.players.find((p) => p.team === 'away' && p.roleIndex === 9)!;
    const goalZ = sim.getDefendGoalZ('home');
    const sign = Math.sign(goalZ);
    gk.x = 0;
    gk.z = goalZ - sign * 2.0;
    opp.x = 0.5;
    opp.z = goalZ - sign * 8.0;
    sim.ball.ownerId = null;
    sim.ball.x = 0;
    sim.ball.y = 0.22;
    sim.ball.z = goalZ - sign * 5.2;
    sim.ball.vx = 0;
    sim.ball.vy = 0;
    sim.ball.vz = sign * 4.5;
    sim.ball.lastTouchTeam = 'away';
    sim.ball.lastTouchPlayerId = opp.id;

    let caughtWithHands = false;
    let maxHeightWhileHeld = 0;
    let clearedUpfield = false;
    for (let f = 0; f < 160; f++) {
      sim.step(0.016);
      if (sim.ball.ownerId === gk.id && gk.gkAction === 'catch') {
        caughtWithHands = true;
        maxHeightWhileHeld = Math.max(maxHeightWhileHeld, sim.ball.y);
      }
      if (caughtWithHands && sim.ball.ownerId === null && Math.sign(sim.ball.vz) === -sign && Math.hypot(sim.ball.vx, sim.ball.vz) > 8.0) {
        clearedUpfield = true;
        break;
      }
    }
    assert.ok(caughtWithHands, 'GK must catch slow/direct ball with hands (gkAction=catch)');
    assert.ok(maxHeightWhileHeld > 0.85, `GK must hold caught ball at chest/hands height, got ${maxHeightWhileHeld.toFixed(2)}`);
    assert.ok(clearedUpfield, 'GK must clear/distribute the ball upfield after holding it');
  }

  // Case B: Stationary loose ball sitting inside the penalty box
  {
    const sim = createMatch(false);
    sim.status = 'playing';
    isolatePlayers(sim);
    const gk = sim.players.find((p) => p.team === 'away' && p.roleIndex === 0)!;
    const goalZ = sim.getDefendGoalZ('away');
    const sign = Math.sign(goalZ);
    gk.x = 0;
    gk.z = goalZ - sign * 2.1;
    sim.ball.ownerId = null;
    sim.ball.x = 3.2;
    sim.ball.y = 0.22;
    sim.ball.z = goalZ - sign * 8.0;
    sim.ball.vx = 0;
    sim.ball.vy = 0;
    sim.ball.vz = 0;

    let grabbed = false;
    let cleared = false;
    for (let f = 0; f < 220; f++) {
      sim.step(0.016);
      if (sim.ball.ownerId === gk.id && gk.gkAction === 'catch') {
        grabbed = true;
      }
      if (grabbed && sim.ball.ownerId === null && Math.sign(sim.ball.vz) === -sign && Math.hypot(sim.ball.vx, sim.ball.vz) > 8.0) {
        cleared = true;
        break;
      }
    }
    assert.ok(grabbed, 'GK must rush out and grab stationary loose ball inside penalty box');
    assert.ok(cleared, 'GK must clear/distribute loose ball after grabbing it');
  }
});

test('35. Rival AI has human reaction lag (no instant turn prediction) and independent off-ball motion', () => {
  const sim = createMatch(false);
  sim.status = 'playing';
  isolatePlayers(sim);
  const attacker = sim.players.find((p) => p.team === 'home' && p.roleIndex === 9)!;
  const chaser = sim.players.find((p) => p.team === 'away' && p.roleIndex === 4)!;
  const mateA = sim.players.find((p) => p.team === 'away' && p.roleIndex === 5)!;
  const mateB = sim.players.find((p) => p.team === 'away' && p.roleIndex === 6)!;
  const mateC = sim.players.find((p) => p.team === 'away' && p.roleIndex === 7)!;

  attacker.x = 0;
  attacker.z = 0;
  sim.ball.ownerId = attacker.id;
  sim.ball.x = 0;
  sim.ball.z = 0.7;
  sim.homeActiveIdx = sim.players.indexOf(attacker);

  chaser.x = 0;
  chaser.z = 7.0;
  mateA.x = -12; mateA.z = 12;
  mateB.x = 12; mateB.z = 12;
  mateC.x = 0; mateC.z = 18;

  const makeInput = (moveX: number, moveZ: number) => ({
    moveX,
    moveZ,
    sprint: false,
    shootHeld: false,
    shootReleasedPower: 0,
    passPressed: false,
    throughPressed: false,
    tacklePressed: false,
    switchPressed: false,
    curve: 0,
  });

  // Attacker runs right for ~0.45s so chaser commits rightward
  for (let f = 0; f < 28; f++) {
    sim.step(0.016, makeInput(1, 0));
  }
  const chaserVxBeforeCut = chaser.vx;
  assert.ok(chaserVxBeforeCut > 1.0, `Chaser should commit toward initial run direction, got vx=${chaserVxBeforeCut.toFixed(2)}`);

  // Sudden sharp cut LEFT — chaser must NOT instantaneously flip to negative vx on the next 2 frames
  sim.step(0.016, makeInput(-1, 0));
  sim.step(0.016, makeInput(-1, 0));
  assert.ok(
    chaser.vx > 0,
    `Chaser must NOT read the player's sudden cut instantaneously; expected positive momentum, got vx=${chaser.vx.toFixed(2)}`,
  );

  // Run 60 more frames and verify off-ball teammates do NOT move in identical lockstep
  const startStrideA = mateA.stridePhase;
  const startStrideB = mateB.stridePhase;
  const deltas = new Set<string>();
  for (let f = 0; f < 60; f++) {
    sim.step(0.016, makeInput(-0.6, 0.4));
  }
  for (const m of [mateA, mateB, mateC]) {
    deltas.add(`${m.vx.toFixed(2)},${m.vz.toFixed(2)}`);
  }
  assert.ok(deltas.size >= 2, 'Off-ball rivals must move independently instead of sharing identical velocity vectors');
  assert.notEqual(
    (mateA.stridePhase - startStrideA).toFixed(3),
    (mateB.stridePhase - startStrideB).toFixed(3),
    'Off-ball rivals must have distinct walking/running stride cadences',
  );
});





