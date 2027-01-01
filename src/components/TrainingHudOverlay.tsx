import { ArrowLeft, RotateCcw, Trophy } from 'lucide-react';
import type { TouchInputState } from '../game/footballScene';
import type { TrainingHudState } from '../game/types';

interface TrainingHudOverlayProps {
  hud: TrainingHudState;
  showTouchControls: boolean;
  onTouchInput: (patch: Partial<TouchInputState>) => void;
  onRestart: () => void;
  onExit: () => void;
}

export function TrainingHudOverlay({
  hud,
  showTouchControls,
  onTouchInput,
  onRestart,
  onExit,
}: TrainingHudOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5 text-white select-none">
      {/* Top Broadcast Training Bar */}
      <header className="flex items-start justify-between gap-3">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onExit}
            className="min-h-[44px] px-3 rounded-lg bg-[#08131d]/90 hover:bg-[#102436] border border-white/15 flex items-center gap-1.5 text-xs font-bold uppercase cursor-pointer"
          >
            <ArrowLeft size={15} />
            Salir
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="min-h-[44px] px-3 rounded-lg bg-[#08131d]/90 hover:bg-[#102436] border border-white/15 flex items-center gap-1.5 text-xs font-bold uppercase cursor-pointer"
          >
            <RotateCcw size={15} />
            Reiniciar
          </button>
        </div>

        <div className="bg-[#08131d]/92 border border-emerald-400/40 rounded-lg px-4 py-2 text-right">
          <div className="text-[11px] font-black uppercase tracking-wider text-emerald-300">{hud.title}</div>
          <div className="flex items-center justify-end gap-4 mt-1 tabular-nums text-xs">
            <span>Pts: <strong className="text-white">{hud.score}</strong> / {hud.targetScore}</span>
            <span>Intentos: <strong>{hud.attempts}/{hud.maxAttempts}</strong></span>
            <span>Tiempo: <strong className="text-amber-300">{hud.timeLeft}s</strong></span>
            {hud.streak > 1 && <span className="text-emerald-300 font-bold">Racha x{hud.streak}</span>}
          </div>
        </div>
      </header>

      {/* Center feedback toast or completion card */}
      <div className="flex flex-col items-center justify-center gap-3">
        {hud.feedback && !hud.completed && (
          <div className="px-5 py-2 rounded-lg bg-[#08131d]/92 border border-emerald-400/60 font-display text-xl font-black italic uppercase tracking-wide shadow-xl">
            {hud.feedback}
          </div>
        )}

        {hud.completed && (
          <div className="pointer-events-auto w-full max-w-sm rounded-xl bg-[#07111a]/96 border border-emerald-400/60 p-6 text-center shadow-2xl space-y-4">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-amber-400/15 text-amber-300 border border-amber-300/30">
              <Trophy size={24} />
            </div>
            <div>
              <h2 className="font-display text-2xl font-black uppercase italic">
                {hud.passed ? '¡Objetivo superado!' : 'Entrenamiento finalizado'}
              </h2>
              <p className="text-xs text-white/65 mt-1">{hud.title}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 py-2 border-y border-white/10 tabular-nums">
              <div>
                <div className="text-[10px] uppercase text-white/50">Puntuación</div>
                <div className="font-display text-3xl font-black text-emerald-300">{hud.score}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-white/50">Mejor récord</div>
                <div className="font-display text-3xl font-black text-amber-300">{hud.bestScore}</div>
              </div>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onRestart}
                className="flex-1 min-h-[44px] rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#04140e] font-black text-sm uppercase cursor-pointer"
              >
                Reintentar
              </button>
              <button
                type="button"
                onClick={onExit}
                className="flex-1 min-h-[44px] rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-sm uppercase cursor-pointer"
              >
                Ejercicios
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom objective hint & optional quick touch buttons */}
      <footer className="flex items-end justify-between gap-4">
        <div className="max-w-md bg-[#08131d]/85 border border-white/10 rounded-lg px-3.5 py-2 text-xs text-white/80">
          {hud.objective}
        </div>
        {showTouchControls && !hud.completed && (
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onPointerDown={() => onTouchInput({ passPressed: true })}
              className="min-h-[52px] min-w-[68px] rounded-full bg-sky-500/80 border border-white/40 text-xs font-black uppercase"
            >
              Pase
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchInput({ tacklePressed: true })}
              className="min-h-[52px] min-w-[68px] rounded-full bg-amber-500/80 border border-white/40 text-xs font-black uppercase text-[#101010]"
            >
              Atajar
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchInput({ shootHeld: true })}
              onPointerUp={() => onTouchInput({ shootHeld: false, shootReleasedPower: 0.85 })}
              className="min-h-[58px] min-w-[74px] rounded-full bg-emerald-500/90 border border-white/50 text-xs font-black uppercase text-[#04140e]"
            >
              Tiro
            </button>
          </div>
        )}
      </footer>
    </div>
  );
}
