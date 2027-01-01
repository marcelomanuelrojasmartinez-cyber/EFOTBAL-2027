import type { FormationId } from './types';

export interface FormationSlot { x: number; z: number; }

export const FORMATIONS: Record<FormationId, FormationSlot[]> = {
  '4-3-3': [
    { x: 0, z: -48.5 }, { x: -20, z: -30 }, { x: -7.5, z: -34 }, { x: 7.5, z: -34 }, { x: 20, z: -30 },
    { x: -12, z: -15 }, { x: 0, z: -21 }, { x: 12, z: -15 }, { x: -18, z: -3 }, { x: 0, z: -1.5 }, { x: 18, z: -3 },
  ],
  '4-4-2': [
    { x: 0, z: -48.5 }, { x: -20, z: -31 }, { x: -7.5, z: -34 }, { x: 7.5, z: -34 }, { x: 20, z: -31 },
    { x: -20, z: -14 }, { x: -7, z: -18 }, { x: 7, z: -18 }, { x: 20, z: -14 }, { x: -7.5, z: -2 }, { x: 7.5, z: -2 },
  ],
  '4-2-3-1': [
    { x: 0, z: -48.5 }, { x: -20, z: -31 }, { x: -7.5, z: -34 }, { x: 7.5, z: -34 }, { x: 20, z: -31 },
    { x: -7.5, z: -22 }, { x: 7.5, z: -22 }, { x: -17, z: -9 }, { x: 0, z: -10 }, { x: 17, z: -9 }, { x: 0, z: -1.5 },
  ],
  '3-5-2': [
    { x: 0, z: -48.5 }, { x: -13, z: -33 }, { x: 0, z: -35.5 }, { x: 13, z: -33 }, { x: -22, z: -17 },
    { x: -10, z: -21 }, { x: 0, z: -15 }, { x: 10, z: -21 }, { x: 22, z: -17 }, { x: -7, z: -2 }, { x: 7, z: -2 },
  ],
  '4-1-4-1': [
    { x: 0, z: -48.5 }, { x: -20, z: -31 }, { x: -7.5, z: -34 }, { x: 7.5, z: -34 }, { x: 20, z: -31 },
    { x: 0, z: -24 }, { x: -20, z: -12 }, { x: -7.5, z: -14 }, { x: 7.5, z: -14 }, { x: 20, z: -12 }, { x: 0, z: -2 },
  ],
  '5-3-2': [
    { x: 0, z: -48.5 }, { x: -22, z: -28 }, { x: -11, z: -34 }, { x: 0, z: -36 }, { x: 11, z: -34 }, { x: 22, z: -28 },
    { x: -11, z: -16 }, { x: 0, z: -19 }, { x: 11, z: -16 }, { x: -7.5, z: -2.5 }, { x: 7.5, z: -2.5 },
  ],
};

export function getKickoffAnchor(formation: FormationId, roleIndex: number, team: 'home' | 'away', sideMultiplier = 1): { x: number; z: number } {
  const slots = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
  const slot = slots[roleIndex] ?? slots[0];
  const teamSign = (team === 'home' ? 1 : -1) * sideMultiplier;
  return { x: slot.x * teamSign, z: slot.z * teamSign };
}
