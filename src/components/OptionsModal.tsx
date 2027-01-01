import React, { useState } from 'react';
import { Maximize2, Mic, MicOff, Minimize2, RotateCcw, Smartphone, Volume2, VolumeX, X } from 'lucide-react';
import { stadiumAudio } from '../game/audio';
import { DEFAULT_OPTIONS } from '../game/storage';
import type { CameraMode, GameOptions, GraphicsQuality, TouchControlsMode } from '../game/types';
import type { CommentatorStatus } from '../game/commentator';

interface OptionsModalProps {
  options: GameOptions;
  commentatorStatus?: CommentatorStatus;
  onChange: (next: GameOptions) => void;
  onClose: () => void;
}

const CAMERA_OPTIONS: Array<{ id: Exclude<CameraMode, 'orbit'>; label: string }> = [
  { id: 'broadcast', label: 'TV' },
  { id: 'tele', label: 'Táctica' },
  { id: 'behind', label: 'Jugador' },
];

const GRAPHICS_OPTIONS: Array<{ id: GraphicsQuality; label: string }> = [
  { id: 'ultra', label: 'Ultra' },
  { id: 'high', label: 'Alta' },
  { id: 'medium', label: 'Media' },
  { id: 'low', label: 'Baja' },
];

const TOUCH_OPTIONS: Array<{ id: TouchControlsMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'on', label: 'Activados' },
  { id: 'off', label: 'Desactivados' },
];

