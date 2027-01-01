import type { BoneName } from './skeletonRig';

export type AnatomicalBoneRegion =
  | 'craneo'
  | 'cara'
  | 'oido'
  | 'cuello'
  | 'columna'
  | 'torax'
  | 'cintura_escapular'
  | 'brazo'
  | 'mano'
  | 'pelvis'
  | 'pierna'
  | 'pie';

export type BoneSide = 'center' | 'left' | 'right';

export interface RealHumanBoneEntry {
  id: string;
  spanishName: string;
  latinName: string;
  region: AnatomicalBoneRegion;
  side: BoneSide;
  /** Live GPU skeleton bone driving this anatomical bone during animation */
  driverBone: BoneName;
}

export const REGION_LABELS_ES: Record<AnatomicalBoneRegion, string> = {
  craneo: 'Cráneo',
  cara: 'Huesos faciales',
  oido: 'Huesecillos del oído',
  cuello: 'Cuello (hioides)',
  columna: 'Columna vertebral',
  torax: 'Caja torácica',
  cintura_escapular: 'Cintura escapular',
  brazo: 'Brazo y antebrazo',
  mano: 'Manos y dedos',
  pelvis: 'Pelvis',
  pierna: 'Muslo y pierna',
  pie: 'Pies y dedos',
};

function pushBilateral(
  out: RealHumanBoneEntry[],
  baseId: string,
  spanishName: string,
  latinName: string,
  region: AnatomicalBoneRegion,
  leftDriver: BoneName,
  rightDriver: BoneName,
): void {
  out.push({
    id: `${baseId}_left`,
    spanishName: `${spanishName} izquierdo`,
    latinName: `${latinName} sinister`,
    region,
    side: 'left',
    driverBone: leftDriver,
  });
  out.push({
    id: `${baseId}_right`,
    spanishName: `${spanishName} derecho`,
    latinName: `${latinName} dexter`,
    region,
    side: 'right',
    driverBone: rightDriver,
  });
}

