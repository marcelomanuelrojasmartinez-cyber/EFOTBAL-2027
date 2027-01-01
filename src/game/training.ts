import { getClubById } from '../data/clubs';
import {
  BALL_RADIUS,
  GOAL_HALF_W,
  GOAL_HEIGHT,
  PITCH_HALF_L,
  PITCH_HALF_W,
  stepBallPhysics,
} from './physics';
import type {
  BallState,
  FieldPlayerState,
  PlayerInputState,
  TrainingBestScores,
  TrainingDrillId,
  TrainingHudState,
} from './types';

export const TRAINING_STORAGE_KEY = 'efotbal2026_training_v1';

export interface TrainingDrillConfig {
  id: TrainingDrillId;
  title: string;
  shortLabel: string;
  objective: string;
  instructions: string;
  targetScore: number;
  maxAttempts: number;
  durationSec: number;
  role: 'attacker' | 'keeper';
}

export const TRAINING_DRILLS: TrainingDrillConfig[] = [
  {
    id: 'shooting',
    title: 'Entrenamiento de tiros',
    shortLabel: 'Tiros',
    objective: 'Marca 5 goles desde fuera del área o esquina del arco.',
    instructions: 'Mantén Disparo (Espacio/Tiro) para cargar potencia y dirige hacia los ángulos.',
    targetScore: 500,
    maxAttempts: 8,
    durationSec: 90,
    role: 'attacker',
  },
  {
    id: 'passing',
    title: 'Entrenamiento de pases',
    shortLabel: 'Pases',
    objective: 'Conecta 6 pases precisos al objetivo iluminado en movimiento.',
    instructions: 'Usa Pase (Z/Pase) o Al espacio (X) hacia el compañero resaltado.',
    targetScore: 600,
    maxAttempts: 8,
    durationSec: 75,
    role: 'attacker',
  },
  {
    id: 'dribbling',
    title: 'Regates y slalom',
    shortLabel: 'Regates',
    objective: 'Cruza los 6 portales en slalom y define al arco.',
    instructions: 'Conduce con joystick/WASD y Sprint (Shift) atravesando cada aro dorado.',
    targetScore: 600,
    maxAttempts: 1,
    durationSec: 65,
    role: 'attacker',
  },
  {
    id: 'penalties',
    title: 'Penales de precisión',
    shortLabel: 'Penales',
    objective: 'Anota al menos 4 de 5 lanzamientos desde los 11 metros.',
    instructions: 'Elige dirección con movimiento y pulsa Disparo para ejecutar.',
    targetScore: 400,
    maxAttempts: 5,
    durationSec: 75,
    role: 'attacker',
  },
  {
    id: 'free_kicks',
    title: 'Tiros libres con barrera',
    shortLabel: 'Tiros libres',
    objective: 'Supera la barrera y marca 3 goles de falta directa.',
    instructions: 'Combina efecto lateral (Q/E o flecha curva) y potencia media-alta.',
    targetScore: 450,
    maxAttempts: 6,
    durationSec: 90,
    role: 'attacker',
  },
  {
    id: 'crossing',
    title: 'Centros al área',
    shortLabel: 'Centros',
    objective: 'Envía centros precisos desde la banda hacia la zona objetivo.',
    instructions: 'Corre por el carril exterior y pulsa Centro/Pase elevado hacia el punto penal.',
    targetScore: 450,
    maxAttempts: 6,
    durationSec: 85,
    role: 'attacker',
  },
  {
    id: 'headers',
    title: 'Cabeceos ofensivos',
    shortLabel: 'Cabeceos',
    objective: 'Remata de cabeza los centros que llegan desde la banda.',
    instructions: 'Posiciónate bajo el arco y pulsa Disparo justo cuando caiga el balón.',
    targetScore: 400,
    maxAttempts: 6,
    durationSec: 80,
    role: 'attacker',
  },
  {
    id: 'goalkeeping',
    title: 'Atajadas para porteros',
    shortLabel: 'Portería',
    objective: 'Realiza 5 atajadas ante remates de delanteros rivales.',
    instructions: 'Muévete en la línea y pulsa Barrida/Atajar (D o C) para estirarte.',
    targetScore: 500,
    maxAttempts: 8,
    durationSec: 90,
    role: 'keeper',
  },
];