export const OptionsModal: React.FC<OptionsModalProps> = ({ options, commentatorStatus, onChange, onClose }) => {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
  );

  const toggleFullscreen = async () => {
    stadiumAudio.unlock();
    stadiumAudio.playUi('click');
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
  };

  const update = (patch: Partial<GameOptions>) => {
    stadiumAudio.unlock();
    stadiumAudio.playUi('click');
    onChange({ ...options, ...patch });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#04070d]/84 p-3 sm:p-4"
      onClick={() => {
        stadiumAudio.playUi('back');
        onClose();
      }}
    >
      <div
        className="w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden fc-cut border border-[#00ff85]/40 bg-[#0b1017] shadow-[0_24px_60px_rgba(0,0,0,0.88)] ef-pop-in"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Opciones"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <span className="h-5 w-1 bg-[#00ff85]" />
            <h2 className="font-display text-2xl sm:text-3xl font-black italic tracking-wider text-white">
              OPCIONES
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              stadiumAudio.playUi('back');
              onClose();
            }}
            aria-label="Cerrar opciones"
            className="flex h-9 w-9 cursor-pointer items-center justify-center bg-white/8 text-white hover:bg-[#00ff85] hover:text-[#04100a] transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="scroll-sleek flex flex-col gap-3.5 overflow-y-auto p-4 sm:p-5 text-sm">
          {/* Audio */}
          <div className="border border-white/10 bg-[#101720] p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {options.muted ? <VolumeX className="h-5 w-5 text-[#ff385c]" /> : <Volume2 className="h-5 w-5 text-[#00ff85]" />}
                <span className="font-display text-lg font-extrabold tracking-wide text-white">
                  AUDIO DEL ESTADIO
                </span>
              </div>
              <button
                type="button"
                onClick={() => update({ muted: !options.muted })}
                className={`cursor-pointer px-3 py-1 font-display text-sm font-black uppercase transition ${
                  options.muted ? 'bg-[#ff385c] text-white' : 'bg-[#00ff85] text-[#05110c]'
                }`}
              >
                {options.muted ? 'Silenciado' : 'Activo'}
              </button>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <span className="w-20 text-xs font-semibold text-white/65">Volumen</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(options.volume * 100)}
                onChange={(e) =>
                  onChange({ ...options, volume: Math.max(0, Math.min(1, Number(e.target.value) / 100)) })
                }
                aria-label="Volumen general"
                className="flex-1 accent-[#00ff85] cursor-pointer"
              />
              <span className="w-10 text-right font-display text-base font-black tabular-nums text-white">
                {Math.round(options.volume * 100)}%
              </span>
            </div>
            <div className="mt-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-white/70">Sonidos de botones (UI)</span>
              <button
                type="button"
                onClick={() => update({ uiSfx: !options.uiSfx })}
                className={`cursor-pointer px-3 py-1 font-display text-xs font-black uppercase transition ${
                  options.uiSfx ? 'bg-[#00ff85] text-[#05110c]' : 'bg-white/10 text-white/65'
                }`}
              >
                {options.uiSfx ? 'Activados' : 'Desactivados'}
              </button>
            </div>
          </div>

          {/* Live Narrator */}
          <div className="border border-white/10 bg-[#101720] p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {options.commentatorEnabled !== false ? (
                  <Mic className="h-5 w-5 text-[#00ff85]" />
                ) : (
                  <MicOff className="h-5 w-5 text-[#ff385c]" />
                )}
                <span className="font-display text-lg font-extrabold tracking-wide text-white">
                  NARRADOR EN VIVO
                </span>
              </div>
              <button
                type="button"
                onClick={() => update({ commentatorEnabled: options.commentatorEnabled === false })}
                data-testid="options-narrator-toggle"
                className={`cursor-pointer px-3 py-1 font-display text-sm font-black uppercase transition ${
                  options.commentatorEnabled !== false ? 'bg-[#00ff85] text-[#05110c]' : 'bg-[#ff385c] text-white'
                }`}
              >
                {options.commentatorEnabled !== false ? 'Activo' : 'Silenciado'}
              </button>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <span className="w-20 text-xs font-semibold text-white/65">Volumen</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round((options.commentatorVolume ?? 0.9) * 100)}
                onChange={(e) =>
                  onChange({ ...options, commentatorVolume: Math.max(0, Math.min(1, Number(e.target.value) / 100)) })
                }
                aria-label="Volumen del narrador"
                data-testid="options-narrator-volume"
                className="flex-1 accent-[#00ff85] cursor-pointer"
              />
              <span className="w-10 text-right font-display text-base font-black tabular-nums text-white">
                {Math.round((options.commentatorVolume ?? 0.9) * 100)}%
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => update({ commentatorEngine: 'neural' })}
                data-testid="options-narrator-neural"
                className={`cursor-pointer border py-1.5 font-display text-xs sm:text-sm font-black uppercase tracking-wide transition ${
                  options.commentatorEngine !== 'local'
                    ? 'border-[#00ff85] bg-[#00ff85] text-[#05110c]'
                    : 'border-white/12 bg-white/5 text-white/75 hover:border-white/30'
                }`}
              >
                Voz Neuronal TV
              </button>
              <button
                type="button"
                onClick={() => update({ commentatorEngine: 'local' })}
                data-testid="options-narrator-local"
                className={`cursor-pointer border py-1.5 font-display text-xs sm:text-sm font-black uppercase tracking-wide transition ${
                  options.commentatorEngine === 'local'
                    ? 'border-[#00ff85] bg-[#00ff85] text-[#05110c]'
                    : 'border-white/12 bg-white/5 text-white/75 hover:border-white/30'
                }`}
              >
                Voz Local
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => update({ commentatorDuo: true })}
                data-testid="options-narrator-duo"
                className={`cursor-pointer border py-1.5 font-display text-xs sm:text-sm font-bold uppercase transition ${
                  options.commentatorDuo !== false
                    ? 'border-[#00ff85]/70 bg-[#00ff85]/16 text-[#86ffca]'
                    : 'border-white/12 bg-white/5 text-white/70 hover:border-white/30'
                }`}
              >
                Dúo: Mateo + Martín
              </button>
              <button
                type="button"
                onClick={() => update({ commentatorDuo: false })}
                data-testid="options-narrator-solo"
                className={`cursor-pointer border py-1.5 font-display text-xs sm:text-sm font-bold uppercase transition ${
                  options.commentatorDuo === false
                    ? 'border-[#00ff85]/70 bg-[#00ff85]/16 text-[#86ffca]'
                    : 'border-white/12 bg-white/5 text-white/70 hover:border-white/30'
                }`}
              >
                Solo Mateo
              </button>
            </div>
            {commentatorStatus?.state === 'error' && commentatorStatus.message && (
              <div className="mt-2.5 flex items-center justify-between gap-2 border border-amber-400/40 bg-amber-500/12 px-3 py-2 text-xs text-amber-200">
                <span>{commentatorStatus.message}</span>
                {options.commentatorEngine !== 'local' && (
                  <button
                    type="button"
                    onClick={() => update({ commentatorEngine: 'local' })}
                    className="shrink-0 bg-amber-300 px-2.5 py-1 font-display text-xs font-black uppercase text-[#1a1302] cursor-pointer"
                  >
                    Usar Local
                  </button>
                )}
              </div>
            )}
            <p className="mt-2 text-[11px] text-white/55">
              Transmisión latinoamericana en streaming con Mateo (relator) y Martín (analista táctico), pronunciación natural de estrellas y clubes.
            </p>
          </div>

          {/* Camera */}
          <div className="border border-white/10 bg-[#101720] p-3.5">
            <div className="font-display text-lg font-extrabold tracking-wide text-white">
              CÁMARA POR DEFECTO
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {CAMERA_OPTIONS.map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => update({ defaultCamera: cam.id })}
                  className={`cursor-pointer border py-2 font-display text-base font-black tracking-wide transition ${
                    options.defaultCamera === cam.id
                      ? 'border-[#00ff85] bg-[#00ff85] text-[#05110c]'
                      : 'border-white/12 bg-white/5 text-white/75 hover:border-white/30'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </div>
          </div>

          {/* Graphics Quality */}
          <div className="border border-white/10 bg-[#101720] p-3.5">
            <div className="font-display text-lg font-extrabold tracking-wide text-white">
              CALIDAD GRÁFICA 3D
            </div>
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {GRAPHICS_OPTIONS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  data-testid={`options-graphics-${g.id}`}
                  onClick={() => update({ graphicsQuality: g.id })}
                  className={`cursor-pointer border py-2 font-display text-base font-black tracking-wide transition ${
                    options.graphicsQuality === g.id
                      ? 'border-[#00ff85] bg-[#00ff85] text-[#05110c]'
                      : 'border-white/12 bg-white/5 text-white/75 hover:border-white/30'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-white/55">
              Adapta sombras dinámicas, público animado, marcas de césped, haces de focos y nitidez 3D para Android y navegador.
            </p>
          </div>

          {/* Touch Controls & Fullscreen */}
          <div className="border border-white/10 bg-[#101720] p-3.5">
            <div className="flex items-center gap-2 font-display text-lg font-extrabold tracking-wide text-white">
              <Smartphone className="h-4.5 w-4.5 text-[#00ff85]" />
              CONTROLES TÁCTILES (MÓVIL)
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {TOUCH_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => update({ touchControls: t.id })}
                  className={`cursor-pointer border py-2 font-display text-sm sm:text-base font-black tracking-wide transition ${
                    options.touchControls === t.id
                      ? 'border-[#00ff85] bg-[#00ff85] text-[#05110c]'
                      : 'border-white/12 bg-white/5 text-white/75 hover:border-white/30'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3">
              <span className="text-xs font-semibold text-white/70">Pantalla completa</span>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-white/20 bg-white/8 px-3 py-1.5 font-display text-sm font-bold text-white hover:border-[#00ff85] hover:text-[#00ff85]"
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                {isFullscreen ? 'Salir' : 'Activar'}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-white/10 bg-[#080c12] px-5 py-3">
          <button
            type="button"
            onClick={() => {
              stadiumAudio.playUi('switch');
              onChange(DEFAULT_OPTIONS);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 bg-white/8 px-3 py-2 font-display text-sm font-bold text-white/80 hover:bg-white/15"
          >
            <RotateCcw className="h-4 w-4" />
            Restablecer
          </button>
          <button
            type="button"
            onClick={() => {
              stadiumAudio.playUi('confirm');
              onClose();
            }}
            className="cursor-pointer fc-cut-sm bg-[#00ff85] px-7 py-2 font-display text-lg font-black italic tracking-wider text-[#05110c] hover:brightness-110"
          >
            LISTO
          </button>
        </div>
      </div>
    </div>
  );
};
