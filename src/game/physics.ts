import type { BallState, FieldPlayerState, WeatherPhysicsModifiers } from './types';

export const PITCH_WIDTH = 68;
export const PITCH_HALF_W = PITCH_WIDTH / 2;
export const PITCH_LENGTH = 105;
export const PITCH_HALF_L = PITCH_LENGTH / 2;
export const GOAL_WIDTH = 7.32;
export const GOAL_HALF_W = GOAL_WIDTH / 2;
export const GOAL_HEIGHT = 2.44;
export const GOAL_DEPTH = 2.4;
export const POST_RADIUS = 0.08;
export const BALL_RADIUS = 0.22;
export const GRAVITY = 9.81;
export const AIR_DRAG_COEFF = 0.024;
export const MAGNUS_COEFF = 0.042;
export const SPIN_DECAY_AIR = 0.35;
export const SPIN_DECAY_GROUND = 2.4;
export const TURF_RESTITUTION = 0.62;
export const TURF_ROLL_FRICTION = 2.15;
export const PLAYER_RADIUS = 0.58;

export type BallEvent = 'none' | 'goal_home' | 'goal_away' | 'post' | 'bounce' | 'out_side' | 'out_end';
export interface BallStepResult { event: BallEvent; impactSpeed: number; }

export function stepBallPhysics(
  ball: BallState,
  dt: number,
  homeAttacksPositiveZ = true,
  weather?: WeatherPhysicsModifiers,
): BallStepResult {
  const totalDt = Math.min(Math.max(dt, 0), 0.05);
  if (ball.ownerId !== null) {
    ball.spinX *= Math.max(0, 1 - 6 * totalDt);
    ball.spinY *= Math.max(0, 1 - 6 * totalDt);
    ball.spinZ *= Math.max(0, 1 - 6 * totalDt);
    return { event: 'none', impactSpeed: 0 };
  }
  const initSpeed = Math.hypot(ball.vx, ball.vy, ball.vz);
  const substeps = Math.max(1, Math.min(6, Math.ceil((initSpeed * totalDt) / 0.11)));
  const subDt = totalDt / substeps;
  let bestEvent: BallEvent = 'none';
  let bestImpact = 0;
  for (let s = 0; s < substeps; s++) {
    const r = stepBallSingle(ball, subDt, homeAttacksPositiveZ, weather);
    if (r.impactSpeed > bestImpact) bestImpact = r.impactSpeed;
    if (r.event === 'goal_home' || r.event === 'goal_away') return { event: r.event, impactSpeed: bestImpact };
    if (r.event === 'post') bestEvent = 'post';
    else if (r.event !== 'none' && bestEvent === 'none') bestEvent = r.event;
  }
  // Guard against NaN/Infinity propagation
  if (!Number.isFinite(ball.x) || !Number.isFinite(ball.y) || !Number.isFinite(ball.z)) {
    ball.x = 0; ball.y = BALL_RADIUS; ball.z = 0;
  }
  if (!Number.isFinite(ball.vx) || !Number.isFinite(ball.vy) || !Number.isFinite(ball.vz)) {
    ball.vx = 0; ball.vy = 0; ball.vz = 0;
  }
  // Prevent ball from resting immobile directly on top of the crossbar
  const onCrossbar =
    Math.abs(Math.abs(ball.z) - PITCH_HALF_L) < 0.45 &&
    Math.abs(ball.x) <= GOAL_HALF_W + POST_RADIUS &&
    Math.abs(ball.y - GOAL_HEIGHT) < 0.35 &&
    Math.hypot(ball.vx, ball.vz) < 0.45;
  if (onCrossbar) {
    ball.vz += ball.z >= 0 ? -1.4 : 1.4;
  }
  const finalGoal = checkGoalInside(ball, homeAttacksPositiveZ);
  if (finalGoal !== 'none') return { event: finalGoal, impactSpeed: bestImpact };
  return { event: bestEvent, impactSpeed: bestImpact };
}

