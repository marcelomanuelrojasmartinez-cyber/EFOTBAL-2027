import { useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import type { InspectorAnimPreset, InspectorLayerMode } from '../game/footballScene';

interface AnatomyInspectorOverlayProps {
  animPreset: InspectorAnimPreset;
  layerMode: InspectorLayerMode;
  speed: number;
  onChangeAnim: (preset: InspectorAnimPreset) => void;
  onChangeLayer: (layer: InspectorLayerMode) => void;
  onChangeSpeed: (speed: number) => void;
  onResetCamera: () => void;
  onClose: () => void;
}

const ANIM_OPTIONS: Array<{ id: InspectorAnimPreset; label: string }> = [
  { id: 'idle', label: 'Reposo' },
  { id: 'run', label: 'Correr' },
  { id: 'shoot', label: 'Tiro' },
  { id: 'pass', label: 'Pase' },
  { id: 'dive', label: 'Atajar' },
  { id: 'celebrate', label: 'Celebrar' },
];

const LAYER_OPTIONS: Array<{ id: InspectorLayerMode; label: string }> = [
  { id: 'player', label: 'Jugador' },
  { id: 'player_xray', label: 'Rayos X' },
  { id: 'both', label: 'Completo' },
  { id: 'muscles', label: 'Músculos' },
  { id: 'skeleton', label: '206 Huesos' },
];

const SPEED_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 1, label: '1x' },
  { value: 0.5, label: '0.5x' },
  { value: 0, label: 'Pausa' },
];

export function AnatomyInspectorOverlay({
  animPreset,
  layerMode,
  speed,
  onChangeAnim,
  onChangeLayer,
  onChangeSpeed,
  onResetCamera,
  onClose,
}: AnatomyInspectorOverlayProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [showRef, setShowRef] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50 pointer-events-none select-none flex flex-col justify-between p-3 sm:p-5 [@media(max-height:520px)]:p-2.5"
      data-testid="anatomy-inspector-overlay"
    >
      {/* Top minimal bar */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          <div className="bg-[#0a0f16]/88 border border-white/12 px-3.5 py-2 [@media(max-height:520px)]:py-1.5 rounded-lg">
            <div className="font-display text-lg sm:text-xl [@media(max-height:520px)]:text-base font-black tracking-wide text-white leading-none whitespace-nowrap">
              Jugador 3D · Esqueleto 206
            </div>
            <div className="text-[11px] sm:text-xs text-white/65 mt-0.5 tabular-nums whitespace-nowrap">
              206 huesos reales · 50 articulaciones GPU · Arrastra para rotar 360°
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowRef((v) => !v)}
            data-testid="inspector-ref-toggle"
            className="pointer-events-auto self-start px-2.5 py-1 rounded-md bg-[#0a0f16]/88 hover:bg-[#16202c] border border-white/14 text-[11px] font-semibold text-white/80 cursor-pointer transition whitespace-nowrap"
          >
            {showRef ? 'Ocultar referencia' : 'Ver modelo de referencia'}
          </button>

          {showRef && (
            <div className="pointer-events-auto w-[190px] sm:w-[230px] rounded-lg overflow-hidden border border-white/16 bg-[#141618] shadow-[0_12px_32px_rgba(0,0,0,0.65)]">
              <img
                src="/assets/aistudio/file_000000003fac91f5bcab954317ccf488_fbee31bb.png"
                alt="Referencia del modelo 3D"
                className="w-full h-auto block"
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          data-testid="inspector-close-btn"
          className="pointer-events-auto min-h-[40px] px-3.5 sm:px-4 rounded-lg bg-[#0a0f16]/92 hover:bg-[#16202c] border border-white/16 hover:border-[#22c55e] text-xs sm:text-sm font-bold text-white inline-flex items-center gap-2 cursor-pointer transition whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4 text-[#22c55e] shrink-0" />
          Volver al partido
        </button>
      </div>

      {/* Collapsible bottom control dock */}
      <div
        className={`self-center flex flex-col items-center max-w-[min(960px,96vw)] w-full transition-transform duration-200 ease-out ${
          collapsed ? 'translate-y-[calc(100%-34px)]' : 'translate-y-0'
        }`}
      >
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          className="pointer-events-auto h-[34px] px-4 rounded-t-lg bg-[#0a0f16]/92 hover:bg-[#141e29] border border-b-0 border-white/14 text-[11px] font-bold text-white/85 inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
        >
          {collapsed ? <ChevronUp className="w-3.5 h-3.5 text-[#22c55e]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#22c55e]" />}
          {collapsed ? 'Mostrar controles' : 'Ocultar controles'}
        </button>

        <div className="pointer-events-auto w-full rounded-xl bg-[#0a0f16]/92 border border-white/14 p-2.5 sm:p-3 [@media(max-height:520px)]:p-2 shadow-[0_14px_40px_rgba(0,0,0,0.62)] flex flex-col gap-2">
          {/* Row 1: Animation Presets */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="text-[11px] font-semibold text-white/55 px-1.5 whitespace-nowrap shrink-0 hidden sm:inline">
              Animación
            </span>
            {ANIM_OPTIONS.map((opt) => {
              const active = animPreset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeAnim(opt.id)}
                  data-testid={`inspector-anim-${opt.id}`}
                  className={`min-h-[38px] [@media(max-height:520px)]:min-h-[34px] px-3.5 rounded-lg text-xs sm:text-[13px] font-bold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#22c55e] text-[#04140b] border-[#22c55e]'
                      : 'bg-white/6 text-white/85 border-white/10 hover:bg-white/12'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Row 2: Layer toggle + Speed + Reset Camera */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10">
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white/5 border border-white/10">
              {LAYER_OPTIONS.map((opt) => {
                const active = layerMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeLayer(opt.id)}
                    data-testid={`inspector-layer-${opt.id}`}
                    className={`min-h-[34px] [@media(max-height:520px)]:min-h-[30px] px-3 rounded-md text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-[#090e14]'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white/5 border border-white/10 tabular-nums">
                {SPEED_OPTIONS.map((opt) => {
                  const active = speed === opt.value;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeSpeed(opt.value)}
                      data-testid={`inspector-speed-${opt.value}`}
                      className={`min-h-[34px] [@media(max-height:520px)]:min-h-[30px] px-2.5 rounded-md text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#22c55e] text-[#04140b]'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onResetCamera}
                data-testid="inspector-reset-cam"
                aria-label="Centrar cámara"
                className="min-h-[34px] [@media(max-height:520px)]:min-h-[30px] px-3 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#22c55e] shrink-0" />
                Centrar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
