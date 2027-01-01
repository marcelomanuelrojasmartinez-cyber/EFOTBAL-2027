import * as THREE from 'three';
import type { CelebrateStyle, GkActionType, KickKind, PlayerAnimState, RefereePhase } from './types';

/**
 * Complete 50-bone live GPU humanoid skeleton hierarchy for EFOTBAL 26,
 * driving the full 206 real adult human bones mapped in humanSkeleton206.ts.
 * Coordinates match playerMesh.ts:
 *  - +Y = up (turf plane is y = 0)
 *  - +Z = forward (nose, eyes, toes)
 *  - -X = left side, +X = right side
 *
 * Hierarchy (50 live GPU bones):
 *  - Spine, Head & Jaw (8): Hips -> Spine -> Spine1 -> Chest -> UpperChest -> Neck -> Head -> Jaw
 *  - Arms, Wrists & 5 Fingers (15 x 2 = 30): Shoulder -> UpperArm -> ForeArm -> Wrist -> Hand
 *      -> Thumb1/2, Index1/2, Middle1/2, Ring1/2, Pinky1/2
 *  - Legs, Feet & Toes (6 x 2 = 12): UpLeg -> Leg -> Ankle -> Foot -> ToeBase -> ToeTip
 */
export const BONE_NAMES = [
  'Hips',
  'Spine',
  'Spine1',
  'Chest',
  'UpperChest',
  'Neck',
  'Head',
  'Jaw',
  'LeftShoulder',
  'LeftUpperArm',
  'LeftForeArm',
  'LeftWrist',
  'LeftHand',
  'LeftThumb1',
  'LeftThumb2',
  'LeftIndex1',
  'LeftIndex2',
  'LeftMiddle1',
  'LeftMiddle2',
  'LeftRing1',
  'LeftRing2',
  'LeftPinky1',
  'LeftPinky2',
  'RightShoulder',
  'RightUpperArm',
  'RightForeArm',
  'RightWrist',
  'RightHand',
  'RightThumb1',
  'RightThumb2',
  'RightIndex1',
  'RightIndex2',
  'RightMiddle1',
  'RightMiddle2',
  'RightRing1',
  'RightRing2',
  'RightPinky1',
  'RightPinky2',
  'LeftUpLeg',
  'LeftLeg',
  'LeftAnkle',
  'LeftFoot',
  'LeftToeBase',
  'LeftToeTip',
  'RightUpLeg',
  'RightLeg',
  'RightAnkle',
  'RightFoot',
  'RightToeBase',
  'RightToeTip',
] as const;

export type BoneName = (typeof BONE_NAMES)[number];

export interface BoneDef {
  name: BoneName;
  parent: BoneName | null;
  /** Local rest offset relative to parent bone */
  offset: [number, number, number];
}

export const BONE_DEFS: readonly BoneDef[] = [
  // Multi-segment anatomical spine, head & jaw chain (world Y: 0.78 -> 0.88 -> 1.00 -> 1.14 -> 1.30 -> 1.51 -> 1.66 -> 1.59)
  { name: 'Hips', parent: null, offset: [0, 0.78, 0] },
  { name: 'Spine', parent: 'Hips', offset: [0, 0.10, 0] },
  { name: 'Spine1', parent: 'Spine', offset: [0, 0.12, 0] },
  { name: 'Chest', parent: 'Spine1', offset: [0, 0.14, 0] },
  { name: 'UpperChest', parent: 'Chest', offset: [0, 0.16, 0] },
  { name: 'Neck', parent: 'UpperChest', offset: [0, 0.21, 0] },
  { name: 'Head', parent: 'Neck', offset: [0, 0.15, 0] },
  { name: 'Jaw', parent: 'Head', offset: [0, -0.055, 0.042] },

  // Left arm, wrist, hand & all 5 articulated fingers (2 phalanges each)
  { name: 'LeftShoulder', parent: 'UpperChest', offset: [-0.14, 0.14, 0] },
  { name: 'LeftUpperArm', parent: 'LeftShoulder', offset: [-0.115, -0.04, 0] },
  { name: 'LeftForeArm', parent: 'LeftUpperArm', offset: [0, -0.19, 0] },
  { name: 'LeftWrist', parent: 'LeftForeArm', offset: [-0.014, -0.20, 0.028] },
  { name: 'LeftHand', parent: 'LeftWrist', offset: [0, -0.035, 0.006] },
  { name: 'LeftThumb1', parent: 'LeftHand', offset: [0.026, -0.004, 0.026] },
  { name: 'LeftThumb2', parent: 'LeftThumb1', offset: [0.008, -0.022, 0.014] },
  { name: 'LeftIndex1', parent: 'LeftHand', offset: [-0.002, -0.040, 0.027] },
  { name: 'LeftIndex2', parent: 'LeftIndex1', offset: [0, -0.028, 0.002] },
  { name: 'LeftMiddle1', parent: 'LeftHand', offset: [-0.004, -0.044, 0.009] },
  { name: 'LeftMiddle2', parent: 'LeftMiddle1', offset: [0, -0.032, 0.001] },
  { name: 'LeftRing1', parent: 'LeftHand', offset: [-0.003, -0.041, -0.009] },
  { name: 'LeftRing2', parent: 'LeftRing1', offset: [0, -0.028, -0.001] },
  { name: 'LeftPinky1', parent: 'LeftHand', offset: [-0.001, -0.036, -0.026] },
  { name: 'LeftPinky2', parent: 'LeftPinky1', offset: [0, -0.022, -0.002] },

  // Right arm, wrist, hand & all 5 articulated fingers (2 phalanges each)
  { name: 'RightShoulder', parent: 'UpperChest', offset: [0.14, 0.14, 0] },
  { name: 'RightUpperArm', parent: 'RightShoulder', offset: [0.115, -0.04, 0] },
  { name: 'RightForeArm', parent: 'RightUpperArm', offset: [0, -0.19, 0] },
  { name: 'RightWrist', parent: 'RightForeArm', offset: [0.014, -0.20, 0.028] },
  { name: 'RightHand', parent: 'RightWrist', offset: [0, -0.035, 0.006] },
  { name: 'RightThumb1', parent: 'RightHand', offset: [-0.026, -0.004, 0.026] },
  { name: 'RightThumb2', parent: 'RightThumb1', offset: [-0.008, -0.022, 0.014] },
  { name: 'RightIndex1', parent: 'RightHand', offset: [0.002, -0.040, 0.027] },
  { name: 'RightIndex2', parent: 'RightIndex1', offset: [0, -0.028, 0.002] },
  { name: 'RightMiddle1', parent: 'RightHand', offset: [0.004, -0.044, 0.009] },
  { name: 'RightMiddle2', parent: 'RightMiddle1', offset: [0, -0.032, 0.001] },
  { name: 'RightRing1', parent: 'RightHand', offset: [0.003, -0.041, -0.009] },
  { name: 'RightRing2', parent: 'RightRing1', offset: [0, -0.028, -0.001] },
  { name: 'RightPinky1', parent: 'RightHand', offset: [0.001, -0.036, -0.026] },
  { name: 'RightPinky2', parent: 'RightPinky1', offset: [0, -0.022, -0.002] },

  // Left leg, knee, ankle, foot & toes (world Y: 0.74 -> 0.385 -> 0.065 -> 0.04 -> 0.01 -> 0.01)
  { name: 'LeftUpLeg', parent: 'Hips', offset: [-0.125, -0.04, 0] },
  { name: 'LeftLeg', parent: 'LeftUpLeg', offset: [0, -0.355, 0] },
  { name: 'LeftAnkle', parent: 'LeftLeg', offset: [0, -0.32, 0] },
  { name: 'LeftFoot', parent: 'LeftAnkle', offset: [0, -0.025, 0.04] },
  { name: 'LeftToeBase', parent: 'LeftFoot', offset: [0, -0.03, 0.065] },
  { name: 'LeftToeTip', parent: 'LeftToeBase', offset: [0, 0.0, 0.048] },

  // Right leg, knee, ankle, foot & toes
  { name: 'RightUpLeg', parent: 'Hips', offset: [0.125, -0.04, 0] },
  { name: 'RightLeg', parent: 'RightUpLeg', offset: [0, -0.355, 0] },
  { name: 'RightAnkle', parent: 'RightLeg', offset: [0, -0.32, 0] },
  { name: 'RightFoot', parent: 'RightAnkle', offset: [0, -0.025, 0.04] },
  { name: 'RightToeBase', parent: 'RightFoot', offset: [0, -0.03, 0.065] },
  { name: 'RightToeTip', parent: 'RightToeBase', offset: [0, 0.0, 0.048] },
] as const;

export const BONE_INDEX: Record<BoneName, number> = Object.fromEntries(
  BONE_NAMES.map((name, i) => [name, i]),
) as Record<BoneName, number>;

/** Anatomical leg segment lengths matching BONE_DEFS */
export const THIGH_LENGTH = 0.355;
export const SHIN_LENGTH = 0.32;
export const FOOT_SOLE_OFFSET = 0.065; // ankle center y=0.065 down to boot sole y=0.0
export const HIP_REST_Y = 0.78;
export const LEG_HIP_LOCAL_Y = -0.04;
export const LEG_HIP_WORLD_Y = HIP_REST_Y + LEG_HIP_LOCAL_Y; // 0.74
export const LEG_HIP_OFFSET_X = 0.125;

export type PlayerBoneMap = Record<BoneName, THREE.Bone>;

export interface HumanoidSkeletonRig {
  rootBone: THREE.Bone;
  bones: PlayerBoneMap;
  boneList: THREE.Bone[];
  skeleton: THREE.Skeleton;
}

export function createHumanoidSkeleton(): HumanoidSkeletonRig {
  const boneList: THREE.Bone[] = [];
  const bones = {} as PlayerBoneMap;

  for (const def of BONE_DEFS) {
    const bone = new THREE.Bone();
    bone.name = def.name;
    bone.position.set(def.offset[0], def.offset[1], def.offset[2]);
    bones[def.name] = bone;
    boneList.push(bone);
    if (def.parent) {
      bones[def.parent].add(bone);
    }
  }

  const rootBone = bones.Hips;
  rootBone.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList);

  return { rootBone, bones, boneList, skeleton };
}

/** Smoothly maps a value in [edge0, edge1] to [0, 1] */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export type SkinRegion =
  | 'torso'
  | 'collar'
  | 'shorts'
  | 'neck'
  | 'head'
  | 'jaw'
  | 'arm'
  | 'wristband'
  | 'hand'
  | 'thumb'
  | 'index'
  | 'middle'
  | 'ring'
  | 'pinky'
  | 'leg'
  | 'boot'
  | 'bib';

export interface SkinnedPartInput {
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  region: SkinRegion;
  /** -1 for left limb, +1 for right limb, 0 for center */
  side?: -1 | 0 | 1;
}

