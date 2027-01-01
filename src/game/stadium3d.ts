import * as THREE from 'three';
import {
  GOAL_DEPTH,
  GOAL_HALF_W,
  GOAL_HEIGHT,
  PITCH_HALF_L,
  PITCH_HALF_W,
  PITCH_LENGTH,
  PITCH_WIDTH,
  POST_RADIUS,
} from './physics';
import type { GraphicsTierConfig } from './graphicsTiers';
import {
  createAdBoardTexture,
  createConcretePbrMaps,
  createCrowdTierTexture,
  createMetalPbrMaps,
  createNetTexture,
  createPitchTextures,
  createStadiumSkyTexture,
  createTurfWearTexture,
} from './textures';
import type { TimeOfDay } from './types';

interface GoalNetRig {
  sign: -1 | 1;
  backGeo: THREE.PlaneGeometry;
  backRest: Float32Array;
  sideLGeo: THREE.PlaneGeometry;
  sideLRest: Float32Array;
  sideRGeo: THREE.PlaneGeometry;
  sideRRest: Float32Array;
  topGeo: THREE.PlaneGeometry;
  topRest: Float32Array;
  rippleTimer: number;
  rippleX: number;
  rippleY: number;
  ripplePower: number;
}

export interface StadiumBuildResult {
  group: THREE.Group;
  crowdMesh: THREE.InstancedMesh;
  crowdBaseMatrices: Float32Array;
  flagsMesh: THREE.InstancedMesh;
  flagsBaseMatrices: Float32Array;
  pitchMat: THREE.MeshStandardMaterial;
  floodlightPanels: THREE.MeshBasicMaterial[];
  skyMat: THREE.MeshBasicMaterial;
  lightBeamsGroup: THREE.Group;
  setSkyMode: (mode: TimeOfDay) => void;
  setTierFeatures: (cfg: GraphicsTierConfig) => void;
  triggerGoalNetRipple: (goalSign: -1 | 1, impactX: number, impactY: number, power: number) => void;
  updateGoalNets: (dt: number, windStrength: number, enabled: boolean) => void;
  addTurfWearMark: (x: number, z: number, radius: number, rotY: number, enabled: boolean) => void;
  dispose: () => void;
}