export function getTrainingDrillConfig(id: TrainingDrillId): TrainingDrillConfig {
  return TRAINING_DRILLS.find((d) => d.id === id) ?? TRAINING_DRILLS[0];
}

export function loadTrainingBestScores(): TrainingBestScores {
  try {
    const raw = localStorage.getItem(TRAINING_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: TrainingBestScores = {};
    for (const d of TRAINING_DRILLS) {
      const val = parsed[d.id];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        out[d.id] = Math.round(val);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveTrainingBestScores(scores: TrainingBestScores): void {
  try {
    localStorage.setItem(TRAINING_STORAGE_KEY, JSON.stringify(scores));
  } catch {
    /* ignore */
  }
}

export function updateBestScore(
  scores: TrainingBestScores,
  drillId: TrainingDrillId,
  newScore: number,
): { scores: TrainingBestScores; improved: boolean } {
  const prev = scores[drillId] ?? 0;
  const rounded = Math.max(0, Math.round(newScore));
  if (rounded > prev) {
    return { scores: { ...scores, [drillId]: rounded }, improved: true };
  }
  return { scores, improved: false };
}

export interface TrainingMarker {
  x: number;
  y: number;
  z: number;
  radius: number;
  kind: 'gate' | 'target' | 'zone' | 'cleared';
}

export class TrainingSession {
  public readonly config: TrainingDrillConfig;
  public readonly clubId: string;
  public players: FieldPlayerState[] = [];
  public ball: BallState;
  public markers: TrainingMarker[] = [];
  public score = 0;
  public attempts = 0;
  public streak = 0;
  public timeLeft: number;
  public completed = false;
  public bestScore = 0;
  public feedback: string | null = null;
  public shotCharge = 0;

  private phase: 'ready' | 'flight' | 'reset' = 'ready';
  private phaseTimer = 0;
  private feedbackTimer = 0;
  private gateIndex = 0;
  private aiCrossTimer = 0;
  private aiShotTimer = 0;
  private simTime = 0;
  private shotScored = false;
  private keeperDiveCooldown = 0;
  private aimDirX = 0;
  private bestScores: TrainingBestScores;

  constructor(drillId: TrainingDrillId, clubId: string, bestScores?: TrainingBestScores) {
    this.config = getTrainingDrillConfig(drillId);
    this.clubId = clubId;
    this.timeLeft = this.config.durationSec;
    this.bestScores = bestScores ?? loadTrainingBestScores();
    this.bestScore = this.bestScores[drillId] ?? 0;
    this.ball = {
      x: 0,
      y: BALL_RADIUS,
      z: 20,
      vx: 0,
      vy: 0,
      vz: 0,
      spinX: 0,
      spinY: 0,
      spinZ: 0,
      ownerId: null,
      lastTouchTeam: null,
      lastTouchPlayerId: null,
      lastKickTime: -1,
    };
    this.setupDrillEntities();
    this.resetRound();
  }

  private makePlayer(
    id: string,
    name: string,
    number: number,
    team: 'home' | 'away',
    position: 'POR' | 'DEF' | 'MED' | 'DEL',
    x: number,
    z: number,
    facing: number,
  ): FieldPlayerState {
    return {
      id,
      name,
      number,
      team,
      roleIndex: 0,
      position,
      rating: 84,
      x,
      z,
      vx: 0,
      vz: 0,
      facing,
      homeX: x,
      homeZ: z,
      stamina: 100,
      speedStat: 86,
      shootStat: 87,
      passStat: 85,
      defStat: 80,
      dribbleStat: 88,
      stridePhase: 0,
      kickTimer: 0,
      tackleTimer: 0,
      tackleCooldown: 0,
      diveTimer: 0,
      diveDir: 0,
      stunTimer: 0,
      skinTone: '#d9b18e',
      hairColor: '#261d17',
      yellowCards: 0,
      redCard: false,
      animState: 'idle',
      headerTimer: 0,
      volleyTimer: 0,
      fallTimer: 0,
      protestTimer: 0,
      celebrateTimer: 0,
      celebrateStyle: 'fist',
      throwInTimer: 0,
      gkAction: 'none',
      gkRecoverTimer: 0,
      isSubbingOut: false,
      isSubbingIn: false,
    };
  }

  private setupDrillEntities(): void {
    const club = getClubById(this.clubId);
    const outfield = club.players.find((p) => p.position === 'DEL') ?? club.players[1] ?? club.players[0];
    const mid = club.players.find((p) => p.position === 'MED') ?? club.players[2] ?? outfield;
    const gk = club.players.find((p) => p.position === 'POR') ?? club.players[0];

    this.players = [];
    const goalZ = -PITCH_HALF_L;

    if (this.config.role === 'keeper') {
      const userGk = this.makePlayer('tr-gk', gk.name, gk.number, 'home', 'POR', 0, goalZ + 1.2, 0);
      userGk.skinTone = gk.skinTone;
      userGk.hairColor = gk.hairColor;
      const striker = this.makePlayer('tr-st', 'Rival DEL', 9, 'away', 'DEL', 0, goalZ + 17, Math.PI);
      this.players.push(userGk, striker);
      return;
    }

    const hero = this.makePlayer('tr-hero', outfield.name, outfield.number, 'home', outfield.position, 0, goalZ + 18, Math.PI);
    hero.skinTone = outfield.skinTone;
    hero.hairColor = outfield.hairColor;
    this.players.push(hero);

    if (this.config.id === 'passing') {
      const mate = this.makePlayer('tr-mate', mid.name, mid.number, 'home', 'MED', 10, goalZ + 22, -Math.PI / 2);
      mate.skinTone = mid.skinTone;
      mate.hairColor = mid.hairColor;
      this.players.push(mate);
    } else if (this.config.id === 'crossing') {
      const mate = this.makePlayer('tr-mate', mid.name, mid.number, 'home', 'DEL', 0, goalZ + 9.5, Math.PI);
      mate.skinTone = mid.skinTone;
      mate.hairColor = mid.hairColor;
      const enemyGk = this.makePlayer('tr-egk', 'Portero', 1, 'away', 'POR', 0, goalZ + 1.1, 0);
      this.players.push(mate, enemyGk);
    } else if (this.config.id === 'headers') {
      const crosser = this.makePlayer('tr-cross', mid.name, mid.number, 'home', 'MED', 22, goalZ + 10, -Math.PI / 2);
      crosser.skinTone = mid.skinTone;
      crosser.hairColor = mid.hairColor;
      const enemyGk = this.makePlayer('tr-egk', 'Portero', 1, 'away', 'POR', 0, goalZ + 1.1, 0);
      this.players.push(crosser, enemyGk);
    } else {
      const enemyGk = this.makePlayer('tr-egk', 'Portero', 1, 'away', 'POR', 0, goalZ + 1.1, 0);
      this.players.push(enemyGk);
      if (this.config.id === 'free_kicks') {
        for (let i = -1; i <= 1; i++) {
          this.players.push(this.makePlayer(`tr-wall-${i}`, 'Barrera', 4 + i, 'away', 'DEF', i * 0.95 - 0.8, goalZ + 15.5, 0));
        }
      }
    }
  }

  public restart(): void {
    this.score = 0;
    this.attempts = 0;
    this.streak = 0;
    this.timeLeft = this.config.durationSec;
    this.completed = false;
    this.feedback = null;
    this.shotCharge = 0;
    this.gateIndex = 0;
    this.resetRound();
  }

  private resetRound(): void {
    const goalZ = -PITCH_HALF_L;
    this.phase = 'ready';
    this.phaseTimer = 0;
    this.shotScored = false;
    this.shotCharge = 0;
    this.aiCrossTimer = 1.2;
    this.aiShotTimer = 1.3;
    this.markers = [];

    const hero = this.players[0];
    const gk = this.players.find((p) => p.id === 'tr-egk');
    if (gk) {
      gk.x = 0;
      gk.z = goalZ + 1.15;
      gk.vx = 0;
      gk.vz = 0;
      gk.diveTimer = 0;
      gk.animState = 'gk';
    }

    const setBall = (x: number, z: number, ownerId: string | null) => {
      this.ball.x = x;
      this.ball.y = BALL_RADIUS;
      this.ball.z = z;
      this.ball.vx = 0;
      this.ball.vy = 0;
      this.ball.vz = 0;
      this.ball.spinX = 0;
      this.ball.spinY = 0;
      this.ball.spinZ = 0;
      this.ball.ownerId = ownerId;
    };

    switch (this.config.id) {
      case 'shooting': {
        const lane = ((this.attempts % 3) - 1) * 7.5;
        hero.x = lane;
        hero.z = goalZ + 19.5;
        hero.facing = Math.PI;
        setBall(lane, goalZ + 18.6, hero.id);
        this.markers.push({ x: lane >= 0 ? -GOAL_HALF_W + 1.1 : GOAL_HALF_W - 1.1, y: 1.5, z: goalZ + 0.3, radius: 1.2, kind: 'target' });
        break;
      }
      case 'passing': {
        hero.x = -8;
        hero.z = goalZ + 26;
        hero.facing = Math.PI / 2;
        const mate = this.players.find((p) => p.id === 'tr-mate');
        const tx = ((this.attempts % 3) - 1) * 11 + (this.attempts % 2 === 0 ? 9 : -9);
        const tz = goalZ + 16 + (this.attempts % 3) * 4.5;
        if (mate) {
          mate.x = Math.max(-PITCH_HALF_W + 6, Math.min(PITCH_HALF_W - 6, tx));
          mate.z = tz;
          this.markers.push({ x: mate.x, y: 0.08, z: mate.z, radius: 2.3, kind: 'target' });
        }
        setBall(hero.x + 0.8, hero.z, hero.id);
        break;
      }
      case 'dribbling': {
        this.gateIndex = 0;
        hero.x = 0;
        hero.z = goalZ + 38;
        hero.facing = Math.PI;
        setBall(0, goalZ + 37.2, hero.id);
        const xs = [-5.5, 6, -6.5, 5.5, -4, 0];
        xs.forEach((gx, idx) => {
          this.markers.push({ x: gx, y: 0.08, z: goalZ + 31 - idx * 4.5, radius: 2.2, kind: idx === 0 ? 'gate' : 'zone' });
        });
        break;
      }
      case 'penalties': {
        hero.x = 0;
        hero.z = goalZ + 12.2;
        hero.facing = Math.PI;
        setBall(0, goalZ + 11.0, hero.id);
        this.markers.push({ x: GOAL_HALF_W - 1.1, y: 1.4, z: goalZ + 0.25, radius: 1.0, kind: 'target' });
        this.markers.push({ x: -GOAL_HALF_W + 1.1, y: 1.4, z: goalZ + 0.25, radius: 1.0, kind: 'target' });
        break;
      }
      case 'free_kicks': {
        const shift = ((this.attempts % 3) - 1) * 5.2;
        hero.x = shift;
        hero.z = goalZ + 25.0;
        hero.facing = Math.PI;
        setBall(shift, goalZ + 23.8, hero.id);
        const wallPlayers = this.players.filter((p) => p.id.startsWith('tr-wall-'));
        wallPlayers.forEach((wp, i) => {
          wp.x = shift * 0.65 + (i - 1) * 0.95;
          wp.z = goalZ + 15.2;
          wp.facing = 0;
        });
        this.markers.push({ x: shift > 0 ? -GOAL_HALF_W + 1.2 : GOAL_HALF_W - 1.2, y: 1.6, z: goalZ + 0.25, radius: 1.15, kind: 'target' });
        break;
      }
      case 'crossing': {
        const side = this.attempts % 2 === 0 ? 1 : -1;
        hero.x = side * 23;
        hero.z = goalZ + 20;
        hero.facing = Math.PI;
        setBall(hero.x, hero.z - 0.8, hero.id);
        const mate = this.players.find((p) => p.id === 'tr-mate');
        if (mate) {
          mate.x = -side * 2.5;
          mate.z = goalZ + 9.5;
        }
        this.markers.push({ x: 0, y: 0.08, z: goalZ + 9.5, radius: 4.5, kind: 'zone' });
        break;
      }
      case 'headers': {
        const side = this.attempts % 2 === 0 ? 1 : -1;
        hero.x = -side * 1.5;
        hero.z = goalZ + 9.2;
        hero.facing = Math.PI;
        const crosser = this.players.find((p) => p.id === 'tr-cross');
        if (crosser) {
          crosser.x = side * 22;
          crosser.z = goalZ + 10.5;
          setBall(crosser.x - side * 0.8, crosser.z, crosser.id);
        }
        this.markers.push({ x: 0, y: 0.08, z: goalZ + 8.5, radius: 2.6, kind: 'target' });
        break;
      }
      case 'goalkeeping': {
        hero.x = 0;
        hero.z = goalZ + 1.2;
        hero.facing = 0;
        const striker = this.players.find((p) => p.id === 'tr-st');
        if (striker) {
          const sx = ((this.attempts % 5) - 2) * 3.8;
          striker.x = sx;
          striker.z = goalZ + 15.5;
          striker.facing = Math.PI;
          setBall(sx, goalZ + 14.5, striker.id);
        }
        this.markers.push({ x: 0, y: 0.08, z: goalZ + 1.2, radius: 2.4, kind: 'zone' });
        break;
      }
    }
  }

  private addFeedback(text: string): void {
    this.feedback = text;
    this.feedbackTimer = 2.0;
  }

  private recordAttempt(points: number, msg: string, success: boolean): void {
    this.attempts += 1;
    if (success) {
      this.streak += 1;
      this.score += points + Math.min(100, (this.streak - 1) * 20);
    } else {
      this.streak = 0;
    }
    this.addFeedback(msg);
    this.phase = 'reset';
    this.phaseTimer = 1.15;

    if (this.attempts >= this.config.maxAttempts) {
      this.finishSession();
    }
  }

  private finishSession(): void {
    this.completed = true;
    const upd = updateBestScore(this.bestScores, this.config.id, this.score);
    this.bestScores = upd.scores;
    this.bestScore = upd.scores[this.config.id] ?? this.score;
    saveTrainingBestScores(this.bestScores);
  }

  public getHudState(): TrainingHudState {
    return {
      drillId: this.config.id,
      title: this.config.title,
      objective: this.config.objective,
      score: Math.round(this.score),
      targetScore: this.config.targetScore,
      attempts: this.attempts,
      maxAttempts: this.config.maxAttempts,
      streak: this.streak,
      timeLeft: Math.max(0, Math.ceil(this.timeLeft)),
      completed: this.completed,
      passed: this.score >= this.config.targetScore,
      bestScore: this.bestScore,
      feedback: this.feedback,
    };
  }

  public step(dt: number, input: PlayerInputState): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.simTime += safeDt;

    if (this.feedbackTimer > 0) {
      this.feedbackTimer -= safeDt;
      if (this.feedbackTimer <= 0) this.feedback = null;
    }
    if (this.keeperDiveCooldown > 0) this.keeperDiveCooldown -= safeDt;

    if (this.completed) return;

    this.timeLeft -= safeDt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.finishSession();
      return;
    }

    const hero = this.players[0];
    const goalZ = -PITCH_HALF_L;

    // Timers
    for (const p of this.players) {
      if (p.kickTimer > 0) p.kickTimer -= safeDt;
      if (p.headerTimer > 0) p.headerTimer -= safeDt;
      if (p.diveTimer > 0) p.diveTimer -= safeDt;
      if (p.tackleTimer > 0) p.tackleTimer -= safeDt;
    }

    // Hero movement
    const mx = input.moveX;
    const mz = input.moveZ;
    const mag = Math.hypot(mx, mz);
    if (Math.abs(mx) > 0.15) this.aimDirX = Math.max(-1, Math.min(1, mx));
    const canMoveHero =
      this.config.id !== 'penalties' &&
      this.config.id !== 'free_kicks';

    if (canMoveHero && mag > 0.08) {
      const speed = this.config.role === 'keeper' ? 6.4 : input.sprint ? 8.2 : 6.1;
      hero.vx = (mx / mag) * speed;
      hero.vz = (mz / mag) * speed;
      hero.x += hero.vx * safeDt;
      hero.z += hero.vz * safeDt;
      if (this.config.role === 'keeper') {
        hero.x = Math.max(-GOAL_HALF_W + 0.5, Math.min(GOAL_HALF_W - 0.5, hero.x));
        hero.z = Math.max(goalZ + 0.6, Math.min(goalZ + 4.5, hero.z));
      } else {
        hero.x = Math.max(-PITCH_HALF_W + 2, Math.min(PITCH_HALF_W - 2, hero.x));
        hero.z = Math.max(goalZ + 1.5, Math.min(PITCH_HALF_L - 4, hero.z));
      }
      hero.facing = this.config.role === 'keeper' ? 0 : Math.atan2(hero.vx, hero.vz);
      hero.stridePhase += safeDt * speed * 1.4;
      hero.animState = this.config.role === 'keeper' ? 'gk' : 'run';
    } else {
      hero.vx *= 0.8;
      hero.vz *= 0.8;
      hero.animState = this.config.role === 'keeper' ? 'gk' : 'idle';
    }

    // Keeper dive input
    if (this.config.role === 'keeper' && input.tacklePressed && this.keeperDiveCooldown <= 0) {
      hero.diveTimer = 0.58;
      hero.diveDir = Math.abs(mx) > 0.15 ? Math.sign(mx) : this.ball.vx >= 0 ? 1 : -1;
      hero.animState = 'gk';
      hero.gkAction = 'dive_side';
      hero.x = Math.max(-GOAL_HALF_W + 0.4, Math.min(GOAL_HALF_W - 0.4, hero.x + hero.diveDir * 2.1));
      this.keeperDiveCooldown = 0.85;
    }

    // Keep ball glued to owner
    if (this.ball.ownerId) {
      const owner = this.players.find((p) => p.id === this.ball.ownerId);
      if (owner) {
        this.ball.x = owner.x + Math.sin(owner.facing) * 0.72;
        this.ball.z = owner.z + Math.cos(owner.facing) * 0.72;
        this.ball.y = BALL_RADIUS;
      }
    }

    // Phase resets
    if (this.phase === 'reset') {
      this.phaseTimer -= safeDt;
      if (this.phaseTimer <= 0 && !this.completed) {
        this.resetRound();
      }
      stepBallPhysics(this.ball, safeDt, false);
      return;
    }

    // AI actions for Headers & Goalkeeping
    if (this.config.id === 'headers' && this.phase === 'ready') {
      this.aiCrossTimer -= safeDt;
      if (this.aiCrossTimer <= 0) {
        const crosser = this.players.find((p) => p.id === 'tr-cross');
        if (crosser) {
          crosser.kickTimer = 0.35;
          crosser.animState = 'kick';
          this.ball.ownerId = null;
          const dx = hero.x - this.ball.x;
          const dz = hero.z - this.ball.z;
          this.ball.vx = dx * 0.85;
          this.ball.vz = dz * 0.85;
          this.ball.vy = 8.4;
          this.phase = 'flight';
        }
      }
    }

    if (this.config.id === 'goalkeeping' && this.phase === 'ready') {
      this.aiShotTimer -= safeDt;
      if (this.aiShotTimer <= 0) {
        const striker = this.players.find((p) => p.id === 'tr-st');
        if (striker) {
          striker.kickTimer = 0.35;
          striker.animState = 'kick';
          this.ball.ownerId = null;
          const corner = ((this.attempts % 3) - 1) * (GOAL_HALF_W - 1.15) + Math.sin(this.attempts * 2.1) * 0.5;
          const dx = corner - this.ball.x;
          const dz = goalZ - this.ball.z;
          const len = Math.max(1, Math.hypot(dx, dz));
          const speed = 19.5 + (this.attempts % 3) * 2.4;
          this.ball.vx = (dx / len) * speed;
          this.ball.vz = (dz / len) * speed;
          this.ball.vy = 2.6 + (this.attempts % 2) * 2.1;
          this.phase = 'flight';
        }
      }
    }

    // Dribbling gate progression
    if (this.config.id === 'dribbling' && this.phase === 'ready') {
      const current = this.markers[this.gateIndex];
      if (current && current.kind === 'gate') {
        const dist = Math.hypot(hero.x - current.x, hero.z - current.z);
        if (dist <= current.radius) {
          current.kind = 'cleared';
          this.score += 100;
          this.streak += 1;
          this.gateIndex += 1;
          this.addFeedback(`¡Portal ${this.gateIndex}/6 superado!`);
          if (this.gateIndex < this.markers.length) {
            this.markers[this.gateIndex].kind = 'gate';
          } else {
            this.addFeedback('¡Ahora define al arco!');
          }
        }
      }
    }

    // Charge shooting
    if (input.shootHeld && this.config.role === 'attacker') {
      this.shotCharge = Math.min(1, this.shotCharge + safeDt * 1.45);
    }

    // Kick triggers
    const releaseShoot = input.shootReleasedPower > 0.08;
    const pressPass = input.passPressed || input.throughPressed;
    const pressCross = Boolean(input.crossPressed) || pressPass;

    if (this.phase === 'ready' && this.config.role === 'attacker' && this.ball.ownerId === hero.id) {
      if (this.config.id === 'passing' && pressPass) {
        const mate = this.players.find((p) => p.id === 'tr-mate');
        if (mate) {
          hero.kickTimer = 0.32;
          hero.animState = 'kick';
          this.ball.ownerId = null;
          const dx = mate.x - this.ball.x + mx * 2.4;
          const dz = mate.z - this.ball.z + mz * 2.0;
          const d = Math.max(1, Math.hypot(dx, dz));
          const spd = Math.min(22, Math.max(12, d * 1.15));
          this.ball.vx = (dx / d) * spd;
          this.ball.vz = (dz / d) * spd;
          this.ball.vy = input.throughPressed ? 3.2 : 0.6;
          this.phase = 'flight';
          this.shotCharge = 0;
        }
      } else if (this.config.id === 'crossing' && pressCross) {
        hero.kickTimer = 0.36;
        hero.animState = 'kick';
        this.ball.ownerId = null;
        const dx = 0 - this.ball.x;
        const dz = goalZ + 9.5 - this.ball.z;
        const d = Math.max(1, Math.hypot(dx, dz));
        this.ball.vx = (dx / d) * 16.5;
        this.ball.vz = (dz / d) * 16.5;
        this.ball.vy = 7.4;
        this.ball.spinY = -hero.x * 0.14;
        this.phase = 'flight';
        this.shotCharge = 0;
      } else if (
        (this.config.id === 'shooting' ||
          this.config.id === 'penalties' ||
          this.config.id === 'free_kicks' ||
          this.config.id === 'dribbling') &&
        releaseShoot
      ) {
        const pwr = Math.max(0.35, Math.min(1, input.shootReleasedPower));
        hero.kickTimer = 0.38;
        hero.animState = 'kick';
        this.ball.ownerId = null;
        const aimX = Math.max(-GOAL_HALF_W + 0.5, Math.min(GOAL_HALF_W - 0.5, (Math.abs(mx) > 0.1 ? mx : this.aimDirX) * (GOAL_HALF_W - 0.7)));
        const dx = aimX - this.ball.x;
        const dz = goalZ - this.ball.z;
        const d = Math.max(1, Math.hypot(dx, dz));
        const speed = 18 + pwr * 12;
        this.ball.vx = (dx / d) * speed;
        this.ball.vz = (dz / d) * speed;
        this.ball.vy = this.config.id === 'free_kicks' ? 5.6 + pwr * 2.2 : 2.1 + pwr * 3.6;
        this.ball.spinY = input.curve * 6.5;
        this.phase = 'flight';
        this.shotCharge = 0;
      }
    }

    // Header strike in flight
    if (this.config.id === 'headers' && this.phase === 'flight' && !this.shotScored) {
      const dist = Math.hypot(hero.x - this.ball.x, hero.z - this.ball.z);
      if ((releaseShoot || input.shootHeld) && dist < 2.6 && this.ball.y > 0.8 && this.ball.y < 3.4) {
        hero.headerTimer = 0.45;
        hero.animState = 'header';
        this.shotScored = true;
        const aimX = Math.max(-GOAL_HALF_W + 0.7, Math.min(GOAL_HALF_W - 0.7, mx * (GOAL_HALF_W - 0.8)));
        const dx = aimX - this.ball.x;
        const dz = goalZ - this.ball.z;
        const d = Math.max(1, Math.hypot(dx, dz));
        this.ball.vx = (dx / d) * 19.5;
        this.ball.vz = (dz / d) * 19.5;
        this.ball.vy = 1.4;
      }
    }

    // Enemy goalkeeper reaction
    const enemyGk = this.players.find((p) => p.id === 'tr-egk');
    if (enemyGk && this.phase === 'flight') {
      const targetX = Math.max(-GOAL_HALF_W + 0.7, Math.min(GOAL_HALF_W - 0.7, this.ball.x));
      const diff = targetX - enemyGk.x;
      const gkSpeed = this.config.id === 'penalties' ? 5.4 : 4.9;
      enemyGk.x += Math.max(-gkSpeed * safeDt, Math.min(gkSpeed * safeDt, diff * 2.5 * safeDt));
      enemyGk.animState = 'gk';
      const distToBall = Math.hypot(enemyGk.x - this.ball.x, enemyGk.z - this.ball.z);
      if (distToBall < 1.15 && this.ball.y < GOAL_HEIGHT + 0.2 && this.ball.vz < -2) {
        this.ball.vz = Math.abs(this.ball.vz) * 0.45 + 3;
        this.ball.vx += (Math.random() - 0.5) * 6;
        enemyGk.diveTimer = 0.45;
        this.recordAttempt(0, '¡Atajada del portero!', false);
        return;
      }
    }

    // Free-kick wall block
    if (this.config.id === 'free_kicks' && this.phase === 'flight') {
      for (const wp of this.players) {
        if (!wp.id.startsWith('tr-wall-')) continue;
        if (Math.hypot(wp.x - this.ball.x, wp.z - this.ball.z) < 0.75 && this.ball.y < 2.15) {
          this.ball.vz = Math.abs(this.ball.vz) * 0.35;
          this.recordAttempt(0, 'Bloqueado por la barrera.', false);
          return;
        }
      }
    }

    // User goalkeeper save check
    if (this.config.role === 'keeper' && this.phase === 'flight') {
      const reach = hero.diveTimer > 0 ? 1.85 : 1.05;
      const dist = Math.hypot(hero.x - this.ball.x, hero.z - this.ball.z);
      if (dist < reach && this.ball.y < 2.65 && this.ball.vz < -2) {
        this.ball.vz = Math.abs(this.ball.vz) * 0.5 + 4;
        this.ball.vx += (hero.diveDir || 1) * 6;
        this.recordAttempt(100, '¡ATAJADÓN! Gran parada.', true);
        return;
      }
    }

    // Step physics
    if (!this.ball.ownerId) {
      stepBallPhysics(this.ball, safeDt, false);
    }

    // Check outcomes when ball in flight
    if (this.phase !== 'flight') return;

    if (this.config.id === 'passing') {
      const mate = this.players.find((p) => p.id === 'tr-mate');
      if (mate && Math.hypot(mate.x - this.ball.x, mate.z - this.ball.z) < 2.4) {
        this.recordAttempt(100, '¡Pase milimétrico!', true);
        return;
      }
      if (Math.hypot(this.ball.vx, this.ball.vz) < 1.2 || Math.abs(this.ball.x) > PITCH_HALF_W || Math.abs(this.ball.z) > PITCH_HALF_L) {
        this.recordAttempt(0, 'Pase impreciso, intenta otra vez.', false);
      }
      return;
    }

    if (this.config.id === 'crossing') {
      const distToZone = Math.hypot(this.ball.x, this.ball.z - (goalZ + 9.5));
      if (distToZone < 4.5 && this.ball.y < 2.8 && this.ball.y > 0.15) {
        this.recordAttempt(100, '¡Gran centro al corazón del área!', true);
        return;
      }
      if (this.ball.z < goalZ - 1 || Math.abs(this.ball.x) > PITCH_HALF_W || Math.hypot(this.ball.vx, this.ball.vz) < 1.0) {
        this.recordAttempt(0, 'El centro pasó de largo.', false);
      }
      return;
    }

    // Goal-based drills
    if (this.ball.z < goalZ + 0.15) {
      const insidePosts = Math.abs(this.ball.x) < GOAL_HALF_W - 0.1 && this.ball.y < GOAL_HEIGHT;
      if (this.config.role === 'keeper') {
        this.recordAttempt(0, insidePosts ? 'Gol rival, sigue atento.' : '¡Balón fuera! Buena colocación.', !insidePosts);
      } else if (insidePosts) {
        const pts = this.config.id === 'free_kicks' ? 150 : 100;
        this.recordAttempt(pts, '¡GOLAZO! Objetivo completado.', true);
      } else {
        this.recordAttempt(0, 'Fuera del arco, ajusta la mira.', false);
      }
      return;
    }

    if (Math.hypot(this.ball.vx, this.ball.vz) < 0.9 && this.ball.y < 0.35) {
      this.recordAttempt(0, 'El balón se detuvo antes del arco.', false);
    }
  }
}
