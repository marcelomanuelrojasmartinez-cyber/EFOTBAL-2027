import { getClubById } from '../data/clubs';
import { getKickoffAnchor } from './formations';
import { computePlayerMatchRating, createEmptyPlayerPerf } from './playerHistory';
import { createInitialWeather, getWeatherModifiers, stepDynamicWeather } from './weather';
import {
  BALL_RADIUS,
  checkGoalInside,
  computeCrossVector,
  computeKickVector,
  computePassVector,
  computeShotVector,
  getPassLaneClearance,
  GOAL_HALF_W,
  GOAL_HEIGHT,
  PITCH_HALF_L,
  PITCH_HALF_W,
  predictBallGoalCrossing,
  resolveBallBodyCollision,
  resolvePlayerCollisions,
  shortestAngleDelta,
  stepBallPhysics,
} from './physics';
import type {
  BallState,
  BenchPlayerState,
  CelebrateStyle,
  Club,
  Difficulty,
  EntranceStage,
  EntranceState,
  FieldPlayerState,
  FormationId,
  FourthOfficialBoard,
  FoulKind,
  FoulSeverity,
  InjuryAlertState,
  MatchEventItem,
  MatchStats,
  MatchStatus,
  NetMatchSnapshot,
  PenaltyKickResult,
  PenaltyShootoutState,
  PlayerCard,
  PlayerInputState,
  PlayerMatchPerformance,
  RefereeCardEvent,
  RefereePhase,
  RefereeState,
  ReplayAngle,
  ReplayFrame,
  ReplayKind,
  SetPieceKind,
  SetPieceState,
  SubstitutionAnimState,
  TeamTactic,
  VarReviewState,
  WeatherCondition,
  WeatherState,
} from './types';

export interface SimSoundEvent {
  type: 'kick' | 'whistle' | 'goal' | 'post' | 'bounce' | 'save' | 'card' | 'sub_board' | 'cheer' | 'boo' | 'tackle';
  power?: number;
}

export interface MatchSimulationOptions {
  homeClubId: string;
  awayClubId: string;
  homeFormation: FormationId;
  awayFormation: FormationId;
  homeSquadOverride?: PlayerCard[];
  awaySquadOverride?: PlayerCard[];
  durationMinutes: number;
  difficulty: Difficulty;
  demoMode?: boolean;
  onlineMode?: boolean;
  weather?: WeatherCondition;
  importance?: 'friendly' | 'league' | 'knockout' | 'final';
}

export const EMPTY_INPUT: PlayerInputState = {
  moveX: 0,
  moveZ: 0,
  sprint: false,
  shootHeld: false,
  shootReleasedPower: 0,
  passPressed: false,
  throughPressed: false,
  tacklePressed: false,
  switchPressed: false,
  curve: 0,
  crossPressed: false,
  placement: false,
};

export type ShotFeasibility = 'unreachable' | 'reasonable' | 'easy';

/**
 * Classifies whether a shot headed toward the goal mouth is realistically
 * saveable, easy to claim, or virtually unreachable for the goalkeeper.
 */
export function classifyShotFeasibility(
  distFromGk: number,
  shotSpeed: number,
  ballHeight: number,
  timeToGoal: number,
): ShotFeasibility {
  if (ballHeight > GOAL_HEIGHT + 0.55) return 'unreachable';
  if (timeToGoal < 0.14 && distFromGk > 1.75) return 'unreachable';
  if (distFromGk > 3.65 && shotSpeed > 23) return 'unreachable';
  if (distFromGk > 4.45) return 'unreachable';
  if (distFromGk < 1.1 && shotSpeed < 16 && ballHeight < 1.95) return 'easy';
  if (shotSpeed < 11.5 && distFromGk < 2.15) return 'easy';
  return 'reasonable';
}

/**
 * 70/30 goalkeeper save engine. On reasonable save opportunities, the base
 * save rate is centered squarely at 70% (0.70) and softly modulated by GK
 * rating, stamina, and angle distance so it never forces impossible saves
 * or absurd blunders.
 */
export function evaluateGoalkeeperSaveChance(
  feasibility: ShotFeasibility,
  gkDefStat: number,
  gkStamina: number,
  distFromGk: number,
  baseSaveRate = 0.70,
): number {
  if (feasibility === 'unreachable') return 0.0;
  if (feasibility === 'easy') {
    const fatigueDrop = Math.max(0, (45 - gkStamina) / 45) * 0.08;
    return Math.max(0.86, Math.min(0.97, 0.94 - fatigueDrop));
  }
  const ratingMod = ((gkDefStat - 80) / 100) * 0.14;
  const staminaMod = ((gkStamina - 70) / 100) * 0.06;
  const distMod = -Math.max(0, distFromGk - 1.5) * 0.035;
  return Math.max(0.42, Math.min(0.88, baseSaveRate + ratingMod + staminaMod + distMod));
}

export interface DifficultyProfile {
  speedScale: number;
  decisionCooldown: number;
  shootJitter: number;
  passErrorChance: number;
  pressAggression: number;
  secondaryPressRadius: number;
  tackleChance: number;
  longShotRange: number;
  attackingShotBonus: number;
  longShotChance: number;
  counterUrgency: number;
  crossChance: number;
  throughPassChance: number;
  gkBaseSaveOffset: number;
  gkReactionScale: number;
  setPieceSpread: number;
  finesseChance: number;
}

const DIFFICULTY_PROFILES: Record<Difficulty, DifficultyProfile> = {
  easy: {
    speedScale: 0.72,
    decisionCooldown: 0.78,
    shootJitter: 0.34,
    passErrorChance: 0.24,
    pressAggression: 0.55,
    secondaryPressRadius: 8.0,
    tackleChance: 0.018,
    longShotRange: 21.5,
    attackingShotBonus: 2.0,
    longShotChance: 0.16,
    counterUrgency: 0.35,
    crossChance: 0.18,
    throughPassChance: 0.16,
    gkBaseSaveOffset: -0.14,
    gkReactionScale: 0.76,
    setPieceSpread: 0.62,
    finesseChance: 0.22,
  },
  amateur: {
    speedScale: 0.86,
    decisionCooldown: 0.52,
    shootJitter: 0.21,
    passErrorChance: 0.12,
    pressAggression: 0.78,
    secondaryPressRadius: 11.5,
    tackleChance: 0.032,
    longShotRange: 25.0,
    attackingShotBonus: 3.0,
    longShotChance: 0.30,
    counterUrgency: 0.60,
    crossChance: 0.28,
    throughPassChance: 0.28,
    gkBaseSaveOffset: -0.05,
    gkReactionScale: 0.90,
    setPieceSpread: 0.44,
    finesseChance: 0.38,
  },
  pro: {
    speedScale: 1.01,
    decisionCooldown: 0.28,
    shootJitter: 0.095,
    passErrorChance: 0.0,
    pressAggression: 1.08,
    secondaryPressRadius: 16.5,
    tackleChance: 0.054,
    longShotRange: 28.5,
    attackingShotBonus: 4.5,
    longShotChance: 0.52,
    counterUrgency: 0.92,
    crossChance: 0.40,
    throughPassChance: 0.46,
    gkBaseSaveOffset: 0.03,
    gkReactionScale: 1.06,
    setPieceSpread: 0.24,
    finesseChance: 0.56,
  },
  legend: {
    speedScale: 1.08,
    decisionCooldown: 0.18,
    shootJitter: 0.048,
    passErrorChance: 0.0,
    pressAggression: 1.24,
    secondaryPressRadius: 19.5,
    tackleChance: 0.068,
    longShotRange: 31.0,
    attackingShotBonus: 5.0,
    longShotChance: 0.66,
    counterUrgency: 1.0,
    crossChance: 0.48,
    throughPassChance: 0.58,
    gkBaseSaveOffset: 0.08,
    gkReactionScale: 1.16,
    setPieceSpread: 0.14,
    finesseChance: 0.68,
  },
};

const HOME_TEAMMATE_PROFILE: DifficultyProfile = {
  speedScale: 0.98,
  decisionCooldown: 0.34,
  shootJitter: 0.14,
  passErrorChance: 0.0,
  pressAggression: 0.92,
  secondaryPressRadius: 13.0,
  tackleChance: 0.042,
  longShotRange: 26.0,
  attackingShotBonus: 3.5,
  longShotChance: 0.40,
  counterUrgency: 0.78,
  crossChance: 0.34,
  throughPassChance: 0.36,
  gkBaseSaveOffset: 0.0,
  gkReactionScale: 1.0,
  setPieceSpread: 0.30,
  finesseChance: 0.46,
};

export function getDifficultyProfile(difficulty: Difficulty): DifficultyProfile {
  return DIFFICULTY_PROFILES[difficulty];
}

/**
 * Evaluates whether a penalty shootout has a winner under the exact 5-kick
 * series + sudden-death 2-goal-difference rule:
 * - During the first 5 kicks, a team only wins early if trailing team cannot
 *   mathematically catch up AND lead is at least 2 goals.
 * - From kick 5 onward (e.g. 4-4 -> 5-4), never end mid-round: wait for the
 *   other team's kick and require a 2-goal difference after equal rounds
 *   (safety cap at 20 rounds avoids infinite loops).
 */
export function evaluateShootoutWinner(
  homeShots: PenaltyKickResult[],
  awayShots: PenaltyKickResult[],
): 'home' | 'away' | null {
  const homeTaken = homeShots.length;
  const awayTaken = awayShots.length;
  const homeGoals = homeShots.filter((r) => r === 'goal').length;
  const awayGoals = awayShots.filter((r) => r === 'goal').length;
  const diff = homeGoals - awayGoals;
  const absDiff = Math.abs(diff);

  if (homeTaken === awayTaken) {
    if (homeTaken < 5) {
      const rem = 5 - homeTaken;
      if (absDiff > rem && absDiff >= 2) {
        return diff > 0 ? 'home' : 'away';
      }
      return null;
    }
    if (absDiff >= 2) {
      return diff > 0 ? 'home' : 'away';
    }
    if (homeTaken >= 20 && diff !== 0) {
      return diff > 0 ? 'home' : 'away';
    }
    return null;
  }

  // Mid-round: only end early inside the first 5 if mathematically impossible to tie and lead >= 2
  const maxTaken = Math.max(homeTaken, awayTaken);
  if (maxTaken <= 5 && absDiff >= 2) {
    const trailingIsHome = diff < 0;
    const trailingRem = 5 - (trailingIsHome ? homeTaken : awayTaken);
    if (absDiff > trailingRem) {
      return diff > 0 ? 'home' : 'away';
    }
  }
  return null;
}

interface PendingPassState {
  team: 'home' | 'away';
  passerId: string;
  targetId: string | null;
  isThrough: boolean;
  startedAt: number;
}

interface OffsideSnapshot {
  team: 'home' | 'away';
  passerId: string;
  ballZ: number;
  defenderLineZ: number;
  offsidePlayerIds: Set<string>;
  active: boolean;
  expiresAt: number;
}

interface AdvantageState {
  beneficiary: 'home' | 'away';
  foulerId: string;
  foulerTeam: 'home' | 'away';
  spotX: number;
  spotZ: number;
  isPenalty: boolean;
  timer: number;
  severity: FoulSeverity;
  foulKind: FoulKind;
}

export interface RefereeCallState {
  foulerId: string;
  victimTeam: 'home' | 'away';
  spotX: number;
  spotZ: number;
  isPenalty: boolean;
  foulKind: FoulKind;
  severity: FoulSeverity;
  cardOutcome: 'none' | 'yellow' | 'red';
  isDoubleYellow: boolean;
  fromAdvantage: boolean;
  phase: Exclude<RefereePhase, 'none'>;
  phaseTimer: number;
  cardApplied: boolean;
}

export const FOUL_LABELS: Record<FoulKind, string> = {
  illegal_tackle: 'Entrada ilegal',
  push: 'Empujón',
  trip: 'Zancadilla',
  grab: 'Agarrón',
  hit: 'Golpe / infracción',
  from_behind: 'Entrada por detrás',
};

/**
 * Classifies player contact into either a clean/legal play (null) or one of the
 * 6 realistic foul kinds with severity derived from angle, speed, ball touch,
 * last-man status, and box proximity.
 */
export function classifyFoulEvent(params: {
  isTackle: boolean;
  fromBehind: boolean;
  impactSpeed: number;
  distToBall: number;
  hitDist: number;
  isLastMan: boolean;
  inPenaltyBox: boolean;
  rand?: number;
}): { kind: FoulKind; severity: FoulSeverity } | null {
  const { isTackle, fromBehind, impactSpeed, distToBall, hitDist, isLastMan, inPenaltyBox } = params;
  const r = params.rand ?? Math.random();

  // Normal legal shoulder-to-shoulder or clean ball-first contact -> play on!
  if (!isTackle) {
    if (impactSpeed < 3.6 && !fromBehind) return null;
    if (distToBall < 0.62 && impactSpeed < 5.4 && !fromBehind) return null;
    if (hitDist > 1.08) return null;
  } else {
    // Clean tackle touching ball clearly before player with low speed is legal
    if (distToBall < 0.56 && !fromBehind && impactSpeed < 6.8 && r < 0.68) return null;
    if (hitDist > 1.25) return null;
  }

  let kind: FoulKind;
  if (fromBehind && (isTackle || impactSpeed >= 4.8)) {
    kind = 'from_behind';
  } else if (isTackle && distToBall >= 0.78) {
    kind = 'trip';
  } else if (isTackle) {
    kind = 'illegal_tackle';
  } else if (impactSpeed >= 7.2) {
    kind = 'hit';
  } else if (impactSpeed >= 4.8) {
    kind = 'push';
  } else {
    kind = 'grab';
  }

  let severity: FoulSeverity;
  if (
    (kind === 'from_behind' && (impactSpeed >= 6.8 || isLastMan)) ||
    (isLastMan && (kind === 'trip' || kind === 'illegal_tackle' || kind === 'hit')) ||
    (impactSpeed >= 8.6 && (kind === 'illegal_tackle' || kind === 'hit'))
  ) {
    severity = 'grave';
  } else if (
    kind === 'illegal_tackle' ||
    kind === 'trip' ||
    kind === 'from_behind' ||
    kind === 'hit' ||
    (inPenaltyBox && kind === 'push') ||
    (kind === 'push' && impactSpeed >= 5.6)
  ) {
    severity = 'normal';
  } else {
    severity = 'light';
  }

  return { kind, severity };
}

/**
 * Resolves card outcome from foul severity & current yellows:
 * - light: foul without card ('none')
 * - normal: 80% yellow card, 20% foul without card
 * - grave: 20% direct red card, 80% yellow card
 * A second yellow always escalates to a red card (expulsion).
 */
export function resolveCardFromSeverity(
  severity: FoulSeverity,
  currentYellowCards: number,
  rand = Math.random(),
): { color: 'none' | 'yellow' | 'red'; isDoubleYellow: boolean } {
  if (severity === 'light') {
    return { color: 'none', isDoubleYellow: false };
  }
  if (severity === 'normal') {
    if (rand < 0.80) {
      return currentYellowCards + 1 >= 2
        ? { color: 'red', isDoubleYellow: true }
        : { color: 'yellow', isDoubleYellow: false };
    }
    return { color: 'none', isDoubleYellow: false };
  }
  // Grave foul: 20% direct red, 80% yellow (which becomes red if 2nd yellow)
  if (rand < 0.20) {
    return { color: 'red', isDoubleYellow: false };
  }
  return currentYellowCards + 1 >= 2
    ? { color: 'red', isDoubleYellow: true }
    : { color: 'yellow', isDoubleYellow: false };
}

const MAX_SUBS = 5;
const REPLAY_BUFFER_MAX = 86;

export class MatchSimulation {
  public homeClub: Club;
  public awayClub: Club;
  public homeFormation: FormationId;
  public awayFormation: FormationId;
  public homeTactic: TeamTactic = 'balanced';
  public awayTactic: TeamTactic = 'balanced';
  public manualHomeTactic: TeamTactic | null = null;
  public difficulty: Difficulty;
  public demoMode: boolean;
  public onlineMode: boolean;
  public durationSeconds: number;
  public status: MatchStatus = 'entrance';
  public players: FieldPlayerState[] = [];
  public ball: BallState;
  public referee: RefereeState = { x: -4, z: 0, facing: 0, stridePhase: 0, armRaised: false, cardColor: null, cardTimer: 0 };
  public homeScore = 0;
  public awayScore = 0;
  public elapsedSimSeconds = 0;
  public half: 1 | 2 = 1;
  public addedTime = 1;
  public stoppageAccumSec = 0;
  public showAddedTimeBadge = false;
  public addedTimeAnnouncedHalf1 = false;
  public addedTimeAnnouncedHalf2 = false;
  public phaseTimer = 2.0;
  public kickoffTeam: 'home' | 'away' = 'home';
  public homeActiveIdx = 9;
  public awayActiveIdx = 20;
  public shotCharge = 0;
  public curveValue = 0;
  public tickCount = 0;
  public events: MatchEventItem[] = [];
  public timeline: MatchEventItem[] = [];
  public lastEvent: MatchEventItem | null = null;
  private lastShotOrigin: { kind: 'penalty' | 'free_kick'; team: 'home' | 'away'; expiresAt: number } | null = null;
  public bannerText: string | null = null;
  public bannerSubtext: string | null = null;
  public scorerName: string | null = null;
  public scorerId: string | null = null;
  public scorerTeam: 'home' | 'away' | null = null;
  private pendingGoalVarCheck: {
    kind: 'goal';
    team: 'home' | 'away';
    playerName: string;
    reason: string;
    overturnPlanned: boolean;
    goalKind: 'open' | 'penalty' | 'free_kick';
    resumeStatus: MatchStatus;
  } | null = null;
  public hitstopTimer = 0;
  public shakeTrauma = 0;
  public crowdIntensity = 0.2;
  public setPiece: SetPieceState | null = null;
  public advantage: AdvantageState | null = null;
  public refereeCard: RefereeCardEvent | null = null;
  public refereeCardBannerTimer = 0;
  public refereeCall: RefereeCallState | null = null;
  public fourthOfficialBoard: FourthOfficialBoard | null = null;
  public substitutionAnim: SubstitutionAnimState | null = null;
  public homeBench: BenchPlayerState[] = [];
  public awayBench: BenchPlayerState[] = [];
  public homeSubsUsed = 0;
  public awaySubsUsed = 0;
  public replayBuffer: ReplayFrame[] = [];
  public replayFrames: ReplayFrame[] = [];
  public replayPlayIdx = 0;
  public replayAngle: ReplayAngle = 'aerial';
  public replayKind: ReplayKind = 'goal';
  private saveReplayCooldown = 0;
  public weather: WeatherState = createInitialWeather('clear');
  public matchImportance: 'friendly' | 'league' | 'knockout' | 'final' = 'friendly';
  public varReview: VarReviewState | null = null;
  public injuryAlert: InjuryAlertState | null = null;
  public entranceState: EntranceState | null = null;
  private lastCelebrateIdx = -1;
  private playerPerfMap = new Map<string, PlayerMatchPerformance>();
  private lastPassInfo: { passerId: string; team: 'home' | 'away'; expiresAt: number } | null = null;
  public stats: MatchStats = this.createEmptyStats();
  public pendingSounds: SimSoundEvent[] = [];
  /** Configurable initial baseline save rate (70/30 default). */
  public gkBaseSaveRate = 0.70;
  public kickoffWaiting = false;
  public lastHalfPossessionTeam: 'home' | 'away' = 'home';
  public penaltyShootout: PenaltyShootoutState | null = null;
  public shootoutSummary: string | null = null;
  public homePressing = false;

  public isRivalPassInFlight(forTeam: 'home' | 'away' = 'home'): boolean {
    if (this.ball.ownerId || !this.pendingPass) return false;
    if (this.pendingPass.team === forTeam) return false;
    const elapsed = this.elapsedSimSeconds - this.pendingPass.startedAt;
    return elapsed >= 0 && elapsed < 2.2;
  }

  public canTeamPress(forTeam: 'home' | 'away' = 'home'): boolean {
    if (this.status !== 'playing') return false;
    if (this.ball.ownerId) return !this.ball.ownerId.startsWith(forTeam);
    return this.isRivalPassInFlight(forTeam);
  }

  private aiDecisionCooldown = 0;
  private homeAiCooldown = 0;
  private awayAiCooldown = 0;
  private homeCounterTimer = 0;
  private awayCounterTimer = 0;
  private reboundActiveUntil = -1;
  private outCooldown = 0;
  private stealCooldown = 0;
  private foulCooldown = 0;
  private eventSeq = 0;
  private replaySampleAccum = 0;
  private lastPassOffside: OffsideSnapshot | null = null;
  private activeShotId = 0;
  private gkResolvedShotId = -1;
  private activeShotTeam: 'home' | 'away' | null = null;
  private lastKickTimestamp = -99;
  private pendingPass: PendingPassState | null = null;
  private prevStatusBeforePause: MatchStatus = 'playing';
  private gkHoldTimers: Record<string, number> = {};
  private aiBrains: Record<
    string,
    {
      nextThinkAt: number;
      perceivedBallX: number;
      perceivedBallZ: number;
      perceivedOwnerX: number;
      perceivedOwnerZ: number;
      perceivedOwnerVx: number;
      perceivedOwnerVz: number;
      wanderPhase: number;
      wanderSpeed: number;
      driftX: number;
      driftZ: number;
      cachedTx: number;
      cachedTz: number;
      strideMult: number;
      accelMult: number;
      thinkInterval: number;
      reactionLag: number;
      uncertaintyX: number;
      uncertaintyZ: number;
      hasInitialized: boolean;
    }
  > = {};
  private shootoutPendingDive: { x: number; y: number } | null = null;
  private shootoutFlightStart: { x: number; y: number; z: number } = { x: 0, y: BALL_RADIUS, z: 0 };
  private shootoutFlightTarget: { x: number; y: number; z: number } = { x: 0, y: 1, z: 0 };
  private shootoutSaved = false;

  constructor(opts: MatchSimulationOptions) {
    this.homeClub = getClubById(opts.homeClubId);
    this.awayClub = getClubById(opts.awayClubId);
    this.homeFormation = opts.homeFormation;
    this.awayFormation = opts.awayFormation;
    this.difficulty = opts.difficulty;
    this.demoMode = Boolean(opts.demoMode);
    this.onlineMode = Boolean(opts.onlineMode);
    this.durationSeconds = Math.max(60, opts.durationMinutes * 60);
    this.ball = this.createCenterBall();
    const homeSource = opts.homeSquadOverride && opts.homeSquadOverride.length >= 11 ? opts.homeSquadOverride : this.homeClub.players;
    const awaySource = opts.awaySquadOverride && opts.awaySquadOverride.length >= 11 ? opts.awaySquadOverride : this.awayClub.players;
    this.players = [
      ...this.buildTeamPlayers('home', this.homeClub, homeSource, this.homeFormation),
      ...this.buildTeamPlayers('away', this.awayClub, awaySource, this.awayFormation),
    ];
    this.homeBench = homeSource.slice(11).map((card, i) => ({
      card,
      warmingUp: i === 0,
      warmUpLevel: i === 0 ? 0.35 : 0,
      used: false,
    }));
    this.awayBench = awaySource.slice(11).map((card, i) => ({
      card,
      warmingUp: i === 0,
      warmUpLevel: i === 0 ? 0.3 : 0,
      used: false,
    }));

    this.weather = createInitialWeather(opts.weather ?? (this.demoMode ? 'clear' : undefined));
    this.matchImportance = opts.importance ?? 'friendly';
    for (const p of this.players) {
      const clubId = p.team === 'home' ? this.homeClub.id : this.awayClub.id;
      this.playerPerfMap.set(p.id, createEmptyPlayerPerf(p, clubId));
    }

    if (this.demoMode) {
      this.resetKickoffPositions('home', true);
      this.status = 'playing';
      this.phaseTimer = 0;
      this.entranceState = null;
    } else {
      const isMajor = this.matchImportance === 'knockout' || this.matchImportance === 'final';
      const totalDur = isMajor ? 8.5 : 3.2;
      const homeCapt = this.players.find((p) => p.team === 'home' && p.roleIndex === 1)?.name ?? this.players[0]?.name ?? 'Capitán';
      const awayCapt = this.players.find((p) => p.team === 'away' && p.roleIndex === 1)?.name ?? this.players[11]?.name ?? 'Capitán';
      this.setupEntrancePositions();
      this.status = 'entrance';
      this.phaseTimer = totalDur;
      this.entranceState = {
        stage: 'stadium',
        progress: 0,
        totalDuration: totalDur,
        elapsed: 0,
        isMajorMatch: isMajor,
        coinWinnerTeam: Math.random() < 0.5 ? 'home' : 'away',
        homeCaptain: homeCapt,
        awayCaptain: awayCapt,
      };
      this.bannerText = isMajor ? 'PRESENTACIÓN DEL PARTIDO' : 'ENTRADA AL CAMPO';
      this.bannerSubtext = `${this.homeClub.shortName} vs ${this.awayClub.shortName}`;
    }
  }

  private createEmptyStats(): MatchStats {
    return {
      homePossessionTime: 0,
      awayPossessionTime: 0,
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homePasses: 0,
      awayPasses: 0,
      homeTackles: 0,
      awayTackles: 0,
      homeCorners: 0,
      awayCorners: 0,
      homeFouls: 0,
      awayFouls: 0,
      homeYellowCards: 0,
      awayYellowCards: 0,
      homeRedCards: 0,
      awayRedCards: 0,
      homeOffsides: 0,
      awayOffsides: 0,
      homeSubs: 0,
      awaySubs: 0,
      homeSaves: 0,
      awaySaves: 0,
      homePassAttempts: 0,
      awayPassAttempts: 0,
      homeRecoveries: 0,
      awayRecoveries: 0,
      homeBlocks: 0,
      awayBlocks: 0,
    };
  }

