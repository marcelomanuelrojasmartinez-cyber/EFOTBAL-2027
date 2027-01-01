import type { WeatherCondition, WeatherPhysicsModifiers, WeatherState } from './types';

export interface WeatherTransitionPlan {
  from: WeatherCondition;
  to: WeatherCondition;
  changeMinute: number;
  windBaseX: number;
  windBaseZ: number;
}

export function getWeatherModifiers(state: WeatherState): WeatherPhysicsModifiers {
  const intensity = Math.max(0, Math.min(1, state.intensity));
  const wetness = Math.max(0, Math.min(1, state.wetness));

  // Rain/wet turf makes ground ball skip faster slightly and bounce lower;
  // snow adds subtle rolling resistance; wind applies gentle lateral drift on aerial balls.
  let rollFrictionMult = 1.0 - wetness * 0.24;
  let restitutionMult = 1.0 - wetness * 0.08;
  let airDragMult = 1.0;

  if (state.condition === 'snow') {
    rollFrictionMult = 1.0 + intensity * 0.22;
    restitutionMult = 1.0 - intensity * 0.14;
    airDragMult = 1.0 + intensity * 0.08;
  } else if (state.condition === 'rain') {
    airDragMult = 1.0 + intensity * 0.05;
  }

  return {
    rollFrictionMult: Math.max(0.7, Math.min(1.3, rollFrictionMult)),
    restitutionMult: Math.max(0.82, Math.min(1.06, restitutionMult)),
    airDragMult: Math.max(0.95, Math.min(1.14, airDragMult)),
    windX: state.windX,
    windZ: state.windZ,
  };
}

export function createInitialWeather(
  condition?: WeatherCondition,
  rng: () => number = Math.random,
): WeatherState {
  const chosen: WeatherCondition =
    condition ??
    (() => {
      const r = rng();
      if (r < 0.48) return 'clear';
      if (r < 0.72) return 'rain';
      if (r < 0.88) return 'wind';
      return 'snow';
    })();

  const windMag =
    chosen === 'wind' ? 2.4 + rng() * 2.1 : chosen === 'rain' ? 0.9 + rng() * 1.1 : chosen === 'snow' ? 0.6 + rng() * 0.9 : 0.2 + rng() * 0.5;
  const angle = rng() * Math.PI * 2;
  const intensity = chosen === 'clear' ? 0 : 0.45 + rng() * 0.45;
  const wetness = chosen === 'rain' ? 0.55 + rng() * 0.35 : chosen === 'snow' ? 0.28 : 0.0;

  return {
    condition: chosen,
    intensity,
    wetness,
    windX: Math.cos(angle) * windMag,
    windZ: Math.sin(angle) * windMag,
    windSpeedKmh: Math.round(windMag * 10),
    changeMinute: chosen === 'clear' ? 32 + Math.floor(rng() * 28) : 48 + Math.floor(rng() * 25),
    changedOnce: false,
  };
}

export function stepDynamicWeather(
  state: WeatherState,
  minute: number,
  dt: number,
  rng: () => number = Math.random,
): { changed: boolean; nextLabel?: string } {
  let changed = false;
  let nextLabel: string | undefined;

  if (!state.changedOnce && state.changeMinute !== undefined && minute >= state.changeMinute) {
    state.changedOnce = true;
    const candidates: WeatherCondition[] =
      state.condition === 'clear'
        ? ['rain', 'wind', 'snow']
        : state.condition === 'rain'
          ? ['wind', 'clear']
          : state.condition === 'snow'
            ? ['wind', 'clear']
            : ['rain', 'clear'];
    const nextCond = candidates[Math.floor(rng() * candidates.length)] ?? 'rain';
    state.condition = nextCond;
    const angle = rng() * Math.PI * 2;
    const windMag = nextCond === 'wind' ? 2.8 + rng() * 1.6 : nextCond === 'rain' ? 1.4 : nextCond === 'snow' ? 1.0 : 0.4;
    state.windX = Math.cos(angle) * windMag;
    state.windZ = Math.sin(angle) * windMag;
    state.windSpeedKmh = Math.round(windMag * 10);
    changed = true;
    nextLabel = getWeatherLabel(nextCond);
  }

  const targetIntensity = state.condition === 'clear' ? 0 : state.condition === 'wind' ? 0.65 : 0.8;
  const targetWetness = state.condition === 'rain' ? 0.92 : state.condition === 'snow' ? 0.35 : 0.08;
  state.intensity += (targetIntensity - state.intensity) * Math.min(1, dt * 0.25);
  // Turf dries slowly after rain stops
  const wetRate = targetWetness > state.wetness ? 0.16 : 0.03;
  state.wetness += (targetWetness - state.wetness) * Math.min(1, dt * wetRate);

  return { changed, nextLabel };
}

export function getWeatherLabel(condition: WeatherCondition): string {
  switch (condition) {
    case 'rain': return 'Lluvia';
    case 'snow': return 'Nieve';
    case 'wind': return 'Viento fuerte';
    default: return 'Despejado';
  }
}
