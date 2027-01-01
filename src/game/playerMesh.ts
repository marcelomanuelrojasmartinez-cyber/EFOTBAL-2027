import * as THREE from 'three';
import type { ClubKit, RefereePhase } from './types';
import {
  createBootUpperTexture,
  createFabricPbrMaps,
  createFaceTexture,
  createHairPbrMaps,
  createJerseyTexture,
  createLeatherPbrMaps,
  createShortLegTexture,
  createSkinPbrMaps,
  createSleeveTexture,
  createSocksTexture,
  type PbrMapSet,
} from './textures';
import {
  applyPoseToSkeleton,
  buildSkinnedMergedGeometry,
  createAnimPoseState,
  createHumanoidSkeleton,
  evaluateSkeletalPose,
  type PlayerAnimPoseState,
  type PlayerBoneMap,
  type SkinnedPartInput,
} from './skeletonRig';

import {
  getPlayerAppearanceVariant,
  type HairstyleKind,
  type PlayerAppearanceVariant,
} from './graphicsTiers';

export interface PlayerVisualMeta {
  shirtNumber?: number;
  playerName?: string;
  clubId?: string;
  clubAbbr?: string;
  crestColors?: [string, string, string];
  sponsorText?: string;
  showWristband?: boolean;
  appearance?: PlayerAppearanceVariant;
}

export interface ArticulatedPlayerRig {
  root: THREE.Group;
  body: THREE.Bone;
  leftArm: THREE.Bone;
  rightArm: THREE.Bone;
  leftLeg: THREE.Bone;
  rightLeg: THREE.Bone;
  ring: THREE.Mesh;
  shadow: THREE.Mesh;
  /** Live 50-bone GPU humanoid skeleton driving the 206 real human bones */
  skeleton: THREE.Skeleton;
  bones: PlayerBoneMap;
  skinnedMeshes: THREE.SkinnedMesh[];
  poseState: PlayerAnimPoseState;
  isGk: boolean;
}

export interface PlayerSharedResources {
  jerseyTorsoSkinnedGeo: THREE.BufferGeometry;
  gkJerseyTorsoSkinnedGeo: THREE.BufferGeometry;
  sleeveLeftSkinnedGeo: THREE.BufferGeometry;
  sleeveRightSkinnedGeo: THREE.BufferGeometry;
  collarSkinnedGeo: THREE.BufferGeometry;
  shortsCoreSkinnedGeo: THREE.BufferGeometry;
  shortLegLeftSkinnedGeo: THREE.BufferGeometry;
  shortLegRightSkinnedGeo: THREE.BufferGeometry;
  skinOutfieldSkinnedGeo: THREE.BufferGeometry;
  skinGkSkinnedGeo: THREE.BufferGeometry;
  headSkinnedGeo: THREE.BufferGeometry;
  hairSkinnedGeo: THREE.BufferGeometry;
  getFaceTexture: (skinTone: string, hasStubble?: boolean) => THREE.CanvasTexture;
  hairGeos: Record<HairstyleKind, THREE.BufferGeometry>;
  beardSkinnedGeo: THREE.BufferGeometry;
  eyesSkinnedGeo: THREE.BufferGeometry;
  irisSkinnedGeo: THREE.BufferGeometry;
  browsSkinnedGeo: THREE.BufferGeometry;
  mouthSkinnedGeo: THREE.BufferGeometry;
  wristbandSkinnedGeo: THREE.BufferGeometry;
  socksSkinnedGeo: THREE.BufferGeometry;
  bootsSkinnedGeo: THREE.BufferGeometry;
  bootTabsSkinnedGeo: THREE.BufferGeometry;
  solesSkinnedGeo: THREE.BufferGeometry;
  glovesSkinnedGeo: THREE.BufferGeometry;
  bibSkinnedGeo: THREE.BufferGeometry;
  cardGeo: THREE.BoxGeometry;
  ringGeo: THREE.RingGeometry;
  shadowGeo: THREE.CircleGeometry;
  bootUpperTex: THREE.CanvasTexture;
  bootDarkTex: THREE.CanvasTexture;
  bootVoltTex: THREE.CanvasTexture;
  bootMat: THREE.MeshPhysicalMaterial;
  bootDarkMat: THREE.MeshPhysicalMaterial;
  bootVoltMat: THREE.MeshPhysicalMaterial;
  bootTabMat: THREE.MeshStandardMaterial;
  soleMat: THREE.MeshStandardMaterial;
  soleDarkMat: THREE.MeshStandardMaterial;
  soleVoltMat: THREE.MeshStandardMaterial;
  wristbandMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshBasicMaterial;
  irisMat: THREE.MeshBasicMaterial;
  browMat: THREE.MeshStandardMaterial;
  mouthMat: THREE.MeshStandardMaterial;
  shadowMat: THREE.MeshBasicMaterial;
  ringHomeMat: THREE.MeshBasicMaterial;
  ringAwayMat: THREE.MeshBasicMaterial;
  fabricPbr: PbrMapSet;
  leatherPbr: PbrMapSet;
  skinPbr: PbrMapSet;
  hairPbr: PbrMapSet;
  dispose: () => void;
}

const IDENTITY_BIND = new THREE.Matrix4();
let rigSeedCounter = 0;

function makeMatrix(
  px: number,
  py: number,
  pz: number,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  m.compose(new THREE.Vector3(px, py, pz), q, new THREE.Vector3(sx, sy, sz));
  return m;
}

/**
 * Rotates a Lathe/Cylinder by PI so u = 0.5 faces +Z (FRONT) and u = 0/1 faces -Z (BACK),
 * reading strictly left-to-right on BOTH front and back without mirroring.
 */
function orientFrontCenter(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  geo.rotateY(Math.PI);
  return geo;
}

/**
 * Remaps LatheGeometry V coordinates strictly by actual vertex Y height (bottom=0, top=1)
 * instead of point-index spacing, so collar/crest/MBAPPÉ prints never squish onto the shoulder cap!
 */
function remapHeightUVs(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  if (!pos || !uv) return geo;
  let yMin = Infinity;
  let yMax = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < yMin) yMin = y;
    if (y > yMax) yMax = y;
  }
  const span = Math.max(1e-5, yMax - yMin);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    uv.setY(i, (y - yMin) / span);
  }
  uv.needsUpdate = true;
  return geo;
}