export function checkGoalInside(ball: Pick<BallState, 'x' | 'y' | 'z'>, homeAttacksPositiveZ: boolean): 'none' | 'goal_home' | 'goal_away' {
  const insideGoalX = Math.abs(ball.x) < GOAL_HALF_W;
  const underCrossbar = ball.y < GOAL_HEIGHT;
  if (!insideGoalX || !underCrossbar) return 'none';
  const threshold = PITCH_HALF_L + BALL_RADIUS * 0.1;
  if (ball.z > threshold && ball.z <= PITCH_HALF_L + GOAL_DEPTH + 1.5) {
    return homeAttacksPositiveZ ? 'goal_home' : 'goal_away';
  }
  if (ball.z < -threshold && ball.z >= -(PITCH_HALF_L + GOAL_DEPTH + 1.5)) {
    return homeAttacksPositiveZ ? 'goal_away' : 'goal_home';
  }
  return 'none';
}

function stepBallSingle(
  ball: BallState,
  clampedDt: number,
  homeAttacksPositiveZ: boolean,
  weather?: WeatherPhysicsModifiers,
): BallStepResult {
  let event: BallEvent = 'none';
  let impactSpeed = 0;

  const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
  let ax = 0, ay = -GRAVITY, az = 0;
  const airDragMult = weather?.airDragMult ?? 1.0;

  if (speed > 0.05) {
    const drag = AIR_DRAG_COEFF * airDragMult * speed;
    ax -= drag * ball.vx;
    ay -= drag * ball.vy;
    az -= drag * ball.vz;
  }
  if (weather && ball.y > BALL_RADIUS + 0.35) {
    // Moderate wind influence strictly on aerial balls so ground control stays crisp
    const heightFactor = Math.min(1, (ball.y - BALL_RADIUS) / 2.2);
    ax += weather.windX * 0.42 * heightFactor;
    az += weather.windZ * 0.42 * heightFactor;
  }
  if (speed > 1.2) {
    const mx = ball.spinY * ball.vz - ball.spinZ * ball.vy;
    const my = ball.spinZ * ball.vx - ball.spinX * ball.vz;
    const mz = ball.spinX * ball.vy - ball.spinY * ball.vx;
    ax += MAGNUS_COEFF * mx;
    ay += MAGNUS_COEFF * my * 0.55;
    az += MAGNUS_COEFF * mz;
  }

  ball.vx += ax * clampedDt;
  ball.vy += ay * clampedDt;
  ball.vz += az * clampedDt;

  const prevZ = ball.z;
  ball.x += ball.vx * clampedDt;
  ball.y += ball.vy * clampedDt;
  ball.z += ball.vz * clampedDt;

  const airDecay = Math.exp(-SPIN_DECAY_AIR * clampedDt);
  ball.spinX *= airDecay; ball.spinY *= airDecay; ball.spinZ *= airDecay;

  const restitution = TURF_RESTITUTION * (weather?.restitutionMult ?? 1.0);
  const rollFriction = TURF_ROLL_FRICTION * (weather?.rollFrictionMult ?? 1.0);

  if (ball.y <= BALL_RADIUS) {
    ball.y = BALL_RADIUS;
    if (ball.vy < -1.1) {
      impactSpeed = Math.abs(ball.vy);
      ball.vy = -ball.vy * restitution;
      ball.vz += ball.spinX * 0.04;
      ball.vx *= 0.88; ball.vz *= 0.88;
      if (impactSpeed > 2.2) event = 'bounce';
    } else {
      ball.vy = 0;
      const groundSpeed = Math.hypot(ball.vx, ball.vz);
      if (groundSpeed > 0.02) {
        const factor = Math.max(0, groundSpeed - rollFriction * clampedDt) / groundSpeed;
        ball.vx *= factor; ball.vz *= factor;
      } else { ball.vx = 0; ball.vz = 0; }
      const gDecay = Math.exp(-SPIN_DECAY_GROUND * clampedDt);
      ball.spinX *= gDecay; ball.spinY *= gDecay; ball.spinZ *= gDecay;
    }
  }

  for (const sign of [-1, 1]) {
    const goalZ = sign * PITCH_HALF_L;
    if (Math.abs(ball.z - goalZ) < 1.2 && ball.y <= GOAL_HEIGHT + BALL_RADIUS + POST_RADIUS) {
      for (const side of [-1, 1]) {
        const px = side * GOAL_HALF_W;
        const dx = ball.x - px, dz = ball.z - goalZ;
        const dist = Math.hypot(dx, dz), minDist = BALL_RADIUS + POST_RADIUS;
        if (dist < minDist && dist > 0.0001) {
          const nx = dx / dist, nz = dz / dist;
          ball.x = px + nx * minDist; ball.z = goalZ + nz * minDist;
          const vn = ball.vx * nx + ball.vz * nz;
          if (vn < 0) {
            impactSpeed = Math.max(impactSpeed, Math.abs(vn));
            ball.vx -= 1.82 * vn * nx; ball.vz -= 1.82 * vn * nz;
            ball.vx *= 0.85; ball.vz *= 0.85;
            event = 'post';
          }
        }
      }
      if (Math.abs(ball.x) <= GOAL_HALF_W + POST_RADIUS) {
        const dy = ball.y - GOAL_HEIGHT, dz = ball.z - goalZ;
        const dist = Math.hypot(dy, dz), minDist = BALL_RADIUS + POST_RADIUS;
        if (dist < minDist && dist > 0.0001) {
          const ny = dy / dist, nz = dz / dist;
          ball.y = GOAL_HEIGHT + ny * minDist; ball.z = goalZ + nz * minDist;
          const vn = ball.vy * ny + ball.vz * nz;
          if (vn < 0) {
            impactSpeed = Math.max(impactSpeed, Math.abs(vn));
            ball.vy -= 1.78 * vn * ny; ball.vz -= 1.78 * vn * nz;
            event = 'post';
          }
        }
      }
    }
  }

  const insideGoalX = Math.abs(ball.x) < GOAL_HALF_W;
  const underCrossbar = ball.y < GOAL_HEIGHT;
  const inGoalMouthFrame = Math.abs(ball.x) < GOAL_HALF_W && ball.y < GOAL_HEIGHT + BALL_RADIUS;
  if (insideGoalX && underCrossbar) {
    const goalThreshold = PITCH_HALF_L + BALL_RADIUS * 0.1;
    const crossedPos = prevZ <= goalThreshold && ball.z > goalThreshold;
    const crossedNeg = prevZ >= -goalThreshold && ball.z < -goalThreshold;
    if (crossedPos || ball.z > goalThreshold) {
      event = homeAttacksPositiveZ ? 'goal_home' : 'goal_away';
    } else if (crossedNeg || ball.z < -goalThreshold) {
      event = homeAttacksPositiveZ ? 'goal_away' : 'goal_home';
    }
    if (Math.abs(ball.z) > PITCH_HALF_L) {
      const sign = Math.sign(ball.z);
      const backNetZ = sign * (PITCH_HALF_L + GOAL_DEPTH - BALL_RADIUS);
      if (Math.abs(ball.z) > Math.abs(backNetZ)) { ball.z = backNetZ; ball.vz *= -0.18; ball.vx *= 0.45; ball.vy *= 0.45; }
      if (Math.abs(ball.x) > GOAL_HALF_W - BALL_RADIUS) { ball.x = Math.sign(ball.x) * (GOAL_HALF_W - BALL_RADIUS); ball.vx *= -0.2; }
      if (ball.y > GOAL_HEIGHT - BALL_RADIUS) { ball.y = GOAL_HEIGHT - BALL_RADIUS; ball.vy *= -0.2; }
    }
  } else {
    if (Math.abs(ball.x) > PITCH_HALF_W + BALL_RADIUS) {
      event = event === 'none' ? 'out_side' : event;
      if (Math.abs(ball.x) > PITCH_HALF_W + 2.2) { ball.x = Math.sign(ball.x) * (PITCH_HALF_W + 2.2); ball.vx *= -0.3; }
    }
    if (!inGoalMouthFrame && Math.abs(ball.z) > PITCH_HALF_L + BALL_RADIUS) {
      event = event === 'none' ? 'out_end' : event;
      if (Math.abs(ball.z) > PITCH_HALF_L + 3.2) { ball.z = Math.sign(ball.z) * (PITCH_HALF_L + 3.2); ball.vz *= -0.3; }
    }
  }
  return { event, impactSpeed };
}

