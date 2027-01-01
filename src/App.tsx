import { useCallback, useEffect, useRef, useState } from 'react';
import { TitleScreen } from './components/TitleScreen';
import { TeamSelector } from './components/TeamSelector';
import { PreMatchIntro } from './components/PreMatchIntro';
import { MatchHud } from './components/MatchHud';
import { CareerHub } from './components/CareerHub';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { TournamentHub } from './components/TournamentHub';
import { OptionsModal } from './components/OptionsModal';
import { StatsModal } from './components/StatsModal';
import { ControlsModal } from './components/ControlsModal';
import { ExitConfirmModal, ExitStandbyScreen } from './components/ExitScreen';
import { AnatomyInspectorOverlay } from './components/AnatomyInspectorOverlay';
import { TrainingHub } from './components/TrainingHub';
import { TrainingHudOverlay } from './components/TrainingHudOverlay';
import { getClubById } from './data/clubs';
import { stadiumAudio } from './game/audio';
import {
  loadPlayerHistory,
  recordMatchIntoPlayerHistory,
  savePlayerHistory,
} from './game/playerHistory';
import type { CommentatorStatus } from './game/commentator';
import {
  applyFixtureResult,
  loadCareer,
  saveCareer,
  simulateMatchday,
} from './game/career';
import {
  applyTournamentResult,
  createTournament,
  EMPTY_STATS,
  loadOptions,
  loadStats,
  loadTournament,
  recordMatchResult,
  saveOptions,
  saveStats,
  saveTournament,
  simulateTournamentRound,
} from './game/storage';
import {
  FootballSceneController,
  type InspectorAnimPreset,
  type InspectorLayerMode,
  type MinimapEntity,
} from './game/footballScene';
import type {
  CareerState,
  GameOptions,
  GameScreen,
  LeagueId,
  MatchConfig,
  MatchHudSnapshot,
  NetMatchSnapshot,
  PlayerCareerHistoryMap,
  PlayerInputState,
  PlayerStatsSummary,
  TournamentMatch,
  TournamentState,
  TrainingDrillId,
  TrainingHudState,
} from './game/types';

const DEFAULT_MATCH_CONFIG: MatchConfig = {
  homeClubId: 'real-madrid',
  awayClubId: 'arsenal',
  durationMinutes: 5,
  difficulty: 'pro',
  timeOfDay: 'night',
  homeFormation: '4-3-3',
  awayFormation: '4-3-3',
};

const INITIAL_HUD: MatchHudSnapshot = {
  status: 'entrance',
  homeScore: 0,
  awayScore: 0,
  minute: 0,
  second: 0,
  half: 1,
  addedTime: 1,
  showAddedTimeBadge: false,
  activePlayerName: 'Mbappé',
  activePlayerNumber: 9,
  activePlayerStamina: 100,
  activePlayerPos: 'DEL',
  shotCharge: 0,
  curveAmount: 0,
  ballSpeedKmh: 0,
  ballHeightM: 0,
  possession: 'loose',
  lastEvent: null,
  events: [],
  timeline: [],
  stats: {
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
  },
  homeClubId: DEFAULT_MATCH_CONFIG.homeClubId,
  awayClubId: DEFAULT_MATCH_CONFIG.awayClubId,
  homeTeamName: 'Real Madrid',
  homeTeamAbbr: 'RMA',
  awayTeamName: 'Arsenal',
  awayTeamAbbr: 'ARS',
  homePrimary: '#f5f6f4',
  awayPrimary: '#d91920',
  cameraMode: 'broadcast',
  muted: false,
  bannerText: null,
  bannerSubtext: null,
  scorerName: null,
  scorerTeam: null,
  setPiece: null,
  advantageTeam: null,
  refereeCard: null,
  fourthOfficialBoard: null,
  homeFormation: '4-3-3',
  awayFormation: '4-3-3',
  homeTactic: 'balanced',
  awayTactic: 'balanced',
  homeLineup: [],
  homeBench: [],
  homeSubsLeft: 5,
  awaySubsLeft: 5,
  isReplay: false,
  crowdIntensity: 0.2,
  kickoffWaiting: false,
  penaltyShootout: null,
  shootoutSummary: null,
  isPressing: false,
  rivalPassInFlight: false,
};

