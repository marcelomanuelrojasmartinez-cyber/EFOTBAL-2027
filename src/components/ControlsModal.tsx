import React from 'react';
import { Gamepad2, Keyboard, Smartphone, X } from 'lucide-react';
import { stadiumAudio } from '../game/audio';

interface ControlsModalProps {
  onClose: () => void;
}

const KEY_ITEMS = [
  { key: 'WASD / Flechas', action: 'Mover jugador' },
  { key: 'Shift', action: 'Esprintar (correr)' },
  { key: 'Espacio / K', action: 'Potencia y tiro' },
  { key: 'J / X', action: 'Pase raso' },
  { key: 'E / L', action: 'Pase al hueco' },
  { key: 'Tab', action: 'Cambiar jugador' },
  { key: 'C', action: 'Entrada / Barrida' },
  { key: 'Q / Z', action: 'Efecto al tiro' },
  { key: 'V', action: 'Cambiar cámara' },
  { key: 'P / Esc', action: 'Pausar partido' },
];

export const ControlsModal: React.FC<ControlsModalProps> = ({ onClose }) => (
  <div
    className="fixed inset-0 z-40 flex items-center justify-center bg-[#04070d]/84 p-3 sm:p-4"
    onClick={() => {
      stadiumAudio.playUi('back');
      onClose();
    }}
  >
    <div
      className="w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden fc-cut border border-[#00ff85]/40 bg-[#0b1017] shadow-[0_24px_60px_rgba(0,0,0,0.88)] ef-pop-in"
      onClick={(e) => e.stopPropagation()}
      role="dialog"
      aria-label="Controles"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
        <div className="flex items-center gap-2.5">
          <Gamepad2 className="h-5 w-5 text-[#00ff85]" />
          <h2 className="font-display text-2xl sm:text-3xl font-black italic tracking-wider text-white">
            CONTROLES
          </h2>
        </div>
        <button
          type="button"
          onClick={() => {
            stadiumAudio.playUi('back');
            onClose();
          }}
          aria-label="Cerrar controles"
          className="flex h-9 w-9 cursor-pointer items-center justify-center bg-white/8 text-white hover:bg-[#00ff85] hover:text-[#04100a] transition"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="scroll-sleek flex flex-col gap-4 overflow-y-auto p-4 sm:p-5">
        <div>
          <div className="mb-2 flex items-center gap-2 font-display text-lg font-extrabold italic tracking-wide text-[#00ff85]">
            <Keyboard className="h-5 w-5" />
            TECLADO (PC)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {KEY_ITEMS.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-2 border border-white/10 bg-[#101720] px-3 py-2 text-xs"
              >
                <span className="font-display text-sm font-black text-[#00ff85] whitespace-nowrap">
                  {item.key}
                </span>
                <span className="text-right text-white/75">{item.action}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="border border-[#00ff85]/30 bg-[#091c15] p-3.5 text-xs text-white/85">
          <div className="mb-1 flex items-center gap-2 font-display text-base font-extrabold italic tracking-wide text-[#00ff85]">
            <Smartphone className="h-4.5 w-4.5" />
            PANTALLA TÁCTIL (ANDROID / MÓVIL)
          </div>
          <p className="leading-relaxed">
            Usa el <strong>joystick izquierdo</strong> para moverte y los botones del lado derecho:{' '}
            <strong>PASE</strong>, <strong>TIRO</strong> (mantén para cargar potencia),{' '}
            <strong>HUECO</strong>, <strong>ROBO</strong>, <strong>CORR</strong> y{' '}
            <strong>CAMB</strong>.
          </p>
        </div>
      </div>

      <div className="flex justify-end border-t border-white/10 bg-[#080c12] px-5 py-3">
        <button
          type="button"
          onClick={() => {
            stadiumAudio.playUi('confirm');
            onClose();
          }}
          className="cursor-pointer fc-cut-sm bg-[#00ff85] px-7 py-2 font-display text-lg font-black italic tracking-wider text-[#05110c] hover:brightness-110"
        >
          ENTENDIDO
        </button>
      </div>
    </div>
  </div>
);
