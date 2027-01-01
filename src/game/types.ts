export type LeagueId = 'premier' | 'laliga' | 'nations';
export type Position = 'POR' | 'DEF' | 'MED' | 'DEL';
export type FormationId = '4-3-3' | '4-4-2' | '4-2-3-1' | '3-5-2' | '4-1-4-1' | '5-3-2';
export type Difficulty = 'easy' | 'amateur' | 'pro' | 'legend';
export type TimeOfDay = 'day' | 'dusk' | 'night';
export type CameraMode = 'broadcast' | 'tele' | 'behind' | 'orbit';
export type GraphicsQuality = 'ultra' | 'high' | 'medium' | 'low';
export type TouchControlsMode = 'auto' | 'on' | 'off';
export type GameScreen =
  | 'title'
  | 'team-select'
  | 'pre-match'
  | 'playing'
  | 'career'
  | 'multiplayer'
  | 'tournament'
  | 'training'
  | 'exit';
export type MatchStatus =
  | 'idle'
  | 'entrance'
  | 'kickoff'
  | 'playing'
  | 'set_piece_corner'
  | 'set_piece_free_kick'
  | 'set_piece_penalty'
  | 'set_piece_goal_kick'
  | 'set_piece_throw_in'
  | 'referee_call'
  | 'var_review'
  | 'substitution'
  | 'goal'
  | 'replay'
  | 'halftime'
  | 'penalty_shootout'
  | 'fulltime'
  | 'paused';

export type PenaltyKickResult = 'goal' | 'saved' | 'miss';

export interface PenaltyShootoutState {
  turn: 'home' | 'away';
  phase: 'aim' | 'kick_flight' | 'result';
  homeShots: PenaltyKickResult[];
  awayShots: PenaltyKickResult[];
  homeGoals: number;
  awayGoals: number;
  targetNormX: number | null;
  targetNormY: number | null;
  keeperDiveX: number | null;
  keeperDiveY: number | null;
  userKeeperChoice: { x: number; y: number } | null;
  lastResultText: string | null;
  lastKickOutcome: PenaltyKickResult | null;
  phaseTimer: number;
  winner: 'home' | 'away' | null;
  suddenDeath: boolean;
}

export type TeamTactic =
  | 'high_press'
  | 'balanced'
  | 'park_bus'
  | 'counter'
  | 'possession'
  | 'wing_play'
  | 'center_attack'
  | 'defensive'
  | 'attacking';

export type CelebrateStyle = 'arms_up' | 'slide' | 'fist' | 'group' | 'crowd_run' | 'individual';

export type WeatherCondition = 'clear' | 'rain' | 'snow' | 'wind';

export interface WeatherPhysicsModifiers {
  rollFrictionMult: number;
  restitutionMult: number;
  airDragMult: number;
  windX: number;
  windZ: number;
}

export interface WeatherState {
  condition: WeatherCondition;
  intensity: number;
  wetness: number;
  windX: number;
  windZ: number;
  windSpeedKmh: number;
  changeMinute?: number;
  changedOnce?: boolean;
}

export type VarReviewKind = 'goal' | 'penalty' | 'red_card';
export type VarDecision = 'checking' | 'confirmed' | 'overturned';

export interface VarReviewState {
  kind: VarReviewKind;
  team: 'home' | 'away';
  playerName: string;
  reason: string;
  decision: VarDecision;
  timer: number;
  duration: number;
  overturnPlanned: boolean;
  resolved: boolean;
  offendingPlayerId?: string;
  spotX?: number;
  spotZ?: number;
  goalKind?: 'open' | 'penalty' | 'free_kick';
  resumeStatus: MatchStatus;
}

export type ReplayAngle = 'aerial' | 'behind_goal' | 'sideline' | 'closeup';
export type ReplayKind = 'goal' | 'save' | 'var';

export type InjurySeverity = 'none' | 'knock' | 'injured';

export interface InjuryAlertState {
  playerId: string;
  playerName: string;
  number: number;
  team: 'home' | 'away';
  severity: InjurySeverity;
  bodyPart: string;
  timer: number;
  treated: boolean;
}

