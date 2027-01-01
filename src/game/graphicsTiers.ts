import type { GraphicsQuality } from './types';

export interface GraphicsTierConfig {
  id: GraphicsQuality;
  label: string;
  maxPixelRatio: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  shadowFollowBall: boolean;
  crowdAnimatedCount: number;
  crowdEnabledFlags: boolean;
  weatherParticles: boolean;
  turfWearMarks: boolean;
  lightBeamsEnabled: boolean;
  netRippleEnabled: boolean;
  anisotropyScale: number;
  crowdDensity: number;
}

export const GRAPHICS_TIER_CONFIGS: Record<GraphicsQuality, GraphicsTierConfig> = {
  low: {
    id: 'low',
    label: 'Baja',
    maxPixelRatio: 1.0,
    shadowsEnabled: false,
    shadowMapSize: 512,
    shadowFollowBall: false,
    crowdAnimatedCount: 0,
    crowdEnabledFlags: false,
    weatherParticles: false,
    turfWearMarks: false,
    lightBeamsEnabled: false,
    netRippleEnabled: false,
    anisotropyScale: 0.25,
    crowdDensity: 0.45,
  },
  medium: {
    id: 'medium',
    label: 'Media',
    maxPixelRatio: 1.35,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    shadowFollowBall: false,
    crowdAnimatedCount: 220,
    crowdEnabledFlags: true,
    weatherParticles: true,
    turfWearMarks: false,
    lightBeamsEnabled: false,
    netRippleEnabled: true,
    anisotropyScale: 0.5,
    crowdDensity: 0.72,
  },
  high: {
    id: 'high',
    label: 'Alta',
    maxPixelRatio: 1.75,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    shadowFollowBall: true,
    crowdAnimatedCount: 520,
    crowdEnabledFlags: true,
    weatherParticles: true,
    turfWearMarks: true,
    lightBeamsEnabled: true,
    netRippleEnabled: true,
    anisotropyScale: 1.0,
    crowdDensity: 0.9,
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    maxPixelRatio: 2.0,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    shadowFollowBall: true,
    crowdAnimatedCount: 900,
    crowdEnabledFlags: true,
    weatherParticles: true,
    turfWearMarks: true,
    lightBeamsEnabled: true,
    netRippleEnabled: true,
    anisotropyScale: 1.0,
    crowdDensity: 1.0,
  },
};

export function getGraphicsTierConfig(quality: GraphicsQuality): GraphicsTierConfig {
  return GRAPHICS_TIER_CONFIGS[quality] ?? GRAPHICS_TIER_CONFIGS.high;
}

export type HairstyleKind = 'buzzcut' | 'short_fade' | 'quiff' | 'curly' | 'slick_back' | 'afro';

export interface PlayerAppearanceVariant {
  hairstyle: HairstyleKind;
  hasBeard: boolean;
  browThickness: number;
  bootVariant: 'hero' | 'dark' | 'volt';
}

function stableHash(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // Murmur3-style avalanche finalizer so low bits distribute uniformly across modulo 6
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

const HAIRSTYLE_LIST: HairstyleKind[] = [
  'buzzcut',
  'short_fade',
  'quiff',
  'curly',
  'slick_back',
  'afro',
];

/**
 * Deterministic unique facial & hairstyle profile per footballer so teams look diverse on pitch.
 * Preserves the exact Real Madrid #9 reference star look (buzzcut + cream/blue-violet/volt-lime boots).
 */
export function getPlayerAppearanceVariant(
  name?: string,
  shirtNumber?: number,
  clubId?: string,
): PlayerAppearanceVariant {
  const upper = (name ?? '').toUpperCase();
  if (
    (clubId === 'real-madrid' && shirtNumber === 9) ||
    upper.includes('MBAPP')
  ) {
    return {
      hairstyle: 'buzzcut',
      hasBeard: false,
      browThickness: 1.0,
      bootVariant: 'hero',
    };
  }
  const h = stableHash(`${clubId ?? ''}:${shirtNumber ?? 0}:${upper}`);
  const hairstyle = HAIRSTYLE_LIST[h % HAIRSTYLE_LIST.length];
  const hasBeard = ((h >>> 4) % 5) === 0;
  const browThickness = 0.88 + ((h >>> 8) % 5) * 0.08;
  const bootIdx = (h >>> 12) % 3;
  const bootVariant: 'hero' | 'dark' | 'volt' =
    bootIdx === 0 ? 'hero' : bootIdx === 1 ? 'dark' : 'volt';
  return { hairstyle, hasBeard, browThickness, bootVariant };
}

export interface BroadcastCameraSolution {
  posX: number;
  posY: number;
  posZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  fov: number;
}

/**
 * Computes elevated EA SPORTS FC-style TV broadcast framing with smooth lead-ahead
 * and dynamic box zoom when the ball enters either attacking third.
 */
export function computeBroadcastCamera(
  ballX: number,
  ballY: number,
  ballZ: number,
  ballVx: number,
  ballVz: number,
  pitchHalfL: number,
): BroadcastCameraSolution {
  const absZ = Math.abs(ballZ);
  // 0 at midfield -> 1 deep in penalty box
  const boxFactor = Math.max(0, Math.min(1, (absZ - pitchHalfL * 0.36) / (pitchHalfL * 0.6)));
  const leadX = Math.max(-4.5, Math.min(4.5, ballVx * 0.24));
  const leadZ = Math.max(-7.5, Math.min(7.5, ballVz * 0.28));

  const posX = -43 + ballX * 0.22 + boxFactor * 5.2;
  const posY = 16.2 - boxFactor * 2.1 + Math.min(2.2, Math.max(0, ballY - 1.5) * 0.28);
  const posZ = ballZ * 0.72 + leadZ * 0.52;

  const targetX = ballX * 0.42 + leadX * 0.55 + 3.2 * (1 - boxFactor * 0.5);
  const targetY = 1.65 + Math.min(2.0, ballY * 0.32);
  const targetZ = Math.max(
    -(pitchHalfL + 2.5),
    Math.min(pitchHalfL + 2.5, ballZ * 0.96 + leadZ * 1.15),
  );

  const fov = 44 - boxFactor * 4.5;
  return { posX, posY, posZ, targetX, targetY, targetZ, fov };
}
