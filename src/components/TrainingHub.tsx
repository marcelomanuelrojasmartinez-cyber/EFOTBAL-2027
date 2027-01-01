import { useState } from 'react';
import { ArrowLeft, Crosshair, Play, Shield, Target, Trophy } from 'lucide-react';
import { CLUBS, getClubById } from '../data/clubs';
import { TRAINING_DRILLS, loadTrainingBestScores } from '../game/training';
import type { TrainingDrillId } from '../game/types';

interface TrainingHubProps {
  clubId: string;
  onSelectClub: (id: string) => void;
  onStartDrill: (drillId: TrainingDrillId, clubId: string) => void;
  onBack: () => void;
}

export function TrainingHub({ clubId, onSelectClub, onStartDrill, onBack }: TrainingHubProps) {
  const [bestScores] = useState(() => loadTrainingBestScores());
  const club = getClubById(clubId);

  const completedCount = TRAINING_DRILLS.filter((d) => (bestScores[d.id] ?? 0) >= d.targetScore).length;

  return (
    <div className="min-h-[100dvh] w-full bg-[#07111a] text-white flex flex-col">
      <header className="w-full border-b border-white/10 bg-[#091622]/90 backdrop-blur-md px-5 sm:px-8 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-2 text-sm font-semibold cursor-pointer transition-colors"
          >
            <ArrowLeft size={16} />
            Volver
          </button>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight uppercase leading-none">
              Centro de Entrenamiento
            </h1>
            <p className="text-xs text-white/60 mt-1 truncate">
              8 ejercicios 3D interactivos • {completedCount}/8 objetivos superados
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label className="hidden sm:block text-[11px] uppercase tracking-wider text-white/50">Equipo</label>
          <select
            value={club.id}
            onChange={(e) => onSelectClub(e.target.value)}
            className="min-h-[44px] bg-[#0e2030] border border-white/15 rounded-lg px-3 text-sm font-semibold text-white outline-none focus:border-emerald-400"
          >
            {CLUBS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortName}
              </option>
            ))}
          </select>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {TRAINING_DRILLS.map((drill) => {
            const best = bestScores[drill.id] ?? 0;
            const passed = best >= drill.targetScore;
            return (
              <article
                key={drill.id}
                className="group rounded-xl bg-[#0c1c2b] border border-white/10 hover:border-emerald-400/50 transition-all p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-400/20">
                      {drill.role === 'keeper' ? <Shield size={18} /> : drill.id === 'shooting' || drill.id === 'penalties' ? <Crosshair size={18} /> : <Target size={18} />}
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                      {drill.durationSec}s • {drill.maxAttempts === 1 ? 'Circuito' : `${drill.maxAttempts} intentos`}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-base font-extrabold tracking-tight text-white">{drill.title}</h2>
                    <p className="text-xs text-white/65 mt-1 leading-relaxed">{drill.objective}</p>
                  </div>

                  <p className="text-[11px] text-emerald-200/80 leading-snug">{drill.instructions}</p>
                </div>

                <div className="pt-3 border-t border-white/10 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-white/50">Meta: {drill.targetScore} pts</span>
                    <span className={`font-bold flex items-center gap-1 ${passed ? 'text-amber-300' : 'text-white/75'}`}>
                      {passed && <Trophy size={13} />}
                      Récord: {best}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartDrill(drill.id, club.id)}
                    className="w-full min-h-[44px] rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#04120c] font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Play size={15} fill="currentColor" />
                    Iniciar
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}