function buildTorsoLathe(): THREE.LatheGeometry {
  // Athletic V-taper silhouette with natural sloped trapezius shoulders
  const pts = [
    new THREE.Vector2(0.001, -0.305),
    new THREE.Vector2(0.172, -0.298),
    new THREE.Vector2(0.164, -0.175),
    new THREE.Vector2(0.174, -0.02),
    new THREE.Vector2(0.208, 0.125),
    new THREE.Vector2(0.220, 0.215),
    new THREE.Vector2(0.192, 0.268),
    new THREE.Vector2(0.095, 0.298),
    new THREE.Vector2(0.001, 0.302),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  remapHeightUVs(geo);
  orientFrontCenter(geo);
  return geo;
}

function buildShortsLathe(): THREE.LatheGeometry {
  // Snug upper pelvis/waist saddle ending ABOVE lower thigh prints so #9, crest & brand stay 100% visible!
  const pts = [
    new THREE.Vector2(0.001, -0.075),
    new THREE.Vector2(0.192, -0.072),
    new THREE.Vector2(0.196, 0.01),
    new THREE.Vector2(0.184, 0.095),
    new THREE.Vector2(0.170, 0.142),
    new THREE.Vector2(0.001, 0.145),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  remapHeightUVs(geo);
  orientFrontCenter(geo);
  return geo;
}

function buildCalfSockLathe(): THREE.LatheGeometry {
  // Ends cleanly below the patella/knee so skin knee shows naturally with zero gap!
  const pts = [
    new THREE.Vector2(0.001, -0.155),
    new THREE.Vector2(0.044, -0.150),
    new THREE.Vector2(0.050, -0.075),
    new THREE.Vector2(0.072, 0.025),
    new THREE.Vector2(0.074, 0.105),
    new THREE.Vector2(0.070, 0.155),
    new THREE.Vector2(0.001, 0.156),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  remapHeightUVs(geo);
  orientFrontCenter(geo);
  return geo;
}

function buildBibLathe(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.001, -0.22),
    new THREE.Vector2(0.188, -0.21),
    new THREE.Vector2(0.226, 0.08),
    new THREE.Vector2(0.232, 0.21),
    new THREE.Vector2(0.105, 0.245),
    new THREE.Vector2(0.001, 0.248),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  orientFrontCenter(geo);
  return geo;
}

/** Builds sculpted 5-finger + thumb parts bound cleanly to all 10 finger bones per hand. */
function makeHandParts(
  s: -1 | 1,
  palmGeo: THREE.BufferGeometry,
  thumbGeo: THREE.BufferGeometry,
  fingerGeo: THREE.BufferGeometry,
  scaleRadius = 1.0,
): SkinnedPartInput[] {
  const r = scaleRadius;
  return [
    { geometry: palmGeo, matrix: makeMatrix(s * 0.269, 0.969, 0.034, 0, 0, 0, 0.68 * r, 1.0 * r, 0.96 * r), region: 'hand', side: s },
    // Thumb (slightly abducted forward & medially)
    { geometry: thumbGeo, matrix: makeMatrix(s * 0.239, 0.960, 0.068, 0.28, 0, s * 0.50, r, r, r), region: 'thumb', side: s },
    // Index finger (II)
    { geometry: fingerGeo, matrix: makeMatrix(s * 0.270, 0.922, 0.061, 0.09, 0, 0, 0.92 * r, 0.98 * r, 0.92 * r), region: 'index', side: s },
    // Middle finger (III - longest)
    { geometry: fingerGeo, matrix: makeMatrix(s * 0.273, 0.916, 0.042, 0.05, 0, 0, 0.95 * r, 1.12 * r, 0.95 * r), region: 'middle', side: s },
    // Ring finger (IV)
    { geometry: fingerGeo, matrix: makeMatrix(s * 0.272, 0.920, 0.023, 0.03, 0, 0, 0.90 * r, 1.02 * r, 0.90 * r), region: 'ring', side: s },
    // Pinky finger (V - shortest)
    { geometry: fingerGeo, matrix: makeMatrix(s * 0.269, 0.928, 0.005, 0.01, 0, 0, 0.78 * r, 0.80 * r, 0.78 * r), region: 'pinky', side: s },
  ];
}

export function createPlayerSharedResources(shadowTex: THREE.CanvasTexture, maxAnisotropy = 4): PlayerSharedResources {
  // Base sculpted athletic primitives matching the reference turnaround proportions
  const headGeo = orientFrontCenter(new THREE.SphereGeometry(0.128, 22, 18));
  const jawGeo = new THREE.SphereGeometry(0.086, 16, 12);
  const neckGeo = new THREE.CylinderGeometry(0.054, 0.068, 0.155, 14);
  const earGeo = new THREE.SphereGeometry(0.028, 8, 8);
  const noseGeo = new THREE.ConeGeometry(0.017, 0.052, 8);
  const mouthGeo = new THREE.BoxGeometry(0.046, 0.009, 0.010);
  const eyeGeo = new THREE.SphereGeometry(0.0125, 10, 8);
  const irisGeo = new THREE.SphereGeometry(0.007, 8, 8);
  const browGeo = new THREE.BoxGeometry(0.038, 0.007, 0.010);
  // Natural low-fade buzzcut cap hugging crown & back cleanly
  const hairGeo = new THREE.SphereGeometry(0.131, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.46);
  const torsoGeo = buildTorsoLathe();
  const shoulderGeo = new THREE.SphereGeometry(0.070, 12, 10);
  const collarGeo = new THREE.TorusGeometry(0.072, 0.0085, 8, 22);
  const shortsGeo = buildShortsLathe();
  const shortLegGeo = orientFrontCenter(new THREE.CylinderGeometry(0.106, 0.103, 0.21, 18));
  const sleeveGeo = orientFrontCenter(new THREE.CylinderGeometry(0.064, 0.056, 0.195, 16));
  const elbowGeo = new THREE.SphereGeometry(0.046, 10, 8);
  const forearmGeo = new THREE.CylinderGeometry(0.045, 0.036, 0.242, 12);
  const wristbandGeo = new THREE.CylinderGeometry(0.0405, 0.0395, 0.056, 16);
  const handPalmGeo = new THREE.SphereGeometry(0.036, 10, 8);
  const thumbGeo = new THREE.CapsuleGeometry(0.010, 0.025, 3, 6);
  const fingerGeo = new THREE.CapsuleGeometry(0.0076, 0.036, 3, 6);
  const glovePalmGeo = new THREE.CapsuleGeometry(0.039, 0.044, 4, 8);
  const gloveThumbGeo = new THREE.CapsuleGeometry(0.0125, 0.028, 3, 6);
  const gloveFingerGeo = new THREE.CapsuleGeometry(0.010, 0.038, 3, 6);
  const bibGeo = buildBibLathe();
  // Continuous thigh -> knee -> upper shin overlapping cleanly INSIDE top of sock (no gap!)
  const thighGeo = new THREE.CylinderGeometry(0.090, 0.068, 0.37, 14);
  const kneeGeo = new THREE.SphereGeometry(0.068, 12, 10);
  const lowerKneeGeo = new THREE.CylinderGeometry(0.066, 0.062, 0.11, 12);
  const sockGeo = buildCalfSockLathe();
  const bootUpperGeo = new THREE.CapsuleGeometry(0.054, 0.15, 6, 12);
  const bootTabGeo = new THREE.BoxGeometry(0.034, 0.046, 0.018);
  const bootSoleGeo = new THREE.BoxGeometry(0.104, 0.018, 0.232);
  const studGeo = new THREE.CylinderGeometry(0.007, 0.009, 0.015, 6);

  const sides: Array<-1 | 1> = [-1, 1];

  // Jersey torso (separate sleeves carry 3-stripe shoulder trim + badges cleanly!)
  const outfieldTorsoParts: SkinnedPartInput[] = [
    { geometry: torsoGeo, matrix: makeMatrix(0, 1.2, 0, 0, 0, 0, 1.12, 1.0, 0.70), region: 'torso' },
  ];
  const gkTorsoParts: SkinnedPartInput[] = [
    ...outfieldTorsoParts,
    ...sides.flatMap((s): SkinnedPartInput[] => [
      { geometry: elbowGeo, matrix: makeMatrix(s * 0.248, 1.21, 0), region: 'arm', side: s },
      { geometry: forearmGeo, matrix: makeMatrix(s * 0.262, 1.1, 0.02, -0.14, 0, 0), region: 'arm', side: s },
    ]),
  ];

  const makeSleeveParts = (s: -1 | 1): SkinnedPartInput[] => [
    { geometry: shoulderGeo, matrix: makeMatrix(s * 0.224, 1.392, 0, 0, 0, -s * 0.14, 1.06, 0.88, 0.92), region: 'arm', side: s },
    { geometry: sleeveGeo, matrix: makeMatrix(s * 0.246, 1.305, 0, 0, 0, s * 0.09), region: 'arm', side: s },
  ];

  // Shared jaw / neck / ears / nose / thighs + continuous knee skin (head sphere uses dedicated UV-mapped headSkinnedGeo)
  const headNeckParts: SkinnedPartInput[] = [
    { geometry: neckGeo, matrix: makeMatrix(0, 1.515, -0.005), region: 'neck' },
    { geometry: jawGeo, matrix: makeMatrix(0, 1.592, 0.022, 0.14, 0, 0, 0.94, 0.78, 1.02), region: 'jaw' },
    ...sides.map((s): SkinnedPartInput => ({
      geometry: earGeo,
      matrix: makeMatrix(s * 0.118, 1.662, -0.010, 0, 0, 0, 0.38, 1.06, 0.70),
      region: 'head',
    })),
    { geometry: noseGeo, matrix: makeMatrix(0, 1.648, 0.125, Math.PI * 0.42, 0, 0), region: 'head' },
    ...sides.flatMap((s): SkinnedPartInput[] => [
      { geometry: thighGeo, matrix: makeMatrix(s * 0.125, 0.555, 0), region: 'leg', side: s },
      { geometry: kneeGeo, matrix: makeMatrix(s * 0.125, 0.385, 0.006, 0, 0, 0, 0.98, 1.04, 0.96), region: 'leg', side: s },
      { geometry: lowerKneeGeo, matrix: makeMatrix(s * 0.125, 0.34, 0), region: 'leg', side: s },
    ]),
  ];

  // Outfield skin adds exposed elbows, forearms, palms, thumbs, and all 4 individual fingers (5 digits per hand!)
  const outfieldSkinParts: SkinnedPartInput[] = [
    ...headNeckParts,
    ...sides.flatMap((s): SkinnedPartInput[] => [
      { geometry: elbowGeo, matrix: makeMatrix(s * 0.255, 1.21, 0), region: 'arm', side: s },
      { geometry: forearmGeo, matrix: makeMatrix(s * 0.265, 1.1, 0.02, -0.14, 0, 0), region: 'arm', side: s },
      ...makeHandParts(s, handPalmGeo, thumbGeo, fingerGeo, 1.0),
    ]),
  ];

  // Outsole + 6 sculpted 3D cleats/studs per boot touching y=0
  const soleAndStudParts: SkinnedPartInput[] = sides.flatMap((s): SkinnedPartInput[] => [
    { geometry: bootSoleGeo, matrix: makeMatrix(s * 0.125, 0.017, 0.052), region: 'boot', side: s },
    // Forefoot studs (4)
    { geometry: studGeo, matrix: makeMatrix(s * 0.125 - 0.036, 0.0075, 0.132), region: 'boot', side: s },
    { geometry: studGeo, matrix: makeMatrix(s * 0.125 + 0.036, 0.0075, 0.132), region: 'boot', side: s },
    { geometry: studGeo, matrix: makeMatrix(s * 0.125 - 0.042, 0.0075, 0.088), region: 'boot', side: s },
    { geometry: studGeo, matrix: makeMatrix(s * 0.125 + 0.042, 0.0075, 0.088), region: 'boot', side: s },
    // Heel studs (2)
    { geometry: studGeo, matrix: makeMatrix(s * 0.125 - 0.034, 0.0075, -0.028), region: 'boot', side: s },
    { geometry: studGeo, matrix: makeMatrix(s * 0.125 + 0.034, 0.0075, -0.028), region: 'boot', side: s },
  ]);

  const jerseyTorsoSkinnedGeo = buildSkinnedMergedGeometry(outfieldTorsoParts);
  const gkJerseyTorsoSkinnedGeo = buildSkinnedMergedGeometry(gkTorsoParts);
  const sleeveLeftSkinnedGeo = buildSkinnedMergedGeometry(makeSleeveParts(-1));
  const sleeveRightSkinnedGeo = buildSkinnedMergedGeometry(makeSleeveParts(1));
  const collarSkinnedGeo = buildSkinnedMergedGeometry([
    { geometry: collarGeo, matrix: makeMatrix(0, 1.500, -0.004, Math.PI / 2, 0, 0), region: 'collar' },
  ]);
  const shortsCoreSkinnedGeo = buildSkinnedMergedGeometry([
    { geometry: shortsGeo, matrix: makeMatrix(0, 0.822, 0, 0, 0, 0, 1.00, 1.0, 0.62), region: 'shorts', side: 0 },
  ]);
  const shortLegLeftSkinnedGeo = buildSkinnedMergedGeometry([
    { geometry: shortLegGeo, matrix: makeMatrix(-0.122, 0.715, 0.008), region: 'shorts', side: -1 },
  ]);
  const shortLegRightSkinnedGeo = buildSkinnedMergedGeometry([
    { geometry: shortLegGeo, matrix: makeMatrix(0.122, 0.715, 0.008), region: 'shorts', side: 1 },
  ]);
  const skinOutfieldSkinnedGeo = buildSkinnedMergedGeometry(outfieldSkinParts);
  const skinGkSkinnedGeo = buildSkinnedMergedGeometry(headNeckParts);
  const headSkinnedGeo = buildSkinnedMergedGeometry([
    { geometry: headGeo, matrix: makeMatrix(0, 1.672, -0.004, 0, 0, 0, 0.91, 1.06, 0.99), region: 'head' },
  ]);
  const hairSkinnedGeo = buildSkinnedMergedGeometry([
    { geometry: hairGeo, matrix: makeMatrix(0, 1.688, -0.016, -0.12, 0, 0, 0.93, 1.02, 1.04), region: 'head' },
  ]);
  const fadeCapGeo = new THREE.SphereGeometry(0.132, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.42);
  const quiffTopGeo = new THREE.CapsuleGeometry(0.056, 0.095, 5, 10);
  const curlPuffGeo = new THREE.SphereGeometry(0.052, 9, 8);
  const slickBackGeo = new THREE.SphereGeometry(0.134, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const afroMainGeo = new THREE.SphereGeometry(0.156, 16, 12);
  const beardGeo = new THREE.SphereGeometry(0.088, 14, 10, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58);

  const hairGeos: Record<HairstyleKind, THREE.BufferGeometry> = {
    buzzcut: hairSkinnedGeo,
    short_fade: buildSkinnedMergedGeometry([
      { geometry: fadeCapGeo, matrix: makeMatrix(0, 1.694, -0.012, -0.10, 0, 0, 0.94, 1.06, 1.05), region: 'head' },
      { geometry: quiffTopGeo, matrix: makeMatrix(0, 1.772, 0.036, Math.PI * 0.46, 0, 0, 1.25, 0.65, 0.48), region: 'head' },
    ]),
    quiff: buildSkinnedMergedGeometry([
      { geometry: fadeCapGeo, matrix: makeMatrix(0, 1.692, -0.016, -0.12, 0, 0, 0.94, 1.05, 1.06), region: 'head' },
      { geometry: quiffTopGeo, matrix: makeMatrix(0, 1.788, 0.044, Math.PI * 0.36, 0.08, -0.12, 1.32, 0.95, 0.72), region: 'head' },
    ]),
    curly: buildSkinnedMergedGeometry([
      { geometry: fadeCapGeo, matrix: makeMatrix(0, 1.692, -0.014, -0.12, 0, 0, 0.95, 1.04, 1.05), region: 'head' },
      { geometry: curlPuffGeo, matrix: makeMatrix(0, 1.790, 0.025, 0, 0, 0, 1.15, 0.85, 1.05), region: 'head' },
      { geometry: curlPuffGeo, matrix: makeMatrix(-0.056, 1.776, 0.010, 0, 0, 0, 0.92, 0.82, 0.92), region: 'head' },
      { geometry: curlPuffGeo, matrix: makeMatrix(0.056, 1.776, 0.010, 0, 0, 0, 0.92, 0.82, 0.92), region: 'head' },
      { geometry: curlPuffGeo, matrix: makeMatrix(-0.032, 1.778, -0.058, 0, 0, 0, 0.96, 0.82, 0.96), region: 'head' },
      { geometry: curlPuffGeo, matrix: makeMatrix(0.032, 1.778, -0.058, 0, 0, 0, 0.96, 0.82, 0.96), region: 'head' },
      { geometry: curlPuffGeo, matrix: makeMatrix(0, 1.766, 0.068, 0, 0, 0, 0.95, 0.72, 0.76), region: 'head' },
    ]),
    slick_back: buildSkinnedMergedGeometry([
      { geometry: slickBackGeo, matrix: makeMatrix(0, 1.692, -0.024, -0.24, 0, 0, 0.95, 1.06, 1.12), region: 'head' },
      { geometry: curlPuffGeo, matrix: makeMatrix(0, 1.692, -0.105, 0, 0, 0, 1.35, 1.0, 0.72), region: 'head' },
    ]),
    afro: buildSkinnedMergedGeometry([
      { geometry: afroMainGeo, matrix: makeMatrix(0, 1.724, -0.020, 0, 0, 0, 1.02, 0.96, 1.04), region: 'head' },
      { geometry: curlPuffGeo, matrix: makeMatrix(0, 1.792, 0.048, 0, 0, 0, 1.15, 0.78, 0.9), region: 'head' },
    ]),
  };
  const beardSkinnedGeo = buildSkinnedMergedGeometry([
    { geometry: beardGeo, matrix: makeMatrix(0, 1.592, 0.025, 0.14, 0, 0, 0.97, 0.80, 1.06), region: 'jaw' },
  ]);
  [fadeCapGeo, quiffTopGeo, curlPuffGeo, slickBackGeo, afroMainGeo, beardGeo].forEach((g) => g.dispose());
  const eyesSkinnedGeo = buildSkinnedMergedGeometry(
    sides.map((s): SkinnedPartInput => ({
      geometry: eyeGeo,
      matrix: makeMatrix(s * 0.039, 1.676, 0.111),
      region: 'head',
    })),
  );
  const irisSkinnedGeo = buildSkinnedMergedGeometry(
    sides.map((s): SkinnedPartInput => ({
      geometry: irisGeo,
      matrix: makeMatrix(s * 0.039, 1.676, 0.119),
      region: 'head',
    })),
  );
  const browsSkinnedGeo = buildSkinnedMergedGeometry(
    sides.map((s): SkinnedPartInput => ({
      geometry: browGeo,
      matrix: makeMatrix(s * 0.039, 1.696, 0.113, 0, 0, -s * 0.10),
      region: 'head',
    })),
  );
  const mouthSkinnedGeo = buildSkinnedMergedGeometry([
    { geometry: mouthGeo, matrix: makeMatrix(0, 1.602, 0.108), region: 'jaw' },
  ]);
  // White athletic wristband on player's LEFT wrist (+X = screen RIGHT on front, screen LEFT on back!)
  const wristbandSkinnedGeo = buildSkinnedMergedGeometry([
    { geometry: wristbandGeo, matrix: makeMatrix(0.268, 1.018, 0.030, -0.14, 0, 0), region: 'wristband', side: 1 },
  ]);
  const socksSkinnedGeo = buildSkinnedMergedGeometry(
    sides.map((s): SkinnedPartInput => ({
      geometry: sockGeo,
      matrix: makeMatrix(s * 0.125, 0.20, 0),
      region: 'leg',
      side: s,
    })),
  );
  const bootsSkinnedGeo = buildSkinnedMergedGeometry(
    sides.map((s): SkinnedPartInput => ({
      geometry: bootUpperGeo,
      matrix: makeMatrix(s * 0.125, 0.056, 0.052, Math.PI / 2, 0, 0, 0.94, 1.0, 0.74),
      region: 'boot',
      side: s,
    })),
  );
  const bootTabsSkinnedGeo = buildSkinnedMergedGeometry(
    sides.map((s): SkinnedPartInput => ({
      geometry: bootTabGeo,
      matrix: makeMatrix(s * 0.125, 0.088, -0.046, -0.18, 0, 0),
      region: 'boot',
      side: s,
    })),
  );
  const solesSkinnedGeo = buildSkinnedMergedGeometry(soleAndStudParts);
  const glovesSkinnedGeo = buildSkinnedMergedGeometry(
    sides.flatMap((s): SkinnedPartInput[] =>
      makeHandParts(s, glovePalmGeo, gloveThumbGeo, gloveFingerGeo, 1.12),
    ),
  );
  const bibSkinnedGeo = buildSkinnedMergedGeometry([
    { geometry: bibGeo, matrix: makeMatrix(0, 1.24, 0, 0, 0, 0, 1.12, 1.0, 0.74), region: 'bib' },
  ]);

  // Dispose temporary source primitives
  [
    headGeo, jawGeo, neckGeo, earGeo, noseGeo, mouthGeo, eyeGeo, irisGeo, browGeo, hairGeo,
    torsoGeo, shoulderGeo, collarGeo, shortsGeo, shortLegGeo, sleeveGeo, elbowGeo, forearmGeo,
    wristbandGeo, handPalmGeo, thumbGeo, fingerGeo, glovePalmGeo, gloveThumbGeo, gloveFingerGeo,
    bibGeo, thighGeo, kneeGeo, lowerKneeGeo, sockGeo, bootUpperGeo, bootTabGeo, bootSoleGeo, studGeo,
  ].forEach((g) => g.dispose());

  const fabricPbr = createFabricPbrMaps(maxAnisotropy, 5, 5);
  const leatherPbr = createLeatherPbrMaps(maxAnisotropy);
  const skinPbr = createSkinPbrMaps(maxAnisotropy);
  const hairPbr = createHairPbrMaps(maxAnisotropy);
  const bootUpperTex = createBootUpperTexture('hero');
  const bootDarkTex = createBootUpperTexture('dark');
  const bootVoltTex = createBootUpperTexture('volt');

  const cardGeo = new THREE.BoxGeometry(0.125, 0.175, 0.016);
  const ringGeo = new THREE.RingGeometry(0.55, 0.72, 24);
  const shadowGeo = new THREE.CircleGeometry(0.62, 18);

  const makeBootMat = (map: THREE.CanvasTexture) =>
    new THREE.MeshPhysicalMaterial({
      map,
      normalMap: leatherPbr.normalMap,
      normalScale: new THREE.Vector2(0.36, 0.36),
      roughnessMap: leatherPbr.roughnessMap,
      roughness: 0.62,
      metalness: 0.08,
      clearcoat: 0.56,
      clearcoatRoughness: 0.24,
      envMapIntensity: 1.15,
    });
  const bootMat = makeBootMat(bootUpperTex);
  const bootDarkMat = makeBootMat(bootDarkTex);
  const bootVoltMat = makeBootMat(bootVoltTex);
  const bootTabMat = new THREE.MeshStandardMaterial({
    color: 0x111418,
    roughness: 0.62,
    metalness: 0.12,
  });
  // Pale volt-lime soleplate & cleats matching reference front & back views
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0xcde64a,
    roughness: 0.36,
    metalness: 0.16,
    envMapIntensity: 1.1,
  });
  const soleDarkMat = new THREE.MeshStandardMaterial({
    color: 0x171b22,
    roughness: 0.38,
    metalness: 0.22,
    envMapIntensity: 1.1,
  });
  const soleVoltMat = new THREE.MeshStandardMaterial({
    color: 0xa3e635,
    roughness: 0.34,
    metalness: 0.18,
    envMapIntensity: 1.15,
  });
  const wristbandMat = new THREE.MeshStandardMaterial({
    color: 0xf6f7f5,
    normalMap: fabricPbr.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.88,
    metalness: 0.0,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const irisMat = new THREE.MeshBasicMaterial({ color: 0x1b1714 });
  const browMat = new THREE.MeshStandardMaterial({
    color: 0x1f1916,
    normalMap: hairPbr.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: hairPbr.roughnessMap,
    roughness: 1.0,
    envMapIntensity: 0.65,
  });
  const mouthMat = new THREE.MeshStandardMaterial({
    color: 0x7d4c41,
    roughness: 0.72,
    metalness: 0.0,
  });
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.58 });
  const ringHomeMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });
  const ringAwayMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });

  const faceTexCache = new Map<string, THREE.CanvasTexture>();
  const getFaceTexture = (skinTone: string, hasStubble = false): THREE.CanvasTexture => {
    const key = `${skinTone.toLowerCase()}|${hasStubble ? 1 : 0}`;
    const existing = faceTexCache.get(key);
    if (existing) return existing;
    const created = createFaceTexture(skinTone, hasStubble);
    created.anisotropy = maxAnisotropy;
    faceTexCache.set(key, created);
    return created;
  };

  return {
    jerseyTorsoSkinnedGeo,
    gkJerseyTorsoSkinnedGeo,
    sleeveLeftSkinnedGeo,
    sleeveRightSkinnedGeo,
    collarSkinnedGeo,
    shortsCoreSkinnedGeo,
    shortLegLeftSkinnedGeo,
    shortLegRightSkinnedGeo,
    skinOutfieldSkinnedGeo,
    skinGkSkinnedGeo,
    headSkinnedGeo,
    hairSkinnedGeo,
    getFaceTexture,
    hairGeos,
    beardSkinnedGeo,
    eyesSkinnedGeo,
    irisSkinnedGeo,
    browsSkinnedGeo,
    mouthSkinnedGeo,
    wristbandSkinnedGeo,
    socksSkinnedGeo,
    bootsSkinnedGeo,
    bootTabsSkinnedGeo,
    solesSkinnedGeo,
    glovesSkinnedGeo,
    bibSkinnedGeo,
    cardGeo,
    ringGeo,
    shadowGeo,
    bootUpperTex,
    bootDarkTex,
    bootVoltTex,
    bootMat,
    bootDarkMat,
    bootVoltMat,
    bootTabMat,
    soleMat,
    soleDarkMat,
    soleVoltMat,
    wristbandMat,
    eyeMat,
    irisMat,
    browMat,
    mouthMat,
    shadowMat,
    ringHomeMat,
    ringAwayMat,
    fabricPbr,
    leatherPbr,
    skinPbr,
    hairPbr,
    dispose: () => {
      faceTexCache.forEach((tex) => tex.dispose());
      faceTexCache.clear();
      [
        jerseyTorsoSkinnedGeo, gkJerseyTorsoSkinnedGeo, sleeveLeftSkinnedGeo, sleeveRightSkinnedGeo,
        collarSkinnedGeo, shortsCoreSkinnedGeo, shortLegLeftSkinnedGeo, shortLegRightSkinnedGeo,
        skinOutfieldSkinnedGeo, skinGkSkinnedGeo, headSkinnedGeo, hairSkinnedGeo,
        hairGeos.short_fade, hairGeos.quiff, hairGeos.curly, hairGeos.slick_back, hairGeos.afro,
        beardSkinnedGeo, eyesSkinnedGeo, irisSkinnedGeo,
        browsSkinnedGeo, mouthSkinnedGeo, wristbandSkinnedGeo, socksSkinnedGeo, bootsSkinnedGeo,
        bootTabsSkinnedGeo, solesSkinnedGeo, glovesSkinnedGeo, bibSkinnedGeo, cardGeo, ringGeo,
        shadowGeo, bootUpperTex, bootDarkTex, bootVoltTex,
        bootMat, bootDarkMat, bootVoltMat, bootTabMat, soleMat, soleDarkMat, soleVoltMat, wristbandMat, eyeMat, irisMat,
        browMat, mouthMat, shadowMat, ringHomeMat, ringAwayMat, fabricPbr, leatherPbr, skinPbr, hairPbr,
      ].forEach((res) => res.dispose());
    },
  };
}