export function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<FootballSceneController | null>(null);
  const activeConfigRef = useRef<MatchConfig>(DEFAULT_MATCH_CONFIG);
  const pendingSquadRef = useRef<CareerState['squad'] | undefined>(undefined);
  const careerRef = useRef<CareerState | null>(loadCareer());
  const tournamentRef = useRef<TournamentState | null>(loadTournament());
  const statsRef = useRef<PlayerStatsSummary>(loadStats());
  const playerHistoryRef = useRef<PlayerCareerHistoryMap>(loadPlayerHistory());
  const netSendInputRef = useRef<((input: PlayerInputState) => void) | null>(null);

  const [screen, setScreen] = useState<GameScreen>('title');
  const [matchConfig, setMatchConfig] = useState<MatchConfig>(DEFAULT_MATCH_CONFIG);
  const [hud, setHud] = useState<MatchHudSnapshot>(INITIAL_HUD);
  const [career, setCareer] = useState<CareerState | null>(careerRef.current);
  const [tournament, setTournament] = useState<TournamentState | null>(tournamentRef.current);
  const [options, setOptions] = useState<GameOptions>(() => loadOptions());
  const [stats, setStats] = useState<PlayerStatsSummary>(statsRef.current);
  const [playerHistory, setPlayerHistory] = useState<PlayerCareerHistoryMap>(playerHistoryRef.current);
  const [trainingClubId, setTrainingClubId] = useState<string>(DEFAULT_MATCH_CONFIG.homeClubId);
  const [trainingActive, setTrainingActive] = useState(false);
  const [trainingHud, setTrainingHud] = useState<TrainingHudState | null>(null);
  const [showOptions, setShowOptions] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [tournamentInitialScope, setTournamentInitialScope] = useState<'mixed' | LeagueId>('mixed');
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [showInspector, setShowInspector] = useState(false);
  const [inspectorAnim, setInspectorAnim] = useState<InspectorAnimPreset>('idle');
  const [inspectorLayer, setInspectorLayer] = useState<InspectorLayerMode>('player');
  const [inspectorSpeed, setInspectorSpeed] = useState<number>(1);
  const [commentatorStatus, setCommentatorStatus] = useState<CommentatorStatus>({
    state: 'ready',
    engine: 'neural',
  });

  useEffect(() => {
    const check = () => {
      setIsTouchDevice(
        'ontouchstart' in window ||
          navigator.maxTouchPoints > 0 ||
          window.matchMedia('(pointer: coarse)').matches,
      );
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const syncCareer = useCallback((next: CareerState | null) => {
    careerRef.current = next;
    setCareer(next);
  }, []);

  const syncTournament = useCallback((next: TournamentState | null) => {
    tournamentRef.current = next;
    saveTournament(next);
    setTournament(next);
  }, []);

  const syncStats = useCallback((next: PlayerStatsSummary) => {
    statsRef.current = next;
    saveStats(next);
    setStats(next);
  }, []);

  const applyOptions = useCallback((next: GameOptions) => {
    setOptions(next);
    saveOptions(next);
    stadiumAudio.setMuted(next.muted);
    stadiumAudio.setVolume(next.volume);
    stadiumAudio.setUiSfx(next.uiSfx);
    sceneRef.current?.setGraphicsQuality(next.graphicsQuality);
    sceneRef.current?.setDefaultCamera(next.defaultCamera);
    sceneRef.current?.setCommentatorEnabled(next.commentatorEnabled !== false);
    sceneRef.current?.setCommentatorVolume(next.commentatorVolume ?? 0.9);
    sceneRef.current?.setCommentatorEngine(next.commentatorEngine === 'local' ? 'local' : 'neural');
    sceneRef.current?.setCommentatorDuo(next.commentatorDuo !== false);
  }, []);

  // Mirror game state to document.body.dataset.state for testability
  useEffect(() => {
    if (screen === 'playing') {
      if (hud.status === 'paused') document.body.dataset.state = 'paused';
      else if (hud.status === 'fulltime') document.body.dataset.state = 'gameover';
      else document.body.dataset.state = 'playing';
    } else if (screen === 'team-select') {
      document.body.dataset.state = 'team-select';
    } else if (screen === 'pre-match') {
      document.body.dataset.state = 'pre-match';
    } else {
      document.body.dataset.state = 'title';
    }
  }, [screen, hud.status]);

  // Mount Three.js 3D stadium engine ONCE
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const initialOpts = loadOptions();
    stadiumAudio.setMuted(initialOpts.muted);
    stadiumAudio.setVolume(initialOpts.volume);
    stadiumAudio.setUiSfx(initialOpts.uiSfx);

    let controller: FootballSceneController;
    try {
      controller = new FootballSceneController(mount, DEFAULT_MATCH_CONFIG, {
        onHudUpdate: (snap) => setHud(snap),
        onFulltime: (homeScore, awayScore) => {
          const cfg = activeConfigRef.current;
          const userSide: 'home' | 'away' =
            cfg.isMultiplayer && cfg.multiplayerRole === 'guest'
              ? 'away'
              : cfg.isTournamentMatch && tournamentRef.current && cfg.awayClubId === tournamentRef.current.userClubId
                ? 'away'
                : 'home';
          const mode: 'quick' | 'career' | 'tournament' | 'online' = cfg.isMultiplayer
            ? 'online'
            : cfg.isCareerMatch
              ? 'career'
              : cfg.isTournamentMatch
                ? 'tournament'
                : 'quick';

          syncStats(
            recordMatchResult(
              statsRef.current,
              {
                homeClubId: cfg.homeClubId,
                awayClubId: cfg.awayClubId,
                homeScore,
                awayScore,
                mode,
              },
              userSide,
            ),
          );

          if (cfg.isCareerMatch && cfg.careerFixtureId && careerRef.current) {
            let next = applyFixtureResult(careerRef.current, cfg.careerFixtureId, homeScore, awayScore);
            next = simulateMatchday(next, false);
            saveCareer(next);
            syncCareer(next);
          }

          if (cfg.isTournamentMatch && cfg.tournamentMatchId && tournamentRef.current) {
            let nextCup = applyTournamentResult(tournamentRef.current, cfg.tournamentMatchId, homeScore, awayScore);
            nextCup = simulateTournamentRound(nextCup, false);
            syncTournament(nextCup);
          }

          // Persist individual player match history & awards
          const ratings = controller.getLastPlayerRatings();
          if (ratings.length > 0) {
            const homeName = getClubById(cfg.homeClubId).shortName;
            const awayName = getClubById(cfg.awayClubId).shortName;
            const nextHistory = recordMatchIntoPlayerHistory(
              playerHistoryRef.current,
              ratings,
              { home: homeName, away: awayName },
            );
            playerHistoryRef.current = nextHistory;
            savePlayerHistory(nextHistory);
            setPlayerHistory(nextHistory);
          }
        },
        onPauseRequest: () => {
          controller.togglePause();
        },
        onSendNetInput: (input) => {
          netSendInputRef.current?.(input);
        },
        onTrainingUpdate: (nextHud) => {
          setTrainingHud(nextHud);
        },
      });
      setEngineError(null);
    } catch {
      setEngineError('No se pudo iniciar el motor gráfico 3D (WebGL) en este navegador. Prueba a recargar la página o activar la aceleración por hardware.');
      return;
    }
    controller.setGraphicsQuality(initialOpts.graphicsQuality);
    controller.setDefaultCamera(initialOpts.defaultCamera);
    controller.setCommentatorEnabled(initialOpts.commentatorEnabled !== false);
    controller.setCommentatorVolume(initialOpts.commentatorVolume ?? 0.9);
    controller.setCommentatorEngine(initialOpts.commentatorEngine === 'local' ? 'local' : 'neural');
    controller.setCommentatorDuo(initialOpts.commentatorDuo !== false);
    controller.setCommentatorStatusListener((status) => setCommentatorStatus(status));
    sceneRef.current = controller;

    // Support ?autostart=1 to skip title straight into live 11v11 gameplay
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      activeConfigRef.current = DEFAULT_MATCH_CONFIG;
      controller.startMatch(DEFAULT_MATCH_CONFIG);
      setScreen('playing');
    }

    return () => {
      controller.dispose();
      sceneRef.current = null;
    };
  }, [syncCareer, syncStats, syncTournament]);

  // Keep single WebGL context synchronized with active screen mode
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (screen === 'team-select') {
      scene.setShowcaseClubs(matchConfig.homeClubId, matchConfig.awayClubId);
      scene.setViewMode('showcase');
    } else if (screen === 'title' || screen === 'career' || screen === 'multiplayer' || screen === 'tournament' || screen === 'exit') {
      scene.setViewMode('menu');
    }
  }, [screen, matchConfig.homeClubId, matchConfig.awayClubId]);

  const launchMatchDirect = useCallback(
    (config: MatchConfig, homeSquadOverride?: CareerState['squad']) => {
      stadiumAudio.unlock();
      activeConfigRef.current = config;
      netSendInputRef.current = null;
      sceneRef.current?.startMatch(config, homeSquadOverride);
      setScreen('playing');
      (document.activeElement as HTMLElement | null)?.blur?.();
    },
    [],
  );

  const beginWithPreMatchIntro = useCallback(
    (config: MatchConfig, homeSquadOverride?: CareerState['squad']) => {
      stadiumAudio.unlock();
      activeConfigRef.current = config;
      pendingSquadRef.current = homeSquadOverride;
      netSendInputRef.current = null;
      setMatchConfig(config);
      sceneRef.current?.setShowcaseClubs(config.homeClubId, config.awayClubId);
      sceneRef.current?.setViewMode('showcase');
      setScreen('pre-match');
    },
    [],
  );

  const handleStartOnlineMatch = useCallback(
    (
      config: MatchConfig,
      sendInput: (input: PlayerInputState) => void,
      registerSnapshotHandler: (cb: (snap: NetMatchSnapshot) => void) => void,
    ) => {
      stadiumAudio.unlock();
      activeConfigRef.current = config;
      netSendInputRef.current = sendInput;
      registerSnapshotHandler((snap) => sceneRef.current?.applyNetSnapshot(snap));
      sceneRef.current?.startMatch(config);
      setScreen('playing');
    },
    [],
  );

  const handlePlayTournamentMatch = useCallback(
    (match: TournamentMatch) => {
      if (!match.homeClubId || !match.awayClubId) return;
      beginWithPreMatchIntro({
        homeClubId: match.homeClubId,
        awayClubId: match.awayClubId,
        durationMinutes: matchConfig.durationMinutes,
        difficulty: matchConfig.difficulty,
        timeOfDay: 'night',
        homeFormation: matchConfig.homeFormation,
        awayFormation: matchConfig.awayFormation,
        isTournamentMatch: true,
        tournamentMatchId: match.id,
        importance: match.round === 'final' ? 'final' : 'knockout',
      });
    },
    [beginWithPreMatchIntro, matchConfig.difficulty, matchConfig.durationMinutes, matchConfig.homeFormation, matchConfig.awayFormation],
  );

  const handleCreateTournament = useCallback(
    (userClubId: string, scope: 'mixed' | LeagueId) => {
      syncTournament(createTournament(userClubId, scope));
    },
    [syncTournament],
  );

  const handleSimulateTournamentOthers = useCallback(() => {
    if (!tournamentRef.current) return;
    syncTournament(simulateTournamentRound(tournamentRef.current, false));
  }, [syncTournament]);

  const handleExitFromMatch = useCallback(() => {
    const cfg = activeConfigRef.current;
    netSendInputRef.current = null;
    sceneRef.current?.loadDemoMatch();
    if (cfg.isCareerMatch) setScreen('career');
    else if (cfg.isTournamentMatch) setScreen('tournament');
    else setScreen('title');
  }, []);

  const registerMinimap = useCallback(
    (cb: ((bx: number, bz: number, entities: MinimapEntity[]) => void) | null) => {
      sceneRef.current?.setMinimapCallback(cb);
    },
    [],
  );

  const showTouchControls =
    options.touchControls === 'on' || (options.touchControls === 'auto' && isTouchDevice);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#04070d]">
      {/* Isolated WebGL canvas container (never unmounted by React UI transitions) */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />
      {engineError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070d]/95 p-6 text-center">
          <div className="max-w-sm fc-cut border border-[#00ff85]/45 bg-[#0b1017] p-6 shadow-2xl">
            <h2 className="font-display text-2xl font-black italic text-white uppercase">Error al cargar 3D</h2>
            <p className="mt-2 text-sm text-white/75">{engineError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full cursor-pointer fc-cut-sm bg-[#00ff85] py-2.5 font-display text-lg font-black italic text-[#05110c]"
            >
              Recargar juego
            </button>
          </div>
        </div>
      )}

      {screen === 'title' && (
        <TitleScreen
          stats={stats}
          onPlay={() => setScreen('team-select')}
          onCareer={() => setScreen('career')}
          onMultiplayer={() => setScreen('multiplayer')}
          onTournaments={() => {
            setTournamentInitialScope('mixed');
            setScreen('tournament');
          }}
          onTraining={() => {
            setTrainingActive(false);
            setTrainingHud(null);
            setScreen('training');
          }}
          onQuickTournament={(scope) => {
            setTournamentInitialScope(scope);
            setScreen('tournament');
          }}
          onQuickLeague={(league) => {
            setMatchConfig((prev) =>
              league === 'laliga'
                ? { ...prev, homeClubId: 'real-madrid', awayClubId: 'barcelona' }
                : { ...prev, homeClubId: 'liverpool', awayClubId: 'man-city' },
            );
            setScreen('team-select');
          }}
          onOptions={() => setShowOptions(true)}
          onStats={() => setShowStats(true)}
          onExit={() => setShowExitConfirm(true)}
        />
      )}

      {screen === 'team-select' && (
        <TeamSelector
          config={matchConfig}
          onChange={(next) => {
            setMatchConfig(next);
            sceneRef.current?.setShowcaseClubs(next.homeClubId, next.awayClubId);
          }}
          onStart={() => beginWithPreMatchIntro({ ...matchConfig, timeOfDay: 'night' })}
          onBack={() => setScreen('title')}
          onOpenControls={() => setShowControls(true)}
        />
      )}

      {screen === 'pre-match' && (
        <PreMatchIntro
          config={activeConfigRef.current}
          onComplete={() => launchMatchDirect(activeConfigRef.current, pendingSquadRef.current)}
        />
      )}

      {screen === 'career' && (
        <CareerHub
          career={career}
          onUpdateCareer={syncCareer}
          onBack={() => setScreen('title')}
          onPlayCareerMatch={(cfg, squad) => beginWithPreMatchIntro({ ...cfg, importance: 'league' }, squad)}
        />
      )}

      {screen === 'tournament' && (
        <TournamentHub
          key={tournament ? tournament.id : tournamentInitialScope}
          tournament={tournament}
          initialScope={tournamentInitialScope}
          onCreate={handleCreateTournament}
          onSimulateOthers={handleSimulateTournamentOthers}
          onPlayMatch={handlePlayTournamentMatch}
          onReset={() => syncTournament(null)}
          onBack={() => setScreen('title')}
        />
      )}

      {screen === 'multiplayer' && (
        <MultiplayerLobby
          onBack={() => setScreen('title')}
          onStartOnlineMatch={handleStartOnlineMatch}
        />
      )}

      {screen === 'training' && !trainingActive && (
        <TrainingHub
          clubId={trainingClubId}
          onSelectClub={setTrainingClubId}
          onStartDrill={(drillId: TrainingDrillId, clubId: string) => {
            stadiumAudio.unlock();
            setTrainingClubId(clubId);
            setTrainingActive(true);
            sceneRef.current?.startTraining(drillId, clubId);
          }}
          onBack={() => {
            sceneRef.current?.stopTraining();
            setTrainingActive(false);
            setTrainingHud(null);
            setScreen('title');
          }}
        />
      )}

      {screen === 'training' && trainingActive && trainingHud && (
        <TrainingHudOverlay
          hud={trainingHud}
          showTouchControls={showTouchControls}
          onTouchInput={(patch) => sceneRef.current?.setTouchInput(patch)}
          onRestart={() => sceneRef.current?.restartTraining()}
          onExit={() => {
            sceneRef.current?.stopTraining();
            setTrainingActive(false);
            setTrainingHud(null);
          }}
        />
      )}

      {screen === 'playing' && !showInspector && (
        <MatchHud
          hud={hud}
          showTouchControls={showTouchControls}
          onTouchInput={(patch) => sceneRef.current?.setTouchInput(patch)}
          onTogglePause={() => sceneRef.current?.togglePause()}
          onResume={() => sceneRef.current?.resumeMatch()}
          onStartSecondHalf={() => sceneRef.current?.startSecondHalf()}
          onRestart={() =>
            launchMatchDirect(
              activeConfigRef.current,
              activeConfigRef.current.isCareerMatch ? careerRef.current?.squad : undefined,
            )
          }
          onCycleCamera={() => sceneRef.current?.cycleCamera()}
          onToggleMute={() => {
            const nextMuted = sceneRef.current?.toggleMute() ?? !options.muted;
            applyOptions({ ...options, muted: nextMuted });
          }}
          commentatorEnabled={options.commentatorEnabled !== false}
          commentatorVolume={options.commentatorVolume ?? 0.9}
          commentatorEngine={options.commentatorEngine === 'local' ? 'local' : 'neural'}
          commentatorDuo={options.commentatorDuo !== false}
          commentatorStatus={commentatorStatus}
          onToggleCommentator={() => {
            const nextEnabled = options.commentatorEnabled === false;
            sceneRef.current?.unlockCommentator();
            applyOptions({ ...options, commentatorEnabled: nextEnabled });
          }}
          onChangeCommentatorVolume={(vol) => {
            sceneRef.current?.unlockCommentator();
            applyOptions({ ...options, commentatorVolume: Math.max(0, Math.min(1, vol)) });
          }}
          onChangeCommentatorEngine={(eng) => {
            sceneRef.current?.unlockCommentator();
            applyOptions({ ...options, commentatorEngine: eng });
          }}
          onToggleCommentatorDuo={(duo) => {
            sceneRef.current?.unlockCommentator();
            applyOptions({ ...options, commentatorDuo: duo });
          }}
          onExitToMenu={handleExitFromMatch}
          onSkipReplay={() => sceneRef.current?.skipReplay()}
          onSkipEntrance={() => sceneRef.current?.skipEntrance()}
          onSkipVar={() => sceneRef.current?.skipVarReview()}
          onSetReplayAngle={(ang) => sceneRef.current?.setReplayAngle(ang)}
          onTreatInjury={() => sceneRef.current?.treatInjuredPlayer()}
          onChangeWeather={(cond) => sceneRef.current?.setWeatherCondition(cond)}
          onRequestSub={(outId, inId) => sceneRef.current?.requestSubstitution(outId, inId) ?? false}
          onSetBenchWarmUp={(cardId, warm) => sceneRef.current?.setBenchWarmUp(cardId, warm)}
          onChangeFormation={(f) => sceneRef.current?.changeFormation(f)}
          onSetTactic={(t) => sceneRef.current?.setTeamTactic(t)}
          onAdjustSetPieceAim={(dx) => sceneRef.current?.adjustSetPieceAim(dx)}
          onCycleSetPieceCurve={() => sceneRef.current?.cycleSetPieceCurve()}
          onSetPieceTap={(cx, cy) => sceneRef.current?.handleSetPieceTap(cx, cy)}
          onTriggerSetPiece={(pow, mode) => sceneRef.current?.triggerSetPiece(pow, mode)}
          onShootPenaltyAt={(nx, ny) => sceneRef.current?.shootPenaltyAt(nx, ny)}
          onDivePenaltyKeeper={(nx, ny) => sceneRef.current?.divePenaltyKeeper(nx, ny)}
          onOpenInspector={() => {
            sceneRef.current?.enterInspector();
            setShowInspector(true);
          }}
          registerMinimap={registerMinimap}
        />
      )}

      {screen === 'playing' && showInspector && (
        <AnatomyInspectorOverlay
          animPreset={inspectorAnim}
          layerMode={inspectorLayer}
          speed={inspectorSpeed}
          onChangeAnim={(preset) => {
            setInspectorAnim(preset);
            sceneRef.current?.setInspectorAnim(preset);
          }}
          onChangeLayer={(layer) => {
            setInspectorLayer(layer);
            sceneRef.current?.setInspectorLayer(layer);
          }}
          onChangeSpeed={(spd) => {
            setInspectorSpeed(spd);
            sceneRef.current?.setInspectorSpeed(spd);
          }}
          onResetCamera={() => sceneRef.current?.resetInspectorCamera()}
          onClose={() => {
            sceneRef.current?.exitInspector();
            setShowInspector(false);
          }}
        />
      )}

      {screen === 'exit' && <ExitStandbyScreen onReturn={() => setScreen('title')} />}

      {showOptions && (
        <OptionsModal
          options={options}
          commentatorStatus={commentatorStatus}
          onChange={applyOptions}
          onClose={() => setShowOptions(false)}
        />
      )}

      {showStats && (
        <StatsModal
          stats={stats}
          playerHistory={playerHistory}
          onReset={() => {
            syncStats(EMPTY_STATS);
            playerHistoryRef.current = {};
            savePlayerHistory({});
            setPlayerHistory({});
          }}
          onClose={() => setShowStats(false)}
        />
      )}

      {showControls && <ControlsModal onClose={() => setShowControls(false)} />}

      {showExitConfirm && (
        <ExitConfirmModal
          onCancel={() => setShowExitConfirm(false)}
          onConfirm={() => {
            setShowExitConfirm(false);
            setScreen('exit');
          }}
        />
      )}
    </div>
  );
}

export default App;
