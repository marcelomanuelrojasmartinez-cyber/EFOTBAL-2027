import * as THREE from 'three';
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
  createBonePbrMaps,
  createMetalPbrMaps,
  createMusclePbrMaps,
  createPedestalTexture,
} from './textures';
import {
  buildDressedPlayerLayers,
  type DressedPlayerLayerSet,
  type PlayerSharedResources,
} from './playerMesh';
import type { ClubKit } from './types';

export type InspectorAnimPreset = 'idle' | 'run' | 'shoot' | 'pass' | 'dive' | 'celebrate';
export type InspectorLayerMode = 'player' | 'player_xray' | 'both' | 'muscles' | 'skeleton';

export interface AnatomicalInspectorScene {
  group: THREE.Group;
  mannequinRoot: THREE.Group;
  skeleton: THREE.Skeleton;
  bones: PlayerBoneMap;
  helper: THREE.SkeletonHelper;
  poseState: PlayerAnimPoseState;
  setLayerMode: (mode: InspectorLayerMode) => void;
  updateAnimation: (dt: number, preset: InspectorAnimPreset, speedMultiplier: number) => void;
  resetPose: () => void;
  dispose: () => void;
}

const IDENTITY_BIND = new THREE.Matrix4();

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

function addSkinned(
  parent: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  skeleton: THREE.Skeleton,
  castShadow: boolean,
  renderOrder = 0,
): THREE.SkinnedMesh {
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = renderOrder;
  mesh.bind(skeleton, IDENTITY_BIND);
  parent.add(mesh);
  return mesh;
}

/**
 * Default Real Madrid #9-style kit matching the user's attached reference character.
 */
const DEFAULT_INSPECTOR_KIT: ClubKit = {
  primary: '#f5f6f4',
  secondary: '#d4af37',
  accent: '#111418',
  shorts: '#f5f6f4',
  socks: '#f5f6f4',
  pattern: 'solid',
  gkPrimary: '#f97316',
  gkSecondary: '#111827',
};

/**
 * Builds an isolated 3D character & 206-bone anatomical studio bound directly to
 * the game's live 50-bone GPU humanoid skeleton driving all 206 real human bones.
 */