function assignVertexSkin(
  x: number,
  y: number,
  z: number,
  region: SkinRegion,
  side: -1 | 0 | 1,
): { idx: [number, number, number, number]; w: [number, number, number, number] } {
  const isLeft = side < 0;

  let i0 = BONE_INDEX.Hips;
  let i1 = BONE_INDEX.Spine;
  let i2 = BONE_INDEX.Chest;
  let i3 = BONE_INDEX.UpperChest;
  let w0 = 1;
  let w1 = 0;
  let w2 = 0;
  let w3 = 0;

  switch (region) {
    case 'head':
      i0 = BONE_INDEX.Head;
      w0 = 1;
      break;

    case 'jaw':
      i0 = BONE_INDEX.Jaw;
      w0 = 1;
      break;

    case 'wristband': {
      const fa = isLeft ? BONE_INDEX.LeftForeArm : BONE_INDEX.RightForeArm;
      const wr = isLeft ? BONE_INDEX.LeftWrist : BONE_INDEX.RightWrist;
      const wWr = 1 - smoothstep(0.995, 1.055, y);
      i0 = fa;
      i1 = wr;
      w0 = 1 - wWr;
      w1 = wWr;
      break;
    }

    case 'neck': {
      // Smooth blend: UpperChest (1.43) -> Neck (1.51) -> Head (1.60)
      const toHead = smoothstep(1.53, 1.62, y);
      const fromChest = 1 - smoothstep(1.44, 1.52, y);
      const mid = Math.max(0, 1 - toHead - fromChest);
      i0 = BONE_INDEX.UpperChest;
      i1 = BONE_INDEX.Neck;
      i2 = BONE_INDEX.Head;
      w0 = fromChest;
      w1 = mid;
      w2 = toHead;
      break;
    }

    case 'collar': {
      const toNeck = smoothstep(1.48, 1.54, y);
      i0 = BONE_INDEX.UpperChest;
      i1 = BONE_INDEX.Neck;
      w0 = 1 - toNeck;
      w1 = toNeck;
      break;
    }

    case 'torso':
    case 'bib': {
      // Continuous organic 5-segment spine blend: Hips -> Spine -> Spine1 -> Chest -> UpperChest
      // Upper outer corners also pick up slight clavicle influence so shoulder lifts deform smoothly
      const shoulderMask = smoothstep(1.34, 1.46, y) * smoothstep(0.14, 0.23, Math.abs(x));
      const shoulderBone = x < 0 ? BONE_INDEX.LeftShoulder : BONE_INDEX.RightShoulder;
      const shW = shoulderMask * 0.26;

      if (y < 1.12) {
        const t1 = smoothstep(0.84, 0.96, y);
        const t2 = smoothstep(0.96, 1.10, y);
        i0 = BONE_INDEX.Hips;
        i1 = BONE_INDEX.Spine;
        i2 = BONE_INDEX.Spine1;
        i3 = BONE_INDEX.Chest;
        w0 = (1 - t1);
        w1 = Math.max(0, t1 - t2);
        w2 = t2 * 0.78;
        w3 = t2 * 0.22;
      } else {
        const tC = smoothstep(1.08, 1.24, y);
        const tU = smoothstep(1.24, 1.38, y);
        i0 = BONE_INDEX.Spine1;
        i1 = BONE_INDEX.Chest;
        i2 = BONE_INDEX.UpperChest;
        i3 = shoulderBone;
        const baseSpine = Math.max(0, 1 - tC);
        const baseChest = Math.max(0, tC - tU);
        const baseUpper = tU;
        w0 = baseSpine * (1 - shW);
        w1 = baseChest * (1 - shW);
        w2 = baseUpper * (1 - shW);
        w3 = shW;
      }
      break;
    }

    case 'shorts': {
      const legFactor = (1 - smoothstep(0.68, 0.84, y)) * smoothstep(0.02, 0.14, Math.abs(x));
      const legBone = x < 0 ? BONE_INDEX.LeftUpLeg : BONE_INDEX.RightUpLeg;
      if (side !== 0) {
        const hipBlend = smoothstep(0.74, 0.84, y) * 0.35;
        i0 = isLeft ? BONE_INDEX.LeftUpLeg : BONE_INDEX.RightUpLeg;
        i1 = BONE_INDEX.Hips;
        w0 = 1 - hipBlend;
        w1 = hipBlend;
      } else {
        i0 = BONE_INDEX.Hips;
        i1 = legBone;
        i2 = BONE_INDEX.Spine;
        const spB = smoothstep(0.84, 0.94, y) * 0.25;
        w0 = Math.max(0, 1 - legFactor * 0.65 - spB);
        w1 = legFactor * 0.65;
        w2 = spB;
      }
      break;
    }

    case 'arm': {
      const sh = isLeft ? BONE_INDEX.LeftShoulder : BONE_INDEX.RightShoulder;
      const ua = isLeft ? BONE_INDEX.LeftUpperArm : BONE_INDEX.RightUpperArm;
      const fa = isLeft ? BONE_INDEX.LeftForeArm : BONE_INDEX.RightForeArm;
      const wr = isLeft ? BONE_INDEX.LeftWrist : BONE_INDEX.RightWrist;

      // Upper arm top cap y~1.44 -> Shoulder/UpperArm blend
      // Elbow joint y=1.21 -> UpperArm/ForeArm smooth blend [1.16..1.26]
      // Wrist joint y=1.01 -> ForeArm/Wrist smooth blend [0.97..1.05]
      const wSh = smoothstep(1.39, 1.47, y) * 0.42;
      const wFa = 1 - smoothstep(1.16, 1.26, y);
      const wWr = 1 - smoothstep(0.96, 1.05, y);
      const effFa = Math.max(0, wFa - wWr);
      const effUa = Math.max(0, 1 - wSh - effFa - wWr);

      i0 = sh;
      i1 = ua;
      i2 = fa;
      i3 = wr;
      w0 = wSh;
      w1 = effUa;
      w2 = effFa;
      w3 = wWr;
      break;
    }

    case 'hand': {
      const wr = isLeft ? BONE_INDEX.LeftWrist : BONE_INDEX.RightWrist;
      const ha = isLeft ? BONE_INDEX.LeftHand : BONE_INDEX.RightHand;
      const wHa = 1 - smoothstep(0.965, 1.02, y);
      i0 = wr;
      i1 = ha;
      w0 = 1 - wHa;
      w1 = wHa;
      break;
    }

    case 'thumb': {
      const ha = isLeft ? BONE_INDEX.LeftHand : BONE_INDEX.RightHand;
      const t1 = isLeft ? BONE_INDEX.LeftThumb1 : BONE_INDEX.RightThumb1;
      const t2 = isLeft ? BONE_INDEX.LeftThumb2 : BONE_INDEX.RightThumb2;
      const distal = 1 - smoothstep(0.94, 0.965, y);
      const base = smoothstep(0.968, 0.985, y) * 0.45;
      i0 = ha;
      i1 = t1;
      i2 = t2;
      w0 = base;
      w1 = Math.max(0, 1 - base - distal);
      w2 = distal;
      break;
    }

    case 'index': {
      const f1 = isLeft ? BONE_INDEX.LeftIndex1 : BONE_INDEX.RightIndex1;
      const f2 = isLeft ? BONE_INDEX.LeftIndex2 : BONE_INDEX.RightIndex2;
      const ha = isLeft ? BONE_INDEX.LeftHand : BONE_INDEX.RightHand;
      const base = smoothstep(0.938, 0.96, y) * 0.25;
      const dist = 1 - smoothstep(0.906, 0.928, y);
      i0 = ha;
      i1 = f1;
      i2 = f2;
      w0 = base;
      w1 = Math.max(0, 1 - base - dist);
      w2 = dist;
      break;
    }

    case 'middle': {
      const f1 = isLeft ? BONE_INDEX.LeftMiddle1 : BONE_INDEX.RightMiddle1;
      const f2 = isLeft ? BONE_INDEX.LeftMiddle2 : BONE_INDEX.RightMiddle2;
      const ha = isLeft ? BONE_INDEX.LeftHand : BONE_INDEX.RightHand;
      const base = smoothstep(0.936, 0.958, y) * 0.25;
      const dist = 1 - smoothstep(0.900, 0.924, y);
      i0 = ha;
      i1 = f1;
      i2 = f2;
      w0 = base;
      w1 = Math.max(0, 1 - base - dist);
      w2 = dist;
      break;
    }

    case 'ring': {
      const f1 = isLeft ? BONE_INDEX.LeftRing1 : BONE_INDEX.RightRing1;
      const f2 = isLeft ? BONE_INDEX.LeftRing2 : BONE_INDEX.RightRing2;
      const ha = isLeft ? BONE_INDEX.LeftHand : BONE_INDEX.RightHand;
      const base = smoothstep(0.936, 0.958, y) * 0.25;
      const dist = 1 - smoothstep(0.904, 0.926, y);
      i0 = ha;
      i1 = f1;
      i2 = f2;
      w0 = base;
      w1 = Math.max(0, 1 - base - dist);
      w2 = dist;
      break;
    }

    case 'pinky': {
      const f1 = isLeft ? BONE_INDEX.LeftPinky1 : BONE_INDEX.RightPinky1;
      const f2 = isLeft ? BONE_INDEX.LeftPinky2 : BONE_INDEX.RightPinky2;
      const ha = isLeft ? BONE_INDEX.LeftHand : BONE_INDEX.RightHand;
      const base = smoothstep(0.938, 0.96, y) * 0.28;
      const dist = 1 - smoothstep(0.910, 0.930, y);
      i0 = ha;
      i1 = f1;
      i2 = f2;
      w0 = base;
      w1 = Math.max(0, 1 - base - dist);
      w2 = dist;
      break;
    }

    case 'leg': {
      const up = isLeft ? BONE_INDEX.LeftUpLeg : BONE_INDEX.RightUpLeg;
      const lo = isLeft ? BONE_INDEX.LeftLeg : BONE_INDEX.RightLeg;
      const an = isLeft ? BONE_INDEX.LeftAnkle : BONE_INDEX.RightAnkle;

      // Knee joint y=0.385 -> smooth blend [0.335..0.435]
      // Ankle joint y=0.065 -> smooth blend [0.045..0.115]
      const wLow = 1 - smoothstep(0.335, 0.435, y);
      const wAnk = 1 - smoothstep(0.04, 0.115, y);
      const effLow = Math.max(0, wLow - wAnk);
      const effUp = Math.max(0, 1 - effLow - wAnk);

      i0 = up;
      i1 = lo;
      i2 = an;
      w0 = effUp;
      w1 = effLow;
      w2 = wAnk;
      break;
    }

    case 'boot': {
      const an = isLeft ? BONE_INDEX.LeftAnkle : BONE_INDEX.RightAnkle;
      const ft = isLeft ? BONE_INDEX.LeftFoot : BONE_INDEX.RightFoot;
      const tb = isLeft ? BONE_INDEX.LeftToeBase : BONE_INDEX.RightToeBase;
      const tt = isLeft ? BONE_INDEX.LeftToeTip : BONE_INDEX.RightToeTip;

      const wTip = smoothstep(0.118, 0.165, z);
      const wToe = Math.max(0, smoothstep(0.068, 0.122, z) - wTip);
      const wAnkle = smoothstep(0.036, 0.068, y) * (1 - wToe - wTip) * 0.45;
      const wFoot = Math.max(0, 1 - wTip - wToe - wAnkle);

      i0 = an;
      i1 = ft;
      i2 = tb;
      i3 = tt;
      w0 = wAnkle;
      w1 = wFoot;
      w2 = wToe;
      w3 = wTip;
      break;
    }
  }

  // Strictly normalize weights to sum to 1.0 (avoid WebGL drift / zero weights)
  const sum = w0 + w1 + w2 + w3;
  if (sum <= 1e-6) {
    return { idx: [i0, 0, 0, 0], w: [1, 0, 0, 0] };
  }
  const inv = 1 / sum;
  return {
    idx: [i0, i1, i2, i3],
    w: [w0 * inv, w1 * inv, w2 * inv, w3 * inv],
  };
}