export function computeKickVector(dirX: number, dirZ: number, power01: number, loft: number, curve: number, shootStat = 80) {
  const len = Math.hypot(dirX, dirZ) || 1;
  const statFactor = 0.88 + (shootStat / 100) * 0.24;
  const speed = (10 + Math.max(0, Math.min(1, power01)) * 27) * statFactor;
  const elevAngle = loft * (Math.PI * 0.28);
  const horiz = Math.cos(elevAngle) * speed;
  return {
    vx: (dirX / len) * horiz,
    vy: Math.sin(elevAngle) * speed,
    vz: (dirZ / len) * horiz,
    spinX: -loft * 6.5,
    spinY: Math.max(-1, Math.min(1, curve)) * 21,
    spinZ: 0,
  };
}

export function computeShotVector(
  dirX: number,
  dirZ: number,
  power01: number,
  placement: boolean,
  curve: number,
  shootStat = 80,
) {
  const cp = Math.max(0.24, Math.min(1, power01));
  const loft = placement ? 0.09 + cp * 0.14 : 0.05 + cp * 0.18;
  const speedScale = placement ? 0.44 + cp * 0.42 : 0.56 + cp * 0.44;
  const boostCurve = placement ? Math.sign(curve || 1) * Math.max(Math.abs(curve), 0.72) : curve;
  return computeKickVector(dirX, dirZ, speedScale, loft, boostCurve, shootStat);
}