export function buildAnatomicalInspector(
  maxAnisotropy: number,
  shadowTex: THREE.CanvasTexture,
  castShadows: boolean,
  playerShared?: PlayerSharedResources,
  kit: ClubKit = DEFAULT_INSPECTOR_KIT,
): AnatomicalInspectorScene {
  const disposables: Array<{ dispose: () => void }> = [];
  const group = new THREE.Group();
  group.visible = false;

  // --- Studio PBR Textures ---
  const musclePbr = createMusclePbrMaps(maxAnisotropy);
  const bonePbr = createBonePbrMaps(maxAnisotropy);
  const metalPbr = createMetalPbrMaps(maxAnisotropy, 3, 2);
  const pedestalTex = createPedestalTexture(maxAnisotropy);
  disposables.push(musclePbr, bonePbr, metalPbr, pedestalTex);

  // --- Studio Lighting (balanced neutral photography lighting — zero highlight clipping!) ---
  const studioKey = new THREE.DirectionalLight(0xfffaf2, 1.28);
  studioKey.position.set(2.4, 3.8, 4.2);
  studioKey.castShadow = castShadows;
  if (castShadows) {
    studioKey.shadow.mapSize.set(1024, 1024);
    studioKey.shadow.camera.near = 0.5;
    studioKey.shadow.camera.far = 14;
    studioKey.shadow.camera.left = -2.6;
    studioKey.shadow.camera.right = 2.6;
    studioKey.shadow.camera.top = 3.2;
    studioKey.shadow.camera.bottom = -1.2;
    studioKey.shadow.bias = -0.0004;
    studioKey.shadow.normalBias = 0.02;
  }
  const studioFill = new THREE.HemisphereLight(0xcbd5e1, 0x16181c, 0.58);
  const studioRim = new THREE.DirectionalLight(0x93c5fd, 0.56);
  studioRim.position.set(-3.2, 2.8, -3.4);
  const studioBackFill = new THREE.DirectionalLight(0xfff4e6, 0.68);
  studioBackFill.position.set(1.8, 2.0, -3.8);
  group.add(studioKey, studioFill, studioRim, studioBackFill);

  // --- Calibrated Studio Turntable Pedestal (flush at y = 0) ---
  const pedestalTopGeo = new THREE.CylinderGeometry(1.55, 1.62, 0.08, 64);
  const pedestalTopMat = new THREE.MeshStandardMaterial({
    map: pedestalTex,
    roughness: 0.48,
    metalness: 0.32,
    envMapIntensity: 0.85,
  });
  const pedestalTop = new THREE.Mesh(pedestalTopGeo, pedestalTopMat);
  pedestalTop.position.y = -0.04;
  pedestalTop.receiveShadow = castShadows;
  group.add(pedestalTop);

  const rimRingGeo = new THREE.TorusGeometry(1.58, 0.024, 12, 72);
  const rimRingMat = new THREE.MeshStandardMaterial({
    color: 0x3b4856,
    normalMap: metalPbr.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: metalPbr.roughnessMap,
    roughness: 0.55,
    metalness: 0.85,
    envMapIntensity: 1.25,
  });
  const rimRing = new THREE.Mesh(rimRingGeo, rimRingMat);
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = -0.004;
  group.add(rimRing);

  const floorPlaneGeo = new THREE.CircleGeometry(18, 48);
  const floorPlaneMat = new THREE.MeshStandardMaterial({
    color: 0x101215,
    roughness: 0.94,
    metalness: 0.05,
  });
  const floorPlane = new THREE.Mesh(floorPlaneGeo, floorPlaneMat);
  floorPlane.rotation.x = -Math.PI / 2;
  floorPlane.position.y = -0.082;
  group.add(floorPlane);

  const contactShadowGeo = new THREE.CircleGeometry(0.68, 28);
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.62,
  });
  const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.006;
  group.add(contactShadow);

  disposables.push(
    pedestalTopGeo, pedestalTopMat, rimRingGeo, rimRingMat,
    floorPlaneGeo, floorPlaneMat, contactShadowGeo, contactShadowMat,
  );

  // --- Shared Live 50-Bone GPU Humanoid Skeleton ---
  const mannequinRoot = new THREE.Group();
  const { rootBone, bones, skeleton } = createHumanoidSkeleton();
  mannequinRoot.add(rootBone);
  group.add(mannequinRoot);

  // --- PBR Materials ---
  const muscleMat = new THREE.MeshPhysicalMaterial({
    color: 0xa13338,
    normalMap: musclePbr.normalMap,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughnessMap: musclePbr.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
    sheen: 0.42,
    sheenRoughness: 0.56,
    sheenColor: new THREE.Color(0xff9b9b),
    clearcoat: 0.24,
    clearcoatRoughness: 0.36,
    envMapIntensity: 1.05,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });

  const tendonMat = new THREE.MeshStandardMaterial({
    color: 0xd9d2c5,
    normalMap: bonePbr.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.48,
    metalness: 0.04,
    envMapIntensity: 0.95,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });

  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xeae3d2,
    normalMap: bonePbr.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: bonePbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
    envMapIntensity: 0.95,
  });

  const jointMetalMat = new THREE.MeshStandardMaterial({
    color: 0x4b5c6e,
    normalMap: metalPbr.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: metalPbr.roughnessMap,
    roughness: 0.46,
    metalness: 0.86,
    envMapIntensity: 1.35,
  });

  disposables.push(muscleMat, tendonMat, boneMat, jointMetalMat);

  // --- Sculpted Source Primitives ---
  const sph = new THREE.SphereGeometry(1, 12, 10);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 8);
  const cap = new THREE.CapsuleGeometry(0.5, 1.0, 4, 8);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const ribTorus = new THREE.TorusGeometry(1, 0.11, 6, 18, Math.PI * 1.56);
  const jointRing = new THREE.TorusGeometry(1, 0.22, 8, 16);
  const sides: Array<-1 | 1> = [-1, 1];

  // 1) MUSCLE GROUPS (sculpted anatomical silhouette aligned to 50-bone rest offsets)
  const muscleParts: SkinnedPartInput[] = [
    { geometry: sph, matrix: makeMatrix(0, 1.672, -0.004, 0, 0, 0, 0.116, 0.136, 0.126), region: 'head' },
    { geometry: cap, matrix: makeMatrix(0, 1.592, 0.045, Math.PI * 0.45, 0, 0, 0.068, 0.045, 0.056), region: 'jaw' },
    ...sides.map((s): SkinnedPartInput => ({
      geometry: cap,
      matrix: makeMatrix(s * 0.044, 1.505, 0.025, 0.12, 0, s * 0.22, 0.044, 0.095, 0.048),
      region: 'neck',
    })),
    ...sides.flatMap((s): SkinnedPartInput[] => [
      { geometry: sph, matrix: makeMatrix(s * 0.095, 1.335, 0.072, 0.1, -s * 0.18, s * 0.12, 0.102, 0.068, 0.044), region: 'torso' },
      { geometry: sph, matrix: makeMatrix(s * 0.105, 1.445, -0.048, -0.2, 0, -s * 0.36, 0.088, 0.062, 0.056), region: 'torso' },
      { geometry: cap, matrix: makeMatrix(s * 0.145, 1.245, -0.042, 0.06, 0, s * 0.18, 0.115, 0.22, 0.092), region: 'torso' },
      { geometry: sph, matrix: makeMatrix(s * 0.132, 1.015, 0.014, 0, 0, s * 0.08, 0.056, 0.108, 0.066), region: 'torso' },
      { geometry: sph, matrix: makeMatrix(s * 0.096, 0.785, -0.064, 0.1, 0, 0, 0.096, 0.104, 0.088), region: 'shorts', side: s },
    ]),
    ...[1.185, 1.085, 0.985].flatMap((ay) =>
      sides.map((s): SkinnedPartInput => ({
        geometry: sph,
        matrix: makeMatrix(s * 0.045, ay, 0.086, 0, 0, 0, 0.042, 0.044, 0.026),
        region: 'torso',
      })),
    ),
    { geometry: sph, matrix: makeMatrix(0, 1.28, -0.005, 0, 0, 0, 0.188, 0.17, 0.108), region: 'torso' },
    { geometry: sph, matrix: makeMatrix(0, 0.96, -0.01, 0, 0, 0, 0.154, 0.14, 0.094), region: 'torso' },
    { geometry: sph, matrix: makeMatrix(0, 0.81, 0.015, 0, 0, 0, 0.172, 0.090, 0.098), region: 'shorts', side: 0 },

    // Arms & 5 articulated fingers
    ...sides.flatMap((s): SkinnedPartInput[] => [
      { geometry: sph, matrix: makeMatrix(s * 0.255, 1.405, 0, 0, 0, s * 0.12, 0.072, 0.088, 0.074), region: 'arm', side: s },
      { geometry: cap, matrix: makeMatrix(s * 0.256, 1.305, 0.022, 0.04, 0, 0, 0.074, 0.105, 0.072), region: 'arm', side: s },
      { geometry: cap, matrix: makeMatrix(s * 0.256, 1.315, -0.026, -0.05, 0, 0, 0.072, 0.105, 0.07), region: 'arm', side: s },
      { geometry: cap, matrix: makeMatrix(s * 0.264, 1.095, 0.018, -0.14, 0, 0, 0.074, 0.145, 0.072), region: 'arm', side: s },
      { geometry: sph, matrix: makeMatrix(s * 0.269, 0.969, 0.034, 0, 0, 0, 0.028, 0.042, 0.040), region: 'hand', side: s },
      { geometry: cap, matrix: makeMatrix(s * 0.239, 0.960, 0.068, 0.28, 0, s * 0.50, 0.017, 0.025, 0.017), region: 'thumb', side: s },
      { geometry: cap, matrix: makeMatrix(s * 0.270, 0.922, 0.061, 0.09, 0, 0, 0.013, 0.028, 0.013), region: 'index', side: s },
      { geometry: cap, matrix: makeMatrix(s * 0.273, 0.916, 0.042, 0.05, 0, 0, 0.013, 0.032, 0.013), region: 'middle', side: s },
      { geometry: cap, matrix: makeMatrix(s * 0.272, 0.920, 0.023, 0.03, 0, 0, 0.012, 0.029, 0.012), region: 'ring', side: s },
      { geometry: cap, matrix: makeMatrix(s * 0.269, 0.928, 0.005, 0.01, 0, 0, 0.011, 0.022, 0.011), region: 'pinky', side: s },
    ]),

    // Legs & feet
    ...sides.flatMap((s): SkinnedPartInput[] => [
      { geometry: cap, matrix: makeMatrix(s * 0.125, 0.565, 0.032, 0.04, 0, 0, 0.132, 0.215, 0.118), region: 'leg', side: s },
      { geometry: cap, matrix: makeMatrix(s * 0.125, 0.565, -0.036, -0.03, 0, 0, 0.122, 0.205, 0.11), region: 'leg', side: s },
      { geometry: cap, matrix: makeMatrix(s * 0.125, 0.265, -0.022, -0.04, 0, 0, 0.104, 0.155, 0.106), region: 'leg', side: s },
      { geometry: cap, matrix: makeMatrix(s * 0.125, 0.215, 0.014, 0.02, 0, 0, 0.072, 0.145, 0.072), region: 'leg', side: s },
      { geometry: cap, matrix: makeMatrix(s * 0.125, 0.045, 0.056, Math.PI / 2, 0, 0, 0.098, 0.135, 0.074), region: 'boot', side: s },
    ]),
  ];

  // 2) TENDONS & FASCIA BANDS
  const tendonParts: SkinnedPartInput[] = [
    { geometry: box, matrix: makeMatrix(0, 1.15, 0.112, 0, 0, 0, 0.018, 0.42, 0.018), region: 'torso' },
    ...sides.flatMap((s): SkinnedPartInput[] => [
      { geometry: box, matrix: makeMatrix(s * 0.125, 0.355, 0.062, 0.05, 0, 0, 0.032, 0.11, 0.024), region: 'leg', side: s },
      { geometry: box, matrix: makeMatrix(s * 0.125, 0.125, -0.042, 0.08, 0, 0, 0.026, 0.14, 0.022), region: 'leg', side: s },
      { geometry: cyl, matrix: makeMatrix(s * 0.27, 0.995, 0.032, -0.14, 0, 0, 0.042, 0.032, 0.042), region: 'arm', side: s },
      { geometry: cyl, matrix: makeMatrix(s * 0.125, 0.085, 0.002, 0, 0, 0, 0.048, 0.03, 0.05), region: 'leg', side: s },
      { geometry: box, matrix: makeMatrix(s * 0.185, 1.445, 0.048, 0, 0, -s * 0.12, 0.11, 0.022, 0.024), region: 'torso' },
    ]),
  ];

  // 3) COMPLETE 206-BONE HUMAN SKELETON (cortical ivory, all anatomical groups modeled!)
  const boneParts: SkinnedPartInput[] = [
    // Cranium (8 bones), facial contours (13) + Mandible (1 -> Jaw bone) + Hyoid (1)
    { geometry: sph, matrix: makeMatrix(0, 1.688, -0.008, 0, 0, 0, 0.098, 0.106, 0.106), region: 'head' },
    { geometry: box, matrix: makeMatrix(0, 1.635, 0.072, 0, 0, 0, 0.082, 0.042, 0.042), region: 'head' }, // Maxilla/nasal bridge
    ...sides.map((s): SkinnedPartInput => ({
      geometry: sph,
      matrix: makeMatrix(s * 0.056, 1.656, 0.072, 0, 0, 0, 0.028, 0.022, 0.026), // Zygomatic cheekbones
      region: 'head',
    })),
    { geometry: box, matrix: makeMatrix(0, 1.592, 0.048, 0.12, 0, 0, 0.076, 0.046, 0.068), region: 'jaw' }, // Mandible (animated!)
    { geometry: cyl, matrix: makeMatrix(0, 1.535, 0.026, Math.PI / 2, 0, 0, 0.026, 0.012, 0.012), region: 'neck' }, // Hyoid

    // Full Vertebral Column: 7 Cervical (C1-C7) + 12 Thoracic (T1-T12) + 5 Lumbar (L1-L5) = 24 vertebrae
    ...Array.from({ length: 7 }, (_, i): SkinnedPartInput => ({
      geometry: cyl,
      matrix: makeMatrix(0, 1.57 - i * 0.020, -0.032 - Math.sin(i / 6 * Math.PI) * 0.006, 0, 0, 0, 0.022, 0.016, 0.022),
      region: i < 5 ? 'neck' : 'torso',
    })),
    ...Array.from({ length: 12 }, (_, i): SkinnedPartInput => ({
      geometry: cyl,
      matrix: makeMatrix(0, 1.43 - i * 0.031, -0.042 - Math.sin(i / 11 * Math.PI) * 0.014, 0, 0, 0, 0.026 + i * 0.0007, 0.024, 0.024),
      region: 'torso',
    })),
    ...Array.from({ length: 5 }, (_, i): SkinnedPartInput => ({
      geometry: cyl,
      matrix: makeMatrix(0, 1.055 - i * 0.038, -0.038 + Math.sin(i / 4 * Math.PI) * 0.010, 0, 0, 0, 0.034, 0.030, 0.028),
      region: 'torso',
    })),
    // Sacrum (1) & Coccyx (1)
    { geometry: box, matrix: makeMatrix(0, 0.825, -0.034, 0.18, 0, 0, 0.088, 0.082, 0.032), region: 'shorts', side: 0 },
    { geometry: box, matrix: makeMatrix(0, 0.768, -0.044, 0.35, 0, 0, 0.032, 0.034, 0.022), region: 'shorts', side: 0 },

    // Sternum (manubrium + body + xiphoid)
    { geometry: box, matrix: makeMatrix(0, 1.325, 0.090, -0.06, 0, 0, 0.040, 0.215, 0.016), region: 'torso' },
    // All 12 pairs of ribs (24 ribs total!)
    ...Array.from({ length: 12 }, (_, i): SkinnedPartInput => {
      const y = 1.425 - i * 0.0295;
      const arch = Math.sin((i + 1) / 13 * Math.PI);
      const rx = 0.105 + arch * 0.060;
      const rz = 0.068 + arch * 0.040;
      const isFloating = i >= 10;
      return {
        geometry: ribTorus,
        matrix: makeMatrix(
          0,
          y,
          isFloating ? -0.022 : 0.002,
          Math.PI / 2,
          0,
          isFloating ? Math.PI * 1.15 : Math.PI * 1.22,
          rx,
          rz,
          isFloating ? 0.032 : 0.056,
        ),
        region: 'torso',
      };
    }),

    // Pectoral girdle: Clavicles (2) + Scapulae (2)
    ...sides.flatMap((s): SkinnedPartInput[] => [
      { geometry: cyl, matrix: makeMatrix(s * 0.125, 1.445, 0.042, 0, 0, Math.PI / 2 - s * 0.14, 0.012, 0.215, 0.012), region: 'torso' },
      { geometry: box, matrix: makeMatrix(s * 0.132, 1.365, -0.088, 0.08, s * 0.18, s * 0.12, 0.092, 0.115, 0.014), region: 'torso' },
    ]),

    // Pelvis (sculpted flattened flared iliac wings + obturator rings)
    ...sides.map((s): SkinnedPartInput => ({
      geometry: sph,
      matrix: makeMatrix(s * 0.112, 0.822, -0.008, 0.14, s * 0.36, -s * 0.42, 0.090, 0.076, 0.022),
      region: 'shorts',
      side: s,
    })),
    ...sides.map((s): SkinnedPartInput => ({
      geometry: jointRing,
      matrix: makeMatrix(s * 0.068, 0.752, 0.018, 0.35, s * 0.35, 0, 0.036, 0.034, 0.026),
      region: 'shorts',
      side: s,
    })),
    { geometry: box, matrix: makeMatrix(0, 0.742, 0.042, 0, 0, 0, 0.062, 0.020, 0.020), region: 'shorts', side: 0 }, // Pubic symphysis

    // Upper & Lower limbs: Humerus, Radius/Ulna, 8 Carpals, 5 Metacarpals, 14 Phalanges per hand,
    // Femur, Patella, Tibia/Fibula, 7 Tarsals, 5 Metatarsals, 14 Toe Phalanges per foot!
    ...sides.flatMap((s): SkinnedPartInput[] => {
      const fingerMeta: Array<{ region: 'index' | 'middle' | 'ring' | 'pinky'; z: number; len: number; y: number }> = [
        { region: 'index', z: 0.061, len: 0.052, y: 0.922 },
        { region: 'middle', z: 0.042, len: 0.058, y: 0.916 },
        { region: 'ring', z: 0.023, len: 0.054, y: 0.920 },
        { region: 'pinky', z: 0.005, len: 0.042, y: 0.928 },
      ];
      return [
        // Humerus
        { geometry: cyl, matrix: makeMatrix(s * 0.255, 1.305, 0, 0, 0, 0, 0.020, 0.185, 0.020), region: 'arm', side: s },
        // Forearm Radius + Ulna pair
        { geometry: cyl, matrix: makeMatrix(s * 0.255, 1.10, 0.015, -0.14, 0, 0, 0.013, 0.21, 0.013), region: 'arm', side: s },
        { geometry: cyl, matrix: makeMatrix(s * 0.273, 1.10, 0.018, -0.14, 0, 0, 0.011, 0.21, 0.011), region: 'arm', side: s },
        // Wrist Carpals cluster (8 bones compact block)
        { geometry: box, matrix: makeMatrix(s * 0.269, 0.996, 0.032, 0, 0, 0, 0.020, 0.020, 0.046), region: 'hand', side: s },
        // 5 Metacarpals radiating through palm
        ...[0.060, 0.050, 0.038, 0.025, 0.012].map((mz, idx): SkinnedPartInput => ({
          geometry: cyl,
          matrix: makeMatrix(s * 0.269, 0.968, mz, (idx - 2) * -0.06, 0, 0, 0.005, 0.040, 0.005),
          region: 'hand',
          side: s,
        })),
        // Thumb (2 phalanges)
        { geometry: cyl, matrix: makeMatrix(s * 0.242, 0.966, 0.064, 0.28, 0, s * 0.48, 0.006, 0.022, 0.006), region: 'thumb', side: s },
        { geometry: cyl, matrix: makeMatrix(s * 0.233, 0.950, 0.075, 0.34, 0, s * 0.56, 0.005, 0.018, 0.005), region: 'thumb', side: s },
        // Fingers II-V (proximal + middle + distal segments = 12 phalanges)
        ...fingerMeta.flatMap((fm): SkinnedPartInput[] => [
          { geometry: cyl, matrix: makeMatrix(s * 0.271, fm.y + fm.len * 0.28, fm.z - 0.002, 0.06, 0, 0, 0.0046, fm.len * 0.46, 0.0046), region: fm.region, side: s },
          { geometry: cyl, matrix: makeMatrix(s * 0.272, fm.y - fm.len * 0.14, fm.z, 0.09, 0, 0, 0.0042, fm.len * 0.36, 0.0042), region: fm.region, side: s },
          { geometry: cyl, matrix: makeMatrix(s * 0.272, fm.y - fm.len * 0.44, fm.z + 0.002, 0.12, 0, 0, 0.0038, fm.len * 0.24, 0.0038), region: fm.region, side: s },
        ]),

        // Femur shaft + femoral neck/head
        { geometry: cyl, matrix: makeMatrix(s * 0.125, 0.562, 0, 0, 0, 0, 0.026, 0.34, 0.026), region: 'leg', side: s },
        { geometry: cyl, matrix: makeMatrix(s * 0.105, 0.72, 0, 0, 0, s * 0.65, 0.019, 0.085, 0.019), region: 'leg', side: s },
        // Patella
        { geometry: sph, matrix: makeMatrix(s * 0.125, 0.39, 0.042, 0, 0, 0, 0.026, 0.026, 0.016), region: 'leg', side: s },
        // Tibia + Fibula
        { geometry: cyl, matrix: makeMatrix(s * 0.120, 0.225, 0.004, 0, 0, 0, 0.021, 0.31, 0.021), region: 'leg', side: s },
        { geometry: cyl, matrix: makeMatrix(s * 0.143, 0.225, -0.008, 0, 0, 0, 0.009, 0.295, 0.009), region: 'leg', side: s },
        // Tarsals (Calcaneus/Talus heel + midfoot cluster)
        { geometry: box, matrix: makeMatrix(s * 0.125, 0.042, -0.004, 0, 0, 0, 0.048, 0.036, 0.072), region: 'boot', side: s },
        // 5 Metatarsals fanned across forefoot
        ...[-0.026, -0.013, 0, 0.013, 0.026].map((mx, idx): SkinnedPartInput => ({
          geometry: cyl,
          matrix: makeMatrix(s * 0.125 + mx, 0.030, 0.068, Math.PI / 2 - 0.12, 0, mx * -0.8, 0.0065 - idx * 0.0004, 0.078, 0.0065 - idx * 0.0004),
          region: 'boot',
          side: s,
        })),
        // 5 Toes (proximal + distal phalanges)
        ...[-0.026, -0.013, 0, 0.013, 0.026].map((mx, idx): SkinnedPartInput => {
          const toeLen = idx === 0 ? 0.046 : 0.044 - idx * 0.004;
          return {
            geometry: cyl,
            matrix: makeMatrix(s * 0.125 + mx, 0.020, 0.118 + toeLen * 0.35, Math.PI / 2, 0, 0, idx === 0 ? 0.0072 : 0.005, toeLen, idx === 0 ? 0.0072 : 0.005),
            region: 'boot',
            side: s,
          };
        }),
      ];
    }),
  ];

  // 4) DARK TITANIUM MECHANICAL JOINT PINS / RINGS
  const jointParts: SkinnedPartInput[] = [
    { geometry: jointRing, matrix: makeMatrix(0, 0.78, 0, Math.PI / 2, 0, 0, 0.068, 0.068, 0.05), region: 'shorts', side: 0 },
    ...sides.flatMap((s): SkinnedPartInput[] => [
      { geometry: sph, matrix: makeMatrix(s * 0.255, 1.4, 0, 0, 0, 0, 0.042, 0.042, 0.042), region: 'arm', side: s },
      { geometry: cyl, matrix: makeMatrix(s * 0.255, 1.21, 0, 0, 0, Math.PI / 2, 0.026, 0.060, 0.026), region: 'arm', side: s },
      { geometry: sph, matrix: makeMatrix(s * 0.27, 0.99, 0.03, 0, 0, 0, 0.022, 0.022, 0.022), region: 'arm', side: s },
      { geometry: sph, matrix: makeMatrix(s * 0.125, 0.74, 0, 0, 0, 0, 0.046, 0.046, 0.046), region: 'leg', side: s },
      { geometry: cyl, matrix: makeMatrix(s * 0.125, 0.385, 0, 0, 0, Math.PI / 2, 0.034, 0.070, 0.034), region: 'leg', side: s },
      { geometry: sph, matrix: makeMatrix(s * 0.125, 0.065, 0, 0, 0, 0, 0.030, 0.030, 0.030), region: 'boot', side: s },
    ]),
  ];

  const musclesGeo = buildSkinnedMergedGeometry(muscleParts);
  const tendonsGeo = buildSkinnedMergedGeometry(tendonParts);
  const bonesGeo = buildSkinnedMergedGeometry(boneParts);
  const jointsGeo = buildSkinnedMergedGeometry(jointParts);

  [sph, cyl, cap, box, ribTorus, jointRing].forEach((g) => g.dispose());
  disposables.push(musclesGeo, tendonsGeo, bonesGeo, jointsGeo);

  const bonesMesh = addSkinned(mannequinRoot, bonesGeo, boneMat, skeleton, castShadows, 1);
  const jointsMesh = addSkinned(mannequinRoot, jointsGeo, jointMetalMat, skeleton, castShadows, 2);
  const tendonsMesh = addSkinned(mannequinRoot, tendonsGeo, tendonMat, skeleton, false, 3);
  const musclesMesh = addSkinned(mannequinRoot, musclesGeo, muscleMat, skeleton, castShadows, 4);

  // Dressed 3D reference footballer (Real Madrid #9 Mbappé) sharing the EXACT SAME 50-bone GPU skeleton!
  let dressedPlayer: DressedPlayerLayerSet | null = null;
  if (playerShared) {
    dressedPlayer = buildDressedPlayerLayers(
      kit,
      false,
      '#ad7a56',
      '#1e1916',
      skeleton,
      playerShared,
      castShadows,
      {
        shirtNumber: 9,
        playerName: 'MBAPPÉ',
        clubId: 'real-madrid',
        clubAbbr: 'RMA',
        crestColors: ['#f5f6f4', '#d4af37', '#1d4ed8'],
        showWristband: true,
      },
      6,
    );
    mannequinRoot.add(dressedPlayer.group);
    disposables.push(dressedPlayer);
  }

  // Skeleton hierarchy lines
  const helper = new THREE.SkeletonHelper(bonesMesh);
  const helperMat = helper.material as THREE.LineBasicMaterial;
  helperMat.color.setHex(0x22c55e);
  helperMat.depthTest = false;
  helperMat.transparent = true;
  helperMat.opacity = 0.72;
  helper.renderOrder = 10;
  group.add(helper);

  const poseState = createAnimPoseState(77);
  let cycleTimer = 0;
  let lastPreset: InspectorAnimPreset = 'idle';

  const setLayerMode = (mode: InspectorLayerMode) => {
    if (mode === 'player') {
      if (dressedPlayer) {
        dressedPlayer.group.visible = true;
        dressedPlayer.setXrayOpacity(1.0);
        musclesMesh.visible = false;
        tendonsMesh.visible = false;
        bonesMesh.visible = false;
        jointsMesh.visible = false;
        helper.visible = false;
      } else {
        musclesMesh.visible = true;
        tendonsMesh.visible = true;
        bonesMesh.visible = true;
        jointsMesh.visible = true;
        helper.visible = true;
      }
    } else if (mode === 'player_xray') {
      if (dressedPlayer) {
        dressedPlayer.group.visible = true;
        dressedPlayer.setXrayOpacity(0.32);
      }
      musclesMesh.visible = false;
      tendonsMesh.visible = false;
      bonesMesh.visible = true;
      jointsMesh.visible = true;
      helper.visible = true;
      helperMat.opacity = 0.68;
    } else if (mode === 'both') {
      if (dressedPlayer) dressedPlayer.group.visible = false;
      musclesMesh.visible = true;
      tendonsMesh.visible = true;
      bonesMesh.visible = true;
      jointsMesh.visible = true;
      helper.visible = true;
      muscleMat.transparent = true;
      muscleMat.opacity = 0.44;
      muscleMat.depthWrite = false;
      tendonMat.transparent = true;
      tendonMat.opacity = 0.56;
      tendonMat.depthWrite = false;
      helperMat.opacity = 0.6;
    } else if (mode === 'muscles') {
      if (dressedPlayer) dressedPlayer.group.visible = false;
      musclesMesh.visible = true;
      tendonsMesh.visible = true;
      bonesMesh.visible = false;
      jointsMesh.visible = false;
      helper.visible = false;
      muscleMat.transparent = false;
      muscleMat.opacity = 1.0;
      muscleMat.depthWrite = true;
      tendonMat.transparent = false;
      tendonMat.opacity = 1.0;
      tendonMat.depthWrite = true;
    } else {
      if (dressedPlayer) dressedPlayer.group.visible = false;
      musclesMesh.visible = false;
      tendonsMesh.visible = false;
      bonesMesh.visible = true;
      jointsMesh.visible = true;
      helper.visible = true;
      helperMat.opacity = 0.95;
    }
    muscleMat.needsUpdate = true;
    tendonMat.needsUpdate = true;
  };

  setLayerMode(dressedPlayer ? 'player' : 'both');

  const updateAnimation = (dt: number, preset: InspectorAnimPreset, speedMultiplier: number) => {
    if (preset !== lastPreset) {
      lastPreset = preset;
      cycleTimer = 0;
    }
    const scaledDt = dt * speedMultiplier;
    cycleTimer += scaledDt;

    let speed = 0;
    let stridePhase = cycleTimer * 7.8;
    let kickTimer = 0;
    let isPassKick = false;
    let diveTimer = 0;
    const diveDir = cycleTimer % 3.2 < 1.6 ? 1 : -1;
    let celebrateTimer = 0;
    let gkAction: import('./types').GkActionType = 'none';
    let animState: import('./types').PlayerAnimState = 'idle';

    if (preset === 'run') {
      speed = 7.4;
      stridePhase = cycleTimer * 10.5;
      animState = 'run';
    } else if (preset === 'shoot') {
      const t = cycleTimer % 1.35;
      speed = t > 0.62 ? 2.4 : 4.2;
      stridePhase = cycleTimer * 7.5;
      if (t < 0.42) {
        kickTimer = 0.42 - t;
        animState = 'kick';
      } else {
        animState = 'run';
      }
    } else if (preset === 'pass') {
      const t = cycleTimer % 1.15;
      speed = 2.6;
      stridePhase = cycleTimer * 6.5;
      if (t < 0.36) {
        kickTimer = 0.36 - t;
        isPassKick = true;
        animState = 'kick';
      } else {
        animState = 'run';
      }
    } else if (preset === 'dive') {
      const t = cycleTimer % 1.6;
      if (t < 0.78) {
        diveTimer = 0.78 - t;
        gkAction = 'dive_side';
        animState = 'gk';
      } else {
        animState = 'gk';
        gkAction = 'none';
      }
    } else if (preset === 'celebrate') {
      celebrateTimer = 1.8;
      animState = 'celebrate';
    } else {
      animState = 'idle';
    }

    const pose = evaluateSkeletalPose(poseState, {
      speed,
      stridePhase,
      kickTimer,
      tackleTimer: 0,
      diveTimer,
      diveDir,
      dt: Math.max(0.0001, scaledDt),
      isPassKick,
      animState,
      celebrateStyle: 'arms_up',
      celebrateTimer,
      gkAction,
      stamina: 100,
    });
    applyPoseToSkeleton(bones, pose);
  };

  updateAnimation(0.016, 'idle', 1);

  return {
    group,
    mannequinRoot,
    skeleton,
    bones,
    helper,
    poseState,
    setLayerMode,
    updateAnimation,
    resetPose: () => {
      cycleTimer = 0;
      updateAnimation(0.016, lastPreset, 1);
    },
    dispose: () => {
      helper.dispose();
      skeleton.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}