/**
 * Merges multiple sub-geometries (in bind-pose model space) into a single
 * GPU/CPU-skinnable BufferGeometry with position, normal, uv, skinIndex, skinWeight.
 */
export function buildSkinnedMergedGeometry(parts: SkinnedPartInput[]): THREE.BufferGeometry {
  let totalVerts = 0;
  const prepared: Array<{
    geo: THREE.BufferGeometry;
    region: SkinRegion;
    side: -1 | 0 | 1;
  }> = [];

  for (const part of parts) {
    const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    g.applyMatrix4(part.matrix);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    totalVerts += g.getAttribute('position').count;
    prepared.push({ geo: g, region: part.region, side: part.side ?? 0 });
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const skinIndices = new Uint16Array(totalVerts * 4);
  const skinWeights = new Float32Array(totalVerts * 4);

  let cursor = 0;
  for (const item of prepared) {
    const posAttr = item.geo.getAttribute('position');
    const normAttr = item.geo.getAttribute('normal');
    const uvAttr = item.geo.getAttribute('uv');
    const count = posAttr.count;

    for (let v = 0; v < count; v++) {
      const dst = cursor + v;
      const x = posAttr.getX(v);
      const y = posAttr.getY(v);
      const z = posAttr.getZ(v);
      positions[dst * 3] = x;
      positions[dst * 3 + 1] = y;
      positions[dst * 3 + 2] = z;

      normals[dst * 3] = normAttr.getX(v);
      normals[dst * 3 + 1] = normAttr.getY(v);
      normals[dst * 3 + 2] = normAttr.getZ(v);

      if (uvAttr) {
        uvs[dst * 2] = uvAttr.getX(v);
        uvs[dst * 2 + 1] = uvAttr.getY(v);
      }

      const sw = assignVertexSkin(x, y, z, item.region, item.side);
      skinIndices[dst * 4] = sw.idx[0];
      skinIndices[dst * 4 + 1] = sw.idx[1];
      skinIndices[dst * 4 + 2] = sw.idx[2];
      skinIndices[dst * 4 + 3] = sw.idx[3];
      skinWeights[dst * 4] = sw.w[0];
      skinWeights[dst * 4 + 1] = sw.w[1];
      skinWeights[dst * 4 + 2] = sw.w[2];
      skinWeights[dst * 4 + 3] = sw.w[3];
    }

    cursor += count;
    item.geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  merged.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  merged.computeBoundingSphere();
  return merged;
}

/* -------------------------------------------------------------------------- */
/*  Analytical Two-Bone Inverse Kinematics (IK) with Anatomical Constraints   */
/* -------------------------------------------------------------------------- */

export interface LegIkResult {
  hipRotX: number;
  hipRotZ: number;
  kneeRotX: number;
  ankleRotX: number;
  clampedReach: number;
}

/**
 * Analytical 2-bone leg IK in hip-local coordinates (thigh & shin along -Y,
 * knee strictly bends backward toward -Z so kneeRotX >= 0).
 */
export function solveTwoBoneLegIK(
  tx: number,
  ty: number,
  tz: number,
  thighLen = THIGH_LENGTH,
  shinLen = SHIN_LENGTH,
  desiredGroundPitch = 0,
): LegIkResult {
  const minReach = Math.abs(thighLen - shinLen) + 0.03;
  const maxReach = thighLen + shinLen - 0.008;
  const rawDist = Math.hypot(tx, ty, tz) || 0.001;
  const d = Math.max(minReach, Math.min(maxReach, rawDist));

  const dirX = tx / rawDist;
  const dirY = ty / rawDist;
  const dirZ = tz / rawDist;

  const cosKnee = Math.max(-1, Math.min(1, (thighLen * thighLen + shinLen * shinLen - d * d) / (2 * thighLen * shinLen)));
  const kneeRotX = Math.max(0.02, Math.min(2.38, Math.PI - Math.acos(cosKnee)));

  const cosHipOff = Math.max(-1, Math.min(1, (thighLen * thighLen + d * d - shinLen * shinLen) / (2 * thighLen * d)));
  const hipOffset = Math.acos(cosHipOff);

  const basePitch = Math.atan2(-dirZ, -dirY);
  const hipRotX = Math.max(-2.15, Math.min(1.15, basePitch - hipOffset));
  const hipRotZ = Math.max(-0.85, Math.min(0.85, Math.asin(Math.max(-0.78, Math.min(0.78, dirX)))));

  const rawAnkleX = -(hipRotX + kneeRotX) + desiredGroundPitch;
  const ankleRotX = Math.max(-1.05, Math.min(1.05, rawAnkleX));

  return { hipRotX, hipRotZ, kneeRotX, ankleRotX, clampedReach: d };
}

/**
 * Analytical 2-bone arm IK helper (forearm elbow bends strictly forward <= 0).
 */
export function solveTwoBoneArmIK(
  tx: number,
  ty: number,
  tz: number,
  upperLen = 0.19,
  foreLen = 0.22,
): { shX: number; shZ: number; elbowX: number } {
  const minReach = Math.abs(upperLen - foreLen) + 0.02;
  const maxReach = upperLen + foreLen - 0.005;
  const rawDist = Math.hypot(tx, ty, tz) || 0.001;
  const d = Math.max(minReach, Math.min(maxReach, rawDist));

  const dirX = tx / rawDist;
  const dirY = ty / rawDist;
  const dirZ = tz / rawDist;

  const cosElbow = Math.max(-1, Math.min(1, (upperLen * upperLen + foreLen * foreLen - d * d) / (2 * upperLen * foreLen)));
  const elbowBend = Math.max(0.05, Math.min(2.35, Math.PI - Math.acos(cosElbow)));
  const elbowX = -elbowBend;

  const cosOff = Math.max(-1, Math.min(1, (upperLen * upperLen + d * d - foreLen * foreLen) / (2 * upperLen * d)));
  const shOff = Math.acos(cosOff);

  const basePitch = Math.atan2(-dirZ, -dirY);
  const shX = Math.max(-2.95, Math.min(1.2, basePitch + shOff));
  const shZ = Math.max(-1.6, Math.min(1.6, Math.asin(Math.max(-0.92, Math.min(0.92, dirX)))));

  return { shX, shZ, elbowX };
}

/* -------------------------------------------------------------------------- */
/*  Smooth Skeletal Pose Representation & Animation Blending Engine           */
/* -------------------------------------------------------------------------- */

interface EulerVec {
  x: number;
  y: number;
  z: number;
}

export interface SkeletonPose {
  hipPos: EulerVec;
  rot: Record<BoneName, EulerVec>;
}

function createZeroPose(): SkeletonPose {
  const rot = {} as Record<BoneName, EulerVec>;
  for (const name of BONE_NAMES) {
    rot[name] = { x: 0, y: 0, z: 0 };
  }
  return { hipPos: { x: 0, y: HIP_REST_Y, z: 0 }, rot };
}

export interface PlayerAnimPoseState {
  current: SkeletonPose;
  target: SkeletonPose;
  initialized: boolean;
  prevFacing: number | null;
  smoothTurnRate: number;
  prevSpeed: number | null;
  smoothAccel: number;
  lastKickTimer: number;
  activeKickLeg: -1 | 1; // -1 = left, +1 = right
  activeKickKind: KickKind;
  fallSide: -1 | 1;
  idlePhase: number;
  preferredFoot: -1 | 1;
}

export function createAnimPoseState(seed = 0, preferredFoot: 'left' | 'right' = seed % 4 === 0 ? 'left' : 'right'): PlayerAnimPoseState {
  const prefSign: -1 | 1 = preferredFoot === 'left' ? -1 : 1;
  return {
    current: createZeroPose(),
    target: createZeroPose(),
    initialized: false,
    prevFacing: null,
    smoothTurnRate: 0,
    prevSpeed: null,
    smoothAccel: 0,
    lastKickTimer: 0,
    activeKickLeg: prefSign,
    activeKickKind: 'power_shot',
    fallSide: seed % 2 === 0 ? 1 : -1,
    idlePhase: (seed * 1.37) % (Math.PI * 2),
    preferredFoot: prefSign,
  };
}

export interface SkeletalAnimInput {
  speed: number;
  stridePhase: number;
  kickTimer: number;
  tackleTimer: number;
  diveTimer: number;
  diveDir: number;
  dt?: number;
  facing?: number;
  /** Optional ball position relative to player root (local +X right, +Y up, +Z forward) */
  ballLocal?: { x: number; y: number; z: number } | null;
  ballSpeed?: number;
  isPassKick?: boolean;
  kickKind?: KickKind;
  preferredFoot?: 'left' | 'right';
  receiveTimer?: number;
  shielding?: boolean;
  animState?: PlayerAnimState;
  celebrateStyle?: CelebrateStyle;
  gkAction?: GkActionType;
  headerTimer?: number;
  volleyTimer?: number;
  fallTimer?: number;
  protestTimer?: number;
  celebrateTimer?: number;
  throwInTimer?: number;
  gkRecoverTimer?: number;
  stamina?: number;
  refereePhase?: RefereePhase;
}

function wrapAngleRad(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function resetPose(pose: SkeletonPose): void {
  pose.hipPos.x = 0;
  pose.hipPos.y = HIP_REST_Y;
  pose.hipPos.z = 0;
  for (let i = 0; i < BONE_NAMES.length; i++) {
    const r = pose.rot[BONE_NAMES[i]];
    r.x = 0;
    r.y = 0;
    r.z = 0;
  }
}

/** Smoothly damps every bone rotation and hip position (zero-allocation blending) */
function blendPoses(current: SkeletonPose, target: SkeletonPose, alpha: number): void {
  current.hipPos.x += (target.hipPos.x - current.hipPos.x) * alpha;
  current.hipPos.y += (target.hipPos.y - current.hipPos.y) * alpha;
  current.hipPos.z += (target.hipPos.z - current.hipPos.z) * alpha;
  for (let i = 0; i < BONE_NAMES.length; i++) {
    const name = BONE_NAMES[i];
    const c = current.rot[name];
    const t = target.rot[name];
    c.x += (t.x - c.x) * alpha;
    c.y += (t.y - c.y) * alpha;
    c.z += (t.z - c.z) * alpha;
  }
}

/** Distributes spine pitch, yaw, and lateral roll smoothly across all 4 spine segments */
function applySpineCurve(pose: SkeletonPose, pitch: number, yaw: number, roll: number): void {
  pose.rot.Spine.x += pitch * 0.24;
  pose.rot.Spine.y += yaw * 0.22;
  pose.rot.Spine.z += roll * 0.26;
  pose.rot.Spine1.x += pitch * 0.28;
  pose.rot.Spine1.y += yaw * 0.26;
  pose.rot.Spine1.z += roll * 0.28;
  pose.rot.Chest.x += pitch * 0.26;
  pose.rot.Chest.y += yaw * 0.28;
  pose.rot.Chest.z += roll * 0.26;
  pose.rot.UpperChest.x += pitch * 0.22;
  pose.rot.UpperChest.y += yaw * 0.24;
  pose.rot.UpperChest.z += roll * 0.20;
}

/**
 * Applies natural wrist angle and articulated 5-finger x 2-phalanx curl/spread.
 * curl: 0 (wide open flat hand) .. 0.38 (relaxed athletic) .. 1.0 (tight fist)
 */
function applyHandPose(
  pose: SkeletonPose,
  side: -1 | 1,
  curl: number,
  spread = 0.08,
  wristX = 0,
  wristZ = 0,
): void {
  const c = clamp(curl, 0, 1.15);
  const f1 = -c * 0.92;
  const f2 = -c * 0.88;
  if (side < 0) {
    pose.rot.LeftWrist.x = wristX;
    pose.rot.LeftWrist.z = wristZ;
    pose.rot.LeftThumb1.x = -c * 0.35;
    pose.rot.LeftThumb1.z = -0.18 + c * 0.55;
    pose.rot.LeftThumb2.x = -c * 0.42;
    pose.rot.LeftIndex1.z = f1 * 0.96;
    pose.rot.LeftIndex1.y = -spread * 1.1;
    pose.rot.LeftIndex2.z = f2 * 0.95;
    pose.rot.LeftMiddle1.z = f1 * 1.02;
    pose.rot.LeftMiddle1.y = -spread * 0.3;
    pose.rot.LeftMiddle2.z = f2 * 1.02;
    pose.rot.LeftRing1.z = f1 * 1.08;
    pose.rot.LeftRing1.y = spread * 0.45;
    pose.rot.LeftRing2.z = f2 * 1.08;
    pose.rot.LeftPinky1.z = f1 * 1.15;
    pose.rot.LeftPinky1.y = spread * 1.15;
    pose.rot.LeftPinky2.z = f2 * 1.15;
  } else {
    pose.rot.RightWrist.x = wristX;
    pose.rot.RightWrist.z = wristZ;
    pose.rot.RightThumb1.x = -c * 0.35;
    pose.rot.RightThumb1.z = 0.18 - c * 0.55;
    pose.rot.RightThumb2.x = -c * 0.42;
    pose.rot.RightIndex1.z = -f1 * 0.96;
    pose.rot.RightIndex1.y = spread * 1.1;
    pose.rot.RightIndex2.z = -f2 * 0.95;
    pose.rot.RightMiddle1.z = -f1 * 1.02;
    pose.rot.RightMiddle1.y = spread * 0.3;
    pose.rot.RightMiddle2.z = -f2 * 1.02;
    pose.rot.RightRing1.z = -f1 * 1.08;
    pose.rot.RightRing1.y = -spread * 0.45;
    pose.rot.RightRing2.z = -f2 * 1.08;
    pose.rot.RightPinky1.z = -f1 * 1.15;
    pose.rot.RightPinky1.y = -spread * 1.15;
    pose.rot.RightPinky2.z = -f2 * 1.15;
  }
}

/** Smoothly steers head & neck to track the live ball within anatomical clamps */
function applyBallHeadLook(pose: SkeletonPose, ballLocal: { x: number; y: number; z: number } | null | undefined, weight: number): void {
  if (!ballLocal || weight <= 0) return;
  const dist = Math.hypot(ballLocal.x, ballLocal.z);
  if (dist > 26 || dist < 0.08) return;
  const targetYaw = clamp(Math.atan2(ballLocal.x, ballLocal.z), -0.68, 0.68);
  const eyeY = 1.62;
  const targetPitch = clamp(-Math.atan2(ballLocal.y - eyeY, Math.max(0.5, dist)), -0.34, 0.42);
  pose.rot.Neck.y += targetYaw * 0.42 * weight;
  pose.rot.Head.y += targetYaw * 0.58 * weight;
  pose.rot.Neck.x += targetPitch * 0.38 * weight;
  pose.rot.Head.x += targetPitch * 0.62 * weight;
}

function applyLegIKToPose(
  pose: SkeletonPose,
  side: -1 | 1,
  footOffsetX: number,
  footTargetY: number,
  footOffsetZ: number,
  groundPitch: number,
  toePitch = 0,
  footYaw = 0,
  ankleRoll = 0,
): void {
  const hipWorldY = pose.hipPos.y + LEG_HIP_LOCAL_Y;
  const ik = solveTwoBoneLegIK(
    footOffsetX,
    footTargetY - hipWorldY,
    footOffsetZ,
    THIGH_LENGTH,
    SHIN_LENGTH,
    groundPitch,
  );
  if (side < 0) {
    pose.rot.LeftUpLeg.x = ik.hipRotX;
    pose.rot.LeftUpLeg.z = ik.hipRotZ;
    pose.rot.LeftLeg.x = ik.kneeRotX;
    pose.rot.LeftAnkle.x = ik.ankleRotX;
    pose.rot.LeftAnkle.z = ankleRoll;
    pose.rot.LeftFoot.y = footYaw;
    pose.rot.LeftToeBase.x = toePitch;
    pose.rot.LeftToeTip.x = toePitch * 0.45;
  } else {
    pose.rot.RightUpLeg.x = ik.hipRotX;
    pose.rot.RightUpLeg.z = ik.hipRotZ;
    pose.rot.RightLeg.x = ik.kneeRotX;
    pose.rot.RightAnkle.x = ik.ankleRotX;
    pose.rot.RightAnkle.z = ankleRoll;
    pose.rot.RightFoot.y = footYaw;
    pose.rot.RightToeBase.x = toePitch;
    pose.rot.RightToeTip.x = toePitch * 0.45;
  }
}

/**
 * Computes full-body anatomical target pose with analytical IK, inertia,
 * dominant-foot support, finger articulation, ball-tracking head, and smooth
 * damping into `state.current`. Pure math — safe for Node unit tests!
 */
export function evaluateSkeletalPose(state: PlayerAnimPoseState, inp: SkeletalAnimInput): SkeletonPose {
  const dt = Math.max(0.001, Math.min(0.08, inp.dt ?? 0.016));
  const speed = inp.speed;
  const stridePhase = inp.stridePhase;
  const p = state.target;
  resetPose(p);

  if (inp.preferredFoot) {
    state.preferredFoot = inp.preferredFoot === 'left' ? -1 : 1;
  }

  state.idlePhase += dt * 1.9;

  // Track angular turn velocity for natural banking & sharp cuts
  if (inp.facing !== undefined) {
    if (state.prevFacing !== null) {
      const angDelta = wrapAngleRad(inp.facing - state.prevFacing);
      const rawRate = clamp(angDelta / dt, -8.5, 8.5);
      state.smoothTurnRate += (rawRate - state.smoothTurnRate) * (1 - Math.exp(-10 * dt));
    }
    state.prevFacing = inp.facing;
  } else {
    state.smoothTurnRate *= Math.exp(-8 * dt);
  }

  // Track longitudinal acceleration / braking for inertia lean & knee flexion
  if (state.prevSpeed !== null) {
    const rawAccel = clamp((speed - state.prevSpeed) / dt, -14, 14);
    state.smoothAccel += (rawAccel - state.smoothAccel) * (1 - Math.exp(-9 * dt));
  }
  state.prevSpeed = speed;

  // Detect fresh kick start -> respect ball side strongly, otherwise use dominant preferred foot!
  if (inp.kickTimer > state.lastKickTimer + 0.05) {
    if (inp.ballLocal && Math.abs(inp.ballLocal.x) > 0.14) {
      state.activeKickLeg = inp.ballLocal.x < 0 ? -1 : 1;
    } else {
      state.activeKickLeg = state.preferredFoot;
    }
    if (inp.kickKind) {
      state.activeKickKind = inp.kickKind;
    } else if (inp.isPassKick || ((inp.ballSpeed ?? 99) < 16 && inp.kickTimer < 0.34)) {
      state.activeKickKind = 'short_pass';
    } else {
      state.activeKickKind = 'power_shot';
    }
  }
  state.lastKickTimer = inp.kickTimer;

  let blendRate = 12;

  // ---- 1. REFEREE GESTURES ----
  if (inp.refereePhase === 'whistle') {
    blendRate = 15;
    p.hipPos.y = HIP_REST_Y - 0.02;
    applySpineCurve(p, 0.1, 0, 0);
    p.rot.Neck.x = -0.05;
    p.rot.LeftUpperArm.x = -1.42;
    p.rot.LeftUpperArm.z = -0.35;
    p.rot.LeftForeArm.x = -1.45;
    p.rot.RightUpperArm.x = -0.25;
    p.rot.RightForeArm.x = -0.45;
    applyHandPose(p, -1, 0.85, 0.02, -0.2);
    applyHandPose(p, 1, 0.32, 0.08);
    applyLegIKToPose(p, -1, -0.03, FOOT_SOLE_OFFSET, 0.03, 0);
    applyLegIKToPose(p, 1, 0.03, FOOT_SOLE_OFFSET, -0.03, 0);
    finishBlend(state, blendRate, dt);
    return state.current;
  }
  if (inp.refereePhase === 'point_spot') {
    blendRate = 14;
    applySpineCurve(p, 0.05, -0.18, 0);
    p.rot.RightUpperArm.x = -1.52;
    p.rot.RightForeArm.x = -0.08;
    p.rot.LeftUpperArm.z = -0.22;
    p.rot.LeftForeArm.x = -0.35;
    applyHandPose(p, -1, 0.35, 0.08);
    applyHandPose(p, 1, 0.04, 0.16, 0.15);
    applyLegIKToPose(p, -1, -0.04, FOOT_SOLE_OFFSET, 0.05, 0);
    applyLegIKToPose(p, 1, 0.04, FOOT_SOLE_OFFSET, -0.04, 0);
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  // ---- 2. GOALKEEPER DIVES, SAVES, SCOOP, PARRY, PUNCH, THROW, PUNT ----
  if (inp.diveTimer > 0) {
    blendRate = 19;
    const act = inp.gkAction ?? 'dive_side';
    const dSign = inp.diveDir >= 0 ? 1 : -1;
    if (act === 'dive_high') {
      p.hipPos.y = HIP_REST_Y + 0.54;
      p.hipPos.z = 0.05;
      p.rot.Hips.z = dSign * -0.96;
      applySpineCurve(p, 0.04, -dSign * 0.1, dSign * -0.24);
      p.rot.Neck.z = dSign * 0.34;
      p.rot.Head.z = dSign * 0.26;
      p.rot.LeftShoulder.z = -0.18;
      p.rot.RightShoulder.z = 0.18;
      p.rot.LeftUpperArm.x = -2.76;
      p.rot.RightUpperArm.x = -2.76;
      p.rot.LeftUpperArm.z = -0.2;
      p.rot.RightUpperArm.z = 0.2;
      p.rot.LeftForeArm.x = -0.14;
      p.rot.RightForeArm.x = -0.14;
      applyHandPose(p, -1, 0.04, 0.26); // spread gloves reaching top corner
      applyHandPose(p, 1, 0.04, 0.26);
      p.rot.LeftUpLeg.x = -0.22;
      p.rot.LeftLeg.x = 0.45;
      p.rot.LeftAnkle.x = 0.25;
      p.rot.RightUpLeg.x = 0.14;
      p.rot.RightLeg.x = 0.65;
      p.rot.RightAnkle.x = 0.22;
    } else if (act === 'save_low' || act === 'scoop') {
      p.hipPos.y = HIP_REST_Y - 0.36;
      p.rot.Hips.z = dSign * -1.32;
      p.rot.Hips.x = 0.14;
      applySpineCurve(p, 0.18, dSign * 0.12, dSign * -0.12);
      p.rot.LeftUpperArm.x = -2.18;
      p.rot.RightUpperArm.x = -2.18;
      p.rot.LeftForeArm.x = -0.28;
      p.rot.RightForeArm.x = -0.28;
      applyHandPose(p, -1, act === 'scoop' ? 0.48 : 0.05, 0.22);
      applyHandPose(p, 1, act === 'scoop' ? 0.48 : 0.05, 0.22);
      p.rot.LeftUpLeg.x = -0.34;
      p.rot.LeftLeg.x = 0.74;
      p.rot.RightUpLeg.x = 0.08;
      p.rot.RightLeg.x = 0.56;
    } else if (act === 'parry' || act === 'punch') {
      p.hipPos.y = HIP_REST_Y + 0.22;
      p.rot.Hips.z = dSign * -1.16;
      applySpineCurve(p, 0.08, -dSign * 0.16, dSign * -0.14);
      p.rot.Head.z = dSign * 0.38;
      const punchCurl = act === 'punch' ? 1.0 : 0.06;
      p.rot.LeftUpperArm.x = -2.48;
      p.rot.RightUpperArm.x = -2.48;
      p.rot.LeftForeArm.x = -0.16;
      p.rot.RightForeArm.x = -0.16;
      applyHandPose(p, -1, punchCurl, 0.14);
      applyHandPose(p, 1, punchCurl, 0.14);
      p.rot.LeftUpLeg.x = -0.18;
      p.rot.LeftLeg.x = 0.48;
      p.rot.RightUpLeg.x = 0.16;
      p.rot.RightLeg.x = 0.36;
    } else {
      // Athletic horizontal mid-height side dive
      p.hipPos.y = HIP_REST_Y + 0.18;
      p.rot.Hips.z = dSign * -1.24;
      p.rot.Hips.x = 0.08;
      applySpineCurve(p, 0.06, -dSign * 0.08, dSign * -0.16);
      p.rot.Head.z = dSign * 0.42;
      p.rot.LeftUpperArm.x = -2.44;
      p.rot.RightUpperArm.x = -2.44;
      p.rot.LeftUpperArm.z = -0.18;
      p.rot.RightUpperArm.z = 0.18;
      p.rot.LeftForeArm.x = -0.2;
      p.rot.RightForeArm.x = -0.2;
      applyHandPose(p, -1, 0.05, 0.24);
      applyHandPose(p, 1, 0.05, 0.24);
      p.rot.LeftUpLeg.x = -0.18;
      p.rot.LeftLeg.x = 0.52;
      p.rot.RightUpLeg.x = 0.18;
      p.rot.RightLeg.x = 0.38;
    }
    if (inp.ballLocal && Math.hypot(inp.ballLocal.x, inp.ballLocal.y - 1.0, inp.ballLocal.z) < 2.6) {
      const aimX = clamp(inp.ballLocal.x * 0.18, -0.35, 0.35);
      p.rot.LeftUpperArm.y = aimX;
      p.rot.RightUpperArm.y = aimX;
    }
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  // Goalkeeper ground recovery push-up
  if ((inp.gkRecoverTimer ?? 0) > 0) {
    blendRate = 11;
    const rec = clamp(inp.gkRecoverTimer! / 0.52, 0, 1);
    p.hipPos.y = HIP_REST_Y - 0.28 * rec;
    p.rot.Hips.x = 0.34 * rec;
    applySpineCurve(p, 0.28 * rec, 0, 0);
    p.rot.Head.x = -0.32 * rec;
    p.rot.LeftUpperArm.x = -1.08 * rec;
    p.rot.RightUpperArm.x = -1.08 * rec;
    p.rot.LeftForeArm.x = -0.52 * rec;
    p.rot.RightForeArm.x = -0.52 * rec;
    applyHandPose(p, -1, 0.12, 0.18, -0.55 * rec);
    applyHandPose(p, 1, 0.12, 0.18, -0.55 * rec);
    applyLegIKToPose(p, -1, -0.05, FOOT_SOLE_OFFSET, -0.08 * rec, 0.12 * rec);
    applyLegIKToPose(p, 1, 0.05, FOOT_SOLE_OFFSET, 0.14 * rec, -0.08 * rec);
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  // Goalkeeper special actions: catch, crouch, stretch, jump, throw, punt
  if (inp.animState === 'gk' && inp.gkAction === 'catch') {
    blendRate = 15;
    p.hipPos.y = HIP_REST_Y - 0.08;
    applySpineCurve(p, 0.22, 0, 0);
    p.rot.Head.x = 0.08;
    p.rot.LeftShoulder.z = 0.09;
    p.rot.RightShoulder.z = -0.09;
    p.rot.LeftUpperArm.x = -1.16;
    p.rot.LeftUpperArm.z = 0.24;
    p.rot.LeftForeArm.x = -0.92;
    p.rot.RightUpperArm.x = -1.16;
    p.rot.RightUpperArm.z = -0.24;
    p.rot.RightForeArm.x = -0.92;
    p.rot.LeftHand.y = 0.34;
    p.rot.RightHand.y = -0.34;
    applyHandPose(p, -1, 0.56, 0.18); // cupped catching hands
    applyHandPose(p, 1, 0.56, 0.18);
    applyLegIKToPose(p, -1, -0.04, FOOT_SOLE_OFFSET, 0.06, 0);
    applyLegIKToPose(p, 1, 0.04, FOOT_SOLE_OFFSET, -0.06, 0);
    finishBlend(state, blendRate, dt);
    return state.current;
  }
  if (inp.animState === 'gk' && (inp.gkAction === 'stretch' || inp.gkAction === 'jump')) {
    blendRate = 17;
    const isJump = inp.gkAction === 'jump';
    p.hipPos.y = HIP_REST_Y + (isJump ? 0.52 : 0.16);
    applySpineCurve(p, -0.06, 0, 0);
    p.rot.Head.x = -0.28;
    p.rot.LeftUpperArm.x = -2.85;
    p.rot.RightUpperArm.x = -2.85;
    p.rot.LeftForeArm.x = -0.14;
    p.rot.RightForeArm.x = -0.14;
    applyHandPose(p, -1, 0.12, 0.22);
    applyHandPose(p, 1, 0.12, 0.22);
    p.rot.LeftUpLeg.x = isJump ? -0.38 : 0.05;
    p.rot.LeftLeg.x = isJump ? 0.92 : 0.08;
    p.rot.RightUpLeg.x = isJump ? 0.12 : 0.05;
    p.rot.RightLeg.x = isJump ? 0.58 : 0.08;
    finishBlend(state, blendRate, dt);
    return state.current;
  }
  if (inp.animState === 'gk' && inp.gkAction === 'crouch') {
    blendRate = 14;
    p.hipPos.y = HIP_REST_Y - 0.24;
    applySpineCurve(p, 0.34, 0, 0);
    p.rot.Head.x = -0.26;
    p.rot.LeftUpperArm.x = -0.68;
    p.rot.LeftUpperArm.z = -0.36;
    p.rot.LeftForeArm.x = -0.65;
    p.rot.RightUpperArm.x = -0.68;
    p.rot.RightUpperArm.z = 0.36;
    p.rot.RightForeArm.x = -0.65;
    applyHandPose(p, -1, 0.18, 0.22);
    applyHandPose(p, 1, 0.18, 0.22);
    applyLegIKToPose(p, -1, -0.12, FOOT_SOLE_OFFSET, 0.05, 0);
    applyLegIKToPose(p, 1, 0.12, FOOT_SOLE_OFFSET, -0.05, 0);
    finishBlend(state, blendRate, dt);
    return state.current;
  }
  if (inp.animState === 'gk' && inp.gkAction === 'throw') {
    blendRate = 16;
    const ph = Math.sin(stridePhase * 2.2);
    applySpineCurve(p, 0.12, -0.32 * ph, 0.1);
    p.rot.RightUpperArm.x = -2.25 + ph * 0.65;
    p.rot.RightUpperArm.z = 0.32;
    p.rot.RightForeArm.x = -0.42;
    p.rot.LeftUpperArm.x = -0.62;
    p.rot.LeftUpperArm.z = -0.42;
    p.rot.LeftForeArm.x = -0.78;
    applyHandPose(p, 1, 0.28, 0.18);
    applyHandPose(p, -1, 0.42, 0.1);
    applyLegIKToPose(p, -1, -0.04, FOOT_SOLE_OFFSET, 0.16, 0);
    applyLegIKToPose(p, 1, 0.04, FOOT_SOLE_OFFSET, -0.14, 0.12);
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  // ---- 3. SLIDE TACKLE ----
  if (inp.tackleTimer > 0) {
    blendRate = 18;
    const tk = clamp(inp.tackleTimer / 0.24, 0, 1);
    const leg = state.preferredFoot;
    p.hipPos.y = HIP_REST_Y - 0.44 * tk;
    p.rot.Hips.x = -0.92 * tk;
    applySpineCurve(p, -0.18 * tk, -leg * 0.28 * tk, 0);
    p.rot.Head.x = 0.65 * tk;
    if (leg > 0) {
      p.rot.RightUpLeg.x = -0.45 * tk;
      p.rot.RightLeg.x = 0.16 * tk;
      p.rot.RightAnkle.x = 0.18 * tk;
      p.rot.LeftUpLeg.x = 0.28 * tk;
      p.rot.LeftLeg.x = 1.65 * tk;
      p.rot.LeftAnkle.x = 0.22 * tk;
      p.rot.LeftUpperArm.x = 0.62 * tk;
      p.rot.LeftUpperArm.z = -0.48 * tk;
      p.rot.LeftForeArm.x = -0.25 * tk;
      p.rot.RightUpperArm.x = -0.45 * tk;
      p.rot.RightUpperArm.z = 0.58 * tk;
      p.rot.RightForeArm.x = -0.75 * tk;
    } else {
      p.rot.LeftUpLeg.x = -0.45 * tk;
      p.rot.LeftLeg.x = 0.16 * tk;
      p.rot.LeftAnkle.x = 0.18 * tk;
      p.rot.RightUpLeg.x = 0.28 * tk;
      p.rot.RightLeg.x = 1.65 * tk;
      p.rot.RightAnkle.x = 0.22 * tk;
      p.rot.RightUpperArm.x = 0.62 * tk;
      p.rot.RightUpperArm.z = 0.48 * tk;
      p.rot.RightForeArm.x = -0.25 * tk;
      p.rot.LeftUpperArm.x = -0.45 * tk;
      p.rot.LeftUpperArm.z = -0.58 * tk;
      p.rot.LeftForeArm.x = -0.75 * tk;
    }
    applyHandPose(p, -1, 0.22, 0.18);
    applyHandPose(p, 1, 0.22, 0.18);
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  // ---- 4. FALL & MULTI-PHASE GET-UP ----
  if ((inp.fallTimer ?? 0) > 0) {
    blendRate = 13;
    const ft = inp.fallTimer!;
    const side = state.fallSide;
    // Phase 1 (>0.38s): lying down bracing; Phase 2 (0..0.38s): push-up & knee drive back to feet
    if (ft < 0.38) {
      const up = ft / 0.38;
      p.hipPos.y = HIP_REST_Y - 0.54 * up * up;
      p.rot.Hips.x = -0.45 * up;
      p.rot.Hips.z = side * 0.12 * up;
      applySpineCurve(p, 0.35 * up, -side * 0.12 * up, 0);
      p.rot.Head.x = -0.28 * up;
      p.rot.LeftUpperArm.x = -1.1 * up;
      p.rot.RightUpperArm.x = -1.1 * up;
      p.rot.LeftForeArm.x = -0.58 * up;
      p.rot.RightForeArm.x = -0.58 * up;
      applyHandPose(p, -1, 0.08, 0.2, -0.55 * up);
      applyHandPose(p, 1, 0.08, 0.2, -0.55 * up);
      p.rot.LeftUpLeg.x = -0.92 * up;
      p.rot.LeftLeg.x = 1.45 * up;
      p.rot.RightUpLeg.x = -0.28 * up;
      p.rot.RightLeg.x = 0.85 * up;
    } else {
      const fallRoll = side * 0.22;
      p.hipPos.y = HIP_REST_Y - 0.54;
      p.rot.Hips.x = -1.28;
      p.rot.Hips.z = fallRoll;
      applySpineCurve(p, -0.14, -side * 0.22, 0);
      p.rot.Head.x = 0.36;
      p.rot.LeftUpperArm.x = -1.15;
      p.rot.LeftUpperArm.z = -0.45;
      p.rot.LeftForeArm.x = -0.85;
      p.rot.RightUpperArm.x = -0.68;
      p.rot.RightUpperArm.z = 0.52;
      p.rot.RightForeArm.x = -0.72;
      applyHandPose(p, -1, 0.25, 0.18);
      applyHandPose(p, 1, 0.25, 0.18);
      p.rot.LeftUpLeg.x = -0.48;
      p.rot.LeftLeg.x = 1.05;
      p.rot.RightUpLeg.x = -0.22;
      p.rot.RightLeg.x = 0.68;
    }
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  // ---- 5. FULL CHOREOGRAPHED GOAL CELEBRATIONS ----
  if ((inp.celebrateTimer ?? 0) > 0) {
    blendRate = 12;
    const st = inp.celebrateStyle ?? 'arms_up';
    const b = Math.sin(stridePhase * 1.45);
    const ab = Math.abs(b);
    if (st === 'slide') {
      p.hipPos.y = HIP_REST_Y - 0.34 + ab * 0.03;
      p.rot.Hips.x = -0.32;
      applySpineCurve(p, -0.28, 0, b * 0.05);
      p.rot.Head.x = -0.22;
      p.rot.LeftShoulder.z = -0.14;
      p.rot.RightShoulder.z = 0.14;
      p.rot.LeftUpperArm.x = -2.28;
      p.rot.LeftUpperArm.z = -0.62;
      p.rot.LeftForeArm.x = -0.38;
      p.rot.RightUpperArm.x = -2.28;
      p.rot.RightUpperArm.z = 0.62;
      p.rot.RightForeArm.x = -0.38;
      applyHandPose(p, -1, 1.0, 0.02); // clenched fists sliding
      applyHandPose(p, 1, 1.0, 0.02);
      p.rot.LeftUpLeg.x = 0.25;
      p.rot.LeftLeg.x = 1.72;
      p.rot.LeftAnkle.x = 0.28;
      p.rot.RightUpLeg.x = 0.25;
      p.rot.RightLeg.x = 1.72;
      p.rot.RightAnkle.x = 0.28;
    } else if (st === 'fist') {
      p.hipPos.y = HIP_REST_Y + ab * 0.16;
      applySpineCurve(p, -0.06, -0.24 * b, b * 0.08);
      p.rot.RightUpperArm.x = -2.48 + b * 0.52;
      p.rot.RightForeArm.x = -0.82 - b * 0.42;
      p.rot.LeftUpperArm.x = -0.58;
      p.rot.LeftForeArm.x = -0.92;
      applyHandPose(p, -1, 1.0, 0.02);
      applyHandPose(p, 1, 1.0, 0.02);
      p.rot.LeftUpLeg.x = b * 0.32;
      p.rot.LeftLeg.x = Math.max(0.08, -b * 0.48 + 0.22);
      p.rot.RightUpLeg.x = -b * 0.32;
      p.rot.RightLeg.x = Math.max(0.08, b * 0.48 + 0.22);
    } else if (st === 'group') {
      p.hipPos.y = HIP_REST_Y + ab * 0.13;
      applySpineCurve(p, 0.04, b * 0.08, b * 0.1);
      p.rot.LeftUpperArm.x = -0.68;
      p.rot.LeftUpperArm.z = -1.1;
      p.rot.LeftForeArm.x = -0.38;
      p.rot.RightUpperArm.x = -0.68;
      p.rot.RightUpperArm.z = 1.1;
      p.rot.RightForeArm.x = -0.38;
      applyHandPose(p, -1, 0.28, 0.14);
      applyHandPose(p, 1, 0.28, 0.14);
      p.rot.LeftUpLeg.x = b * 0.24;
      p.rot.LeftLeg.x = 0.28;
      p.rot.RightUpLeg.x = -b * 0.24;
      p.rot.RightLeg.x = 0.28;
    } else if (st === 'crowd_run') {
      p.hipPos.y = HIP_REST_Y + ab * 0.12;
      applySpineCurve(p, 0.18, b * 0.1, b * 0.06);
      p.rot.Head.x = -0.18;
      p.rot.LeftUpperArm.x = -1.88 + b * 0.44;
      p.rot.LeftUpperArm.z = -0.84;
      p.rot.LeftForeArm.x = -0.28;
      p.rot.RightUpperArm.x = -1.88 - b * 0.44;
      p.rot.RightUpperArm.z = 0.84;
      p.rot.RightForeArm.x = -0.28;
      applyHandPose(p, -1, 0.06, 0.22); // open waving hands to crowd
      applyHandPose(p, 1, 0.06, 0.22);
      p.rot.LeftUpLeg.x = b * 0.64;
      p.rot.LeftLeg.x = Math.max(0.15, -b * 0.56 + 0.35);
      p.rot.RightUpLeg.x = -b * 0.64;
      p.rot.RightLeg.x = Math.max(0.15, b * 0.56 + 0.35);
    } else if (st === 'individual') {
      p.hipPos.y = HIP_REST_Y + Math.sin(stridePhase * 0.7) * 0.028;
      applySpineCurve(p, -0.14, Math.sin(stridePhase * 0.6) * 0.2, 0);
      p.rot.Head.x = -0.09;
      p.rot.LeftUpperArm.x = -1.12;
      p.rot.LeftUpperArm.z = 0.42;
      p.rot.LeftForeArm.x = -1.35;
      p.rot.RightUpperArm.x = -1.04;
      p.rot.RightUpperArm.z = -0.45;
      p.rot.RightForeArm.x = -1.42;
      applyHandPose(p, -1, 0.62, 0.05);
      applyHandPose(p, 1, 0.62, 0.05);
      applyLegIKToPose(p, -1, -0.06, FOOT_SOLE_OFFSET, 0.08, 0);
      applyLegIKToPose(p, 1, 0.06, FOOT_SOLE_OFFSET, -0.06, 0);
    } else {
      // Triumphant arms-up leap run
      p.hipPos.y = HIP_REST_Y + ab * 0.2;
      applySpineCurve(p, -0.1, b * 0.08, 0);
      p.rot.Head.x = -0.18;
      p.rot.LeftUpperArm.x = -2.74;
      p.rot.LeftUpperArm.z = -0.38;
      p.rot.LeftForeArm.x = -0.22;
      p.rot.RightUpperArm.x = -2.74;
      p.rot.RightUpperArm.z = 0.38;
      p.rot.RightForeArm.x = -0.22;
      applyHandPose(p, -1, 0.14, 0.22);
      applyHandPose(p, 1, 0.14, 0.22);
      p.rot.LeftUpLeg.x = b * 0.3;
      p.rot.LeftLeg.x = Math.max(0.12, 0.36 + b * 0.2);
      p.rot.RightUpLeg.x = -b * 0.3;
      p.rot.RightLeg.x = Math.max(0.12, 0.36 - b * 0.2);
    }
    // Expressive jaw shout during goal celebration
    p.rot.Jaw.x = 0.22 + ab * 0.14;
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  // ---- 6. PROTEST ----
  if ((inp.protestTimer ?? 0) > 0) {
    blendRate = 12;
    const w = Math.sin(stridePhase * 2.2);
    p.rot.Hips.y = w * 0.14;
    applySpineCurve(p, 0.04, w * 0.14, 0);
    p.rot.Head.y = -w * 0.2;
    p.rot.LeftUpperArm.x = -1.25 + w * 0.18;
    p.rot.LeftUpperArm.z = -0.45;
    p.rot.LeftForeArm.x = -0.65;
    p.rot.RightUpperArm.x = -1.25 - w * 0.18;
    p.rot.RightUpperArm.z = 0.45;
    p.rot.RightForeArm.x = -0.65;
    applyHandPose(p, -1, 0.08, 0.22);
    applyHandPose(p, 1, 0.08, 0.22);
    applyLegIKToPose(p, -1, -0.04, FOOT_SOLE_OFFSET, 0.03, 0);
    applyLegIKToPose(p, 1, 0.04, FOOT_SOLE_OFFSET, -0.03, 0);
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  // ---- 7. HEADER / AERIAL DUEL / JUMP ----
  if ((inp.headerTimer ?? 0) > 0 || inp.animState === 'aerial_duel' || inp.animState === 'jump') {
    blendRate = 18;
    const ht = (inp.headerTimer ?? 0) > 0 ? inp.headerTimer! : 0.22;
    const arc = Math.sin(clamp(ht / 0.38, 0, 1) * Math.PI);
    p.hipPos.y = HIP_REST_Y + arc * 0.62;
    const snap = ht < 0.2 ? 0.46 : -0.24;
    applySpineCurve(p, snap, 0, 0);
    p.rot.Neck.x = snap * 0.38;
    p.rot.Head.x = snap * 0.38;
    p.rot.LeftShoulder.z = -0.14;
    p.rot.RightShoulder.z = 0.14;
    p.rot.LeftUpperArm.x = -0.48;
    p.rot.LeftUpperArm.z = -0.82;
    p.rot.LeftForeArm.x = -0.88;
    p.rot.RightUpperArm.x = -0.48;
    p.rot.RightUpperArm.z = 0.82;
    p.rot.RightForeArm.x = -0.88;
    applyHandPose(p, -1, 0.48, 0.12);
    applyHandPose(p, 1, 0.48, 0.12);
    p.rot.LeftUpLeg.x = 0.22;
    p.rot.LeftLeg.x = 0.78;
    p.rot.LeftAnkle.x = 0.26;
    p.rot.RightUpLeg.x = -0.38;
    p.rot.RightLeg.x = 0.96;
    p.rot.RightAnkle.x = 0.24;
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  // ---- 8. ACROBATIC VOLLEY ----
  if ((inp.volleyTimer ?? 0) > 0) {
    blendRate = 18;
    const kickSide = state.activeKickLeg;
    p.hipPos.y = HIP_REST_Y + 0.36;
    p.rot.Hips.z = kickSide * 0.54;
    p.rot.Hips.x = -0.28;
    applySpineCurve(p, -0.16, -kickSide * 0.48, kickSide * -0.12);
    p.rot.Head.y = kickSide * 0.26;
    if (kickSide > 0) {
      p.rot.RightUpLeg.x = -1.44;
      p.rot.RightLeg.x = 0.14;
      p.rot.RightAnkle.x = 0.48;
      p.rot.RightToeBase.x = 0.22;
      p.rot.LeftUpLeg.x = 0.14;
      p.rot.LeftLeg.x = 0.98;
    } else {
      p.rot.LeftUpLeg.x = -1.44;
      p.rot.LeftLeg.x = 0.14;
      p.rot.LeftAnkle.x = 0.48;
      p.rot.LeftToeBase.x = 0.22;
      p.rot.RightUpLeg.x = 0.14;
      p.rot.RightLeg.x = 0.98;
    }
    p.rot.LeftUpperArm.x = -0.78;
    p.rot.LeftUpperArm.z = -0.62;
    p.rot.LeftForeArm.x = -0.65;
    p.rot.RightUpperArm.x = 0.52;
    p.rot.RightUpperArm.z = 0.44;
    p.rot.RightForeArm.x = -0.55;
    applyHandPose(p, -1, 0.32, 0.18);
    applyHandPose(p, 1, 0.32, 0.18);
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  // ---- 9. OVERHEAD THROW-IN ----
  if ((inp.throwInTimer ?? 0) > 0) {
    blendRate = 16;
    const ph = Math.sin(inp.throwInTimer! * 8);
    applySpineCurve(p, ph * 0.44, 0, 0);
    p.rot.LeftUpperArm.x = -2.65 + ph * 0.28;
    p.rot.RightUpperArm.x = -2.65 + ph * 0.28;
    p.rot.LeftForeArm.x = -0.35;
    p.rot.RightForeArm.x = -0.35;
    applyHandPose(p, -1, 0.48, 0.16);
    applyHandPose(p, 1, 0.48, 0.16);
    applyLegIKToPose(p, -1, -0.02, FOOT_SOLE_OFFSET, 0.14, -0.06);
    applyLegIKToPose(p, 1, 0.02, FOOT_SOLE_OFFSET, -0.14, 0.18);
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  // ---- 10. KICK / PASS SUITE (short_pass, long_pass, first_time, power_shot, finesse_shot) ----
  if (inp.kickTimer > 0) {
    blendRate = 22;
    const kind = state.activeKickKind;
    const dur = kind === 'first_time' ? 0.22 : kind === 'short_pass' ? 0.26 : 0.34;
    const norm = clamp(inp.kickTimer / dur, 0, 1);
    const isShort = kind === 'short_pass' || kind === 'first_time';
    const isLong = kind === 'long_pass';
    const isFinesse = kind === 'finesse_shot';
    const isPower = kind === 'power_shot';

    const leg = state.activeKickLeg;
    const plant = -leg as -1 | 1;
    const swing = Math.sin(norm * Math.PI);
    const backswing = norm > 0.62 ? (norm - 0.62) / 0.38 : 0;
    const powerScale = isPower ? 1.12 : isLong ? 0.96 : isFinesse ? 0.88 : kind === 'first_time' ? 0.56 : 0.66;

    // Grounded weight shift onto firm plant foot
    p.hipPos.y = HIP_REST_Y - (isPower ? 0.062 : 0.044) * swing;
    p.rot.Hips.y = -leg * (isFinesse ? 0.34 : 0.26) * swing * powerScale;
    const spinePitch = isLong ? -0.06 : isPower ? 0.18 : 0.1;
    const spineRoll = leg * (isFinesse ? -0.18 : isPower ? -0.16 : -0.09) * swing;
    applySpineCurve(p, spinePitch * swing, leg * 0.38 * swing * powerScale, spineRoll);
    p.rot.Head.x = -0.08 * swing;
    applyBallHeadLook(p, inp.ballLocal, 0.55);

    applyLegIKToPose(p, plant, plant * 0.055, FOOT_SOLE_OFFSET, 0.09 * swing, 0, 0);

    let targetHipX = (backswing * (isPower ? 0.68 : 0.52) - swing * (isShort ? 0.64 : isFinesse ? 1.04 : 1.24)) * powerScale;
    let targetKneeX = isShort ? 0.36 * swing : backswing * (isPower ? 1.28 : 1.08) + (1 - backswing) * 0.16 * swing;
    let targetAnkleX = isShort ? 0.14 : isLong ? 0.22 : 0.42 * swing;
    let targetFootY = (isShort || isFinesse) ? -leg * (isFinesse ? 0.58 : 0.5) * swing : 0;
    let targetAnkleRoll = isFinesse ? leg * 0.22 * swing : 0;

    if (inp.ballLocal && norm < 0.72 && norm > 0.24) {
      const bz = inp.ballLocal.z;
      const by = inp.ballLocal.y;
      const bx = inp.ballLocal.x - leg * LEG_HIP_OFFSET_X;
      if (bz > -0.25 && bz < 1.15 && by >= 0 && by < 0.85 && Math.abs(bx) < 0.78) {
        const ikFoot = solveTwoBoneLegIK(
          bx * 0.45,
          clamp(by, FOOT_SOLE_OFFSET, 0.46) - (p.hipPos.y + LEG_HIP_LOCAL_Y),
          clamp(bz * 0.85, -0.1, 0.48),
          THIGH_LENGTH,
          SHIN_LENGTH,
          isShort ? 0.08 : 0.32,
        );
        targetHipX = targetHipX * 0.45 + ikFoot.hipRotX * 0.55;
        targetKneeX = targetKneeX * 0.45 + ikFoot.kneeRotX * 0.55;
      }
    }

    const fistCurl = isPower ? 0.92 : 0.45;
    if (leg > 0) {
      p.rot.RightUpLeg.x = targetHipX;
      p.rot.RightLeg.x = clamp(targetKneeX, 0.06, 2.18);
      p.rot.RightAnkle.x = targetAnkleX;
      p.rot.RightAnkle.z = targetAnkleRoll;
      p.rot.RightFoot.y = targetFootY;
      p.rot.RightToeBase.x = isPower ? 0.22 * swing : 0;
      p.rot.LeftUpperArm.x = -0.84 * swing * powerScale;
      p.rot.LeftUpperArm.z = -0.36 * swing;
      p.rot.LeftForeArm.x = -0.78 * swing;
      p.rot.RightUpperArm.x = 0.48 * swing * powerScale;
      p.rot.RightUpperArm.z = 0.3 * swing;
      p.rot.RightForeArm.x = -0.52 * swing;
    } else {
      p.rot.LeftUpLeg.x = targetHipX;
      p.rot.LeftLeg.x = clamp(targetKneeX, 0.06, 2.18);
      p.rot.LeftAnkle.x = targetAnkleX;
      p.rot.LeftAnkle.z = targetAnkleRoll;
      p.rot.LeftFoot.y = targetFootY;
      p.rot.LeftToeBase.x = isPower ? 0.22 * swing : 0;
      p.rot.RightUpperArm.x = -0.84 * swing * powerScale;
      p.rot.RightUpperArm.z = 0.36 * swing;
      p.rot.RightForeArm.x = -0.78 * swing;
      p.rot.LeftUpperArm.x = 0.48 * swing * powerScale;
      p.rot.LeftUpperArm.z = -0.3 * swing;
      p.rot.LeftForeArm.x = -0.52 * swing;
    }
    applyHandPose(p, -1, fistCurl, isPower ? 0.04 : 0.14);
    applyHandPose(p, 1, fistCurl, isPower ? 0.04 : 0.14);
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  // ---- 11. RECEIVING / TRAPPING & SHIELDING ----
  if ((inp.receiveTimer ?? 0) > 0 || inp.animState === 'receive') {
    blendRate = 17;
    const rec = clamp((inp.receiveTimer ?? 0.2) / 0.24, 0, 1);
    const trapFoot: -1 | 1 = inp.ballLocal && Math.abs(inp.ballLocal.x) > 0.1 ? (inp.ballLocal.x < 0 ? -1 : 1) : state.preferredFoot;
    p.hipPos.y = HIP_REST_Y - 0.075 * rec;
    applySpineCurve(p, 0.14 * rec, -trapFoot * 0.18 * rec, 0);
    applyBallHeadLook(p, inp.ballLocal, 0.9);
    p.rot.LeftUpperArm.x = -0.28 * rec;
    p.rot.LeftUpperArm.z = -0.44 * rec;
    p.rot.LeftForeArm.x = -0.58 * rec;
    p.rot.RightUpperArm.x = -0.28 * rec;
    p.rot.RightUpperArm.z = 0.44 * rec;
    p.rot.RightForeArm.x = -0.58 * rec;
    applyHandPose(p, -1, 0.24, 0.18);
    applyHandPose(p, 1, 0.24, 0.18);
    applyLegIKToPose(p, -trapFoot as -1 | 1, -trapFoot * 0.06, FOOT_SOLE_OFFSET, -0.05 * rec, 0);
    applyLegIKToPose(p, trapFoot, trapFoot * 0.06, FOOT_SOLE_OFFSET + 0.08 * rec, 0.18 * rec, 0.1, 0, -trapFoot * 0.42 * rec);
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  if (inp.shielding || inp.animState === 'shield') {
    blendRate = 15;
    const side: -1 | 1 = state.preferredFoot;
    p.hipPos.y = HIP_REST_Y - 0.115;
    p.rot.Hips.y = side * -0.42;
    applySpineCurve(p, 0.24, side * 0.36, side * -0.08);
    applyBallHeadLook(p, inp.ballLocal, 0.7);
    // Protective arm-bar extending outward to fend off defender
    p.rot.LeftUpperArm.x = -0.68;
    p.rot.LeftUpperArm.z = -0.62;
    p.rot.LeftForeArm.x = -0.78;
    p.rot.RightUpperArm.x = -0.45;
    p.rot.RightUpperArm.z = 0.56;
    p.rot.RightForeArm.x = -0.88;
    applyHandPose(p, -1, 0.12, 0.22);
    applyHandPose(p, 1, 0.12, 0.22);
    applyLegIKToPose(p, -1, -0.1, FOOT_SOLE_OFFSET, 0.1, 0);
    applyLegIKToPose(p, 1, 0.1, FOOT_SOLE_OFFSET, -0.12, 0);
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  // ---- 12. SET-PIECE WAIT / GOALKEEPER READY & LATERAL SHUFFLE ----
  if (inp.animState === 'set_piece_wait') {
    blendRate = 9;
    const breath = Math.sin(state.idlePhase) * 0.016;
    p.hipPos.y = HIP_REST_Y - 0.025 + breath;
    applySpineCurve(p, 0.08 + breath * 1.4, 0, 0);
    applyBallHeadLook(p, inp.ballLocal, 0.65);
    p.rot.LeftUpperArm.z = -0.18;
    p.rot.RightUpperArm.z = 0.18;
    p.rot.LeftForeArm.x = -0.28;
    p.rot.RightForeArm.x = -0.28;
    applyHandPose(p, -1, 0.38, 0.08);
    applyHandPose(p, 1, 0.38, 0.08);
    applyLegIKToPose(p, -1, -0.025, FOOT_SOLE_OFFSET, 0.02, 0);
    applyLegIKToPose(p, 1, 0.025, FOOT_SOLE_OFFSET, -0.02, 0);
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  if (inp.animState === 'gk' && speed < 3.6) {
    blendRate = 12;
    const isShuffling = speed > 0.55;
    const sh = isShuffling ? Math.sin(stridePhase * 1.4) : 0;
    const bounce = Math.abs(Math.sin(state.idlePhase * 1.85)) * 0.026;
    p.hipPos.y = HIP_REST_Y - (isShuffling ? 0.13 : 0.095) + bounce;
    applySpineCurve(p, isShuffling ? 0.28 : 0.22, 0, sh * 0.05);
    p.rot.Head.x = -0.16;
    applyBallHeadLook(p, inp.ballLocal, 0.85);
    p.rot.LeftUpperArm.x = -0.48;
    p.rot.LeftUpperArm.z = -0.46;
    p.rot.LeftForeArm.x = -0.92;
    p.rot.RightUpperArm.x = -0.48;
    p.rot.RightUpperArm.z = 0.46;
    p.rot.RightForeArm.x = -0.92;
    applyHandPose(p, -1, 0.22, 0.22); // open alert gloves
    applyHandPose(p, 1, 0.22, 0.22);
    applyLegIKToPose(p, -1, -0.09 - Math.max(0, sh) * 0.12, FOOT_SOLE_OFFSET + Math.max(0, sh) * 0.05, 0.02, 0);
    applyLegIKToPose(p, 1, 0.09 + Math.max(0, -sh) * 0.12, FOOT_SOLE_OFFSET + Math.max(0, -sh) * 0.05, 0.02, 0);
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  // ---- 13. LOCOMOTION: IDLE / WALK / JOG / RUN / SPRINT / DRIBBLE / BRAKE / CUT ----
  const isTired = inp.animState === 'tired' || ((inp.stamina ?? 100) < 32 && speed < 5.5);
  const isPressing = inp.animState === 'press';
  const isDribbling = inp.animState === 'dribble';

  if (speed < 0.28) {
    blendRate = 9;
    const b = Math.sin(state.idlePhase);
    const shift = Math.sin(state.idlePhase * 0.45) * 0.016;
    p.hipPos.x = shift;
    p.hipPos.y = HIP_REST_Y - 0.018 + b * 0.009;
    applySpineCurve(p, 0.06 + b * 0.028, 0, shift * 0.9);
    p.rot.Head.y = Math.sin(state.idlePhase * 0.35) * 0.08;
    applyBallHeadLook(p, inp.ballLocal, 0.72);
    p.rot.LeftUpperArm.z = -0.12 - b * 0.018;
    p.rot.LeftForeArm.x = -0.26;
    p.rot.RightUpperArm.z = 0.12 + b * 0.018;
    p.rot.RightForeArm.x = -0.26;
    applyHandPose(p, -1, 0.38, 0.08);
    applyHandPose(p, 1, 0.38, 0.08);
    applyLegIKToPose(p, -1, -0.028 - shift, FOOT_SOLE_OFFSET, 0.02, 0);
    applyLegIKToPose(p, 1, 0.028 - shift, FOOT_SOLE_OFFSET, -0.02, 0);
    finishBlend(state, blendRate, dt);
    return state.current;
  }

  const walkT = clamp(speed / 2.8, 0, 1);
  const sprintT = clamp((speed - 5.2) / 3.8, 0, 1);
  const moveAmp = isPressing ? 1.0 : 0.48 * walkT + 0.52 * sprintT;
  blendRate = 14 + sprintT * 4;

  // Inertia acceleration lean & braking back-lean with deeper knee flexion!
  const isBraking = state.smoothAccel < -2.6;
  const accelLean = clamp(state.smoothAccel * 0.018, -0.14, 0.16);
  const bankAmt = clamp(state.smoothTurnRate * 0.045 * (0.5 + moveAmp * 0.5), -0.3, 0.3);

  const s = Math.sin(stridePhase);
  const c = Math.cos(stridePhase);

  const strideLen = isPressing
    ? 0.30
    : isDribbling
      ? 0.18 + 0.14 * walkT + 0.08 * sprintT
      : isTired
        ? 0.21
        : 0.16 + 0.16 * walkT + 0.15 * sprintT;
  const liftHeight = isPressing
    ? 0.15
    : isTired
      ? 0.09
      : 0.06 + 0.08 * walkT + 0.13 * sprintT;

  const leftSwing = Math.max(0, -c);
  const rightSwing = Math.max(0, c);
  const dribbleBoostL = isDribbling && state.preferredFoot < 0 ? Math.max(0, s) * 0.05 : 0;
  const dribbleBoostR = isDribbling && state.preferredFoot > 0 ? Math.max(0, -s) * 0.05 : 0;

  const leftZ = s * strideLen + (isBraking ? 0.07 : 0) + dribbleBoostL;
  const rightZ = -s * strideLen + (isBraking ? -0.04 : 0) + dribbleBoostR;
  const leftY = FOOT_SOLE_OFFSET + leftSwing * liftHeight;
  const rightY = FOOT_SOLE_OFFSET + rightSwing * liftHeight;

  const leftFootPitch = c > 0 ? Math.max(-0.24, -s * 0.28 * walkT) : 0.28 * leftSwing * (0.5 + sprintT * 0.5);
  const rightFootPitch = c < 0 ? Math.max(-0.24, s * 0.28 * walkT) : 0.28 * rightSwing * (0.5 + sprintT * 0.5);
  const leftToePitch = c > 0 && s < -0.2 ? -0.4 * Math.abs(s) : 0;
  const rightToePitch = c < 0 && s > 0.2 ? -0.4 * Math.abs(s) : 0;

  const baseHipDrop = (isPressing ? 0.105 : isBraking ? 0.115 : isDribbling ? 0.05 : isTired ? 0.045 : 0.024 + sprintT * 0.032);
  const bounce = Math.abs(s) * (0.022 + sprintT * 0.044);
  p.hipPos.y = HIP_REST_Y - baseHipDrop + bounce;

  p.rot.Hips.y = s * (0.08 + sprintT * 0.1);
  p.rot.Hips.z = c * 0.038 + bankAmt * 0.36;

  const baseLean = isPressing
    ? 0.28
    : isTired
      ? 0.24
      : isDribbling
        ? 0.18 + 0.1 * sprintT
        : 0.04 + 0.10 * walkT + 0.16 * sprintT;
  const lean = clamp(baseLean + accelLean, -0.06, 0.42);
  applySpineCurve(p, lean, -s * (0.14 + sprintT * 0.18) + bankAmt * 0.26, bankAmt * 0.96);

  p.rot.Neck.x = -lean * 0.42;
  p.rot.Head.x = -lean * 0.35 + (isDribbling ? 0.14 : 0);
  p.rot.Head.y = clamp(state.smoothTurnRate * 0.068, -0.35, 0.35);
  applyBallHeadLook(p, inp.ballLocal, isDribbling ? 0.85 : 0.48);

  applyLegIKToPose(p, -1, -0.015 - Math.abs(bankAmt) * 0.04, leftY, leftZ, leftFootPitch + (isBraking ? -0.14 : 0), leftToePitch);
  applyLegIKToPose(p, 1, 0.015 + Math.abs(bankAmt) * 0.04, rightY, rightZ, rightFootPitch, rightToePitch);

  // Opposite-phase arm drive with natural clavicle shrug, elbow flexion & finger curl
  const armSwing = isPressing ? 0.52 : isTired ? 0.32 : 0.22 + 0.36 * walkT + 0.46 * sprintT;
  const elbowBase = isPressing ? -0.95 : -0.45 - 0.55 * walkT - 0.44 * sprintT;
  const armOut = isPressing ? 0.46 : isBraking || isDribbling ? 0.24 : 0.12 + Math.abs(bankAmt) * 0.48;

  p.rot.LeftShoulder.z = -Math.max(0, -s) * 0.06 * sprintT;
  p.rot.RightShoulder.z = Math.max(0, s) * 0.06 * sprintT;

  p.rot.LeftUpperArm.x = -s * armSwing - (isPressing ? 0.35 : 0);
  p.rot.LeftUpperArm.z = -armOut;
  p.rot.LeftForeArm.x = elbowBase - Math.max(0, -s) * 0.36 * sprintT;

  p.rot.RightUpperArm.x = s * armSwing - (isPressing ? 0.35 : 0);
  p.rot.RightUpperArm.z = armOut;
  p.rot.RightForeArm.x = elbowBase - Math.max(0, s) * 0.36 * sprintT;

  // Hands shift smoothly from relaxed open palm (walk) to athletic cupped/fisted grip (sprint)
  const handCurl = 0.28 + sprintT * 0.62;
  applyHandPose(p, -1, handCurl, 0.12 - sprintT * 0.08);
  applyHandPose(p, 1, handCurl, 0.12 - sprintT * 0.08);

  // Subtle breathing jaw openness when sprinting at high intensity
  p.rot.Jaw.x = sprintT * 0.1 + (isTired ? 0.14 : 0);

  finishBlend(state, blendRate, dt);
  return state.current;
}

function finishBlend(state: PlayerAnimPoseState, blendRate: number, dt: number): void {
  if (!state.initialized) {
    blendPoses(state.current, state.target, 1.0);
    state.initialized = true;
  } else {
    const alpha = 1 - Math.exp(-blendRate * dt);
    blendPoses(state.current, state.target, alpha);
  }
}

/** Applies the blended skeletal pose directly onto the 50 `THREE.Bone`s */
export function applyPoseToSkeleton(bones: PlayerBoneMap, pose: SkeletonPose): void {
  bones.Hips.position.set(pose.hipPos.x, pose.hipPos.y, pose.hipPos.z);
  for (let i = 0; i < BONE_NAMES.length; i++) {
    const name = BONE_NAMES[i];
    const r = pose.rot[name];
    bones[name].rotation.set(r.x, r.y, r.z);
  }
}
