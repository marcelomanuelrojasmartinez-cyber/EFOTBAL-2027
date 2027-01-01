import React from 'react';
import { LogOut, Play } from 'lucide-react';
import { stadiumAudio } from '../game/audio';
import { EfotbalCrestSvg } from './EfotbalBrand';

interface ExitConfirmModalProps {
  onConfirm: () => void;
  onCancel: () => void;
}

export const ExitConfirmModal: React.FC<ExitConfirmModalProps> = ({ onConfirm, onCancel }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070d]/86 p-4"
    onClick={() => {
      stadiumAudio.playUi('back');
      onCancel();
    }}
  >
    <div
      className="w-full max-w-sm fc-cut border border-[#ff385c]/45 bg-[#0b1017] p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.88)] ef-pop-in"
      onClick={(e) => e.stopPropagation()}
      role="dialog"
      aria-label="Salir del juego"
    >
      <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center border border-[#ff385c]/45 bg-[#ff385c]/15 text-[#ff385c]">
        <LogOut className="h-7 w-7" />
      </div>
      <h2 className="font-display text-3xl font-black italic tracking-wide text-white">
        ¿SALIR DE EFOTBAL 26?
      </h2>
      <p className="mt-2 text-sm text-white/65">
        Tu progreso de Carrera, Torneos y Estadísticas queda guardado automáticamente en este dispositivo.
      </p>
      <div className="mt-6 flex gap-3">
        <button
          type="button"
          onClick={() => {
            stadiumAudio.playUi('back');
            onCancel();
          }}
          className="flex-1 cursor-pointer border border-white/15 bg-white/8 py-2.5 font-display text-lg font-extrabold tracking-wide text-white hover:bg-white/16"
        >
          CANCELAR
        </button>
        <button
          type="button"
          onClick={() => {
            stadiumAudio.playUi('confirm');
            onConfirm();
          }}
          className="flex-1 cursor-pointer bg-[#ff385c] py-2.5 font-display text-lg font-black italic tracking-wide text-white hover:brightness-110"
        >
          SALIR
        </button>
      </div>
    </div>
  </div>
);

export const ExitStandbyScreen: React.FC<{ onReturn: () => void }> = ({ onReturn }) => (
  <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#05080d]/96 fc-mesh-pattern p-6 text-center select-none">
    <EfotbalCrestSvg className="h-28 w-28 sm:h-36 sm:w-36 drop-shadow-[0_0_28px_rgba(0,255,133,0.45)]" />
    <h1 className="mt-5 font-display text-4xl sm:text-5xl font-black italic tracking-wider text-white">
      ¡HASTA PRONTO!
    </h1>
    <p className="mt-2 max-w-md text-sm sm:text-base text-white/65">
      Gracias por jugar a <strong>EFOTBAL 26</strong>. Tu club y tus estadísticas te esperan en el estadio.
    </p>
    <button
      type="button"
      onClick={() => {
        stadiumAudio.unlock();
        stadiumAudio.playUi('start');
        onReturn();
      }}
      className="fc-nav-primary fc-cut mt-8 flex h-13 cursor-pointer items-center gap-3 px-10 font-display text-2xl font-black italic tracking-wider text-[#05110c]"
    >
      <Play className="h-6 w-6 fill-[#05110c]" />
      VOLVER AL MENÚ
    </button>
  </div>
);
