import assert from 'node:assert/strict';
import test from 'node:test';
import { MatchSimulation } from './matchSim';
import { CLUBS } from '../data/clubs';
import type { ReplayFrame } from './types';

function makeDummyFrame(sim: MatchSimulation, bx: number, bz: number): ReplayFrame {
  return {
    ball: [bx, 0.25, bz],
    players: sim.players.map((p) => [
      p.x,
      p.z,
      p.facing,
      p.stridePhase,
      0.1,
      0,
      0,
      2.5,
      1.2,
      0,
      0,
      0,
    ]),
  };
}

test('goal celebration completes fully before replay starts and never bleeds into replay', () => {
  const home = CLUBS[0];
  const away = CLUBS[1];
  const sim = new MatchSimulation({
    homeClubId: home.id,
    awayClubId: away.id,
    durationMinutes: 4,
    difficulty: 'amateur',
    homeFormation: home.formation,
    awayFormation: away.formation,
    demoMode: false,
    onlineMode: false,
  });

  // Fill replayBuffer so goal transitions to replay AFTER celebration ends
  sim.status = 'playing';
  sim.elapsedSimSeconds = 3; // avoid random VAR trigger (requires > 8s)
  for (let i = 0; i < 20; i++) {
    sim.replayBuffer.push(makeDummyFrame(sim, i * 0.2, 48 + i * 0.2));
  }

  const scorer = sim.players[9];
  sim.ball.lastTouchPlayerId = scorer.id;
  (sim as unknown as { handleGoal: (t: 'home' | 'away') => void }).handleGoal('home');

  // 1) Immediately after goal: MUST be in 'goal' celebration, NOT 'replay'
  assert.equal(sim.status, 'goal');
  assert.equal(sim.scorerId, scorer.id);
  assert.ok(scorer.celebrateTimer >= 3.4, `expected full celebration timer, got ${scorer.celebrateTimer}`);

  // 2) Midway through celebration (1.8s elapsed): still celebrating, still NOT replay
  for (let i = 0; i < 36; i++) sim.step(0.05);
  assert.equal(sim.status, 'goal');
  assert.ok(scorer.celebrateTimer > 1.0, 'scorer must still be celebrating midway through goal phase');

  // 3) Advance past full celebration duration -> MUST transition cleanly to 'replay'
  for (let i = 0; i < 42; i++) sim.step(0.05);
  assert.equal(sim.status, 'replay', 'replay must start strictly after full celebration finishes');

  // Zero celebration bleed into replay on every single player!
  for (const p of sim.players) {
    assert.equal(p.celebrateTimer, 0, `${p.name} must not still be celebrating during replay`);
    assert.equal(p.protestTimer, 0, `${p.name} must not still be protesting during replay`);
  }

  // 4) Step a few frames into replay -> still cleanly in replay with velocities restored
  sim.step(0.05);
  assert.equal(sim.status, 'replay');
  assert.equal(sim.players[0].celebrateTimer, 0);

  // 5) Skip replay -> cleanly returns to kickoff
  sim.skipReplay();
  assert.equal(sim.status, 'kickoff');
  assert.equal(sim.scorerId, null);
});