export type EntranceStage = 'stadium' | 'walkout' | 'lineups' | 'captains' | 'handshake' | 'coin_toss';

export interface EntranceState {
  stage: EntranceStage;
  progress: number;
  totalDuration: number;
  elapsed: number;
  isMajorMatch: boolean;
  coinWinnerTeam: 'home' | 'away';
  homeCaptain: string;
  awayCaptain: string;
}

export interface PlayerMatchPerformance {
  playerId: string;
  name: string;
  number: number;
  team: 'home' | 'away';
  clubId: string;
  position: Position;
  goals: number;
  assists: number;
  passesCompleted: number;
  passesAttempted: number;
  tackles: number;
  recoveries: number;
  saves: number;
  goalsConceded: number;
  fouls: number;
  yellowCards: number;
  redCard: boolean;
  errors: number;
  injuries: number;
  minutesPlayed: number;
  rating: number;
  isMvp?: boolean;
}

export interface PlayerCareerHistoryMatch {
  timestamp: number;
  opponent: string;
  rating: number;
  goals: number;
  assists: number;
  minutes: number;
  mvp?: boolean;
}

export interface PlayerCareerHistoryEntry {
  key: string;
  name: string;
  clubId: string;
  position: Position;
  number: number;
  matchesPlayed: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  injuries: number;
  minutesPlayed: number;
  totalRating: number;
  bestRating: number;
  awards: string[];
  history: PlayerCareerHistoryMatch[];
}

export type PlayerCareerHistoryMap = Record<string, PlayerCareerHistoryEntry>;

export type TrainingDrillId =
  | 'shooting'
  | 'passing'
  | 'dribbling'
  | 'penalties'
  | 'free_kicks'
  | 'crossing'
  | 'headers'
  | 'goalkeeping';

export interface TrainingHudState {
  drillId: TrainingDrillId;
  title: string;
  objective: string;
  score: number;
  targetScore: number;
  attempts: number;
  maxAttempts: number;
  streak: number;
  timeLeft: number;
  completed: boolean;
  passed: boolean;
  bestScore: number;
  feedback?: string | null;
}

export type TrainingBestScores = Partial<Record<TrainingDrillId, number>>;

export type GkActionType =
  | 'none'
  | 'dive_side'
  | 'dive_high'
  | 'save_low'
  | 'parry'
  | 'punch'
  | 'catch'
  | 'scoop'
  | 'shuffle'
  | 'crouch'
  | 'stretch'
  | 'jump'
  | 'throw'
  | 'punt'
  | 'rush_1v1'
  | 'rush_cross'
  | 'recover';

export type KickKind =
  | 'short_pass'
  | 'long_pass'
  | 'first_time'
  | 'power_shot'
  | 'finesse_shot';

export type PlayerAnimState =
  | 'idle'
  | 'walk'
  | 'jog'
  | 'run'
  | 'sprint'
  | 'brake'
  | 'cut'
  | 'dribble'
  | 'shield'
  | 'receive'
  | 'kick'
  | 'header'
  | 'volley'
  | 'jump'
  | 'aerial_duel'
  | 'tackle'
  | 'fall'
  | 'protest'
  | 'celebrate'
  | 'throw_in'
  | 'set_piece_wait'
  | 'press'
  | 'tired'
  | 'gk';

export type SetPieceKind = 'corner' | 'free_kick' | 'penalty' | 'goal_kick' | 'throw_in';

export interface SetPieceState {
  kind: SetPieceKind;
  team: 'home' | 'away';
  takerId: string;
  spotX: number;
  spotZ: number;
  aimAngle: number;
  aimPower: number;
  aimSide: -1 | 0 | 1;
  aiWaitTimer: number;
  userDefendingPenaltyDive: -1 | 0 | 1;
  hasWall: boolean;
  wallPlayerIds: string[];
  shotReady: boolean;
  savedCurve?: number;
  manualTargetX?: number | null;
  manualTargetY?: number | null;
  manualTargetZ?: number | null;
  passTargetPlayerId?: string | null;
  passTargetPlayerName?: string | null;
  passTargetPlayerNumber?: number | null;
  distanceMeters?: number;
}