export function computeCrossVector(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  curve: number,
  passStat = 80,
) {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const dist = Math.hypot(dx, dz) || 1;
  const flightTime = Math.max(0.75, Math.min(1.65, dist / 18.5));
  return computePassVector(fromX, fromZ, toX, toZ, 'lofted', curve, passStat, flightTime);
}

/**
 * Exact kinematics helper: initial horizontal speed needed so a ground pass
 * arrives at `distance` with desired receiving speed `endSpeed`, compensating
 * for turf rolling friction.
 */
export function solveGroundPassSpeed(distance: number, endSpeed = 4.5): number {
  const d = Math.max(0.5, distance);
  // Exact inverse integration accounting for BOTH turf friction AND quadratic air drag:
  // dv/ds = -(TURF_ROLL_FRICTION / v) - AIR_DRAG_COEFF * v
  // Using analytical solution for v^2: v0^2 = (v_end^2 + mu/c) * exp(2*c*d) - mu/c
  const c = AIR_DRAG_COEFF;
  const ratio = TURF_ROLL_FRICTION / c;
  const v0Sq = (endSpeed * endSpeed + ratio) * Math.exp(2 * c * d) - ratio;
  const raw = Math.sqrt(Math.max(endSpeed * endSpeed, v0Sq));
  return Math.max(7.2, Math.min(31.0, raw * 1.04));
}

export type PassTrajectoryMode = 'ground' | 'through' | 'lofted' | 'throw_in';

/**
 * Computes an accurate pass velocity vector so the ball reaches `(toX, toZ)`
 * cleanly for ground, through, lofted, and throw-in deliveries.
 */
