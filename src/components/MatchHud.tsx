import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bone,
  Camera,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Flame,
  Home,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getClubById } from '../data/clubs';
import { ClubCrest } from './ClubCrest';
import { FullTimeReview } from './FullTimeReview';
import type {
  FormationId,
  MatchHudSnapshot,
  ReplayAngle,
  TeamTactic,
  WeatherCondition,
} from '../game/types';
import { getWeatherLabel } from '../game/weather';
import type { CommentatorEngineMode, CommentatorStatus } from '../game/commentator';
import type { MinimapEntity, TouchInputState } from '../game/footballScene';
import { PITCH_HALF_L, PITCH_HALF_W } from '../game/physics';

interface MatchHudProps {
  hud: MatchHudSnapshot;
  showTouchControls?: boolean;
  onTouchInput?: (patch: Partial<TouchInputState>) => void;
  onTogglePause: () => void;
  onResume: () => void;
  onStartSecondHalf: () => void;
  onRestart: () => void;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onExitToMenu: () => void;
  onSkipReplay?: () => void;
  onSkipEntrance?: () => void;
  onSkipVar?: () => void;
  onSetReplayAngle?: (angle: ReplayAngle) => void;
  onTreatInjury?: () => void;
  onChangeWeather?: (cond: WeatherCondition) => void;
  onRequestSub?: (outPlayerId: string, inCardId: string) => boolean;
  onSetBenchWarmUp?: (cardId: string, warmingUp: boolean) => void;
  onChangeFormation?: (formation: FormationId) => void;
  onSetTactic?: (tactic: TeamTactic) => void;
  onAdjustSetPieceAim?: (deltaX: number) => void;
  onCycleSetPieceCurve?: () => void;
  onSetPieceTap?: (clientX: number, clientY: number) => void;
  onTriggerSetPiece?: (power: number, mode: 'pass' | 'cross' | 'shoot') => void;
  onShootPenaltyAt?: (normX: number, normY: number) => void;
  onDivePenaltyKeeper?: (normX: number, normY: number) => void;
  onOpenInspector?: () => void;
  commentatorEnabled?: boolean;
  commentatorVolume?: number;
  commentatorEngine?: CommentatorEngineMode;
  commentatorDuo?: boolean;
  commentatorStatus?: CommentatorStatus;
  onToggleCommentator?: () => void;
  onChangeCommentatorVolume?: (volume: number) => void;
  onChangeCommentatorEngine?: (engine: CommentatorEngineMode) => void;
  onToggleCommentatorDuo?: (duo: boolean) => void;
  registerMinimap: (cb: ((bx: number, bz: number, entities: MinimapEntity[]) => void) | null) => void;
}

const FORMATION_OPTIONS: FormationId[] = ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '4-1-4-1', '5-3-2'];
const TACTIC_OPTIONS: Array<{ id: TeamTactic; label: string; short: string }> = [
  { id: 'high_press', label: 'Presión alta', short: 'Presión' },
  { id: 'balanced', label: 'Equilibrada', short: 'Equil.' },
  { id: 'park_bus', label: 'Defensa cerrada', short: 'Cerrada' },
  { id: 'counter', label: 'Contraataque', short: 'Contra' },
  { id: 'possession', label: 'Posesión', short: 'Posesión' },
  { id: 'wing_play', label: 'Por bandas', short: 'Bandas' },
  { id: 'center_attack', label: 'Por el centro', short: 'Centro' },
];

const REPLAY_ANGLE_OPTIONS: Array<{ id: ReplayAngle; label: string }> = [
  { id: 'aerial', label: 'Aérea' },
  { id: 'behind_goal', label: 'Detrás arco' },
  { id: 'sideline', label: 'Lateral' },
  { id: 'closeup', label: 'Primer plano' },
];

const ENTRANCE_STAGE_LABELS: Record<string, string> = {
  stadium: 'Presentación del estadio',
  walkout: 'Salida de árbitros y equipos',
  lineups: 'Alineaciones titulares',
  captains: 'Capitanes al centro',
  handshake: 'Saludo entre equipos',
  coin_toss: 'Sorteo de campo',
};

function getTacticShortLabel(t: TeamTactic): string {
  if (t === 'attacking') return 'Presión';
  if (t === 'defensive') return 'Cerrada';
  return TACTIC_OPTIONS.find((x) => x.id === t)?.short ?? 'Equil.';
}

function formatShortPlayerName(fullName: string): string {
  const cleaned = fullName.trim();
  if (!cleaned) return '';
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].toUpperCase();
  if (parts[0].length === 2 && parts[0].endsWith('.')) {
    return `${parts[0]} ${parts.slice(1).join(' ')}`.toUpperCase();
  }
  const suffixes = new Set(['jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv']);
  const last = parts[parts.length - 1];
  const surname =
    parts.length >= 3 && suffixes.has(last.toLowerCase())
      ? `${parts[parts.length - 2]} ${last}`
      : last;
  return `${parts[0].charAt(0)}. ${surname}`.toUpperCase();
}