function attachSkinnedLayer(
  root: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  skeleton: THREE.Skeleton,
  castShadows: boolean,
  renderOrder = 0,
): THREE.SkinnedMesh {
  const sm = new THREE.SkinnedMesh(geometry, material);
  sm.castShadow = castShadows;
  sm.receiveShadow = false;
  sm.frustumCulled = false;
  sm.renderOrder = renderOrder;
  sm.bind(skeleton, IDENTITY_BIND);
  root.add(sm);
  return sm;
}

export interface DressedPlayerLayerSet {
  group: THREE.Group;
  meshes: THREE.SkinnedMesh[];
  materials: THREE.Material[];
  setXrayOpacity: (opacity: number) => void;
  dispose: () => void;
}

/**
 * Dresses any existing 50-bone skeleton with the complete Real Madrid / club 3D kit,
 * 5-finger hands, left wristband, striped sleeves, printed shorts/socks, and volt-sole cleats.
 * Reused directly by the Anatomy Inspector for "Jugador" & "Rayos X" (206 bones inside) modes!
 */
export function buildDressedPlayerLayers(
  kit: ClubKit,
  isGk: boolean,
  skinTone: string,
  hairColor: string,
  skeleton: THREE.Skeleton,
  shared: PlayerSharedResources,
  castShadows: boolean,
  meta?: PlayerVisualMeta,
  renderOrderBase = 6,
): DressedPlayerLayerSet {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const materials: THREE.Material[] = [];

  const jerseyTex = createJerseyTexture(kit, isGk, meta?.shirtNumber, {
    shirtNumber: meta?.shirtNumber,
    playerName: meta?.playerName,
    clubId: meta?.clubId,
    clubAbbr: meta?.clubAbbr,
    crestColors: meta?.crestColors,
    sponsorText: meta?.sponsorText,
  });
  const sleeveLTex = createSleeveTexture(kit, isGk, -1, meta?.clubId);
  const sleeveRTex = createSleeveTexture(kit, isGk, 1, meta?.clubId);
  const shortLTex = createShortLegTexture(kit, isGk, -1, meta?.shirtNumber, meta?.clubId, meta?.crestColors);
  const shortRTex = createShortLegTexture(kit, isGk, 1, meta?.shirtNumber, meta?.clubId, meta?.crestColors);
  const sockTex = createSocksTexture(kit, isGk, meta?.clubAbbr ?? 'RMCF', meta?.clubId);
  disposables.push(jerseyTex, sleeveLTex, sleeveRTex, shortLTex, shortRTex, sockTex);

  const makeFabricMat = (opts: THREE.MeshPhysicalMaterialParameters) => {
    const m = new THREE.MeshPhysicalMaterial({
      normalMap: shared.fabricPbr.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: shared.fabricPbr.roughnessMap,
      roughness: 0.96,
      metalness: 0.0,
      sheen: 0.24,
      sheenRoughness: 0.80,
      sheenColor: new THREE.Color(0xffffff),
      envMapIntensity: 0.44,
      ...opts,
    });
    materials.push(m);
    disposables.push(m);
    return m;
  };

  const jerseyMat = makeFabricMat({ map: jerseyTex });
  const sleeveLMat = makeFabricMat({ map: sleeveLTex });
  const sleeveRMat = makeFabricMat({ map: sleeveRTex });
  const isLightShorts = (isGk ? kit.gkSecondary : kit.shorts).toLowerCase() === '#f5f6f4' || (isGk ? kit.gkSecondary : kit.shorts).toLowerCase() === '#ffffff';
  const shortsCoreMat = makeFabricMat({ color: isLightShorts && !isGk ? '#d0d4d9' : isGk ? kit.gkSecondary : kit.shorts });
  const shortLMat = makeFabricMat({ map: shortLTex });
  const shortRMat = makeFabricMat({ map: shortRTex });
  const sockMat = makeFabricMat({ map: sockTex });
  const isLightJersey = kit.primary.toLowerCase() === '#f5f6f4' || kit.primary.toLowerCase() === '#ffffff';
  const collarMat = new THREE.MeshStandardMaterial({
    color: isGk ? kit.gkSecondary : isLightJersey ? 0x111418 : kit.accent,
    roughness: 0.64,
    metalness: 0.06,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinTone,
    normalMap: shared.skinPbr.normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughnessMap: shared.skinPbr.roughnessMap,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.86,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairColor,
    normalMap: shared.hairPbr.normalMap,
    normalScale: new THREE.Vector2(0.46, 0.46),
    roughnessMap: shared.hairPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.65,
  });
  const appearance =
    meta?.appearance ?? getPlayerAppearanceVariant(meta?.playerName, meta?.shirtNumber, meta?.clubId);
  const faceMat = new THREE.MeshStandardMaterial({
    map: shared.getFaceTexture(skinTone, appearance.hasBeard),
    normalMap: shared.skinPbr.normalMap,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughnessMap: shared.skinPbr.roughnessMap,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.88,
  });
  const chosenBootMat =
    appearance.bootVariant === 'dark'
      ? shared.bootDarkMat
      : appearance.bootVariant === 'volt'
        ? shared.bootVoltMat
        : shared.bootMat;
  const chosenSoleMat =
    appearance.bootVariant === 'dark'
      ? shared.soleDarkMat
      : appearance.bootVariant === 'volt'
        ? shared.soleVoltMat
        : shared.soleMat;
  // Cloned boot/sole/band materials allow independent X-ray fading in the inspector
  const bootMat = chosenBootMat.clone();
  const bootTabMat = shared.bootTabMat.clone();
  const soleMat = chosenSoleMat.clone();
  const bandMat = shared.wristbandMat.clone();
  const eyeMat = shared.eyeMat.clone();
  const irisMat = shared.irisMat.clone();
  const browMat = shared.browMat.clone();
  const mouthMat = shared.mouthMat.clone();

  for (const m of [collarMat, skinMat, faceMat, hairMat, bootMat, bootTabMat, soleMat, bandMat, eyeMat, irisMat, browMat, mouthMat]) {
    materials.push(m);
    disposables.push(m);
  }

  const hairGeo = shared.hairGeos[appearance.hairstyle] ?? shared.hairSkinnedGeo;
  const meshes: THREE.SkinnedMesh[] = [
    attachSkinnedLayer(group, isGk ? shared.gkJerseyTorsoSkinnedGeo : shared.jerseyTorsoSkinnedGeo, jerseyMat, skeleton, castShadows, renderOrderBase),
    attachSkinnedLayer(group, shared.sleeveLeftSkinnedGeo, sleeveLMat, skeleton, castShadows, renderOrderBase),
    attachSkinnedLayer(group, shared.sleeveRightSkinnedGeo, sleeveRMat, skeleton, castShadows, renderOrderBase),
    attachSkinnedLayer(group, shared.collarSkinnedGeo, collarMat, skeleton, false, renderOrderBase),
    attachSkinnedLayer(group, shared.shortsCoreSkinnedGeo, shortsCoreMat, skeleton, castShadows, renderOrderBase),
    attachSkinnedLayer(group, shared.shortLegLeftSkinnedGeo, shortLMat, skeleton, castShadows, renderOrderBase),
    attachSkinnedLayer(group, shared.shortLegRightSkinnedGeo, shortRMat, skeleton, castShadows, renderOrderBase),
    attachSkinnedLayer(group, isGk ? shared.skinGkSkinnedGeo : shared.skinOutfieldSkinnedGeo, skinMat, skeleton, castShadows, renderOrderBase),
    attachSkinnedLayer(group, shared.headSkinnedGeo, faceMat, skeleton, castShadows, renderOrderBase),
    attachSkinnedLayer(group, hairGeo, hairMat, skeleton, castShadows, renderOrderBase),
    attachSkinnedLayer(group, shared.eyesSkinnedGeo, eyeMat, skeleton, false, renderOrderBase),
    attachSkinnedLayer(group, shared.irisSkinnedGeo, irisMat, skeleton, false, renderOrderBase),
    attachSkinnedLayer(group, shared.browsSkinnedGeo, browMat, skeleton, false, renderOrderBase),
    attachSkinnedLayer(group, shared.mouthSkinnedGeo, mouthMat, skeleton, false, renderOrderBase),
    attachSkinnedLayer(group, shared.socksSkinnedGeo, sockMat, skeleton, castShadows, renderOrderBase),
    attachSkinnedLayer(group, shared.bootsSkinnedGeo, bootMat, skeleton, castShadows, renderOrderBase),
    attachSkinnedLayer(group, shared.bootTabsSkinnedGeo, bootTabMat, skeleton, false, renderOrderBase),
    attachSkinnedLayer(group, shared.solesSkinnedGeo, soleMat, skeleton, false, renderOrderBase),
  ];

  if (appearance.hasBeard) {
    meshes.push(attachSkinnedLayer(group, shared.beardSkinnedGeo, hairMat, skeleton, false, renderOrderBase));
  }

  if (!isGk && (meta?.showWristband ?? true)) {
    meshes.push(attachSkinnedLayer(group, shared.wristbandSkinnedGeo, bandMat, skeleton, false, renderOrderBase));
  }

  if (isGk) {
    const gloveMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      normalMap: shared.leatherPbr.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: shared.leatherPbr.roughnessMap,
      roughness: 0.92,
      sheen: 0.25,
      sheenRoughness: 0.65,
      envMapIntensity: 0.95,
    });
    materials.push(gloveMat);
    disposables.push(gloveMat);
    meshes.push(attachSkinnedLayer(group, shared.glovesSkinnedGeo, gloveMat, skeleton, false, renderOrderBase));
  }

  const setXrayOpacity = (opacity: number) => {
    const isOpaque = opacity >= 0.99;
    for (const m of materials) {
      m.transparent = !isOpaque;
      m.opacity = opacity;
      m.depthWrite = isOpaque;
      m.needsUpdate = true;
    }
  };

  return {
    group,
    meshes,
    materials,
    setXrayOpacity,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function buildArticulatedPlayer(
  kit: ClubKit,
  isGk: boolean,
  team: 'home' | 'away',
  skinTone: string,
  hairColor: string,
  shared: PlayerSharedResources,
  castShadows: boolean,
  meta?: PlayerVisualMeta,
): ArticulatedPlayerRig {
  const root = new THREE.Group();
  const { rootBone, bones, skeleton } = createHumanoidSkeleton();
  root.add(rootBone);

  const jerseyTex = createJerseyTexture(kit, isGk, meta?.shirtNumber, meta);
  const sleeveLTex = createSleeveTexture(kit, isGk, -1, meta?.clubId);
  const sleeveRTex = createSleeveTexture(kit, isGk, 1, meta?.clubId);
  const shortLTex = createShortLegTexture(kit, isGk, -1, meta?.shirtNumber, meta?.clubId, meta?.crestColors);
  const shortRTex = createShortLegTexture(kit, isGk, 1, meta?.shirtNumber, meta?.clubId, meta?.crestColors);
  const sockTex = createSocksTexture(kit, isGk, meta?.clubAbbr ?? 'RMCF', meta?.clubId);

  const jerseyMat = new THREE.MeshPhysicalMaterial({
    map: jerseyTex,
    normalMap: shared.fabricPbr.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: shared.fabricPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    sheen: 0.36,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xffffff),
    envMapIntensity: 0.86,
  });
  const sleeveLMat = new THREE.MeshPhysicalMaterial({
    map: sleeveLTex,
    normalMap: shared.fabricPbr.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughnessMap: shared.fabricPbr.roughnessMap,
    roughness: 1.0,
    sheen: 0.34,
    sheenRoughness: 0.72,
    envMapIntensity: 0.86,
  });
  const sleeveRMat = new THREE.MeshPhysicalMaterial({
    map: sleeveRTex,
    normalMap: shared.fabricPbr.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughnessMap: shared.fabricPbr.roughnessMap,
    roughness: 1.0,
    sheen: 0.34,
    sheenRoughness: 0.72,
    envMapIntensity: 0.86,
  });
  const isLightShorts = (isGk ? kit.gkSecondary : kit.shorts).toLowerCase() === '#f5f6f4' || (isGk ? kit.gkSecondary : kit.shorts).toLowerCase() === '#ffffff';
  const shortsCoreMat = new THREE.MeshPhysicalMaterial({
    color: isLightShorts && !isGk ? '#d0d4d9' : isGk ? kit.gkSecondary : kit.shorts,
    normalMap: shared.fabricPbr.normalMap,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: shared.fabricPbr.roughnessMap,
    roughness: 0.96,
    sheen: 0.28,
    sheenRoughness: 0.76,
    envMapIntensity: 0.82,
  });
  const shortLMat = new THREE.MeshPhysicalMaterial({
    map: shortLTex,
    normalMap: shared.fabricPbr.normalMap,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: shared.fabricPbr.roughnessMap,
    roughness: 0.96,
    sheen: 0.28,
    sheenRoughness: 0.76,
    envMapIntensity: 0.82,
  });
  const shortRMat = new THREE.MeshPhysicalMaterial({
    map: shortRTex,
    normalMap: shared.fabricPbr.normalMap,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: shared.fabricPbr.roughnessMap,
    roughness: 0.96,
    sheen: 0.28,
    sheenRoughness: 0.76,
    envMapIntensity: 0.82,
  });
  const sockMat = new THREE.MeshPhysicalMaterial({
    map: sockTex,
    normalMap: shared.fabricPbr.normalMap,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughnessMap: shared.fabricPbr.roughnessMap,
    roughness: 1.0,
    sheen: 0.3,
    sheenRoughness: 0.78,
    envMapIntensity: 0.82,
  });
  const isLightJersey = kit.primary.toLowerCase() === '#f5f6f4' || kit.primary.toLowerCase() === '#ffffff';
  const accentMat = new THREE.MeshStandardMaterial({
    color: isGk ? kit.gkSecondary : isLightJersey ? 0x111418 : kit.accent,
    normalMap: shared.fabricPbr.normalMap,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughness: 0.64,
    metalness: 0.08,
    envMapIntensity: 0.9,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinTone,
    normalMap: shared.skinPbr.normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughnessMap: shared.skinPbr.roughnessMap,
    roughness: 1.0,
    envMapIntensity: 0.85,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairColor,
    normalMap: shared.hairPbr.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: shared.hairPbr.roughnessMap,
    roughness: 1.0,
    envMapIntensity: 0.65,
  });

  const appearance =
    meta?.appearance ?? getPlayerAppearanceVariant(meta?.playerName, meta?.shirtNumber, meta?.clubId);
  const faceMat = new THREE.MeshStandardMaterial({
    map: shared.getFaceTexture(skinTone, appearance.hasBeard),
    normalMap: shared.skinPbr.normalMap,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughnessMap: shared.skinPbr.roughnessMap,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.88,
  });
  const hairGeo = shared.hairGeos[appearance.hairstyle] ?? shared.hairSkinnedGeo;
  const chosenBootMat =
    appearance.bootVariant === 'dark'
      ? shared.bootDarkMat
      : appearance.bootVariant === 'volt'
        ? shared.bootVoltMat
        : shared.bootMat;
  const chosenSoleMat =
    appearance.bootVariant === 'dark'
      ? shared.soleDarkMat
      : appearance.bootVariant === 'volt'
        ? shared.soleVoltMat
        : shared.soleMat;

  const skinnedMeshes: THREE.SkinnedMesh[] = [
    attachSkinnedLayer(root, isGk ? shared.gkJerseyTorsoSkinnedGeo : shared.jerseyTorsoSkinnedGeo, jerseyMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.sleeveLeftSkinnedGeo, sleeveLMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.sleeveRightSkinnedGeo, sleeveRMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.collarSkinnedGeo, accentMat, skeleton, false),
    attachSkinnedLayer(root, shared.shortsCoreSkinnedGeo, shortsCoreMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.shortLegLeftSkinnedGeo, shortLMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.shortLegRightSkinnedGeo, shortRMat, skeleton, castShadows),
    attachSkinnedLayer(root, isGk ? shared.skinGkSkinnedGeo : shared.skinOutfieldSkinnedGeo, skinMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.headSkinnedGeo, faceMat, skeleton, castShadows),
    attachSkinnedLayer(root, hairGeo, hairMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.eyesSkinnedGeo, shared.eyeMat, skeleton, false),
    attachSkinnedLayer(root, shared.irisSkinnedGeo, shared.irisMat, skeleton, false),
    attachSkinnedLayer(root, shared.browsSkinnedGeo, shared.browMat, skeleton, false),
    attachSkinnedLayer(root, shared.mouthSkinnedGeo, shared.mouthMat, skeleton, false),
    attachSkinnedLayer(root, shared.socksSkinnedGeo, sockMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.bootsSkinnedGeo, chosenBootMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.bootTabsSkinnedGeo, shared.bootTabMat, skeleton, false),
    attachSkinnedLayer(root, shared.solesSkinnedGeo, chosenSoleMat, skeleton, false),
  ];

  if (appearance.hasBeard) {
    skinnedMeshes.push(attachSkinnedLayer(root, shared.beardSkinnedGeo, hairMat, skeleton, false));
  }

  if (!isGk && (meta?.showWristband ?? true)) {
    skinnedMeshes.push(attachSkinnedLayer(root, shared.wristbandSkinnedGeo, shared.wristbandMat, skeleton, false));
  }

  if (isGk) {
    const gloveMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      normalMap: shared.leatherPbr.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: shared.leatherPbr.roughnessMap,
      roughness: 0.92,
      sheen: 0.25,
      sheenRoughness: 0.65,
      envMapIntensity: 0.95,
    });
    skinnedMeshes.push(attachSkinnedLayer(root, shared.glovesSkinnedGeo, gloveMat, skeleton, false));
  }

  const shadow = new THREE.Mesh(shared.shadowGeo, shared.shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const ring = new THREE.Mesh(shared.ringGeo, team === 'home' ? shared.ringHomeMat : shared.ringAwayMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.035;
  ring.visible = false;
  root.add(ring);

  return {
    root,
    body: bones.Hips,
    leftArm: bones.LeftUpperArm,
    rightArm: bones.RightUpperArm,
    leftLeg: bones.LeftUpLeg,
    rightLeg: bones.RightUpLeg,
    ring,
    shadow,
    skeleton,
    bones,
    skinnedMeshes,
    poseState: createAnimPoseState(rigSeedCounter++),
    isGk,
  };
}

export function buildShowcasePlayer(
  kit: ClubKit,
  skinTone: string,
  hairColor: string,
  shirtNumber: number,
  side: 'home' | 'away',
  shadowTex: THREE.CanvasTexture,
  castShadows: boolean,
  shared?: PlayerSharedResources,
  meta?: PlayerVisualMeta,
): {
  rig: THREE.Group;
  torso: THREE.Bone;
  head: THREE.Bone;
  leftArm: THREE.Bone;
  rightArm: THREE.Bone;
  bones: PlayerBoneMap;
  dispose: () => void;
} {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const { rootBone, bones, skeleton } = createHumanoidSkeleton();
  root.add(rootBone);

  const ownedShared = !shared ? createPlayerSharedResources(shadowTex, 4) : null;
  const sRes = shared ?? ownedShared!;
  if (ownedShared) disposables.push(ownedShared);

  const dressed = buildDressedPlayerLayers(
    kit,
    false,
    skinTone,
    hairColor,
    skeleton,
    sRes,
    castShadows,
    {
      shirtNumber,
      playerName: meta?.playerName ?? (shirtNumber === 9 && side === 'home' ? 'MBAPPÉ' : undefined),
      clubId: meta?.clubId,
      clubAbbr: meta?.clubAbbr,
      crestColors: meta?.crestColors,
      showWristband: meta?.showWristband ?? true,
      appearance: meta?.appearance,
    },
    0,
  );
  root.add(dressed.group);
  disposables.push(dressed);

  // Confident athletic showcase stance
  bones.LeftUpperArm.rotation.z = -0.14;
  bones.RightUpperArm.rotation.z = 0.14;
  bones.LeftForeArm.rotation.x = -0.18;
  bones.RightForeArm.rotation.x = -0.18;
  bones.LeftUpLeg.rotation.z = -0.04;
  bones.RightUpLeg.rotation.z = 0.04;

  const shGeo2 = new THREE.CircleGeometry(0.68, 24);
  const shMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.72 });
  const sh = new THREE.Mesh(shGeo2, shMat);
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.02;
  root.add(sh);
  const glowGeo = new THREE.RingGeometry(0.46, 0.66, 32);
  const glowMat = new THREE.MeshBasicMaterial({
    color: side === 'home' ? 0x00ff85 : 0xff385c,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const glow = new THREE.Mesh(glowGeo, glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.032;
  root.add(glow);
  disposables.push(shGeo2, shMat, glowGeo, glowMat);

  return {
    rig: root,
    torso: bones.Chest,
    head: bones.Head,
    leftArm: bones.LeftUpperArm,
    rightArm: bones.RightUpperArm,
    bones,
    dispose: () => {
      skeleton.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}

export interface ExtendedAnimParams {
  animState?: import('./types').PlayerAnimState;
  celebrateStyle?: import('./types').CelebrateStyle;
  gkAction?: import('./types').GkActionType;
  headerTimer?: number;
  volleyTimer?: number;
  fallTimer?: number;
  protestTimer?: number;
  celebrateTimer?: number;
  throwInTimer?: number;
  gkRecoverTimer?: number;
  stamina?: number;
  redCard?: boolean;
  exitingPitch?: boolean;
  refereePhase?: RefereePhase;
  dt?: number;
  facing?: number;
  ballLocal?: { x: number; y: number; z: number } | null;
  ballSpeed?: number;
  isPassKick?: boolean;
  kickKind?: import('./types').KickKind;
  preferredFoot?: 'left' | 'right';
  receiveTimer?: number;
  shielding?: boolean;
}

export function buildRefereeRig(
  shared: PlayerSharedResources,
  castShadows: boolean,
): ArticulatedPlayerRig & { cardMesh: THREE.Mesh; cardMat: THREE.MeshBasicMaterial } {
  const root = new THREE.Group();
  const { rootBone, bones, skeleton } = createHumanoidSkeleton();
  root.add(rootBone);

  const shirtMat = new THREE.MeshPhysicalMaterial({
    color: 0xfacc15,
    normalMap: shared.fabricPbr.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughnessMap: shared.fabricPbr.roughnessMap,
    roughness: 0.98,
    sheen: 0.32,
    sheenRoughness: 0.72,
    envMapIntensity: 0.85,
  });
  const shortsMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    normalMap: shared.fabricPbr.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: shared.fabricPbr.roughnessMap,
    roughness: 0.96,
    sheen: 0.24,
    sheenRoughness: 0.75,
    envMapIntensity: 0.8,
  });
  const sockMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    normalMap: shared.fabricPbr.normalMap,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: shared.fabricPbr.roughnessMap,
    roughness: 1.0,
    sheen: 0.26,
    sheenRoughness: 0.78,
    envMapIntensity: 0.78,
  });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.62 });
  const skinMat = new THREE.MeshStandardMaterial({
    color: '#d4a373',
    normalMap: shared.skinPbr.normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughnessMap: shared.skinPbr.roughnessMap,
    roughness: 1.0,
    envMapIntensity: 0.85,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: '#1c1917',
    normalMap: shared.hairPbr.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: shared.hairPbr.roughnessMap,
    roughness: 1.0,
    envMapIntensity: 0.65,
  });

  const skinnedMeshes: THREE.SkinnedMesh[] = [
    attachSkinnedLayer(root, shared.jerseyTorsoSkinnedGeo, shirtMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.sleeveLeftSkinnedGeo, shirtMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.sleeveRightSkinnedGeo, shirtMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.collarSkinnedGeo, collarMat, skeleton, false),
    attachSkinnedLayer(root, shared.shortsCoreSkinnedGeo, shortsMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.shortLegLeftSkinnedGeo, shortsMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.shortLegRightSkinnedGeo, shortsMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.skinOutfieldSkinnedGeo, skinMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.hairSkinnedGeo, hairMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.eyesSkinnedGeo, shared.eyeMat, skeleton, false),
    attachSkinnedLayer(root, shared.irisSkinnedGeo, shared.irisMat, skeleton, false),
    attachSkinnedLayer(root, shared.browsSkinnedGeo, shared.browMat, skeleton, false),
    attachSkinnedLayer(root, shared.mouthSkinnedGeo, shared.mouthMat, skeleton, false),
    attachSkinnedLayer(root, shared.socksSkinnedGeo, sockMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.bootsSkinnedGeo, shared.bootMat, skeleton, castShadows),
    attachSkinnedLayer(root, shared.bootTabsSkinnedGeo, shared.bootTabMat, skeleton, false),
    attachSkinnedLayer(root, shared.solesSkinnedGeo, shared.soleMat, skeleton, false),
  ];

  const cardMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
  const cardMesh = new THREE.Mesh(shared.cardGeo, cardMat);
  cardMesh.position.set(0.01, -0.09, 0.03);
  cardMesh.visible = false;
  bones.RightHand.add(cardMesh);

  const shadow = new THREE.Mesh(shared.shadowGeo, shared.shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const ring = new THREE.Mesh(shared.ringGeo, shared.ringHomeMat);
  ring.visible = false;
  root.add(ring);

  return {
    root,
    body: bones.Hips,
    leftArm: bones.LeftUpperArm,
    rightArm: bones.RightUpperArm,
    leftLeg: bones.LeftUpLeg,
    rightLeg: bones.RightUpLeg,
    ring,
    shadow,
    skeleton,
    bones,
    skinnedMeshes,
    poseState: createAnimPoseState(rigSeedCounter++),
    isGk: false,
    cardMesh,
    cardMat,
  };
}