export function computePassVector(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  mode: PassTrajectoryMode,
  curve: number,
  passStat = 80,
  explicitFlightTime?: number,
) {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const dist = Math.hypot(dx, dz) || 1;
  const nx = dx / dist;
  const nz = dz / dist;
  const clampedCurve = Math.max(-1, Math.min(1, curve));

  // Stat-influenced tiny natural inaccuracy only at low stats
  const statNorm = Math.max(0, Math.min(1, (passStat - 50) / 50));

  if (mode === 'ground') {
    const endSpd = Math.max(2.8, Math.min(5.8, 3.2 + dist * 0.065)) * (0.94 + statNorm * 0.12);
    const spd = solveGroundPassSpeed(dist, endSpd);
    const estTime = dist / Math.max(6, (spd + endSpd) * 0.5);
    // Gentle spin keeps short passes crisp; larger curve bends around defenders
    const spinY = clampedCurve * 12;
    // Pre-compensate slight lateral Magnus drift so pass still hits receiver
    const magShift = 0.5 * MAGNUS_COEFF * spinY * spd * estTime * estTime * 0.35;
    const adjX = dx + nz * magShift;
    const adjZ = dz - nx * magShift;
    const adjLen = Math.hypot(adjX, adjZ) || 1;
    return {
      vx: (adjX / adjLen) * spd,
      vy: dist > 20 ? 0.95 : 0.22,
      vz: (adjZ / adjLen) * spd,
      spinX: 1.5,
      spinY,
      spinZ: 0,
      estTime,
    };
  }

  if (mode === 'throw_in') {
    const flightT = Math.max(0.45, Math.min(1.1, dist / 12.5));
    const vx = (dx / flightT) * 1.05;
    const vz = (dz / flightT) * 1.05;
    const vy = Math.max(1.2, (0.5 * GRAVITY * flightT * flightT - 1.35) / flightT);
    return { vx, vy, vz, spinX: 0, spinY: 0, spinZ: 0, estTime: flightT };
  }

  // 'through' or 'lofted' aerial ball solved for exact landing time
  const flightT =
    explicitFlightTime ??
    (mode === 'through'
      ? Math.max(0.55, Math.min(1.35, dist / 16.5))
      : Math.max(0.75, Math.min(1.75, dist / 17.5)));
  const dragComp = 1 + AIR_DRAG_COEFF * 10 * flightT * 0.42;
  const spinY = clampedCurve * 17;
  const avgSpd = (dist / flightT) * dragComp;
  const magShift = 0.5 * MAGNUS_COEFF * spinY * avgSpd * flightT * flightT * 0.25;
  const adjX = dx + nz * magShift;
  const adjZ = dz - nx * magShift;
  const adjLen = Math.hypot(adjX, adjZ) || 1;
  const vx = (adjX / adjLen) * avgSpd;
  const vz = (adjZ / adjLen) * avgSpd;
  const rawVy = 0.5 * GRAVITY * flightT;
  const vy = mode === 'through' ? Math.max(1.6, Math.min(6.4, rawVy * 0.72)) : Math.max(3.6, Math.min(8.6, rawVy * 0.96));
  return {
    vx,
    vy,
    vz,
    spinX: mode === 'lofted' ? -3.2 : -1.5,
    spinY,
    spinZ: 0,
    estTime: flightT,
  };
}

/**
 * Shortest distance from point (px, pz) to line segment (ax, az) -> (bx, bz).
 */
export function distancePointToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 0.0001) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
}

/**
 * Returns minimum perpendicular distance from any opponent to the passing segment.
 * Larger value = cleaner passing lane.
 */
export function getPassLaneClearance(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  opponents: ReadonlyArray<{ x: number; z: number; redCard?: boolean }>,
): number {
  let minClear = 12;
  const segLen = Math.hypot(toX - fromX, toZ - fromZ);
  if (segLen < 0.5) return 0;
  for (let i = 0; i < opponents.length; i++) {
    const opp = opponents[i];
    if (opp.redCard) continue;
    // Ignore opponents standing right behind the passer
    const proj = ((opp.x - fromX) * (toX - fromX) + (opp.z - fromZ) * (toZ - fromZ)) / (segLen * segLen);
    if (proj < 0.08 || proj > 1.05) continue;
    const d = distancePointToSegment(opp.x, opp.z, fromX, fromZ, toX, toZ);
    if (d < minClear) minClear = d;
  }
  return minClear;
}

/**
 * Simulates the ball's future flight briefly to determine whether it crosses
 * the target goal plane inside the goal frame (width & height).
 */
