import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  applyPoseToSkeleton,
  BONE_DEFS,
  BONE_NAMES,
  buildSkinnedMergedGeometry,
  createAnimPoseState,
  createHumanoidSkeleton,
  evaluateSkeletalPose,
  FOOT_SOLE_OFFSET,
  LEG_HIP_OFFSET_X,
  SHIN_LENGTH,
  solveTwoBoneArmIK,
  solveTwoBoneLegIK,
  THIGH_LENGTH,
} from './skeletonRig';

test('creates complete 50-bone live GPU anatomical humanoid skeleton hierarchy', () => {
  const { rootBone, bones, boneList, skeleton } = createHumanoidSkeleton();
  assert.equal(BONE_NAMES.length, 50);
  assert.equal(boneList.length, 50);
  assert.equal(skeleton.bones.length, 50);
  assert.equal(rootBone.name, 'Hips');

  // Verify every requested anatomical group exists including Jaw, all 5 individual fingers x2, and ToeTip
  for (const name of [
    'Hips', 'Spine', 'Spine1', 'Chest', 'UpperChest', 'Neck', 'Head', 'Jaw',
    'LeftShoulder', 'LeftUpperArm', 'LeftForeArm', 'LeftWrist', 'LeftHand',
    'LeftThumb1', 'LeftThumb2',
    'LeftIndex1', 'LeftIndex2',
    'LeftMiddle1', 'LeftMiddle2',
    'LeftRing1', 'LeftRing2',
    'LeftPinky1', 'LeftPinky2',
    'RightShoulder', 'RightUpperArm', 'RightForeArm', 'RightWrist', 'RightHand',
    'RightThumb1', 'RightThumb2',
    'RightIndex1', 'RightIndex2',
    'RightMiddle1', 'RightMiddle2',
    'RightRing1', 'RightRing2',
    'RightPinky1', 'RightPinky2',
    'LeftUpLeg', 'LeftLeg', 'LeftAnkle', 'LeftFoot', 'LeftToeBase', 'LeftToeTip',
    'RightUpLeg', 'RightLeg', 'RightAnkle', 'RightFoot', 'RightToeBase', 'RightToeTip',
  ] as const) {
    assert.ok(bones[name] instanceof THREE.Bone, `${name} must exist as THREE.Bone`);
  }

  for (const def of BONE_DEFS) {
    const bone = bones[def.name];
    assert.ok(bone instanceof THREE.Bone, `${def.name} must be a THREE.Bone`);
    if (def.parent) {
      assert.equal(bone.parent, bones[def.parent], `${def.name} parent must be ${def.parent}`);
    } else {
      assert.equal(bone.parent, null);
    }
  }
  skeleton.dispose();
});

test('skinning weights normalize strictly to 1.0 across all anatomical regions including jaw, wristband, and all 5 fingers', () => {
  const box = new THREE.BoxGeometry(0.3, 0.5, 0.25);
  const geo = buildSkinnedMergedGeometry([
    { geometry: box, matrix: new THREE.Matrix4().makeTranslation(0, 1.2, 0), region: 'torso' },
    { geometry: box, matrix: new THREE.Matrix4().makeTranslation(0, 1.5, 0), region: 'neck' },
    { geometry: box, matrix: new THREE.Matrix4().makeTranslation(0, 1.66, 0), region: 'head' },
    { geometry: box, matrix: new THREE.Matrix4().makeTranslation(0, 1.59, 0.04), region: 'jaw' },
    { geometry: box, matrix: new THREE.Matrix4().makeTranslation(-0.26, 1.15, 0), region: 'arm', side: -1 },
    { geometry: box, matrix: new THREE.Matrix4().makeTranslation(0.26, 1.15, 0), region: 'arm', side: 1 },
    { geometry: box, matrix: new THREE.Matrix4().makeTranslation(-0.268, 1.018, 0.03), region: 'wristband', side: -1 },
    { geometry: box, matrix: new THREE.Matrix4().makeTranslation(-0.27, 0.97, 0.03), region: 'hand', side: -1 },
    { geometry: box, matrix: new THREE.Matrix4().makeTranslation(0.24, 0.96, 0.07), region: 'thumb', side: 1 },
    { geometry: box, matrix: new THREE.Matrix4().makeTranslation(-0.27, 0.92, 0.06), region: 'index', side: -1 },
    { geometry: box, matrix: new THREE.Matrix4().makeTranslation(0.27, 0.92, 0.04), region: 'middle', side: 1 },
    { geometry: box, matrix: new THREE.Matrix4().makeTranslation(-0.27, 0.92, 0.02), region: 'ring', side: -1 },
    { geometry: box, matrix: new THREE.Matrix4().makeTranslation(0.27, 0.93, 0.005), region: 'pinky', side: 1 },
    { geometry: box, matrix: new THREE.Matrix4().makeTranslation(-0.125, 0.38, 0), region: 'leg', side: -1 },
    { geometry: box, matrix: new THREE.Matrix4().makeTranslation(0.125, 0.05, 0.05), region: 'boot', side: 1 },
    { geometry: box, matrix: new THREE.Matrix4().makeTranslation(0, 0.78, 0), region: 'shorts', side: 0 },
  ]);

  const idx = geo.getAttribute('skinIndex');
  const wt = geo.getAttribute('skinWeight');
  assert.ok(idx && wt);
  assert.equal(idx.itemSize, 4);
  assert.equal(wt.itemSize, 4);

  for (let i = 0; i < idx.count; i++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      const bi = idx.getComponent(i, k);
      const w = wt.getComponent(i, k);
      assert.ok(bi >= 0 && bi < BONE_NAMES.length, `invalid bone index ${bi}`);
      assert.ok(Number.isFinite(w) && w >= 0, `invalid skin weight ${w}`);
      sum += w;
    }
    assert.ok(Math.abs(sum - 1) < 1e-4, `weights must sum to 1, got ${sum}`);
  }

  geo.dispose();
  box.dispose();
});

