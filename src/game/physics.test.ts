import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BALL_RADIUS,
  GOAL_HEIGHT,
  PITCH_HALF_L,
  PITCH_HALF_W,
  PLAYER_RADIUS,
  computeKickVector,
  resolvePlayerCollisions,
  shortestAngleDelta,
  stepBallPhysics,
} from './physics';
import type { BallState, FieldPlayerState } from './types';

function makeBall(overrides: Partial<BallState> = {}): BallState {
  return {
    x: 0,
    y: BALL_RADIUS,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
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

function makePlayer(id: string, x: number, z: number): FieldPlayerState {
  return {
    id,
    name: id,
    number: 9,
    team: 'home',
    roleIndex: 1,
    position: 'MED',
    x,
    z,
    vx: 0,
    vz: 0,
    facing: 0,
    homeX: x,
    homeZ: z,
    stamina: 100,
    speedStat: 80,
    shootStat: 80,
    passStat: 80,
    defStat: 80,
    dribbleStat: 80,
    stridePhase: 0,
    kickTimer: 0,
    tackleTimer: 0,
    tackleCooldown: 0,
    diveTimer: 0,
    diveDir: 1,
    stunTimer: 0,
    skinTone: '#c68642',
    hairColor: '#1a1a1a',
    rating: 82,
    yellowCards: 0,
    redCard: false,
    animState: 'idle',
    headerTimer: 0,
    volleyTimer: 0,
    fallTimer: 0,
    protestTimer: 0,
    celebrateTimer: 0,
    celebrateStyle: 'arms_up',
    throwInTimer: 0,
    gkAction: 'none',
    gkRecoverTimer: 0,
    isSubbingOut: false,
    isSubbingIn: false,
  };
}

test('gravity pulls aerial ball down and turf bounce restores upward velocity with restitution', () => {
  const ball = makeBall({ y: 4.0, vy: 0 });
  let bounced = false;
  for (let i = 0; i < 60; i++) {
    const res = stepBallPhysics(ball, 0.02, true);
    if (res.event === 'bounce') {
      bounced = true;
      assert.ok(ball.vy > 0, 'ball should bounce upward after hitting turf');
      assert.ok(ball.y >= BALL_RADIUS, 'ball should not sink below radius');
      break;
    }
  }
  assert.equal(bounced, true, 'ball dropped from 4m should bounce');
});

test('Magnus spin curves a fast ball laterally relative to zero-spin flight', () => {
  const straight = makeBall({ y: 1.5, vz: 25, spinY: 0 });
  const curved = makeBall({ y: 1.5, vz: 25, spinY: 16 });
  for (let i = 0; i < 30; i++) {
    stepBallPhysics(straight, 0.02, true);
    stepBallPhysics(curved, 0.02, true);
  }
  assert.ok(Math.abs(curved.x - straight.x) > 0.5, 'spinY should deflect ball laterally');
});

test('ball crossing home goal line under crossbar triggers goal_home', () => {
  const ball = makeBall({ x: 0.5, y: 1.1, z: PITCH_HALF_L - 0.1, vz: 18 });
  const res = stepBallPhysics(ball, 0.02, true);
  assert.equal(res.event, 'goal_home');
});

test('ball crossing negative goal line under crossbar triggers goal_away when home attacks +Z', () => {
  const ball = makeBall({ x: -0.4, y: 0.9, z: -PITCH_HALF_L + 0.1, vz: -18 });
  const res = stepBallPhysics(ball, 0.02, true);
  assert.equal(res.event, 'goal_away');
});

test('ball hitting crossbar reflects back and emits post event', () => {
  const ball = makeBall({ x: 0, y: GOAL_HEIGHT, z: PITCH_HALF_L - 0.25, vz: 22 });
  const res = stepBallPhysics(ball, 0.015, true);
  assert.equal(res.event, 'post');
  assert.ok(ball.vz < 0, 'ball should rebound back onto pitch from crossbar');
});

test('computeKickVector scales speed and applies curve spin', () => {
  const low = computeKickVector(0, 1, 0.2, 0.1, 0.8, 80);
  const high = computeKickVector(0, 1, 0.95, 0.3, -0.8, 90);
  assert.ok(high.vz > low.vz, 'stronger kick should have higher forward velocity');
  assert.ok(high.vy > low.vy, 'higher loft should produce more upward velocity');
  assert.ok(low.spinY > 0 && high.spinY < 0, 'curve sign should match spinY sign');
});

test('resolvePlayerCollisions separates overlapping players and clamps inside bounds', () => {
  const p1 = makePlayer('a', 0, 0);
  const p2 = makePlayer('b', 0.2, 0);
  const p3 = makePlayer('c', PITCH_HALF_W + 20, PITCH_HALF_L + 20);
  resolvePlayerCollisions([p1, p2, p3]);
  const dist = Math.hypot(p2.x - p1.x, p2.z - p1.z);
  assert.ok(dist >= PLAYER_RADIUS * 2 - 0.001, 'overlapping players must be separated');
  assert.ok(p3.x <= PITCH_HALF_W + 2.5 && p3.z <= PITCH_HALF_L + 2.5, 'player clamped to pitch perimeter');
});

test('shortestAngleDelta wraps correctly across PI / -PI boundary', () => {
  const delta = shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1);
  assert.ok(Math.abs(delta - 0.2) < 0.001, 'shortest wrap should be +0.2 rad');
});

test('multi-substep slow shot crossing PITCH_HALF_L still triggers goal_home', () => {
  // Reproduces the exact previous bug where substep 1 passed PITCH_HALF_L (52.53)
  // without passing PITCH_HALF_L + BALL_RADIUS*0.3 (52.566), dropping prevZ <= PITCH_HALF_L.
  const ball = makeBall({ x: 0, y: 0.8, z: PITCH_HALF_L - 0.02, vz: 6.0 });
  let scored = false;
  for (let i = 0; i < 6; i++) {
    const res = stepBallPhysics(ball, 0.016, true);
    if (res.event === 'goal_home') {
      scored = true;
      break;
    }
  }
  assert.equal(scored, true, 'slow ball crossing line across substeps must score goal_home');
});

test('ball already inside the goal box registers goal instead of none or out_end', () => {
  const ball = makeBall({ x: 0, y: 0.5, z: PITCH_HALF_L + 0.4, vz: 1.0 });
  const res = stepBallPhysics(ball, 0.016, true);
  assert.equal(res.event, 'goal_home');

  const awayBall = makeBall({ x: 0, y: 0.5, z: -(PITCH_HALF_L + 0.4), vz: -1.0 });
  const awayRes = stepBallPhysics(awayBall, 0.016, true);
  assert.equal(awayRes.event, 'goal_away');
});

test('ball grazing just inside post and crossbar counts as goal and never out_end', () => {
  const ball = makeBall({ x: 3.56, y: GOAL_HEIGHT - 0.08, z: PITCH_HALF_L + 0.35, vz: 4.0 });
  const res = stepBallPhysics(ball, 0.016, true);
  assert.equal(res.event, 'goal_home');
});

test('dribbling ball across goal line while owned registers goal in MatchSimulation', async () => {
  const { MatchSimulation } = await import('./matchSim');
  const sim = new MatchSimulation({
    homeClubId: 'real-madrid',
    awayClubId: 'arsenal',
    homeFormation: '4-3-3',
    awayFormation: '4-3-3',
    durationMinutes: 5,
    difficulty: 'amateur',
    demoMode: false,
  });
  sim.status = 'playing';
  const striker = sim.players[9];
  // Move away goalkeeper far away so test focuses strictly on goal-line registration
  sim.players[11].x = -20;
  sim.players[11].z = 30;
  striker.x = 0;
  striker.z = PITCH_HALF_L - 0.3;
  striker.facing = 0;
  sim.ball.ownerId = striker.id;
  sim.ball.lastTouchTeam = 'home';
  sim.ball.lastTouchPlayerId = striker.id;
  sim.ball.x = 0;
  sim.ball.y = BALL_RADIUS;
  sim.ball.z = PITCH_HALF_L - 0.05;

  sim.step(0.03, {
    moveX: 0, moveZ: 1, sprint: true, shootHeld: false, shootReleasedPower: 0,
    passPressed: false, throughPressed: false, tacklePressed: false, switchPressed: false, curve: 0,
  });

  assert.equal(sim.status, 'goal');
  assert.equal(sim.homeScore, 1);
});

test('second half reverses goal direction so home scores on negative Z goal', async () => {
  const { MatchSimulation } = await import('./matchSim');
  const sim = new MatchSimulation({
    homeClubId: 'real-madrid',
    awayClubId: 'arsenal',
    homeFormation: '4-3-3',
    awayFormation: '4-3-3',
    durationMinutes: 5,
    difficulty: 'amateur',
    demoMode: false,
  });
  sim.half = 2;
  sim.status = 'playing';
  sim.ball.ownerId = null;
  sim.ball.lastTouchTeam = 'home';
  sim.ball.lastTouchPlayerId = sim.players[9].id;
  sim.ball.x = 0;
  sim.ball.y = 0.8;
  sim.ball.z = -PITCH_HALF_L + 0.05;
  sim.ball.vz = -12;
  sim.players[11].x = 20;
  sim.players[11].z = -20;

  sim.step(0.02);
  assert.equal(sim.status, 'goal');
  assert.equal(sim.homeScore, 1);
  assert.equal(sim.awayScore, 0);
});

test('70/30 goalkeeper model centers reasonable chances around 70%, unreachable at 0%, easy high', async () => {
  const { classifyShotFeasibility, evaluateGoalkeeperSaveChance } = await import('./matchSim');
  assert.equal(classifyShotFeasibility(4.0, 26, 1.5, 0.25), 'unreachable');
  assert.equal(evaluateGoalkeeperSaveChance('unreachable', 85, 100, 4.0), 0.0);

  assert.equal(classifyShotFeasibility(0.8, 12, 1.0, 0.5), 'easy');
  const easyProb = evaluateGoalkeeperSaveChance('easy', 80, 100, 0.8);
  assert.ok(easyProb >= 0.88, 'easy shot should have high save rate');

  assert.equal(classifyShotFeasibility(1.5, 19, 1.2, 0.45), 'reasonable');
  const baseProb = evaluateGoalkeeperSaveChance('reasonable', 80, 70, 1.5);
  assert.ok(Math.abs(baseProb - 0.70) < 0.005, `expected ~0.70 baseline, got ${baseProb}`);
});

test('ball-body collision deflects fast aerial ball without clipping through player', async () => {
  const { resolveBallBodyCollision } = await import('./physics');
  const p = makePlayer('def', 0, 5);
  const b = makeBall({ x: 0, y: 1.1, z: 4.55, vz: 18 });
  const hit = resolveBallBodyCollision(b, p);
  assert.equal(hit, true, 'ball flying into defender torso must deflect');
  assert.ok(b.vz < 0, 'ball should bounce back away from defender');
});

test('set-piece corner freezes players until manual kick releases play', async () => {
  const { MatchSimulation } = await import('./matchSim');
  const sim = new MatchSimulation({
    homeClubId: 'real-madrid',
    awayClubId: 'barcelona',
    homeFormation: '4-3-3',
    awayFormation: '4-3-3',
    durationMinutes: 5,
    difficulty: 'pro',
    demoMode: false,
  });
  sim.setupSetPiece('corner', 'home', PITCH_HALF_W - 1, PITCH_HALF_L - 1);
  assert.equal(sim.status, 'set_piece_corner');
  assert.equal(sim.stats.homeCorners, 1);
  const snapX = sim.players[9].x;
  const snapZ = sim.players[9].z;
  sim.step(0.05);
  assert.equal(sim.players[9].x, snapX, 'players must remain frozen before corner kick');
  assert.equal(sim.players[9].z, snapZ, 'players must remain frozen before corner kick');

  sim.adjustSetPieceAim(0.2);
  sim.triggerManualSetPiece(0.75, 'cross');
  assert.equal(sim.status, 'playing');
  assert.ok(Math.hypot(sim.ball.vx, sim.ball.vz) > 8, 'corner cross should launch ball into box');
});

test('free kick near goal places defensive wall and blocks early play', async () => {
  const { MatchSimulation } = await import('./matchSim');
  const sim = new MatchSimulation({
    homeClubId: 'real-madrid',
    awayClubId: 'arsenal',
    homeFormation: '4-3-3',
    awayFormation: '4-3-3',
    durationMinutes: 5,
    difficulty: 'pro',
    demoMode: false,
  });
  sim.setupSetPiece('free_kick', 'home', 4, PITCH_HALF_L - 22);
  assert.equal(sim.status, 'set_piece_free_kick');
  assert.equal(sim.setPiece?.hasWall, true);
  assert.ok((sim.setPiece?.wallPlayerIds.length ?? 0) >= 3, 'free kick within range must place defensive wall');
});

test('substitution triggers fourth official board, sideline animation, and swaps player cleanly', async () => {
  const { MatchSimulation } = await import('./matchSim');
  const sim = new MatchSimulation({
    homeClubId: 'real-madrid',
    awayClubId: 'arsenal',
    homeFormation: '4-3-3',
    awayFormation: '4-3-3',
    durationMinutes: 5,
    difficulty: 'pro',
    demoMode: false,
  });
  sim.status = 'playing';
  const outPlayer = sim.players[9];
  const oldName = outPlayer.name;
  const subCard = sim.homeBench[0].card;
  const ok = sim.requestSubstitution('home', outPlayer.id, subCard.id);
  assert.equal(ok, true);
  assert.equal(sim.status, 'substitution');
  assert.equal(sim.fourthOfficialBoard?.kind, 'substitution');
  assert.equal(sim.fourthOfficialBoard?.inNumber, subCard.number);

  // Advance until sideline animation finishes
  for (let i = 0; i < 60; i++) {
    sim.step(0.05);
    if (sim.status !== 'substitution') break;
  }
  assert.equal(sim.status, 'playing');
  assert.equal(sim.players[9].name, subCard.name);
  assert.notEqual(sim.players[9].name, oldName);
  assert.equal(sim.stats.homeSubs, 1);
});

test('live formation change updates tactical anchors mid-match', async () => {
  const { MatchSimulation } = await import('./matchSim');
  const sim = new MatchSimulation({
    homeClubId: 'real-madrid',
    awayClubId: 'arsenal',
    homeFormation: '4-3-3',
    awayFormation: '4-3-3',
    durationMinutes: 5,
    difficulty: 'pro',
    demoMode: false,
  });
  const beforeX = sim.players[8].homeX;
  sim.changeFormation('home', '5-3-2');
  assert.equal(sim.homeFormation, '5-3-2');
  assert.notEqual(sim.players[8].homeX, beforeX);
});