export interface FourthOfficialBoard {
  kind: 'added_time' | 'substitution';
  addedMinutes?: number;
  team?: 'home' | 'away';
  outNumber?: number;
  outName?: string;
  inNumber?: number;
  inName?: string;
  timer: number;
}

export type FoulKind =
  | 'illegal_tackle'
  | 'push'
  | 'trip'
  | 'grab'
  | 'hit'
  | 'from_behind';

export type FoulSeverity = 'light' | 'normal' | 'grave';

export type RefereePhase = 'none' | 'running_to_spot' | 'whistle' | 'show_card' | 'point_spot';

export interface RefereeState {
  x: number;
  z: number;
  facing: number;
  stridePhase: number;
  armRaised: boolean;
  cardColor: 'yellow' | 'red' | null;
  cardTimer: number;
  phase?: RefereePhase;
  pointDirX?: number;
  pointDirZ?: number;
}

export interface RefereeCardEvent {
  color: 'yellow' | 'red' | 'none';
  playerName: string;
  number: number;
  team: 'home' | 'away';
  reason: string;
  foulKind?: FoulKind;
  severity?: FoulSeverity;
  isPenalty?: boolean;
}

export interface BenchPlayerState {
  card: PlayerCard;
  warmingUp: boolean;
  warmUpLevel: number;
  used: boolean;
}

export interface PlayerLineupItem {
  id: string;
  name: string;
  number: number;
  position: Position;
  rating: number;
  stamina: number;
  yellowCards: number;
  redCard: boolean;
  isActive: boolean;
}

export interface SubstitutionAnimState {
  team: 'home' | 'away';
  outPlayerId: string;
  outNumber: number;
  outName: string;
  inCard: PlayerCard;
  inX: number;
  inZ: number;
  outStartX: number;
  outStartZ: number;
  touchlineX: number;
  touchlineZ: number;
  progress: number;
  resumeStatus: MatchStatus;
}

export interface ReplayFrame {
  ball: [number, number, number];
  players: Array<
    [number, number, number, number, number, number, number]
    | [number, number, number, number, number, number, number, number, number, number, number, number]
  >;
}

export type CrestPattern =
  | 'stripes'
  | 'halves'
  | 'sash'
  | 'solid'
  | 'hoops'
  | 'quarters'
  | 'cross'
  | 'band';