function buildRealHumanBones206(): readonly RealHumanBoneEntry[] {
  const b: RealHumanBoneEntry[] = [];

  // 1. CRÁNEO (8)
  b.push(
    { id: 'frontal', spanishName: 'Frontal', latinName: 'Os frontale', region: 'craneo', side: 'center', driverBone: 'Head' },
    { id: 'occipital', spanishName: 'Occipital', latinName: 'Os occipitale', region: 'craneo', side: 'center', driverBone: 'Head' },
    { id: 'sphenoid', spanishName: 'Esfenoides', latinName: 'Os sphenoidale', region: 'craneo', side: 'center', driverBone: 'Head' },
    { id: 'ethmoid', spanishName: 'Etmoides', latinName: 'Os ethmoidale', region: 'craneo', side: 'center', driverBone: 'Head' },
  );
  pushBilateral(b, 'parietal', 'Parietal', 'Os parietale', 'craneo', 'Head', 'Head');
  pushBilateral(b, 'temporal', 'Temporal', 'Os temporale', 'craneo', 'Head', 'Head');

  // 2. CARA (14)
  b.push(
    { id: 'vomer', spanishName: 'Vómer', latinName: 'Vomer', region: 'cara', side: 'center', driverBone: 'Head' },
    { id: 'mandible', spanishName: 'Mandíbula', latinName: 'Mandibula', region: 'cara', side: 'center', driverBone: 'Jaw' },
  );
  pushBilateral(b, 'nasal', 'Nasal', 'Os nasale', 'cara', 'Head', 'Head');
  pushBilateral(b, 'maxilla', 'Maxilar superior', 'Maxilla', 'cara', 'Head', 'Head');
  pushBilateral(b, 'zygomatic', 'Cigomático', 'Os zygomaticum', 'cara', 'Head', 'Head');
  pushBilateral(b, 'lacrimal', 'Lagrimal', 'Os lacrimale', 'cara', 'Head', 'Head');
  pushBilateral(b, 'palatine', 'Palatino', 'Os palatinum', 'cara', 'Head', 'Head');
  pushBilateral(b, 'inferior_concha', 'Cornete nasal inferior', 'Concha nasalis inferior', 'cara', 'Head', 'Head');

  // 3. HUESECILLOS DEL OÍDO (6)
  pushBilateral(b, 'malleus', 'Martillo', 'Malleus', 'oido', 'Head', 'Head');
  pushBilateral(b, 'incus', 'Yunque', 'Incus', 'oido', 'Head', 'Head');
  pushBilateral(b, 'stapes', 'Estribo', 'Stapes', 'oido', 'Head', 'Head');

  // 4. CUELLO (1)
  b.push({ id: 'hyoid', spanishName: 'Hioides', latinName: 'Os hyoideum', region: 'cuello', side: 'center', driverBone: 'Neck' });

  // 5. COLUMNA VERTEBRAL (26): C1-C7 (7) + T1-T12 (12) + L1-L5 (5) + Sacro (1) + Cóccix (1)
  const cervicalNames = [
    'Atlas (C1)', 'Axis (C2)', 'Vértebra cervical C3', 'Vértebra cervical C4',
    'Vértebra cervical C5', 'Vértebra cervical C6', 'Vértebra cervical C7',
  ];
  cervicalNames.forEach((nm, i) => {
    b.push({
      id: `cervical_c${i + 1}`,
      spanishName: nm,
      latinName: `Vertebra cervicalis C${i + 1}`,
      region: 'columna',
      side: 'center',
      driverBone: i < 5 ? 'Neck' : 'UpperChest',
    });
  });
  for (let i = 1; i <= 12; i++) {
    const drv: BoneName = i <= 4 ? 'UpperChest' : i <= 8 ? 'Chest' : 'Spine1';
    b.push({
      id: `thoracic_t${i}`,
      spanishName: `Vértebra torácica T${i}`,
      latinName: `Vertebra thoracica T${i}`,
      region: 'columna',
      side: 'center',
      driverBone: drv,
    });
  }
  for (let i = 1; i <= 5; i++) {
    b.push({
      id: `lumbar_l${i}`,
      spanishName: `Vértebra lumbar L${i}`,
      latinName: `Vertebra lumbalis L${i}`,
      region: 'columna',
      side: 'center',
      driverBone: i <= 2 ? 'Spine1' : 'Spine',
    });
  }
  b.push(
    { id: 'sacrum', spanishName: 'Sacro', latinName: 'Os sacrum', region: 'columna', side: 'center', driverBone: 'Hips' },
    { id: 'coccyx', spanishName: 'Cóccix', latinName: 'Os coccygis', region: 'columna', side: 'center', driverBone: 'Hips' },
  );

  // 6. CAJA TORÁCICA (25): Esternón (1) + 12 pares de costillas (24)
  b.push({
    id: 'sternum',
    spanishName: 'Esternón',
    latinName: 'Sternum',
    region: 'torax',
    side: 'center',
    driverBone: 'Chest',
  });
  for (let r = 1; r <= 12; r++) {
    const drv: BoneName = r <= 4 ? 'UpperChest' : r <= 9 ? 'Chest' : 'Spine1';
    pushBilateral(b, `rib_${r}`, `Costilla ${r}`, `Costa ${r}`, 'torax', drv, drv);
  }

  // 7. CINTURA ESCAPULAR (4)
  pushBilateral(b, 'clavicle', 'Clavícula', 'Clavicula', 'cintura_escapular', 'LeftShoulder', 'RightShoulder');
  pushBilateral(b, 'scapula', 'Escápula (omóplato)', 'Scapula', 'cintura_escapular', 'LeftShoulder', 'RightShoulder');

  // 8. BRAZO Y ANTEBRAZO (6)
  pushBilateral(b, 'humerus', 'Húmero', 'Humerus', 'brazo', 'LeftUpperArm', 'RightUpperArm');
  pushBilateral(b, 'radius', 'Radio', 'Radius', 'brazo', 'LeftForeArm', 'RightForeArm');
  pushBilateral(b, 'ulna', 'Cúbito', 'Ulna', 'brazo', 'LeftForeArm', 'RightForeArm');

  // 9. MANOS (54 = 27 x 2): 8 carpos + 5 metacarpos + 14 falanges por lado
  const carpals: Array<[string, string, string]> = [
    ['scaphoid', 'Escafoides', 'Os scaphoideum'],
    ['lunate', 'Semilunar', 'Os lunatum'],
    ['triquetrum', 'Piramidal', 'Os triquetrum'],
    ['pisiform', 'Pisiforme', 'Os pisiforme'],
    ['trapezium', 'Trapecio', 'Os trapezium'],
    ['trapezoid', 'Trapezoide', 'Os trapezoideum'],
    ['capitate', 'Grande', 'Os capitatum'],
    ['hamate', 'Ganchoso', 'Os hamatum'],
  ];
  for (const [id, es, la] of carpals) {
    pushBilateral(b, `carpal_${id}`, `Carpo (${es})`, la, 'mano', 'LeftWrist', 'RightWrist');
  }
  const metaHandNames = ['I (pulgar)', 'II (índice)', 'III (medio)', 'IV (anular)', 'V (meñique)'];
  metaHandNames.forEach((nm, i) => {
    pushBilateral(
      b,
      `metacarpal_${i + 1}`,
      `Metacarpiano ${nm}`,
      `Os metacarpale ${i + 1}`,
      'mano',
      'LeftHand',
      'RightHand',
    );
  });
  // Thumb phalanges (2 per hand)
  pushBilateral(b, 'hand_phalanx_thumb_prox', 'Falange proximal del pulgar', 'Phalanx proximalis pollicis', 'mano', 'LeftThumb1', 'RightThumb1');
  pushBilateral(b, 'hand_phalanx_thumb_dist', 'Falange distal del pulgar', 'Phalanx distalis pollicis', 'mano', 'LeftThumb2', 'RightThumb2');
  // Fingers II-V phalanges (3 x 4 = 12 per hand)
  const handFingers: Array<{ id: string; es: string; l1: BoneName; l2: BoneName; r1: BoneName; r2: BoneName }> = [
    { id: 'index', es: 'índice', l1: 'LeftIndex1', l2: 'LeftIndex2', r1: 'RightIndex1', r2: 'RightIndex2' },
    { id: 'middle', es: 'medio', l1: 'LeftMiddle1', l2: 'LeftMiddle2', r1: 'RightMiddle1', r2: 'RightMiddle2' },
    { id: 'ring', es: 'anular', l1: 'LeftRing1', l2: 'LeftRing2', r1: 'RightRing1', r2: 'RightRing2' },
    { id: 'pinky', es: 'meñique', l1: 'LeftPinky1', l2: 'LeftPinky2', r1: 'RightPinky1', r2: 'RightPinky2' },
  ];
  for (const f of handFingers) {
    pushBilateral(b, `hand_phalanx_${f.id}_prox`, `Falange proximal del ${f.es}`, `Phalanx proximalis (${f.id})`, 'mano', f.l1, f.r1);
    pushBilateral(b, `hand_phalanx_${f.id}_mid`, `Falange media del ${f.es}`, `Phalanx media (${f.id})`, 'mano', f.l1, f.r1);
    pushBilateral(b, `hand_phalanx_${f.id}_dist`, `Falange distal del ${f.es}`, `Phalanx distalis (${f.id})`, 'mano', f.l2, f.r2);
  }

  // 10. PELVIS (2)
  pushBilateral(b, 'coxal', 'Hueso coxal (ilion/isquion/pubis)', 'Os coxae', 'pelvis', 'Hips', 'Hips');

  // 11. MUSLO Y PIERNA (8)
  pushBilateral(b, 'femur', 'Fémur', 'Femur', 'pierna', 'LeftUpLeg', 'RightUpLeg');
  pushBilateral(b, 'patella', 'Rótula', 'Patella', 'pierna', 'LeftLeg', 'RightLeg');
  pushBilateral(b, 'tibia', 'Tibia', 'Tibia', 'pierna', 'LeftLeg', 'RightLeg');
  pushBilateral(b, 'fibula', 'Peroné', 'Fibula', 'pierna', 'LeftLeg', 'RightLeg');

  // 12. PIES (52 = 26 x 2): 7 tarsos + 5 metatarsos + 14 falanges por lado
  const tarsals: Array<[string, string, string]> = [
    ['talus', 'Astrágalo', 'Talus'],
    ['calcaneus', 'Calcáneo', 'Calcaneus'],
    ['navicular', 'Escafoides tarsiano', 'Os naviculare'],
    ['medial_cuneiform', 'Cuneiforme medial', 'Os cuneiforme mediale'],
    ['intermediate_cuneiform', 'Cuneiforme intermedio', 'Os cuneiforme intermedium'],
    ['lateral_cuneiform', 'Cuneiforme lateral', 'Os cuneiforme laterale'],
    ['cuboid', 'Cuboides', 'Os cuboideum'],
  ];
  for (const [id, es, la] of tarsals) {
    pushBilateral(b, `tarsal_${id}`, `Tarso (${es})`, la, 'pie', 'LeftAnkle', 'RightAnkle');
  }
  const metaFootNames = ['I (dedo gordo)', 'II', 'III', 'IV', 'V'];
  metaFootNames.forEach((nm, i) => {
    pushBilateral(
      b,
      `metatarsal_${i + 1}`,
      `Metatarsiano ${nm}`,
      `Os metatarsale ${i + 1}`,
      'pie',
      'LeftFoot',
      'RightFoot',
    );
  });
  // Hallux phalanges (2 per foot)
  pushBilateral(b, 'foot_phalanx_hallux_prox', 'Falange proximal del dedo gordo', 'Phalanx proximalis hallucis', 'pie', 'LeftToeBase', 'RightToeBase');
  pushBilateral(b, 'foot_phalanx_hallux_dist', 'Falange distal del dedo gordo', 'Phalanx distalis hallucis', 'pie', 'LeftToeTip', 'RightToeTip');
  // Toes II-V phalanges (3 x 4 = 12 per foot)
  for (const toe of ['II', 'III', 'IV', 'V']) {
    pushBilateral(b, `foot_phalanx_${toe}_prox`, `Falange proximal del dedo ${toe}`, `Phalanx proximalis pedis ${toe}`, 'pie', 'LeftToeBase', 'RightToeBase');
    pushBilateral(b, `foot_phalanx_${toe}_mid`, `Falange media del dedo ${toe}`, `Phalanx media pedis ${toe}`, 'pie', 'LeftToeBase', 'RightToeBase');
    pushBilateral(b, `foot_phalanx_${toe}_dist`, `Falange distal del dedo ${toe}`, `Phalanx distalis pedis ${toe}`, 'pie', 'LeftToeTip', 'RightToeTip');
  }

  return b;
}

/** Complete catalog of all 206 real adult human bones mapped onto the live 50-bone GPU skeleton. */
export const REAL_HUMAN_BONES_206: readonly RealHumanBoneEntry[] = buildRealHumanBones206();

export const REAL_HUMAN_BONE_COUNT = REAL_HUMAN_BONES_206.length;

export function getBoneCountByRegion(): Record<AnatomicalBoneRegion, number> {
  const counts: Record<AnatomicalBoneRegion, number> = {
    craneo: 0,
    cara: 0,
    oido: 0,
    cuello: 0,
    columna: 0,
    torax: 0,
    cintura_escapular: 0,
    brazo: 0,
    mano: 0,
    pelvis: 0,
    pierna: 0,
    pie: 0,
  };
  for (const entry of REAL_HUMAN_BONES_206) {
    counts[entry.region] += 1;
  }
  return counts;
}