export function predictBallGoalCrossing(
  ball: Readonly<Pick<BallState, 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz' | 'spinX' | 'spinY' | 'spinZ'>>,
  goalZ: number,
): { onTarget: boolean; xAtGoal: number; yAtGoal: number; time: number } {
  const sign = Math.sign(goalZ);
  if (Math.sign(ball.vz) !== sign || Math.abs(ball.vz) < 2) {
    return { onTarget: false, xAtGoal: ball.x, yAtGoal: ball.y, time: Infinity };
  }
  let x = ball.x, y = ball.y, z = ball.z;
  let vx = ball.vx, vy = ball.vy, vz = ball.vz;
  let sx = ball.spinX, sy = ball.spinY, sz = ball.spinZ;
  const dt = 0.025;
  for (let step = 1; step <= 110; step++) {
    const speed = Math.hypot(vx, vy, vz);
    let ax = 0, ay = -GRAVITY, az = 0;
    if (speed > 0.05) {
      const drag = AIR_DRAG_COEFF * speed;
      ax -= drag * vx; ay -= drag * vy; az -= drag * vz;
    }
    if (speed > 1.2) {
      ax += MAGNUS_COEFF * (sy * vz - sz * vy);
      ay += MAGNUS_COEFF * (sz * vx - sx * vz) * 0.55;
      az += MAGNUS_COEFF * (sx * vy - sy * vx);
    }
    vx += ax * dt; vy += ay * dt; vz += az * dt;
    const prevZ = z;
    x += vx * dt; y += vy * dt; z += vz * dt;
    const decay = Math.exp(-SPIN_DECAY_AIR * dt);
    sx *= decay; sy *= decay; sz *= decay;
    if (y <= BALL_RADIUS) {
      y = BALL_RADIUS;
      if (vy < -1.1) { vy = -vy * TURF_RESTITUTION; vx *= 0.88; vz *= 0.88; }
      else { vy = 0; }
    }
    if ((sign > 0 && prevZ <= goalZ && z >= goalZ) || (sign < 0 && prevZ >= goalZ && z <= goalZ)) {
      const frac = Math.abs(goalZ - prevZ) / Math.max(0.0001, Math.abs(z - prevZ));
      const xCross = x - vx * dt * (1 - frac);
      const yCross = y - vy * dt * (1 - frac);
      const onTarget = Math.abs(xCross) <= GOAL_HALF_W && yCross <= GOAL_HEIGHT;
      return { onTarget, xAtGoal: xCross, yAtGoal: yCross, time: (step - 1 + frac) * dt };
    }
    if (Math.abs(z) > PITCH_HALF_L + 2 || Math.abs(x) > PITCH_HALF_W + 4) break;
  }
  return { onTarget: false, xAtGoal: x, yAtGoal: y, time: Infinity };
}

export function resolveBallBodyCollision(ball: BallState, p: FieldPlayerState): boolean {
  if (ball.ownerId !== null || p.redCard) return false;
  if (ball.y > 1.88 || ball.y < BALL_RADIUS) return false;
  const dx = ball.x - p.x;
  const dz = ball.z - p.z;
  const dist = Math.hypot(dx, dz);
  const bodyRadius = PLAYER_RADIUS * 0.92;
  const minDist = bodyRadius + BALL_RADIUS;
  if (dist >= minDist || dist < 0.0001) return false;
  const nx = dx / dist;
  const nz = dz / dist;
  const relVx = ball.vx - p.vx;
  const relVz = ball.vz - p.vz;
  const vn = relVx * nx + relVz * nz;
  if (vn >= 0) return false;
  // Push ball cleanly outside player body to prevent clipping through mesh
  ball.x = p.x + nx * minDist;
  ball.z = p.z + nz * minDist;
  const restitution = ball.y > 0.6 ? 0.52 : 0.42;
  ball.vx -= (1 + restitution) * vn * nx;
  ball.vz -= (1 + restitution) * vn * nz;
  ball.vy = Math.max(ball.vy * 0.72, Math.abs(vn) * 0.14);
  ball.spinX *= 0.6;
  ball.spinY *= 0.6;
  ball.lastTouchTeam = p.team;
  ball.lastTouchPlayerId = p.id;
  return true;
}

export function resolvePlayerCollisions(players: FieldPlayerState[]): void {
  const minDist = PLAYER_RADIUS * 2, minDistSq = minDist * minDist;
  for (let i = 0; i < players.length; i++) {
    const a = players[i];
    if (a.redCard) continue;
    for (let j = i + 1; j < players.length; j++) {
      const b = players[j];
      if (b.redCard) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > 0.0001 && dSq < minDistSq) {
        const d = Math.sqrt(dSq), ov = (minDist - d) * 0.5;
        const nx = dx / d, nz = dz / d;
        a.x -= nx * ov; a.z -= nz * ov; b.x += nx * ov; b.z += nz * ov;
      }
    }
    a.x = Math.max(-PITCH_HALF_W - 2.5, Math.min(PITCH_HALF_W + 2.5, a.x));
    a.z = Math.max(-PITCH_HALF_L - 2.5, Math.min(PITCH_HALF_L + 2.5, a.z));
  }
}

export function shortestAngleDelta(from: number, to: number): number {
  let diff = (to - from + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  return diff - Math.PI;
}