export interface PlayerCard {
  id: string; name: string; number: number; position: Position; rating: number;
  pace: number; shooting: number; passing: number; defending: number; dribbling: number; physical: number;
  age: number; valueM: number; salaryK: number; clubId: string; stamina: number; goals: number; assists: number;
  skinTone: string; hairColor: string;
}
export interface ClubKit {
  primary: string; secondary: string; accent: string; shorts: string; socks: string;
  pattern: CrestPattern; gkPrimary: string; gkSecondary: string;
}
export interface Club {
  id: string; name: string; shortName: string; abbr: string; league: LeagueId; stadium: string; city: string;
  budgetM: number; attack: number; midfield: number; defense: number; rating: number; formation: FormationId;
  kit: ClubKit; crestColors: [string, string, string]; crestShape: 'shield' | 'circle' | 'classic' | 'diamond' | 'flag';
  countryCode?: string; fifaRank?: number;
  players: PlayerCard[];
}
export interface MatchConfig {
  homeClubId: string; awayClubId: string; durationMinutes: number; difficulty: Difficulty; timeOfDay: TimeOfDay;
  homeFormation: FormationId; awayFormation: FormationId; isCareerMatch?: boolean; careerFixtureId?: string;
  isTournamentMatch?: boolean; tournamentMatchId?: string; isMultiplayer?: boolean;
  multiplayerRole?: 'host' | 'guest'; roomCode?: string;
  weather?: WeatherCondition;
  isTraining?: boolean;
  trainingDrill?: TrainingDrillId;
  importance?: 'friendly' | 'league' | 'knockout' | 'final';
}
export interface BallState {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; spinX: number; spinY: number; spinZ: number;
  ownerId: string | null; lastTouchTeam: 'home' | 'away' | null; lastTouchPlayerId: string | null; lastKickTime: number;
}
export interface FieldPlayerState {
  id: string; name: string; number: number; team: 'home' | 'away'; roleIndex: number; position: Position;
  rating: number;
  x: number; z: number; vx: number; vz: number; facing: number; homeX: number; homeZ: number; stamina: number;
  speedStat: number; shootStat: number; passStat: number; defStat: number; dribbleStat: number;
  stridePhase: number; kickTimer: number; tackleTimer: number; tackleCooldown: number; diveTimer: number;
  diveDir: number; stunTimer: number; skinTone: string; hairColor: string;
  yellowCards: number; redCard: boolean;
  animState: PlayerAnimState;
  headerTimer: number; volleyTimer: number; fallTimer: number; protestTimer: number;
  celebrateTimer: number; celebrateStyle: CelebrateStyle; throwInTimer: number;
  gkAction: GkActionType; gkRecoverTimer: number;
  isSubbingOut: boolean; isSubbingIn: boolean;
  exitingPitch?: boolean;
  injurySeverity?: InjurySeverity;
  injuryTimer?: number;
  celebrateTargetX?: number;
  celebrateTargetZ?: number;
  preferredFoot?: 'left' | 'right';
  receiveTimer?: number;
  shielding?: boolean;
  kickKind?: KickKind;
}
export interface MatchEventItem {
  id: string; minute: number;
  type:
    | 'goal'
    | 'kickoff'
    | 'halftime'
    | 'fulltime'
    | 'save'
    | 'post'
    | 'corner'
    | 'free_kick'
    | 'penalty'
    | 'goal_kick'
    | 'throw_in'
    | 'foul'
    | 'yellow_card'
    | 'red_card'
    | 'offside'
    | 'advantage'
    | 'substitution'
    | 'added_time'
    | 'header'
    | 'volley'
    | 'var_check'
    | 'var_confirmed'
    | 'var_overturned'
    | 'injury'
    | 'weather_change';
  team?: 'home' | 'away'; playerName?: string; text: string;
  goalKind?: 'open' | 'penalty' | 'free_kick';
  isDoubleYellow?: boolean;
}
export interface MatchStats {
  homePossessionTime: number; awayPossessionTime: number; homeShots: number; awayShots: number;
  homeShotsOnTarget: number; awayShotsOnTarget: number; homePasses: number; awayPasses: number;
  homeTackles: number; awayTackles: number;
  homeCorners: number; awayCorners: number;
  homeFouls: number; awayFouls: number;
  homeYellowCards: number; awayYellowCards: number;
  homeRedCards: number; awayRedCards: number;
  homeOffsides: number; awayOffsides: number;
  homeSubs: number; awaySubs: number;
  homeSaves: number; awaySaves: number;
  homePassAttempts?: number; awayPassAttempts?: number;
  homeRecoveries?: number; awayRecoveries?: number;
  homeBlocks?: number; awayBlocks?: number;
  homeInjuries?: number; awayInjuries?: number;
}
export interface MatchHudSnapshot {
  status: MatchStatus; homeScore: number; awayScore: number; minute: number; second: number; half: 1 | 2; addedTime: number;
  showAddedTimeBadge: boolean;
  activePlayerName: string; activePlayerNumber: number; activePlayerStamina: number; activePlayerPos: Position;
  shotCharge: number; curveAmount: number; ballSpeedKmh: number; ballHeightM: number;
  possession: 'home' | 'away' | 'loose'; lastEvent: MatchEventItem | null; events: MatchEventItem[];
  stats: MatchStats; homeClubId: string; awayClubId: string; homeTeamName: string; homeTeamAbbr: string; awayTeamName: string; awayTeamAbbr: string;
  homePrimary: string; awayPrimary: string; cameraMode: CameraMode; muted: boolean;
  bannerText: string | null; bannerSubtext: string | null; scorerName: string | null; scorerTeam: 'home' | 'away' | null;
  setPiece: SetPieceState | null;
  advantageTeam: 'home' | 'away' | null;
  refereeCard: RefereeCardEvent | null;
  fourthOfficialBoard: FourthOfficialBoard | null;
  homeFormation: FormationId;
  awayFormation: FormationId;
  homeTactic: TeamTactic;
  awayTactic: TeamTactic;
  homeLineup: PlayerLineupItem[];
  homeBench: BenchPlayerState[];
  homeSubsLeft: number;
  awaySubsLeft: number;
  isReplay: boolean;
  crowdIntensity: number;
  kickoffWaiting?: boolean;
  penaltyShootout?: PenaltyShootoutState | null;
  shootoutSummary?: string | null;
  isPressing?: boolean;
  rivalPassInFlight?: boolean;
  timeline?: MatchEventItem[];
  weather?: WeatherState;
  varReview?: VarReviewState | null;
  replayAngle?: ReplayAngle;
  replayKind?: ReplayKind;
  injuryAlert?: InjuryAlertState | null;
  entranceState?: EntranceState | null;
  playerRatings?: PlayerMatchPerformance[];
  matchImportance?: 'friendly' | 'league' | 'knockout' | 'final';
}
export interface StandingRow { clubId: string; played: number; won: number; drawn: number; lost: number; gf: number; ga: number; points: number; }
export interface Fixture { id: string; matchday: number; homeClubId: string; awayClubId: string; homeScore?: number; awayScore?: number; played: boolean; }
export interface TransferRecord { id: string; playerName: string; position: Position; rating: number; fromClubId: string; toClubId: string; feeM: number; matchday: number; timestamp: number; }
export interface CareerState {
  managerName: string; season: string; leagueId: LeagueId; clubId: string; budgetM: number; formation: FormationId;
  matchday: number; totalMatchdays: number; squad: PlayerCard[];
  allClubs: Record<string, { budgetM: number; players: PlayerCard[]; rating: number }>;
  standings: StandingRow[]; fixtures: Fixture[]; transfers: TransferRecord[]; lastMessage: string | null;
}
export interface PlayerInputState {
  moveX: number; moveZ: number; sprint: boolean; shootHeld: boolean; shootReleasedPower: number;
  passPressed: boolean; throughPressed: boolean; tacklePressed: boolean; switchPressed: boolean; curve: number;
  crossPressed?: boolean; placement?: boolean; pressHeld?: boolean;
}
export interface MultiplayerLobbyRoom {
  code: string; hostName: string; hostClubId: string; guestName: string | null; guestClubId: string | null;
  hostReady: boolean; guestReady: boolean; status: 'waiting' | 'ready' | 'playing'; createdAt: number;
}
export interface MultiplayerChatMessage { id: string; sender: string; text: string; time: number; }
export interface NetMatchSnapshot {
  tick: number; status: MatchStatus; homeScore: number; awayScore: number; minute: number; half: 1 | 2;
  ball: [number, number, number, number, number, number]; players: Array<[number, number, number, number]>;
  ownerIdx: number; homeActiveIdx: number; awayActiveIdx: number; bannerText: string | null;
}
export interface GameOptions {
  muted: boolean; uiSfx: boolean; volume: number; defaultCamera: Exclude<CameraMode, 'orbit'>;
  graphicsQuality: GraphicsQuality; touchControls: TouchControlsMode;
  commentatorEnabled?: boolean;
  commentatorVolume?: number;
  commentatorEngine?: 'neural' | 'local';
  commentatorDuo?: boolean;
}
export interface RecentMatchRecord {
  id: string; homeClubId: string; awayClubId: string; homeScore: number; awayScore: number;
  mode: 'quick' | 'career' | 'tournament' | 'online'; timestamp: number;
}
export interface PlayerStatsSummary {
  played: number; won: number; drawn: number; lost: number; goalsFor: number; goalsAgainst: number;
  winStreak: number; bestStreak: number; recent: RecentMatchRecord[];
}
export type TournamentRound = 'quarter' | 'semi' | 'final';
export interface TournamentMatch {
  id: string; round: TournamentRound; slot: number; homeClubId: string | null; awayClubId: string | null;
  homeScore?: number; awayScore?: number; winnerClubId?: string; played: boolean;
}
export interface TournamentState {
  id: string; name: string; scope: 'mixed' | LeagueId; userClubId: string;
  matches: TournamentMatch[]; championClubId: string | null; createdAt: number;
}