test('two-bone analytical leg IK accurately places ankle and never hyperextends knee', () => {
  const targets: Array<[number, number, number]> = [
    [0, -0.58, 0],
    [0, -0.55, 0.22],
    [0.06, -0.60, -0.18],
    [0, -2.0, 0],
    [0, -0.05, 0],
  ];

  for (const [tx, ty, tz] of targets) {
    const ik = solveTwoBoneLegIK(tx, ty, tz, THIGH_LENGTH, SHIN_LENGTH, 0);
    assert.ok(Number.isFinite(ik.hipRotX) && Number.isFinite(ik.kneeRotX) && Number.isFinite(ik.ankleRotX));
    assert.ok(ik.kneeRotX >= 0, 'knee must never bend forward');

    if (Math.hypot(tx, ty, tz) < THIGH_LENGTH + SHIN_LENGTH - 0.02 && Math.hypot(tx, ty, tz) > 0.15) {
      const kneeY = -THIGH_LENGTH * Math.cos(ik.hipRotX);
      const kneeZ = -THIGH_LENGTH * Math.sin(ik.hipRotX);
      const shinAng = ik.hipRotX + ik.kneeRotX;
      const ankleY = kneeY - SHIN_LENGTH * Math.cos(shinAng);
      const ankleZ = kneeZ - SHIN_LENGTH * Math.sin(shinAng);
      assert.ok(Math.abs(ankleY - ty) < 0.03, `ankleY mismatch: got ${ankleY}, want ${ty}`);
      assert.ok(Math.abs(ankleZ - tz) < 0.03, `ankleZ mismatch: got ${ankleZ}, want ${tz}`);
      assert.ok(Math.abs(ik.hipRotX + ik.kneeRotX + ik.ankleRotX) < 1e-4);
    }
  }
});

test('two-bone arm IK bends elbow strictly forward without NaN', () => {
  const res = solveTwoBoneArmIK(0.05, -0.25, 0.18);
  assert.ok(Number.isFinite(res.shX) && Number.isFinite(res.shZ) && Number.isFinite(res.elbowX));
  assert.ok(res.elbowX <= 0, 'elbow must flex forward (<= 0)');
});