export function buildBenchPlayerRig(
  kit: ClubKit,
  skinTone: string,
  hairColor: string,
  bibColor: number,
  shared: PlayerSharedResources,
  castShadows: boolean,
  meta?: PlayerVisualMeta,
): ArticulatedPlayerRig {
  const rig = buildArticulatedPlayer(kit, false, 'home', skinTone, hairColor, shared, castShadows, meta);
  const bibMat = new THREE.MeshPhysicalMaterial({
    color: bibColor,
    normalMap: shared.fabricPbr.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: shared.fabricPbr.roughnessMap,
    roughness: 0.96,
    sheen: 0.35,
    sheenRoughness: 0.74,
    envMapIntensity: 0.85,
  });
  const bibMesh = attachSkinnedLayer(rig.root, shared.bibSkinnedGeo, bibMat, rig.skeleton, false);
  rig.skinnedMeshes.push(bibMesh);
  return rig;
}

export function animatePlayerRig(
  rig: ArticulatedPlayerRig,
  speed: number,
  stridePhase: number,
  kickTimer: number,
  tackleTimer: number,
  diveTimer: number,
  diveDir: number,
  isActive: boolean,
  ext?: ExtendedAnimParams,
): void {
  if (ext?.redCard && !ext?.exitingPitch) {
    rig.root.visible = false;
    return;
  }
  rig.root.visible = true;
  rig.ring.visible = isActive;

  const pose = evaluateSkeletalPose(rig.poseState, {
    speed,
    stridePhase,
    kickTimer,
    tackleTimer,
    diveTimer,
    diveDir,
    dt: ext?.dt,
    facing: ext?.facing,
    ballLocal: ext?.ballLocal,
    ballSpeed: ext?.ballSpeed,
    isPassKick: ext?.isPassKick,
    kickKind: ext?.kickKind,
    preferredFoot: ext?.preferredFoot,
    receiveTimer: ext?.receiveTimer,
    shielding: ext?.shielding,
    animState: ext?.animState,
    celebrateStyle: ext?.celebrateStyle,
    gkAction: ext?.gkAction,
    headerTimer: ext?.headerTimer,
    volleyTimer: ext?.volleyTimer,
    fallTimer: ext?.fallTimer,
    protestTimer: ext?.protestTimer,
    celebrateTimer: ext?.celebrateTimer,
    throwInTimer: ext?.throwInTimer,
    gkRecoverTimer: ext?.gkRecoverTimer,
    stamina: ext?.stamina,
    refereePhase: ext?.refereePhase,
  });

  applyPoseToSkeleton(rig.bones, pose);
}