  private createCenterBall(): BallState {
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
    };
  }

  private pickClubCelebrateStyle(club: Club): CelebrateStyle {
    const hash = club.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const styles: CelebrateStyle[] = ['slide', 'arms_up', 'fist', 'group'];
    return styles[hash % styles.length];
  }

  private buildTeamPlayers(team: 'home' | 'away', club: Club, source: PlayerCard[], formation: FormationId): FieldPlayerState[] {
    const list: FieldPlayerState[] = [];
    const defaultCelebrate = this.pickClubCelebrateStyle(club);
    for (let i = 0; i < 11; i++) {
      const card = source[i] ?? club.players[i % club.players.length];
      const anchor = getKickoffAnchor(formation, i, team, 1);
      list.push({
        id: `${team}-${i}`,
        name: card.name,
        number: card.number,
        team,
        roleIndex: i,
        position: card.position,
        rating: card.rating,
        x: anchor.x,
        z: anchor.z,
        vx: 0,
        vz: 0,
        facing: team === 'home' ? 0 : Math.PI,
        homeX: anchor.x,
        homeZ: anchor.z,
        stamina: 100,
        speedStat: card.pace,
        shootStat: card.shooting,
        passStat: card.passing,
        defStat: card.defending,
        dribbleStat: card.dribbling,
        stridePhase: i * 0.7,
        kickTimer: 0,
        tackleTimer: 0,
        tackleCooldown: 0,
        diveTimer: 0,
        diveDir: 1,
        stunTimer: 0,
        skinTone: card.skinTone,
        hairColor: card.hairColor,
        yellowCards: 0,
        redCard: false,
        animState: 'idle',
        headerTimer: 0,
        volleyTimer: 0,
        fallTimer: 0,
        protestTimer: 0,
        celebrateTimer: 0,
        celebrateStyle: defaultCelebrate,
        throwInTimer: 0,
        gkAction: 'none',
        gkRecoverTimer: 0,
        isSubbingOut: false,
        isSubbingIn: false,
        preferredFoot: ((card.number * 7 + i * 3 + (card.name.charCodeAt(0) || 0)) % 4 === 0) ? 'left' : 'right',
        receiveTimer: 0,
        shielding: false,
      });
    }
    return list;
  }

  private setupEntrancePositions(): void {
    this.ball = this.createCenterBall();
    for (let i = 0; i < 11; i++) {
      const hp = this.players[i];
      const ap = this.players[11 + i];
      const z = -12 + i * 2.1;
      if (hp) {
        hp.x = -6.5;
        hp.z = z;
        hp.facing = Math.PI * 0.5;
        hp.animState = 'run';
        hp.vx = 0;
        hp.vz = 0;
      }
      if (ap) {
        ap.x = 6.5;
        ap.z = z;
        ap.facing = -Math.PI * 0.5;
        ap.animState = 'run';
        ap.vx = 0;
        ap.vz = 0;
      }
    }
    this.referee.x = 0;
    this.referee.z = -14;
    this.referee.facing = 0;
  }

  public getMinute(): number {
    const raw = (this.elapsedSimSeconds / this.durationSeconds) * 90;
    return Math.min(90 + this.addedTime, Math.floor(raw));
  }

  public getSecond(): number {
    const rawSec = (this.elapsedSimSeconds / this.durationSeconds) * 90 * 60;
    return Math.floor(rawSec) % 60;
  }

  public getSideMultiplier(): number {
    return this.half === 1 ? 1 : -1;
  }

  public getAttackGoalZ(team: 'home' | 'away'): number {
    const side = this.getSideMultiplier();
    return (team === 'home' ? 1 : -1) * side * PITCH_HALF_L;
  }

  public getDefendGoalZ(team: 'home' | 'away'): number {
    return -this.getAttackGoalZ(team);
  }

  public resetKickoffPositions(kickingTeam: 'home' | 'away', isInitial = false): void {
    const side = this.getSideMultiplier();
    this.kickoffTeam = kickingTeam;
    this.setPiece = null;
    this.advantage = null;
    this.lastPassOffside = null;
    this.pendingPass = null;
    this.activeShotTeam = null;
    this.gkResolvedShotId = this.activeShotId;
    this.ball = this.createCenterBall();
    for (const p of this.players) {
      if (p.redCard) {
        p.x = PITCH_HALF_W + 6;
        p.z = 0;
        continue;
      }
      const formation = p.team === 'home' ? this.homeFormation : this.awayFormation;
      const anchor = getKickoffAnchor(formation, p.roleIndex, p.team, side);
      p.x = anchor.x;
      p.z = anchor.z;
      p.vx = 0;
      p.vz = 0;
      p.homeX = anchor.x;
      p.homeZ = anchor.z;
      p.facing = (p.team === 'home' ? 0 : Math.PI) + (side === -1 ? Math.PI : 0);
      p.tackleTimer = 0;
      p.diveTimer = 0;
      p.stunTimer = 0;
      p.fallTimer = 0;
      p.protestTimer = 0;
      p.celebrateTimer = 0;
      p.headerTimer = 0;
      p.volleyTimer = 0;
      p.throwInTimer = 0;
      p.gkAction = 'none';
      p.gkRecoverTimer = 0;
      this.gkHoldTimers[p.id] = 0;
      delete this.aiBrains[p.id];
      p.animState = 'set_piece_wait';
      if (isInitial) p.stamina = 100;
    }
    const homeTaker = this.players.slice(1, 11).find((p) => !p.redCard && p.roleIndex === 9) ?? this.players.slice(1, 11).find((p) => !p.redCard);
    const awayTaker = this.players.slice(12, 22).find((p) => !p.redCard && p.roleIndex === 9) ?? this.players.slice(12, 22).find((p) => !p.redCard);
    const taker = kickingTeam === 'home' ? homeTaker : awayTaker;
    if (taker) {
      taker.x = 0;
      taker.z = kickingTeam === 'home' ? -0.95 * side : 0.95 * side;
      taker.facing = Math.atan2(0, kickingTeam === 'home' ? side : -side);
      if (kickingTeam === 'home') this.homeActiveIdx = this.players.indexOf(taker);
      else this.awayActiveIdx = this.players.indexOf(taker);
      // Place ball cleanly at kickoff taker's feet so nobody can steal until kickoff begins
      this.ball.x = 0;
      this.ball.y = BALL_RADIUS;
      this.ball.z = 0;
      this.ball.ownerId = taker.id;
      this.ball.lastTouchTeam = kickingTeam;
      this.ball.lastTouchPlayerId = taker.id;
    }
    this.kickoffWaiting = true;
    this.referee.x = -7.5;
    this.referee.z = -4.0 * side;
    this.referee.facing = Math.atan2(-this.referee.x, -this.referee.z);
    this.shotCharge = 0;
  }

  public startSecondHalf(): void {
    if (this.status !== 'halftime') return;
    this.half = 2;
    this.elapsedSimSeconds = this.durationSeconds * 0.5;
    this.showAddedTimeBadge = false;
    this.stoppageAccumSec = 0;
    // Slight halftime recovery
    for (const p of this.players) {
      if (!p.redCard) p.stamina = Math.min(100, p.stamina + 18);
    }
    // Possession alternation: whichever team held the ball at the end of 1st half yields kickoff to the rival!
    const nextKicker: 'home' | 'away' = this.lastHalfPossessionTeam === 'home' ? 'away' : 'home';
    this.resetKickoffPositions(nextKicker, false);
    this.status = 'kickoff';
    this.phaseTimer = nextKicker === 'home' ? 0 : 1.05;
    this.bannerText = 'SEGUNDA PARTE';
    this.bannerSubtext =
      nextKicker === 'home'
        ? 'Tu saque en el centro — Muévete o pasa para iniciar'
        : `Saca ${this.awayClub.shortName} desde el centro`;
    this.pushEvent('kickoff', `Comienza la segunda parte. Saca ${nextKicker === 'home' ? this.homeClub.shortName : this.awayClub.shortName}.`, nextKicker);
    this.pendingSounds.push({ type: 'whistle', power: 0.9 });
  }

  public togglePause(): void {
    if (this.status === 'paused') {
      this.status = this.prevStatusBeforePause;
    } else if (
      this.status === 'playing' ||
      this.status === 'kickoff' ||
      this.status === 'penalty_shootout' ||
      this.status === 'set_piece_corner' ||
      this.status === 'set_piece_free_kick' ||
      this.status === 'set_piece_penalty' ||
      this.status === 'set_piece_goal_kick' ||
      this.status === 'set_piece_throw_in' ||
      this.status === 'referee_call'
    ) {
      this.prevStatusBeforePause = this.status;
      this.status = 'paused';
    }
  }

  public skipReplay(): void {
    if (this.status !== 'replay') return;
    if (this.replayKind === 'save') {
      this.replayFrames = [];
      this.bannerText = null;
      this.bannerSubtext = null;
      this.status = 'playing';
      return;
    }
    this.finishGoalCycle();
  }

  public skipEntrance(): void {
    if (this.status !== 'entrance') return;
    this.entranceState = null;
    this.resetKickoffPositions('home', true);
    this.status = 'kickoff';
    this.phaseTimer = 0;
    this.bannerText = 'SAQUE INICIAL';
    this.bannerSubtext = 'Muévete o pasa para comenzar';
    this.pendingSounds.push({ type: 'cheer', power: 0.75 });
  }

  public skipVarReview(): void {
    if (this.status !== 'var_review' || !this.varReview) return;
    this.resolveVarOutcome(this.varReview);
  }

  public setReplayAngle(angle: ReplayAngle): void {
    this.replayAngle = angle;
  }

  public setWeatherCondition(condition: WeatherCondition): void {
    this.weather = createInitialWeather(condition);
    this.pushEvent('weather_change', `Clima actualizado: ${condition === 'rain' ? 'Lluvia' : condition === 'snow' ? 'Nieve' : condition === 'wind' ? 'Viento fuerte' : 'Despejado'}.`);
  }

  public treatInjuredPlayer(): boolean {
    const alert = this.injuryAlert;
    if (!alert || alert.treated) return false;
    const p = this.players.find((pl) => pl.id === alert.playerId);
    if (!p) return false;
    alert.treated = true;
    alert.timer = 1.6;
    if (p.injurySeverity === 'knock') {
      p.injurySeverity = 'none';
      p.injuryTimer = 0;
      p.stamina = Math.max(p.stamina, 62);
    } else {
      // Medical tape lets player keep running at reduced stamina until subbed
      p.stamina = Math.max(p.stamina, 48);
    }
    this.bannerText = 'ATENCIÓN MÉDICA';
    this.bannerSubtext = `${p.name} recibe asistencia y vuelve al campo`;
    this.pendingSounds.push({ type: 'cheer', power: 0.45 });
    return true;
  }

  public getPlayerRatings(): PlayerMatchPerformance[] {
    const list: PlayerMatchPerformance[] = [];
    for (const perf of this.playerPerfMap.values()) {
      const gf = perf.team === 'home' ? this.homeScore : this.awayScore;
      const ga = perf.team === 'home' ? this.awayScore : this.homeScore;
      const rating = computePlayerMatchRating(perf, perf.position, gf, ga);
      perf.rating = rating;
      perf.isMvp = false;
      list.push({ ...perf });
    }
    list.sort((a, b) => b.rating - a.rating || b.goals - a.goals || b.assists - a.assists);
    if (list.length > 0 && (list[0].minutesPlayed > 0 || list[0].goals > 0 || list[0].saves > 0)) {
      list[0].isMvp = true;
      const orig = this.playerPerfMap.get(list[0].playerId);
      if (orig) orig.isMvp = true;
    }
    return list;
  }

  private getOrCreatePerf(p: FieldPlayerState): PlayerMatchPerformance {
    let perf = this.playerPerfMap.get(p.id);
    if (!perf) {
      perf = createEmptyPlayerPerf(p, p.team === 'home' ? this.homeClub.id : this.awayClub.id);
      this.playerPerfMap.set(p.id, perf);
    }
    return perf;
  }

  private normalizeTactic(t: TeamTactic): Exclude<TeamTactic, 'defensive' | 'attacking'> {
    if (t === 'defensive') return 'park_bus';
    if (t === 'attacking') return 'high_press';
    return t;
  }

  public changeFormation(team: 'home' | 'away', formation: FormationId): void {
    if (team === 'home') this.homeFormation = formation;
    else this.awayFormation = formation;
    const side = this.getSideMultiplier();
    for (const p of this.players) {
      if (p.team !== team || p.redCard) continue;
      const anchor = getKickoffAnchor(formation, p.roleIndex, team, side);
      p.homeX = anchor.x;
      p.homeZ = anchor.z;
    }
    this.pushEvent('kickoff', `${team === 'home' ? this.homeClub.shortName : this.awayClub.shortName} cambia a ${formation}.`, team);
  }

  public setTeamTactic(team: 'home' | 'away', tactic: TeamTactic): void {
    if (team === 'home') {
      this.manualHomeTactic = tactic;
      this.homeTactic = tactic;
    } else {
      this.awayTactic = tactic;
    }
  }

  public setBenchWarmUp(team: 'home' | 'away', cardId: string, warmingUp: boolean): void {
    const bench = team === 'home' ? this.homeBench : this.awayBench;
    const item = bench.find((b) => b.card.id === cardId && !b.used);
    if (item) item.warmingUp = warmingUp;
  }

  public requestSubstitution(team: 'home' | 'away', outPlayerId: string, inCardId: string): boolean {
    const subsUsed = team === 'home' ? this.homeSubsUsed : this.awaySubsUsed;
    if (subsUsed >= MAX_SUBS) return false;
    const outPlayer = this.players.find((p) => p.id === outPlayerId && p.team === team && !p.redCard);
    if (!outPlayer || outPlayer.roleIndex === 0) {
      // Allow GK swap only with GK
      if (!outPlayer) return false;
    }
    const bench = team === 'home' ? this.homeBench : this.awayBench;
    const benchEntry = bench.find((b) => b.card.id === inCardId && !b.used);
    if (!benchEntry) return false;
    if (outPlayer.roleIndex === 0 && benchEntry.card.position !== 'POR') return false;

    const resumeStatus: MatchStatus =
      this.status === 'paused' ? this.prevStatusBeforePause : this.status === 'halftime' ? 'halftime' : 'playing';

    benchEntry.used = true;
    benchEntry.warmingUp = false;
    if (team === 'home') {
      this.homeSubsUsed++;
      this.stats.homeSubs++;
    } else {
      this.awaySubsUsed++;
      this.stats.awaySubs++;
    }

    this.addStoppageSeconds(25);
    this.fourthOfficialBoard = {
      kind: 'substitution',
      team,
      outNumber: outPlayer.number,
      outName: outPlayer.name,
      inNumber: benchEntry.card.number,
      inName: benchEntry.card.name,
      timer: 4.5,
    };
    this.pendingSounds.push({ type: 'sub_board', power: 0.85 });
    this.pushEvent(
      'substitution',
      `Cambio: sale #${outPlayer.number} ${outPlayer.name}, entra #${benchEntry.card.number} ${benchEntry.card.name}.`,
      team,
      benchEntry.card.name,
    );

    if (resumeStatus === 'halftime' || this.demoMode) {
      this.applySubstitutionSwap(outPlayer, benchEntry.card);
      return true;
    }

    const touchlineX = -PITCH_HALF_W;
    const touchlineZ = team === 'home' ? -6 : 6;
    outPlayer.isSubbingOut = true;
    this.substitutionAnim = {
      team,
      outPlayerId: outPlayer.id,
      outNumber: outPlayer.number,
      outName: outPlayer.name,
      inCard: benchEntry.card,
      inX: touchlineX - 2.6,
      inZ: touchlineZ,
      outStartX: outPlayer.x,
      outStartZ: outPlayer.z,
      touchlineX,
      touchlineZ,
      progress: 0,
      resumeStatus: resumeStatus === 'substitution' ? 'playing' : resumeStatus,
    };
    this.prevStatusBeforePause = 'substitution';
    this.status = 'substitution';
    this.bannerText = 'CAMBIO';
    this.bannerSubtext = `Sale ${outPlayer.name} · Entra ${benchEntry.card.name}`;
    return true;
  }

  private applySubstitutionSwap(outPlayer: FieldPlayerState, inCard: PlayerCard): void {
    const outPerf = this.playerPerfMap.get(outPlayer.id);
    if (outPerf) {
      outPerf.rating = computePlayerMatchRating(
        outPerf,
        outPerf.position,
        outPerf.team === 'home' ? this.homeScore : this.awayScore,
        outPerf.team === 'home' ? this.awayScore : this.homeScore,
      );
      // Archive departed player under a unique key so both players appear in post-match ratings
      const archivedId = `${outPlayer.id}-sub-${outPlayer.number}`;
      this.playerPerfMap.set(archivedId, { ...outPerf, playerId: archivedId });
    }
    outPlayer.name = inCard.name;
    outPlayer.number = inCard.number;
    outPlayer.position = inCard.position;
    outPlayer.rating = inCard.rating;
    outPlayer.speedStat = inCard.pace;
    outPlayer.shootStat = inCard.shooting;
    outPlayer.passStat = inCard.passing;
    outPlayer.defStat = inCard.defending;
    outPlayer.dribbleStat = inCard.dribbling;
    outPlayer.skinTone = inCard.skinTone;
    outPlayer.hairColor = inCard.hairColor;
    outPlayer.stamina = 98;
    outPlayer.yellowCards = 0;
    outPlayer.injurySeverity = 'none';
    outPlayer.injuryTimer = 0;
    outPlayer.isSubbingOut = false;
    outPlayer.isSubbingIn = false;
    outPlayer.fallTimer = 0;
    outPlayer.protestTimer = 0;
    outPlayer.animState = 'idle';
    if (this.injuryAlert?.playerId === outPlayer.id) {
      this.injuryAlert = null;
    }
    // Automatically keep formation anchor updated after swap
    const side = this.getSideMultiplier();
    const formation = outPlayer.team === 'home' ? this.homeFormation : this.awayFormation;
    const anchor = getKickoffAnchor(formation, outPlayer.roleIndex, outPlayer.team, side);
    outPlayer.homeX = anchor.x;
    outPlayer.homeZ = anchor.z;
    this.playerPerfMap.set(
      outPlayer.id,
      createEmptyPlayerPerf(outPlayer, outPlayer.team === 'home' ? this.homeClub.id : this.awayClub.id),
    );
  }

  public adjustSetPieceAim(deltaX: number, deltaPower = 0): void {
    if (!this.setPiece) return;
    if (this.setPiece.kind === 'penalty') {
      if (this.setPiece.team === 'home') {
        this.setPiece.aimAngle = Math.max(-0.55, Math.min(0.55, this.setPiece.aimAngle + deltaX * 0.85));
        this.setPiece.aimSide = this.setPiece.aimAngle < -0.15 ? -1 : this.setPiece.aimAngle > 0.15 ? 1 : 0;
      } else {
        if (deltaX < -0.25) this.setPiece.userDefendingPenaltyDive = -1;
        else if (deltaX > 0.25) this.setPiece.userDefendingPenaltyDive = 1;
      }
      return;
    }
    this.setPiece.aimAngle = Math.max(-1.35, Math.min(1.35, this.setPiece.aimAngle + deltaX));
    this.setPiece.aimPower = Math.max(0.35, Math.min(1, this.setPiece.aimPower + deltaPower));
  }

  public setSetPieceCurve(curve: number): void {
    const clamped = Math.max(-1, Math.min(1, curve));
    this.curveValue = clamped;
    if (this.setPiece) this.setPiece.savedCurve = clamped;
  }

  public cycleSetPieceCurve(): number {
    const cur = this.setPiece?.savedCurve ?? this.curveValue ?? 0;
    const next = Math.abs(cur) < 0.2 ? -0.78 : cur < 0 ? 0.78 : 0;
    this.setSetPieceCurve(next);
    return next;
  }

  public aimSetPieceTarget(targetX: number, targetY: number, targetZ: number): void {
    const sp = this.setPiece;
    if (!sp || sp.team !== 'home') return;
    const attackZ = this.getAttackGoalZ(sp.team);
    let tx = Math.max(-PITCH_HALF_W + 1, Math.min(PITCH_HALF_W - 1, targetX));
    let ty = Math.max(0.18, Math.min(GOAL_HEIGHT * 1.15, targetY));
    let tz = Math.max(-PITCH_HALF_L - 1, Math.min(PITCH_HALF_L + 1, targetZ));

    if (sp.kind === 'penalty') {
      tx = Math.max(-GOAL_HALF_W * 0.94, Math.min(GOAL_HALF_W * 0.94, targetX));
      ty = Math.max(0.24, Math.min(GOAL_HEIGHT - 0.16, targetY));
      tz = attackZ;
      sp.aimAngle = (tx / Math.max(1, GOAL_HALF_W)) * 0.56;
      sp.aimSide = tx < -0.7 ? -1 : tx > 0.7 ? 1 : 0;
    } else if (sp.kind === 'free_kick') {
      const baseAngle = Math.atan2(-sp.spotX, attackZ - sp.spotZ);
      const aimAng = Math.atan2(tx - sp.spotX, tz - sp.spotZ);
      let diff = aimAng - baseAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      sp.aimAngle = Math.max(-1.35, Math.min(1.35, diff / 0.55));
      sp.aimSide = tx < -0.8 ? -1 : tx > 0.8 ? 1 : 0;
    }

    sp.manualTargetX = tx;
    sp.manualTargetY = ty;
    sp.manualTargetZ = tz;
    sp.passTargetPlayerId = null;
    sp.passTargetPlayerName = null;
    sp.passTargetPlayerNumber = null;
  }

  public selectSetPiecePassTarget(playerId: string | null): void {
    const sp = this.setPiece;
    if (!sp || sp.team !== 'home') return;
    if (!playerId) {
      sp.passTargetPlayerId = null;
      sp.passTargetPlayerName = null;
      sp.passTargetPlayerNumber = null;
      return;
    }
    const mate = this.players.find(
      (p) => p.id === playerId && p.team === 'home' && !p.redCard && p.id !== sp.takerId,
    );
    if (!mate) return;
    sp.passTargetPlayerId = mate.id;
    sp.passTargetPlayerName = mate.name;
    sp.passTargetPlayerNumber = mate.number;
    // Clear shot point so the trajectory points cleanly to the tapped teammate
    sp.manualTargetX = null;
    sp.manualTargetY = null;
    sp.manualTargetZ = null;
  }

  public defendSetPiecePenaltyAt(targetX: number): void {
    const sp = this.setPiece;
    if (!sp || sp.kind !== 'penalty' || sp.team !== 'away') return;
    const normX = targetX / Math.max(1, GOAL_HALF_W);
    sp.userDefendingPenaltyDive = normX < -0.22 ? -1 : normX > 0.22 ? 1 : 0;
    sp.aiWaitTimer = Math.min(sp.aiWaitTimer, 0.14);
  }

  private registerShot(team: 'home' | 'away', goalZ: number, origin: 'open' | 'penalty' | 'free_kick' = 'open'): void {
    this.activeShotId++;
    this.gkResolvedShotId = -1;
    this.activeShotTeam = team;
    this.pendingPass = null;
    this.lastShotOrigin =
      origin === 'open'
        ? null
        : { kind: origin, team, expiresAt: this.elapsedSimSeconds + (origin === 'penalty' ? 4.0 : 4.5) };
    const pred = predictBallGoalCrossing(this.ball, goalZ);
    if (team === 'home') {
      this.stats.homeShots++;
      if (pred.onTarget) this.stats.homeShotsOnTarget++;
    } else {
      this.stats.awayShots++;
      if (pred.onTarget) this.stats.awayShotsOnTarget++;
    }
  }

  public triggerManualSetPiece(power = 0.72, mode: 'pass' | 'cross' | 'shoot' = 'shoot'): void {
    if (!this.setPiece || this.setPiece.team !== 'home') return;
    this.executeSetPiece(power, mode);
  }

  /**
   * Direct goal-mouth tap aiming for penalty kicks (both penalty shootout and in-match penalties).
   * normX in [-1, 1] (left -> right from taker's view facing goal)
   * normY in [0, 1] (low -> high inside goal mouth)
   */
  public shootPenaltyAt(normX: number, normY: number): void {
    const cx = Math.max(-0.92, Math.min(0.92, normX));
    const cy = Math.max(0.08, Math.min(0.92, normY));

    if (this.status === 'penalty_shootout' && this.penaltyShootout) {
      if (this.penaltyShootout.turn !== 'home' || this.penaltyShootout.phase !== 'aim') return;
      // Rival GK dives randomly across the goal mouth
      const diveX = (Math.floor(Math.random() * 3) - 1) * 0.68 + (Math.random() - 0.5) * 0.24;
      const diveY = Math.random() < 0.5 ? 0.26 : 0.72;
      this.launchShootoutKick(cx, cy, Math.max(-0.9, Math.min(0.9, diveX)), diveY);
      return;
    }

    if (this.status === 'set_piece_penalty' && this.setPiece && this.setPiece.team === 'home') {
      this.setPiece.aimAngle = cx * 0.56;
      this.setPiece.aimSide = cx < -0.18 ? -1 : cx > 0.18 ? 1 : 0;
      const sp = this.setPiece;
      const taker = this.players.find((p) => p.id === sp.takerId);
      const attackZ = this.getAttackGoalZ('home');
      const oppGk = this.players.find((p) => p.team === 'away' && p.roleIndex === 0);
      if (taker && oppGk) {
        const diveX = (Math.floor(Math.random() * 3) - 1) * 0.7;
        oppGk.diveDir = Math.sign(diveX) || 1;
        if (Math.abs(diveX) > 0.2) {
          oppGk.diveTimer = 0.54;
          oppGk.gkAction = 'dive_side';
          oppGk.vx = oppGk.diveDir * 7.8;
        }
        const tx = cx * GOAL_HALF_W * 0.92;
        const ty = 0.25 + cy * (GOAL_HEIGHT - 0.35);
        const dx = tx - this.ball.x;
        const dz = attackZ - this.ball.z;
        const dist = Math.hypot(dx, dz) || 1;
        const speed = 26;
        this.ball.ownerId = null;
        this.ball.lastTouchTeam = 'home';
        this.ball.lastTouchPlayerId = taker.id;
        this.lastKickTimestamp = this.elapsedSimSeconds;
        this.ball.vx = (dx / dist) * speed;
        this.ball.vz = (dz / dist) * speed;
        const flightT = dist / speed;
        this.ball.vy = (ty - BALL_RADIUS + 0.5 * 9.81 * flightT * flightT) / Math.max(0.18, flightT);
        this.ball.vy = Math.max(0.6, Math.min(5.2, this.ball.vy));
        this.ball.spinY = 0;
        taker.kickTimer = 0.38;
        this.registerShot('home', attackZ, 'penalty');
        this.pendingSounds.push({ type: 'kick', power: 0.92 });
        this.setPiece = null;
        this.status = 'playing';
        this.bannerText = null;
        this.bannerSubtext = null;
        this.stealCooldown = 0.3;
        return;
      }
      this.executeSetPiece(0.84, 'shoot');
    }
  }

  /**
   * User selects where their goalkeeper dives when defending a penalty.
   */
  public divePenaltyKeeper(normX: number, normY: number): void {
    const cx = Math.max(-0.92, Math.min(0.92, normX));
    const cy = Math.max(0.08, Math.min(0.92, normY));

    if (this.status === 'penalty_shootout' && this.penaltyShootout) {
      if (this.penaltyShootout.turn !== 'away' || this.penaltyShootout.phase !== 'aim') return;
      this.penaltyShootout.userKeeperChoice = { x: cx, y: cy };
      this.shootoutPendingDive = { x: cx, y: cy };
      // Immediately launch rival shot so the interaction feels snappy and direct!
      const shotX = (Math.floor(Math.random() * 3) - 1) * 0.68 + (Math.random() - 0.5) * 0.28;
      const shotY = 0.2 + Math.random() * 0.68;
      this.launchShootoutKick(Math.max(-0.9, Math.min(0.9, shotX)), shotY, cx, cy);
      return;
    }

    if (this.status === 'set_piece_penalty' && this.setPiece && this.setPiece.team === 'away') {
      this.setPiece.userDefendingPenaltyDive = cx < -0.18 ? -1 : cx > 0.18 ? 1 : 0;
      this.setPiece.aiWaitTimer = Math.min(this.setPiece.aiWaitTimer, 0.12);
    }
  }

  public startPenaltyShootout(): void {
    this.setPiece = null;
    this.advantage = null;
    this.pendingPass = null;
    this.activeShotTeam = null;
    this.shootoutPendingDive = null;
    this.shootoutSummary = null;
    this.penaltyShootout = {
      turn: 'home',
      phase: 'aim',
      homeShots: [],
      awayShots: [],
      homeGoals: 0,
      awayGoals: 0,
      targetNormX: null,
      targetNormY: null,
      keeperDiveX: null,
      keeperDiveY: null,
      userKeeperChoice: null,
      lastResultText: null,
      lastKickOutcome: null,
      phaseTimer: 0,
      winner: null,
      suddenDeath: false,
    };
    this.status = 'penalty_shootout';
    this.bannerText = 'TANDA DE PENALES';
    this.bannerSubtext = 'Toca el arco donde quieres chutar';
    this.crowdIntensity = 0.95;
    this.pushEvent('penalty', '¡Empate! El partido se define en tanda de penales.');
    this.pendingSounds.push({ type: 'whistle', power: 0.95 });
    this.positionForShootoutKick('home');
  }

  private positionForShootoutKick(turn: 'home' | 'away'): void {
    const attackZ = this.getAttackGoalZ(turn);
    const attackSign = Math.sign(attackZ);
    const penZ = attackZ - attackSign * 11.0;
    const opp: 'home' | 'away' = turn === 'home' ? 'away' : 'home';

    this.ball.x = 0;
    this.ball.y = BALL_RADIUS;
    this.ball.z = penZ;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.spinX = 0;
    this.ball.spinY = 0;
    this.ball.spinZ = 0;
    this.ball.ownerId = null;

    const takerCandidates = this.players.filter((p) => p.team === turn && p.roleIndex > 0 && !p.redCard);
    const shotCount = turn === 'home' ? (this.penaltyShootout?.homeShots.length ?? 0) : (this.penaltyShootout?.awayShots.length ?? 0);
    const taker =
      takerCandidates.length > 0
        ? takerCandidates[(takerCandidates.length - 1 - (shotCount % takerCandidates.length)) % takerCandidates.length]
        : this.players.find((p) => p.team === turn && !p.redCard);

    for (const p of this.players) {
      if (p.redCard) continue;
      p.vx = 0;
      p.vz = 0;
      p.diveTimer = 0;
      p.kickTimer = 0;
      p.fallTimer = 0;
      p.gkRecoverTimer = 0;
      p.gkAction = 'none';
      if (p.team === opp && p.roleIndex === 0) {
        p.x = 0;
        p.z = attackZ - attackSign * 0.6;
        p.facing = Math.atan2(0, -attackSign);
        p.animState = 'gk';
      } else if (taker && p.id === taker.id) {
        p.x = 0;
        p.z = penZ - attackSign * 1.8;
        p.facing = Math.atan2(0, attackSign);
        p.animState = 'set_piece_wait';
        if (turn === 'home') this.homeActiveIdx = this.players.indexOf(p);
        else this.awayActiveIdx = this.players.indexOf(p);
      } else {
        // Rest of players watch from the center circle
        const angle = (p.roleIndex / 11) * Math.PI * 2 + (p.team === 'home' ? 0 : 0.35);
        p.x = Math.cos(angle) * (p.team === 'home' ? 6.5 : 8.5);
        p.z = Math.sin(angle) * 3.5;
        p.facing = Math.atan2(-p.x, penZ - p.z);
        p.animState = 'idle';
      }
    }
    this.referee.x = 7.5;
    this.referee.z = penZ - attackSign * 2.5;
    this.referee.facing = Math.atan2(-this.referee.x, attackZ - this.referee.z);
  }

  private launchShootoutKick(targetNormX: number, targetNormY: number, diveX: number, diveY: number): void {
    const so = this.penaltyShootout;
    if (!so) return;
    const attackZ = this.getAttackGoalZ(so.turn);
    const attackSign = Math.sign(attackZ);
    const penZ = attackZ - attackSign * 11.0;

    so.targetNormX = targetNormX;
    so.targetNormY = targetNormY;
    so.keeperDiveX = diveX;
    so.keeperDiveY = diveY;
    so.phase = 'kick_flight';
    so.phaseTimer = 0.62;

    this.shootoutFlightStart = { x: 0, y: BALL_RADIUS, z: penZ };
    const worldGoalX = targetNormX * (GOAL_HALF_W * 0.9);
    const worldGoalY = 0.25 + targetNormY * (GOAL_HEIGHT - 0.32);
    this.shootoutFlightTarget = { x: worldGoalX, y: worldGoalY, z: attackZ + attackSign * 0.65 };

    // Determine save fairly from dive proximity (random keeper dive vs aimed spot)
    const dxDive = Math.abs(diveX - targetNormX);
    const dyDive = Math.abs(diveY - targetNormY);
    this.shootoutSaved = dxDive < 0.35 && dyDive < 0.45;

    const taker = this.players.find((p) => p.id === this.players[so.turn === 'home' ? this.homeActiveIdx : this.awayActiveIdx]?.id);
    if (taker) taker.kickTimer = 0.45;
    const oppGk = this.players.find((p) => p.team !== so.turn && p.roleIndex === 0);
    if (oppGk) {
      oppGk.diveDir = diveX < -0.15 ? -1 : diveX > 0.15 ? 1 : 0;
      oppGk.diveTimer = 0.68;
      oppGk.gkAction = Math.abs(diveX) > 0.18 ? (diveY > 0.5 ? 'dive_high' : 'dive_side') : 'catch';
    }
    this.pendingSounds.push({ type: 'kick', power: 0.95 });
  }

  private stepPenaltyShootout(dt: number): void {
    const so = this.penaltyShootout;
    if (!so) {
      this.status = 'fulltime';
      return;
    }

    if (so.phase === 'aim') {
      if (so.turn === 'away') {
        so.phaseTimer += dt;
        // Wait ~2.0s so user can pick where their keeper dives, otherwise dive randomly!
        if (so.phaseTimer >= 2.0) {
          const diveX =
            this.shootoutPendingDive?.x ??
            Math.max(-0.9, Math.min(0.9, (Math.floor(Math.random() * 3) - 1) * 0.68 + (Math.random() - 0.5) * 0.24));
          const diveY = this.shootoutPendingDive?.y ?? (Math.random() < 0.5 ? 0.26 : 0.72);
          const shotX = Math.max(-0.9, Math.min(0.9, (Math.floor(Math.random() * 3) - 1) * 0.68 + (Math.random() - 0.5) * 0.28));
          const shotY = 0.2 + Math.random() * 0.68;
          this.launchShootoutKick(shotX, shotY, diveX, diveY);
        }
      }
      return;
    }

    if (so.phase === 'kick_flight') {
      so.phaseTimer -= dt;
      const t = Math.max(0, Math.min(1, 1 - so.phaseTimer / 0.62));
      const arc = Math.sin(t * Math.PI) * 0.48;
      this.ball.x = this.shootoutFlightStart.x + (this.shootoutFlightTarget.x - this.shootoutFlightStart.x) * t;
      this.ball.y = Math.max(BALL_RADIUS, this.shootoutFlightStart.y + (this.shootoutFlightTarget.y - this.shootoutFlightStart.y) * t + arc);
      this.ball.z = this.shootoutFlightStart.z + (this.shootoutFlightTarget.z - this.shootoutFlightStart.z) * t;

      const oppGk = this.players.find((p) => p.team !== so.turn && p.roleIndex === 0);
      if (oppGk && so.keeperDiveX !== null) {
        const targetGkX = so.keeperDiveX * (GOAL_HALF_W * 0.85);
        oppGk.x += (targetGkX - oppGk.x) * Math.min(1, dt * 8.5);
      }

      if (so.phaseTimer <= 0) {
        const outcome: PenaltyKickResult = this.shootoutSaved ? 'saved' : 'goal';
        if (so.turn === 'home') {
          so.homeShots = [...so.homeShots, outcome];
          if (outcome === 'goal') so.homeGoals++;
        } else {
          so.awayShots = [...so.awayShots, outcome];
          if (outcome === 'goal') so.awayGoals++;
        }
        so.lastKickOutcome = outcome;
        if (outcome === 'goal') {
          so.lastResultText = '¡GOOOL!';
          this.pendingSounds.push({ type: 'goal', power: 1.0 });
          this.pendingSounds.push({ type: 'cheer', power: 0.95 });
          this.shakeTrauma = 0.65;
          this.crowdIntensity = 1.0;
        } else {
          so.lastResultText = '¡ATAJÓ EL PORTERO!';
          this.pendingSounds.push({ type: 'save', power: 0.95 });
          this.pendingSounds.push({ type: so.turn === 'home' ? 'boo' : 'cheer', power: 0.75 });
          const attackZ = this.getAttackGoalZ(so.turn);
          this.ball.z = attackZ - Math.sign(attackZ) * 1.1;
          this.ball.vx = (so.keeperDiveX ?? 0) * 6;
        }
        so.suddenDeath = Math.max(so.homeShots.length, so.awayShots.length) >= 5;
        so.winner = evaluateShootoutWinner(so.homeShots, so.awayShots);
        so.phase = 'result';
        so.phaseTimer = so.winner ? 1.7 : 1.25;
        this.bannerText = so.lastResultText;
        this.bannerSubtext = `Penales: ${this.homeClub.abbr} ${so.homeGoals} — ${so.awayGoals} ${this.awayClub.abbr}`;
      }
      return;
    }

    if (so.phase === 'result') {
      so.phaseTimer -= dt;
      if (so.phaseTimer <= 0) {
        if (so.winner) {
          this.shootoutSummary = `Penales: ${so.homeGoals} — ${so.awayGoals}`;
          this.status = 'fulltime';
          this.bannerText = so.winner === 'home' ? '¡VICTORIA EN PENALES!' : 'FINAL DEL PARTIDO';
          this.bannerSubtext = `${this.homeClub.shortName} ${this.homeScore} — ${this.awayScore} ${this.awayClub.shortName} (${this.shootoutSummary})`;
          this.pushEvent('fulltime', `Final en penales: ${this.homeClub.shortName} ${so.homeGoals} — ${so.awayGoals} ${this.awayClub.shortName}.`, so.winner);
          this.pendingSounds.push({ type: 'whistle', power: 1.0 });
          this.pendingSounds.push({ type: 'cheer', power: 0.95 });
          this.crowdIntensity = 0.92;
          return;
        }
        // Switch kicker turn cleanly
        so.turn = so.turn === 'home' ? 'away' : 'home';
        so.phase = 'aim';
        so.phaseTimer = 0;
        so.targetNormX = null;
        so.targetNormY = null;
        so.keeperDiveX = null;
        so.keeperDiveY = null;
        so.userKeeperChoice = null;
        so.lastResultText = null;
        so.lastKickOutcome = null;
        this.shootoutPendingDive = null;
        this.positionForShootoutKick(so.turn);
        this.bannerText = 'TANDA DE PENALES';
        this.bannerSubtext =
          so.turn === 'home'
            ? 'Tu turno: toca el arco donde quieres chutar'
            : `Tira ${this.awayClub.shortName}: toca dónde se lanza tu portero`;
      }
    }
  }

  private addStoppageSeconds(sec: number): void {
    this.stoppageAccumSec += sec;
    this.addedTime = Math.max(1, Math.min(9, Math.ceil(this.stoppageAccumSec / 28)));
  }

  private pushEvent(
    type: MatchEventItem['type'],
    text: string,
    team?: 'home' | 'away',
    playerName?: string,
    extra?: { goalKind?: 'open' | 'penalty' | 'free_kick'; isDoubleYellow?: boolean },
  ): void {
    const evt: MatchEventItem = {
      id: `ev-${++this.eventSeq}`,
      minute: this.getMinute(),
      type,
      team,
      playerName,
      text,
      ...(extra?.goalKind ? { goalKind: extra.goalKind } : {}),
      ...(extra?.isDoubleYellow ? { isDoubleYellow: true } : {}),
    };
    this.events = [evt, ...this.events].slice(0, 18);
    if (type === 'goal' || type === 'yellow_card' || type === 'red_card') {
      this.timeline = [...this.timeline, evt];
    }
    this.lastEvent = evt;
  }

  public consumeSounds(): SimSoundEvent[] {
    if (this.pendingSounds.length === 0) return [];
    const c = this.pendingSounds;
    this.pendingSounds = [];
    return c;
  }

  private updateDynamicTactics(): void {
    const diffHome = this.homeScore - this.awayScore;
    const min = this.getMinute();
    if (!this.manualHomeTactic) {
      if (diffHome < 0) this.homeTactic = 'attacking';
      else if (diffHome > 0 && min >= 70) this.homeTactic = 'defensive';
      else this.homeTactic = 'balanced';
    }
    const diffAway = -diffHome;
    if (diffAway < 0) {
      this.awayTactic = diffAway <= -2 || min >= 30 || this.difficulty === 'legend' ? 'attacking' : 'balanced';
    } else if (diffAway > 0 && min >= 62) {
      this.awayTactic = 'defensive';
    } else if (diffAway === 0 && this.difficulty === 'legend' && min >= 60) {
      this.awayTactic = 'attacking';
    } else {
      this.awayTactic = 'balanced';
    }
  }

  private getTeamProfile(team: 'home' | 'away'): DifficultyProfile {
    if (team === 'away' || this.demoMode) {
      return DIFFICULTY_PROFILES[this.difficulty];
    }
    return HOME_TEAMMATE_PROFILE;
  }

  private getTeamAiCooldown(team: 'home' | 'away'): number {
    return Math.max(team === 'home' ? this.homeAiCooldown : this.awayAiCooldown, this.aiDecisionCooldown);
  }

  private setTeamAiCooldown(team: 'home' | 'away', seconds: number): void {
    if (team === 'home') this.homeAiCooldown = seconds;
    else this.awayAiCooldown = seconds;
  }

  private triggerCounterAttack(team: 'home' | 'away', duration = 4.6): void {
    if (team === 'home') this.homeCounterTimer = Math.max(this.homeCounterTimer, duration);
    else this.awayCounterTimer = Math.max(this.awayCounterTimer, duration);
  }

  private getDifficultyScale(team: 'home' | 'away'): number {
    return this.getTeamProfile(team).speedScale;
  }

  public step(dt: number, homeInput: PlayerInputState = EMPTY_INPUT, awayInput: PlayerInputState = EMPTY_INPUT): void {
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);
    this.tickCount++;
    this.shakeTrauma = Math.max(0, this.shakeTrauma - clampedDt * 2.2);
    this.crowdIntensity = Math.max(0.18, this.crowdIntensity - clampedDt * 0.16);

    if (this.fourthOfficialBoard) {
      this.fourthOfficialBoard.timer -= clampedDt;
      if (this.fourthOfficialBoard.timer <= 0) this.fourthOfficialBoard = null;
    }
    if (this.refereeCardBannerTimer > 0) {
      this.refereeCardBannerTimer -= clampedDt;
      if (this.refereeCardBannerTimer <= 0) this.refereeCard = null;
    }
    if (this.referee.cardTimer > 0) {
      this.referee.cardTimer -= clampedDt;
      if (this.referee.cardTimer <= 0) {
        this.referee.cardColor = null;
        this.referee.armRaised = false;
      }
    }

    if (this.status !== 'playing') this.homePressing = false;
    if (this.status === 'paused' || this.status === 'halftime' || this.status === 'fulltime') return;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - clampedDt);
      return;
    }

    // Bench warm-up progression
    for (const bench of [this.homeBench, this.awayBench]) {
      for (const b of bench) {
        if (b.warmingUp && !b.used) b.warmUpLevel = Math.min(1, b.warmUpLevel + clampedDt * 0.08);
      }
    }

    if (this.status === 'entrance') {
      this.phaseTimer -= clampedDt;
      if (this.entranceState) {
        this.entranceState.elapsed += clampedDt;
        const p01 = Math.max(0, Math.min(1, this.entranceState.elapsed / Math.max(0.1, this.entranceState.totalDuration)));
        this.entranceState.progress = p01;
        const stage: EntranceStage = this.entranceState.isMajorMatch
          ? p01 < 0.2 ? 'stadium' : p01 < 0.4 ? 'walkout' : p01 < 0.58 ? 'lineups' : p01 < 0.72 ? 'captains' : p01 < 0.87 ? 'handshake' : 'coin_toss'
          : p01 < 0.45 ? 'stadium' : 'walkout';
        this.entranceState.stage = stage;
        if (stage === 'stadium') {
          this.bannerText = this.matchImportance === 'final' ? 'GRAN FINAL' : this.matchImportance === 'knockout' ? 'FASE ELIMINATORIA' : 'ENTRADA AL CAMPO';
          this.bannerSubtext = `${this.homeClub.stadium} · ${this.homeClub.shortName} vs ${this.awayClub.shortName}`;
        } else if (stage === 'walkout') {
          this.bannerText = 'SALIDA DE LOS EQUIPOS';
          this.bannerSubtext = 'Árbitros y jugadores ingresan al terreno';
        } else if (stage === 'lineups') {
          this.bannerText = 'ALINEACIONES';
          this.bannerSubtext = `${this.homeFormation} vs ${this.awayFormation}`;
        } else if (stage === 'captains') {
          this.bannerText = 'CAPITANES';
          this.bannerSubtext = `${this.entranceState.homeCaptain} · ${this.entranceState.awayCaptain}`;
        } else if (stage === 'handshake') {
          this.bannerText = 'SALUDO DE FAIR PLAY';
          this.bannerSubtext = 'Los equipos se saludan en el círculo central';
        } else {
          const winnerName = this.entranceState.coinWinnerTeam === 'home' ? this.homeClub.shortName : this.awayClub.shortName;
          this.bannerText = 'SORTEO DE CAMPO';
          this.bannerSubtext = `Gana el sorteo ${winnerName}`;
        }
      }
      for (const p of this.players) {
        p.stridePhase += clampedDt * 4.5;
        if (!this.entranceState || this.entranceState.stage === 'walkout' || this.entranceState.stage === 'stadium') {
          p.x += (p.team === 'home' ? 0.48 : -0.48) * clampedDt;
        }
      }
      if (this.phaseTimer <= 0) {
        this.skipEntrance();
      }
      return;
    }

    if (this.status === 'var_review') {
      this.stepVarReview(clampedDt);
      return;
    }

    if (this.status === 'substitution') {
      this.stepSubstitutionAnim(clampedDt);
      return;
    }

    if (this.status === 'referee_call') {
      this.stepRefereeCall(clampedDt);
      this.stepExitingPlayers(clampedDt);
      return;
    }

    if (this.status === 'penalty_shootout') {
      this.stepPenaltyShootout(clampedDt);
      return;
    }

    if (this.status === 'kickoff') {
      // Keep ball glued at the center spot right at the taker's feet; NO player can move or steal!
      this.ball.x = 0;
      this.ball.y = BALL_RADIUS;
      this.ball.z = 0;
      this.ball.vx = 0;
      this.ball.vy = 0;
      this.ball.vz = 0;

      const takerTeam = this.kickoffTeam;
      const isUserTaker =
        (!this.demoMode && takerTeam === 'home') || (this.onlineMode && takerTeam === 'away');
      if (isUserTaker) {
        const inp = takerTeam === 'home' ? homeInput : awayInput;
        const started =
          Math.hypot(inp.moveX, inp.moveZ) > 0.1 ||
          inp.passPressed ||
          inp.throughPressed ||
          Boolean(inp.crossPressed) ||
          inp.shootReleasedPower > 0;
        if (!started) {
          this.kickoffWaiting = true;
          return;
        }
        this.kickoffWaiting = false;
        this.status = 'playing';
        this.bannerText = null;
        this.bannerSubtext = null;
        this.pendingSounds.push({ type: 'whistle', power: 0.75 });
        // Fall through immediately so user's move/pass/shoot runs on this exact frame!
      } else {
        this.phaseTimer -= clampedDt;
        if (this.phaseTimer > 0) {
          this.kickoffWaiting = true;
          return;
        }
        this.kickoffWaiting = false;
        this.status = 'playing';
        this.bannerText = null;
        this.bannerSubtext = null;
        this.pendingSounds.push({ type: 'whistle', power: 0.75 });
        // AI immediately plays a clean direct kickoff pass to a teammate
        const takerIdx = takerTeam === 'home' ? this.homeActiveIdx : this.awayActiveIdx;
        const taker = this.players[takerIdx];
        if (taker) {
          const mate = this.findBestPassTarget(taker, 0, Math.sign(this.getDefendGoalZ(takerTeam)), false, 28, false);
          if (mate) {
            this.executePass(taker, mate.x - taker.x, mate.z - taker.z, false, 0, mate);
          }
        }
      }
    }

    if (this.status === 'goal') {
      this.phaseTimer -= clampedDt;
      stepBallPhysics(this.ball, clampedDt, this.getSideMultiplier() === 1, getWeatherModifiers(this.weather));
      for (const p of this.players) {
        if (p.celebrateTimer > 0) {
          p.celebrateTimer -= clampedDt;
          p.stridePhase += clampedDt * 7.8;
          p.animState = 'celebrate';
          if (p.celebrateTargetX !== undefined && p.celebrateTargetZ !== undefined) {
            const dx = p.celebrateTargetX - p.x;
            const dz = p.celebrateTargetZ - p.z;
            const d = Math.hypot(dx, dz);
            if (d > 1.2) {
              const spd = p.celebrateStyle === 'crowd_run' ? 6.2 : 3.8;
              p.x += (dx / d) * spd * clampedDt;
              p.z += (dz / d) * spd * clampedDt;
              p.facing = Math.atan2(dx, dz);
            }
          }
        }
      }
      if (this.phaseTimer <= 0) {
        // Strictly end all celebrations before entering replay or VAR so they never overlap
        for (const p of this.players) {
          p.celebrateTimer = 0;
          p.protestTimer = 0;
          p.celebrateTargetX = undefined;
          p.celebrateTargetZ = undefined;
        }
        if (this.pendingGoalVarCheck) {
          const check = this.pendingGoalVarCheck;
          this.pendingGoalVarCheck = null;
          this.startVarReview(check);
        } else if (!this.demoMode && this.replayBuffer.length >= 12) {
          this.replayFrames = [...this.replayBuffer];
          this.replayPlayIdx = 0;
          this.replayKind = 'goal';
          this.replayAngle = 'behind_goal';
          this.status = 'replay';
          this.bannerText = 'REPETICIÓN';
          this.bannerSubtext = `${this.scorerName ?? ''}`;
        } else {
          this.finishGoalCycle();
        }
      }
      return;
    }

    if (this.status === 'replay') {
      const len = Math.max(1, this.replayFrames.length);
      this.replayPlayIdx += clampedDt * (this.replayKind === 'var' ? 9.5 : 11.5);
      const frac = this.replayPlayIdx / len;
      if (this.replayKind === 'goal') {
        this.replayAngle = frac < 0.34 ? 'behind_goal' : frac < 0.67 ? 'sideline' : 'closeup';
      } else if (this.replayKind === 'save') {
        this.replayAngle = frac < 0.5 ? 'behind_goal' : 'closeup';
      }
      const idx = Math.floor(this.replayPlayIdx);
      if (idx >= this.replayFrames.length) {
        if (this.replayKind === 'save') {
          this.replayFrames = [];
          this.bannerText = null;
          this.bannerSubtext = null;
          this.status = 'playing';
        } else {
          this.finishGoalCycle();
        }
        return;
      }
      const frame = this.replayFrames[idx];
      this.ball.x = frame.ball[0];
      this.ball.y = frame.ball[1];
      this.ball.z = frame.ball[2];
      for (let i = 0; i < this.players.length && i < frame.players.length; i++) {
        const p = this.players[i];
        const fp = frame.players[i];
        p.x = fp[0];
        p.z = fp[1];
        p.facing = fp[2];
        p.stridePhase = fp[3];
        p.kickTimer = fp[4];
        p.diveTimer = fp[5];
        p.tackleTimer = fp[6];
        p.vx = fp.length >= 12 ? (fp as number[])[7] : 0;
        p.vz = fp.length >= 12 ? (fp as number[])[8] : 0;
        p.headerTimer = fp.length >= 12 ? (fp as number[])[9] : 0;
        p.volleyTimer = fp.length >= 12 ? (fp as number[])[10] : 0;
        p.fallTimer = fp.length >= 12 ? (fp as number[])[11] : 0;
        // Never allow leftover celebration/protest timers to bleed into replay playback
        p.celebrateTimer = 0;
        p.protestTimer = 0;
        p.animState = p.roleIndex === 0 ? 'gk' : p.tackleTimer > 0 ? 'tackle' : p.fallTimer > 0 ? 'fall' : p.headerTimer > 0 ? 'header' : p.volleyTimer > 0 ? 'volley' : p.kickTimer > 0 ? 'kick' : Math.hypot(p.vx, p.vz) > 0.35 ? 'run' : 'idle';
      }
      return;
    }

    // Handle all Set-Piece wait & manual aim states
    if (
      this.status === 'set_piece_corner' ||
      this.status === 'set_piece_free_kick' ||
      this.status === 'set_piece_penalty' ||
      this.status === 'set_piece_goal_kick' ||
      this.status === 'set_piece_throw_in'
    ) {
      this.stepExitingPlayers(clampedDt);
      this.stepSetPieceState(clampedDt, homeInput, awayInput);
      return;
    }

    // Active play
    this.elapsedSimSeconds += clampedDt;
    this.saveReplayCooldown = Math.max(0, this.saveReplayCooldown - clampedDt);
    this.stealCooldown = Math.max(0, this.stealCooldown - clampedDt);
    this.outCooldown = Math.max(0, this.outCooldown - clampedDt);
    this.foulCooldown = Math.max(0, this.foulCooldown - clampedDt);
    this.aiDecisionCooldown = Math.max(0, this.aiDecisionCooldown - clampedDt);
    this.homeAiCooldown = Math.max(0, this.homeAiCooldown - clampedDt);
    this.awayAiCooldown = Math.max(0, this.awayAiCooldown - clampedDt);
    this.homeCounterTimer = Math.max(0, this.homeCounterTimer - clampedDt);

    // Track real minutes played per active footballer & injury cooldowns
    const matchDeltaMin = (clampedDt / this.durationSeconds) * 90;
    for (const p of this.players) {
      if (!p.redCard) {
        const perf = this.getOrCreatePerf(p);
        perf.minutesPlayed += matchDeltaMin;
      }
      if (p.injuryTimer && p.injuryTimer > 0) {
        p.injuryTimer = Math.max(0, p.injuryTimer - clampedDt);
      }
    }
    if (this.injuryAlert) {
      this.injuryAlert.timer -= clampedDt;
      if (this.injuryAlert.timer <= 0) this.injuryAlert = null;
    }
    // Dynamic mid-match weather transition
    if (!this.demoMode) {
      const wStep = stepDynamicWeather(this.weather, this.getMinute(), clampedDt);
      if (wStep.changed && wStep.nextLabel) {
        this.pushEvent('weather_change', `Cambio climático en el estadio: ${wStep.nextLabel}.`);
      }
    }
    this.awayCounterTimer = Math.max(0, this.awayCounterTimer - clampedDt);
    this.updateDynamicTactics();

    this.stepExitingPlayers(clampedDt);

    // Update referee advantage timer
    if (this.advantage) {
      this.advantage.timer -= clampedDt;
      const teamLostBall = this.ball.ownerId !== null && !this.ball.ownerId.startsWith(this.advantage.beneficiary);
      if (teamLostBall) {
        const adv = this.advantage;
        this.advantage = null;
        this.awardFoul(adv.foulerId, adv.spotX, adv.spotZ, adv.isPenalty, adv.severity, adv.foulKind, true);
        return;
      }
      if (this.advantage.timer <= 0) {
        this.advantage = null;
      }
    }

    // Record possession time
    if (this.ball.ownerId) {
      if (this.ball.ownerId.startsWith('home')) this.stats.homePossessionTime += clampedDt;
      else this.stats.awayPossessionTime += clampedDt;
    }

    // Check added time announcements & halftime/fulltime
    if (!this.demoMode) {
      const halfDuration = this.durationSeconds * 0.5;
      const extraSimSec = (this.addedTime / 90) * this.durationSeconds;

      if (this.half === 1 && !this.addedTimeAnnouncedHalf1 && this.elapsedSimSeconds >= halfDuration * 0.96) {
        this.addedTimeAnnouncedHalf1 = true;
        this.showAddedTimeBadge = true;
        this.fourthOfficialBoard = { kind: 'added_time', addedMinutes: this.addedTime, timer: 4.5 };
        this.pushEvent('added_time', `Se añaden +${this.addedTime}' en la primera parte.`);
        this.pendingSounds.push({ type: 'sub_board', power: 0.65 });
      }
      if (this.half === 2 && !this.addedTimeAnnouncedHalf2 && this.elapsedSimSeconds >= this.durationSeconds * 0.98) {
        this.addedTimeAnnouncedHalf2 = true;
        this.showAddedTimeBadge = true;
        this.fourthOfficialBoard = { kind: 'added_time', addedMinutes: this.addedTime, timer: 4.5 };
        this.pushEvent('added_time', `Se añaden +${this.addedTime}' de descuento.`);
        this.pendingSounds.push({ type: 'sub_board', power: 0.65 });
      }
      if (this.half === 1 && this.elapsedSimSeconds >= halfDuration + extraSimSec * 0.25) {
        // Record who had the ball at the end of 1st half so the RIVAL kicks off the 2nd half!
        if (this.ball.ownerId) {
          this.lastHalfPossessionTeam = this.ball.ownerId.startsWith('home') ? 'home' : 'away';
        } else if (this.ball.lastTouchTeam) {
          this.lastHalfPossessionTeam = this.ball.lastTouchTeam;
        } else {
          this.lastHalfPossessionTeam = 'home';
        }
        this.status = 'halftime';
        this.bannerText = 'DESCANSO';
        this.bannerSubtext = `${this.homeClub.shortName} ${this.homeScore} — ${this.awayScore} ${this.awayClub.shortName}`;
        this.pushEvent('halftime', 'Final de la primera parte.');
        this.pendingSounds.push({ type: 'whistle', power: 1 });
        this.crowdIntensity = 0.45;
        return;
      }
      if (this.half === 2 && this.elapsedSimSeconds >= this.durationSeconds + extraSimSec * 0.35) {
        if (this.homeScore === this.awayScore) {
          this.startPenaltyShootout();
          return;
        }
        this.status = 'fulltime';
        this.bannerText = 'FINAL DEL PARTIDO';
        this.bannerSubtext = `${this.homeClub.shortName} ${this.homeScore} — ${this.awayScore} ${this.awayClub.shortName}`;
        this.pushEvent('fulltime', '¡Pitido final!');
        this.pendingSounds.push({ type: 'whistle', power: 1.0 });
        this.pendingSounds.push({ type: 'cheer', power: 0.9 });
        this.crowdIntensity = 0.85;
        return;
      }
    } else if (this.elapsedSimSeconds > this.durationSeconds) {
      this.elapsedSimSeconds = 0;
    }

    // Active player switching
    if (homeInput.switchPressed) this.homeActiveIdx = this.findClosestOutfieldIndex('home', this.homeActiveIdx);
    else if (!this.demoMode && this.ball.ownerId?.startsWith('home')) {
      const idx = this.players.findIndex((p) => p.id === this.ball.ownerId);
      if (idx >= 0 && idx < 11 && !this.players[idx].redCard) this.homeActiveIdx = idx;
    } else if (!this.demoMode && !this.ball.ownerId) {
      const nearest = this.findClosestOutfieldIndex('home', -1);
      const cur = this.players[this.homeActiveIdx];
      const best = this.players[nearest];
      if (cur && best && (cur.redCard || Math.hypot(best.x - this.ball.x, best.z - this.ball.z) + 4.5 < Math.hypot(cur.x - this.ball.x, cur.z - this.ball.z))) {
        this.homeActiveIdx = nearest;
      }
    } else if (!this.demoMode && homeInput.pressHeld && this.canTeamPress('home')) {
      const owner =
        this.ball.ownerId && !this.ball.ownerId.startsWith('home')
          ? this.players.find((o) => o.id === this.ball.ownerId && !o.redCard) ?? null
          : null;
      const receiver =
        !owner && this.pendingPass?.targetId && this.pendingPass.team !== 'home'
          ? this.players.find((o) => o.id === this.pendingPass?.targetId && !o.redCard) ?? null
          : null;
      const focusX = owner ? owner.x : receiver ? receiver.x * 0.55 + this.ball.x * 0.45 : this.ball.x;
      const focusZ = owner ? owner.z : receiver ? receiver.z * 0.55 + this.ball.z * 0.45 : this.ball.z;
      const nearest = this.findClosestOutfieldIndex('home', -1);
      const cur = this.players[this.homeActiveIdx];
      const best = this.players[nearest];
      if (cur && best) {
        const dCur = Math.hypot(cur.x - focusX, cur.z - focusZ);
        const dBest = Math.hypot(best.x - focusX, best.z - focusZ);
        if (cur.redCard || (dCur > 6.0 && dBest + 4.0 < dCur)) {
          this.homeActiveIdx = nearest;
        }
      }
    }
    if (this.onlineMode) {
      if (awayInput.switchPressed) this.awayActiveIdx = this.findClosestOutfieldIndex('away', this.awayActiveIdx);
      else if (this.ball.ownerId?.startsWith('away')) {
        const idx = this.players.findIndex((p) => p.id === this.ball.ownerId);
        if (idx >= 11 && !this.players[idx].redCard) this.awayActiveIdx = idx;
      }
    }

    if (!this.demoMode) {
      if (homeInput.shootHeld) this.shotCharge = Math.min(1, this.shotCharge + clampedDt * 1.45);
      else if (homeInput.shootReleasedPower <= 0) this.shotCharge = Math.max(0, this.shotCharge - clampedDt * 4);
      this.curveValue = homeInput.curve;
    }

    const homeAttackZ = this.getAttackGoalZ('home');
    const chaserHome = this.findClosestOutfieldIndex('home', -1);
    const chaserAway = this.findClosestOutfieldIndex('away', -1);
    const secondPresserHome = this.findClosestOutfieldIndex('home', chaserHome);
    const secondPresserAway = this.findClosestOutfieldIndex('away', chaserAway);
    const homeTeamHasBall = Boolean(this.ball.ownerId?.startsWith('home'));
    const awayTeamHasBall = Boolean(this.ball.ownerId?.startsWith('away'));
    const homeDefLineZ = this.computeDefensiveLineZ('home');
    const awayDefLineZ = this.computeDefensiveLineZ('away');

    // Step all players
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (p.redCard) continue;

      p.kickTimer = Math.max(0, p.kickTimer - clampedDt);
      p.tackleTimer = Math.max(0, p.tackleTimer - clampedDt);
      p.tackleCooldown = Math.max(0, p.tackleCooldown - clampedDt);
      p.diveTimer = Math.max(0, p.diveTimer - clampedDt);
      p.stunTimer = Math.max(0, p.stunTimer - clampedDt);
      p.headerTimer = Math.max(0, p.headerTimer - clampedDt);
      p.volleyTimer = Math.max(0, p.volleyTimer - clampedDt);
      p.fallTimer = Math.max(0, p.fallTimer - clampedDt);
      p.protestTimer = Math.max(0, p.protestTimer - clampedDt);
      p.throwInTimer = Math.max(0, p.throwInTimer - clampedDt);
      p.gkRecoverTimer = Math.max(0, p.gkRecoverTimer - clampedDt);
      if ((p.receiveTimer ?? 0) > 0) p.receiveTimer = Math.max(0, (p.receiveTimer ?? 0) - clampedDt);
      p.shielding = false;
      if (p.roleIndex === 0) {
        const holdT = Math.max(0, (this.gkHoldTimers[p.id] ?? 0) - clampedDt);
        this.gkHoldTimers[p.id] = holdT;
        if (holdT > 0 && this.ball.ownerId === p.id) {
          p.gkAction = 'catch';
        } else if (p.diveTimer <= 0 && p.gkRecoverTimer <= 0) {
          p.gkAction = 'none';
        }
      }

      const isHomeHuman = !this.demoMode && p.team === 'home' && i === this.homeActiveIdx;
      const isAwayHuman = this.onlineMode && p.team === 'away' && i === this.awayActiveIdx;

      if (p.stunTimer > 0 || p.fallTimer > 0 || p.diveTimer > 0) {
        p.vx *= Math.exp(-5 * clampedDt);
        p.vz *= Math.exp(-5 * clampedDt);
        p.x += p.vx * clampedDt;
        p.z += p.vz * clampedDt;
        p.animState = p.diveTimer > 0 ? 'gk' : 'fall';
        continue;
      }

      if (p.roleIndex === 0) {
        this.stepGoalkeeperAI(p, clampedDt, this.getDefendGoalZ(p.team));
      } else if (isHomeHuman) {
        this.stepHumanPlayer(p, homeInput, clampedDt, homeAttackZ);
      } else if (isAwayHuman) {
        this.stepHumanPlayer(p, awayInput, clampedDt, -homeAttackZ);
      } else {
        const isPrimary = i === (p.team === 'home' ? chaserHome : chaserAway);
        const teamProfile = this.getTeamProfile(p.team);
        const isSecondaryPress =
          !isPrimary &&
          i === (p.team === 'home' ? secondPresserHome : secondPresserAway) &&
          !(p.team === 'home' ? homeTeamHasBall : awayTeamHasBall) &&
          Math.hypot(this.ball.x - p.x, this.ball.z - p.z) < teamProfile.secondaryPressRadius;
        this.stepOutfieldAI(
          p,
          clampedDt,
          p.team === 'home' ? homeAttackZ : -homeAttackZ,
          isPrimary,
          isSecondaryPress,
          p.team === 'home' ? homeDefLineZ : awayDefLineZ,
        );
      }

      // Preserve defensive press stance when actively pressing
      const wasPressing = p.animState === 'press';
      const hasBallNow = this.ball.ownerId === p.id;
      const sp = Math.hypot(p.vx, p.vz);
      if (hasBallNow && p.roleIndex > 0 && sp < 4.4) {
        const oppClose = this.players.some(
          (o) => o.team !== p.team && !o.redCard && Math.hypot(o.x - p.x, o.z - p.z) < 2.15,
        );
        if (oppClose) p.shielding = true;
      }
      // Set rich visual animation state
      if (p.roleIndex === 0) p.animState = 'gk';
      else if (p.headerTimer > 0) p.animState = 'header';
      else if (p.volleyTimer > 0) p.animState = 'volley';
      else if (p.tackleTimer > 0) p.animState = 'tackle';
      else if (p.throwInTimer > 0) p.animState = 'throw_in';
      else if (p.protestTimer > 0) p.animState = 'protest';
      else if (p.kickTimer > 0) p.animState = 'kick';
      else if ((p.receiveTimer ?? 0) > 0) p.animState = 'receive';
      else if (p.shielding) p.animState = 'shield';
      else if (hasBallNow && sp > 0.4) p.animState = 'dribble';
      else if (wasPressing && sp > 0.35) p.animState = 'press';
      else if (p.stamina < 32 && sp < 5.5) p.animState = 'tired';
      else if (sp > 6.8) p.animState = 'sprint';
      else if (sp > 4.2) p.animState = 'run';
      else if (sp > 2.2) p.animState = 'jog';
      else if (sp > 0.35) p.animState = 'walk';
      else p.animState = 'idle';
    }

    this.stepReferee(clampedDt);
    resolvePlayerCollisions(this.players);

    // Ball-to-body natural deflection & shot blocking (prevents clipping on mid-air shots/passes)
    if (!this.ball.ownerId) {
      const bSpeed = Math.hypot(this.ball.vx, this.ball.vy, this.ball.vz);
      if (bSpeed > 10.5) {
        const recentKick = this.elapsedSimSeconds - this.lastKickTimestamp < 0.16;
        for (const p of this.players) {
          if (p.roleIndex === 0 || p.redCard) continue;
          if (recentKick && p.id === this.ball.lastTouchPlayerId) continue;
          if (resolveBallBodyCollision(this.ball, p)) {
            if (this.activeShotTeam && p.team !== this.activeShotTeam && bSpeed > 13.0) {
              if (p.team === 'home') this.stats.homeBlocks = (this.stats.homeBlocks ?? 0) + 1;
              else this.stats.awayBlocks = (this.stats.awayBlocks ?? 0) + 1;
              this.gkResolvedShotId = this.activeShotId;
              this.activeShotTeam = null;
            }
            this.pendingPass = null;
            this.pendingSounds.push({ type: 'bounce', power: 0.45 });
            break;
          }
        }
      }
    }

    const homeAttacksPosZ = this.getSideMultiplier() === 1;
    if (this.ball.ownerId) {
      const owner = this.players.find((p) => p.id === this.ball.ownerId && !p.redCard);
      if (owner) {
        const gkHoldingWithHands = owner.roleIndex === 0 && (this.gkHoldTimers[owner.id] ?? 0) > 0;
        const leadDist = gkHoldingWithHands
          ? 0.42
          : 0.68 + Math.min(0.28, Math.hypot(owner.vx, owner.vz) * 0.03);
        const tx = owner.x + Math.sin(owner.facing) * leadDist;
        let tz = owner.z + Math.cos(owner.facing) * leadDist;
        if (gkHoldingWithHands) {
          tz = Math.max(-PITCH_HALF_L + 0.55, Math.min(PITCH_HALF_L - 0.55, tz));
        }
        this.ball.x += (tx - this.ball.x) * Math.min(1, clampedDt * 18);
        this.ball.z += (tz - this.ball.z) * Math.min(1, clampedDt * 18);
        this.ball.y = gkHoldingWithHands ? 1.12 : BALL_RADIUS;
        this.ball.vx = owner.vx;
        this.ball.vy = 0;
        this.ball.vz = owner.vz;
        if (!gkHoldingWithHands) {
          const dribbleGoal = checkGoalInside(this.ball, homeAttacksPosZ);
          if (dribbleGoal === 'goal_home' || dribbleGoal === 'goal_away') {
            this.handleGoal(dribbleGoal === 'goal_home' ? 'home' : 'away');
            return;
          }
        }
      } else {
        this.ball.ownerId = null;
      }
    }

    // Gentle direct-to-foot homing steering for active passes (keeps passes crisp for BOTH teams!)
    if (!this.ball.ownerId && this.pendingPass?.targetId) {
      const elapsedPass = this.elapsedSimSeconds - this.pendingPass.startedAt;
      if (elapsedPass > 0 && elapsedPass < 1.9 && !this.pendingPass.isThrough) {
        const target = this.players.find((pl) => pl.id === this.pendingPass?.targetId && !pl.redCard);
        if (target) {
          const footX = target.x + Math.sin(target.facing) * 0.25;
          const footZ = target.z + Math.cos(target.facing) * 0.25;
          const dx = footX - this.ball.x;
          const dz = footZ - this.ball.z;
          const dist = Math.hypot(dx, dz);
          const sp = Math.hypot(this.ball.vx, this.ball.vz);
          if (dist > 0.65 && sp > 3.5) {
            const desiredVx = (dx / dist) * sp;
            const desiredVz = (dz / dist) * sp;
            const blend = Math.min(1, clampedDt * 9.5);
            this.ball.vx += (desiredVx - this.ball.vx) * blend;
            this.ball.vz += (desiredVz - this.ball.vz) * blend;
          }
        }
      }
    }

    const ballRes = stepBallPhysics(this.ball, clampedDt, homeAttacksPosZ, getWeatherModifiers(this.weather));
    if (ballRes.event === 'post') {
      this.pendingSounds.push({ type: 'post', power: Math.min(1, ballRes.impactSpeed / 18) });
      this.pendingSounds.push({ type: 'cheer', power: 0.6 });
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45);
      this.crowdIntensity = Math.min(1, this.crowdIntensity + 0.35);
      this.pushEvent('post', '¡AL PALO!');
    } else if (ballRes.event === 'bounce') {
      this.pendingSounds.push({ type: 'bounce', power: Math.min(0.8, ballRes.impactSpeed / 14) });
    } else if (ballRes.event === 'goal_home' || ballRes.event === 'goal_away') {
      this.handleGoal(ballRes.event === 'goal_home' ? 'home' : 'away');
      return;
    } else if ((ballRes.event === 'out_side' || ballRes.event === 'out_end') && this.outCooldown <= 0) {
      this.handleOutOfBounds(ballRes.event);
      return;
    }

    this.handleBallControlAndInterceptions();
    this.recordReplaySample(clampedDt);
  }

  private stepExitingPlayers(dt: number): void {
    for (const p of this.players) {
      if (!p.exitingPitch) continue;
      const targetX = p.x >= 0 ? PITCH_HALF_W + 2.8 : -PITCH_HALF_W - 2.8;
      const dx = targetX - p.x;
      const step = 4.6 * dt;
      if (Math.abs(dx) <= step) {
        p.x = targetX;
        p.vx = 0;
        p.vz = 0;
        p.exitingPitch = false;
      } else {
        p.vx = Math.sign(dx) * 4.6;
        p.vz = 0;
        p.x += p.vx * dt;
        p.facing = Math.atan2(dx, 0);
        p.stridePhase += 4.6 * dt * 1.9;
      }
    }
  }

  private stepRefereeCall(dt: number): void {
    const call = this.refereeCall;
    if (!call) {
      this.referee.phase = 'none';
      this.status = 'playing';
      return;
    }
    const fouler = this.players.find((p) => p.id === call.foulerId);

    // Gentle player settle & protest animations during stoppage
    for (const p of this.players) {
      if (p.exitingPitch) continue;
      p.vx *= Math.exp(-8 * dt);
      p.vz *= Math.exp(-8 * dt);
      p.fallTimer = Math.max(0, p.fallTimer - dt);
      p.protestTimer = Math.max(0, p.protestTimer - dt);
    }

    if (call.phase === 'running_to_spot') {
      const standX = Math.max(-PITCH_HALF_W + 2, Math.min(PITCH_HALF_W - 2, call.spotX + (call.spotX >= 0 ? -2.1 : 2.1)));
      const standZ = Math.max(-PITCH_HALF_L + 3, Math.min(PITCH_HALF_L - 3, call.spotZ + 0.8));
      const dx = standX - this.referee.x;
      const dz = standZ - this.referee.z;
      const dist = Math.hypot(dx, dz);
      call.phaseTimer -= dt;
      if (dist > 0.7 && call.phaseTimer > 0) {
        const sp = Math.min(10.5, Math.max(6.8, dist * 3.8));
        this.referee.x += (dx / dist) * sp * dt;
        this.referee.z += (dz / dist) * sp * dt;
        this.referee.stridePhase += sp * dt * 2.1;
        this.referee.facing += shortestAngleDelta(this.referee.facing, Math.atan2(dx, dz)) * Math.min(1, 10 * dt);
      } else {
        call.phase = 'whistle';
        call.phaseTimer = 0.42;
        this.referee.phase = 'whistle';
        if (fouler) {
          this.referee.facing = Math.atan2(fouler.x - this.referee.x, fouler.z - this.referee.z);
        }
        this.pendingSounds.push({ type: 'whistle', power: 0.9 });
      }
      return;
    }

    if (call.phase === 'whistle') {
      call.phaseTimer -= dt;
      this.referee.phase = 'whistle';
      if (fouler) {
        this.referee.facing = Math.atan2(fouler.x - this.referee.x, fouler.z - this.referee.z);
      }
      if (call.phaseTimer <= 0) {
        if (!call.cardApplied && fouler) {
          call.cardApplied = true;
          this.applyCardDecision(call, fouler);
        }
        if (call.cardOutcome !== 'none') {
          call.phase = 'show_card';
          call.phaseTimer = 0.95;
          this.referee.phase = 'show_card';
        } else {
          call.phase = 'point_spot';
          call.phaseTimer = 0.55;
          this.referee.phase = 'point_spot';
        }
      }
      return;
    }

    if (call.phase === 'show_card') {
      call.phaseTimer -= dt;
      this.referee.phase = 'show_card';
      if (fouler) {
        this.referee.facing = Math.atan2(fouler.x - this.referee.x, fouler.z - this.referee.z);
      }
      if (call.phaseTimer <= 0) {
        call.phase = 'point_spot';
        call.phaseTimer = 0.55;
        this.referee.phase = 'point_spot';
        this.referee.armRaised = false;
        this.referee.cardColor = null;
        this.referee.facing = Math.atan2(call.spotX - this.referee.x, call.spotZ - this.referee.z);
      }
      return;
    }

    if (call.phase === 'point_spot') {
      call.phaseTimer -= dt;
      this.referee.phase = 'point_spot';
      this.referee.facing = Math.atan2(call.spotX - this.referee.x, call.spotZ - this.referee.z);
      if (call.phaseTimer <= 0) {
        this.referee.phase = 'none';
        this.referee.armRaised = false;
        this.referee.cardColor = null;
        const { victimTeam, isPenalty, spotX, spotZ, cardOutcome, isDoubleYellow, foulerId } = call;
        const fouler = this.players.find((p) => p.id === foulerId);
        // Trigger realistic VAR review occasionally on penalties and direct red cards
        const shouldVar =
          !this.demoMode &&
          !this.onlineMode &&
          this.elapsedSimSeconds > 4 &&
          ((isPenalty && Math.random() < 0.28) || (cardOutcome === 'red' && !isDoubleYellow && Math.random() < 0.35));
        this.refereeCall = null;
        if (shouldVar && fouler) {
          this.startVarReview({
            kind: isPenalty ? 'penalty' : 'red_card',
            team: isPenalty ? victimTeam : fouler.team,
            playerName: fouler.name,
            reason: isPenalty ? 'Posible penal dentro del área' : 'Posible tarjeta roja directa',
            overturnPlanned: Math.random() < 0.28,
            offendingPlayerId: fouler.id,
            spotX,
            spotZ,
            resumeStatus: isPenalty ? 'set_piece_penalty' : 'set_piece_free_kick',
          });
          return;
        }
        if (isPenalty) {
          this.setupSetPiece(
            'penalty',
            victimTeam,
            0,
            this.getAttackGoalZ(victimTeam) - Math.sign(this.getAttackGoalZ(victimTeam)) * 11,
          );
        } else {
          this.setupSetPiece('free_kick', victimTeam, spotX, spotZ);
        }
      }
    }
  }

  private startVarReview(cfg: {
    kind: VarReviewState['kind'];
    team: 'home' | 'away';
    playerName: string;
    reason: string;
    overturnPlanned: boolean;
    offendingPlayerId?: string;
    spotX?: number;
    spotZ?: number;
    goalKind?: 'open' | 'penalty' | 'free_kick';
    resumeStatus: MatchStatus;
  }): void {
    this.varReview = {
      ...cfg,
      decision: 'checking',
      timer: 3.4,
      duration: 3.4,
      resolved: false,
    };
    this.replayFrames = this.replayBuffer.length >= 10 ? [...this.replayBuffer] : [];
    this.replayPlayIdx = 0;
    this.replayKind = 'var';
    this.replayAngle = 'closeup';
    this.status = 'var_review';
    this.bannerText = 'REVISIÓN VAR';
    this.bannerSubtext = cfg.reason;
    this.pendingSounds.push({ type: 'whistle', power: 0.65 });
    this.pushEvent('var_check', `VAR revisando: ${cfg.reason}.`, cfg.team, cfg.playerName);
  }

  private stepVarReview(dt: number): void {
    const varState = this.varReview;
    if (!varState) {
      this.status = 'playing';
      return;
    }
    varState.timer -= dt;
    if (this.replayFrames.length > 0) {
      this.replayPlayIdx = (this.replayPlayIdx + dt * 8.0) % this.replayFrames.length;
      const frame = this.replayFrames[Math.floor(this.replayPlayIdx)];
      if (frame) {
        this.ball.x = frame.ball[0];
        this.ball.y = frame.ball[1];
        this.ball.z = frame.ball[2];
        for (let i = 0; i < this.players.length && i < frame.players.length; i++) {
          const p = this.players[i];
          const fp = frame.players[i];
          p.x = fp[0]; p.z = fp[1]; p.facing = fp[2];
        }
      }
    }
    if (!varState.resolved && varState.timer <= 1.25) {
      varState.resolved = true;
      varState.decision = varState.overturnPlanned ? 'overturned' : 'confirmed';
      this.bannerText = varState.overturnPlanned ? 'VAR: DECISIÓN CAMBIADA' : 'VAR: DECISIÓN CONFIRMADA';
      this.bannerSubtext = varState.overturnPlanned
        ? varState.kind === 'goal'
          ? 'Gol anulado por fuera de juego'
          : varState.kind === 'penalty'
            ? 'No hay penal · Continúa el juego'
            : 'Tarjeta roja anulada'
        : 'El árbitro mantiene su decisión';
      this.pendingSounds.push({ type: 'whistle', power: 0.8 });
    }
    if (varState.timer <= 0) {
      this.resolveVarOutcome(varState);
    }
  }

  private resolveVarOutcome(varState: VarReviewState): void {
    this.varReview = null;
    this.replayFrames = [];
    if (varState.overturnPlanned) {
      this.pushEvent(
        'var_overturned',
        `VAR revierte decisión (${varState.kind === 'goal' ? 'gol anulado' : varState.kind === 'penalty' ? 'penal anulado' : 'roja anulada'}).`,
        varState.team,
        varState.playerName,
      );
      if (varState.kind === 'goal') {
        if (varState.team === 'home') this.homeScore = Math.max(0, this.homeScore - 1);
        else this.awayScore = Math.max(0, this.awayScore - 1);
        const opp: 'home' | 'away' = varState.team === 'home' ? 'away' : 'home';
        this.bannerText = 'GOL ANULADO';
        this.bannerSubtext = 'Tiro libre por fuera de juego';
        this.setupSetPiece('free_kick', opp, 0, this.getAttackGoalZ(varState.team) - Math.sign(this.getAttackGoalZ(varState.team)) * 12);
        return;
      }
      if (varState.kind === 'red_card' && varState.offendingPlayerId) {
        const offender = this.players.find((p) => p.id === varState.offendingPlayerId);
        if (offender) {
          offender.redCard = false;
          offender.exitingPitch = false;
          if (offender.yellowCards < 1) offender.yellowCards = 1;
          if (offender.team === 'home') this.stats.homeRedCards = Math.max(0, this.stats.homeRedCards - 1);
          else this.stats.awayRedCards = Math.max(0, this.stats.awayRedCards - 1);
        }
      }
      if (varState.kind === 'penalty') {
        const opp: 'home' | 'away' = varState.team === 'home' ? 'away' : 'home';
        this.bannerText = null;
        this.bannerSubtext = null;
        this.setupSetPiece('goal_kick', opp, 0, this.getDefendGoalZ(opp) - Math.sign(this.getDefendGoalZ(opp)) * 5.5);
        return;
      }
      this.setupSetPiece('free_kick', varState.team === 'home' ? 'away' : 'home', varState.spotX ?? 0, varState.spotZ ?? 0);
      return;
    }

    // Confirmed
    this.pushEvent('var_confirmed', 'VAR confirma la decisión del árbitro.', varState.team, varState.playerName);
    if (varState.kind === 'goal') {
      if (!this.demoMode && this.replayBuffer.length >= 12) {
        this.replayFrames = [...this.replayBuffer];
        this.replayPlayIdx = 0;
        this.replayKind = 'goal';
        this.replayAngle = 'behind_goal';
        this.status = 'replay';
        this.bannerText = '¡GOL CONFIRMADO!';
        this.bannerSubtext = varState.playerName;
      } else {
        this.finishGoalCycle();
      }
      return;
    }
    if (varState.kind === 'penalty') {
      this.setupSetPiece(
        'penalty',
        varState.team,
        0,
        this.getAttackGoalZ(varState.team) - Math.sign(this.getAttackGoalZ(varState.team)) * 11,
      );
      return;
    }
    this.setupSetPiece('free_kick', varState.team === 'home' ? 'away' : 'home', varState.spotX ?? 0, varState.spotZ ?? 0);
  }

  private applyCardDecision(call: RefereeCallState, fouler: FieldPlayerState): void {
    const label = FOUL_LABELS[call.foulKind];
    const penaltySuffix = call.isPenalty ? ' · Penal' : '';
    const advSuffix = call.fromAdvantage ? ' (tras ventaja)' : '';

    if (call.cardOutcome === 'red') {
      if (call.isDoubleYellow) {
        fouler.yellowCards = Math.min(2, fouler.yellowCards + 1);
      }
      fouler.redCard = true;
      fouler.exitingPitch = true;
      const fPerf = this.getOrCreatePerf(fouler);
      fPerf.redCard = true;
      if (call.isDoubleYellow) fPerf.yellowCards = Math.min(2, fPerf.yellowCards + 1);
      if (fouler.team === 'home') this.stats.homeRedCards++;
      else this.stats.awayRedCards++;
      // If active user player is sent off, switch cleanly to another teammate
      if (fouler.team === 'home' && this.players[this.homeActiveIdx]?.id === fouler.id) {
        this.homeActiveIdx = this.findClosestOutfieldIndex('home', this.homeActiveIdx);
      } else if (fouler.team === 'away' && this.players[this.awayActiveIdx]?.id === fouler.id) {
        this.awayActiveIdx = this.findClosestOutfieldIndex('away', this.awayActiveIdx);
      }
      this.referee.armRaised = true;
      this.referee.cardColor = 'red';
      this.referee.cardTimer = 2.6;
      const reason = call.isDoubleYellow
        ? `Doble amarilla · ${label}${penaltySuffix}`
        : `Roja directa · ${label}${penaltySuffix}`;
      this.refereeCard = {
        color: 'red',
        playerName: fouler.name,
        number: fouler.number,
        team: fouler.team,
        reason,
        foulKind: call.foulKind,
        severity: call.severity,
        isPenalty: call.isPenalty,
      };
      this.refereeCardBannerTimer = 3.2;
      this.pushEvent(
        'red_card',
        `¡ROJA para #${fouler.number} ${fouler.name}! (${label})`,
        fouler.team,
        fouler.name,
        call.isDoubleYellow ? { isDoubleYellow: true } : undefined,
      );
      this.addStoppageSeconds(22);
      this.pendingSounds.push({ type: 'card', power: 1.0 });
    } else if (call.cardOutcome === 'yellow') {
      fouler.yellowCards++;
      this.getOrCreatePerf(fouler).yellowCards++;
      if (fouler.team === 'home') this.stats.homeYellowCards++;
      else this.stats.awayYellowCards++;
      this.referee.armRaised = true;
      this.referee.cardColor = 'yellow';
      this.referee.cardTimer = 2.2;
      const reason = `${label}${advSuffix}${penaltySuffix}`;
      this.refereeCard = {
        color: 'yellow',
        playerName: fouler.name,
        number: fouler.number,
        team: fouler.team,
        reason,
        foulKind: call.foulKind,
        severity: call.severity,
        isPenalty: call.isPenalty,
      };
      this.refereeCardBannerTimer = 2.9;
      this.pushEvent('yellow_card', `Amarilla para #${fouler.number} ${fouler.name} (${label}).`, fouler.team, fouler.name);
      this.pendingSounds.push({ type: 'card', power: 0.72 });
    } else {
      const reason = `${label}${advSuffix}${penaltySuffix} · Sin tarjeta`;
      this.refereeCard = {
        color: 'none',
        playerName: fouler.name,
        number: fouler.number,
        team: fouler.team,
        reason,
        foulKind: call.foulKind,
        severity: call.severity,
        isPenalty: call.isPenalty,
      };
      this.refereeCardBannerTimer = 2.4;
      this.pushEvent('foul', `Falta de #${fouler.number} ${fouler.name} (${label}).`, fouler.team, fouler.name);
    }
  }

  private stepReferee(dt: number): void {
    const targetX = Math.max(-PITCH_HALF_W + 4, Math.min(PITCH_HALF_W - 4, this.ball.x * 0.65 - 6.5));
    const targetZ = Math.max(-PITCH_HALF_L + 6, Math.min(PITCH_HALF_L - 6, this.ball.z * 0.72));
    const dx = targetX - this.referee.x;
    const dz = targetZ - this.referee.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.6) {
      const sp = Math.min(6.4, dist * 1.4);
      this.referee.x += (dx / dist) * sp * dt;
      this.referee.z += (dz / dist) * sp * dt;
      this.referee.stridePhase += sp * dt * 1.9;
      this.referee.facing += shortestAngleDelta(this.referee.facing, Math.atan2(dx, dz)) * Math.min(1, 7 * dt);
    } else {
      this.referee.facing += shortestAngleDelta(this.referee.facing, Math.atan2(this.ball.x - this.referee.x, this.ball.z - this.referee.z)) * Math.min(1, 5 * dt);
    }
  }

  private stepSubstitutionAnim(dt: number): void {
    const sub = this.substitutionAnim;
    if (!sub) {
      this.status = 'playing';
      return;
    }
    sub.progress = Math.min(1, sub.progress + dt * 0.58);
    const outPlayer = this.players.find((p) => p.id === sub.outPlayerId);
    if (outPlayer) {
      outPlayer.x = sub.outStartX + (sub.touchlineX - sub.outStartX) * sub.progress;
      outPlayer.z = sub.outStartZ + (sub.touchlineZ - sub.outStartZ) * sub.progress;
      outPlayer.facing = Math.atan2(sub.touchlineX - sub.outStartX, sub.touchlineZ - sub.outStartZ);
      outPlayer.stridePhase += dt * 7.2;
      outPlayer.animState = 'run';
    }
    // Incoming substitute trots onto pitch from touchline crossing halfway line
    const targetX = sub.touchlineX + 8.5;
    sub.inX = sub.touchlineX - 2.6 + (targetX - (sub.touchlineX - 2.6)) * sub.progress;
    sub.inZ = sub.touchlineZ + (0 - sub.touchlineZ) * sub.progress;

    if (sub.progress >= 1) {
      if (outPlayer) {
        this.applySubstitutionSwap(outPlayer, sub.inCard);
        outPlayer.x = sub.touchlineX + 5.5;
        outPlayer.z = 0;
      }
      const resume = sub.resumeStatus;
      this.substitutionAnim = null;
      this.bannerText = null;
      this.bannerSubtext = null;
      this.status = resume === 'paused' ? 'playing' : resume;
    }
  }

  private finishGoalCycle(): void {
    const conceding: 'home' | 'away' = this.scorerTeam === 'home' ? 'away' : 'home';
    this.resetKickoffPositions(conceding, false);
    this.scorerName = null;
    this.scorerId = null;
    this.scorerTeam = null;
    this.pendingGoalVarCheck = null;
    this.bannerText = 'SAQUE DEL CENTRO';
    this.bannerSubtext =
      conceding === 'home'
        ? 'Muévete o pasa para reanudar'
        : `Saca ${this.awayClub.shortName}`;
    this.replayFrames = [];
    this.replayBuffer = [];
    this.status = 'kickoff';
    this.phaseTimer = conceding === 'home' ? 0 : 1.05;
  }

  private recordReplaySample(dt: number): void {
    this.replaySampleAccum += dt;
    if (this.replaySampleAccum < 0.05) return;
    this.replaySampleAccum = 0;
    const frame: ReplayFrame = {
      ball: [this.ball.x, this.ball.y, this.ball.z],
      players: this.players.map((p) => [
        p.x,
        p.z,
        p.facing,
        p.stridePhase,
        p.kickTimer,
        p.diveTimer,
        p.tackleTimer,
        p.vx,
        p.vz,
        p.headerTimer,
        p.volleyTimer,
        p.fallTimer,
      ]),
    };
    this.replayBuffer.push(frame);
    if (this.replayBuffer.length > REPLAY_BUFFER_MAX) this.replayBuffer.shift();
  }

  private handleGoal(scoringTeam: 'home' | 'away'): void {
    if (this.status === 'goal' || this.status === 'replay') return;
    if (scoringTeam === 'home') this.homeScore++;
    else this.awayScore++;
    const lastPlayer = this.players.find((p) => p.id === this.ball.lastTouchPlayerId);
    const scorer =
      lastPlayer && lastPlayer.team === scoringTeam
        ? lastPlayer
        : scoringTeam === 'home'
          ? this.players[9]
          : this.players[20];
    this.scorerName = scorer?.name ?? 'Jugador';
    this.scorerId = scorer?.id ?? null;
    this.scorerTeam = scoringTeam;
    this.status = 'goal';
    // Give the full celebration room to breathe before replay starts
    this.phaseTimer = this.demoMode ? 1.5 : 3.6;
    this.pendingGoalVarCheck = null;
    this.hitstopTimer = 0.055;
    this.shakeTrauma = 0.85;
    this.crowdIntensity = 1.0;
    this.addStoppageSeconds(24);
    const origin =
      this.lastShotOrigin &&
      this.lastShotOrigin.team === scoringTeam &&
      this.elapsedSimSeconds <= this.lastShotOrigin.expiresAt
        ? this.lastShotOrigin.kind
        : 'open';
    this.lastShotOrigin = null;
    const goalTag = origin === 'penalty' ? ' (Pen.)' : origin === 'free_kick' ? ' (TL)' : '';
    this.bannerText = '¡GOOOOL!';
    this.bannerSubtext = `${this.scorerName}${goalTag} · ${scoringTeam === 'home' ? this.homeClub.shortName : this.awayClub.shortName}`;
    this.pushEvent('goal', `¡Gol de ${this.scorerName}${goalTag}!`, scoringTeam, this.scorerName, {
      goalKind: origin,
    });
    // Record goal, assist & goalkeeper conceded stat
    if (scorer) this.getOrCreatePerf(scorer).goals++;
    if (
      this.lastPassInfo &&
      this.lastPassInfo.team === scoringTeam &&
      this.lastPassInfo.passerId !== scorer?.id &&
      this.elapsedSimSeconds <= this.lastPassInfo.expiresAt
    ) {
      const assister = this.players.find((pl) => pl.id === this.lastPassInfo?.passerId);
      if (assister) this.getOrCreatePerf(assister).assists++;
    }
    const concedingGk = this.players.find((pl) => pl.team !== scoringTeam && pl.roleIndex === 0);
    if (concedingGk) this.getOrCreatePerf(concedingGk).goalsConceded++;

    this.pendingSounds.push({ type: 'goal', power: 1 });
    this.ball.ownerId = null;

    // Trigger varied non-repeating team celebrations (including crowd runs & group hugs)
    const styles: CelebrateStyle[] = ['slide', 'arms_up', 'crowd_run', 'group', 'fist', 'individual'];
    const mainIdx = (this.lastCelebrateIdx + 1 + Math.floor(Math.random() * 2)) % styles.length;
    this.lastCelebrateIdx = mainIdx;
    const mainStyle = styles[mainIdx];
    const cornerX = (scorer?.x ?? 0) >= 0 ? PITCH_HALF_W - 4.5 : -PITCH_HALF_W + 4.5;
    const cornerZ = Math.sign(this.getAttackGoalZ(scoringTeam)) * (PITCH_HALF_L - 5.5);

    for (const p of this.players) {
      if (p.team === scoringTeam && !p.redCard) {
        p.celebrateTimer = this.demoMode ? 1.45 : 3.55;
        p.animState = 'celebrate';
        if (p.id === scorer?.id) {
          p.celebrateStyle = mainStyle;
          p.celebrateTargetX = mainStyle === 'crowd_run' ? cornerX : scorer.x * 0.7;
          p.celebrateTargetZ = mainStyle === 'crowd_run' ? cornerZ : scorer.z;
        } else {
          const dist = Math.hypot(p.x - (scorer?.x ?? 0), p.z - (scorer?.z ?? 0));
          p.celebrateStyle = dist < 14 ? 'group' : styles[(mainIdx + p.roleIndex) % styles.length];
          p.celebrateTargetX = dist < 18 ? (scorer?.x ?? 0) + (p.roleIndex % 2 === 0 ? 1.8 : -1.8) : undefined;
          p.celebrateTargetZ = dist < 18 ? (scorer?.z ?? 0) + (p.roleIndex % 3 - 1) * 1.4 : undefined;
        }
      } else if (!p.redCard) {
        p.protestTimer = Math.random() < 0.35 ? 1.4 : 0;
        p.animState = p.protestTimer > 0 ? 'protest' : 'idle';
        p.celebrateTargetX = undefined;
        p.celebrateTargetZ = undefined;
      }
    }

    // Selective VAR check for dubious open-play goals — always run AFTER celebration finishes
    if (
      !this.demoMode &&
      !this.onlineMode &&
      origin === 'open' &&
      this.elapsedSimSeconds > 8 &&
      Math.random() < 0.16 &&
      scorer
    ) {
      this.pendingGoalVarCheck = {
        kind: 'goal',
        team: scoringTeam,
        playerName: scorer.name,
        reason: 'Posible fuera de juego en la jugada del gol',
        overturnPlanned: Math.random() < 0.25,
        goalKind: origin,
        resumeStatus: 'goal',
      };
    }
  }

  private handleOutOfBounds(kind: 'out_side' | 'out_end'): void {
    this.outCooldown = 0.9;
    const lastTeam: 'home' | 'away' = this.ball.lastTouchTeam ?? 'home';
    const opp: 'home' | 'away' = lastTeam === 'home' ? 'away' : 'home';

    if (this.demoMode) {
      // Quick restart during menu background demo
      const rx = Math.max(-PITCH_HALF_W + 2, Math.min(PITCH_HALF_W - 2, this.ball.x));
      const rz = Math.max(-PITCH_HALF_L + 6, Math.min(PITCH_HALF_L - 6, this.ball.z));
      this.ball.x = rx;
      this.ball.y = BALL_RADIUS;
      this.ball.z = rz;
      this.ball.vx = 0;
      this.ball.vy = 0;
      this.ball.vz = 0;
      this.ball.ownerId = null;
      return;
    }

    this.lastPassOffside = null;
    this.lastShotOrigin = null;
    if (kind === 'out_side') {
      const sideX = Math.sign(this.ball.x || 1) * (PITCH_HALF_W - 0.5);
      const sideZ = Math.max(-PITCH_HALF_L + 3, Math.min(PITCH_HALF_L - 3, this.ball.z));
      this.setupSetPiece('throw_in', opp, sideX, sideZ);
      return;
    }

    // End line: corner if defending team touched it last, else goal kick
    const endSign = Math.sign(this.ball.z || 1);
    const homeDefendsEnd = Math.sign(this.getDefendGoalZ('home')) === endSign;
    const defendingTeam: 'home' | 'away' = homeDefendsEnd ? 'home' : 'away';
    if (lastTeam === defendingTeam) {
      const attackingTeam: 'home' | 'away' = defendingTeam === 'home' ? 'away' : 'home';
      const cornerX = Math.sign(this.ball.x || 1) * (PITCH_HALF_W - 1.0);
      const cornerZ = endSign * (PITCH_HALF_L - 1.0);
      this.setupSetPiece('corner', attackingTeam, cornerX, cornerZ);
    } else {
      const gkSpotZ = endSign * (PITCH_HALF_L - 5.5);
      this.setupSetPiece('goal_kick', defendingTeam, Math.sign(this.ball.x || 1) * 3.5, gkSpotZ);
    }
  }

  public setupSetPiece(kind: SetPieceKind, team: 'home' | 'away', spotX: number, spotZ: number): void {
    const opp: 'home' | 'away' = team === 'home' ? 'away' : 'home';
    const attackZ = this.getAttackGoalZ(team);
    const attackSign = Math.sign(attackZ);
    const defendZ = -attackZ;
    const side = this.getSideMultiplier();

    this.ball.x = spotX;
    this.ball.y = BALL_RADIUS;
    this.ball.z = spotZ;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.spinX = 0;
    this.ball.spinY = 0;
    this.ball.spinZ = 0;
    this.ball.ownerId = null;
    this.pendingPass = null;
    this.activeShotTeam = null;
    this.gkResolvedShotId = this.activeShotId;

    // Pick appropriate taker
    const candidates = this.players.filter((p) => p.team === team && !p.redCard);
    let taker = candidates[0];
    if (kind === 'goal_kick') {
      taker = candidates.find((p) => p.roleIndex === 0) ?? candidates[0];
    } else if (kind === 'penalty') {
      taker = candidates.sort((a, b) => b.shootStat - a.shootStat)[0] ?? candidates[0];
    } else if (kind === 'corner' || kind === 'free_kick') {
      taker = candidates.filter((p) => p.roleIndex > 0).sort((a, b) => b.passStat - a.passStat)[0] ?? candidates[0];
    } else {
      taker = candidates
        .filter((p) => p.roleIndex > 0)
        .sort((a, b) => Math.hypot(a.x - spotX, a.z - spotZ) - Math.hypot(b.x - spotX, b.z - spotZ))[0] ?? candidates[0];
    }

    const wallPlayerIds: string[] = [];
    let hasWall = false;

    // Freeze & position every player cleanly
    for (const p of this.players) {
      if (p.redCard) continue;
      p.vx = 0;
      p.vz = 0;
      p.tackleTimer = 0;
      p.diveTimer = 0;
      p.stunTimer = 0;
      p.fallTimer = 0;
      p.kickTimer = 0;
      p.animState = 'set_piece_wait';
    }

    if (kind === 'corner') {
      if (team === 'home') this.stats.homeCorners++;
      else this.stats.awayCorners++;
      this.crowdIntensity = Math.min(1, this.crowdIntensity + 0.25);
      const boxZ = attackZ - attackSign * 11.5;
      const boxSide = Math.sign(spotX || 1);
      const attSpots = [
        { x: -boxSide * 5.5, z: attackZ - attackSign * 6.5 },
        { x: 0, z: attackZ - attackSign * 11.0 },
        { x: boxSide * 4.5, z: attackZ - attackSign * 6.2 },
        { x: -boxSide * 10.5, z: boxZ - attackSign * 2.5 },
        { x: 0, z: attackZ - attackSign * 18.5 },
      ];
      let attIdx = 0;
      let defIdx = 0;
      for (const p of this.players) {
        if (p.redCard || p.id === taker.id) continue;
        if (p.team === opp && p.roleIndex === 0) {
          p.x = boxSide * 1.4;
          p.z = attackZ - attackSign * 1.4;
          p.facing = Math.atan2(spotX - p.x, spotZ - p.z);
        } else if (p.team === team && p.roleIndex > 0) {
          if (attIdx < attSpots.length) {
            p.x = attSpots[attIdx].x;
            p.z = attSpots[attIdx].z;
            p.facing = Math.atan2(-p.x, attackZ - p.z);
            attIdx++;
          } else {
            // Stay back on counter-attack guard
            p.x = (attIdx - 5) * 9 - 8;
            p.z = defendZ * 0.35;
            p.facing = Math.atan2(spotX - p.x, spotZ - p.z);
            attIdx++;
          }
        } else if (p.team === opp && p.roleIndex > 0) {
          if (defIdx < attSpots.length) {
            const target = attSpots[defIdx];
            p.x = target.x + Math.sign(spotX - target.x) * 1.1;
            p.z = target.z + attackSign * 1.15;
            p.facing = Math.atan2(spotX - p.x, spotZ - p.z);
          } else {
            p.x = (defIdx - 5) * 10 - 12;
            p.z = attackZ - attackSign * 26;
            p.facing = Math.atan2(spotX - p.x, spotZ - p.z);
          }
          defIdx++;
        } else if (p.team === team && p.roleIndex === 0) {
          p.x = 0;
          p.z = defendZ + attackSign * 2.5;
        }
      }
      taker.x = spotX + Math.sign(spotX || 1) * 0.85;
      taker.z = spotZ + Math.sign(spotZ || 1) * 0.85;
      taker.facing = Math.atan2(-spotX, attackZ - attackSign * 9 - spotZ);
      this.pushEvent('corner', `Córner para ${team === 'home' ? this.homeClub.shortName : this.awayClub.shortName}.`, team);
      this.bannerText = 'CÓRNER';
      this.bannerSubtext = team === 'home' ? 'Apunta y pulsa PASE / TIRO' : `${this.awayClub.shortName} prepara el lanzamiento`;
    } else if (kind === 'free_kick') {
      const distToGoal = Math.hypot(spotX, attackZ - spotZ);
      const needsWall = distToGoal < 36;
      const toGoalX = (0 - spotX) / (distToGoal || 1);
      const toGoalZ = (attackZ - spotZ) / (distToGoal || 1);
      const perpX = -toGoalZ;
      const perpZ = toGoalX;
      const oppOutfield = this.players.filter((p) => p.team === opp && !p.redCard && p.roleIndex > 0);
      const wallCount = needsWall ? Math.min(4, oppOutfield.length) : 0;
      if (wallCount > 0) {
        hasWall = true;
        for (let i = 0; i < wallCount; i++) {
          const wp = oppOutfield[i];
          const offset = (i - (wallCount - 1) * 0.5) * 0.92;
          wp.x = spotX + toGoalX * 9.15 + perpX * offset;
          wp.z = spotZ + toGoalZ * 9.15 + perpZ * offset;
          wp.facing = Math.atan2(-toGoalX, -toGoalZ);
          wallPlayerIds.push(wp.id);
        }
      }
      // Position remaining players cleanly outside 9.15m circle
      for (const p of this.players) {
        if (p.redCard || p.id === taker.id || wallPlayerIds.includes(p.id)) continue;
        if (p.roleIndex === 0) {
          p.x = p.team === opp ? Math.max(-GOAL_HALF_W * 0.7, Math.min(GOAL_HALF_W * 0.7, -spotX * 0.16)) : 0;
          p.z = this.getDefendGoalZ(p.team) + (p.team === opp ? attackSign * 1.4 : -attackSign * 1.8);
          p.facing = Math.atan2(spotX - p.x, spotZ - p.z);
        } else {
          const anchor = getKickoffAnchor(p.team === 'home' ? this.homeFormation : this.awayFormation, p.roleIndex, p.team, side);
          let px = anchor.x;
          let pz = anchor.z + (needsWall && p.team === team && p.roleIndex >= 7 ? attackSign * 18 : 0);
          pz = Math.max(-PITCH_HALF_L + 4, Math.min(PITCH_HALF_L - 4, pz));
          const d = Math.hypot(px - spotX, pz - spotZ);
          if (d < 10.5 && p.team === opp) {
            px = spotX + ((px - spotX) / (d || 1)) * 11.2;
            pz = spotZ + ((pz - spotZ) / (d || 1)) * 11.2;
          }
          p.x = Math.max(-PITCH_HALF_W + 3, Math.min(PITCH_HALF_W - 3, px));
          p.z = Math.max(-PITCH_HALF_L + 4, Math.min(PITCH_HALF_L - 4, pz));
          p.facing = Math.atan2(spotX - p.x, spotZ - p.z);
        }
      }
      taker.x = spotX - toGoalX * 1.1;
      taker.z = spotZ - toGoalZ * 1.1;
      taker.facing = Math.atan2(toGoalX, toGoalZ);
      this.pushEvent('free_kick', `Tiro libre para ${team === 'home' ? this.homeClub.shortName : this.awayClub.shortName}.`, team);
      this.bannerText = 'TIRO LIBRE';
      this.bannerSubtext = team === 'home' ? 'Apunta + efecto Q/Z y pulsa TIRO' : `${this.awayClub.shortName} prepara el disparo`;
    } else if (kind === 'penalty') {
      const penZ = attackZ - attackSign * 11.0;
      this.ball.x = 0;
      this.ball.z = penZ;
      spotX = 0;
      spotZ = penZ;
      this.crowdIntensity = 0.85;
      for (const p of this.players) {
        if (p.redCard || p.id === taker.id) continue;
        if (p.team === opp && p.roleIndex === 0) {
          p.x = 0;
          p.z = attackZ - attackSign * 0.6;
          p.facing = Math.atan2(0, -attackSign);
        } else if (p.team === team && p.roleIndex === 0) {
          p.x = 0;
          p.z = defendZ + attackSign * 2;
        } else {
          // Wait cleanly outside penalty arc
          const spreadX = (p.roleIndex - 5.5) * 4.2;
          p.x = Math.max(-22, Math.min(22, spreadX));
          p.z = attackZ - attackSign * (p.team === opp ? 18.2 : 19.6);
          p.facing = Math.atan2(-p.x, penZ - p.z);
        }
      }
      taker.x = 0;
      taker.z = penZ - attackSign * 1.65;
      taker.facing = Math.atan2(0, attackSign);
      this.pushEvent('penalty', `¡PENAL para ${team === 'home' ? this.homeClub.shortName : this.awayClub.shortName}!`, team);
      this.bannerText = '¡PENAL!';
      this.bannerSubtext = team === 'home' ? 'Elige lado con flechas y pulsa TIRO' : 'Elige hacia dónde se lanza tu portero (Izq/Der)';
    } else if (kind === 'goal_kick') {
      for (const p of this.players) {
        if (p.redCard || p.id === taker.id) continue;
        const anchor = getKickoffAnchor(p.team === 'home' ? this.homeFormation : this.awayFormation, p.roleIndex, p.team, side);
        if (p.team === team) {
          // Teammates spread out to build up
          p.x = Math.max(-PITCH_HALF_W + 5, Math.min(PITCH_HALF_W - 5, anchor.x * 1.15));
          p.z = Math.max(-PITCH_HALF_L + 10, Math.min(PITCH_HALF_L - 10, anchor.z + attackSign * 6));
        } else {
          // Opponents stay outside penalty area ready to press
          p.x = Math.max(-PITCH_HALF_W + 6, Math.min(PITCH_HALF_W - 6, anchor.x));
          const minOutZ = defendZ + attackSign * 19.5;
          p.z = attackSign > 0 ? Math.max(minOutZ, anchor.z) : Math.min(minOutZ, anchor.z);
        }
        p.facing = Math.atan2(spotX - p.x, spotZ - p.z);
      }
      taker.x = spotX;
      taker.z = spotZ - attackSign * 1.1;
      taker.facing = Math.atan2(-spotX * 0.25, attackSign);
      this.pushEvent('goal_kick', `Saque de meta de ${team === 'home' ? this.homeClub.shortName : this.awayClub.shortName}.`, team);
      this.bannerText = 'SAQUE DE META';
      this.bannerSubtext = team === 'home' ? 'Apunta y pulsa PASE / TIRO' : null;
    } else {
      // Throw-in
      const insideSign = -Math.sign(spotX || 1);
      for (const p of this.players) {
        if (p.redCard || p.id === taker.id) continue;
        if (p.roleIndex === 0) continue;
        const d = Math.hypot(p.x - spotX, p.z - spotZ);
        if (d < 4.2 && p.team === opp) {
          p.x += insideSign * 3.2;
        }
        p.facing = Math.atan2(spotX - p.x, spotZ - p.z);
      }
      taker.x = spotX;
      taker.z = spotZ;
      taker.facing = Math.atan2(insideSign, 0);
      this.ball.y = 1.65;
      this.pushEvent('throw_in', `Saque de banda para ${team === 'home' ? this.homeClub.shortName : this.awayClub.shortName}.`, team);
      this.bannerText = 'SAQUE DE BANDA';
      this.bannerSubtext = team === 'home' ? 'Apunta y pulsa PASE' : null;
    }

    if (team === 'home') this.homeActiveIdx = this.players.indexOf(taker);
    else this.awayActiveIdx = this.players.indexOf(taker);

    const distMeters = Math.round(Math.hypot(spotX, this.getAttackGoalZ(team) - spotZ));
    this.setPiece = {
      kind,
      team,
      takerId: taker.id,
      spotX,
      spotZ,
      aimAngle: 0,
      aimPower: kind === 'penalty' ? 0.8 : 0.72,
      aimSide: 0,
      aiWaitTimer: kind === 'penalty' ? 1.5 : kind === 'goal_kick' ? 1.0 : 1.25,
      userDefendingPenaltyDive: 0,
      hasWall,
      wallPlayerIds,
      shotReady: true,
      savedCurve: 0,
      manualTargetX: null,
      manualTargetY: null,
      manualTargetZ: null,
      passTargetPlayerId: null,
      passTargetPlayerName: null,
      passTargetPlayerNumber: null,
      distanceMeters: distMeters,
    };
    this.status =
      kind === 'corner'
        ? 'set_piece_corner'
        : kind === 'free_kick'
          ? 'set_piece_free_kick'
          : kind === 'penalty'
            ? 'set_piece_penalty'
            : kind === 'goal_kick'
              ? 'set_piece_goal_kick'
              : 'set_piece_throw_in';
    this.pendingSounds.push({ type: 'whistle', power: 0.65 });
  }

  private stepSetPieceState(dt: number, homeInput: PlayerInputState, awayInput: PlayerInputState): void {
    const sp = this.setPiece;
    if (!sp) {
      this.status = 'playing';
      return;
    }
    const taker = this.players.find((p) => p.id === sp.takerId);
    if (!taker) {
      this.status = 'playing';
      this.setPiece = null;
      return;
    }

    if (sp.team === 'home') {
      // User manual aiming with arrow / joystick + curve keys
      const aimInput = Math.abs(homeInput.moveZ) > 0.15 ? homeInput.moveZ : homeInput.moveX;
      if (sp.kind === 'penalty') {
        if (Math.abs(aimInput) > 0.15) this.adjustSetPieceAim(aimInput * dt * 1.6);
      } else if (Math.abs(aimInput) > 0.15 || Math.abs(homeInput.curve) > 0.1) {
        this.adjustSetPieceAim((aimInput * 1.35 + homeInput.curve * 0.45) * dt);
        if (Math.abs(homeInput.curve) > 0.1) sp.savedCurve = homeInput.curve;
      }
      if (homeInput.shootHeld) this.shotCharge = Math.min(1, this.shotCharge + dt * 1.35);

      if (homeInput.shootReleasedPower > 0) {
        this.executeSetPiece(homeInput.shootReleasedPower, 'shoot');
      } else if (homeInput.crossPressed) {
        this.executeSetPiece(0.75, 'cross');
      } else if (homeInput.passPressed || homeInput.throughPressed) {
        this.executeSetPiece(0.65, sp.kind === 'corner' ? 'cross' : 'pass');
      }
    } else if (this.onlineMode) {
      const aimInput = Math.abs(awayInput.moveZ) > 0.15 ? awayInput.moveZ : awayInput.moveX;
      if (Math.abs(aimInput) > 0.15) this.adjustSetPieceAim(aimInput * dt * 1.35);
      if (awayInput.shootReleasedPower > 0) this.executeSetPiece(awayInput.shootReleasedPower, 'shoot');
      else if (awayInput.passPressed) this.executeSetPiece(0.68, sp.kind === 'corner' ? 'cross' : 'pass');
    } else {
      // User can choose keeper dive side when defending rival penalty!
      if (sp.kind === 'penalty') {
        const diveAim = Math.abs(homeInput.moveZ) > 0.2 ? homeInput.moveZ : homeInput.moveX;
        if (diveAim < -0.25) sp.userDefendingPenaltyDive = -1;
        else if (diveAim > 0.25) sp.userDefendingPenaltyDive = 1;
      }
      sp.aiWaitTimer -= dt;
      if (sp.aiWaitTimer <= 0) {
        const profile = this.getTeamProfile('away');
        const attackZ = this.getAttackGoalZ('away');
        const distToGoal = Math.hypot(sp.spotX, attackZ - sp.spotZ);
        let mode: 'pass' | 'cross' | 'shoot' = 'pass';
        let aim = (Math.random() - 0.5) * profile.setPieceSpread;
        let power = 0.66 + Math.random() * 0.24;

        if (sp.kind === 'corner') {
          mode = 'cross';
          aim = (Math.random() - 0.5) * (0.35 + profile.setPieceSpread * 0.5);
          power = 0.72 + Math.random() * 0.2;
        } else if (sp.kind === 'penalty') {
          mode = 'shoot';
          const side = Math.random() < 0.5 ? -1 : 1;
          aim = Math.max(-0.92, Math.min(0.92, side * (0.68 - Math.random() * profile.setPieceSpread * 0.65)));
          power = 0.74 + Math.random() * 0.22;
        } else if (sp.kind === 'free_kick') {
          if (distToGoal <= 32.5) {
            mode = 'shoot';
            const side = Math.random() < 0.5 ? -1 : 1;
            aim = side * (0.28 + Math.random() * 0.24) + (Math.random() - 0.5) * profile.setPieceSpread;
            power = Math.min(0.95, 0.72 + distToGoal * 0.006);
          } else if (distToGoal <= 48) {
            mode = 'cross';
            aim = (Math.random() - 0.5) * 0.45;
            power = 0.78;
          } else {
            mode = 'pass';
            aim = (Math.random() - 0.5) * 0.4;
            power = 0.62;
          }
        }
        sp.aimAngle = aim;
        this.executeSetPiece(power, mode);
      }
    }
  }

  private executeSetPiece(power: number, mode: 'pass' | 'cross' | 'shoot'): void {
    const sp = this.setPiece;
    if (!sp) return;
    const taker = this.players.find((p) => p.id === sp.takerId);
    if (!taker) return;
    const attackZ = this.getAttackGoalZ(sp.team);
    const attackSign = Math.sign(attackZ);
    const opp: 'home' | 'away' = sp.team === 'home' ? 'away' : 'home';

    this.ball.ownerId = null;
    this.ball.lastTouchTeam = sp.team;
    this.ball.lastTouchPlayerId = taker.id;
    this.lastKickTimestamp = this.elapsedSimSeconds;
    this.ball.y = sp.kind === 'throw_in' ? 1.65 : BALL_RADIUS;

    if (sp.kind === 'corner') {
      const cornerSide = Math.sign(sp.spotX || 1);
      const targetX = -cornerSide * 2.5 + Math.sin(sp.aimAngle) * 14;
      const targetZ = attackZ - attackSign * (7.5 + (1 - power) * 5.0);
      const curve = sp.savedCurve && Math.abs(sp.savedCurve) > 0.1 ? sp.savedCurve : cornerSide * -0.82;
      const kick = computeCrossVector(this.ball.x, this.ball.z, targetX, targetZ, curve, taker.passStat);
      this.ball.vx = kick.vx;
      this.ball.vy = kick.vy;
      this.ball.vz = kick.vz;
      this.ball.spinX = kick.spinX;
      this.ball.spinY = kick.spinY;
      taker.kickTimer = 0.35;
      if (sp.team === 'home') this.stats.homePassAttempts = (this.stats.homePassAttempts ?? 0) + 1;
      else this.stats.awayPassAttempts = (this.stats.awayPassAttempts ?? 0) + 1;
      this.pendingPass = { team: sp.team, passerId: taker.id, targetId: null, isThrough: false, startedAt: this.elapsedSimSeconds };
      this.pendingSounds.push({ type: 'kick', power: 0.78 });
    } else if (sp.kind === 'free_kick') {
      const fkCurve = sp.savedCurve && Math.abs(sp.savedCurve) > 0.1 ? sp.savedCurve : this.curveValue;
      const useFinesse = Math.abs(fkCurve) > 0.1;
      const passMate =
        mode === 'pass' && sp.passTargetPlayerId
          ? this.players.find(
              (p) => p.id === sp.passTargetPlayerId && p.team === sp.team && !p.redCard && p.id !== taker.id,
            )
          : null;

      if (mode === 'pass' && passMate) {
        const kick = computePassVector(this.ball.x, this.ball.z, passMate.x, passMate.z, 'ground', fkCurve * 0.25, taker.passStat);
        this.ball.vx = kick.vx;
        this.ball.vy = kick.vy;
        this.ball.vz = kick.vz;
        this.ball.spinX = kick.spinX;
        this.ball.spinY = kick.spinY;
        taker.kickTimer = 0.34;
        if (sp.team === 'home') this.stats.homePassAttempts = (this.stats.homePassAttempts ?? 0) + 1;
        else this.stats.awayPassAttempts = (this.stats.awayPassAttempts ?? 0) + 1;
        this.pendingPass = { team: sp.team, passerId: taker.id, targetId: passMate.id, isThrough: false, startedAt: this.elapsedSimSeconds };
        this.pendingSounds.push({ type: 'kick', power: 0.72 });
      } else if (mode === 'shoot' && sp.manualTargetX != null && sp.manualTargetZ != null) {
        const tx = sp.manualTargetX;
        const tz = sp.manualTargetZ;
        const ty = sp.manualTargetY != null && sp.manualTargetY > 0.35 ? sp.manualTargetY : 1.75;
        const dx = tx - this.ball.x;
        const dz = tz - this.ball.z;
        const dist = Math.hypot(dx, dz) || 1;
        const speed = Math.max(20, Math.min(31, 21 + Math.max(0, dist - 14) * 0.42 + power * 4.5));
        const flightT = dist / speed;
        // Compensate gently for Magnus lateral spin so curved shots still bend toward the tapped spot
        const spinY = fkCurve * (useFinesse ? 7.6 : 0);
        const ux = dx / dist;
        const uz = dz / dist;
        const px = -uz;
        const pz = ux;
        const lateralBias = -spinY * 0.24 * flightT;
        const aimDx = dx + px * lateralBias;
        const aimDz = dz + pz * lateralBias;
        const aimDist = Math.hypot(aimDx, aimDz) || 1;
        this.ball.vx = (aimDx / aimDist) * speed;
        this.ball.vz = (aimDz / aimDist) * speed;
        const neededVy = (ty - BALL_RADIUS + 0.5 * 9.81 * flightT * flightT) / Math.max(0.22, flightT);
        this.ball.vy = Math.max(1.8, Math.min(8.2, neededVy));
        this.ball.spinX = -useFinesse ? -1.4 : -2.2;
        this.ball.spinY = spinY;
        taker.kickTimer = 0.36;
        this.registerShot(sp.team, attackZ, 'free_kick');
        this.pendingSounds.push({ type: 'kick', power: 0.88 });
      } else {
        const baseAngle = Math.atan2(-sp.spotX, attackZ - sp.spotZ);
        const finalAngle = baseAngle + sp.aimAngle * 0.55;
        const dirX = Math.sin(finalAngle);
        const dirZ = Math.cos(finalAngle);
        const autoMate = mode === 'pass' ? this.findBestPassTarget(taker, dirX, dirZ, false, 30, true) : null;
        if (mode === 'pass' && autoMate) {
          const kick = computePassVector(this.ball.x, this.ball.z, autoMate.x, autoMate.z, 'ground', 0, taker.passStat);
          this.ball.vx = kick.vx;
          this.ball.vy = kick.vy;
          this.ball.vz = kick.vz;
          this.ball.spinX = kick.spinX;
          this.ball.spinY = kick.spinY;
          this.pendingPass = { team: sp.team, passerId: taker.id, targetId: autoMate.id, isThrough: false, startedAt: this.elapsedSimSeconds };
        } else {
          const kick =
            mode === 'shoot'
              ? computeShotVector(dirX, dirZ, Math.max(0.55, power), useFinesse, fkCurve, taker.shootStat)
              : computePassVector(this.ball.x, this.ball.z, this.ball.x + dirX * 22, this.ball.z + dirZ * 22, 'lofted', fkCurve * 0.6, taker.passStat);
          if (mode === 'shoot') kick.vy = Math.min(kick.vy, 4.4);
          this.ball.vx = kick.vx;
          this.ball.vy = kick.vy;
          this.ball.vz = kick.vz;
          this.ball.spinX = kick.spinX;
          this.ball.spinY = kick.spinY;
          if (mode !== 'shoot') {
            this.pendingPass = { team: sp.team, passerId: taker.id, targetId: null, isThrough: false, startedAt: this.elapsedSimSeconds };
          }
        }
        taker.kickTimer = 0.36;
        if (mode === 'shoot') {
          this.registerShot(sp.team, attackZ, 'free_kick');
        } else {
          if (sp.team === 'home') this.stats.homePassAttempts = (this.stats.homePassAttempts ?? 0) + 1;
          else this.stats.awayPassAttempts = (this.stats.awayPassAttempts ?? 0) + 1;
        }
        this.pendingSounds.push({ type: 'kick', power: 0.85 });
      }
    } else if (sp.kind === 'penalty') {
      if (sp.team === 'home' && sp.manualTargetX != null && sp.manualTargetY != null) {
        const oppGk = this.players.find((p) => p.team === 'away' && p.roleIndex === 0);
        if (oppGk) {
          const diveX = (Math.floor(Math.random() * 3) - 1) * 0.7;
          oppGk.diveDir = Math.sign(diveX) || 1;
          if (Math.abs(diveX) > 0.2) {
            oppGk.diveTimer = 0.54;
            oppGk.gkAction = 'dive_side';
            oppGk.vx = oppGk.diveDir * 7.8;
          }
        }
        const tx = Math.max(-GOAL_HALF_W * 0.94, Math.min(GOAL_HALF_W * 0.94, sp.manualTargetX));
        const ty = Math.max(0.24, Math.min(GOAL_HEIGHT - 0.16, sp.manualTargetY));
        const dx = tx - this.ball.x;
        const dz = attackZ - this.ball.z;
        const dist = Math.hypot(dx, dz) || 1;
        const speed = 26.5;
        const flightT = dist / speed;
        this.ball.vx = (dx / dist) * speed;
        this.ball.vz = (dz / dist) * speed;
        this.ball.vy = Math.max(0.6, Math.min(5.2, (ty - BALL_RADIUS + 0.5 * 9.81 * flightT * flightT) / Math.max(0.18, flightT)));
        this.ball.spinY = (sp.savedCurve ?? 0) * 4.2;
      } else {
        const tx = sp.aimAngle * (GOAL_HALF_W * 1.48);
        const dx = tx - this.ball.x;
        const dz = attackZ - this.ball.z;
        const kick = computeShotVector(dx, dz, Math.max(0.58, power), false, 0.2, taker.shootStat);
        kick.vy = Math.min(3.5, Math.max(1.2, kick.vy));
        this.ball.vx = kick.vx;
        this.ball.vy = kick.vy;
        this.ball.vz = kick.vz;
        this.ball.spinY = kick.spinY;
      }
      taker.kickTimer = 0.38;
      this.registerShot(sp.team, attackZ, 'penalty');
      if (sp.team === 'away') {
        // If user is defending penalty and picked a side, commit keeper dive!
        const homeGk = this.players.find((p) => p.team === 'home' && p.roleIndex === 0);
        if (homeGk && sp.userDefendingPenaltyDive !== 0) {
          homeGk.diveDir = sp.userDefendingPenaltyDive;
          homeGk.diveTimer = 0.56;
          homeGk.gkAction = 'dive_side';
          homeGk.vx = sp.userDefendingPenaltyDive * 7.8;
        }
      }
      this.pendingSounds.push({ type: 'kick', power: 0.92 });
    } else if (sp.kind === 'goal_kick') {
      const baseAngle = Math.atan2(0, attackSign);
      const finalAngle = baseAngle + sp.aimAngle * 0.75;
      const dirX = Math.sin(finalAngle);
      const dirZ = Math.cos(finalAngle);
      const target = this.findBestPassTarget(taker, dirX, dirZ, mode !== 'shoot', 42, true);
      if (target && mode === 'pass') {
        const kick = computePassVector(this.ball.x, this.ball.z, target.x, target.z, 'ground', 0, taker.passStat);
        this.ball.vx = kick.vx;
        this.ball.vy = kick.vy;
        this.ball.vz = kick.vz;
        this.ball.spinY = kick.spinY;
        this.pendingPass = { team: sp.team, passerId: taker.id, targetId: target.id, isThrough: false, startedAt: this.elapsedSimSeconds };
      } else {
        const kick = computeKickVector(dirX, dirZ, Math.max(0.55, power), 0.34, 0, taker.passStat);
        this.ball.vx = kick.vx;
        this.ball.vy = kick.vy;
        this.ball.vz = kick.vz;
        this.pendingPass = { team: sp.team, passerId: taker.id, targetId: null, isThrough: false, startedAt: this.elapsedSimSeconds };
      }
      if (sp.team === 'home') this.stats.homePassAttempts = (this.stats.homePassAttempts ?? 0) + 1;
      else this.stats.awayPassAttempts = (this.stats.awayPassAttempts ?? 0) + 1;
      taker.kickTimer = 0.34;
      this.pendingSounds.push({ type: 'kick', power: 0.75 });
    } else {
      // Throw-in aimed accurately at best nearby teammate
      const baseAngle = Math.atan2(-Math.sign(sp.spotX || 1), 0);
      const finalAngle = baseAngle + sp.aimAngle * 0.75;
      const dirX = Math.sin(finalAngle);
      const dirZ = Math.cos(finalAngle);
      const mate = this.findBestPassTarget(taker, dirX, dirZ, false, 24, false);
      const tx = mate ? mate.x + mate.vx * 0.35 : this.ball.x + dirX * 11;
      const tz = mate ? mate.z + mate.vz * 0.35 : this.ball.z + dirZ * 11;
      const kick = computePassVector(this.ball.x, this.ball.z, tx, tz, 'throw_in', 0, taker.passStat);
      this.ball.vx = kick.vx;
      this.ball.vy = kick.vy;
      this.ball.vz = kick.vz;
      taker.throwInTimer = 0.42;
      taker.animState = 'throw_in';
      if (sp.team === 'home') this.stats.homePassAttempts = (this.stats.homePassAttempts ?? 0) + 1;
      else this.stats.awayPassAttempts = (this.stats.awayPassAttempts ?? 0) + 1;
      this.pendingPass = { team: sp.team, passerId: taker.id, targetId: mate?.id ?? null, isThrough: false, startedAt: this.elapsedSimSeconds };
      this.pendingSounds.push({ type: 'kick', power: 0.38 });
    }

    // Release everyone back to open play
    this.setPiece = null;
    this.status = 'playing';
    this.bannerText = null;
    this.bannerSubtext = null;
    this.shotCharge = 0;
    this.stealCooldown = 0.24;
    this.outCooldown = 0.55;
    this.pendingSounds.push({ type: 'whistle', power: 0.55 });
    // Slightly boost opponent anticipation if user executed corner/FK
    if (opp === 'away' && sp.kind === 'corner') {
      this.crowdIntensity = Math.min(1, this.crowdIntensity + 0.2);
    }
  }

  private awardFoul(
    foulerId: string,
    spotX: number,
    spotZ: number,
    isPenalty: boolean,
    severity: FoulSeverity,
    foulKind: FoulKind = 'illegal_tackle',
    fromAdvantage = false,
  ): void {
    const fouler = this.players.find((p) => p.id === foulerId);
    if (!fouler) return;
    const victimTeam: 'home' | 'away' = fouler.team === 'home' ? 'away' : 'home';

    if (fouler.team === 'home') this.stats.homeFouls++;
    else this.stats.awayFouls++;
    this.getOrCreatePerf(fouler).fouls++;
    this.foulCooldown = 2.2;
    this.pendingPass = null;
    this.ball.ownerId = null;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.addStoppageSeconds(14);
    this.pendingSounds.push({ type: 'whistle', power: 0.85 });
    this.pendingSounds.push({ type: 'boo', power: 0.52 });

    // Realistic injury detection on heavy fouls during live matches
    if (!this.demoMode && !this.onlineMode && severity !== 'light') {
      const injChance = severity === 'grave' ? 0.16 : 0.06;
      if (Math.random() < injChance) {
        const victim = this.players.find(
          (p) => p.team === victimTeam && !p.redCard && p.roleIndex > 0 && Math.hypot(p.x - spotX, p.z - spotZ) < 6.5,
        );
        if (victim) {
          const isSerious = severity === 'grave' && Math.random() < 0.55;
          victim.injurySeverity = isSerious ? 'injured' : 'knock';
          victim.injuryTimer = isSerious ? 45 : 18;
          this.getOrCreatePerf(victim).injuries++;
          if (victim.team === 'home') this.stats.homeInjuries = (this.stats.homeInjuries ?? 0) + 1;
          else this.stats.awayInjuries = (this.stats.awayInjuries ?? 0) + 1;
          const bodyParts = ['tobillo', 'rodilla', 'gemelo', 'muslo'];
          const bodyPart = bodyParts[Math.floor(Math.random() * bodyParts.length)];
          this.injuryAlert = {
            playerId: victim.id,
            playerName: victim.name,
            number: victim.number,
            team: victim.team,
            severity: victim.injurySeverity,
            bodyPart,
            timer: 8.5,
            treated: false,
          };
          this.pushEvent(
            'injury',
            isSerious ? `Lesión muscular de #${victim.number} ${victim.name} (${bodyPart}).` : `Molestia en el ${bodyPart} para #${victim.number} ${victim.name}.`,
            victim.team,
            victim.name,
          );
        }
      }
    }

    // Nearby teammates of the fouler react briefly
    for (const p of this.players) {
      if (p.team === fouler.team && !p.redCard && Math.hypot(p.x - spotX, p.z - spotZ) < 12) {
        p.protestTimer = 1.25;
        p.animState = 'protest';
      }
    }

    const decision = resolveCardFromSeverity(severity, fouler.yellowCards);
    this.refereeCall = {
      foulerId: fouler.id,
      victimTeam,
      spotX,
      spotZ,
      isPenalty,
      foulKind,
      severity,
      cardOutcome: decision.color,
      isDoubleYellow: decision.isDoubleYellow,
      fromAdvantage,
      phase: 'running_to_spot',
      phaseTimer: 0.72,
      cardApplied: false,
    };
    this.referee.phase = 'running_to_spot';
    this.referee.armRaised = false;
    this.referee.cardColor = null;
    this.bannerText = isPenalty ? '¡PENAL!' : 'FALTA';
    this.bannerSubtext = `${FOUL_LABELS[foulKind]} · ${fouler.name}`;
    this.status = 'referee_call';
  }

  private captureOffsideSnapshot(passer: FieldPlayerState): void {
    if (this.demoMode) return;
    const attackZ = this.getAttackGoalZ(passer.team);
    const attackSign = Math.sign(attackZ);
    const opp = this.players.filter((p) => p.team !== passer.team && !p.redCard);
    // 2nd-last defender (usually last outfield defender including GK)
    const sorted = [...opp].sort((a, b) => (b.z - a.z) * attackSign);
    const secondLastZ = sorted[1]?.z ?? sorted[0]?.z ?? 0;
    const lineZ = attackSign > 0 ? Math.max(0, Math.max(secondLastZ, this.ball.z)) : Math.min(0, Math.min(secondLastZ, this.ball.z));

    const offsideIds = new Set<string>();
    for (const mate of this.players) {
      if (mate.team !== passer.team || mate.id === passer.id || mate.redCard) continue;
      const inOppHalf = mate.z * attackSign > 0.5;
      const beyondLine = attackSign > 0 ? mate.z > lineZ + 0.65 : mate.z < lineZ - 0.65;
      if (inOppHalf && beyondLine) offsideIds.add(mate.id);
    }

    if (offsideIds.size > 0) {
      this.lastPassOffside = {
        team: passer.team,
        passerId: passer.id,
        ballZ: this.ball.z,
        defenderLineZ: lineZ,
        offsidePlayerIds: offsideIds,
        active: true,
        expiresAt: this.elapsedSimSeconds + 3.2,
      };
    } else {
      this.lastPassOffside = null;
    }
  }

  private stepHumanPlayer(p: FieldPlayerState, input: PlayerInputState, dt: number, attackZ: number): void {
    const mag = Math.hypot(input.moveX, input.moveZ);
    const hasBall = this.ball.ownerId === p.id;
    const injuryMult = p.injurySeverity === 'injured' ? 0.78 : p.injurySeverity === 'knock' ? 0.91 : 1.0;
    const fatigueFactor = (0.72 + (p.stamina / 100) * 0.28) * injuryMult;
    const baseSpeed = (6.2 + (p.speedStat / 100) * 2.4) * fatigueFactor;
    const canSprint = input.sprint && p.stamina > 8;
    const maxSpeed = baseSpeed * (canSprint ? 1.3 : 1.0) * (hasBall ? 0.91 : 1.0);
    const halfDrain = this.half === 2 ? 1.15 : 1.0;

    // Smart defensive pressing: active ONLY when a rival holds the ball OR during an active rival pass.
    // Never chases unrelated loose balls, shots, or home passes.
    const teamHasBall = Boolean(this.ball.ownerId?.startsWith(p.team));
    const rivalOwner =
      this.ball.ownerId && !this.ball.ownerId.startsWith(p.team)
        ? this.players.find((o) => o.id === this.ball.ownerId && !o.redCard) ?? null
        : null;
    const rivalPassInFlight = this.isRivalPassInFlight(p.team);
    const isAutoPressing =
      Boolean(input.pressHeld) &&
      !hasBall &&
      !teamHasBall &&
      (Boolean(rivalOwner) || rivalPassInFlight);
    if (p.team === 'home') this.homePressing = isAutoPressing;

    if (isAutoPressing) {
      let targetX = this.ball.x + this.ball.vx * 0.12;
      let targetZ = this.ball.z + this.ball.vz * 0.12;
      let faceX = this.ball.x;
      let faceZ = this.ball.z;

      if (rivalOwner) {
        // Aim directly at the rival ball carrier's feet & ball with tight live velocity lead
        targetX = rivalOwner.x * 0.5 + this.ball.x * 0.5 + rivalOwner.vx * 0.08;
        targetZ = rivalOwner.z * 0.5 + this.ball.z * 0.5 + rivalOwner.vz * 0.08;
        faceX = rivalOwner.x;
        faceZ = rivalOwner.z;
      } else if (this.pendingPass?.targetId && this.pendingPass.team !== p.team) {
        const nextReceiver = this.players.find((o) => o.id === this.pendingPass?.targetId && !o.redCard);
        if (nextReceiver) {
          // Cut into the rival pass lane / close straight down on the receiving rival
          targetX = nextReceiver.x * 0.58 + this.ball.x * 0.42 + nextReceiver.vx * 0.08;
          targetZ = nextReceiver.z * 0.58 + this.ball.z * 0.42 + nextReceiver.vz * 0.08;
          faceX = nextReceiver.x;
          faceZ = nextReceiver.z;
        }
      }

      const dx = targetX - p.x;
      const dz = targetZ - p.z;
      const dist = Math.hypot(dx, dz);
      const pressSpeed = baseSpeed * (p.stamina > 10 ? 1.28 : 0.98);

      if (dist > 0.12) {
        const nx = dx / dist;
        const nz = dz / dist;
        p.vx += (nx * pressSpeed - p.vx) * Math.min(1, 14 * dt);
        p.vz += (nz * pressSpeed - p.vz) * Math.min(1, 14 * dt);
        p.facing += shortestAngleDelta(p.facing, Math.atan2(faceX - p.x, faceZ - p.z)) * Math.min(1, 16 * dt);
        p.stamina = Math.max(8, p.stamina - 9.0 * halfDrain * dt);
      } else {
        p.vx *= Math.exp(-8 * dt);
        p.vz *= Math.exp(-8 * dt);
        p.facing += shortestAngleDelta(p.facing, Math.atan2(faceX - p.x, faceZ - p.z)) * Math.min(1, 16 * dt);
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      const ms = Math.hypot(p.vx, p.vz);
      if (ms > 0.25) p.stridePhase += ms * dt * 2.2;
      p.animState = 'press';

      // Controlled lunge straight toward the rival's ball when in stealing range (realistic, not 100% automatic)
      if (rivalOwner && p.tackleCooldown <= 0) {
        const bx = this.ball.x - p.x;
        const bz = this.ball.z - p.z;
        const distToBall = Math.hypot(bx, bz);
        if (distToBall < 1.95) {
          const blen = distToBall || 1;
          p.vx = (bx / blen) * 8.4;
          p.vz = (bz / blen) * 8.4;
          p.facing = Math.atan2(bx, bz);
          p.tackleTimer = 0.28;
          p.tackleCooldown = 0.85;
          p.stamina = Math.max(5, p.stamina - 5.5);
          this.pendingSounds.push({ type: 'tackle', power: 0.45 });
        }
      }
      return;
    }

    if (mag > 0.08) {
      const nx = input.moveX / Math.max(1, mag);
      const nz = input.moveZ / Math.max(1, mag);
      p.vx += (nx * maxSpeed - p.vx) * Math.min(1, (hasBall ? 10 : 12) * dt);
      p.vz += (nz * maxSpeed - p.vz) * Math.min(1, (hasBall ? 10 : 12) * dt);
      p.facing += shortestAngleDelta(p.facing, Math.atan2(nx, nz)) * Math.min(1, 14 * dt);
      p.stamina = canSprint
        ? Math.max(5, p.stamina - 12.5 * halfDrain * dt)
        : Math.max(8, p.stamina - 0.85 * halfDrain * dt);
    } else {
      const d = Math.exp(-9 * dt);
      p.vx *= d;
      p.vz *= d;
      p.stamina = Math.min(100, p.stamina + (this.half === 2 ? 6.5 : 8.5) * dt);
    }
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    const ms = Math.hypot(p.vx, p.vz);
    if (ms > 0.25) p.stridePhase += ms * dt * 2.0;
    p.animState = ms > 0.35 ? 'run' : 'idle';

    const distToLoose = !this.ball.ownerId ? Math.hypot(this.ball.x - p.x, this.ball.z - p.z) : Infinity;
    const canFirstTime = !hasBall && !this.ball.ownerId && distToLoose < 2.15 && this.ball.y < 2.25;

    if (hasBall || canFirstTime) {
      if (input.shootReleasedPower > 0) {
        this.executeShot(p, input.shootReleasedPower, input.curve, input.moveX, attackZ, Boolean(input.placement), canFirstTime && this.ball.y > 0.55);
      } else if (input.crossPressed) {
        this.executeCross(p, attackZ, input.curve);
      } else if (input.passPressed) {
        this.executePass(p, input.moveX, input.moveZ, false, input.curve);
      } else if (input.throughPressed) {
        this.executePass(p, input.moveX, input.moveZ, true, input.curve);
      } else if (canFirstTime && input.tacklePressed && p.tackleCooldown <= 0) {
        this.executeSlideTackle(p, input.moveX, input.moveZ);
      }
    } else if (input.tacklePressed && p.tackleCooldown <= 0) {
      this.executeSlideTackle(p, input.moveX, input.moveZ);
    }
  }

  private executeShot(
    p: FieldPlayerState,
    power01: number,
    curve: number,
    aimX: number,
    attackZ: number,
    placement = false,
    isVolley = false,
  ): void {
    const cp = Math.max(0.28, Math.min(1, power01));
    const statAccuracy = (100 - p.shootStat) / 100;
    const fatigueSpread = Math.max(0, (42 - p.stamina) / 42) * 0.95 + statAccuracy * 0.75;
    // Map input aim cleanly across the real goal mouth width
    const desiredCorner = Math.abs(aimX) > 0.12 ? Math.sign(aimX) * Math.min(1, Math.abs(aimX)) * (GOAL_HALF_W * 0.86) : Math.sin(p.facing) * 2.1;
    const tx = Math.max(
      -GOAL_HALF_W * 1.12,
      Math.min(GOAL_HALF_W * 1.12, desiredCorner + (Math.random() - 0.5) * fatigueSpread),
    );
    const dx = tx - p.x;
    const dz = attackZ - p.z;
    const lowDriven = cp < 0.42 && !placement && !isVolley;
    const kick = computeShotVector(dx, dz, cp, placement, curve, p.shootStat);
    if (lowDriven) kick.vy = Math.min(kick.vy, 1.35);
    else if (isVolley) kick.vy = Math.min(kick.vy + 0.65, 4.4);
    else kick.vy = Math.min(kick.vy, 4.85);

    this.ball.ownerId = null;
    this.ball.vx = kick.vx;
    this.ball.vy = kick.vy;
    this.ball.vz = kick.vz;
    this.ball.spinX = kick.spinX;
    this.ball.spinY = kick.spinY;
    this.ball.spinZ = kick.spinZ;
    this.ball.lastTouchTeam = p.team;
    this.ball.lastTouchPlayerId = p.id;
    this.lastKickTimestamp = this.elapsedSimSeconds;
    this.pendingPass = null;
    this.lastPassOffside = null;

    if (isVolley || this.ball.y > 0.65) {
      p.volleyTimer = 0.36;
      p.kickKind = 'power_shot';
      this.pushEvent('volley', `¡Volea de ${p.name}!`, p.team, p.name);
    } else {
      p.kickTimer = 0.32;
      p.kickKind = placement ? 'finesse_shot' : 'power_shot';
    }
    p.facing = Math.atan2(dx, dz);
    this.stealCooldown = 0.3;
    this.shotCharge = 0;
    this.registerShot(p.team, attackZ);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.14 + cp * 0.16);
    this.crowdIntensity = Math.min(1, this.crowdIntensity + 0.15);
    this.pendingSounds.push({ type: 'kick', power: 0.65 + cp * 0.35 });
  }

  private executeCross(p: FieldPlayerState, attackZ: number, curve: number): void {
    const attackSign = Math.sign(attackZ);
    const strikers = this.players
      .filter((m) => m.team === p.team && m.id !== p.id && !m.redCard && m.roleIndex >= 6)
      .sort((a, b) => (b.z - a.z) * attackSign);
    const striker = strikers[0];
    const tx = striker ? Math.max(-10, Math.min(10, striker.x * 0.65 + striker.vx * 0.45)) : 0;
    const tz = striker ? attackZ - attackSign * Math.max(6.5, Math.min(13, Math.abs(attackZ - striker.z))) : attackZ - attackSign * 9.5;
    const kick = computeCrossVector(p.x, p.z, tx, tz, curve || Math.sign(p.x || 1) * -0.78, p.passStat);
    this.ball.ownerId = null;
    this.ball.vx = kick.vx;
    this.ball.vy = kick.vy;
    this.ball.vz = kick.vz;
    this.ball.spinX = kick.spinX;
    this.ball.spinY = kick.spinY;
    this.ball.lastTouchTeam = p.team;
    this.ball.lastTouchPlayerId = p.id;
    this.lastKickTimestamp = this.elapsedSimSeconds;
    this.activeShotTeam = null;
    this.captureOffsideSnapshot(p);
    p.kickTimer = 0.3;
    p.kickKind = 'long_pass';
    p.facing = Math.atan2(tx - p.x, tz - p.z);
    this.stealCooldown = 0.25;
    if (p.team === 'home') this.stats.homePassAttempts = (this.stats.homePassAttempts ?? 0) + 1;
    else this.stats.awayPassAttempts = (this.stats.awayPassAttempts ?? 0) + 1;
    this.pendingPass = { team: p.team, passerId: p.id, targetId: striker?.id ?? null, isThrough: false, startedAt: this.elapsedSimSeconds };
    this.pendingSounds.push({ type: 'kick', power: 0.62 });
  }

  private findBestPassTarget(
    passer: FieldPlayerState,
    dirX: number,
    dirZ: number,
    preferForward: boolean,
    maxDist = 44,
    avoidBlocked = true,
  ): FieldPlayerState | null {
    const len = Math.hypot(dirX, dirZ) || 1;
    const ndx = dirX / len;
    const ndz = dirZ / len;
    const attackSign = Math.sign(this.getAttackGoalZ(passer.team));
    const opponents = this.players.filter((o) => o.team !== passer.team && !o.redCard);
    let best: FieldPlayerState | null = null;
    let bestScore = -999;

    for (const mate of this.players) {
      if (mate.team !== passer.team || mate.id === passer.id || mate.redCard) continue;
      if (mate.roleIndex === 0 && (mate.z - passer.z) * attackSign > -4) continue;
      const mx = mate.x - passer.x;
      const mz = mate.z - passer.z;
      const dist = Math.hypot(mx, mz);
      if (dist < 2.6 || dist > maxDist) continue;
      const align = (mx * ndx + mz * ndz) / dist;
      const clearance = avoidBlocked ? getPassLaneClearance(passer.x, passer.z, mate.x, mate.z, opponents) : 6;
      const blockedPenalty = clearance < 1.35 ? -2.2 : clearance < 2.4 ? -0.9 : Math.min(0.85, clearance * 0.16);
      // Check how tightly marked the receiver is
      let nearestDef = 12;
      for (const o of opponents) {
        const d = Math.hypot(o.x - mate.x, o.z - mate.z);
        if (d < nearestDef) nearestDef = d;
      }
      const spaceBonus = Math.min(0.9, nearestDef * 0.14);
      const forwardBonus = preferForward ? Math.max(-0.5, ((mz * attackSign) / dist) * 0.65) : 0;
      const distPenalty = dist * 0.014;
      // Bonus for open attackers/teammates near the opponent goal (works for both home & away!)
      const mateGoalDist = Math.abs(this.getAttackGoalZ(passer.team) - mate.z);
      const nearGoalBonus = mateGoalDist < 28 && clearance > 1.2 ? ((28 - mateGoalDist) / 28) * 0.95 : 0;
      // Favor flank switches when ball is wide and teammate is open on opposite wing
      const switchBonus = Math.abs(passer.x) > 16 && Math.abs(mate.x) > 16 && Math.sign(passer.x) !== Math.sign(mate.x) && clearance > 2.2 ? 0.5 : 0;

      const score = align * 2.15 + blockedPenalty + spaceBonus + forwardBonus + nearGoalBonus + switchBonus - distPenalty;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  private executePass(
    p: FieldPlayerState,
    aimX: number,
    aimZ: number,
    isThrough: boolean,
    curve: number,
    explicitTarget?: FieldPlayerState | null,
  ): void {
    const hasAim = Math.hypot(aimX, aimZ) > 0.15;
    const dirX = hasAim ? aimX : Math.sin(p.facing);
    const dirZ = hasAim ? aimZ : Math.cos(p.facing);
    const len = Math.hypot(dirX, dirZ) || 1;
    const ndx = dirX / len;
    const ndz = dirZ / len;
    const attackSign = Math.sign(this.getAttackGoalZ(p.team));
    const opponents = this.players.filter((o) => o.team !== p.team && !o.redCard);

    const best =
      explicitTarget ??
      this.findBestPassTarget(p, ndx, ndz, isThrough || !hasAim, isThrough ? 48 : 48, true);

    let tx: number;
    let tz: number;
    let mode: 'ground' | 'through' | 'lofted' = isThrough ? 'through' : 'ground';

    if (best) {
      const baseDist = Math.hypot(best.x - p.x, best.z - p.z);
      const estT = isThrough
        ? Math.max(0.42, Math.min(1.15, baseDist / 17.0))
        : Math.max(0.18, Math.min(0.95, baseDist / 18.5));
      const leadSpace = isThrough ? attackSign * 3.4 : 0;
      tx = Math.max(-PITCH_HALF_W + 2.0, Math.min(PITCH_HALF_W - 2.0, best.x + best.vx * estT * 0.85));
      tz = Math.max(-PITCH_HALF_L + 2.6, Math.min(PITCH_HALF_L - 2.6, best.z + best.vz * estT * 0.85 + leadSpace));

      // Keep ground passes laser-direct to feet; only lob when very long (> 34m) or hard-blocked
      const laneClear = getPassLaneClearance(p.x, p.z, tx, tz, opponents);
      if (!isThrough && baseDist > 20 && laneClear < 1.1) {
        mode = 'lofted';
      } else if (baseDist > 35) {
        mode = 'lofted';
      }
    } else {
      tx = Math.max(-PITCH_HALF_W + 2.5, Math.min(PITCH_HALF_W - 2.5, p.x + ndx * (isThrough ? 19 : 13)));
      tz = Math.max(-PITCH_HALF_L + 3.5, Math.min(PITCH_HALF_L - 3.5, p.z + ndz * (isThrough ? 19 : 13)));
    }

    // Realistic pass mistakes on Easy/Amateur AI; laser-direct on Pro/Legend & human passes
    const profile = this.getTeamProfile(p.team);
    const isAiOutfield = p.team === 'away' || this.demoMode;
    let effectivePassStat = best ? Math.max(92, p.passStat) : p.passStat;
    if (isAiOutfield && profile.passErrorChance > 0 && Math.random() < profile.passErrorChance) {
      const errAngle = (Math.random() - 0.5) * (this.difficulty === 'easy' ? 0.95 : 0.52);
      const vx = tx - p.x;
      const vz = tz - p.z;
      const cos = Math.cos(errAngle);
      const sin = Math.sin(errAngle);
      tx = Math.max(-PITCH_HALF_W + 2.0, Math.min(PITCH_HALF_W - 2.0, p.x + vx * cos - vz * sin));
      tz = Math.max(-PITCH_HALF_L + 2.6, Math.min(PITCH_HALF_L - 2.6, p.z + vx * sin + vz * cos));
      effectivePassStat = Math.max(48, p.passStat - (this.difficulty === 'easy' ? 28 : 14));
    }
    const kick = computePassVector(p.x, p.z, tx, tz, mode, curve * 0.55, effectivePassStat);
    this.ball.ownerId = null;
    this.ball.vx = kick.vx;
    this.ball.vy = kick.vy;
    this.ball.vz = kick.vz;
    this.ball.spinX = kick.spinX;
    this.ball.spinY = kick.spinY;
    this.ball.spinZ = kick.spinZ;
    this.ball.lastTouchTeam = p.team;
    this.ball.lastTouchPlayerId = p.id;
    const prevKickTime = this.lastKickTimestamp;
    this.lastKickTimestamp = this.elapsedSimSeconds;
    this.activeShotTeam = null;
    this.captureOffsideSnapshot(p);
    const isFirstTime = prevKickTime > 0 && this.elapsedSimSeconds - prevKickTime < 0.48;
    p.kickTimer = isFirstTime ? 0.22 : 0.26;
    p.kickKind = mode === 'lofted' ? 'long_pass' : isFirstTime ? 'first_time' : 'short_pass';
    p.facing = Math.atan2(tx - p.x, tz - p.z);
    this.stealCooldown = 0.22;
    if (p.team === 'home') this.stats.homePassAttempts = (this.stats.homePassAttempts ?? 0) + 1;
    else this.stats.awayPassAttempts = (this.stats.awayPassAttempts ?? 0) + 1;
    this.getOrCreatePerf(p).passesAttempted++;
    this.pendingPass = {
      team: p.team,
      passerId: p.id,
      targetId: best?.id ?? null,
      isThrough,
      startedAt: this.elapsedSimSeconds,
    };
    this.pendingSounds.push({ type: 'kick', power: mode === 'lofted' ? 0.6 : 0.45 });
  }

  private executeSlideTackle(p: FieldPlayerState, moveX: number, moveZ: number): void {
    let dx = moveX;
    let dz = moveZ;
    if (Math.hypot(dx, dz) < 0.1) {
      dx = this.ball.x - p.x;
      dz = this.ball.z - p.z;
    }
    const len = Math.hypot(dx, dz) || 1;
    p.vx = (dx / len) * 11.5;
    p.vz = (dz / len) * 11.5;
    p.facing = Math.atan2(dx, dz);
    p.tackleTimer = 0.38;
    p.tackleCooldown = 1.25;
    p.stamina = Math.max(5, p.stamina - 7.5);
    this.pendingSounds.push({ type: 'tackle', power: 0.55 });
  }

  private stepGoalkeeperAI(p: FieldPlayerState, dt: number, goalZ: number): void {
    const profile = this.getTeamProfile(p.team);
    const gkReact = profile.gkReactionScale;
    const sign = Math.sign(goalZ);
    const guardZ = goalZ - sign * 2.1;
    const desiredX = Math.max(-GOAL_HALF_W * 0.85, Math.min(GOAL_HALF_W * 0.85, this.ball.x * 0.68));

    if (p.gkRecoverTimer > 0) {
      p.gkAction = 'recover';
      p.vx *= 0.85;
      p.vz *= 0.85;
      p.facing = Math.atan2(this.ball.x - p.x, this.ball.z - p.z);
      return;
    }

    if (this.ball.ownerId === p.id) {
      const attackDir = -sign;
      // Face away from own goal line so the held ball stays safe inside the field
      p.facing = Math.atan2(0 - p.x, attackDir * 14);
      const holdRemaining = this.gkHoldTimers[p.id] ?? 0;
      if (holdRemaining > 0) {
        p.gkAction = 'catch';
        p.vx *= 0.72;
        p.vz *= 0.72;
        return;
      }
      // Once hold timer finishes, immediately distribute or launch a strong clearance downfield
      const nearestOpp = this.players
        .filter((o) => o.team !== p.team && !o.redCard)
        .reduce<number>((best, o) => Math.min(best, Math.hypot(o.x - p.x, o.z - p.z)), 999);
      const target = nearestOpp > 8.5 ? this.findBestPassTarget(p, 0, attackDir, true, 48, true) : null;
      if (target) {
        this.executePass(p, target.x - p.x, target.z - p.z, false, 0, target);
      } else {
        // Strong upfield punt/clearance toward attacking flanks or center
        const clearAimX = (p.x >= 0 ? -0.35 : 0.35) + (Math.random() - 0.5) * 0.35;
        const kick = computeKickVector(clearAimX, attackDir, 0.94, 0.34, 0, Math.max(76, p.shootStat));
        this.ball.ownerId = null;
        this.ball.y = Math.max(this.ball.y, 0.95);
        this.ball.vx = kick.vx;
        this.ball.vy = Math.max(5.8, kick.vy);
        this.ball.vz = kick.vz;
        this.ball.lastTouchTeam = p.team;
        this.ball.lastTouchPlayerId = p.id;
        this.lastKickTimestamp = this.elapsedSimSeconds;
        this.activeShotTeam = null;
        p.kickTimer = 0.36;
        p.kickKind = 'long_pass';
        this.pendingSounds.push({ type: 'kick', power: 0.85 });
      }
      this.gkHoldTimers[p.id] = 0;
      p.gkAction = target ? 'throw' : 'punt';
      this.stealCooldown = 0.32;
      this.setTeamAiCooldown(p.team, Math.max(0.28, profile.decisionCooldown * 1.1));
      this.triggerCounterAttack(p.team, 4.2);
      return;
    }

    const ballSpeed = Math.hypot(this.ball.vx, this.ball.vy, this.ball.vz);
    const movingTowardGoal = Math.sign(this.ball.vz) === sign && Math.abs(this.ball.vz) > 0.35;

    // Proactively rush out to pick up ANY slow, rolling, or stationary loose ball inside the box
    if (
      !this.ball.ownerId &&
      Math.abs(this.ball.z - goalZ) < 15.5 &&
      Math.abs(this.ball.x) < 14.5 &&
      this.ball.y < 3.0 &&
      (ballSpeed < 10.5 || (movingTowardGoal && ballSpeed < 14.5))
    ) {
      const distGk = Math.hypot(this.ball.x - p.x, this.ball.z - p.z);
      const friendlyCloser = this.players.some(
        (m) =>
          m.team === p.team &&
          m.roleIndex > 0 &&
          !m.redCard &&
          Math.hypot(this.ball.x - m.x, this.ball.z - m.z) + 1.5 < distGk,
      );
      const inSixYardBox = Math.abs(this.ball.z - goalZ) < 6.8 && Math.abs(this.ball.x) < 8.5;
      if (!friendlyCloser && (inSixYardBox || distGk < 12.0 || movingTowardGoal)) {
        // Intercept slightly ahead of a slowly rolling ball
        const leadT = ballSpeed > 1.2 ? Math.min(0.32, distGk / (6.8 * gkReact + 2.0)) : 0;
        const targetX = Math.max(-GOAL_HALF_W - 6.0, Math.min(GOAL_HALF_W + 6.0, this.ball.x + this.ball.vx * leadT));
        const targetZ =
          Math.abs(this.ball.z + this.ball.vz * leadT - goalZ) > 0.6
            ? this.ball.z + this.ball.vz * leadT
            : goalZ - sign * 0.65;
        const dx = targetX - p.x;
        const dz = targetZ - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.2) {
          const rushSp = (ballSpeed < 6.5 ? 6.6 : 7.0) * gkReact;
          p.vx = (dx / dist) * rushSp;
          p.vz = (dz / dist) * rushSp;
          p.x += p.vx * dt;
          p.z += p.vz * dt;
          p.stridePhase += Math.hypot(p.vx, p.vz) * dt * 2.0;
        } else {
          p.vx *= 0.6;
          p.vz *= 0.6;
        }
        p.facing = Math.atan2(this.ball.x - p.x, this.ball.z - p.z);
        p.gkAction = this.ball.y > 1.35 ? 'rush_cross' : 'catch';
        return;
      }
    }

    // Rush out 1v1 aggressively when attacker dribbles close to box (prevents walk-in goals!)
    if (this.ball.ownerId && !this.ball.ownerId.startsWith(p.team)) {
      const owner = this.players.find((o) => o.id === this.ball.ownerId);
      if (owner && Math.abs(owner.z - goalZ) < 15.0 && Math.abs(owner.x) < 12.0) {
        const distToOwner = Math.hypot(owner.x - p.x, owner.z - p.z);
        const tx = owner.x * 0.82;
        const tz = goalZ - sign * Math.min(9.5, Math.abs(owner.z - goalZ) * 0.56);
        const dx = tx - p.x;
        const dz = tz - p.z;
        const d = Math.hypot(dx, dz);
        // Smother/block attempt right at the striker's feet inside the six-yard / penalty area
        if (distToOwner < 1.85 && Math.abs(owner.z - goalZ) < 11.5 && this.stealCooldown <= 0) {
          this.ball.ownerId = p.id;
          this.ball.lastTouchTeam = p.team;
          this.ball.lastTouchPlayerId = p.id;
          this.ball.y = 1.05;
          p.gkAction = 'catch';
          this.gkHoldTimers[p.id] = 0.62;
          this.getOrCreatePerf(p).saves++;
          if (p.team === 'home') this.stats.homeSaves++;
          else this.stats.awaySaves++;
          this.pushEvent('save', `¡Achique espectacular de ${p.name}!`, p.team, p.name);
          this.pendingSounds.push({ type: 'save', power: 0.78 });
          this.stealCooldown = 0.82;
          return;
        }
        if (d > 0.25) {
          const rushSp = 6.5 * gkReact;
          p.vx = (dx / d) * rushSp;
          p.vz = (dz / d) * rushSp;
          p.x += p.vx * dt;
          p.z += p.vz * dt;
          p.gkAction = 'rush_1v1';
          p.facing = Math.atan2(this.ball.x - p.x, this.ball.z - p.z);
          return;
        }
      }
    }

    // Smart shot-line prediction: don't dive when ball is heading straight at hands!
    const approaching = Math.sign(this.ball.vz) === sign && Math.abs(this.ball.z - goalZ) < 26 && ballSpeed > 2.2;
    if (approaching && p.diveTimer <= 0 && !this.ball.ownerId) {
      const pred = predictBallGoalCrossing(this.ball, goalZ);
      if (Math.abs(pred.xAtGoal) <= GOAL_HALF_W + 1.6 && pred.yAtGoal <= GOAL_HEIGHT + 1.2 && pred.time < 2.2) {
        const deltaX = pred.xAtGoal - p.x;
        const distX = Math.abs(deltaX);
        if (distX <= 1.05 && ballSpeed < 19.5) {
          p.gkAction = 'catch';
          p.vx = deltaX * (3.6 * gkReact);
          p.vz = 0;
          p.x += p.vx * dt;
          p.facing = Math.atan2(this.ball.x - p.x, this.ball.z - p.z);
          return;
        }
        if (distX > 1.05 && distX < 4.95 && ballSpeed > 8.5 && pred.time < 1.3) {
          p.vx = Math.sign(deltaX) * (6.8 + (p.defStat / 100) * 2.6) * Math.min(1.14, Math.max(0.82, gkReact));
          p.vz = 0;
          p.diveDir = Math.sign(deltaX);
          p.diveTimer = 0.48;
          p.gkAction = pred.yAtGoal > 1.55 ? 'dive_high' : pred.yAtGoal < 0.65 ? 'save_low' : 'dive_side';
          return;
        }
      }
    }

    const dx = desiredX - p.x;
    const dz = guardZ - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.25) {
      const trackSp = Math.min(5.9 * gkReact, dist * 4.4);
      p.vx = (dx / dist) * trackSp;
      p.vz = (dz / dist) * trackSp;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.stridePhase += Math.hypot(p.vx, p.vz) * dt * 1.8;
    } else {
      p.vx *= 0.8;
      p.vz *= 0.8;
    }
    p.facing = Math.atan2(this.ball.x - p.x, this.ball.z - p.z);
  }

  private computeDefensiveLineZ(team: 'home' | 'away'): number {
    const attackDir = Math.sign(this.getAttackGoalZ(team));
    const defs = this.players.filter((p) => p.team === team && !p.redCard && p.roleIndex > 0 && p.position === 'DEF');
    if (defs.length === 0) return -attackDir * 22;
    const avg = defs.reduce((sum, d) => sum + d.z, 0) / defs.length;
    const ballPull = this.ball.z * 0.28 - attackDir * 12;
    const target = avg * 0.5 + ballPull * 0.5;
    return Math.max(-PITCH_HALF_L + 11, Math.min(PITCH_HALF_L - 11, target));
  }

  private getAiBrain(p: FieldPlayerState) {
    let brain = this.aiBrains[p.id];
    if (!brain) {
      // Deterministic hash per player so each footballer moves with unique timing and cadence
      let h = 2166136261;
      for (let i = 0; i < p.id.length; i++) {
        h ^= p.id.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      const u1 = ((h >>> 0) % 1000) / 1000;
      const u2 = (((h >>> 10) ^ 0x9e3779b9) >>> 0) % 1000 / 1000;
      const u3 = (((h >>> 18) ^ 0x85ebca6b) >>> 0) % 1000 / 1000;
      brain = {
        // Stagger initial think time so teammates never change direction on the exact same tick
        nextThinkAt: this.elapsedSimSeconds + u1 * 0.34,
        perceivedBallX: this.ball.x,
        perceivedBallZ: this.ball.z,
        perceivedOwnerX: this.ball.x,
        perceivedOwnerZ: this.ball.z,
        perceivedOwnerVx: 0,
        perceivedOwnerVz: 0,
        wanderPhase: u1 * Math.PI * 2,
        wanderSpeed: 0.42 + u2 * 0.58,
        driftX: (u2 - 0.5) * 3.0,
        driftZ: (u3 - 0.5) * 2.6,
        cachedTx: p.homeX,
        cachedTz: p.homeZ,
        strideMult: 0.84 + u2 * 0.34,
        accelMult: 0.80 + u3 * 0.36,
        thinkInterval: 0.19 + u1 * 0.22,
        reactionLag: 0.16 + u2 * 0.16,
        uncertaintyX: 0,
        uncertaintyZ: 0,
        hasInitialized: false,
      };
      this.aiBrains[p.id] = brain;
    }
    return brain;
  }

  private stepOutfieldAI(
    p: FieldPlayerState,
    dt: number,
    attackZ: number,
    isChaser: boolean,
    isSecondaryPress = false,
    teamDefLineZ = 0,
  ): void {
    const profile = this.getTeamProfile(p.team);
    const diffScale = profile.speedScale;
    const tactic = p.team === 'home' ? this.homeTactic : this.awayTactic;
    const counterActive = (p.team === 'home' ? this.homeCounterTimer : this.awayCounterTimer) > 0;
    const reboundActive =
      !this.ball.ownerId &&
      this.elapsedSimSeconds <= this.reboundActiveUntil &&
      Math.abs(this.ball.z - attackZ) < 18.5;
    const fatigueFactor = 0.72 + (p.stamina / 100) * 0.28;
    const hasBall = this.ball.ownerId === p.id;
    const teamHasBall = Boolean(this.ball.ownerId?.startsWith(p.team));
    const attackDir = Math.sign(attackZ);
    const brain = this.getAiBrain(p);
    brain.wanderPhase += dt * brain.wanderSpeed;

    // Human-like delayed perception: rivals react to where you WERE a moment ago instead of reading instant turns
    const diffReact = p.team === 'home' ? 1.0 : this.difficulty === 'legend' ? 1.18 : this.difficulty === 'pro' ? 1.0 : this.difficulty === 'amateur' ? 0.84 : 0.68;
    const perceptionRate = Math.min(1, dt * (2.6 + diffReact * 2.2) / Math.max(0.55, brain.reactionLag * 4.2));
    const liveOwner =
      this.ball.ownerId && !this.ball.ownerId.startsWith(p.team)
        ? this.players.find((o) => o.id === this.ball.ownerId && !o.redCard) ?? null
        : null;
    if (!brain.hasInitialized) {
      brain.perceivedBallX = this.ball.x;
      brain.perceivedBallZ = this.ball.z;
      brain.perceivedOwnerX = liveOwner ? liveOwner.x : this.ball.x;
      brain.perceivedOwnerZ = liveOwner ? liveOwner.z : this.ball.z;
      brain.perceivedOwnerVx = 0;
      brain.perceivedOwnerVz = 0;
      brain.hasInitialized = true;
    } else {
      brain.perceivedBallX += (this.ball.x - brain.perceivedBallX) * perceptionRate;
      brain.perceivedBallZ += (this.ball.z - brain.perceivedBallZ) * perceptionRate;
      if (liveOwner) {
        brain.perceivedOwnerX += (liveOwner.x - brain.perceivedOwnerX) * perceptionRate;
        brain.perceivedOwnerZ += (liveOwner.z - brain.perceivedOwnerZ) * perceptionRate;
        // Heavily lag perceived velocity so sharp feints & direction changes genuinely fool defenders
        const velLag = Math.min(1, dt * (1.8 + diffReact * 1.4));
        brain.perceivedOwnerVx += (liveOwner.vx - brain.perceivedOwnerVx) * velLag;
        brain.perceivedOwnerVz += (liveOwner.vz - brain.perceivedOwnerVz) * velLag;
      } else {
        brain.perceivedOwnerVx *= Math.exp(-5 * dt);
        brain.perceivedOwnerVz *= Math.exp(-5 * dt);
      }
    }

    const paceOsc = 0.94 + Math.sin(brain.wanderPhase * 1.7) * 0.06;
    const counterPaceBoost = counterActive && teamHasBall ? 1.0 + 0.12 * profile.counterUrgency : 1.0;
    const maxSpeed =
      (5.45 + (p.speedStat / 100) * 2.35) *
      diffScale *
      fatigueFactor *
      (hasBall ? 1.09 : paceOsc) *
      counterPaceBoost;

    let tx = brain.cachedTx;
    let tz = brain.cachedTz;

    // Loose rebound follow-up finish right inside the box!
    if (!hasBall && reboundActive && p.roleIndex >= 5) {
      const distLoose = Math.hypot(this.ball.x - p.x, this.ball.z - p.z);
      if (distLoose < 1.9 && p.kickTimer <= 0 && this.ball.y < 2.2) {
        const oppTeam = p.team === 'home' ? 'away' : 'home';
        const oppGk = this.players.find((o) => o.team === oppTeam && o.roleIndex === 0);
        const aimCorner = oppGk && oppGk.x > 0.25 ? -0.78 : oppGk && oppGk.x < -0.25 ? 0.78 : Math.random() < 0.5 ? -0.72 : 0.72;
        this.executeShot(
          p,
          0.74 + Math.random() * 0.2,
          (Math.random() - 0.5) * 0.3,
          Math.max(-0.95, Math.min(0.95, aimCorner + (Math.random() - 0.5) * profile.shootJitter)),
          attackZ,
          Math.random() < profile.finesseChance,
          this.ball.y > 0.55,
        );
        this.reboundActiveUntil = -1;
        this.setTeamAiCooldown(p.team, profile.decisionCooldown);
        return;
      }
      if (distLoose < 14.0) {
        tx = this.ball.x;
        tz = this.ball.z;
      }
    }

    if (hasBall) {
      const goalDist = Math.abs(attackZ - p.z);
      const oppTeam = p.team === 'home' ? 'away' : 'home';
      const oppGk = this.players.find((o) => o.team === oppTeam && o.roleIndex === 0);
      const opponents = this.players.filter((o) => o.team !== p.team && !o.redCard);
      const teamCooldown = this.getTeamAiCooldown(p.team);

      // Drive aggressively toward the penalty box and sidestep nearby blockers
      tx = p.x * 0.54;
      tz = attackZ;
      const dodgeDist = counterActive ? 7.8 : 6.6;
      const closestFrontDef = opponents
        .filter((o) => (o.z - p.z) * attackDir > -0.8 && Math.hypot(o.x - p.x, o.z - p.z) < dodgeDist)
        .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      if (closestFrontDef) {
        const dodgeSide = p.x >= closestFrontDef.x ? 1 : -1;
        tx = Math.max(-PITCH_HALF_W + 4, Math.min(PITCH_HALF_W - 4, p.x + dodgeSide * 7.8));
        tz = p.z + attackDir * 10.5;
      }

      const pickOpenCornerAim = () => {
        const gkX = oppGk?.x ?? 0;
        const baseCorner = gkX > 0.32 ? -0.80 : gkX < -0.32 ? 0.80 : Math.random() < 0.5 ? -0.78 : 0.78;
        return Math.max(-0.96, Math.min(0.96, baseCorner + (Math.random() - 0.5) * 2 * profile.shootJitter));
      };
      const goalLaneClear = getPassLaneClearance(p.x, p.z, oppGk ? -oppGk.x * 0.6 : 0, attackZ, opponents) > 0.9;

      // Immediate finish inside the penalty box (variety: placed finesse, power drive, low driven)
      const inBoxDanger = goalDist < 19.5 && Math.abs(p.x) < 19.8;
      if (inBoxDanger && p.kickTimer <= 0 && (teamCooldown <= 0 || goalDist < 16.5)) {
        const usePlacement = goalDist < 16.0 && Math.random() < profile.finesseChance;
        const shotPower = usePlacement
          ? 0.58 + Math.random() * 0.24
          : goalDist < 10.5
            ? 0.68 + Math.random() * 0.24
            : 0.78 + Math.random() * 0.22;
        const curve = usePlacement ? Math.sign(-pickOpenCornerAim()) * (0.35 + Math.random() * 0.4) : (Math.random() - 0.5) * 0.4;
        this.executeShot(p, shotPower, curve, pickOpenCornerAim(), attackZ, usePlacement, false);
        this.setTeamAiCooldown(p.team, Math.max(0.24, profile.decisionCooldown * 1.15));
        return;
      }

      const normTac = this.normalizeTactic(tactic);
      if (teamCooldown <= 0) {
        // Clear medium / long-range shooting attempt modulated by tactic & mentality
        const tacticShotBonus =
          normTac === 'high_press' ? profile.attackingShotBonus : normTac === 'center_attack' ? 2.2 : normTac === 'counter' ? 2.5 : counterActive ? 2.5 : normTac === 'park_bus' ? -2.0 : 0;
        const longShootRange = profile.longShotRange + tacticShotBonus;
        if (goalDist < longShootRange && Math.abs(p.x) < 21.0 && (goalLaneClear || goalDist < 22.0)) {
          const shootChance =
            goalDist < 22.0
              ? 0.88
              : profile.longShotChance + (normTac === 'high_press' ? 0.14 : normTac === 'center_attack' || counterActive ? 0.1 : normTac === 'possession' ? -0.06 : 0);
          if (Math.random() < shootChance) {
            const finesseLong = goalDist < 24.5 && Math.random() < profile.finesseChance * 0.7;
            this.executeShot(
              p,
              finesseLong ? 0.74 + Math.random() * 0.16 : 0.82 + Math.random() * 0.18,
              finesseLong ? (Math.random() < 0.5 ? 0.65 : -0.65) : (Math.random() - 0.5) * 0.55,
              pickOpenCornerAim(),
              attackZ,
              finesseLong,
              false,
            );
            this.setTeamAiCooldown(p.team, Math.max(0.26, profile.decisionCooldown * 1.2));
            return;
          }
        }

        // Wingers deliver curved crosses more frequently when playing Wing Play
        const crossBoost = normTac === 'wing_play' ? 0.22 : normTac === 'center_attack' ? -0.14 : 0;
        if (Math.abs(p.x) > 17.5 && goalDist < 26 && goalDist > 7.5 && Math.random() < Math.max(0.08, profile.crossChance + crossBoost)) {
          this.executeCross(p, attackZ, Math.sign(p.x) * -0.78);
          this.setTeamAiCooldown(p.team, Math.max(0.32, profile.decisionCooldown * 1.35));
          return;
        }

        // Progressive passing, possession triangles, and counterattack through-balls
        const pressured = opponents.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 3.5);
        const passProb =
          counterActive || normTac === 'counter' ? 0.34 : normTac === 'possession' ? 0.32 : normTac === 'high_press' ? 0.18 : 0.14;
        if (pressured || (goalDist > 20 && Math.random() < passProb)) {
          const target = this.findBestPassTarget(p, 0, attackDir, true, 46, true);
          if (target) {
            const targetGoalDist = Math.abs(attackZ - target.z);
            const isProgressive =
              targetGoalDist + 2.2 < goalDist ||
              (targetGoalDist < 21 && Math.abs(target.x) < 16.5) ||
              (counterActive && (target.z - p.z) * attackDir > 4);
            if (pressured || isProgressive) {
              const isThrough =
                (target.z - p.z) * attackDir > 4.5 &&
                target.roleIndex >= 6 &&
                Math.random() < (counterActive ? Math.min(0.85, profile.throughPassChance + 0.25) : profile.throughPassChance);
              this.executePass(p, target.x - p.x, target.z - p.z, isThrough, 0, target);
              this.setTeamAiCooldown(p.team, profile.decisionCooldown);
              return;
            }
          }
        }
      }
    } else if ((isChaser || isSecondaryPress) && !teamHasBall) {
      // Primary presses toward delayed perceived position (NO psychic real-time mirroring of your next turn!)
      if (isChaser) {
        if (liveOwner) {
          const distOwner = Math.hypot(liveOwner.x - p.x, liveOwner.z - p.z);
          // Only read exact close position when right within arm's reach (< 2.4m); farther away use delayed perception
          const blendLive = distOwner < 2.4 ? 0.85 : distOwner < 5.0 ? 0.42 : 0.15;
          const refX = brain.perceivedOwnerX + (liveOwner.x - brain.perceivedOwnerX) * blendLive;
          const refZ = brain.perceivedOwnerZ + (liveOwner.z - brain.perceivedOwnerZ) * blendLive;
          // Mild imperfect anticipation based on lagged velocity so feints/cuts break ankles naturally
          const leadScale = (0.04 + 0.08 * profile.pressAggression) * (distOwner < 3.0 ? 0.35 : 1.0);
          const leadX = refX + brain.perceivedOwnerVx * leadScale + brain.uncertaintyX * (distOwner > 3.2 ? 1.0 : 0.2);
          const leadZ = refZ + brain.perceivedOwnerVz * leadScale + brain.uncertaintyZ * (distOwner > 3.2 ? 1.0 : 0.2);
          const defendZ = -attackZ;
          const toDefX = 0 - leadX;
          const toDefZ = defendZ - leadZ;
          const toDefLen = Math.hypot(toDefX, toDefZ) || 1;
          tx = leadX + (toDefX / toDefLen) * 0.72;
          tz = leadZ + (toDefZ / toDefLen) * 0.72;
          if (this.elapsedSimSeconds >= brain.nextThinkAt) {
            const uncScale = this.difficulty === 'legend' ? 0.55 : this.difficulty === 'pro' ? 0.85 : 1.25;
            brain.uncertaintyX = (Math.random() - 0.5) * 1.15 * uncScale;
            brain.uncertaintyZ = (Math.random() - 0.5) * 0.95 * uncScale;
            brain.nextThinkAt = this.elapsedSimSeconds + (0.14 + Math.random() * 0.14) / Math.max(0.75, diffReact);
          }
          if (
            distOwner < 2.8 &&
            p.tackleCooldown <= 0 &&
            Math.random() < profile.tackleChance * (tactic === 'attacking' ? 1.2 : 1.0)
          ) {
            this.executeSlideTackle(p, brain.perceivedOwnerX - p.x, brain.perceivedOwnerZ - p.z);
            return;
          }
        } else {
          const dBall = Math.hypot(this.ball.x - p.x, this.ball.z - p.z);
          const useLive = dBall < 4.5 ? 0.85 : 0.35;
          tx = brain.perceivedBallX + (this.ball.x - brain.perceivedBallX) * useLive;
          tz = brain.perceivedBallZ + (this.ball.z - brain.perceivedBallZ) * useLive;
        }
        p.animState = 'press';
      } else {
        // Secondary presser updates its lane asynchronously instead of moving identically with the primary
        if (this.elapsedSimSeconds >= brain.nextThinkAt) {
          const laneDir = attackDir;
          const sideSign = p.homeX >= brain.perceivedBallX ? 1 : -1;
          const spreadOffset = 2.6 + Math.sin(brain.wanderPhase) * 1.4;
          tx = brain.perceivedBallX * 0.78 + sideSign * spreadOffset;
          tz =
            brain.perceivedBallZ -
            laneDir * (2.8 + (1.2 - Math.min(1.0, profile.pressAggression)) * 2.5) +
            Math.cos(brain.wanderPhase * 0.9) * 1.3;
          brain.cachedTx = tx;
          brain.cachedTz = tz;
          brain.nextThinkAt = this.elapsedSimSeconds + brain.thinkInterval * 1.15;
        }
        p.animState = 'run';
      }
    } else {
      // Staggered off-ball decision updates so rivals NEVER walk or slide sideways in lockstep!
      if (this.elapsedSimSeconds >= brain.nextThinkAt) {
        brain.driftX = Math.sin(brain.wanderPhase) * 2.8 + (Math.random() - 0.5) * 1.4;
        brain.driftZ = Math.cos(brain.wanderPhase * 0.83) * 2.3 + (Math.random() - 0.5) * 1.2;

        const normTac = this.normalizeTactic(tactic);
        const tacticShiftZ =
          normTac === 'high_press' ? 12.5 : normTac === 'park_bus' ? -11.5 : normTac === 'counter' ? -5.0 : normTac === 'possession' ? 3.5 : 0;
        const counterShiftZ = (counterActive || normTac === 'counter') && teamHasBall ? 11.5 * profile.counterUrgency : 0;
        const widthShift = normTac === 'wing_play' ? 1.22 : normTac === 'center_attack' ? 0.72 : 1.0;
        const isCenterBack = p.position === 'DEF' && Math.abs(p.homeX) <= 15;
        const isFullback = p.position === 'DEF' && Math.abs(p.homeX) > 15;
        const isWinger = (p.position === 'DEL' || p.position === 'MED') && Math.abs(p.homeX) > 14;
        const isStriker = p.position === 'DEL' && Math.abs(p.homeX) <= 14;
        const isMid = p.position === 'MED';

        // Each player reacts to their OWN delayed perception of the ball + unique personal micro-drift
        const ballFollowRatio = 0.76 + (brain.strideMult - 0.84) * 0.65;
        tx = p.homeX * widthShift + (brain.perceivedBallX / PITCH_HALF_W) * (9.2 * ballFollowRatio) + brain.driftX;
        tz =
          p.homeZ +
          (brain.perceivedBallZ / PITCH_HALF_L) * (teamHasBall ? 21 : 15) * (0.9 + (brain.accelMult - 0.8) * 0.45) +
          attackDir * (tacticShiftZ + counterShiftZ) +
          brain.driftZ;

        if (teamHasBall) {
          if (isStriker) tz += attackDir * (12 + 5 * profile.counterUrgency + Math.sin(brain.wanderPhase) * 2.2);
          if (isWinger) {
            const minWide = normTac === 'wing_play' ? 24.5 : normTac === 'center_attack' ? 11.5 : 20.5;
            tx = Math.sign(p.homeX) * Math.max(Math.abs(tx), minWide + Math.cos(brain.wanderPhase) * 2.5);
            tz += attackDir * (9.0 + 4 * profile.counterUrgency);
          }
          if (isFullback && Math.sign(brain.perceivedBallX) === Math.sign(p.homeX) && normTac !== 'park_bus') {
            tz += attackDir * (normTac === 'wing_play' ? 16.5 : 13.0 + Math.sin(brain.wanderPhase) * 2.0);
          }
          if (isMid) {
            const dBall = Math.hypot(p.x - brain.perceivedBallX, p.z - brain.perceivedBallZ);
            if (dBall > 13 && dBall < 34) {
              const spread = normTac === 'possession' ? 7.5 : normTac === 'center_attack' ? 5.5 : 11.5;
              tx = tx * 0.62 + (brain.perceivedBallX + (p.roleIndex % 2 === 0 ? spread : -spread)) * 0.38;
            }
            tz += attackDir * (normTac === 'high_press' || counterActive ? 9.5 : 3.5);
          }
        } else {
          // Coordinated defensive line with subtle natural staggering
          if (isCenterBack) {
            tz = teamDefLineZ + (normTac === 'high_press' ? attackDir * 4.5 : normTac === 'park_bus' ? -attackDir * 5.0 : 0) + Math.cos(brain.wanderPhase) * 1.15;
            const nearbyAtt = this.players.find(
              (o) => o.team !== p.team && !o.redCard && o.roleIndex >= 7 && Math.abs(o.x - p.homeX) < 13,
            );
            if (nearbyAtt) {
              const markWeight = Math.min(0.46, 0.22 + profile.pressAggression * 0.18);
              const delayedAttX = nearbyAtt.x - nearbyAtt.vx * 0.22;
              tx = tx * (1 - markWeight) + delayedAttX * markWeight;
            }
          } else {
            tz -= attackDir * (normTac === 'park_bus' ? 10.5 : normTac === 'high_press' ? 0.5 : 4.0);
          }
        }

        // Anti-bunching separation between teammates
        for (const mate of this.players) {
          if (mate.team !== p.team || mate.id === p.id || mate.redCard) continue;
          const sx = p.x - mate.x;
          const sz = p.z - mate.z;
          const d = Math.hypot(sx, sz);
          if (d > 0.1 && d < 8.2) {
            const push = ((8.2 - d) / 8.2) * 4.6;
            tx += (sx / d) * push;
            tz += (sz / d) * push;
          }
        }
        brain.cachedTx = tx;
        brain.cachedTz = tz;
        brain.nextThinkAt = this.elapsedSimSeconds + brain.thinkInterval * (0.8 + Math.random() * 0.5);
      } else {
        tx = brain.cachedTx;
        tz = brain.cachedTz;
      }
      p.animState = Math.hypot(p.vx, p.vz) > 0.45 ? 'run' : 'idle';
    }
    tx = Math.max(-PITCH_HALF_W + 3, Math.min(PITCH_HALF_W - 3, tx));
    tz = Math.max(-PITCH_HALF_L + 4, Math.min(PITCH_HALF_L - 4, tz));

    const dx = tx - p.x;
    const dz = tz - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.42) {
      const sp = Math.min(maxSpeed, dist * (2.6 + (brain.accelMult - 0.8) * 1.1));
      const desiredVx = (dx / dist) * sp;
      const desiredVz = (dz / dist) * sp;
      // Realistic turning inertia: players decelerate & pivot rather than snapping 180° instantly
      const curSp = Math.hypot(p.vx, p.vz);
      const align =
        curSp > 0.8
          ? (p.vx * desiredVx + p.vz * desiredVz) / (curSp * Math.max(0.01, sp))
          : 1;
      const turnPenalty = align < 0.25 ? 0.56 : align < 0.65 ? 0.78 : 1.0;
      const steerRate = (isChaser ? 7.6 : 6.0) * brain.accelMult * turnPenalty;
      p.vx += (desiredVx - p.vx) * Math.min(1, steerRate * dt);
      p.vz += (desiredVz - p.vz) * Math.min(1, steerRate * dt);
      p.facing += shortestAngleDelta(p.facing, Math.atan2(p.vx, p.vz)) * Math.min(1, (8.2 * brain.accelMult) * dt);
      p.stridePhase += Math.hypot(p.vx, p.vz) * dt * (1.85 * brain.strideMult);
      p.stamina = Math.max(10, p.stamina - (isChaser ? 4.0 : 0.65) * (this.half === 2 ? 1.15 : 1.0) * dt);
    } else {
      p.vx *= Math.exp(-7.5 * dt);
      p.vz *= Math.exp(-7.5 * dt);
      p.facing += shortestAngleDelta(p.facing, Math.atan2(brain.perceivedBallX - p.x, brain.perceivedBallZ - p.z)) * Math.min(1, 5.2 * dt);
      p.stamina = Math.min(100, p.stamina + 4.5 * dt);
    }
    p.x += p.vx * dt;
    p.z += p.vz * dt;
  }

  private handleBallControlAndInterceptions(): void {
    const ballSpeed = Math.hypot(this.ball.vx, this.ball.vy, this.ball.vz);

    for (const p of this.players) {
      if (p.redCard) continue;
      const dist = Math.hypot(this.ball.x - p.x, this.ball.z - p.z);
      const isIntendedTarget = !this.ball.ownerId && this.pendingPass?.targetId === p.id;
      const reach = p.roleIndex === 0 ? (p.diveTimer > 0 ? 1.95 : 1.65) : p.tackleTimer > 0 ? 1.52 : isIntendedTarget ? 1.5 : 1.12;
      const maxH = p.roleIndex === 0 ? (p.diveTimer > 0 ? 2.65 : 2.3) : 2.15;
      if (dist >= reach || this.ball.y > maxH || this.ball.ownerId === p.id) continue;
      if (this.stealCooldown > 0 && p.id === this.ball.lastTouchPlayerId) continue;

      // Offside check on receiving a forward pass
      if (
        this.lastPassOffside &&
        this.lastPassOffside.active &&
        this.elapsedSimSeconds <= this.lastPassOffside.expiresAt &&
        p.team === this.lastPassOffside.team &&
        this.lastPassOffside.offsidePlayerIds.has(p.id)
      ) {
        this.lastPassOffside = null;
        this.pendingPass = null;
        if (p.team === 'home') this.stats.homeOffsides++;
        else this.stats.awayOffsides++;
        this.pushEvent('offside', `Fuera de juego de ${p.name}.`, p.team, p.name);
        this.bannerText = 'FUERA DE JUEGO';
        this.bannerSubtext = p.name;
        this.pendingSounds.push({ type: 'whistle', power: 0.72 });
        this.setupSetPiece('free_kick', p.team === 'home' ? 'away' : 'home', p.x, p.z);
        return;
      }

      // Clean hands catch on slow / direct balls straight at the goalkeeper (never leaves them sitting there!)
      if (
        p.roleIndex === 0 &&
        !this.ball.ownerId &&
        ballSpeed <= 12.5 &&
        this.ball.y <= 2.3
      ) {
        const goalZ = this.getDefendGoalZ(p.team);
        const attackDir = -Math.sign(goalZ);
        const slowLoose = ballSpeed <= 9.5;
        const directTowardKeeper = Math.sign(this.ball.vz) === Math.sign(goalZ) && dist < 1.35;
        if (slowLoose || directTowardKeeper) {
          const isOppShot = Boolean(this.activeShotTeam && this.activeShotTeam !== p.team);
          this.ball.ownerId = p.id;
          this.ball.lastTouchTeam = p.team;
          this.ball.lastTouchPlayerId = p.id;
          this.ball.vx = 0;
          this.ball.vy = 0;
          this.ball.vz = 0;
          this.ball.y = 1.12;
          p.gkAction = 'catch';
          p.facing = Math.atan2(0 - p.x, attackDir * 14);
          this.gkHoldTimers[p.id] = 0.62;
          this.pendingPass = null;
          this.lastPassOffside = null;
          if (isOppShot) {
            this.gkResolvedShotId = this.activeShotId;
            if (p.team === 'home') this.stats.homeSaves++;
            else this.stats.awaySaves++;
            this.pushEvent('save', `¡${p.name} atrapa el balón con seguridad!`, p.team, p.name);
          }
          this.activeShotTeam = null;
          this.lastShotOrigin = null;
          this.pendingSounds.push({ type: 'save', power: 0.6 });
          this.stealCooldown = 0.72;
          return;
        }
      }

      // 70/30 Goalkeeper save resolution — STRICTLY ONCE PER SHOT for both teams!
      if (
        p.roleIndex === 0 &&
        !this.ball.ownerId &&
        ballSpeed > 8.0 &&
        this.ball.lastTouchTeam !== p.team
      ) {
        const goalZ = this.getDefendGoalZ(p.team);
        const movingTowardGoal = Math.sign(this.ball.vz) === Math.sign(goalZ);
        if (movingTowardGoal) {
          // If this exact shot was already rolled & missed, do NOT roll again!
          if (this.activeShotId > 0 && this.gkResolvedShotId === this.activeShotId) {
            continue;
          }
          const tToGoal = Math.abs((goalZ - this.ball.z) / (this.ball.vz || 1));
          const feasibility = classifyShotFeasibility(dist, ballSpeed, this.ball.y, tToGoal);
          const teamProfile = this.getTeamProfile(p.team);
          const saveProb = evaluateGoalkeeperSaveChance(
            feasibility,
            p.defStat,
            p.stamina,
            dist,
            this.gkBaseSaveRate + teamProfile.gkBaseSaveOffset,
          );
          // Mark this shot as resolved ONCE regardless of outcome
          this.gkResolvedShotId = this.activeShotId;
          this.pendingPass = null;
          if (Math.random() < saveProb) {
            const canCatch = feasibility === 'easy' || (ballSpeed < 16.5 && dist < 1.35);
            if (canCatch) {
              const attackDir = -Math.sign(goalZ);
              this.ball.ownerId = p.id;
              this.ball.y = 1.12;
              p.gkAction = 'catch';
              p.facing = Math.atan2(0 - p.x, attackDir * 14);
              this.gkHoldTimers[p.id] = 0.68;
              this.setTeamAiCooldown(p.team, Math.max(0.45, teamProfile.decisionCooldown * 1.6));
              this.triggerCounterAttack(p.team, 4.4);
              this.pushEvent('save', `¡${p.name} atrapa el disparo!`, p.team, p.name);
            } else {
              // Parry / punch wide toward sidelines so rebounds don't land straight at striker's feet
              const sideDir = Math.abs(this.ball.x) > 1.0 ? Math.sign(this.ball.x) : Math.sign(this.ball.x - p.x || (Math.random() < 0.5 ? -1 : 1));
              this.ball.vx = sideDir * (6.8 + Math.random() * 4.5);
              this.ball.vz = -this.ball.vz * 0.28;
              this.ball.vy = 2.2 + Math.random() * 1.8;
              p.gkAction = this.ball.y > 1.55 ? 'punch' : 'parry';
              p.gkRecoverTimer = 0.46;
              this.reboundActiveUntil = this.elapsedSimSeconds + 2.2;
              this.pushEvent('save', `¡Paradón de ${p.name}!`, p.team, p.name);
              // Optional automatic quick replay on spectacular diving saves
              if (!this.demoMode && !this.onlineMode && this.saveReplayCooldown <= 0 && ballSpeed > 18 && this.replayBuffer.length >= 14) {
                this.saveReplayCooldown = 28;
                this.replayFrames = this.replayBuffer.slice(-26);
                this.replayPlayIdx = 0;
                this.replayKind = 'save';
                this.replayAngle = 'behind_goal';
                this.status = 'replay';
                this.bannerText = 'GRAN ATAJADA';
                this.bannerSubtext = p.name;
              }
            }
            this.getOrCreatePerf(p).saves++;
            if (p.team === 'home') this.stats.homeSaves++;
            else this.stats.awaySaves++;
            this.ball.lastTouchTeam = p.team;
            this.ball.lastTouchPlayerId = p.id;
            this.activeShotTeam = null;
            this.crowdIntensity = Math.min(1, this.crowdIntensity + 0.25);
            this.pendingSounds.push({ type: 'save', power: 0.82 });
            this.stealCooldown = canCatch ? 0.78 : 0.28;
            return;
          } else if (feasibility !== 'unreachable') {
            // Natural 30% miss / shot beats keeper — never re-rolled on subsequent frames
            p.gkAction = 'dive_side';
            p.diveTimer = 0.44;
            p.gkRecoverTimer = 0.5;
            continue;
          }
          continue;
        }
      }

      // Header on aerial ball between 1.3m and 2.15m
      if (!this.ball.ownerId && this.ball.y > 1.3 && p.roleIndex > 0) {
        const attackZ = this.getAttackGoalZ(p.team);
        const toGoalX = -p.x;
        const toGoalZ = attackZ - p.z;
        const kick = computeKickVector(toGoalX, toGoalZ, 0.58, 0.14, 0, p.shootStat);
        this.ball.vx = kick.vx;
        this.ball.vy = Math.min(3.5, kick.vy);
        this.ball.vz = kick.vz;
        this.ball.lastTouchTeam = p.team;
        this.ball.lastTouchPlayerId = p.id;
        this.lastKickTimestamp = this.elapsedSimSeconds;
        p.headerTimer = 0.36;
        p.animState = 'header';
        this.completePendingPassIfMatch(p);
        this.registerShot(p.team, attackZ);
        this.pushEvent('header', `Cabezazo de ${p.name}.`, p.team, p.name);
        this.pendingSounds.push({ type: 'kick', power: 0.65 });
        this.stealCooldown = 0.28;
        return;
      }

      // Opponent steal, recovery, or foul detection on active tackle
      if (this.ball.ownerId && !this.ball.ownerId.startsWith(p.team)) {
        if (this.stealCooldown > 0) continue;
        const owner = this.players.find((o) => o.id === this.ball.ownerId);
        // Protect goalkeeper while clutching the ball with both hands
        if (owner && owner.roleIndex === 0 && (this.gkHoldTimers[owner.id] ?? 0) > 0) continue;
        if (owner && !this.demoMode && this.foulCooldown <= 0) {
          const hitDist = Math.hypot(owner.x - p.x, owner.z - p.z);
          const relSpeed = Math.hypot(p.vx - owner.vx, p.vz - owner.vz);
          const toDefX = p.x - owner.x;
          const toDefZ = p.z - owner.z;
          const toDefLen = Math.hypot(toDefX, toDefZ) || 1;
          const ownerFwdX = Math.sin(owner.facing);
          const ownerFwdZ = Math.cos(owner.facing);
          const fromBehind = (toDefX * ownerFwdX + toDefZ * ownerFwdZ) / toDefLen < -0.35;
          const isTackle = p.tackleTimer > 0;
          const recklessTackle = isTackle && (fromBehind || relSpeed > 6.8 || dist > 1.08);
          const tackleFoulCheckChance = fromBehind
            ? relSpeed >= 4.0
              ? 0.72
              : 0.45
            : recklessTackle
              ? 0.52
              : 0.22;
          const shouldEvaluateBodyFoul = isTackle
            ? hitDist < 1.25 && Math.random() < tackleFoulCheckChance
            : hitDist < 0.94 && relSpeed > 4.2 && Math.random() < 0.08;

          if (shouldEvaluateBodyFoul) {
            const victimGoalZ = this.getAttackGoalZ(owner.team);
            const inPenaltyBox =
              Math.abs(owner.x) < 20.16 && Math.abs(owner.z - victimGoalZ) < 16.5;
            const isLastMan = Math.abs(owner.z - victimGoalZ) < 25;
            const classified = classifyFoulEvent({
              isTackle,
              fromBehind,
              impactSpeed: relSpeed,
              distToBall: dist,
              hitDist,
              isLastMan,
              inPenaltyBox,
            });
            if (classified) {
              owner.fallTimer = classified.severity === 'light' ? 0.45 : 0.92;
              owner.animState = 'fall';

              // Play Advantage if attacker keeps control outside the box on non-grave foul
              if (!inPenaltyBox && classified.severity !== 'grave' && Math.random() < 0.36) {
                this.advantage = {
                  beneficiary: owner.team,
                  foulerId: p.id,
                  foulerTeam: p.team,
                  spotX: owner.x,
                  spotZ: owner.z,
                  isPenalty: false,
                  timer: 2.5,
                  severity: classified.severity,
                  foulKind: classified.kind,
                };
                this.pushEvent(
                  'advantage',
                  `Ventaja para ${owner.team === 'home' ? this.homeClub.shortName : this.awayClub.shortName} (${FOUL_LABELS[classified.kind]}).`,
                  owner.team,
                );
                this.stealCooldown = 0.35;
                this.foulCooldown = 1.6;
                return;
              }
              this.awardFoul(p.id, owner.x, owner.z, inPenaltyBox, classified.severity, classified.kind);
              return;
            }
          }
        }
        if (p.tackleTimer > 0 || dist < 0.88) {
          // Make tackle steals realistically imperfect (modulated by defStat vs dribbleStat & stamina)
          if (p.tackleTimer > 0 && owner) {
            const winChance = Math.max(
              0.38,
              Math.min(
                0.86,
                0.66 + (p.defStat - owner.dribbleStat) * 0.008 + (p.stamina - 65) * 0.002,
              ),
            );
            if (Math.random() > winChance) {
              // Missed lunge: attacker retains ball, defender must recover cleanly
              p.tackleTimer = 0;
              p.tackleCooldown = Math.max(p.tackleCooldown, 1.15);
              p.stunTimer = 0.22;
              this.stealCooldown = 0.25;
              continue;
            }
          }
          if (owner) {
            owner.stunTimer = p.tackleTimer > 0 ? 0.55 : 0.25;
            if (p.tackleTimer > 0) {
              owner.fallTimer = 0.45;
              if (p.team === 'home') this.stats.homeTackles++;
              else this.stats.awayTackles++;
            }
          }
          if (p.team === 'home') this.stats.homeRecoveries = (this.stats.homeRecoveries ?? 0) + 1;
          else this.stats.awayRecoveries = (this.stats.awayRecoveries ?? 0) + 1;
          this.ball.ownerId = p.id;
          this.ball.lastTouchTeam = p.team;
          this.ball.lastTouchPlayerId = p.id;
          this.pendingPass = null;
          this.activeShotTeam = null;
          this.lastShotOrigin = null;
          this.stealCooldown = 0.45;
          this.lastPassOffside = null;
          this.triggerCounterAttack(p.team, 4.6);
          this.pendingSounds.push({ type: 'kick', power: 0.35 });
          return;
        }
      } else if (!this.ball.ownerId) {
        // Ball controlled from loose play / pass reception / interception
        this.completePendingPassIfMatch(p);
        this.ball.ownerId = p.id;
        this.ball.lastTouchTeam = p.team;
        this.ball.lastTouchPlayerId = p.id;
        if (p.roleIndex === 0) {
          const attackDir = -Math.sign(this.getDefendGoalZ(p.team));
          p.gkAction = 'catch';
          p.facing = Math.atan2(0 - p.x, attackDir * 14);
          this.gkHoldTimers[p.id] = 0.58;
          this.ball.y = 1.12;
          this.stealCooldown = 0.68;
        } else {
          p.receiveTimer = 0.24;
          this.stealCooldown = 0.22;
        }
        this.activeShotTeam = null;
        this.lastShotOrigin = null;
        this.lastPassOffside = null;
        return;
      }
    }
  }

  private completePendingPassIfMatch(receiver: FieldPlayerState): void {
    const pp = this.pendingPass;
    if (!pp) return;
    if (receiver.team === pp.team && receiver.id !== pp.passerId) {
      // Genuine completed pass to a teammate!
      if (pp.team === 'home') this.stats.homePasses++;
      else this.stats.awayPasses++;
      const passer = this.players.find((pl) => pl.id === pp.passerId);
      if (passer) this.getOrCreatePerf(passer).passesCompleted++;
      this.lastPassInfo = {
        passerId: pp.passerId,
        team: pp.team,
        expiresAt: this.elapsedSimSeconds + 5.0,
      };
    } else if (receiver.team !== pp.team) {
      // Opponent intercepted the pass -> count recovery and trigger counterattack!
      if (receiver.team === 'home') this.stats.homeRecoveries = (this.stats.homeRecoveries ?? 0) + 1;
      else this.stats.awayRecoveries = (this.stats.awayRecoveries ?? 0) + 1;
      this.getOrCreatePerf(receiver).recoveries++;
      const passer = this.players.find((pl) => pl.id === pp.passerId);
      if (passer) this.getOrCreatePerf(passer).errors++;
      this.triggerCounterAttack(receiver.team, 4.6);
    }
    this.pendingPass = null;
  }

  private findClosestOutfieldIndex(team: 'home' | 'away', excludeIdx: number): number {
    const start = team === 'home' ? 1 : 12;
    const end = team === 'home' ? 11 : 22;
    let bestIdx = start;
    let bestDist = Infinity;
    for (let i = start; i < end; i++) {
      if (i === excludeIdx || this.players[i]?.redCard) continue;
      const d = Math.hypot(this.players[i].x - this.ball.x, this.players[i].z - this.ball.z);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  public toNetSnapshot(): NetMatchSnapshot {
    return {
      tick: this.tickCount,
      status: this.status,
      homeScore: this.homeScore,
      awayScore: this.awayScore,
      minute: this.getMinute(),
      half: this.half,
      ball: [
        Math.round(this.ball.x * 100) / 100,
        Math.round(this.ball.y * 100) / 100,
        Math.round(this.ball.z * 100) / 100,
        Math.round(this.ball.vx * 100) / 100,
        Math.round(this.ball.vy * 100) / 100,
        Math.round(this.ball.vz * 100) / 100,
      ],
      players: this.players.map((p) => [
        Math.round(p.x * 100) / 100,
        Math.round(p.z * 100) / 100,
        Math.round(p.facing * 100) / 100,
        Math.round(p.stridePhase * 100) / 100,
      ]),
      ownerIdx: this.ball.ownerId ? this.players.findIndex((p) => p.id === this.ball.ownerId) : -1,
      homeActiveIdx: this.homeActiveIdx,
      awayActiveIdx: this.awayActiveIdx,
      bannerText: this.bannerText,
    };
  }
}