test('smooth blending, dominant foot, head ball tracking, 5-finger curls, jaw shout, and all football/GK moves', () => {
  const rig = createHumanoidSkeleton();
  const state = createAnimPoseState(1, 'left');

  const pIdle = evaluateSkeletalPose(state, { speed: 0, stridePhase: 0, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, dt: 0.016, facing: 0 });
  assert.ok(pIdle.hipPos.y > 0.65 && pIdle.hipPos.y < 0.85);

  const pSprint1 = evaluateSkeletalPose(state, { speed: 9.0, stridePhase: 1.2, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, dt: 0.016, facing: 0.25 });
  assert.ok(pSprint1.rot.UpperChest.x < 0.15 && pSprint1.rot.Spine.x > 0, 'multi-spine should blend smoothly into sprint');

  for (let i = 0; i < 30; i++) {
    evaluateSkeletalPose(state, { speed: 9.0, stridePhase: 1.2 + i * 0.25, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, dt: 0.016, facing: 0.25 + i * 0.04 });
  }
  assert.ok(state.current.rot.Chest.z !== 0, 'turning should bank torso naturally across spine chain');
  assert.ok(Math.abs(state.current.rot.LeftIndex1.z) > 0.45, 'index finger proximal should curl firmly while sprinting');
  assert.ok(Math.abs(state.current.rot.LeftPinky2.z) > 0.45, 'pinky finger distal should curl firmly while sprinting');
  assert.ok(state.current.rot.Jaw.x > 0.05, 'jaw opens slightly for intense sprint breathing');

  for (let i = 0; i < 15; i++) {
    evaluateSkeletalPose(state, { speed: Math.max(0.5, 9.0 - i * 0.65), stridePhase: 3.0 + i * 0.2, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, dt: 0.032, facing: 1.2 });
  }
  assert.ok(state.smoothAccel < -2.0, 'deceleration should register as negative smoothAccel');

  // Dominant foot: left-footed player uses left foot when ball is centered
  evaluateSkeletalPose(state, { speed: 3, stridePhase: 0, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, dt: 0.016 });
  evaluateSkeletalPose(state, { speed: 3, stridePhase: 0, kickTimer: 0.34, tackleTimer: 0, diveTimer: 0, diveDir: 1, dt: 0.016, preferredFoot: 'left', ballLocal: { x: 0, y: 0.11, z: 0.45 }, kickKind: 'power_shot' });
  assert.equal(state.activeKickLeg, -1, 'left-footed player should strike with left foot when ball is centered');

  // Ball strongly on right side overrides dominant foot to right foot
  evaluateSkeletalPose(state, { speed: 4, stridePhase: 0, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, dt: 0.016 });
  evaluateSkeletalPose(state, { speed: 4, stridePhase: 0, kickTimer: 0.34, tackleTimer: 0, diveTimer: 0, diveDir: 1, dt: 0.016, preferredFoot: 'left', ballLocal: { x: 0.32, y: 0.11, z: 0.45 }, kickKind: 'finesse_shot' });
  assert.equal(state.activeKickLeg, 1, 'ball strongly on right side should select right leg');

  // Ball-tracking head turns smoothly toward ball to the right
  const lookState = createAnimPoseState(2, 'right');
  for (let i = 0; i < 20; i++) {
    evaluateSkeletalPose(lookState, { speed: 0, stridePhase: 0, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, dt: 0.032, ballLocal: { x: 5, y: 0.5, z: 5 } });
  }
  assert.ok(lookState.current.rot.Head.y > 0.15 && lookState.current.rot.Neck.y > 0.1, 'head and neck must track the ball');

  // Every football & goalkeeper move runs cleanly without NaN
  const scenarios = [
    { speed: 1.5, stridePhase: 0.4, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, animState: 'walk' as const },
    { speed: 3.5, stridePhase: 0.8, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, animState: 'jog' as const },
    { speed: 8.5, stridePhase: 1.4, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, animState: 'sprint' as const },
    { speed: 5.0, stridePhase: 1.1, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, animState: 'dribble' as const },
    { speed: 1.2, stridePhase: 0.5, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, shielding: true, animState: 'shield' as const },
    { speed: 2.0, stridePhase: 0.5, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, receiveTimer: 0.18, animState: 'receive' as const },
    { speed: 3.0, stridePhase: 0.5, kickTimer: 0.2, tackleTimer: 0, diveTimer: 0, diveDir: 1, kickKind: 'short_pass' as const },
    { speed: 4.0, stridePhase: 0.5, kickTimer: 0.28, tackleTimer: 0, diveTimer: 0, diveDir: 1, kickKind: 'long_pass' as const },
    { speed: 4.0, stridePhase: 0.5, kickTimer: 0.18, tackleTimer: 0, diveTimer: 0, diveDir: 1, kickKind: 'first_time' as const },
    { speed: 5.0, stridePhase: 0.5, kickTimer: 0.3, tackleTimer: 0, diveTimer: 0, diveDir: 1, kickKind: 'power_shot' as const },
    { speed: 4.5, stridePhase: 0.5, kickTimer: 0.3, tackleTimer: 0, diveTimer: 0, diveDir: 1, kickKind: 'finesse_shot' as const },
    { speed: 2, stridePhase: 0.5, kickTimer: 0, tackleTimer: 0.22, diveTimer: 0, diveDir: 1 },
    { speed: 0, stridePhase: 0.8, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, fallTimer: 0.6 },
    { speed: 0, stridePhase: 0.8, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, fallTimer: 0.2 },
    { speed: 3, stridePhase: 1.5, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, headerTimer: 0.2 },
    { speed: 3, stridePhase: 1.5, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, animState: 'aerial_duel' as const },
    { speed: 4, stridePhase: 1.2, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, volleyTimer: 0.2 },
    { speed: 0, stridePhase: 2.0, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, celebrateTimer: 2.0, celebrateStyle: 'slide' as const },
    { speed: 0, stridePhase: 2.0, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, celebrateTimer: 2.0, celebrateStyle: 'arms_up' as const },
    { speed: 0, stridePhase: 2.0, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, celebrateTimer: 2.0, celebrateStyle: 'fist' as const },
    { speed: 0, stridePhase: 2.0, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, celebrateTimer: 2.0, celebrateStyle: 'group' as const },
    { speed: 0, stridePhase: 2.0, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, celebrateTimer: 2.0, celebrateStyle: 'crowd_run' as const },
    { speed: 0, stridePhase: 2.0, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, celebrateTimer: 2.0, celebrateStyle: 'individual' as const },
    { speed: 0, stridePhase: 0.4, kickTimer: 0, tackleTimer: 0, diveTimer: 0.5, diveDir: -1, gkAction: 'dive_high' as const },
    { speed: 0, stridePhase: 0.4, kickTimer: 0, tackleTimer: 0, diveTimer: 0.5, diveDir: 1, gkAction: 'save_low' as const },
    { speed: 0, stridePhase: 0.4, kickTimer: 0, tackleTimer: 0, diveTimer: 0.5, diveDir: 1, gkAction: 'scoop' as const },
    { speed: 0, stridePhase: 0.4, kickTimer: 0, tackleTimer: 0, diveTimer: 0.5, diveDir: -1, gkAction: 'parry' as const },
    { speed: 0, stridePhase: 0.4, kickTimer: 0, tackleTimer: 0, diveTimer: 0.5, diveDir: 1, gkAction: 'punch' as const },
    { speed: 0, stridePhase: 0.4, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, animState: 'gk' as const, gkAction: 'catch' as const },
    { speed: 0, stridePhase: 0.4, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, animState: 'gk' as const, gkAction: 'crouch' as const },
    { speed: 0, stridePhase: 0.4, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, animState: 'gk' as const, gkAction: 'stretch' as const },
    { speed: 0, stridePhase: 0.4, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, animState: 'gk' as const, gkAction: 'jump' as const },
    { speed: 0, stridePhase: 0.4, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, animState: 'gk' as const, gkAction: 'throw' as const },
    { speed: 2.1, stridePhase: 1.4, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, animState: 'gk' as const, gkAction: 'shuffle' as const },
    { speed: 0, stridePhase: 0.4, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, gkRecoverTimer: 0.3 },
    { speed: 0, stridePhase: 0.4, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, throwInTimer: 0.3 },
    { speed: 0, stridePhase: 0.4, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, protestTimer: 0.5 },
  ];

  for (const sc of scenarios) {
    const pose = evaluateSkeletalPose(state, { ...sc, dt: 0.032 });
    assert.ok(Number.isFinite(pose.hipPos.y));
    for (const name of BONE_NAMES) {
      const r = pose.rot[name];
      assert.ok(Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.z), `NaN on bone ${name}`);
    }
    applyPoseToSkeleton(rig.bones, pose);
  }

  // Celebration jaw opens clearly
  const celState = createAnimPoseState(5);
  const celPose = evaluateSkeletalPose(celState, { speed: 0, stridePhase: 1.0, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, celebrateTimer: 2.0, celebrateStyle: 'arms_up', dt: 0.016 });
  assert.ok(celPose.rot.Jaw.x > 0.15, 'celebration shout must open jaw');

  // Grounding check in idle: planted ankles stay flush at FOOT_SOLE_OFFSET
  const idleState = createAnimPoseState(0);
  const settled = evaluateSkeletalPose(idleState, { speed: 0, stridePhase: 0, kickTimer: 0, tackleTimer: 0, diveTimer: 0, diveDir: 1, dt: 0.016 });
  applyPoseToSkeleton(rig.bones, settled);
  rig.rootBone.updateMatrixWorld(true);
  const leftAnkle = new THREE.Vector3();
  const rightAnkle = new THREE.Vector3();
  rig.bones.LeftAnkle.getWorldPosition(leftAnkle);
  rig.bones.RightAnkle.getWorldPosition(rightAnkle);
  assert.ok(Math.abs(leftAnkle.y - FOOT_SOLE_OFFSET) < 0.04, `left ankle grounding y=${leftAnkle.y}`);
  assert.ok(Math.abs(rightAnkle.y - FOOT_SOLE_OFFSET) < 0.04, `right ankle grounding y=${rightAnkle.y}`);
  assert.ok(Math.abs(Math.abs(leftAnkle.x) - LEG_HIP_OFFSET_X) < 0.08);

  rig.skeleton.dispose();
});