export function MatchHud({
  hud,
  showTouchControls = false,
  onTouchInput,
  onTogglePause,
  onResume,
  onStartSecondHalf,
  onRestart,
  onCycleCamera,
  onToggleMute,
  onExitToMenu,
  onSkipReplay,
  onSkipEntrance,
  onSkipVar,
  onSetReplayAngle,
  onTreatInjury,
  onChangeWeather,
  onRequestSub,
  onSetBenchWarmUp,
  onChangeFormation,
  onSetTactic,
  onAdjustSetPieceAim,
  onCycleSetPieceCurve,
  onSetPieceTap,
  onTriggerSetPiece,
  onShootPenaltyAt,
  onDivePenaltyKeeper,
  onOpenInspector,
  commentatorEnabled = true,
  commentatorVolume = 0.9,
  commentatorEngine = 'neural',
  commentatorDuo = true,
  commentatorStatus,
  onToggleCommentator,
  onChangeCommentatorVolume,
  onChangeCommentatorEngine,
  onToggleCommentatorDuo,
  registerMinimap,
}: MatchHudProps) {
  const radarRef = useRef<HTMLCanvasElement | null>(null);
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const shootStartRef = useRef<number | null>(null);
  const actionBtnModeRef = useRef<'shoot' | 'press' | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [sprintActive, setSprintActive] = useState(false);
  const [pressBtnHeld, setPressBtnHeld] = useState(false);
  const [pauseTab, setPauseTab] = useState<'match' | 'tactics' | 'stats'>('match');
  const [selectedOutId, setSelectedOutId] = useState<string | null>(null);
  const [showHalfTactics, setShowHalfTactics] = useState(false);

  const rivalHasBall =
    hud.status === 'playing' &&
    (hud.possession === 'away' || Boolean(hud.rivalPassInFlight));
  const homeClub = useMemo(() => getClubById(hud.homeClubId), [hud.homeClubId]);
  const awayClub = useMemo(() => getClubById(hud.awayClubId), [hud.awayClubId]);

  useEffect(() => {
    // Stop auto-press automatically whenever the rival no longer owns the ball
    if (!rivalHasBall && (actionBtnModeRef.current === 'press' || pressBtnHeld)) {
      actionBtnModeRef.current = null;
      setPressBtnHeld(false);
      onTouchInput?.({ pressHeld: false });
    }
  }, [rivalHasBall, pressBtnHeld, onTouchInput]);

  const handleJoyMove = (clientX: number, clientY: number) => {
    const base = joyBaseRef.current;
    if (!base || !onTouchInput) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = Math.max(24, rect.width * 0.38);
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    onTouchInput({ moveX: dx / maxR, moveZ: dy / maxR });
  };

  const resetJoy = () => {
    joyPointerIdRef.current = null;
    setJoyKnob({ x: 0, y: 0 });
    onTouchInput?.({ moveX: 0, moveZ: 0 });
  };

  const handleShootDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (rivalHasBall) {
      actionBtnModeRef.current = 'press';
      shootStartRef.current = null;
      setPressBtnHeld(true);
      onTouchInput?.({ pressHeld: true, shootHeld: false });
      return;
    }
    actionBtnModeRef.current = 'shoot';
    shootStartRef.current = performance.now();
    onTouchInput?.({ shootHeld: true, pressHeld: false });
  };

  const handleShootUp = () => {
    if (actionBtnModeRef.current === 'press') {
      actionBtnModeRef.current = null;
      setPressBtnHeld(false);
      onTouchInput?.({ pressHeld: false });
      return;
    }
    actionBtnModeRef.current = null;
    if (shootStartRef.current === null) return;
    const heldMs = performance.now() - shootStartRef.current;
    shootStartRef.current = null;
    const power = Math.max(0.28, Math.min(1, heldMs / 750));
    onTouchInput?.({ shootHeld: false, shootReleasedPower: power });
  };

  useEffect(() => {
    const drawRadar = (bx: number, bz: number, entities: MinimapEntity[]) => {
      const canvas = radarRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      ctx.fillStyle = 'rgba(13, 33, 24, 0.88)';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.beginPath();
      ctx.moveTo(w / 2, 2);
      ctx.lineTo(w / 2, h - 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 11, 0, Math.PI * 2);
      ctx.stroke();

      const toRx = (z: number) => 4 + ((z + PITCH_HALF_L) / (PITCH_HALF_L * 2)) * (w - 8);
      const toRy = (x: number) => 4 + ((x + PITCH_HALF_W) / (PITCH_HALF_W * 2)) * (h - 8);

      for (const e of entities) {
        ctx.beginPath();
        ctx.arc(toRx(e.z), toRy(e.x), e.isActive ? 4.2 : 2.8, 0, Math.PI * 2);
        ctx.fillStyle = e.team === 'home' ? hud.homePrimary : hud.awayPrimary;
        ctx.fill();
        if (e.isActive) {
          ctx.strokeStyle = '#00ff85';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }

      ctx.beginPath();
      ctx.arc(toRx(bz), toRy(bx), 3.1, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1;
      ctx.stroke();
    };

    registerMinimap(drawRadar);
    return () => registerMinimap(null);
  }, [hud.homePrimary, hud.awayPrimary, registerMinimap]);

  const totalPoss = Math.max(1, hud.stats.homePossessionTime + hud.stats.awayPossessionTime);
  const homePossPct = Math.round((hud.stats.homePossessionTime / totalPoss) * 100);
  const awayPossPct = 100 - homePossPct;

  const camLabel = hud.cameraMode === 'broadcast' ? 'TV' : hud.cameraMode === 'tele' ? 'Táctica' : 'Jugador';

  const isSetPiece =
    hud.status === 'set_piece_corner' ||
    hud.status === 'set_piece_free_kick' ||
    hud.status === 'set_piece_penalty' ||
    hud.status === 'set_piece_goal_kick' ||
    hud.status === 'set_piece_throw_in';

  const activeGameplay = hud.status === 'playing' || hud.status === 'kickoff' || hud.status === 'goal';
  const secStr = String(hud.second ?? 0).padStart(2, '0');
  const minStr = String(hud.minute).padStart(2, '0');

  const homePassPct = (hud.stats.homePassAttempts ?? 0) > 0
    ? `${hud.stats.homePasses} (${Math.min(100, Math.round((hud.stats.homePasses / (hud.stats.homePassAttempts || 1)) * 100))}%)`
    : hud.stats.homePasses;
  const awayPassPct = (hud.stats.awayPassAttempts ?? 0) > 0
    ? `${hud.stats.awayPasses} (${Math.min(100, Math.round((hud.stats.awayPasses / (hud.stats.awayPassAttempts || 1)) * 100))}%)`
    : hud.stats.awayPasses;

  const statRows: Array<{ label: string; h: number | string; a: number | string }> = [
    { label: 'Posesión', h: `${homePossPct}%`, a: `${awayPossPct}%` },
    { label: 'Tiros', h: hud.stats.homeShots, a: hud.stats.awayShots },
    { label: 'Tiros a puerta', h: hud.stats.homeShotsOnTarget, a: hud.stats.awayShotsOnTarget },
    { label: 'Paradas portero', h: hud.stats.homeSaves, a: hud.stats.awaySaves },
    { label: 'Pases completados', h: homePassPct, a: awayPassPct },
    { label: 'Recuperaciones', h: hud.stats.homeRecoveries ?? 0, a: hud.stats.awayRecoveries ?? 0 },
    { label: 'Bloqueos', h: hud.stats.homeBlocks ?? 0, a: hud.stats.awayBlocks ?? 0 },
    { label: 'Córners', h: hud.stats.homeCorners, a: hud.stats.awayCorners },
    { label: 'Entradas limpias', h: hud.stats.homeTackles, a: hud.stats.awayTackles },
    { label: 'Faltas', h: hud.stats.homeFouls, a: hud.stats.awayFouls },
    { label: 'Fueras de juego', h: hud.stats.homeOffsides, a: hud.stats.awayOffsides },
    { label: 'Amarillas', h: hud.stats.homeYellowCards, a: hud.stats.awayYellowCards },
    { label: 'Rojas', h: hud.stats.homeRedCards, a: hud.stats.awayRedCards },
    { label: 'Cambios', h: hud.stats.homeSubs, a: hud.stats.awaySubs },
  ];

  const renderTacticsPanel = (allowDirectClose?: boolean) => (
    <div className="space-y-3 text-left max-h-[60vh] overflow-y-auto pr-1">
      {/* Formation & Mentality Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="bg-white/5 border border-white/10 p-2.5">
          <div className="text-[10px] font-bold uppercase tracking-widest text-white/55 mb-1.5">Formación ({hud.homeFormation})</div>
          <div className="grid grid-cols-3 gap-1">
            {FORMATION_OPTIONS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => onChangeFormation?.(f)}
                className={`py-1.5 text-xs font-display font-black cursor-pointer transition border ${
                  hud.homeFormation === f
                    ? 'bg-[#00ff85] text-[#04140e] border-[#00ff85]'
                    : 'bg-white/5 text-white border-white/15 hover:bg-white/12'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="bg-white/5 border border-white/10 p-2.5">
          <div className="text-[10px] font-bold uppercase tracking-widest text-white/55 mb-1.5">Táctica del equipo</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
            {TACTIC_OPTIONS.map((t) => {
              const active =
                hud.homeTactic === t.id ||
                (t.id === 'high_press' && hud.homeTactic === 'attacking') ||
                (t.id === 'park_bus' && hud.homeTactic === 'defensive');
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSetTactic?.(t.id)}
                  className={`py-1.5 px-1.5 text-[10px] font-bold cursor-pointer transition border truncate ${
                    active
                      ? 'bg-[#00ff85] text-[#04140e] border-[#00ff85]'
                      : 'bg-white/5 text-white border-white/15 hover:bg-white/12'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
          {onChangeWeather && (
            <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between gap-2">
              <span className="text-[10px] text-white/50 uppercase">Clima</span>
              <div className="flex gap-1">
                {(['clear', 'rain', 'snow', 'wind'] as WeatherCondition[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onChangeWeather(w)}
                    className={`px-1.5 py-0.5 text-[10px] font-bold cursor-pointer border ${
                      (hud.weather?.condition ?? 'clear') === w
                        ? 'bg-sky-400 text-[#04111c] border-sky-300'
                        : 'bg-white/5 text-white/70 border-white/15 hover:text-white'
                    }`}
                  >
                    {w === 'clear' ? 'Sol' : w === 'rain' ? 'Lluvia' : w === 'snow' ? 'Nieve' : 'Viento'}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="text-[10px] text-white/50 mt-2">Cambios restantes: <span className="text-[#00ff85] font-bold">{hud.homeSubsLeft}</span></div>
        </div>
      </div>

      {/* Starters List (select who comes off) */}
      <div className="bg-white/5 border border-white/10 p-2.5">
        <div className="text-[10px] font-bold uppercase tracking-widest text-white/55 mb-1.5">
          Titulares — {selectedOutId ? 'Ahora elige suplente' : 'Toca uno para sustituir'}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {hud.homeLineup.map((pl) => {
            const isSel = selectedOutId === pl.id;
            return (
              <button
                key={pl.id}
                type="button"
                disabled={pl.redCard}
                onClick={() => setSelectedOutId(isSel ? null : pl.id)}
                className={`flex items-center justify-between gap-2 px-2 py-1.5 text-xs border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  isSel
                    ? 'bg-[#ff385c]/25 border-[#ff385c] text-white'
                    : 'bg-[#0b1017] border-white/10 text-white hover:border-[#00ff85]/60'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-5 text-center font-display font-black text-[#00ff85] tabular-nums">{pl.number}</span>
                  <span className="text-[10px] text-white/55 w-7">{pl.position}</span>
                  <span className="truncate font-semibold">{pl.name}</span>
                  {pl.yellowCards > 0 && <span className="w-2.5 h-3.5 bg-yellow-400 inline-block shrink-0" />}
                  {pl.redCard && <span className="w-2.5 h-3.5 bg-red-500 inline-block shrink-0" />}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="w-10 h-1.5 bg-white/15 overflow-hidden">
                    <div
                      className="h-full"
                      style={{
                        width: `${pl.stamina}%`,
                        backgroundColor: pl.stamina > 55 ? '#00ff85' : pl.stamina > 32 ? '#f59e0b' : '#ff385c',
                      }}
                    />
                  </div>
                  <span className="text-[10px] w-6 text-right tabular-nums text-white/75">{pl.stamina}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bench List (Warm-up + Substitution trigger) */}
      <div className="bg-white/5 border border-white/10 p-2.5">
        <div className="text-[10px] font-bold uppercase tracking-widest text-white/55 mb-1.5">Banquillo y Calentamiento</div>
        <div className="space-y-1.5">
          {hud.homeBench.map((bm) => (
            <div
              key={bm.card.id}
              className={`flex items-center justify-between gap-2 px-2.5 py-2 border text-xs ${
                bm.used ? 'opacity-40 bg-black/20 border-white/5' : 'bg-[#0b1017] border-white/12'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 text-center font-display font-black text-white tabular-nums">#{bm.card.number}</span>
                <span className="text-[10px] text-[#00ff85] font-bold">{bm.card.position}</span>
                <span className="truncate font-semibold text-white">{bm.card.name}</span>
                <span className="text-[10px] text-white/50 tabular-nums">MED {bm.card.rating}</span>
              </div>
              {!bm.used && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSetBenchWarmUp?.(bm.card.id, !bm.warmingUp)}
                    className={`px-2 py-1 text-[10px] font-bold uppercase inline-flex items-center gap-1 cursor-pointer border ${
                      bm.warmingUp
                        ? 'bg-amber-500/25 border-amber-400 text-amber-300'
                        : 'bg-white/5 border-white/15 text-white/70 hover:text-white'
                    }`}
                  >
                    <Flame className="w-3 h-3" />
                    {bm.warmingUp ? `Calentando ${Math.round((bm.warmUpLevel ?? 0) * 100)}%` : 'Calentar'}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedOutId || hud.homeSubsLeft <= 0}
                    onClick={() => {
                      if (!selectedOutId) return;
                      const ok = onRequestSub?.(selectedOutId, bm.card.id);
                      if (ok) {
                        setSelectedOutId(null);
                        if (allowDirectClose) setShowHalfTactics(false);
                      }
                    }}
                    className="px-2.5 py-1 bg-[#00ff85] disabled:bg-white/10 disabled:text-white/40 text-[#04140e] text-[10px] font-black uppercase cursor-pointer"
                  >
                    Entrar
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-2.5 sm:p-5 [@media(max-height:520px)]:p-2">
      {/* Top Row: Broadcast Scorebug + Utility Controls */}
      <div className="relative z-20 flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5 items-start">
          {/* Scoreboard */}
          <div
            className="inline-flex items-stretch overflow-hidden fc-cut-sm border border-white/15 bg-[#080c12]/94 shadow-[0_8px_24px_rgba(0,0,0,0.55)]"
            aria-label="Marcador"
          >
            <div className="w-1.5" style={{ backgroundColor: hud.homePrimary }} />
            <div className="px-2 sm:px-3 py-1 flex items-center gap-1.5 sm:gap-2">
              {(hud.stats.homeYellowCards > 0 || hud.stats.homeRedCards > 0) && (
                <div className="flex items-center gap-1 shrink-0" aria-label="Tarjetas local">
                  {hud.stats.homeYellowCards > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-yellow-300 tabular-nums" title={`${hud.stats.homeYellowCards} amarilla(s)`}>
                      <span className="w-2 h-3 bg-yellow-400 inline-block rounded-[1px]" />
                      {hud.stats.homeYellowCards > 1 ? hud.stats.homeYellowCards : ''}
                    </span>
                  )}
                  {hud.stats.homeRedCards > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-red-400 tabular-nums" title={`${hud.stats.homeRedCards} roja(s)`}>
                      <span className="w-2 h-3 bg-red-500 inline-block rounded-[1px]" />
                      {hud.stats.homeRedCards > 1 ? hud.stats.homeRedCards : ''}
                    </span>
                  )}
                </div>
              )}
              <ClubCrest club={homeClub} size={28} className="w-6 h-6 sm:w-7 sm:h-7 drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]" />
              <span className="font-display text-base sm:text-xl font-black tracking-wide text-white">{hud.homeTeamAbbr}</span>
              <span
                className="font-display text-lg sm:text-2xl font-black text-white bg-white/10 px-2 py-0.5 tabular-nums"
                data-testid="home-score"
              >
                {hud.homeScore}
              </span>
              <span className="text-white/30 text-sm">—</span>
              <span
                className="font-display text-lg sm:text-2xl font-black text-white bg-white/10 px-2 py-0.5 tabular-nums"
                data-testid="away-score"
              >
                {hud.awayScore}
              </span>
              <span className="font-display text-base sm:text-xl font-black tracking-wide text-white">{hud.awayTeamAbbr}</span>
              <ClubCrest club={awayClub} size={28} className="w-6 h-6 sm:w-7 sm:h-7 drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]" />
              {(hud.stats.awayYellowCards > 0 || hud.stats.awayRedCards > 0) && (
                <div className="flex items-center gap-1 shrink-0" aria-label="Tarjetas visitante">
                  {hud.stats.awayYellowCards > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-yellow-300 tabular-nums" title={`${hud.stats.awayYellowCards} amarilla(s)`}>
                      <span className="w-2 h-3 bg-yellow-400 inline-block rounded-[1px]" />
                      {hud.stats.awayYellowCards > 1 ? hud.stats.awayYellowCards : ''}
                    </span>
                  )}
                  {hud.stats.awayRedCards > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-red-400 tabular-nums" title={`${hud.stats.awayRedCards} roja(s)`}>
                      <span className="w-2 h-3 bg-red-500 inline-block rounded-[1px]" />
                      {hud.stats.awayRedCards > 1 ? hud.stats.awayRedCards : ''}
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="w-1.5" style={{ backgroundColor: hud.awayPrimary }} />
            <div className="bg-[#00ff85] text-[#05110c] px-2 sm:px-2.5 flex flex-col items-center justify-center leading-none tabular-nums">
              <span className="text-[9px] font-black tracking-wider">{hud.half}T</span>
              <span className="font-display text-sm sm:text-base font-black">{minStr}:{secStr}</span>
            </div>
            {hud.showAddedTimeBadge && (
              <div className="bg-[#ff385c] text-white px-1.5 sm:px-2 flex items-center justify-center font-display text-sm font-black tabular-nums">
                +{hud.addedTime}&apos;
              </div>
            )}
          </div>

          {/* Advantage Indicator */}
          {hud.advantageTeam && (
            <div className="px-2.5 py-0.5 bg-[#00ff85] text-[#04140e] font-display text-xs font-black tracking-widest uppercase fc-cut-sm shadow">
              Ley de la Ventaja · {hud.advantageTeam === 'home' ? hud.homeTeamAbbr : hud.awayTeamAbbr}
            </div>
          )}

          {/* Referee Card / Foul Alert */}
          {hud.refereeCard && (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-[#080c12]/95 border border-white/20 fc-cut-sm shadow-xl">
              {hud.refereeCard.color === 'none' ? (
                <span className="w-3.5 h-5 inline-flex items-center justify-center bg-white/15 border border-white/35 text-[9px] font-black text-white shrink-0">
                  !
                </span>
              ) : (
                <span
                  className={`w-3.5 h-5 inline-block shrink-0 ${
                    hud.refereeCard.color === 'red' ? 'bg-red-500' : 'bg-yellow-400'
                  }`}
                />
              )}
              <div className="leading-tight">
                <div className="text-[11px] font-black text-white uppercase">
                  #{hud.refereeCard.number} {hud.refereeCard.playerName}
                </div>
                <div className="text-[10px] text-white/75">{hud.refereeCard.reason}</div>
              </div>
            </div>
          )}

          {/* Injury Medical Prompt */}
          {hud.injuryAlert && !hud.injuryAlert.treated && (
            <div className="pointer-events-auto flex flex-col gap-1.5 px-3 py-2 bg-[#1a0d12]/95 border border-rose-400/60 fc-cut-sm shadow-xl max-w-[260px]">
              <div className="text-[11px] font-black text-rose-300 uppercase leading-tight">
                Lesión: #{hud.injuryAlert.number} {hud.injuryAlert.playerName}
              </div>
              <div className="text-[10px] text-white/75">
                {hud.injuryAlert.bodyPart} · {hud.injuryAlert.severity === 'injured' ? 'Posible baja' : 'Golpe leve'}
              </div>
              {hud.injuryAlert.team === 'home' && (
                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onTreatInjury?.()}
                    className="flex-1 py-1 bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white cursor-pointer border border-white/20"
                  >
                    Atención médica
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOutId(hud.injuryAlert?.playerId ?? null);
                      setPauseTab('tactics');
                      onTogglePause();
                    }}
                    className="flex-1 py-1 bg-[#00ff85] text-[#04140e] text-[10px] font-black cursor-pointer"
                  >
                    Sustituir
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Side: Fourth Official LED Board + Utility Buttons */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleCamera();
              }}
              aria-label={`Cambiar cámara (actual ${camLabel})`}
              className="h-8 sm:h-9 px-2.5 sm:px-3 fc-cut-sm bg-[#0b1017]/92 hover:bg-[#161f2b] border border-white/16 hover:border-[#00ff85] text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Camera className="w-4 h-4 text-[#00ff85]" />
              {camLabel}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={hud.muted ? 'Activar sonido' : 'Silenciar'}
              className="w-8 h-8 sm:w-9 sm:h-9 fc-cut-sm bg-[#0b1017]/92 hover:bg-[#161f2b] border border-white/16 hover:border-[#00ff85] text-white inline-flex items-center justify-center cursor-pointer transition"
            >
              {hud.muted ? <VolumeX className="w-4 h-4 text-white/60" /> : <Volume2 className="w-4 h-4 text-[#00ff85]" />}
            </button>
            {onToggleCommentator && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleCommentator();
                }}
                data-testid="hud-narrator-btn"
                aria-label={commentatorEnabled ? 'Desactivar narrador' : 'Activar narrador'}
                title={commentatorEnabled ? 'Narrador activo' : 'Narrador silenciado'}
                className="w-8 h-8 sm:w-9 sm:h-9 fc-cut-sm bg-[#0b1017]/92 hover:bg-[#161f2b] border border-white/16 hover:border-[#00ff85] text-white inline-flex items-center justify-center cursor-pointer transition"
              >
                {commentatorEnabled ? <Mic className="w-4 h-4 text-[#00ff85]" /> : <MicOff className="w-4 h-4 text-white/60" />}
              </button>
            )}
            {onOpenInspector && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenInspector();
                }}
                data-testid="hud-inspector-btn"
                aria-label="Abrir visor anatómico 3D"
                title="Visor anatómico 3D"
                className="h-8 sm:h-9 px-2 sm:px-2.5 fc-cut-sm bg-[#0b1017]/92 hover:bg-[#161f2b] border border-white/16 hover:border-[#00ff85] text-white inline-flex items-center gap-1 cursor-pointer transition text-[11px] font-bold whitespace-nowrap shrink-0"
              >
                <Bone className="w-4 h-4 text-[#00ff85]" />
                <span className="hidden sm:inline">3D</span>
              </button>
            )}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setPauseTab('match');
                onTogglePause();
              }}
              aria-label="Pausar partido"
              className="w-8 h-8 sm:w-9 sm:h-9 fc-cut-sm bg-[#0b1017]/92 hover:bg-[#161f2b] border border-white/16 hover:border-[#00ff85] text-white inline-flex items-center justify-center cursor-pointer transition"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {/* Fourth Official Electronic Board */}
          {hud.fourthOfficialBoard && (
            <div className="bg-[#080c12]/96 border-2 border-white/25 px-3 py-2 fc-cut-sm shadow-2xl">
              {hud.fourthOfficialBoard.kind === 'added_time' ? (
                <div className="text-center">
                  <div className="text-[9px] font-bold uppercase tracking-widest text-white/60">4º Árbitro · Añadido</div>
                  <div className="font-display text-3xl font-black text-[#00ff85] tabular-nums leading-none mt-0.5">
                    +{hud.fourthOfficialBoard.addedMinutes}&apos;
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3 text-xs font-display font-black">
                  <div className="text-center">
                    <div className="text-[9px] font-sans uppercase text-red-400">Sale</div>
                    <div className="text-2xl text-red-500 tabular-nums leading-none">{hud.fourthOfficialBoard.outNumber}</div>
                    <div className="text-[9px] font-sans text-white/70 max-w-[70px] truncate">{hud.fourthOfficialBoard.outName}</div>
                  </div>
                  <div className="w-px h-8 bg-white/15" />
                  <div className="text-center">
                    <div className="text-[9px] font-sans uppercase text-[#00ff85]">Entra</div>
                    <div className="text-2xl text-[#00ff85] tabular-nums leading-none">{hud.fourthOfficialBoard.inNumber}</div>
                    <div className="text-[9px] font-sans text-white/70 max-w-[70px] truncate">{hud.fourthOfficialBoard.inName}</div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Center Transient Broadcast Banner (Entrance / Kickoff / Goal / Referee Call / Substitution) */}
      {(hud.status === 'entrance' ||
        hud.status === 'kickoff' ||
        hud.status === 'goal' ||
        hud.status === 'referee_call' ||
        hud.status === 'substitution') &&
        hud.bannerText && (
          <div className={`self-center flex items-center gap-4 sm:gap-6 text-center px-5 sm:px-9 py-2.5 sm:py-3.5 fc-cut bg-[#080c12]/94 border border-[#00ff85]/70 shadow-[0_14px_40px_rgba(0,0,0,0.68)] ${hud.status === 'goal' ? '-translate-y-[18vh] sm:-translate-y-[20vh]' : ''}`}>
            {hud.status === 'goal' && hud.scorerTeam ? (
              <ClubCrest
                club={hud.scorerTeam === 'home' ? homeClub : awayClub}
                size={52}
                className="w-11 h-11 sm:w-14 sm:h-14 drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]"
              />
            ) : (hud.status === 'entrance' || hud.status === 'kickoff') ? (
              <ClubCrest club={homeClub} size={44} className="w-9 h-9 sm:w-12 sm:h-12 hidden sm:flex" />
            ) : null}
            <div>
              <div className="font-display text-3xl sm:text-6xl [@media(max-height:520px)]:text-2xl font-black italic tracking-wider text-white leading-none">
                {hud.bannerText}
              </div>
              {hud.bannerSubtext && (
                <div className="text-xs sm:text-sm font-bold text-[#00ff85] mt-1 tracking-[0.14em] uppercase">
                  {hud.bannerSubtext}
                </div>
              )}
              {hud.status === 'entrance' && hud.entranceState && (
                <div className="text-[11px] font-bold text-amber-300 mt-1.5 uppercase tracking-wider">
                  {ENTRANCE_STAGE_LABELS[hud.entranceState.stage] ?? 'Inicio del partido'}
                </div>
              )}
              {hud.status === 'entrance' && onSkipEntrance && (
                <button
                  type="button"
                  onClick={onSkipEntrance}
                  className="pointer-events-auto mt-2.5 px-3.5 py-1 bg-white/12 hover:bg-white/20 border border-white/25 text-white font-display text-xs font-black uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  Saltar presentación
                </button>
              )}
            </div>
            {(hud.status === 'entrance' || hud.status === 'kickoff') && (
              <ClubCrest club={awayClub} size={44} className="w-9 h-9 sm:w-12 sm:h-12 hidden sm:flex" />
            )}
          </div>
        )}

      {/* VAR Official Monitor Review Overlay */}
      {hud.status === 'var_review' && hud.varReview && (
        <div className="self-center w-full max-w-md px-5 py-3.5 bg-[#070d16]/96 border-2 border-amber-400 fc-cut-sm pointer-events-auto shadow-2xl space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 text-xs font-black uppercase ${hud.varReview.decision === 'checking' ? 'bg-amber-400 text-[#121004]' : hud.varReview.decision === 'confirmed' ? 'bg-[#00ff85] text-[#04140e]' : 'bg-[#ff385c] text-white'}`}>
                VAR
              </span>
              <span className="font-display text-lg font-black italic text-white uppercase tracking-wide">
                {hud.varReview.decision === 'checking'
                  ? 'Revisando jugada'
                  : hud.varReview.decision === 'confirmed'
                    ? 'Decisión confirmada'
                    : 'Decisión anulada'}
              </span>
            </div>
            {onSkipVar && (
              <button
                type="button"
                onClick={onSkipVar}
                className="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white uppercase cursor-pointer"
              >
                Saltar
              </button>
            )}
          </div>
          <div className="text-xs text-white/80">
            {hud.varReview.reason} {hud.varReview.playerName ? `· ${hud.varReview.playerName}` : ''}
          </div>
          <div className="w-full h-1.5 bg-white/10 overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-150"
              style={{ width: `${Math.min(100, Math.round((hud.varReview.timer / Math.max(0.1, hud.varReview.duration)) * 100))}%` }}
            />
          </div>
        </div>
      )}

      {/* Goal / Big Save Multi-Angle Replay Overlay */}
      {hud.isReplay && (
        <div className="self-center flex flex-wrap items-center justify-center gap-2.5 px-4 py-2 bg-[#080c12]/94 border border-[#00ff85] fc-cut-sm pointer-events-auto shadow-2xl">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ff385c] animate-pulse" />
            <span className="font-display text-base sm:text-lg font-black italic text-white uppercase tracking-wider">
              {hud.replayKind === 'save' ? 'Gran atajada · Lenta' : 'Repetición · Cámara lenta'}
            </span>
          </div>
          {onSetReplayAngle && (
            <div className="flex items-center gap-1">
              {REPLAY_ANGLE_OPTIONS.map((ang) => (
                <button
                  key={ang.id}
                  type="button"
                  onClick={() => onSetReplayAngle(ang.id)}
                  className={`px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer border ${
                    (hud.replayAngle ?? 'aerial') === ang.id
                      ? 'bg-[#00ff85] text-[#04140e] border-[#00ff85]'
                      : 'bg-white/5 text-white/75 border-white/15 hover:text-white'
                  }`}
                >
                  {ang.label}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={onSkipReplay}
            className="px-3 py-1 bg-[#00ff85] text-[#04140e] font-display text-sm font-black uppercase inline-flex items-center gap-1 cursor-pointer"
          >
            <FastForward className="w-3.5 h-3.5" />
            Omitir
          </button>
        </div>
      )}

      {/* Interactive Goal-Mouth Penalty Shootout Overlay */}
      {hud.status === 'penalty_shootout' && hud.penaltyShootout && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center p-3 sm:p-5 pointer-events-none">
          <div className="w-full max-w-xl bg-[#070b11]/92 border border-[#00ff85]/65 rounded-xl p-3.5 sm:p-5 shadow-[0_20px_60px_rgba(0,0,0,0.78)] pointer-events-auto">
            {/* Scoreboard Header with Custom Crests */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4 mb-3">
              <div className="flex flex-col items-center gap-1 min-w-0">
                <ClubCrest club={homeClub} size={46} className="w-10 h-10 sm:w-12 sm:h-12" />
                <span className="font-display text-xs sm:text-sm font-black uppercase text-white truncate max-w-full">{homeClub.abbr}</span>
                <div className="flex items-center gap-1 flex-wrap justify-center min-h-[14px]">
                  {Array.from({ length: Math.max(5, hud.penaltyShootout.homeShots.length) }).map((_, i) => {
                    const shot = hud.penaltyShootout?.homeShots[i];
                    return (
                      <span
                        key={i}
                        className={`w-3 h-3 rounded-full border ${
                          shot === 'goal'
                            ? 'bg-[#00ff85] border-[#00ff85]'
                            : shot === 'saved' || shot === 'miss'
                              ? 'bg-[#ff385c] border-[#ff385c]'
                              : 'bg-white/10 border-white/30'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
              <div className="text-center px-2">
                <div className="text-[10px] font-black uppercase tracking-widest text-[#00ff85]">
                  {hud.penaltyShootout.suddenDeath ? 'Muerte Súbita · Dif. 2' : 'Penales'}
                </div>
                <div className="font-display text-4xl sm:text-5xl font-black text-white tabular-nums leading-none mt-0.5">
                  {hud.penaltyShootout.homeGoals} — {hud.penaltyShootout.awayGoals}
                </div>
              </div>
              <div className="flex flex-col items-center gap-1 min-w-0">
                <ClubCrest club={awayClub} size={46} className="w-10 h-10 sm:w-12 sm:h-12" />
                <span className="font-display text-xs sm:text-sm font-black uppercase text-white truncate max-w-full">{awayClub.abbr}</span>
                <div className="flex items-center gap-1 flex-wrap justify-center min-h-[14px]">
                  {Array.from({ length: Math.max(5, hud.penaltyShootout.awayShots.length) }).map((_, i) => {
                    const shot = hud.penaltyShootout?.awayShots[i];
                    return (
                      <span
                        key={i}
                        className={`w-3 h-3 rounded-full border ${
                          shot === 'goal'
                            ? 'bg-[#00ff85] border-[#00ff85]'
                            : shot === 'saved' || shot === 'miss'
                              ? 'bg-[#ff385c] border-[#ff385c]'
                              : 'bg-white/10 border-white/30'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Phase instruction */}
            <div className="text-center mb-2.5">
              {hud.penaltyShootout.phase === 'result' && hud.penaltyShootout.lastResultText ? (
                <div
                  className={`font-display text-2xl sm:text-3xl font-black italic uppercase tracking-wider ${
                    hud.penaltyShootout.lastKickOutcome === 'goal' ? 'text-[#00ff85]' : 'text-[#ff385c]'
                  }`}
                >
                  {hud.penaltyShootout.lastResultText}
                </div>
              ) : hud.penaltyShootout.turn === 'home' ? (
                <div className="text-xs sm:text-sm font-black uppercase tracking-wider text-[#00ff85]">
                  Tu turno · Toca la parte del arco donde quieres chutar
                </div>
              ) : (
                <div className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-300">
                  Defiendes · Toca dónde se lanza tu portero (o se lanza solo)
                </div>
              )}
            </div>

            {/* Tappable / Clickable Goal Frame */}
            <button
              type="button"
              disabled={hud.penaltyShootout.phase !== 'aim'}
              onPointerDown={(e) => {
                if (hud.penaltyShootout?.phase !== 'aim') return;
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                const relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                const normX = relX * 2 - 1;
                const normY = 1 - relY;
                if (hud.penaltyShootout.turn === 'home') onShootPenaltyAt?.(normX, normY);
                else onDivePenaltyKeeper?.(normX, normY);
              }}
              aria-label={hud.penaltyShootout.turn === 'home' ? 'Toca el arco para chutar' : 'Toca el arco para atajar'}
              className="relative block w-full aspect-[2.75/1] bg-[#0b1f16]/85 border-t-[6px] border-x-[6px] border-white/95 rounded-t-sm overflow-hidden cursor-crosshair touch-none shadow-[inset_0_0_28px_rgba(0,0,0,0.65)] disabled:cursor-default"
            >
              {/* Subtle Net Pattern */}
              <div
                className="absolute inset-0 opacity-25 pointer-events-none"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.45) 1px, transparent 1px)',
                  backgroundSize: '18px 18px',
                }}
              />
              {/* 6 Zone Guides */}
              <div className="absolute inset-0 grid grid-cols-3 grid-rows-2 pointer-events-none">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="border border-white/15 flex items-center justify-center text-[10px] font-bold uppercase tracking-widest text-white/35"
                  >
                    {hud.penaltyShootout?.phase === 'aim'
                      ? idx === 0
                        ? 'Sup Izq'
                        : idx === 1
                          ? 'Centro'
                          : idx === 2
                            ? 'Sup Der'
                            : idx === 3
                              ? 'Inf Izq'
                              : idx === 4
                                ? 'Bajo'
                                : 'Inf Der'
                      : ''}
                  </div>
                ))}
              </div>
              {/* Keeper Dive Visual Indicator */}
              {hud.penaltyShootout.keeperDiveX !== null && hud.penaltyShootout.keeperDiveY !== null && (
                <div
                  className="absolute w-10 h-10 sm:w-12 sm:h-12 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-amber-300 bg-amber-400/35 flex items-center justify-center text-sm font-black text-amber-100 shadow-lg pointer-events-none"
                  style={{
                    left: `${((hud.penaltyShootout.keeperDiveX + 1) / 2) * 100}%`,
                    top: `${(1 - hud.penaltyShootout.keeperDiveY) * 100}%`,
                  }}
                >
                  GK
                </div>
              )}
              {/* Shot Target Marker */}
              {hud.penaltyShootout.targetNormX !== null && hud.penaltyShootout.targetNormY !== null && (
                <div
                  className={`absolute w-7 h-7 sm:w-8 sm:h-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-xl pointer-events-none ${
                    hud.penaltyShootout.lastKickOutcome === 'saved'
                      ? 'bg-[#ff385c] border-white'
                      : 'bg-white border-[#00ff85]'
                  }`}
                  style={{
                    left: `${((hud.penaltyShootout.targetNormX + 1) / 2) * 100}%`,
                    top: `${(1 - hud.penaltyShootout.targetNormY) * 100}%`,
                  }}
                />
              )}
            </button>
            <div className="h-2 bg-[#164a30] border-t border-white/40 rounded-b-sm" />
          </div>
        </div>
      )}

      {/* eFootball-style Set-Piece Controls (No center box, no Izq/Der slider, direct tap-to-aim) */}
      {isSetPiece && hud.setPiece && (() => {
        const sp = hud.setPiece;
        const isHomeTaker = sp.team === 'home';
        const isPenaltyDefend = sp.kind === 'penalty' && sp.team === 'away';
        const distM = sp.distanceMeters ?? 0;
        const curveVal = sp.savedCurve ?? hud.curveAmount ?? 0;
        const curveLabel = Math.abs(curveVal) < 0.2 ? 'Efecto' : curveVal < 0 ? 'Izq' : 'Der';
        const hasShotTarget = sp.manualTargetX != null && sp.manualTargetZ != null;
        const hasPassTarget = Boolean(sp.passTargetPlayerId);
        const canShoot = sp.kind === 'free_kick' || sp.kind === 'penalty' || sp.kind === 'goal_kick';
        const canPass = sp.kind !== 'penalty';

        return (
          <>
            {/* Invisible full-viewport tap layer for aiming shots or selecting a teammate to pass to */}
            {(isHomeTaker || isPenaltyDefend) && (
              <div
                role="button"
                tabIndex={-1}
                aria-label={
                  isPenaltyDefend
                    ? 'Toca el arco para atajar'
                    : sp.kind === 'penalty'
                      ? 'Toca dónde quieres chutar el penal'
                      : 'Toca la portería para chutar o a un compañero para pasar'
                }
                data-testid="set-piece-tap-layer"
                onPointerDown={(e) => {
                  onSetPieceTap?.(e.clientX, e.clientY);
                }}
                className="fixed inset-0 z-10 pointer-events-auto cursor-crosshair touch-none"
              />
            )}

            {/* Floating Distance Badge cleanly to the right (never blocking the goal or wall) */}
            {(sp.kind === 'free_kick' || sp.kind === 'penalty') && distM > 0 && (
              <div className="pointer-events-none fixed right-[14%] sm:right-[18%] top-[38%] [@media(max-height:520px)]:top-[32%] z-20 rounded-sm bg-[#0a1218]/78 border border-white/15 px-3 py-1.5 text-center shadow-lg">
                <div className="text-[10px] sm:text-[11px] font-semibold text-white/80 leading-tight whitespace-nowrap">
                  Distancia:
                </div>
                <div className="font-display text-xl sm:text-2xl font-black tabular-nums text-[#ffd447] leading-none mt-0.5 whitespace-nowrap">
                  {distM} m
                </div>
              </div>
            )}

            {/* Minimal status prompt when defending a rival penalty or waiting to tap */}
            {isPenaltyDefend ? (
              <div className="pointer-events-none fixed bottom-28 sm:bottom-32 left-1/2 -translate-x-1/2 z-20 rounded-sm bg-[#0a1218]/78 border border-amber-300/40 px-3.5 py-1.5 text-[11px] sm:text-xs font-bold text-amber-200 whitespace-nowrap shadow-lg">
                Toca el arco para lanzar al portero
              </div>
            ) : isHomeTaker && !hasShotTarget && !hasPassTarget ? (
              <div className="pointer-events-none fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 z-20 rounded-sm bg-[#0a1218]/70 border border-white/12 px-3 py-1 text-[11px] font-semibold text-white/85 whitespace-nowrap">
                {sp.kind === 'penalty'
                  ? 'Toca el arco y pulsa Tiro'
                  : sp.kind === 'corner'
                    ? 'Toca un compañero o pulsa Centro'
                    : 'Toca donde chutar o a un compañero y pulsa Tiro / Pase'}
              </div>
            ) : null}

            {/* eFootball-style circular action buttons (bottom-right) */}
            {isHomeTaker && (
              <div className="pointer-events-auto fixed right-4 sm:right-8 bottom-16 sm:bottom-20 [@media(max-height:520px)]:bottom-10 [@media(max-height:520px)]:right-4 z-30 flex flex-col items-end gap-2.5 sm:gap-3 select-none">
                {/* Efecto (upper circle) */}
                {(sp.kind === 'free_kick' || sp.kind === 'corner' || sp.kind === 'penalty') && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onCycleSetPieceCurve?.();
                    }}
                    data-testid="sp-btn-curve"
                    aria-label="Cambiar efecto"
                    className={`flex h-16 w-16 sm:h-19 sm:w-19 [@media(max-height:520px)]:h-14 [@media(max-height:520px)]:w-14 cursor-pointer flex-col items-center justify-center rounded-full border-2 backdrop-blur-[2px] shadow-[0_6px_22px_rgba(0,0,0,0.45)] transition active:scale-95 ${
                      Math.abs(curveVal) > 0.2
                        ? 'border-[#ffd447] bg-[#1c2618]/80 text-[#ffd447]'
                        : 'border-white/70 bg-[#1a2618]/65 text-white hover:border-white'
                    }`}
                  >
                    <svg viewBox="0 0 36 36" className="h-7 w-7 sm:h-8 sm:w-8 [@media(max-height:520px)]:h-6 [@media(max-height:520px)]:w-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d={curveVal < -0.2 ? 'M26 28 C24 16, 16 10, 9 9' : 'M10 28 C12 16, 20 10, 27 9'} />
                      <polyline points={curveVal < -0.2 ? '13,5 8,9 12,14' : '23,5 28,9 24,14'} />
                      <circle cx={curveVal < -0.2 ? '26' : '10'} cy="28" r="2.6" fill="currentColor" stroke="none" />
                    </svg>
                    <span className="font-display text-[11px] sm:text-xs font-extrabold tracking-wide leading-none mt-0.5 whitespace-nowrap">
                      {curveLabel}
                    </span>
                  </button>
                )}

                {/* Bottom row: Pase + Tiro/Centro */}
                <div className="flex items-end gap-3 sm:gap-4">
                  {canPass && (
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onTriggerSetPiece?.(0.68, sp.kind === 'corner' ? 'cross' : 'pass');
                      }}
                      data-testid="sp-btn-pass"
                      aria-label={sp.kind === 'corner' ? 'Centrar' : 'Pasar al jugador'}
                      className={`relative flex h-17 w-17 sm:h-20 sm:w-20 [@media(max-height:520px)]:h-15 [@media(max-height:520px)]:w-15 cursor-pointer flex-col items-center justify-center rounded-full border-2 backdrop-blur-[2px] shadow-[0_6px_22px_rgba(0,0,0,0.45)] transition active:scale-95 ${
                        hasPassTarget
                          ? 'border-[#38bdf8] bg-[#0c2638]/82 text-white shadow-[0_0_20px_rgba(56,189,248,0.55)]'
                          : 'border-white/70 bg-[#1a2618]/65 text-white hover:border-white'
                      }`}
                    >
                      {hasPassTarget && sp.passTargetPlayerNumber != null && (
                        <span className="absolute -top-1.5 -right-1.5 rounded-full bg-[#38bdf8] px-1.5 py-0.5 font-display text-[10px] font-black text-[#04121c] tabular-nums leading-none">
                          #{sp.passTargetPlayerNumber}
                        </span>
                      )}
                      <svg viewBox="0 0 36 36" className="h-7 w-7 sm:h-8 sm:w-8 [@media(max-height:520px)]:h-6 [@media(max-height:520px)]:w-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="19" cy="9" r="3" fill="currentColor" stroke="none" />
                        <path d="M18 13 L15 21 L10 28 M15 21 L22 23 L25 29 M17 15 L12 18 M18 15 L24 14" />
                        <circle cx="28" cy="27" r="2.3" fill="currentColor" stroke="none" />
                      </svg>
                      <span className="font-display text-[11px] sm:text-xs font-extrabold tracking-wide leading-none mt-0.5 whitespace-nowrap">
                        {sp.kind === 'corner' ? 'Centro' : 'Pase'}
                      </span>
                    </button>
                  )}

                  {canShoot && (
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onTriggerSetPiece?.(sp.kind === 'penalty' ? 0.85 : 0.86, 'shoot');
                      }}
                      data-testid="sp-btn-shoot"
                      aria-label="Tirar"
                      className={`flex h-20 w-20 sm:h-24 sm:w-24 [@media(max-height:520px)]:h-17 [@media(max-height:520px)]:w-17 cursor-pointer flex-col items-center justify-center rounded-full border-2 backdrop-blur-[2px] shadow-[0_8px_28px_rgba(0,0,0,0.5)] transition active:scale-95 ${
                        hasShotTarget
                          ? 'border-[#00ff85] bg-[#0c2c1c]/82 text-white shadow-[0_0_24px_rgba(0,255,133,0.55)]'
                          : 'border-white/80 bg-[#1a2618]/68 text-white hover:border-[#00ff85]'
                      }`}
                    >
                      <svg viewBox="0 0 36 36" className="h-8 w-8 sm:h-10 sm:w-10 [@media(max-height:520px)]:h-7 [@media(max-height:520px)]:w-7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="17" cy="9" r="3" fill="currentColor" stroke="none" />
                        <path d="M16 13 L14 21 L9 29 M14 21 L23 25 M16 15 L10 17 M17 15 L24 12" />
                        <circle cx="28" cy="24" r="2.7" fill="currentColor" stroke="none" />
                        <path d="M22 19 L27 21" opacity="0.7" />
                      </svg>
                      <span className="font-display text-xs sm:text-sm font-black tracking-wide leading-none mt-0.5 whitespace-nowrap">
                        Tiro
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        );
      })()}

      {/* Bottom Row: Controlled Player Nameplate (Left) + Radar (Center) + Desktop Telemetry (Right) */}
      <div className="flex items-end justify-between gap-2 sm:gap-4">
        {/* Controlled Player Nameplate — ONLY the player we control (no rival nameplate) */}
        <div
          className="relative min-w-[152px] sm:min-w-[214px] max-w-[192px] sm:max-w-[258px] bg-[#0a0f16]/90 border border-white/15 shadow-[0_8px_22px_rgba(0,0,0,0.6)] overflow-hidden"
          data-testid="active-player-plate"
          aria-label={`Jugador controlado: ${hud.activePlayerNumber} ${hud.activePlayerName}`}
        >
          {/* Thin team-color left edge accent matching the reference */}
          <div className="flex items-center h-8 sm:h-10 [@media(max-height:520px)]:h-[30px]">
            <div className="w-1 self-stretch shrink-0" style={{ backgroundColor: hud.homePrimary }} />
            <div className="flex items-center justify-center px-1.5 sm:px-2 shrink-0">
              <ClubCrest
                club={homeClub}
                size={26}
                className="w-5 h-5 sm:w-6 sm:h-6 [@media(max-height:520px)]:w-[18px] [@media(max-height:520px)]:h-[18px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.7)]"
              />
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 pr-2.5 sm:pr-3.5">
              <span className="font-display text-sm sm:text-lg [@media(max-height:520px)]:text-xs font-black text-white tabular-nums leading-none shrink-0">
                {hud.activePlayerNumber}
              </span>
              <span className="font-display text-xs sm:text-base [@media(max-height:520px)]:text-[11px] font-black tracking-wide text-white truncate leading-none uppercase">
                {formatShortPlayerName(hud.activePlayerName)}
              </span>
            </div>
          </div>
          {/* Subtle stamina & shot-power strip integrated along the bottom edge */}
          <div className="h-[2.5px] w-full bg-white/12 overflow-hidden flex">
            <div
              className="h-full transition-all duration-100"
              style={{
                width: `${hud.activePlayerStamina}%`,
                backgroundColor:
                  hud.shotCharge > 0.06
                    ? hud.shotCharge > 0.72
                      ? '#ff385c'
                      : '#facc15'
                    : hud.activePlayerStamina > 50
                      ? hud.homePrimary
                      : hud.activePlayerStamina > 30
                        ? '#f59e0b'
                        : '#ff385c',
              }}
            />
          </div>
          {hud.shotCharge > 0.06 && (
            <div
              className="absolute bottom-0 left-0 h-[3px] transition-all duration-75"
              style={{
                width: `${Math.round(hud.shotCharge * 100)}%`,
                backgroundColor: hud.shotCharge > 0.72 ? '#ff385c' : '#00ff85',
              }}
            />
          )}
        </div>

        <canvas
          ref={radarRef}
          width={186}
          height={112}
          className="rounded-sm border border-white/22 shadow-[0_6px_20px_rgba(0,0,0,0.5)] mx-auto [@media(max-height:520px)]:w-[128px] [@media(max-height:520px)]:h-[76px]"
          aria-label="Radar táctico"
        />

        {/* Desktop-only compact telemetry (keeps bottom-right free of any rival nameplate) */}
        <div
          className={`${
            showTouchControls ? 'hidden' : 'hidden sm:flex'
          } items-center gap-4 px-3.5 py-2 fc-cut-sm bg-[#080c12]/88 border border-white/14 text-xs tabular-nums`}
        >
          <div>
            <div className="text-[10px] text-white/50 uppercase tracking-widest">Balón</div>
            <div className="font-display text-xl font-black text-white leading-none">
              {hud.ballSpeedKmh} <span className="text-xs font-sans font-normal text-white/60">km/h</span>
            </div>
          </div>
          <div className="w-px h-7 bg-white/12" />
          <div>
            <div className="text-[10px] text-white/50 uppercase tracking-widest">Posesión</div>
            <div className="font-display text-xl font-black text-[#00ff85] leading-none">{homePossPct}%</div>
          </div>
          <div className="w-px h-7 bg-white/12" />
          <div>
            <div className="text-[10px] text-white/50 uppercase tracking-widest">Táctica</div>
            <div className="text-xs font-bold text-white uppercase">
              {getTacticShortLabel(hud.homeTactic)}
            </div>
          </div>
          {hud.weather && hud.weather.condition !== 'clear' && (
            <>
              <div className="w-px h-7 bg-white/12" />
              <div>
                <div className="text-[10px] text-white/50 uppercase tracking-widest">Clima</div>
                <div className="text-xs font-bold text-sky-300 uppercase">
                  {getWeatherLabel(hud.weather.condition)}
                </div>
              </div>
            </>
          )}
        </div>
        {/* Mobile spacer to keep radar centered when telemetry is hidden */}
        {showTouchControls && <div className="min-w-[152px] sm:min-w-[214px] pointer-events-none" aria-hidden="true" />}
      </div>

      {/* eFootball-style Touch Controls Overlay */}
      {showTouchControls && activeGameplay && onTouchInput && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 select-none">
          {/* Left Frosted Virtual Joystick (positioned cleanly above the bottom-left nameplate) */}
          <div
            ref={joyBaseRef}
            onPointerDown={(e) => {
              joyPointerIdRef.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              handleJoyMove(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (joyPointerIdRef.current === e.pointerId) handleJoyMove(e.clientX, e.clientY);
            }}
            onPointerUp={resetJoy}
            onPointerCancel={resetJoy}
            className="pointer-events-auto fixed left-4 sm:left-6 bottom-[56px] sm:bottom-[68px] [@media(max-height:520px)]:bottom-[46px] [@media(max-height:520px)]:left-4 flex h-[144px] w-[144px] [@media(max-height:520px)]:h-[118px] [@media(max-height:520px)]:w-[118px] touch-none items-center justify-center rounded-full border border-white/55 bg-white/12 backdrop-blur-[2px] shadow-[0_8px_28px_rgba(0,0,0,0.45)]"
            aria-label="Joystick de movimiento"
          >
            {/* 4 subtle directional triangles (N / S / E / W) */}
            <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full text-white/75" aria-hidden="true">
              <polygon points="50,7 44,16 56,16" fill="currentColor" />
              <polygon points="50,93 44,84 56,84" fill="currentColor" />
              <polygon points="7,50 16,44 16,56" fill="currentColor" />
              <polygon points="93,50 84,44 84,56" fill="currentColor" />
            </svg>
            {/* Inner frosted light-gray knob */}
            <div
              className="pointer-events-none h-[60px] w-[60px] [@media(max-height:520px)]:h-[48px] [@media(max-height:520px)]:w-[48px] rounded-full border border-white/75 bg-neutral-300/80 shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
              style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
            />
          </div>

          {/* Right Action Cluster matching the reference eFootball layout */}
          <div className="pointer-events-none fixed right-2.5 sm:right-5 bottom-2.5 sm:bottom-4 [@media(max-height:520px)]:bottom-2 [@media(max-height:520px)]:right-2.5 w-[224px] h-[176px] [@media(max-height:520px)]:w-[186px] [@media(max-height:520px)]:h-[146px] touch-none">
            {/* Compact Satellite: CAMB */}
            <button
              type="button"
              onPointerDown={() => onTouchInput({ switchPressed: true })}
              aria-label="Cambiar jugador"
              className="pointer-events-auto absolute right-[172px] bottom-[88px] [@media(max-height:520px)]:right-[140px] [@media(max-height:520px)]:bottom-[70px] flex h-[42px] w-[42px] [@media(max-height:520px)]:h-[36px] [@media(max-height:520px)]:w-[36px] items-center justify-center rounded-full border border-white/45 bg-[#101820]/65 backdrop-blur-[2px] font-display text-[9px] [@media(max-height:520px)]:text-[8px] font-black tracking-wide text-white/90 shadow-md active:scale-95"
            >
              CAMB
            </button>

            {/* Compact Satellite: ROBO */}
            <button
              type="button"
              onPointerDown={() => onTouchInput({ tacklePressed: true })}
              aria-label="Entrada o robo"
              className="pointer-events-auto absolute right-[178px] bottom-[22px] [@media(max-height:520px)]:right-[146px] [@media(max-height:520px)]:bottom-[16px] flex h-[42px] w-[42px] [@media(max-height:520px)]:h-[36px] [@media(max-height:520px)]:w-[36px] items-center justify-center rounded-full border border-rose-400/65 bg-[#201016]/72 backdrop-blur-[2px] font-display text-[9px] [@media(max-height:520px)]:text-[8px] font-black tracking-wide text-rose-100 shadow-md active:scale-95"
            >
              ROBO
            </button>

            {/* Gold/Yellow: PASE AL HUECO */}
            <button
              type="button"
              onPointerDown={() => onTouchInput({ throughPressed: true })}
              aria-label="Pase al hueco"
              data-testid="btn-through"
              className="pointer-events-auto absolute right-[84px] bottom-[84px] [@media(max-height:520px)]:right-[70px] [@media(max-height:520px)]:bottom-[69px] flex h-[74px] w-[74px] [@media(max-height:520px)]:h-[60px] [@media(max-height:520px)]:w-[60px] flex-col items-center justify-center rounded-full border-[2.5px] border-[#facc15] bg-[#1a180d]/62 ring-2 ring-[#facc15]/30 backdrop-blur-[2px] text-white shadow-[0_0_18px_rgba(250,204,21,0.32)] active:scale-95"
            >
              <svg viewBox="0 0 36 36" className="h-6 w-6 [@media(max-height:520px)]:h-5 [@media(max-height:520px)]:w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="19" cy="8" r="2.9" fill="currentColor" stroke="none" />
                <path d="M18 12 L15 20 L10 27 M15 20 L21 22 L24 28 M17 14 L11 16 M18 14 L24 17" />
              </svg>
              <span className="font-display text-[9px] [@media(max-height:520px)]:text-[7.5px] font-black tracking-wide leading-[1.02] text-center uppercase mt-0.5 whitespace-nowrap">
                PASE
                <br />
                AL HUECO
              </span>
            </button>

            {/* Green (or dynamic Orange/Red PRESIONAR): TIRAR */}
            <button
              type="button"
              onPointerDown={handleShootDown}
              onPointerUp={handleShootUp}
              onPointerCancel={handleShootUp}
              aria-label={rivalHasBall ? 'Presionar al rival' : 'Tirar a portería'}
              data-testid="btn-shoot"
              className={`pointer-events-auto absolute right-[2px] bottom-[98px] [@media(max-height:520px)]:right-[2px] [@media(max-height:520px)]:bottom-[79px] flex h-[74px] w-[74px] [@media(max-height:520px)]:h-[60px] [@media(max-height:520px)]:w-[60px] flex-col items-center justify-center rounded-full border-[2.5px] backdrop-blur-[2px] text-white active:scale-95 transition-colors ${
                rivalHasBall
                  ? pressBtnHeld || hud.isPressing
                    ? 'border-[#ff6b35] bg-[#3a1208]/78 ring-2 ring-[#ff6b35]/50 shadow-[0_0_24px_rgba(255,80,20,0.65)]'
                    : 'border-[#fb923c] bg-[#2a130b]/68 ring-2 ring-[#fb923c]/35 shadow-[0_0_18px_rgba(251,146,60,0.42)]'
                  : 'border-[#22c55e] bg-[#0e2014]/62 ring-2 ring-[#22c55e]/32 shadow-[0_0_18px_rgba(34,197,94,0.38)]'
              }`}
            >
              <svg viewBox="0 0 36 36" className="h-6 w-6 [@media(max-height:520px)]:h-5 [@media(max-height:520px)]:w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="17" cy="8" r="2.9" fill="currentColor" stroke="none" />
                <path d="M16 12 L14 20 L9 28 M14 20 L23 23 M16 14 L10 17 M17 14 L23 12" />
                <circle cx="27" cy="24" r="2.4" fill="currentColor" stroke="none" />
              </svg>
              <span className={`font-display font-black tracking-wide leading-none uppercase mt-0.5 whitespace-nowrap ${
                rivalHasBall
                  ? 'text-[9px] [@media(max-height:520px)]:text-[7.5px]'
                  : 'text-[11px] [@media(max-height:520px)]:text-[9.5px]'
              }`}>
                {rivalHasBall ? 'PRESIONAR' : 'TIRAR'}
              </span>
            </button>

            {/* Blue: PASE */}
            <button
              type="button"
              onPointerDown={() => onTouchInput({ passPressed: true })}
              aria-label="Pasar el balón"
              data-testid="btn-pass"
              className="pointer-events-auto absolute right-[96px] bottom-0 [@media(max-height:520px)]:right-[78px] [@media(max-height:520px)]:bottom-0 flex h-[72px] w-[72px] [@media(max-height:520px)]:h-[58px] [@media(max-height:520px)]:w-[58px] flex-col items-center justify-center rounded-full border-[2.5px] border-[#38bdf8] bg-[#0b1b28]/65 ring-2 ring-[#38bdf8]/30 backdrop-blur-[2px] text-white shadow-[0_0_18px_rgba(56,189,248,0.35)] active:scale-95"
            >
              <svg viewBox="0 0 36 36" className="h-6 w-6 [@media(max-height:520px)]:h-5 [@media(max-height:520px)]:w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="18" cy="8" r="2.9" fill="currentColor" stroke="none" />
                <path d="M17 12 L15 20 L10 27 M15 20 L22 22 L24 27 M16 14 L11 18 M18 14 L24 14" />
                <circle cx="27" cy="26" r="2.2" fill="currentColor" stroke="none" />
              </svg>
              <span className="font-display text-[11px] [@media(max-height:520px)]:text-[9.5px] font-black tracking-wide leading-none uppercase mt-0.5 whitespace-nowrap">
                PASE
              </span>
            </button>

            {/* White/Silver (Largest): ESPRINTAR */}
            <button
              type="button"
              onPointerDown={() => {
                setSprintActive(true);
                onTouchInput({ sprint: true });
              }}
              onPointerUp={() => {
                setSprintActive(false);
                onTouchInput({ sprint: false });
              }}
              onPointerCancel={() => {
                setSprintActive(false);
                onTouchInput({ sprint: false });
              }}
              aria-label="Esprintar"
              data-testid="btn-sprint"
              className={`pointer-events-auto absolute right-0 bottom-0 flex h-[84px] w-[84px] [@media(max-height:520px)]:h-[68px] [@media(max-height:520px)]:w-[68px] flex-col items-center justify-center rounded-full border-[2.5px] backdrop-blur-[2px] text-white active:scale-95 transition-colors ${
                sprintActive
                  ? 'border-white bg-white/28 ring-2 ring-white/55 shadow-[0_0_24px_rgba(255,255,255,0.45)]'
                  : 'border-white/75 bg-[#161a1e]/60 ring-2 ring-white/22 shadow-[0_8px_24px_rgba(0,0,0,0.45)]'
              }`}
            >
              <svg viewBox="0 0 36 36" className="h-8 w-8 [@media(max-height:520px)]:h-6 [@media(max-height:520px)]:w-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="22" cy="8" r="3" fill="currentColor" stroke="none" />
                <path d="M20 12 L16 19 L9 27 M16 19 L23 21 L20 29 M19 14 L12 16 M20 14 L27 16" />
              </svg>
              <span className="font-display text-[10.5px] [@media(max-height:520px)]:text-[9px] font-black tracking-wide leading-none uppercase mt-0.5 whitespace-nowrap">
                ESPRINTAR
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Enhanced Pause Modal (Match / Tactics & Substitutions / Stats) */}
      {hud.status === 'paused' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 pointer-events-auto p-4">
          <div className="w-full max-w-2xl rounded-xl bg-[#0b1017] border border-white/15 p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-3xl font-black italic uppercase leading-none text-white">Pausa</h2>
                <p className="text-xs text-white/65 mt-0.5 tabular-nums">
                  {hud.homeTeamName} {hud.homeScore} — {hud.awayScore} {hud.awayTeamName} · {minStr}:{secStr}
                </p>
              </div>
              <div className="flex gap-1.5">
                {(['match', 'tactics', 'stats'] as const).map((tb) => (
                  <button
                    key={tb}
                    type="button"
                    onClick={() => setPauseTab(tb)}
                    className={`px-3 py-1.5 text-xs font-bold uppercase cursor-pointer border transition ${
                      pauseTab === tb
                        ? 'bg-[#00ff85] text-[#04140e] border-[#00ff85]'
                        : 'bg-white/5 text-white/75 border-white/12 hover:bg-white/10'
                    }`}
                  >
                    {tb === 'match' ? 'Partido' : tb === 'tactics' ? 'Táctica / Cambios' : 'Estadísticas'}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              {pauseTab === 'match' && (
                <div className="flex flex-col gap-2.5 max-w-sm mx-auto">
                  <button
                    type="button"
                    onClick={onResume}
                    className="w-full py-3 bg-[#00ff85] hover:bg-[#19ff96] text-[#04140e] font-display text-xl font-black uppercase flex items-center justify-center gap-2 cursor-pointer fc-cut-sm"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Reanudar
                  </button>
                  <button
                    type="button"
                    onClick={() => setPauseTab('tactics')}
                    className="w-full py-3 bg-white/10 hover:bg-white/18 text-white font-display text-lg font-bold uppercase flex items-center justify-center gap-2 cursor-pointer fc-cut-sm"
                  >
                    <Users className="w-4 h-4 text-[#00ff85]" />
                    Hacer Cambios / Táctica
                  </button>
                  {onOpenInspector && (
                    <button
                      type="button"
                      onClick={onOpenInspector}
                      data-testid="pause-inspector-btn"
                      className="w-full py-3 bg-white/10 hover:bg-white/18 text-white font-display text-lg font-bold uppercase flex items-center justify-center gap-2 cursor-pointer fc-cut-sm"
                    >
                      <Bone className="w-4 h-4 text-[#00ff85]" />
                      Inspector 3D (Esqueleto + PBR)
                    </button>
                  )}
                  {(onToggleCommentator || onChangeCommentatorVolume) && (
                    <div className="w-full bg-white/5 border border-white/12 px-3.5 py-2.5 fc-cut-sm">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {commentatorEnabled ? (
                            <Mic className="w-4 h-4 text-[#00ff85]" />
                          ) : (
                            <MicOff className="w-4 h-4 text-white/55" />
                          )}
                          <span className="font-display text-sm font-bold uppercase tracking-wide text-white">
                            Narrador en vivo
                          </span>
                        </div>
                        {onToggleCommentator && (
                          <button
                            type="button"
                            onClick={onToggleCommentator}
                            data-testid="pause-narrator-toggle"
                            className={`px-2.5 py-1 text-[11px] font-display font-black uppercase cursor-pointer transition ${
                              commentatorEnabled ? 'bg-[#00ff85] text-[#05110c]' : 'bg-white/12 text-white/70'
                            }`}
                          >
                            {commentatorEnabled ? 'Activo' : 'Off'}
                          </button>
                        )}
                      </div>
                      {onChangeCommentatorVolume && (
                        <div className="mt-2 flex items-center gap-2.5">
                          <span className="text-[11px] font-semibold text-white/65">Volumen</span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={Math.round(commentatorVolume * 100)}
                            onChange={(e) => onChangeCommentatorVolume(Number(e.target.value) / 100)}
                            aria-label="Volumen del narrador"
                            data-testid="pause-narrator-volume"
                            className="flex-1 accent-[#00ff85] cursor-pointer"
                          />
                          <span className="w-9 text-right text-xs font-display font-bold tabular-nums text-white">
                            {Math.round(commentatorVolume * 100)}%
                          </span>
                        </div>
                      )}
                      {(onChangeCommentatorEngine || onToggleCommentatorDuo) && (
                        <div className="mt-2 grid grid-cols-2 gap-1.5">
                          {onChangeCommentatorEngine && (
                            <button
                              type="button"
                              onClick={() => onChangeCommentatorEngine(commentatorEngine === 'neural' ? 'local' : 'neural')}
                              data-testid="pause-narrator-engine"
                              className="px-2 py-1 text-[10px] font-display font-bold uppercase bg-white/8 hover:bg-white/15 border border-white/14 text-white cursor-pointer transition"
                            >
                              {commentatorEngine === 'neural' ? 'Voz: Neuronal TV' : 'Voz: Local'}
                            </button>
                          )}
                          {onToggleCommentatorDuo && (
                            <button
                              type="button"
                              onClick={() => onToggleCommentatorDuo(!commentatorDuo)}
                              data-testid="pause-narrator-duo"
                              className="px-2 py-1 text-[10px] font-display font-bold uppercase bg-white/8 hover:bg-white/15 border border-white/14 text-white cursor-pointer transition"
                            >
                              {commentatorDuo ? 'Dúo: Mateo + Martín' : 'Solo Mateo'}
                            </button>
                          )}
                        </div>
                      )}
                      {commentatorStatus?.state === 'error' && commentatorStatus.message && (
                        <div className="mt-2 flex items-center justify-between gap-2 border border-amber-400/40 bg-amber-500/12 px-2.5 py-1.5 text-[10px] text-amber-200">
                          <span className="leading-snug">{commentatorStatus.message}</span>
                          {onChangeCommentatorEngine && commentatorEngine === 'neural' && (
                            <button
                              type="button"
                              onClick={() => onChangeCommentatorEngine('local')}
                              className="shrink-0 bg-amber-300 px-2 py-0.5 font-bold text-[#1a1302] cursor-pointer"
                            >
                              Usar Local
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={onRestart}
                    className="w-full py-3 bg-white/10 hover:bg-white/18 text-white font-display text-lg font-bold uppercase flex items-center justify-center gap-2 cursor-pointer fc-cut-sm"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Reiniciar Partido
                  </button>
                  <button
                    type="button"
                    onClick={onExitToMenu}
                    className="w-full py-3 bg-white/5 hover:bg-white/12 text-white/80 font-display text-lg font-bold uppercase flex items-center justify-center gap-2 cursor-pointer fc-cut-sm"
                  >
                    <Home className="w-4 h-4" />
                    Salir al Menú
                  </button>
                </div>
              )}

              {pauseTab === 'tactics' && renderTacticsPanel(false)}

              {pauseTab === 'stats' && (
                <div className="max-h-[55vh] overflow-y-auto divide-y divide-white/10 text-xs tabular-nums">
                  {statRows.map((row) => (
                    <div key={row.label} className="grid grid-cols-3 py-1.5 items-center">
                      <div className="font-bold text-left text-white">{row.h}</div>
                      <div className="text-center text-white/60 uppercase tracking-wider text-[10px]">{row.label}</div>
                      <div className="font-bold text-right text-white">{row.a}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Halftime Modal */}
      {hud.status === 'halftime' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 pointer-events-auto p-4">
          <div className="w-full max-w-xl rounded-xl bg-[#0b1017] border border-white/15 p-5 text-center shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-widest text-amber-400">Descanso</div>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-5 mt-3">
              <div className="flex flex-col items-center gap-2 min-w-0">
                <ClubCrest
                  club={homeClub}
                  size={84}
                  className="w-16 h-16 sm:w-[84px] sm:h-[84px] drop-shadow-[0_8px_20px_rgba(0,0,0,0.65)]"
                />
                <span className="font-display text-sm sm:text-lg font-black uppercase tracking-wide text-white truncate max-w-full">
                  {homeClub.shortName}
                </span>
              </div>
              <div className="font-display text-5xl sm:text-6xl font-black tabular-nums text-white leading-none px-1">
                {hud.homeScore} — {hud.awayScore}
              </div>
              <div className="flex flex-col items-center gap-2 min-w-0">
                <ClubCrest
                  club={awayClub}
                  size={84}
                  className="w-16 h-16 sm:w-[84px] sm:h-[84px] drop-shadow-[0_8px_20px_rgba(0,0,0,0.65)]"
                />
                <span className="font-display text-sm sm:text-lg font-black uppercase tracking-wide text-white truncate max-w-full">
                  {awayClub.shortName}
                </span>
              </div>
            </div>
            {showHalfTactics ? (
              <div className="mt-4">{renderTacticsPanel(true)}</div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5 mt-4 py-3 border-y border-white/10 text-xs tabular-nums">
                <div><div className="font-bold text-base text-white">{homePossPct}% / {awayPossPct}%</div><div className="text-white/55">Posesión</div></div>
                <div><div className="font-bold text-base text-white">{hud.stats.homeShotsOnTarget} / {hud.stats.awayShotsOnTarget}</div><div className="text-white/55">A puerta</div></div>
                <div><div className="font-bold text-base text-white">{hud.stats.homeCorners} / {hud.stats.awayCorners}</div><div className="text-white/55">Córners</div></div>
                <div><div className="font-bold text-base text-white">{hud.stats.homeFouls} / {hud.stats.awayFouls}</div><div className="text-white/55">Faltas</div></div>
                <div><div className="font-bold text-base text-white">{hud.stats.homeSaves} / {hud.stats.awaySaves}</div><div className="text-white/55">Paradas</div></div>
                <div><div className="font-bold text-base text-white">{hud.stats.homeYellowCards} / {hud.stats.awayYellowCards}</div><div className="text-white/55">Amarillas</div></div>
              </div>
            )}
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowHalfTactics((v) => !v)}
                className="flex-1 py-3 bg-white/10 hover:bg-white/18 text-white font-display text-lg font-bold uppercase cursor-pointer fc-cut-sm"
              >
                {showHalfTactics ? 'Ver Estadísticas' : 'Táctica / Cambios'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowHalfTactics(false);
                  onStartSecondHalf();
                }}
                className="flex-1 py-3 bg-[#00ff85] hover:bg-[#19ff96] text-[#04140e] font-display text-xl font-black uppercase cursor-pointer fc-cut-sm"
              >
                2ª Parte
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fulltime Review Screen */}
      {hud.status === 'fulltime' && (
        <FullTimeReview
          hud={hud}
          homeClub={homeClub}
          awayClub={awayClub}
          onRestart={onRestart}
          onExitToMenu={onExitToMenu}
        />
      )}
    </div>
  );
}