/** Merges an organic tapered torso, rounded shoulder contour, and head sphere into one lightweight fan BufferGeometry. */
function buildSculptedFanGeometry(): THREE.BufferGeometry {
  const torso = new THREE.CylinderGeometry(0.24, 0.27, 0.74, 7);
  torso.scale(1.08, 1.0, 0.68);
  torso.translate(0, 0.37, 0);
  const shoulders = new THREE.SphereGeometry(0.26, 7, 5);
  shoulders.scale(1.22, 0.44, 0.68);
  shoulders.translate(0, 0.68, 0);
  const head = new THREE.SphereGeometry(0.175, 7, 5);
  head.translate(0, 0.94, 0);

  const mergeAttrs = (geos: THREE.BufferGeometry[]) => {
    const nonIdx = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    let total = 0;
    for (const g of nonIdx) total += g.getAttribute('position').count;
    const pos = new Float32Array(total * 3);
    const norm = new Float32Array(total * 3);
    let off = 0;
    for (const g of nonIdx) {
      const pa = g.getAttribute('position') as THREE.BufferAttribute;
      const na = g.getAttribute('normal') as THREE.BufferAttribute;
      pos.set(pa.array as Float32Array, off);
      norm.set(na.array as Float32Array, off);
      off += pa.count * 3;
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    nonIdx.forEach((g) => {
      if (!geos.includes(g)) g.dispose();
    });
    geos.forEach((g) => g.dispose());
    return merged;
  };
  return mergeAttrs([torso, shoulders, head]);
}

function makeCrowdRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildNetPanel(
  w: number,
  h: number,
  segW: number,
  segH: number,
): { geo: THREE.PlaneGeometry; rest: Float32Array } {
  const geo = new THREE.PlaneGeometry(w, h, segW, segH);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  return { geo, rest: new Float32Array(pos.array as Float32Array) };
}

function createBannerTexture(label: string, accent: string, subAccent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#07101f');
  grad.addColorStop(0.5, '#122238');
  grad.addColorStop(1, '#07101f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 8);
  ctx.fillStyle = subAccent;
  ctx.fillRect(0, 88, 512, 8);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 40px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createJumbotronTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 256, 96);
  g.addColorStop(0, '#061526');
  g.addColorStop(0.5, '#0b2940');
  g.addColorStop(1, '#061526');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#38ffbe';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = '#38ffbe';
  ctx.font = '900 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EFOTBAL 26', 128, 42);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText('EN VIVO • ESTADIO', 128, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildStadium3D(
  maxAnisotropy: number,
  homePrimary: string,
  awayPrimary: string,
  receiveShadows: boolean,
  initialSkyMode: TimeOfDay = 'night',
): StadiumBuildResult {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const rng = makeCrowdRng(202607);

  // Outer perimeter ground apron (dark slate/emerald running track feel)
  const outerGeo = new THREE.PlaneGeometry(460, 460);
  const outerMat = new THREE.MeshStandardMaterial({ color: 0x0f1822, roughness: 0.96, metalness: 0.04 });
  const outer = new THREE.Mesh(outerGeo, outerMat);
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.09;
  group.add(outer);
  disposables.push(outerGeo, outerMat);

  // Synthetic dark-slate perimeter track apron framing the pitch
  const apronW = PITCH_WIDTH + 22;
  const apronL = PITCH_LENGTH + 26;
  const apronGeo = new THREE.PlaneGeometry(apronW, apronL);
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x16222c, roughness: 0.88, metalness: 0.08 });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.04;
  apron.receiveShadow = receiveShadows;
  group.add(apron);
  disposables.push(apronGeo, apronMat);

  const metalPbr = createMetalPbrMaps(maxAnisotropy, 2, 2);
  const concretePbr = createConcretePbrMaps(maxAnisotropy, 6, 2);
  disposables.push(metalPbr, concretePbr);

  // Pitch turf plane with deep mowed stripes, cross-cut nap sheen & strong grass normal map
  const { albedo, roughness, normalMap } = createPitchTextures(maxAnisotropy);
  const pitchGeo = new THREE.PlaneGeometry(
    PITCH_WIDTH * (1024 / (1024 - 192)),
    PITCH_LENGTH * (1536 / (1536 - 220)),
  );
  const pitchMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: albedo,
    normalMap,
    normalScale: new THREE.Vector2(0.56, 0.56),
    roughnessMap: roughness,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.62,
  });
  const pitch = new THREE.Mesh(pitchGeo, pitchMat);
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = receiveShadows;
  group.add(pitch);
  disposables.push(pitchGeo, pitchMat, albedo, roughness, normalMap);

  // Recycled 36-slot turf wear/scuff decal pool (activated by tackles on High/Ultra tiers)
  const MAX_WEAR_MARKS = 36;
  const wearTex = createTurfWearTexture();
  const wearGeo = new THREE.PlaneGeometry(1.4, 0.72);
  wearGeo.rotateX(-Math.PI / 2);
  const wearMat = new THREE.MeshBasicMaterial({
    map: wearTex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const wearMesh = new THREE.InstancedMesh(wearGeo, wearMat, MAX_WEAR_MARKS);
  const hideMat = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MAX_WEAR_MARKS; i++) wearMesh.setMatrixAt(i, hideMat);
  wearMesh.instanceMatrix.needsUpdate = true;
  wearMesh.frustumCulled = false;
  wearMesh.renderOrder = 1;
  group.add(wearMesh);
  disposables.push(wearTex, wearGeo, wearMat);
  let wearCursor = 0;
  const _wearTmp = new THREE.Object3D();

  // Modern sculpted goalposts & animated subdivided nets
  const postMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f7fa,
    normalMap: metalPbr.normalMap,
    normalScale: new THREE.Vector2(0.26, 0.26),
    roughnessMap: metalPbr.roughnessMap,
    roughness: 0.58,
    metalness: 0.52,
    clearcoat: 0.5,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.24,
  });
  const netTex = createNetTexture();
  netTex.repeat.set(5, 3);
  netTex.wrapS = THREE.RepeatWrapping;
  netTex.wrapT = THREE.RepeatWrapping;
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    color: 0xf5f8fb,
    transparent: true,
    opacity: 0.86,
    side: THREE.DoubleSide,
    depthWrite: false,
    roughness: 0.72,
  });
  const postGeo = new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, GOAL_HEIGHT, 12);
  const barGeo = new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, GOAL_HALF_W * 2 + POST_RADIUS * 2, 12);
  const supGeo = new THREE.CylinderGeometry(0.052, 0.052, GOAL_DEPTH, 8);
  const stanchionGeo = new THREE.CylinderGeometry(0.042, 0.042, GOAL_HEIGHT + 0.2, 8);
  const basePlateGeo = new THREE.BoxGeometry(0.24, 0.04, 0.24);
  disposables.push(postMat, netTex, netMat, postGeo, barGeo, supGeo, stanchionGeo, basePlateGeo);

  const goalNets: GoalNetRig[] = [];
  for (const sign of [-1, 1] as const) {
    const gg = new THREE.Group();
    const gz = sign * PITCH_HALF_L;

    for (const side of [-1, 1]) {
      const lp = new THREE.Mesh(postGeo, postMat);
      lp.position.set(side * GOAL_HALF_W, GOAL_HEIGHT / 2, gz);
      lp.castShadow = receiveShadows;
      gg.add(lp);

      const bp = new THREE.Mesh(basePlateGeo, postMat);
      bp.position.set(side * GOAL_HALF_W, 0.02, gz);
      gg.add(bp);

      const tr = new THREE.Mesh(supGeo, postMat);
      tr.rotation.x = Math.PI / 2;
      tr.position.set(side * GOAL_HALF_W, GOAL_HEIGHT, gz + (sign * GOAL_DEPTH) / 2);
      gg.add(tr);

      const br = new THREE.Mesh(supGeo, postMat);
      br.rotation.x = Math.PI / 2;
      br.position.set(side * GOAL_HALF_W, 0.04, gz + (sign * GOAL_DEPTH) / 2);
      gg.add(br);

      // Angled rear D-frame tension stanchion
      const st = new THREE.Mesh(stanchionGeo, postMat);
      st.position.set(side * (GOAL_HALF_W + 0.06), GOAL_HEIGHT / 2, gz + sign * (GOAL_DEPTH + 0.14));
      st.rotation.x = sign * 0.11;
      gg.add(st);
    }
    const cb = new THREE.Mesh(barGeo, postMat);
    cb.rotation.z = Math.PI / 2;
    cb.position.set(0, GOAL_HEIGHT, gz);
    cb.castShadow = receiveShadows;
    gg.add(cb);

    const backBar = new THREE.Mesh(barGeo, postMat);
    backBar.scale.set(0.65, 1, 0.65);
    backBar.rotation.z = Math.PI / 2;
    backBar.position.set(0, 0.04, gz + sign * GOAL_DEPTH);
    gg.add(backBar);

    const backPanel = buildNetPanel(GOAL_HALF_W * 2, GOAL_HEIGHT, 12, 6);
    const bn = new THREE.Mesh(backPanel.geo, netMat);
    bn.position.set(0, GOAL_HEIGHT / 2, gz + sign * GOAL_DEPTH);
    gg.add(bn);

    const sideLPanel = buildNetPanel(GOAL_DEPTH, GOAL_HEIGHT, 6, 6);
    const snL = new THREE.Mesh(sideLPanel.geo, netMat);
    snL.rotation.y = Math.PI / 2;
    snL.position.set(-GOAL_HALF_W, GOAL_HEIGHT / 2, gz + (sign * GOAL_DEPTH) / 2);
    gg.add(snL);

    const sideRPanel = buildNetPanel(GOAL_DEPTH, GOAL_HEIGHT, 6, 6);
    const snR = new THREE.Mesh(sideRPanel.geo, netMat);
    snR.rotation.y = Math.PI / 2;
    snR.position.set(GOAL_HALF_W, GOAL_HEIGHT / 2, gz + (sign * GOAL_DEPTH) / 2);
    gg.add(snR);

    const topPanel = buildNetPanel(GOAL_HALF_W * 2, GOAL_DEPTH, 12, 5);
    const tn = new THREE.Mesh(topPanel.geo, netMat);
    tn.rotation.x = Math.PI / 2;
    tn.position.set(0, GOAL_HEIGHT, gz + (sign * GOAL_DEPTH) / 2);
    gg.add(tn);

    disposables.push(backPanel.geo, sideLPanel.geo, sideRPanel.geo, topPanel.geo);
    goalNets.push({
      sign,
      backGeo: backPanel.geo,
      backRest: backPanel.rest,
      sideLGeo: sideLPanel.geo,
      sideLRest: sideLPanel.rest,
      sideRGeo: sideRPanel.geo,
      sideRRest: sideRPanel.rest,
      topGeo: topPanel.geo,
      topRest: topPanel.rest,
      rippleTimer: 0,
      rippleX: 0,
      rippleY: GOAL_HEIGHT * 0.5,
      ripplePower: 0,
    });
    group.add(gg);
  }

  // 4 sculpted corner flags
  const flagPoleGeo = new THREE.CylinderGeometry(0.025, 0.03, 1.55, 8);
  const flagBaseGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.05, 10);
  const flagClothGeo = new THREE.PlaneGeometry(0.46, 0.3);
  flagClothGeo.translate(0.23, 0, 0);
  const flagPoleMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45, metalness: 0.25 });
  const cornerClothMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0x78350f,
    emissiveIntensity: 0.2,
    roughness: 0.68,
    side: THREE.DoubleSide,
  });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * PITCH_HALF_W;
      const cz = sz * PITCH_HALF_L;
      const base = new THREE.Mesh(flagBaseGeo, flagPoleMat);
      base.position.set(cx, 0.025, cz);
      const pole = new THREE.Mesh(flagPoleGeo, flagPoleMat);
      pole.position.set(cx, 0.775, cz);
      const cloth = new THREE.Mesh(flagClothGeo, cornerClothMat);
      cloth.position.set(cx, 1.38, cz);
      cloth.rotation.y = sx > 0 ? Math.PI : 0;
      group.add(base, pole, cloth);
    }
  }
  disposables.push(flagPoleGeo, flagBaseGeo, flagClothGeo, flagPoleMat, cornerClothMat);

  // LED perimeter advertising boards (leaving dugout/tunnel breaks cleanly framed)
  const adTex = createAdBoardTexture();
  const adMat = new THREE.MeshStandardMaterial({
    map: adTex,
    emissive: 0xffffff,
    emissiveMap: adTex,
    emissiveIntensity: 0.52,
    roughness: 0.26,
    metalness: 0.18,
    envMapIntensity: 1.0,
  });
  const eastAdGeo = new THREE.BoxGeometry(0.36, 1.08, PITCH_LENGTH + 9);
  const eastAd = new THREE.Mesh(eastAdGeo, adMat);
  eastAd.position.set(PITCH_HALF_W + 5.1, 0.54, 0);
  group.add(eastAd);

  // West touchline LED boards split cleanly around the 2 technical dugouts
  const westSegEndGeo = new THREE.BoxGeometry(0.36, 1.08, 36);
  const westSegMidGeo = new THREE.BoxGeometry(0.36, 1.08, 12);
  const westAdN = new THREE.Mesh(westSegEndGeo, adMat);
  westAdN.position.set(-(PITCH_HALF_W + 5.1), 0.54, -39.5);
  const westAdS = new THREE.Mesh(westSegEndGeo, adMat);
  westAdS.position.set(-(PITCH_HALF_W + 5.1), 0.54, 39.5);
  const westAdM = new THREE.Mesh(westSegMidGeo, adMat);
  westAdM.position.set(-(PITCH_HALF_W + 5.1), 0.54, 0);
  group.add(westAdN, westAdS, westAdM);

  const endAdGeo = new THREE.BoxGeometry(PITCH_WIDTH + 10.6, 1.08, 0.36);
  for (const sz of [-1, 1]) {
    const ad = new THREE.Mesh(endAdGeo, adMat);
    ad.position.set(0, 0.54, sz * (PITCH_HALF_L + 5.2));
    group.add(ad);
  }
  // Soft perimeter ground contact AO strips anchoring LED boards into the track apron
  const aoStripMat = new THREE.MeshBasicMaterial({
    color: 0x04090e,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const eastAoGeo = new THREE.PlaneGeometry(1.7, PITCH_LENGTH + 9.4);
  eastAoGeo.rotateX(-Math.PI / 2);
  const eastAo = new THREE.Mesh(eastAoGeo, aoStripMat);
  eastAo.position.set(PITCH_HALF_W + 4.45, 0.006, 0);
  const endAoGeo = new THREE.PlaneGeometry(PITCH_WIDTH + 10.8, 1.7);
  endAoGeo.rotateX(-Math.PI / 2);
  const northAo = new THREE.Mesh(endAoGeo, aoStripMat);
  northAo.position.set(0, 0.006, -(PITCH_HALF_L + 4.55));
  const southAo = new THREE.Mesh(endAoGeo, aoStripMat);
  southAo.position.set(0, 0.006, PITCH_HALF_L + 4.55);
  group.add(eastAo, northAo, southAo);
  disposables.push(adTex, adMat, eastAdGeo, westSegEndGeo, westSegMidGeo, endAdGeo, aoStripMat, eastAoGeo, endAoGeo);

  // Architectural materials
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x222a33,
    normalMap: concretePbr.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: concretePbr.roughnessMap,
    roughness: 0.98,
    metalness: 0.05,
    envMapIntensity: 0.75,
  });
  const darkRecessMat = new THREE.MeshBasicMaterial({ color: 0x05080d });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x0b1420,
    normalMap: metalPbr.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: metalPbr.roughnessMap,
    roughness: 0.85,
    metalness: 0.68,
    envMapIntensity: 1.18,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x3b4654,
    normalMap: metalPbr.normalMap,
    normalScale: new THREE.Vector2(0.34, 0.34),
    roughnessMap: metalPbr.roughnessMap,
    roughness: 0.72,
    metalness: 0.76,
    envMapIntensity: 1.25,
  });
  const vipGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x284360,
    emissive: 0x16293d,
    emissiveIntensity: 0.42,
    roughness: 0.14,
    metalness: 0.6,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const dugoutGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xaad4f5,
    transparent: true,
    opacity: 0.28,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 0.85,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const fHome = new THREE.MeshStandardMaterial({
    color: homePrimary,
    roughness: 0.42,
    metalness: 0.2,
    envMapIntensity: 1.0,
  });
  const fAway = new THREE.MeshStandardMaterial({
    color: awayPrimary,
    roughness: 0.42,
    metalness: 0.2,
    envMapIntensity: 1.0,
  });
  const fasciaGlowMat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf });
  const roofLedMat = new THREE.MeshBasicMaterial({ color: 0xeff8ff });
  disposables.push(
    concreteMat,
    darkRecessMat,
    roofMat,
    steelMat,
    vipGlassMat,
    dugoutGlassMat,
    fHome,
    fAway,
    fasciaGlowMat,
    roofLedMat,
  );

  // 2 glass team dugouts/benches behind the west (-X) technical areas (low height keeps TV camera 100% clear)
  const benchShellGeo = new THREE.BoxGeometry(2.1, 0.09, 8.8);
  const benchGlassBackGeo = new THREE.PlaneGeometry(8.8, 2.05);
  const benchGlassSideGeo = new THREE.PlaneGeometry(2.0, 2.05);
  const seatBoxGeo = new THREE.BoxGeometry(0.46, 0.56, 0.52);
  const seatHomeMat = new THREE.MeshStandardMaterial({ color: homePrimary, roughness: 0.5, metalness: 0.15 });
  const seatAwayMat = new THREE.MeshStandardMaterial({ color: awayPrimary, roughness: 0.5, metalness: 0.15 });
  disposables.push(benchShellGeo, benchGlassBackGeo, benchGlassSideGeo, seatBoxGeo, seatHomeMat, seatAwayMat);

  for (const [idx, cz] of [-13.5, 13.5].entries()) {
    const dg = new THREE.Group();
    const dx = -(PITCH_HALF_W + 6.3);
    dg.position.set(dx, 0, cz);
    const roof = new THREE.Mesh(benchShellGeo, steelMat);
    roof.position.set(0, 2.08, 0);
    dg.add(roof);
    const back = new THREE.Mesh(benchGlassBackGeo, dugoutGlassMat);
    back.rotation.y = Math.PI / 2;
    back.position.set(-1.0, 1.02, 0);
    dg.add(back);
    for (const end of [-1, 1]) {
      const sp = new THREE.Mesh(benchGlassSideGeo, dugoutGlassMat);
      sp.position.set(0, 1.02, end * 4.4);
      dg.add(sp);
    }
    const sm = idx === 0 ? seatHomeMat : seatAwayMat;
    for (let s = -3.2; s <= 3.2; s += 1.06) {
      const seat = new THREE.Mesh(seatBoxGeo, sm);
      seat.position.set(-0.45, 0.48, s);
      dg.add(seat);
    }
    group.add(dg);
  }

  // Grand recessed player tunnel on east (+X) center touchline (cleanly framed by flanking banners!)
  const tunnelArchGeo = new THREE.BoxGeometry(3.2, 3.85, 8.2);
  const tunnelHoleGeo = new THREE.BoxGeometry(2.6, 2.95, 5.4);
  const tunnelTrimGeo = new THREE.BoxGeometry(0.24, 3.45, 6.2);
  const tunnelTrimTopGeo = new THREE.BoxGeometry(0.28, 0.28, 6.6);
  const carpetGeo = new THREE.PlaneGeometry(5.6, 4.4);
  const carpetMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92, metalness: 0.0 });
  const tunnelGlowMat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf });
  const tunnelX = PITCH_HALF_W + 7.9;
  const tunnelArch = new THREE.Mesh(tunnelArchGeo, concreteMat);
  tunnelArch.position.set(tunnelX + 1.15, 1.92, 0);
  const tunnelHole = new THREE.Mesh(tunnelHoleGeo, darkRecessMat);
  tunnelHole.position.set(tunnelX + 0.05, 1.48, 0);
  const tunnelTrim = new THREE.Mesh(tunnelTrimGeo, steelMat);
  tunnelTrim.position.set(tunnelX - 0.35, 1.65, 0);
  const tunnelGlow = new THREE.Mesh(tunnelTrimTopGeo, tunnelGlowMat);
  tunnelGlow.position.set(tunnelX - 0.44, 3.42, 0);
  const carpet = new THREE.Mesh(carpetGeo, carpetMat);
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(PITCH_HALF_W + 6.7, 0.008, 0);
  group.add(tunnelArch, tunnelHole, tunnelTrim, tunnelGlow, carpet);
  disposables.push(
    tunnelArchGeo,
    tunnelHoleGeo,
    tunnelTrimGeo,
    tunnelTrimTopGeo,
    carpetGeo,
    carpetMat,
    tunnelGlowMat,
  );

  // Double-tier packed-crowd stadium bowl (East stand massive & dramatic; West stand set back so TV cameras stay clear!)
  const crowdSideHomeTex = createCrowdTierTexture(homePrimary, '#1e3a8a', maxAnisotropy, 101);
  crowdSideHomeTex.repeat.set(5, 1);
  const crowdSideAwayTex = createCrowdTierTexture(awayPrimary, '#0f172a', maxAnisotropy, 202);
  crowdSideAwayTex.repeat.set(5, 1);
  const crowdEndHomeTex = createCrowdTierTexture(homePrimary, '#1e3a8a', maxAnisotropy, 303);
  crowdEndHomeTex.repeat.set(4, 1);
  const crowdEndAwayTex = createCrowdTierTexture(awayPrimary, '#0f172a', maxAnisotropy, 404);
  crowdEndAwayTex.repeat.set(4, 1);

  const crowdMatHome = new THREE.MeshStandardMaterial({
    map: crowdSideHomeTex,
    roughness: 0.9,
    metalness: 0.02,
  });
  const crowdMatAway = new THREE.MeshStandardMaterial({
    map: crowdSideAwayTex,
    roughness: 0.9,
    metalness: 0.02,
  });
  const crowdMatEndHome = new THREE.MeshStandardMaterial({
    map: crowdEndHomeTex,
    roughness: 0.9,
    metalness: 0.02,
  });
  const crowdMatEndAway = new THREE.MeshStandardMaterial({
    map: crowdEndAwayTex,
    roughness: 0.9,
    metalness: 0.02,
  });
  disposables.push(
    crowdSideHomeTex,
    crowdSideAwayTex,
    crowdEndHomeTex,
    crowdEndAwayTex,
    crowdMatHome,
    crowdMatAway,
    crowdMatEndHome,
    crowdMatEndAway,
  );

  const bannerTexHome = createBannerTexture('EFOTBAL 26 • LOCAL', '#2dd4bf', homePrimary);
  const bannerTexAway = createBannerTexture('MUNDIAL 2026 • CLUBS', '#facc15', awayPrimary);
  const bannerMatHome = new THREE.MeshBasicMaterial({ map: bannerTexHome });
  const bannerMatAway = new THREE.MeshBasicMaterial({ map: bannerTexAway });
  const jumboTex = createJumbotronTexture();
  const jumboMat = new THREE.MeshBasicMaterial({ map: jumboTex });
  disposables.push(bannerTexHome, bannerTexAway, bannerMatHome, bannerMatAway, jumboTex, jumboMat);

  const buildSideStand = (side: -1 | 1) => {
    const startOffset = side === 1 ? PITCH_HALF_W + 8.6 : PITCH_HALF_W + 13.8;
    const standLen = PITCH_LENGTH + 30;
    const ribGeo = new THREE.BoxGeometry(20, 0.65, 0.75);
    disposables.push(ribGeo);

    // Lower retaining wall + sloped packed-crowd lower tier (backing wall stays strictly BEHIND the slope!)
    const lowerWallGeo = new THREE.BoxGeometry(1.0, 1.55, standLen);
    const lowerWall = new THREE.Mesh(lowerWallGeo, concreteMat);
    lowerWall.position.set(side * (startOffset - 0.3), 0.77, 0);
    const lowerSlopeLen = 14.5;
    const lowerSlopeGeo = new THREE.PlaneGeometry(standLen, lowerSlopeLen);
    const lowerSlope = new THREE.Mesh(lowerSlopeGeo, side === 1 ? crowdMatHome : crowdMatAway);
    lowerSlope.position.set(side * (startOffset + 6.4), 4.75, 0);
    lowerSlope.rotation.order = 'YXZ';
    lowerSlope.rotation.y = side === 1 ? -Math.PI / 2 : Math.PI / 2;
    lowerSlope.rotation.x = -Math.PI * 0.34;
    const lowerBackGeo = new THREE.BoxGeometry(2.2, 8.6, standLen);
    const lowerBack = new THREE.Mesh(lowerBackGeo, concreteMat);
    lowerBack.position.set(side * (startOffset + 13.7), 4.3, 0);
    group.add(lowerWall, lowerSlope, lowerBack);
    disposables.push(lowerWallGeo, lowerSlopeGeo, lowerBackGeo);

    // LED fascia ribbon + glass VIP hospitality skyboxes separating tiers
    const fasciaX = side * (startOffset + 12.6);
    const fasciaGeo = new THREE.BoxGeometry(0.65, 0.92, standLen);
    const fascia = new THREE.Mesh(fasciaGeo, side === 1 ? fasciaGlowMat : fHome);
    fascia.position.set(fasciaX, 8.15, 0);
    const vipGeo = new THREE.BoxGeometry(2.4, 2.75, standLen - 4);
    const vip = new THREE.Mesh(vipGeo, vipGlassMat);
    vip.position.set(side * (startOffset + 13.8), 9.85, 0);

    // Banners cleanly flanking the center tunnel (z = -30, +30 on east; -26, +26 on west)
    const bannerGeo = new THREE.PlaneGeometry(24, 1.5);
    for (const bz of [-30, 30]) {
      const b = new THREE.Mesh(bannerGeo, side === 1 ? bannerMatHome : bannerMatAway);
      b.position.set(side * (startOffset - 1.05), 1.05, bz);
      b.rotation.y = side === 1 ? -Math.PI / 2 : Math.PI / 2;
      group.add(b);
    }
    group.add(fascia, vip);
    disposables.push(fasciaGeo, vipGeo, bannerGeo);

    // Sloped packed-crowd upper tier (backing wall strictly behind top edge)
    const upperOffset = startOffset + 14.0;
    const upperSlopeLen = 18.0;
    const upperSlopeGeo = new THREE.PlaneGeometry(standLen, upperSlopeLen);
    const upperSlope = new THREE.Mesh(upperSlopeGeo, side === 1 ? crowdMatHome : crowdMatAway);
    upperSlope.position.set(side * (upperOffset + 7.45), 15.8, 0);
    upperSlope.rotation.order = 'YXZ';
    upperSlope.rotation.y = side === 1 ? -Math.PI / 2 : Math.PI / 2;
    upperSlope.rotation.x = -Math.PI * 0.31;
    const upperBackGeo = new THREE.BoxGeometry(2.4, 24.4, standLen);
    const upperBack = new THREE.Mesh(upperBackGeo, concreteMat);
    upperBack.position.set(side * (upperOffset + 15.8), 12.2, 0);
    group.add(upperSlope, upperBack);
    disposables.push(upperSlopeGeo, upperBackGeo);

    // Cantilevered roof, radial structural ribs & glowing overhead floodlight strip
    const roofY = side === 1 ? 24.4 : 28.6;
    const roofCenterX = side * (upperOffset + (side === 1 ? 2.5 : 8.5));
    const roofGeo = new THREE.BoxGeometry(side === 1 ? 21 : 17, 0.7, standLen + 4);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(roofCenterX, roofY, 0);
    roof.rotation.z = side === 1 ? 0.08 : -0.06;
    const frontEdgeX = side * (upperOffset + (side === 1 ? -7.4 : 0.6));
    const ledGeo = new THREE.BoxGeometry(0.45, 0.45, standLen + 2);
    const led = new THREE.Mesh(ledGeo, roofLedMat);
    led.position.set(frontEdgeX, roofY - 1.0, 0);
    const accentTrimGeo = new THREE.BoxGeometry(0.55, 0.9, standLen + 4);
    const accentTrim = new THREE.Mesh(accentTrimGeo, side === 1 ? fHome : fAway);
    accentTrim.position.set(frontEdgeX, roofY - 0.15, 0);
    group.add(roof, led, accentTrim);
    for (let rz = -PITCH_HALF_L - 8; rz <= PITCH_HALF_L + 8; rz += 15) {
      const rib = new THREE.Mesh(ribGeo, steelMat);
      rib.position.set(roofCenterX, roofY - 0.42, rz);
      rib.rotation.z = side === 1 ? 0.08 : -0.06;
      group.add(rib);
    }
    disposables.push(roofGeo, ledGeo, accentTrimGeo);
  };

  buildSideStand(-1);
  buildSideStand(1);

  const buildEndStand = (end: -1 | 1) => {
    const startOffset = PITCH_HALF_L + 8.8;
    const standW = PITCH_WIDTH + 38;
    const ribGeo = new THREE.BoxGeometry(0.75, 0.65, 19);
    disposables.push(ribGeo);

    const lowerWallGeo = new THREE.BoxGeometry(standW, 1.55, 1.0);
    const lowerWall = new THREE.Mesh(lowerWallGeo, concreteMat);
    lowerWall.position.set(0, 0.77, end * (startOffset - 0.3));
    const lowerSlopeGeo = new THREE.PlaneGeometry(standW, 14.5);
    const lowerSlope = new THREE.Mesh(lowerSlopeGeo, end === -1 ? crowdMatEndHome : crowdMatEndAway);
    lowerSlope.position.set(0, 4.75, end * (startOffset + 6.4));
    lowerSlope.rotation.order = 'YXZ';
    lowerSlope.rotation.y = end === -1 ? 0 : Math.PI;
    lowerSlope.rotation.x = -Math.PI * 0.34;
    const lowerBackGeo = new THREE.BoxGeometry(standW, 8.6, 2.2);
    const lowerBack = new THREE.Mesh(lowerBackGeo, concreteMat);
    lowerBack.position.set(0, 4.3, end * (startOffset + 13.7));
    group.add(lowerWall, lowerSlope, lowerBack);
    disposables.push(lowerWallGeo, lowerSlopeGeo, lowerBackGeo);

    const fasciaZ = end * (startOffset + 12.6);
    const fasciaGeo = new THREE.BoxGeometry(standW, 0.92, 0.65);
    const fascia = new THREE.Mesh(fasciaGeo, end === -1 ? fHome : fAway);
    fascia.position.set(0, 8.15, fasciaZ);
    const vipGeo = new THREE.BoxGeometry(standW - 4, 2.65, 2.2);
    const vip = new THREE.Mesh(vipGeo, vipGlassMat);
    vip.position.set(0, 9.8, end * (startOffset + 13.8));
    group.add(fascia, vip);
    disposables.push(fasciaGeo, vipGeo);

    const upperOffset = startOffset + 14.0;
    const upperSlopeGeo = new THREE.PlaneGeometry(standW, 18.0);
    const upperSlope = new THREE.Mesh(upperSlopeGeo, end === -1 ? crowdMatEndHome : crowdMatEndAway);
    upperSlope.position.set(0, 15.8, end * (upperOffset + 7.45));
    upperSlope.rotation.order = 'YXZ';
    upperSlope.rotation.y = end === -1 ? 0 : Math.PI;
    upperSlope.rotation.x = -Math.PI * 0.31;
    const upperBackGeo = new THREE.BoxGeometry(standW, 24.4, 2.4);
    const upperBack = new THREE.Mesh(upperBackGeo, concreteMat);
    upperBack.position.set(0, 12.2, end * (upperOffset + 15.8));
    group.add(upperSlope, upperBack);
    disposables.push(upperSlopeGeo, upperBackGeo);

    // End stand dark club banner facing pitch
    const bannerGeo = new THREE.PlaneGeometry(26, 1.55);
    const banner = new THREE.Mesh(bannerGeo, end === -1 ? bannerMatHome : bannerMatAway);
    banner.position.set(0, 1.05, end * (startOffset - 1.06));
    banner.rotation.y = end === 1 ? Math.PI : 0;
    group.add(banner);
    disposables.push(bannerGeo);

    const roofY = 24.4;
    const roofZ = end * (upperOffset + 2.4);
    const roofGeo = new THREE.BoxGeometry(standW + 6, 0.65, 20);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, roofY, roofZ);
    roof.rotation.x = end === 1 ? -0.075 : 0.075;
    const ledGeo = new THREE.BoxGeometry(standW + 2, 0.45, 0.45);
    const led = new THREE.Mesh(ledGeo, roofLedMat);
    led.position.set(0, roofY - 1.0, end * (upperOffset - 7.1));
    group.add(roof, led);
    for (let rx = -PITCH_HALF_W - 8; rx <= PITCH_HALF_W + 8; rx += 16) {
      const rib = new THREE.Mesh(ribGeo, steelMat);
      rib.position.set(rx, roofY - 0.42, roofZ);
      rib.rotation.x = end === 1 ? -0.075 : 0.075;
      group.add(rib);
    }
    disposables.push(roofGeo, ledGeo);
  };

  buildEndStand(-1);
  buildEndStand(1);

  // Seal all 4 stadium bowl corners seamlessly with concrete + horizontal VIP glass + glowing fascia
  const cornerBlockGeo = new THREE.BoxGeometry(24, 24.4, 24);
  const cornerFasciaGeo = new THREE.BoxGeometry(24.6, 0.92, 24.6);
  const cornerVipGeo = new THREE.BoxGeometry(24.4, 2.75, 24.4);
  const jumboGeo = new THREE.BoxGeometry(10.5, 4.0, 0.6);
  disposables.push(cornerBlockGeo, cornerFasciaGeo, cornerVipGeo, jumboGeo);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * (PITCH_HALF_W + 22.5);
      const cz = sz * (PITCH_HALF_L + 22.5);
      const cb = new THREE.Mesh(cornerBlockGeo, concreteMat);
      cb.position.set(cx, 12.2, cz);
      const cf = new THREE.Mesh(cornerFasciaGeo, sx === 1 ? fasciaGlowMat : fHome);
      cf.position.set(cx, 8.15, cz);
      const cv = new THREE.Mesh(cornerVipGeo, vipGlassMat);
      cv.position.set(cx, 9.85, cz);
      group.add(cb, cf, cv);
      if (sx === 1) {
        const jm = new THREE.Mesh(jumboGeo, jumboMat);
        jm.position.set(sx * (PITCH_HALF_W + 8.8), 14.8, sz * (PITCH_HALF_L + 8.8));
        jm.lookAt(0, 6, 0);
        group.add(jm);
      }
    }
  }

  // Corner structural bowl pillars & 4 towering floodlight arrays + soft volumetric light cones
  const pylonGeo = new THREE.CylinderGeometry(0.55, 1.05, 36, 10);
  const headGeo = new THREE.BoxGeometry(8.2, 4.0, 1.0);
  const lampGeo = new THREE.PlaneGeometry(7.4, 3.3);
  const beamGeo = new THREE.ConeGeometry(16, 48, 16, 1, true);
  beamGeo.translate(0, -24, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xdff6ff,
    transparent: true,
    opacity: 0.042,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const lightBeamsGroup = new THREE.Group();
  const floodlightPanels: THREE.MeshBasicMaterial[] = [];

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const tx = sx * (PITCH_HALF_W + 24);
      const tz = sz * (PITCH_HALF_L + 24);
      const py = new THREE.Mesh(pylonGeo, steelMat);
      py.position.set(tx, 18, tz);
      group.add(py);

      const lg = new THREE.Group();
      lg.position.set(tx, 35.8, tz);
      lg.lookAt(0, 0, 0);
      lg.add(new THREE.Mesh(headGeo, steelMat));
      const pm = new THREE.MeshBasicMaterial({ color: 0xfff8e6 });
      floodlightPanels.push(pm);
      const pl = new THREE.Mesh(lampGeo, pm);
      pl.position.z = 0.54;
      lg.add(pl);
      group.add(lg);
      disposables.push(pm);

      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(tx, 35.5, tz);
      beam.lookAt(0, 0, 0);
      beam.rotateX(Math.PI / 2);
      lightBeamsGroup.add(beam);
    }
  }
  group.add(lightBeamsGroup);
  disposables.push(pylonGeo, headGeo, lampGeo, beamGeo, beamMat);

  // Sculpted double-tier crowd (~2,100 fans with scarves, jackets & team jerseys)
  const seats: Array<{ x: number; y: number; z: number; tint: THREE.Color }> = [];
  const hc = new THREE.Color(homePrimary);
  const ac = new THREE.Color(awayPrimary);
  const neutrals = [
    new THREE.Color(0x1f2937),
    new THREE.Color(0xd1d5db),
    new THREE.Color(0x334155),
    new THREE.Color(0xf59e0b),
    new THREE.Color(0x0ea5e9),
  ];
  const pickTint = (isHome: boolean) => {
    const base = rng() < 0.56 ? (isHome ? hc : ac) : neutrals[Math.floor(rng() * neutrals.length)];
    const c = base.clone();
    c.offsetHSL((rng() - 0.5) * 0.04, -0.05, -0.14 + (rng() - 0.5) * 0.14);
    return c;
  };

  for (const side of [-1, 1]) {
    const lowerStart = side === 1 ? PITCH_HALF_W + 9.2 : PITCH_HALF_W + 14.4;
    for (let t = 0; t < 4; t++) {
      for (let z = -PITCH_HALF_L - 8; z <= PITCH_HALF_L + 8; z += 2.65) {
        if (rng() < 0.25) continue;
        seats.push({ x: side * (lowerStart + t * 2.55), y: 2.1 + t * 1.45, z, tint: pickTint(side === 1) });
      }
    }
    const upperStart = lowerStart + 14.2;
    for (let t = 0; t < 3; t++) {
      for (let z = -PITCH_HALF_L - 8; z <= PITCH_HALF_L + 8; z += 3.1) {
        if (rng() < 0.35) continue;
        seats.push({ x: side * (upperStart + t * 2.7), y: 12.2 + t * 1.85, z, tint: pickTint(side === 1) });
      }
    }
  }
  for (const end of [-1, 1]) {
    const lowerStart = PITCH_HALF_L + 9.4;
    for (let t = 0; t < 4; t++) {
      for (let x = -PITCH_HALF_W - 10; x <= PITCH_HALF_W + 10; x += 2.65) {
        if (rng() < 0.25) continue;
        seats.push({ x, y: 2.1 + t * 1.45, z: end * (lowerStart + t * 2.55), tint: pickTint(end === -1) });
      }
    }
    const upperStart = lowerStart + 14.2;
    for (let t = 0; t < 3; t++) {
      for (let x = -PITCH_HALF_W - 10; x <= PITCH_HALF_W + 10; x += 3.1) {
        if (rng() < 0.35) continue;
        seats.push({ x, y: 12.2 + t * 1.85, z: end * (upperStart + t * 2.7), tint: pickTint(end === -1) });
      }
    }
  }

  const fanGeo = buildSculptedFanGeometry();
  const fanMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.02 });
  const crowdMesh = new THREE.InstancedMesh(fanGeo, fanMat, seats.length);
  const crowdBaseMatrices = new Float32Array(seats.length * 16);
  const dummy = new THREE.Object3D();
  seats.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.rotation.set(0, Math.atan2(-s.x, -s.z), 0);
    const sc = 0.88 + rng() * 0.24;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(i, dummy.matrix);
    crowdMesh.setColorAt(i, s.tint);
    dummy.matrix.toArray(crowdBaseMatrices, i * 16);
  });
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();
  group.add(crowdMesh);
  disposables.push(fanGeo, fanMat);

  // Large waving team flags along lower and upper tier rails
  const flagSpots: Array<{ x: number; y: number; z: number; tint: THREE.Color }> = [];
  for (const side of [-1, 1]) {
    const fx = side * (side === 1 ? PITCH_HALF_W + 8.0 : PITCH_HALF_W + 13.2);
    for (let z = -PITCH_HALF_L; z <= PITCH_HALF_L; z += 13) {
      flagSpots.push({ x: fx, y: 3.9, z, tint: (side === 1 ? hc : ac).clone() });
    }
  }
  for (const end of [-1, 1]) {
    for (let x = -PITCH_HALF_W + 2; x <= PITCH_HALF_W - 2; x += 11) {
      flagSpots.push({ x, y: 4.2, z: end * (PITCH_HALF_L + 8.3), tint: (end === -1 ? hc : ac).clone() });
    }
  }
  const flagGeo = new THREE.PlaneGeometry(2.0, 1.15, 1, 1);
  flagGeo.translate(1.0, 0, 0);
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, side: THREE.DoubleSide });
  const flagsMesh = new THREE.InstancedMesh(flagGeo, flagMat, flagSpots.length);
  const flagsBaseMatrices = new Float32Array(flagSpots.length * 16);
  flagSpots.forEach((f, i) => {
    dummy.position.set(f.x, f.y, f.z);
    dummy.rotation.set(0, Math.atan2(-f.x, -f.z) + Math.PI * 0.5, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    flagsMesh.setMatrixAt(i, dummy.matrix);
    flagsMesh.setColorAt(i, f.tint);
    dummy.matrix.toArray(flagsBaseMatrices, i * 16);
  });
  flagsMesh.instanceMatrix.needsUpdate = true;
  if (flagsMesh.instanceColor) flagsMesh.instanceColor.needsUpdate = true;
  flagsMesh.computeBoundingSphere();
  group.add(flagsMesh);
  disposables.push(flagGeo, flagMat);

  // Atmospheric gradient sky dome (night / dusk / day)
  const skyTextures: Record<TimeOfDay, THREE.CanvasTexture> = {
    night: createStadiumSkyTexture('night'),
    dusk: createStadiumSkyTexture('dusk'),
    day: createStadiumSkyTexture('day'),
  };
  const skyGeo = new THREE.SphereGeometry(235, 24, 16);
  const skyMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: skyTextures[initialSkyMode],
    side: THREE.BackSide,
    fog: false,
  });
  group.add(new THREE.Mesh(skyGeo, skyMat));
  disposables.push(skyGeo, skyMat, skyTextures.night, skyTextures.dusk, skyTextures.day);

  let currentSkyMode: TimeOfDay = initialSkyMode;
  let lastTierBeams = true;
  const maxCrowdCount = seats.length;

  const setSkyMode = (mode: TimeOfDay) => {
    currentSkyMode = mode;
    skyMat.map = skyTextures[mode];
    skyMat.needsUpdate = true;
    lightBeamsGroup.visible = lastTierBeams && mode !== 'day';
    const panelColor = mode === 'day' ? 0xdde8f0 : mode === 'dusk' ? 0xffe4bd : 0xfff8e6;
    for (const pm of floodlightPanels) pm.color.setHex(panelColor);
    roofLedMat.color.setHex(mode === 'day' ? 0xccd7e2 : mode === 'dusk' ? 0xffe8c9 : 0xeff8ff);
  };
  setSkyMode(initialSkyMode);

  const setTierFeatures = (cfg: GraphicsTierConfig) => {
    lastTierBeams = cfg.lightBeamsEnabled;
    lightBeamsGroup.visible = cfg.lightBeamsEnabled && currentSkyMode !== 'day';
    flagsMesh.visible = cfg.crowdEnabledFlags;
    wearMesh.visible = cfg.turfWearMarks;
    pitch.receiveShadow = cfg.shadowsEnabled;
    crowdMesh.count = Math.max(120, Math.round(maxCrowdCount * cfg.crowdDensity));
    crowdMesh.instanceMatrix.needsUpdate = true;
  };

  const triggerGoalNetRipple = (goalSign: -1 | 1, impactX: number, impactY: number, power: number) => {
    const net = goalNets.find((n) => n.sign === goalSign);
    if (!net) return;
    net.rippleTimer = 1.6;
    net.rippleX = Math.max(-GOAL_HALF_W, Math.min(GOAL_HALF_W, impactX));
    net.rippleY = Math.max(0.2, Math.min(GOAL_HEIGHT, impactY));
    net.ripplePower = Math.max(0.35, Math.min(1.5, power));
  };

  let netWindPhase = 0;
  const updateGoalNets = (dt: number, windStrength: number, enabled: boolean) => {
    if (!enabled) return;
    netWindPhase += dt * (1.8 + windStrength * 1.4);
    const breezeAmp = 0.018 + Math.min(0.06, windStrength * 0.025);

    for (const net of goalNets) {
      const hasRipple = net.rippleTimer > 0.001;
      if (hasRipple) net.rippleTimer = Math.max(0, net.rippleTimer - dt);
      const ripEnv = hasRipple ? (net.rippleTimer / 1.6) * net.ripplePower : 0;
      const ripOsc = hasRipple ? Math.sin((1.6 - net.rippleTimer) * 19.0) : 0;

      // Back panel bulge outward (along local Z away from pitch)
      const backPos = net.backGeo.getAttribute('position') as THREE.BufferAttribute;
      const backArr = backPos.array as Float32Array;
      const rest = net.backRest;
      for (let i = 0; i < backArr.length; i += 3) {
        const rx = rest[i];
        const ry = rest[i + 1];
        const edgeX = 1 - Math.pow(Math.abs(rx) / GOAL_HALF_W, 2);
        const edgeY = Math.min(1, (ry + GOAL_HEIGHT * 0.5) / (GOAL_HEIGHT * 0.45));
        const pin = Math.max(0, edgeX * edgeY);
        const wind = Math.sin(netWindPhase + rx * 0.8 + ry * 0.9) * breezeAmp * pin;
        let bulge = 0;
        if (hasRipple) {
          const dx = rx - net.rippleX;
          const dy = ry + GOAL_HEIGHT * 0.5 - net.rippleY;
          const falloff = Math.exp(-(dx * dx + dy * dy) * 0.48);
          bulge = (0.42 * falloff + 0.14 * ripOsc * falloff) * ripEnv * pin;
        }
        backArr[i + 2] = rest[i + 2] + net.sign * (wind + bulge);
      }
      backPos.needsUpdate = true;

      // Side panels gentle ripple when ball strikes or wind blows
      for (const [geo, rArr] of [
        [net.sideLGeo, net.sideLRest],
        [net.sideRGeo, net.sideRRest],
      ] as const) {
        const pa = geo.getAttribute('position') as THREE.BufferAttribute;
        const arr = pa.array as Float32Array;
        for (let i = 0; i < arr.length; i += 3) {
          const rx = rArr[i];
          const ry = rArr[i + 1];
          const pin = Math.min(1, (ry + GOAL_HEIGHT * 0.5) / (GOAL_HEIGHT * 0.4));
          const wave = Math.sin(netWindPhase * 1.1 + rx * 1.2 + net.sign) * breezeAmp * 0.7 * pin;
          arr[i + 2] = rArr[i + 2] + wave + (hasRipple ? ripOsc * 0.08 * ripEnv * pin : 0);
        }
        pa.needsUpdate = true;
      }

      // Top panel subtle lift/wave on goal
      const topPos = net.topGeo.getAttribute('position') as THREE.BufferAttribute;
      const topArr = topPos.array as Float32Array;
      const tRest = net.topRest;
      for (let i = 0; i < topArr.length; i += 3) {
        const tx = tRest[i];
        const tz = tRest[i + 1];
        const pin = Math.max(0, 1 - Math.abs(tx) / GOAL_HALF_W);
        const wave = Math.sin(netWindPhase * 0.9 + tx * 0.7 + tz) * breezeAmp * 0.45 * pin;
        topArr[i + 2] = tRest[i + 2] - wave - (hasRipple ? 0.14 * ripEnv * ripOsc * pin : 0);
      }
      topPos.needsUpdate = true;
    }
  };

  const addTurfWearMark = (x: number, z: number, radius: number, rotY: number, enabled: boolean) => {
    if (!enabled) return;
    if (Math.abs(x) > PITCH_HALF_W - 0.5 || Math.abs(z) > PITCH_HALF_L - 0.5) return;
    _wearTmp.position.set(x, 0.014, z);
    _wearTmp.rotation.set(0, rotY, 0);
    _wearTmp.scale.set(radius, 1, radius * 0.9);
    _wearTmp.updateMatrix();
    wearMesh.setMatrixAt(wearCursor, _wearTmp.matrix);
    wearMesh.instanceMatrix.needsUpdate = true;
    wearCursor = (wearCursor + 1) % MAX_WEAR_MARKS;
  };

  return {
    group,
    crowdMesh,
    crowdBaseMatrices,
    flagsMesh,
    flagsBaseMatrices,
    pitchMat,
    floodlightPanels,
    skyMat,
    lightBeamsGroup,
    setSkyMode,
    setTierFeatures,
    triggerGoalNetRipple,
    updateGoalNets,
    addTurfWearMark,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
