import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  buildAnatomicalInspector,
  type AnatomicalInspectorScene,
  type InspectorAnimPreset,
  type InspectorLayerMode,
} from './anatomicalMannequin';
import { getClubById } from '../data/clubs';
import { stadiumAudio } from './audio';
import {
  MatchCommentator,
  type CommentatorEngineMode,
  type CommentatorStatus,
} from './commentator';
import { EMPTY_INPUT, MatchSimulation } from './matchSim';
import { BALL_RADIUS, GOAL_HALF_W, GOAL_HEIGHT, PITCH_HALF_L, PITCH_HALF_W } from './physics';
import {
  animatePlayerRig,
  buildArticulatedPlayer,
  buildBenchPlayerRig,
  buildRefereeRig,
  buildShowcasePlayer,
  createPlayerSharedResources,
  type ArticulatedPlayerRig,
  type PlayerSharedResources,
} from './playerMesh';
import {
  computeBroadcastCamera,
  getGraphicsTierConfig,
  getPlayerAppearanceVariant,
} from './graphicsTiers';
import { buildStadium3D, type StadiumBuildResult } from './stadium3d';
import {
  createBallPbrMaps,
  createBallTexture,
  createHeroBallPbrMaps,
  createHeroBallTexture,
  createShadowDiscTexture,
  type PbrMapSet,
} from './textures';
import { TrainingSession } from './training';
import type {
  CameraMode,
  FormationId,
  GraphicsQuality,
  MatchConfig,
  MatchHudSnapshot,
  NetMatchSnapshot,
  PlayerCard,
  PlayerInputState,
  PlayerMatchPerformance,
  ReplayAngle,
  TeamTactic,
  TimeOfDay,
  TrainingDrillId,
  TrainingHudState,
  WeatherCondition,
} from './types';

export type SceneViewMode = 'menu' | 'showcase' | 'match' | 'inspector' | 'training';
export type { InspectorAnimPreset, InspectorLayerMode };
export interface TouchInputState {
  moveX: number;
  moveZ: number;
  sprint: boolean;
  shootHeld: boolean;
  shootReleasedPower: number;
  passPressed: boolean;
  throughPressed: boolean;
  tacklePressed: boolean;
  switchPressed: boolean;
  crossPressed?: boolean;
  placement?: boolean;
  pressHeld?: boolean;
}
export interface SceneCallbacks {
  onHudUpdate: (snapshot: MatchHudSnapshot) => void;
  onFulltime: (homeScore: number, awayScore: number) => void;
  onPauseRequest?: () => void;
  onSendNetInput?: (input: PlayerInputState) => void;
  onTrainingUpdate?: (hud: TrainingHudState) => void;
}
export interface MinimapEntity { x: number; z: number; team: 'home' | 'away'; isActive: boolean; }

const _camPos = new THREE.Vector3(), _camTarget = new THREE.Vector3(), _ballQuat = new THREE.Quaternion(), _spinAxis = new THREE.Vector3(), _mat4 = new THREE.Matrix4();
const _flagQuat = new THREE.Quaternion(), _flagAxis = new THREE.Vector3(0, 1, 0), _flagRot = new THREE.Matrix4();
const _ballLocal = { x: 0, y: 0, z: 0 };

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch { return true; }
}

type ShowcaseHeroHandle = ReturnType<typeof buildShowcasePlayer>;

export class FootballSceneController {
  private container: HTMLElement; private callbacks: SceneCallbacks;
  private renderer: THREE.WebGLRenderer; private scene: THREE.Scene; private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean; private stadium: StadiumBuildResult | null = null;
  private playerShared: PlayerSharedResources; private playerRigs: ArticulatedPlayerRig[] = [];
  private refereeRig: (ArticulatedPlayerRig & { cardMesh: THREE.Mesh; cardMat: THREE.MeshBasicMaterial }) | null = null;
  private benchRigs: ArticulatedPlayerRig[] = [];
  private subInRig: ArticulatedPlayerRig | null = null;
  private setPieceRibbonMesh: THREE.Mesh;
  private setPieceRibbonGeo: THREE.BufferGeometry;
  private setPieceRibbonTex: THREE.CanvasTexture;
  private setPieceTargetGroup: THREE.Group;
  private setPiecePassRing: THREE.Mesh;
  private setPieceRaycaster = new THREE.Raycaster();
  private setPiecePointerNdc = new THREE.Vector2();
  private ballMesh: THREE.Mesh; private ballShadow: THREE.Mesh;
  private ballPbr: PbrMapSet; private heroBallPbr: PbrMapSet; private envRT: THREE.WebGLRenderTarget | null = null;
  private heroBallGroup: THREE.Group; private heroBallMesh: THREE.Mesh; private heroBallShadow: THREE.Mesh;
  private showcaseGroup: THREE.Group; private showcaseHome: ShowcaseHeroHandle | null = null; private showcaseAway: ShowcaseHeroHandle | null = null;
  private showcaseBlueLight: THREE.PointLight; private showcaseRedLight: THREE.PointLight; private showcaseKeyLight: THREE.PointLight;
  private keyLight: THREE.DirectionalLight; private hemiLight: THREE.HemisphereLight; private rimLight: THREE.DirectionalLight;
  private shadowTex: THREE.CanvasTexture; private sim: MatchSimulation; private config: MatchConfig;
  private viewMode: SceneViewMode = 'menu'; private cameraMode: CameraMode = 'broadcast'; private defaultCamera: CameraMode = 'broadcast';
  private demoMode = true; private quality: GraphicsQuality = 'high';
  private onlineRole: 'host' | 'guest' | null = null; private netSnapshot: NetMatchSnapshot | null = null;
  private rafId = 0; private lastTime = 0; private hudEmitAccum = 0; private netInputAccum = 0;
  private lastEmittedOwner: string | null = null; private lastEmittedStatus = ''; private lastEmittedCanPress = false;
  private animTime = 0; private crowdCheerTime = 0; private disposed = false;
  private keys = new Set<string>(); private shootHeld = false; private pressHeldKey = false; private shootHoldStart = 0;
  private queuedShootPower = 0; private queuedPass = false; private queuedThrough = false; private queuedTackle = false; private queuedSwitch = false; private queuedCross = false;
  private touchState: TouchInputState = { moveX: 0, moveZ: 0, sprint: false, shootHeld: false, shootReleasedPower: 0, passPressed: false, throughPressed: false, tacklePressed: false, switchPressed: false, crossPressed: false, pressHeld: false };
  private minimapCb: ((ballX: number, ballZ: number, entities: MinimapEntity[]) => void) | null = null;
  private minimapEntities: MinimapEntity[] = [];
  private crowdFrameParity = 0;
  private showcaseClubIds: { home: string; away: string } = { home: 'real-madrid', away: 'arsenal' };
  private inspectorScene: AnatomicalInspectorScene | null = null;
  private orbitControls: OrbitControls | null = null;
  private inspectorAnim: InspectorAnimPreset = 'idle';
  private inspectorLayer: InspectorLayerMode = 'player';
  private inspectorSpeed = 1;
  private inspectorPrevCamPos = new THREE.Vector3();
  private inspectorPrevCamQuat = new THREE.Quaternion();
  private inspectorReturnMode: SceneViewMode = 'match';
  private commentator = new MatchCommentator();
  private lastBallOwnerName = '';
  private lastBallOwnerTeam: 'home' | 'away' | undefined = undefined;
  private weatherPoints: THREE.Points | null = null;
  private weatherGeo: THREE.BufferGeometry | null = null;
  private weatherMat: THREE.PointsMaterial | null = null;
  private weatherFlagTime = 0;
  private lastAwayBooAt = 0;
  private lastMatchRatings: PlayerMatchPerformance[] = [];
  private trainingSession: TrainingSession | null = null;
  private trainingRigs: ArticulatedPlayerRig[] = [];
  private trainingMarkerGroup = new THREE.Group();
  private trainingEmitAccum = 0;
  private currentTimeOfDay: TimeOfDay = 'night';
  private targetFov = 44;
  private lastGoalStatusForNet = '';
  private lastTackleMarkAt: number[] = [];
  private shadowFocusX = 0;
  private shadowFocusZ = 0;
  private currentShadowSize = 1024;

  constructor(container: HTMLElement, initialConfig: MatchConfig, callbacks: SceneCallbacks) {
    this.container = container; this.callbacks = callbacks; this.config = initialConfig;
    this.showcaseClubIds = { home: initialConfig.homeClubId, away: initialConfig.awayClubId };
    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({ antialias: !this.isSoftwareGl, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.24;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;'; this.renderer.domElement.setAttribute('data-testid', 'football-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x04070d); this.scene.fog = new THREE.Fog(0x04070d, 118, 250);
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      this.scene.environment = this.envRT.texture;
      pmrem.dispose();
    } catch {
      this.scene.environment = null;
    }
    this.camera = new THREE.PerspectiveCamera(44, (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight), 0.3, 420);

    this.hemiLight = new THREE.HemisphereLight(0x9be8cf, 0x11241a, 0.94); this.scene.add(this.hemiLight);
    this.keyLight = new THREE.DirectionalLight(0xf6fff9, 2.45); this.keyLight.position.set(36, 54, 42);
    this.keyLight.castShadow = !this.isSoftwareGl; this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -56; this.keyLight.shadow.camera.right = 56; this.keyLight.shadow.camera.top = 56; this.keyLight.shadow.camera.bottom = -56;
    this.keyLight.shadow.camera.near = 10; this.keyLight.shadow.camera.far = 175; this.keyLight.shadow.bias = -0.0005; this.keyLight.shadow.normalBias = 0.03;
    this.scene.add(this.keyLight); this.scene.add(this.keyLight.target);
    this.rimLight = new THREE.DirectionalLight(0x38ffaa, 0.85); this.rimLight.position.set(-45, 36, -42); this.scene.add(this.rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.shadowTex = createShadowDiscTexture(); this.playerShared = createPlayerSharedResources(this.shadowTex, maxAniso);
    this.ballPbr = createBallPbrMaps(maxAniso);
    this.heroBallPbr = createHeroBallPbrMaps(maxAniso);
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 32, 24),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: createBallTexture(maxAniso),
        normalMap: this.ballPbr.normalMap,
        normalScale: new THREE.Vector2(0.82, 0.82),
        roughnessMap: this.ballPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.08,
        clearcoat: 0.62,
        clearcoatRoughness: 0.2,
        envMapIntensity: 1.24,
      }),
    );
    this.ballMesh.castShadow = !this.isSoftwareGl; this.scene.add(this.ballMesh);
    this.ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.46, 16), new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, opacity: 0.62 }));
    this.ballShadow.rotation.x = -Math.PI / 2; this.ballShadow.position.y = 0.025; this.scene.add(this.ballShadow);

    this.heroBallGroup = new THREE.Group();
    this.heroBallMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.18, 40, 32),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: createHeroBallTexture(maxAniso),
        normalMap: this.heroBallPbr.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: this.heroBallPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.12,
        clearcoat: 0.68,
        clearcoatRoughness: 0.18,
        envMapIntensity: 1.32,
      }),
    );
    this.heroBallMesh.position.set(0, 1.18, 0); this.heroBallMesh.rotation.set(0.05, -0.05, -0.03); this.heroBallMesh.castShadow = !this.isSoftwareGl; this.heroBallGroup.add(this.heroBallMesh);
    this.heroBallShadow = new THREE.Mesh(new THREE.CircleGeometry(1.48, 28), new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, opacity: 0.8 }));
    this.heroBallShadow.rotation.x = -Math.PI / 2; this.heroBallShadow.position.y = 0.03; this.heroBallGroup.add(this.heroBallShadow);
    this.heroBallGroup.position.set(2.35, 0, -2.2); this.scene.add(this.heroBallGroup);

    this.showcaseGroup = new THREE.Group(); this.showcaseGroup.visible = false;
    this.showcaseBlueLight = new THREE.PointLight(0x38ffbe, 7, 15, 1.6); this.showcaseBlueLight.position.set(-6.4, 2.8, 0.8); this.showcaseGroup.add(this.showcaseBlueLight);
    this.showcaseRedLight = new THREE.PointLight(0xff4d6d, 7, 15, 1.6); this.showcaseRedLight.position.set(6.4, 2.8, 0.8); this.showcaseGroup.add(this.showcaseRedLight);
    this.showcaseKeyLight = new THREE.PointLight(0xfff6ea, 9, 20, 1.5); this.showcaseKeyLight.position.set(0, 4.2, 5.2); this.showcaseGroup.add(this.showcaseKeyLight);
    this.scene.add(this.showcaseGroup);

    // Lightweight weather particles (rain / snow)
    const pCount = this.isSoftwareGl ? 180 : 640;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 90;
      pPos[i * 3 + 1] = Math.random() * 28;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 124;
    }
    this.weatherGeo = new THREE.BufferGeometry();
    this.weatherGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    this.weatherMat = new THREE.PointsMaterial({ color: 0xcbe8ff, size: 0.24, transparent: true, opacity: 0.58, depthWrite: false });
    this.weatherPoints = new THREE.Points(this.weatherGeo, this.weatherMat);
    this.weatherPoints.visible = false;
    this.scene.add(this.weatherPoints);

    this.trainingMarkerGroup.visible = false;
    this.scene.add(this.trainingMarkerGroup);

    // eFootball-style translucent curved white ground trajectory ribbon + target reticle + pass ring
    const ribCanvas = document.createElement('canvas');
    ribCanvas.width = 64;
    ribCanvas.height = 128;
    const rctx = ribCanvas.getContext('2d');
    if (rctx) {
      const gradX = rctx.createLinearGradient(0, 0, 64, 0);
      gradX.addColorStop(0, 'rgba(255,255,255,0.0)');
      gradX.addColorStop(0.16, 'rgba(255,255,255,0.82)');
      gradX.addColorStop(0.5, 'rgba(255,255,255,0.92)');
      gradX.addColorStop(0.84, 'rgba(255,255,255,0.82)');
      gradX.addColorStop(1, 'rgba(255,255,255,0.0)');
      rctx.fillStyle = gradX;
      rctx.fillRect(0, 0, 64, 128);
      // Soft directional fade along length (bright near ball, softer near target)
      rctx.globalCompositeOperation = 'destination-in';
      const gradY = rctx.createLinearGradient(0, 0, 0, 128);
      gradY.addColorStop(0, 'rgba(255,255,255,0.18)');
      gradY.addColorStop(0.28, 'rgba(255,255,255,0.75)');
      gradY.addColorStop(0.82, 'rgba(255,255,255,0.68)');
      gradY.addColorStop(1, 'rgba(255,255,255,0.06)');
      rctx.fillStyle = gradY;
      rctx.fillRect(0, 0, 64, 128);
      rctx.globalCompositeOperation = 'source-over';
    }
    this.setPieceRibbonTex = new THREE.CanvasTexture(ribCanvas);
    this.setPieceRibbonTex.colorSpace = THREE.SRGBColorSpace;
    const RIBBON_SEGS = 28;
    const ribVerts = new Float32Array((RIBBON_SEGS + 1) * 2 * 3);
    const ribUvs = new Float32Array((RIBBON_SEGS + 1) * 2 * 2);
    const ribIndices: number[] = [];
    for (let i = 0; i <= RIBBON_SEGS; i++) {
      const v = i / RIBBON_SEGS;
      ribUvs[i * 4 + 0] = 0; ribUvs[i * 4 + 1] = v;
      ribUvs[i * 4 + 2] = 1; ribUvs[i * 4 + 3] = v;
      if (i < RIBBON_SEGS) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        ribIndices.push(a, c, b, b, c, d);
      }
    }
    this.setPieceRibbonGeo = new THREE.BufferGeometry();
    this.setPieceRibbonGeo.setAttribute('position', new THREE.BufferAttribute(ribVerts, 3));
    this.setPieceRibbonGeo.setAttribute('uv', new THREE.BufferAttribute(ribUvs, 2));
    this.setPieceRibbonGeo.setIndex(ribIndices);
    this.setPieceRibbonMesh = new THREE.Mesh(
      this.setPieceRibbonGeo,
      new THREE.MeshBasicMaterial({
        map: this.setPieceRibbonTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.setPieceRibbonMesh.visible = false;
    this.setPieceRibbonMesh.renderOrder = 3;
    this.scene.add(this.setPieceRibbonMesh);

    this.setPieceTargetGroup = new THREE.Group();
    const targetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.56, 32),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    );
    const targetDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.16, 20),
      new THREE.MeshBasicMaterial({ color: 0x00ff85, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }),
    );
    targetDot.position.z = 0.01;
    this.setPieceTargetGroup.add(targetRing, targetDot);
    this.setPieceTargetGroup.visible = false;
    this.setPieceTargetGroup.renderOrder = 4;
    this.scene.add(this.setPieceTargetGroup);

    this.setPiecePassRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.92, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.setPiecePassRing.rotation.x = -Math.PI / 2;
    this.setPiecePassRing.visible = false;
    this.setPiecePassRing.renderOrder = 4;
    this.scene.add(this.setPiecePassRing);

    this.currentTimeOfDay = initialConfig.timeOfDay ?? 'night';
    this.sim = new MatchSimulation({ homeClubId: initialConfig.homeClubId, awayClubId: initialConfig.awayClubId, homeFormation: initialConfig.homeFormation, awayFormation: initialConfig.awayFormation, durationMinutes: initialConfig.durationMinutes, difficulty: initialConfig.difficulty, demoMode: true });
    this.rebuildWorld(initialConfig, true); this.rebuildShowcasePlayers(initialConfig.homeClubId, initialConfig.awayClubId);
    this.applyStadiumLighting(this.currentTimeOfDay); this.setViewMode('menu');
    if (!this.isSoftwareGl) {
      try { this.renderer.compile(this.scene, this.camera); } catch { /* skip shader precompile on restricted GPUs */ }
    }
    this.commentator.setSpeakingListener((active) => stadiumAudio.setNarratorDucking(active));
    this.bindEvents(); this.lastTime = performance.now(); this.scheduleNextFrame();
  }

  public setMinimapCallback(cb: ((ballX: number, ballZ: number, entities: MinimapEntity[]) => void) | null) { this.minimapCb = cb; }
  public setViewMode(mode: SceneViewMode) {
    this.viewMode = mode;
    const isInspector = mode === 'inspector';
    if (this.stadium) this.stadium.group.visible = !isInspector;
    this.keyLight.visible = !isInspector;
    this.hemiLight.visible = !isInspector;
    this.rimLight.visible = !isInspector;
    if (this.weatherPoints && isInspector) this.weatherPoints.visible = false;
    if (this.inspectorScene) this.inspectorScene.group.visible = isInspector;
    if (this.orbitControls) this.orbitControls.enabled = isInspector;

    this.heroBallGroup.visible = mode === 'menu';
    this.showcaseGroup.visible = mode === 'showcase';
    const showMatch = mode === 'match';
    this.ballMesh.visible = showMatch;
    this.ballShadow.visible = showMatch;
    for (const r of this.playerRigs) r.root.visible = showMatch;
    if (this.refereeRig) this.refereeRig.root.visible = showMatch && !this.demoMode;
    for (const b of this.benchRigs) b.root.visible = showMatch && !this.demoMode;
    if (!showMatch) {
      this.setPieceRibbonMesh.visible = false;
      this.setPieceTargetGroup.visible = false;
      this.setPiecePassRing.visible = false;
    }
    if (this.subInRig) this.subInRig.root.visible = false;
    if (mode !== 'match') this.commentator.stop();
    if (mode === 'menu') {
      this.demoMode = true; this.onlineRole = null; this.netSnapshot = null;
      this.applyStadiumLighting(this.currentTimeOfDay); this.snapCamera();
      this.renderer.render(this.scene, this.camera);
    } else if (mode === 'showcase') {
      this.demoMode = true; this.onlineRole = null; this.netSnapshot = null;
      this.applyStadiumLighting(this.currentTimeOfDay);
      this.rebuildShowcasePlayers(this.showcaseClubIds.home, this.showcaseClubIds.away);
      this.snapCamera();
      this.renderer.render(this.scene, this.camera);
    }
  }
  private ensureInspectorReady() {
    if (!this.inspectorScene) {
      const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
      const rm = getClubById('real-madrid');
      this.inspectorScene = buildAnatomicalInspector(maxAniso, this.shadowTex, !this.isSoftwareGl, this.playerShared, rm.kit);
      this.scene.add(this.inspectorScene.group);
    }
    if (!this.orbitControls) {
      const controls = new OrbitControls(this.camera, this.renderer.domElement);
      controls.enableDamping = !this.isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.enablePan = false;
      controls.enableRotate = true;
      controls.enableZoom = true;
      controls.minDistance = 1.35;
      controls.maxDistance = 6.2;
      controls.minPolarAngle = 0.14;
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.target.set(0, 0.96, 0);
      controls.enabled = false;
      this.orbitControls = controls;
    }
  }
  public enterInspector() {
    if (this.viewMode === 'inspector') return;
    this.ensureInspectorReady();
    this.clearInputs();
    if (!this.demoMode && !this.onlineRole && this.sim.status !== 'paused' && this.sim.status !== 'halftime' && this.sim.status !== 'fulltime') {
      this.sim.togglePause();
      this.commentator.stop();
      this.emitHud();
    }
    this.inspectorReturnMode = this.viewMode;
    this.inspectorPrevCamPos.copy(this.camera.position);
    this.inspectorPrevCamQuat.copy(this.camera.quaternion);
    this.inspectorScene!.setLayerMode(this.inspectorLayer);
    this.scene.background = new THREE.Color(0x141618);
    this.scene.fog = new THREE.Fog(0x141618, 9, 24);
    this.renderer.toneMappingExposure = 1.12;
    this.setViewMode('inspector');
    this.resetInspectorCamera();
    this.inspectorScene?.updateAnimation(0.016, this.inspectorAnim, 1);
    this.renderer.render(this.scene, this.camera);
  }
  public exitInspector() {
    if (this.viewMode !== 'inspector') return;
    this.applyStadiumLighting(this.currentTimeOfDay);
    this.setViewMode(this.inspectorReturnMode);
    this.camera.position.copy(this.inspectorPrevCamPos);
    this.camera.quaternion.copy(this.inspectorPrevCamQuat);
    this.lastTime = performance.now();
    if (this.inspectorReturnMode === 'match') {
      this.emitHud();
    }
  }
  public setInspectorAnim(preset: InspectorAnimPreset) {
    this.inspectorAnim = preset;
    this.inspectorScene?.updateAnimation(0.016, preset, this.inspectorSpeed === 0 ? 1 : this.inspectorSpeed);
    if (this.viewMode === 'inspector') this.renderer.render(this.scene, this.camera);
  }
  public setInspectorLayer(layer: InspectorLayerMode) {
    this.inspectorLayer = layer;
    this.inspectorScene?.setLayerMode(layer);
    if (this.viewMode === 'inspector') this.renderer.render(this.scene, this.camera);
  }
  public setInspectorSpeed(speed: number) {
    this.inspectorSpeed = speed;
  }
  public resetInspectorCamera() {
    this.camera.position.set(0.0, 1.12, 3.65);
    if (this.orbitControls) {
      this.orbitControls.target.set(0, 0.72, 0);
      this.orbitControls.update();
    } else {
      this.camera.lookAt(0, 0.72, 0);
    }
    if (this.viewMode === 'inspector') this.renderer.render(this.scene, this.camera);
  }
  public setShowcaseClubs(homeClubId: string, awayClubId: string) {
    if (this.showcaseClubIds.home === homeClubId && this.showcaseClubIds.away === awayClubId) return;
    this.showcaseClubIds = { home: homeClubId, away: awayClubId }; this.config = { ...this.config, homeClubId, awayClubId };
    this.rebuildShowcasePlayers(homeClubId, awayClubId);
  }
  private rebuildShowcasePlayers(homeClubId: string, awayClubId: string) {
    if (this.showcaseHome) { this.showcaseGroup.remove(this.showcaseHome.rig); this.showcaseHome.dispose(); this.showcaseHome = null; }
    if (this.showcaseAway) { this.showcaseGroup.remove(this.showcaseAway.rig); this.showcaseAway.dispose(); this.showcaseAway = null; }
    const hc = getClubById(homeClubId), ac = getClubById(awayClubId);
    const homeStar = hc.players.find((pl) => pl.number === 9) ?? hc.players[Math.min(9, hc.players.length - 1)] ?? hc.players[0];
    const awayStar = ac.players[Math.min(9, ac.players.length - 1)] ?? ac.players[0];
    const lastWord = (nm?: string) => (nm ? nm.split(' ').slice(-1)[0].toUpperCase() : undefined);
    const homeName = lastWord(homeStar?.name) ?? 'MBAPPÉ';
    const h = buildShowcasePlayer(hc.kit, homeStar?.skinTone ?? '#ad7a56', homeStar?.hairColor ?? '#1e1916', homeStar?.number ?? 9, 'home', this.shadowTex, !this.isSoftwareGl, this.playerShared, {
      shirtNumber: homeStar?.number ?? 9,
      playerName: homeName,
      clubId: hc.id,
      clubAbbr: hc.abbr,
      crestColors: hc.crestColors,
      showWristband: true,
      appearance: getPlayerAppearanceVariant(homeName, homeStar?.number ?? 9, hc.id),
    });
    h.rig.position.set(-4.75, 0, 0); h.rig.rotation.y = 0.28; h.rig.scale.setScalar(1.48); this.showcaseGroup.add(h.rig); this.showcaseHome = h;
    const awayName = lastWord(awayStar?.name);
    const a = buildShowcasePlayer(ac.kit, awayStar?.skinTone ?? '#e6b89c', awayStar?.hairColor ?? '#292524', awayStar?.number ?? 7, 'away', this.shadowTex, !this.isSoftwareGl, this.playerShared, {
      shirtNumber: awayStar?.number ?? 7,
      playerName: awayName,
      clubId: ac.id,
      clubAbbr: ac.abbr,
      crestColors: ac.crestColors,
      showWristband: false,
      appearance: getPlayerAppearanceVariant(awayName, awayStar?.number ?? 7, ac.id),
    });
    a.rig.position.set(4.75, 0, 0); a.rig.rotation.y = -0.28; a.rig.scale.setScalar(1.48); this.showcaseGroup.add(a.rig); this.showcaseAway = a;
  }
  public setGraphicsQuality(quality: GraphicsQuality) {
    this.quality = quality;
    const tier = getGraphicsTierConfig(quality);
    if (!this.isSoftwareGl) {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier.maxPixelRatio));
      this.renderer.shadowMap.enabled = tier.shadowsEnabled;
      this.keyLight.castShadow = tier.shadowsEnabled;
      if (tier.shadowsEnabled && this.currentShadowSize !== tier.shadowMapSize) {
        this.currentShadowSize = tier.shadowMapSize;
        this.keyLight.shadow.mapSize.set(tier.shadowMapSize, tier.shadowMapSize);
        if (this.keyLight.shadow.map) {
          this.keyLight.shadow.map.dispose();
          this.keyLight.shadow.map = null;
        }
      }
      const frustum = tier.shadowFollowBall ? 42 : 62;
      this.keyLight.shadow.camera.left = -frustum;
      this.keyLight.shadow.camera.right = frustum;
      this.keyLight.shadow.camera.top = frustum;
      this.keyLight.shadow.camera.bottom = -frustum;
      this.keyLight.shadow.camera.updateProjectionMatrix();
    }
    this.stadium?.setTierFeatures(tier);
  }
  public setDefaultCamera(cam: CameraMode) { this.defaultCamera = cam; if (this.viewMode === 'match') { this.cameraMode = cam; this.emitHud(); } }
  public setTouchInput(patch: Partial<TouchInputState>) {
    if (!this.demoMode && this.viewMode === 'match') {
      stadiumAudio.unlock();
      this.commentator.unlock();
    }
    if (patch.moveX !== undefined) this.touchState.moveX = patch.moveX;
    if (patch.moveZ !== undefined) this.touchState.moveZ = patch.moveZ;
    if (patch.sprint !== undefined) this.touchState.sprint = patch.sprint;
    if (patch.shootHeld !== undefined) this.touchState.shootHeld = patch.shootHeld;
    if (patch.shootReleasedPower) this.touchState.shootReleasedPower = Math.max(this.touchState.shootReleasedPower, patch.shootReleasedPower);
    if (patch.passPressed) this.touchState.passPressed = true;
    if (patch.throughPressed) this.touchState.throughPressed = true;
    if (patch.tacklePressed) this.touchState.tacklePressed = true;
    if (patch.switchPressed) this.touchState.switchPressed = true;
    if (patch.crossPressed) this.touchState.crossPressed = true;
    if (patch.placement !== undefined) this.touchState.placement = patch.placement;
    if (patch.pressHeld !== undefined) this.touchState.pressHeld = patch.pressHeld;
  }
  public skipReplay() { this.sim.skipReplay(); if (this.viewMode === 'match') { this.syncLocal(0.016); this.snapCamera(); } this.emitHud(); }
  public skipEntrance() { this.sim.skipEntrance(); if (this.viewMode === 'match') { this.syncLocal(0.016); this.snapCamera(); } this.emitHud(); }
  public skipVarReview() { this.sim.skipVarReview(); if (this.viewMode === 'match') { this.syncLocal(0.016); this.snapCamera(); } this.emitHud(); }
  public setReplayAngle(angle: ReplayAngle) { this.sim.setReplayAngle(angle); this.emitHud(); }
  public treatInjuredPlayer() { this.sim.treatInjuredPlayer(); this.emitHud(); }
  public setWeatherCondition(cond: WeatherCondition) { this.sim.setWeatherCondition(cond); this.emitHud(); }
  public getLastPlayerRatings(): PlayerMatchPerformance[] { return this.lastMatchRatings; }
  public startTraining(drillId: TrainingDrillId, clubId: string) {
    this.clearTrainingRigs();
    this.demoMode = false;
    this.onlineRole = null;
    this.clearInputs();
    this.commentator.stop();
    const club = getClubById(clubId);
    const away = getClubById(clubId === 'real-madrid' ? 'barcelona' : 'real-madrid');
    const tier = getGraphicsTierConfig(this.quality);
    if (this.stadium) { this.scene.remove(this.stadium.group); this.stadium.dispose(); }
    this.stadium = buildStadium3D(
      Math.max(1, Math.round(this.renderer.capabilities.getMaxAnisotropy() * tier.anisotropyScale)),
      club.kit.primary,
      away.kit.primary,
      !this.isSoftwareGl && tier.shadowsEnabled,
      this.currentTimeOfDay,
    );
    this.stadium.setTierFeatures(tier);
    this.scene.add(this.stadium.group);
    for (const r of this.playerRigs) r.root.visible = false;
    if (this.refereeRig) this.refereeRig.root.visible = false;
    for (const b of this.benchRigs) b.root.visible = false;
    if (this.subInRig) this.subInRig.root.visible = false;
    this.trainingSession = new TrainingSession(drillId, clubId);
    const shadows = !this.isSoftwareGl && this.quality !== 'low';
    for (const p of this.trainingSession.players) {
      const targetClub = p.team === 'home' ? club : away;
      const rig = buildArticulatedPlayer(
        targetClub.kit,
        p.position === 'POR',
        p.team,
        p.skinTone,
        p.hairColor,
        this.playerShared,
        shadows,
        {
          shirtNumber: p.number,
          playerName: p.name?.split(' ').slice(-1)[0].toUpperCase(),
          clubId: targetClub.id,
          clubAbbr: targetClub.abbr,
          crestColors: targetClub.crestColors,
          showWristband: p.position !== 'POR',
        },
      );
      rig.root.position.set(p.x, 0, p.z);
      rig.root.rotation.y = p.facing;
      this.scene.add(rig.root);
      this.trainingRigs.push(rig);
    }
    this.trainingMarkerGroup.visible = true;
    this.heroBallGroup.visible = false;
    this.showcaseGroup.visible = false;
    this.ballMesh.visible = true;
    this.ballShadow.visible = true;
    this.viewMode = 'training';
    this.applyStadiumLighting(this.currentTimeOfDay);
    this.rebuildTrainingMarkers();
    this.callbacks.onTrainingUpdate?.(this.trainingSession.getHudState());
  }
  public restartTraining() {
    if (!this.trainingSession) return;
    this.trainingSession.restart();
    this.rebuildTrainingMarkers();
    this.callbacks.onTrainingUpdate?.(this.trainingSession.getHudState());
  }
  public stopTraining() {
    this.clearTrainingRigs();
    this.trainingSession = null;
    this.trainingMarkerGroup.visible = false;
    this.viewMode = 'menu';
    this.heroBallGroup.visible = true;
    this.ballMesh.visible = false;
    this.ballShadow.visible = false;
  }
  private clearTrainingRigs() {
    for (const r of this.trainingRigs) { r.skeleton.dispose(); this.scene.remove(r.root); }
    this.trainingRigs = [];
    while (this.trainingMarkerGroup.children.length > 0) {
      const ch = this.trainingMarkerGroup.children.pop() as THREE.Mesh;
      ch.geometry?.dispose();
      const mat = ch.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    }
  }
  private rebuildTrainingMarkers() {
    while (this.trainingMarkerGroup.children.length > 0) {
      const ch = this.trainingMarkerGroup.children.pop() as THREE.Mesh;
      ch.geometry?.dispose();
      const mat = ch.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    }
    if (!this.trainingSession) return;
    for (const m of this.trainingSession.markers) {
      if (m.kind === 'cleared') continue;
      const color = m.kind === 'gate' ? 0xfacc15 : m.kind === 'target' ? 0x38ffaa : 0x60a5fa;
      const isGoalTarget = m.y > 0.4;
      const geo = isGoalTarget
        ? new THREE.TorusGeometry(m.radius * 0.55, 0.08, 10, 24)
        : new THREE.RingGeometry(Math.max(0.25, m.radius - 0.24), m.radius, 28);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: m.kind === 'gate' ? 0.92 : 0.72, side: THREE.DoubleSide, depthWrite: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(m.x, isGoalTarget ? m.y : 0.06, m.z);
      if (!isGoalTarget) mesh.rotation.x = -Math.PI / 2;
      this.trainingMarkerGroup.add(mesh);
    }
  }
  public requestSubstitution(outPlayerId: string, inCardId: string): boolean {
    const ok = this.sim.requestSubstitution('home', outPlayerId, inCardId);
    if (ok) this.emitHud();
    return ok;
  }
  public setBenchWarmUp(cardId: string, warmingUp: boolean) {
    this.sim.setBenchWarmUp('home', cardId, warmingUp);
    this.emitHud();
  }
  public changeFormation(formation: FormationId) {
    this.sim.changeFormation('home', formation);
    this.emitHud();
  }
  public setTeamTactic(tactic: TeamTactic) {
    this.sim.setTeamTactic('home', tactic);
    this.emitHud();
  }
  public adjustSetPieceAim(deltaX: number) {
    this.sim.adjustSetPieceAim(deltaX);
    this.emitHud();
  }
  public cycleSetPieceCurve() {
    this.sim.cycleSetPieceCurve();
    this.emitHud();
  }
  public handleSetPieceTap(clientX: number, clientY: number) {
    const sp = this.sim.setPiece;
    if (!sp || this.demoMode) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.setPiecePointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.setPieceRaycaster.setFromCamera(this.setPiecePointerNdc, this.camera);

    const attackZ = this.sim.getAttackGoalZ(sp.team);
    const goalPlane = new THREE.Plane(new THREE.Vector3(0, 0, Math.sign(attackZ) > 0 ? -1 : 1), Math.abs(attackZ));
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    // Defending rival penalty: tap directly on left/center/right of the 3D goal
    if (sp.kind === 'penalty' && sp.team === 'away') {
      const hitGoal = new THREE.Vector3();
      if (this.setPieceRaycaster.ray.intersectPlane(goalPlane, hitGoal)) {
        this.sim.defendSetPiecePenaltyAt(hitGoal.x);
      } else {
        this.sim.defendSetPiecePenaltyAt(this.setPiecePointerNdc.x * GOAL_HALF_W);
      }
      this.emitHud();
      return;
    }

    if (sp.team !== 'home') return;

    // 1) For free kick / goal kick / corner / throw-in: check if user tapped a teammate to pass to
    if (sp.kind !== 'penalty') {
      let bestMateId: string | null = null;
      let bestPxDist = 48; // generous touch hit radius for Android & mouse
      const proj = new THREE.Vector3();
      for (const p of this.sim.players) {
        if (p.team !== 'home' || p.redCard || p.id === sp.takerId || p.roleIndex === 0) continue;
        proj.set(p.x, 1.05, p.z).project(this.camera);
        if (proj.z < -1 || proj.z > 1) continue;
        const sx = (proj.x * 0.5 + 0.5) * rect.width + rect.left;
        const sy = (-proj.y * 0.5 + 0.5) * rect.height + rect.top;
        const d = Math.hypot(clientX - sx, clientY - sy);
        if (d < bestPxDist) {
          bestPxDist = d;
          bestMateId = p.id;
        }
      }
      if (bestMateId) {
        this.sim.selectSetPiecePassTarget(bestMateId);
        this.emitHud();
        return;
      }
    }

    // 2) Tap on the 3D goal mouth first (great for penalties & free kicks!)
    const hitGoal = new THREE.Vector3();
    if (this.setPieceRaycaster.ray.intersectPlane(goalPlane, hitGoal)) {
      const withinGoal = Math.abs(hitGoal.x) <= GOAL_HALF_W * 1.18 && hitGoal.y >= -0.25 && hitGoal.y <= GOAL_HEIGHT * 1.3;
      if (sp.kind === 'penalty' || withinGoal) {
        this.sim.aimSetPieceTarget(
          Math.max(-GOAL_HALF_W * 0.94, Math.min(GOAL_HALF_W * 0.94, hitGoal.x)),
          Math.max(0.24, Math.min(GOAL_HEIGHT - 0.16, hitGoal.y)),
          attackZ,
        );
        this.emitHud();
        return;
      }
    }

    // 3) Fallback: tap anywhere on the pitch turf
    const hitGround = new THREE.Vector3();
    if (this.setPieceRaycaster.ray.intersectPlane(groundPlane, hitGround)) {
      this.sim.aimSetPieceTarget(hitGround.x, 0.25, hitGround.z);
      this.emitHud();
    }
  }
  public triggerSetPiece(power = 0.72, mode: 'pass' | 'cross' | 'shoot' = 'shoot') {
    this.sim.triggerManualSetPiece(power, mode);
    this.emitHud();
  }
  public shootPenaltyAt(normX: number, normY: number) {
    this.sim.shootPenaltyAt(normX, normY);
    this.emitHud();
  }
  public divePenaltyKeeper(normX: number, normY: number) {
    this.sim.divePenaltyKeeper(normX, normY);
    this.emitHud();
  }
  public loadDemoMatch() { this.setViewMode('menu'); }
  public startMatch(config: MatchConfig, homeSquadOverride?: PlayerCard[], awaySquadOverride?: PlayerCard[]) {
    this.config = config; this.showcaseClubIds = { home: config.homeClubId, away: config.awayClubId };
    this.demoMode = false; this.onlineRole = config.isMultiplayer ? (config.multiplayerRole ?? 'host') : null;
    this.netSnapshot = null; this.cameraMode = this.defaultCamera; this.clearInputs();
    this.lastBallOwnerName = ''; this.lastBallOwnerTeam = undefined;
    this.commentator.unlock(); this.commentator.reset();
    this.currentTimeOfDay = config.timeOfDay ?? 'night';
    this.rebuildWorld(config, false, homeSquadOverride, awaySquadOverride);
    this.setViewMode('match'); this.applyStadiumLighting(this.currentTimeOfDay); this.snapCamera(); this.emitHud();
  }
  public applyNetSnapshot(snap: NetMatchSnapshot) { this.netSnapshot = snap; }
  public togglePause() {
    if (!this.demoMode && !this.onlineRole) {
      this.sim.togglePause();
      if (this.sim.status === 'paused') this.commentator.stop();
      else this.commentator.unlock();
      this.lastTime = performance.now();
      this.clearInputs();
      this.emitHud();
    }
  }
  public resumeMatch() {
    if (this.sim.status === 'paused') {
      this.sim.togglePause();
      this.commentator.unlock();
      this.lastTime = performance.now();
      this.clearInputs();
      this.emitHud();
    }
  }
  public startSecondHalf() { this.commentator.unlock(); this.sim.startSecondHalf(); this.emitHud(); }
  public cycleCamera(): CameraMode { const o: CameraMode[] = ['broadcast', 'tele', 'behind']; this.cameraMode = o[(o.indexOf(this.cameraMode) + 1) % o.length]; this.emitHud(); return this.cameraMode; }
  public toggleMute(): boolean { const m = stadiumAudio.toggleMute(); this.emitHud(); return m; }
  public setCommentatorEnabled(enabled: boolean) { this.commentator.setEnabled(enabled); }
  public setCommentatorVolume(volume: number) { this.commentator.setVolume(volume); }
  public setCommentatorEngine(engine: CommentatorEngineMode) { this.commentator.setEngine(engine); }
  public setCommentatorDuo(enabled: boolean) { this.commentator.setDuoEnabled(enabled); }
  public setCommentatorStatusListener(cb: ((status: CommentatorStatus) => void) | null) { this.commentator.setStatusListener(cb); }
  public unlockCommentator() { this.commentator.unlock(); }
  private clearInputs() {
    this.keys.clear(); this.shootHeld = false; this.pressHeldKey = false; this.queuedShootPower = 0; this.queuedPass = false; this.queuedThrough = false; this.queuedTackle = false; this.queuedSwitch = false; this.queuedCross = false;
    this.touchState = { moveX: 0, moveZ: 0, sprint: false, shootHeld: false, shootReleasedPower: 0, passPressed: false, throughPressed: false, tacklePressed: false, switchPressed: false, crossPressed: false, pressHeld: false };
  }
  private rebuildWorld(config: MatchConfig, isDemo: boolean, homeSq?: PlayerCard[], awaySq?: PlayerCard[]) {
    const hc = getClubById(config.homeClubId), ac = getClubById(config.awayClubId);
    const tier = getGraphicsTierConfig(this.quality);
    this.currentTimeOfDay = config.timeOfDay ?? 'night';
    if (this.stadium) { this.scene.remove(this.stadium.group); this.stadium.dispose(); }
    this.stadium = buildStadium3D(
      Math.max(1, Math.round(this.renderer.capabilities.getMaxAnisotropy() * tier.anisotropyScale)),
      hc.kit.primary,
      ac.kit.primary,
      !this.isSoftwareGl && tier.shadowsEnabled,
      this.currentTimeOfDay,
    );
    this.stadium.setTierFeatures(tier);
    this.scene.add(this.stadium.group);
    this.lastGoalStatusForNet = '';
    this.lastTackleMarkAt = [];
    for (const r of this.playerRigs) { r.skeleton.dispose(); this.scene.remove(r.root); }
    this.playerRigs = [];
    if (this.refereeRig) { this.refereeRig.skeleton.dispose(); this.scene.remove(this.refereeRig.root); this.refereeRig = null; }
    for (const b of this.benchRigs) { b.skeleton.dispose(); this.scene.remove(b.root); }
    this.benchRigs = [];
    if (this.subInRig) { this.subInRig.skeleton.dispose(); this.scene.remove(this.subInRig.root); this.subInRig = null; }

    this.sim = new MatchSimulation({
      homeClubId: config.homeClubId,
      awayClubId: config.awayClubId,
      homeFormation: config.homeFormation,
      awayFormation: config.awayFormation,
      homeSquadOverride: homeSq,
      awaySquadOverride: awaySq,
      durationMinutes: config.durationMinutes,
      difficulty: config.difficulty,
      demoMode: isDemo,
      onlineMode: Boolean(config.isMultiplayer),
      weather: config.weather,
      importance: config.importance,
    });
    const shadows = !this.isSoftwareGl && this.quality !== 'low';
    for (const p of this.sim.players) {
      const targetClub = p.team === 'home' ? hc : ac;
      const rig = buildArticulatedPlayer(
        targetClub.kit,
        p.roleIndex === 0,
        p.team,
        p.skinTone,
        p.hairColor,
        this.playerShared,
        shadows,
        {
          shirtNumber: p.number,
          playerName: p.name?.split(' ').slice(-1)[0].toUpperCase(),
          clubId: targetClub.id,
          clubAbbr: targetClub.abbr,
          crestColors: targetClub.crestColors,
          showWristband: p.roleIndex !== 0 && (p.number === 9 || p.roleIndex >= 7),
        },
      );
      rig.root.position.set(p.x, 0, p.z); rig.root.rotation.y = p.facing; rig.root.visible = this.viewMode === 'match';
      this.scene.add(rig.root); this.playerRigs.push(rig);
    }
    this.refereeRig = buildRefereeRig(this.playerShared, shadows);
    this.refereeRig.root.visible = this.viewMode === 'match' && !isDemo;
    this.scene.add(this.refereeRig.root);

    // Home substitutes along touchline wearing high-vis bibs
    for (let i = 0; i < this.sim.homeBench.length; i++) {
      const bc = this.sim.homeBench[i].card;
      const brig = buildBenchPlayerRig(hc.kit, bc.skinTone, bc.hairColor, 0x38ffaa, this.playerShared, false, {
        shirtNumber: bc.number,
        playerName: bc.name.split(' ').slice(-1)[0].toUpperCase(),
        clubId: hc.id,
        clubAbbr: hc.abbr,
        crestColors: hc.crestColors,
      });
      brig.root.position.set(-PITCH_HALF_W - 2.9, 0, -14 - i * 2.2);
      brig.root.rotation.y = Math.PI * 0.5;
      brig.root.visible = this.viewMode === 'match' && !isDemo;
      this.scene.add(brig.root);
      this.benchRigs.push(brig);
    }
    // Incoming substitute runner mesh for visible sideline substitution animation
    this.subInRig = buildArticulatedPlayer(hc.kit, false, 'home', '#d4a373', '#1c1917', this.playerShared, shadows, {
      clubId: hc.id,
      clubAbbr: hc.abbr,
      crestColors: hc.crestColors,
    });
    this.subInRig.root.visible = false;
    this.scene.add(this.subInRig.root);
  }
  private applyStadiumLighting(mode: TimeOfDay = 'night') {
    this.currentTimeOfDay = mode;
    if (mode === 'day') {
      this.scene.background = new THREE.Color(0x7aaee0);
      this.scene.fog = new THREE.Fog(0x9bc3e5, 130, 300);
      this.keyLight.color.setHex(0xfff4dd);
      this.keyLight.intensity = 2.4;
      this.hemiLight.color.setHex(0xbfe0ff);
      this.hemiLight.groundColor.setHex(0x1f3f21);
      this.hemiLight.intensity = 0.78;
      this.rimLight.color.setHex(0xcfe8ff);
      this.rimLight.intensity = 0.54;
      this.renderer.toneMappingExposure = 0.98;
    } else if (mode === 'dusk') {
      this.scene.background = new THREE.Color(0x1f1930);
      this.scene.fog = new THREE.Fog(0x33243b, 122, 270);
      this.keyLight.color.setHex(0xffcb94);
      this.keyLight.intensity = 2.3;
      this.hemiLight.color.setHex(0x9d8bc4);
      this.hemiLight.groundColor.setHex(0x122216);
      this.hemiLight.intensity = 0.66;
      this.rimLight.color.setHex(0xff9452);
      this.rimLight.intensity = 0.85;
      this.renderer.toneMappingExposure = 1.06;
    } else {
      this.scene.background = new THREE.Color(0x050a14);
      this.scene.fog = new THREE.Fog(0x081322, 128, 275);
      this.keyLight.color.setHex(0xfff6e5);
      this.keyLight.intensity = 2.18;
      this.hemiLight.color.setHex(0x6ea8d6);
      this.hemiLight.groundColor.setHex(0x0d1f14);
      this.hemiLight.intensity = 0.62;
      this.rimLight.color.setHex(0x36e6be);
      this.rimLight.intensity = 0.72;
      this.renderer.toneMappingExposure = 1.04;
    }
    this.stadium?.setSkyMode(mode);
  }
  private sampleInput(): PlayerInputState {
    if (this.demoMode || (this.viewMode !== 'match' && this.viewMode !== 'training')) return EMPTY_INPUT;
    let rx = 0, rz = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) rx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) rx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) rz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) rz += 1;
    if (Math.hypot(this.touchState.moveX, this.touchState.moveZ) > 0.08) { rx = Math.max(-1, Math.min(1, rx + this.touchState.moveX)); rz = Math.max(-1, Math.min(1, rz + this.touchState.moveZ)); }
    const isBc = this.viewMode === 'match' && (this.cameraMode === 'broadcast' || this.cameraMode === 'tele');
    const canPressNow = this.sim.canTeamPress('home');
    const out: PlayerInputState = {
      moveX: isBc ? -rz : rx, moveZ: isBc ? rx : rz, sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchState.sprint,
      shootHeld: this.shootHeld || this.touchState.shootHeld, shootReleasedPower: Math.max(this.queuedShootPower, this.touchState.shootReleasedPower),
      passPressed: this.queuedPass || this.touchState.passPressed, throughPressed: this.queuedThrough || this.touchState.throughPressed,
      tacklePressed: this.queuedTackle || this.touchState.tacklePressed, switchPressed: this.queuedSwitch || this.touchState.switchPressed,
      crossPressed: this.queuedCross || this.touchState.crossPressed,
      placement: (this.keys.has('ShiftLeft') && this.shootHeld) || Boolean(this.touchState.placement),
      pressHeld: canPressNow && (this.pressHeldKey || Boolean(this.touchState.pressHeld)),
      curve: (this.keys.has('KeyQ') ? -0.85 : 0) + (this.keys.has('KeyZ') ? 0.85 : 0),
    };
    this.queuedShootPower = 0; this.queuedPass = false; this.queuedThrough = false; this.queuedTackle = false; this.queuedSwitch = false; this.queuedCross = false;
    this.touchState.shootReleasedPower = 0; this.touchState.passPressed = false; this.touchState.throughPressed = false; this.touchState.tacklePressed = false; this.touchState.switchPressed = false; this.touchState.crossPressed = false;
    return out;
  }
  private scheduleNextFrame() { if (this.disposed) return; if (this.isSoftwareGl) this.afterDraw(() => this.tick()); else this.rafId = requestAnimationFrame(() => this.tick()); }
  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') { this.rafId = window.setTimeout(cb, 80); return; }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    const poll = () => {
      if (this.disposed) { if (sync) gl.deleteSync(sync); return; }
      if (sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) this.rafId = window.setTimeout(poll, 6);
      else { if (sync) gl.deleteSync(sync); this.rafId = window.setTimeout(cb, 80); }
    };
    this.rafId = window.setTimeout(poll, 6);
  }
  private tick() {
    if (this.disposed) return;
    const now = performance.now(), dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now; this.animTime += dt;
    if (this.viewMode === 'menu') {
      this.heroBallMesh.rotation.y = -0.05 + Math.sin(this.animTime * 0.42) * 0.12;
      this.heroBallMesh.position.y = 1.18 + Math.sin(this.animTime * 1.15) * 0.025;
      this.updateCamera(dt);
    } else if (this.viewMode === 'showcase') {
      const b = Math.sin(this.animTime * 2.1);
      if (this.showcaseHome) {
        this.showcaseHome.bones.Hips.position.y = 0.78 + b * 0.01;
        this.showcaseHome.bones.Spine.rotation.x = 0.03 + b * 0.014;
        this.showcaseHome.bones.Head.rotation.y = Math.sin(this.animTime * 0.7) * 0.1;
        this.showcaseHome.bones.LeftUpperArm.rotation.x = b * 0.035;
        this.showcaseHome.bones.RightUpperArm.rotation.x = -b * 0.025;
      }
      if (this.showcaseAway) {
        this.showcaseAway.bones.Hips.position.y = 0.78 - b * 0.01;
        this.showcaseAway.bones.Spine.rotation.x = 0.03 - b * 0.014;
        this.showcaseAway.bones.Head.rotation.y = -Math.sin(this.animTime * 0.65) * 0.1;
        this.showcaseAway.bones.RightUpperArm.rotation.x = -b * 0.035;
        this.showcaseAway.bones.LeftUpperArm.rotation.x = b * 0.025;
      }
      this.updateCamera(dt);
    } else if (this.viewMode === 'inspector') {
      if (this.inspectorScene && this.inspectorSpeed > 0) {
        this.inspectorScene.updateAnimation(dt, this.inspectorAnim, this.inspectorSpeed);
      }
      this.orbitControls?.update();
    } else if (this.viewMode === 'training' && this.trainingSession) {
      const input = this.sampleInput();
      const prevMarkerCount = this.trainingSession.markers.filter((m) => m.kind !== 'cleared').length;
      this.trainingSession.step(dt, input);
      const nextMarkerCount = this.trainingSession.markers.filter((m) => m.kind !== 'cleared').length;
      if (nextMarkerCount !== prevMarkerCount) this.rebuildTrainingMarkers();
      const b = this.trainingSession.ball;
      this.ballMesh.position.set(b.x, b.y, b.z);
      this.ballShadow.position.set(b.x, 0.025, b.z);
      for (let i = 0; i < this.trainingSession.players.length; i++) {
        const p = this.trainingSession.players[i];
        const rig = this.trainingRigs[i];
        if (!rig) continue;
        rig.root.position.set(p.x, 0, p.z);
        rig.root.rotation.y = p.facing;
        animatePlayerRig(rig, Math.hypot(p.vx, p.vz), p.stridePhase, p.kickTimer, p.tackleTimer, p.diveTimer, p.diveDir, i === 0, {
          animState: p.animState,
          gkAction: p.gkAction,
          headerTimer: p.headerTimer,
          dt,
          facing: p.facing,
        });
      }
      this.trainingEmitAccum += dt;
      if (this.trainingEmitAccum >= 0.095) {
        this.trainingEmitAccum = 0;
        this.callbacks.onTrainingUpdate?.(this.trainingSession.getHudState());
      }
      this.updateCamera(dt);
    } else {
      const input = this.sampleInput();
      if (this.onlineRole) {
        this.netInputAccum += dt; if (this.netInputAccum >= 0.05) { this.netInputAccum = 0; this.callbacks.onSendNetInput?.(input); }
        if (this.netSnapshot) this.applyRemote(this.netSnapshot, dt);
      } else {
        const prev = this.sim.status; this.sim.step(dt, input, EMPTY_INPUT);
        if (prev !== 'fulltime' && this.sim.status === 'fulltime') {
          this.lastMatchRatings = this.sim.getPlayerRatings();
          this.callbacks.onFulltime(this.sim.homeScore, this.sim.awayScore);
        }
        let shotEvent = false;
        let passEvent = false;
        let tackleEvent = false;
        for (const s of this.sim.consumeSounds()) {
          stadiumAudio.play(s);
          if (s.type === 'kick') {
            if ((s.power ?? 0) >= 0.72) shotEvent = true;
            else passEvent = true;
          } else if (s.type === 'tackle') {
            tackleEvent = true;
          }
        }
        const impBoost = this.sim.matchImportance === 'final' ? 0.2 : this.sim.matchImportance === 'knockout' ? 0.12 : 0;
        stadiumAudio.setCrowdIntensity(Math.min(1, this.sim.crowdIntensity + impBoost));
        stadiumAudio.setWeatherAudio(this.sim.weather.condition, this.sim.weather.intensity);
        // Away possession hostility & occasional whistling in home half
        const awayHasBall = Boolean(this.sim.ball.ownerId?.startsWith('away')) && this.sim.status === 'playing';
        const deepHome = this.sim.ball.z > 8;
        stadiumAudio.setCrowdHostility(awayHasBall ? (deepHome ? 0.9 : 0.45) : 0);
        if (awayHasBall && deepHome && this.animTime - this.lastAwayBooAt > 7.5) {
          this.lastAwayBooAt = this.animTime;
          stadiumAudio.play({ type: 'boo', power: 0.45 });
        }
        if (!this.demoMode) {
          const b = this.sim.ball;
          const owner = b.ownerId ? this.sim.players.find((p) => p.id === b.ownerId) : undefined;
          if (owner) {
            this.lastBallOwnerName = owner.name;
            this.lastBallOwnerTeam = owner.team;
          }
          const resolvedOwnerTeam = owner?.team ?? (shotEvent ? this.lastBallOwnerTeam : undefined);
          const resolvedOwnerName = owner?.name ?? (shotEvent ? this.lastBallOwnerName : undefined);
          this.commentator.update({
            status: this.sim.status,
            minute: this.sim.getMinute(),
            half: this.sim.half,
            homeTeamName: this.sim.homeClub.shortName,
            awayTeamName: this.sim.awayClub.shortName,
            homeScore: this.sim.homeScore,
            awayScore: this.sim.awayScore,
            possession: !b.ownerId ? 'loose' : b.ownerId.startsWith('home') ? 'home' : 'away',
            ballOwnerName: resolvedOwnerName,
            ballOwnerTeam: resolvedOwnerTeam,
            ballSpeedKmh: Math.round(Math.hypot(b.vx, b.vy, b.vz) * 3.6),
            ballX: b.x,
            ballZ: b.z,
            attackGoalZForOwner: resolvedOwnerTeam ? this.sim.getAttackGoalZ(resolvedOwnerTeam) : undefined,
            recentEvents: this.sim.events,
            tackleEvent,
            shotEvent,
            passEvent,
            demoMode: this.demoMode,
          });
        }
        this.syncLocal(dt);
      }
      this.updateCamera(dt); this.updateCrowd(dt); this.updateWeatherVisuals(dt); this.hudEmitAccum += dt;
      const canPressNow = this.sim.canTeamPress('home');
      const ownerChanged =
        this.lastEmittedOwner !== this.sim.ball.ownerId ||
        this.lastEmittedStatus !== this.sim.status ||
        this.lastEmittedCanPress !== canPressNow;
      if (ownerChanged || this.hudEmitAccum >= 0.095) { this.hudEmitAccum = 0; this.emitHud(); }
      if (this.minimapCb) {
        const players = this.sim.players;
        if (this.minimapEntities.length !== players.length) {
          this.minimapEntities = players.map((p) => ({ x: p.x, z: p.z, team: p.team, isActive: false }));
        }
        const activeIdx = this.onlineRole === 'guest' ? this.sim.awayActiveIdx : this.sim.homeActiveIdx;
        for (let i = 0; i < players.length; i++) {
          const me = this.minimapEntities[i];
          me.x = players[i].x;
          me.z = players[i].z;
          me.team = players[i].team;
          me.isActive = i === activeIdx;
        }
        this.minimapCb(this.sim.ball.x, this.sim.ball.z, this.minimapEntities);
      }
    }
    this.renderer.render(this.scene, this.camera); this.scheduleNextFrame();
  }
  private syncLocal(dt: number) {
    const b = this.sim.ball; this.ballMesh.position.set(b.x, b.y, b.z);
    const tier = getGraphicsTierConfig(this.quality);
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 0.1) { _spinAxis.set(b.vz, 0, -b.vx).normalize(); _ballQuat.setFromAxisAngle(_spinAxis, (sp / BALL_RADIUS) * dt); this.ballMesh.quaternion.premultiply(_ballQuat); }
    if (Math.abs(b.spinY) > 0.25) { _spinAxis.set(0, 1, 0); _ballQuat.setFromAxisAngle(_spinAxis, b.spinY * 0.22 * dt); this.ballMesh.quaternion.premultiply(_ballQuat); }
    this.ballShadow.position.set(b.x, 0.025, b.z);
    const sc = Math.max(0.45, 1 - (b.y - BALL_RADIUS) * 0.08); this.ballShadow.scale.set(sc, sc, 1);

    // Trigger dynamic goal net ripple when a goal is scored or ball enters the net mouth
    if (this.stadium) {
      if (this.sim.status === 'goal' && this.lastGoalStatusForNet !== 'goal') {
        const gSign: -1 | 1 = b.z >= 0 ? 1 : -1;
        this.stadium.triggerGoalNetRipple(gSign, b.x, Math.max(0.35, b.y), Math.min(1.5, Math.max(0.55, sp / 18)));
      }
      this.lastGoalStatusForNet = this.sim.status;
      this.stadium.updateGoalNets(dt, this.sim.weather.windSpeedKmh / 15, tier.netRippleEnabled);
    }

    // Dynamic shadow frustum following ball zone for razor-sharp player shadows on High/Ultra
    if (!this.isSoftwareGl && tier.shadowsEnabled && tier.shadowFollowBall) {
      const followRate = 1 - Math.exp(-3.2 * dt);
      this.shadowFocusX += (b.x * 0.65 - this.shadowFocusX) * followRate;
      this.shadowFocusZ += (b.z * 0.72 - this.shadowFocusZ) * followRate;
      this.keyLight.target.position.set(this.shadowFocusX, 0, this.shadowFocusZ);
      this.keyLight.position.set(this.shadowFocusX + 34, 52, this.shadowFocusZ + 38);
    }
    for (let i = 0; i < this.sim.players.length; i++) {
      const p = this.sim.players[i], r = this.playerRigs[i]; if (!r) continue;
      r.root.visible = !p.redCard && this.viewMode === 'match';
      r.root.position.set(p.x, 0, p.z); r.root.rotation.y = p.facing;
      if (this.stadium && tier.turfWearMarks && p.tackleTimer > 0.18) {
        const lastT = this.lastTackleMarkAt[i] ?? -10;
        if (this.animTime - lastT > 1.2) {
          this.lastTackleMarkAt[i] = this.animTime;
          this.stadium.addTurfWearMark(p.x, p.z, 1.0 + Math.random() * 0.45, p.facing, true);
        }
      }
      const bdx = b.x - p.x;
      const bdz = b.z - p.z;
      let ballLocal: { x: number; y: number; z: number } | null = null;
      if (bdx * bdx + bdz * bdz < 360) {
        const cf = Math.cos(p.facing);
        const sf = Math.sin(p.facing);
        _ballLocal.x = bdx * cf - bdz * sf;
        _ballLocal.y = b.y;
        _ballLocal.z = bdx * sf + bdz * cf;
        ballLocal = _ballLocal;
      }
      animatePlayerRig(
        r,
        Math.hypot(p.vx, p.vz),
        p.stridePhase,
        p.kickTimer,
        p.tackleTimer,
        p.diveTimer,
        p.diveDir,
        !this.demoMode && i === this.sim.homeActiveIdx,
        {
          animState: p.animState,
          celebrateStyle: p.celebrateStyle,
          gkAction: p.gkAction,
          headerTimer: p.headerTimer,
          volleyTimer: p.volleyTimer,
          fallTimer: p.fallTimer,
          protestTimer: p.protestTimer,
          celebrateTimer: p.celebrateTimer,
          throwInTimer: p.throwInTimer,
          gkRecoverTimer: p.gkRecoverTimer,
          stamina: p.stamina,
          redCard: p.redCard,
          exitingPitch: p.exitingPitch,
          preferredFoot: p.preferredFoot,
          receiveTimer: p.receiveTimer,
          shielding: p.shielding,
          kickKind: p.kickKind,
          dt,
          facing: p.facing,
          ballLocal,
          ballSpeed: sp,
        },
      );
    }

    // Referee animation, whistle/pointing gestures & 3D card display
    if (this.refereeRig && !this.demoMode) {
      const ref = this.sim.referee;
      this.refereeRig.root.visible = true;
      this.refereeRig.root.position.set(ref.x, 0, ref.z);
      this.refereeRig.root.rotation.y = ref.facing;
      const refSpeed = ref.phase === 'running_to_spot' ? 8.5 : ref.phase && ref.phase !== 'none' ? 0 : 3.2;
      animatePlayerRig(this.refereeRig, refSpeed, ref.stridePhase, 0, 0, 0, 1, false, {
        refereePhase: ref.phase,
        dt,
        facing: ref.facing,
      });
      if (ref.armRaised && ref.cardColor) {
        this.refereeRig.bones.RightUpperArm.rotation.x = -2.75;
        this.refereeRig.bones.RightForeArm.rotation.x = -0.15;
        this.refereeRig.cardMesh.visible = true;
        this.refereeRig.cardMat.color.setHex(ref.cardColor === 'red' ? 0xff2244 : 0xfacc15);
      } else {
        this.refereeRig.cardMesh.visible = false;
      }
    }

    // Touchline warming-up substitutes
    if (!this.demoMode) {
      for (let i = 0; i < this.benchRigs.length; i++) {
        const entry = this.sim.homeBench[i];
        const rig = this.benchRigs[i];
        if (!entry || entry.used) { rig.root.visible = false; continue; }
        rig.root.visible = true;
        if (entry.warmingUp) {
          const jogZ = -14 - i * 2.2 + Math.sin(this.animTime * 2.1 + i) * 3.5;
          const benchFacing = Math.cos(this.animTime * 2.1 + i) >= 0 ? 0 : Math.PI;
          rig.root.position.set(-PITCH_HALF_W - 2.9, 0, jogZ);
          rig.root.rotation.y = benchFacing;
          animatePlayerRig(rig, 3.8, this.animTime * 7.5 + i, 0, 0, 0, 1, false, { dt, facing: benchFacing });
        } else {
          rig.root.position.set(-PITCH_HALF_W - 3.6, 0, -14 - i * 2.2);
          rig.root.rotation.y = Math.PI * 0.5;
          animatePlayerRig(rig, 0, 0, 0, 0, 0, 1, false, { dt, facing: Math.PI * 0.5 });
        }
      }
    }

    // Sideline incoming substitute runner animation
    if (this.subInRig) {
      const sub = this.sim.substitutionAnim;
      if (sub && this.sim.status === 'substitution') {
        this.subInRig.root.visible = true;
        this.subInRig.root.position.set(sub.inX, 0, sub.inZ);
        this.subInRig.root.rotation.y = Math.PI * 0.5;
        animatePlayerRig(this.subInRig, 5.2, this.animTime * 11, 0, 0, 0, 1, true, { dt, facing: Math.PI * 0.5 });
      } else {
        this.subInRig.root.visible = false;
      }
    }

    // eFootball-style curved translucent white ground trajectory ribbon + target reticle + teammate ring
    const spState = this.sim.setPiece;
    if (spState && spState.team === 'home' && !this.demoMode) {
      const attackZ = this.sim.getAttackGoalZ('home');
      const passMate = spState.passTargetPlayerId
        ? this.sim.players.find((p) => p.id === spState.passTargetPlayerId && !p.redCard)
        : null;

      let endX = 0;
      let endY = 0.08;
      let endZ = attackZ;
      let showGoalReticle = false;

      if (passMate) {
        endX = passMate.x;
        endZ = passMate.z;
        endY = 0.08;
        this.setPiecePassRing.visible = true;
        this.setPiecePassRing.position.set(passMate.x, 0.07, passMate.z);
        this.setPiecePassRing.scale.setScalar(1 + Math.sin(this.animTime * 6) * 0.08);
        this.setPieceTargetGroup.visible = false;
      } else {
        this.setPiecePassRing.visible = false;
        if (spState.manualTargetX != null && spState.manualTargetZ != null) {
          endX = spState.manualTargetX;
          endZ = spState.manualTargetZ;
          endY = spState.manualTargetY ?? 1.2;
          showGoalReticle = true;
        } else if (spState.kind === 'corner') {
          endX = -Math.sign(spState.spotX || 1) * 2.5 + Math.sin(spState.aimAngle) * 10;
          endZ = attackZ - Math.sign(attackZ) * 9.0;
        } else if (spState.kind === 'penalty') {
          endX = spState.aimAngle * (GOAL_HALF_W * 1.48);
          endZ = attackZ;
          endY = 1.25;
        } else if (spState.kind === 'free_kick') {
          const baseAngle = Math.atan2(-spState.spotX, attackZ - spState.spotZ);
          const finalAngle = baseAngle + spState.aimAngle * 0.55;
          const dist = Math.min(22, Math.hypot(spState.spotX, attackZ - spState.spotZ) * 0.85);
          endX = spState.spotX + Math.sin(finalAngle) * dist;
          endZ = spState.spotZ + Math.cos(finalAngle) * dist;
        } else if (spState.kind === 'goal_kick') {
          endX = Math.sin(spState.aimAngle * 0.75) * 18;
          endZ = spState.spotZ + Math.sign(attackZ) * 18;
        } else {
          endX = spState.spotX - Math.sign(spState.spotX || 1) * 12;
          endZ = spState.spotZ;
        }

        if (showGoalReticle) {
          this.setPieceTargetGroup.visible = true;
          const onGoalLine = Math.abs(Math.abs(endZ) - Math.abs(attackZ)) < 1.2 && endY > 0.35;
          if (onGoalLine) {
            this.setPieceTargetGroup.position.set(endX, endY, attackZ - Math.sign(attackZ) * 0.08);
            this.setPieceTargetGroup.lookAt(spState.spotX, endY, spState.spotZ);
          } else {
            this.setPieceTargetGroup.position.set(endX, 0.08, endZ);
            this.setPieceTargetGroup.rotation.set(-Math.PI / 2, 0, 0);
          }
          const pulse = 1 + Math.sin(this.animTime * 6.5) * 0.1;
          this.setPieceTargetGroup.scale.setScalar(pulse);
        } else {
          this.setPieceTargetGroup.visible = false;
        }
      }

      // Build smooth curved ribbon on turf from ball toward target
      const sx = spState.spotX;
      const sz = spState.spotZ;
      const dx = endX - sx;
      const dz = endZ - sz;
      const totalDist = Math.hypot(dx, dz) || 1;
      const ribbonLen = Math.min(totalDist, spState.kind === 'free_kick' && !passMate ? 19 : totalDist);
      const tx = sx + (dx / totalDist) * ribbonLen;
      const tz = sz + (dz / totalDist) * ribbonLen;
      const ux = dx / totalDist;
      const uz = dz / totalDist;
      const nx = -uz;
      const nz = ux;
      const curveMag = passMate ? 0 : (spState.savedCurve ?? 0) * Math.min(4.8, ribbonLen * 0.24);
      const cx = (sx + tx) * 0.5 + nx * curveMag;
      const cz = (sz + tz) * 0.5 + nz * curveMag;

      const posAttr = this.setPieceRibbonGeo.getAttribute('position') as THREE.BufferAttribute;
      const RIBBON_SEGS = 28;
      for (let i = 0; i <= RIBBON_SEGS; i++) {
        const t = i / RIBBON_SEGS;
        const omt = 1 - t;
        const px = omt * omt * sx + 2 * omt * t * cx + t * t * tx;
        const pz = omt * omt * sz + 2 * omt * t * cz + t * t * tz;
        // Tangent for perpendicular ribbon width
        const dtx = 2 * omt * (cx - sx) + 2 * t * (tx - cx);
        const dtz = 2 * omt * (cz - sz) + 2 * t * (tz - cz);
        const dtl = Math.hypot(dtx, dtz) || 1;
        const rnx = -dtz / dtl;
        const rnz = dtx / dtl;
        const halfW = 0.2 + t * 0.34;
        const y = 0.065;
        posAttr.setXYZ(i * 2, px - rnx * halfW, y, pz - rnz * halfW);
        posAttr.setXYZ(i * 2 + 1, px + rnx * halfW, y, pz + rnz * halfW);
      }
      posAttr.needsUpdate = true;
      const mat = this.setPieceRibbonMesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(passMate ? 0x38bdf8 : 0xffffff);
      mat.opacity = passMate ? 0.7 : 0.62;
      this.setPieceRibbonMesh.visible = true;
    } else {
      this.setPieceRibbonMesh.visible = false;
      this.setPieceTargetGroup.visible = false;
      this.setPiecePassRing.visible = false;
    }
  }
  private applyRemote(snap: NetMatchSnapshot, dt: number) {
    const [bx, by, bz, vx, , vz] = snap.ball;
    this.sim.ball.x += (bx - this.sim.ball.x) * Math.min(1, dt * 16); this.sim.ball.y += (by - this.sim.ball.y) * Math.min(1, dt * 16); this.sim.ball.z += (bz - this.sim.ball.z) * Math.min(1, dt * 16);
    this.sim.ball.vx = vx; this.sim.ball.vz = vz; this.ballMesh.position.set(this.sim.ball.x, this.sim.ball.y, this.sim.ball.z); this.ballShadow.position.set(this.sim.ball.x, 0.025, this.sim.ball.z);
    this.sim.homeScore = snap.homeScore; this.sim.awayScore = snap.awayScore; this.sim.status = snap.status; this.sim.half = snap.half;
    this.sim.homeActiveIdx = snap.homeActiveIdx; this.sim.awayActiveIdx = snap.awayActiveIdx; this.sim.bannerText = snap.bannerText;
    for (let i = 0; i < snap.players.length && i < this.playerRigs.length; i++) {
      const [px, pz, facing, stride] = snap.players[i], p = this.sim.players[i], oldX = p.x, oldZ = p.z;
      p.x += (px - p.x) * Math.min(1, dt * 14); p.z += (pz - p.z) * Math.min(1, dt * 14); p.facing = facing; p.stridePhase = stride;
      const r = this.playerRigs[i]; r.root.position.set(p.x, 0, p.z); r.root.rotation.y = facing;
      animatePlayerRig(
        r,
        Math.hypot(p.x - oldX, p.z - oldZ) / Math.max(0.016, dt),
        stride,
        0,
        0,
        0,
        1,
        this.onlineRole === 'guest' ? i === snap.awayActiveIdx : i === snap.homeActiveIdx,
        { dt, facing },
      );
    }
  }
  private computeCameraTargets() {
    if (this.viewMode === 'menu') { const d = Math.sin(this.animTime * 0.22) * 0.35; _camPos.set(-0.25 + d, 1.85, 4.65); _camTarget.set(0.35, 0.95, -24.0); return; }
    if (this.viewMode === 'showcase') { const d = Math.sin(this.animTime * 0.35) * 0.12; _camPos.set(d, 2.25, 9.2); _camTarget.set(0, 0.85, -18.0); return; }
    if (this.viewMode === 'training' && this.trainingSession) {
      const hero = this.trainingSession.players[0];
      const goalZ = -PITCH_HALF_L;
      if (this.trainingSession.config.role === 'keeper') {
        _camPos.set(hero.x * 0.45, 3.2, goalZ - 5.2);
        _camTarget.set(0, 1.3, goalZ + 14);
      } else {
        _camPos.set(hero.x * 0.72, 6.4, hero.z + 13.5);
        _camTarget.set(hero.x * 0.35, 1.4, Math.max(goalZ, hero.z - 16));
      }
      return;
    }
    const b = this.sim.ball;
    const sp = this.sim.setPiece;
    if (this.sim.status === 'entrance') {
      const es = this.sim.entranceState;
      const t = es ? es.progress : 0.5;
      if (!es || es.stage === 'stadium') {
        _camPos.set(-34 + t * 24, 20 - t * 6, 26 - t * 14);
        _camTarget.set(0, 1.8, 0);
      } else if (es.stage === 'walkout') {
        _camPos.set(-22, 5.0, Math.sin(this.animTime * 0.5) * 4 + 8);
        _camTarget.set(0, 1.3, 0);
      } else if (es.stage === 'lineups') {
        _camPos.set(0, 9.5, 24);
        _camTarget.set(0, 1.2, 0);
      } else if (es.stage === 'captains') {
        _camPos.set(-5.8, 2.2, 5.6);
        _camTarget.set(0, 1.45, 0);
      } else if (es.stage === 'handshake') {
        _camPos.set(6.4, 2.5, -4.8);
        _camTarget.set(0, 1.35, 0);
      } else {
        _camPos.set(-4.2, 3.2, 4.2);
        _camTarget.set(0, 1.15, 0);
      }
    } else if (this.sim.status === 'var_review' && this.sim.varReview) {
      const vx = this.sim.varReview.spotX ?? b.x;
      const vz = this.sim.varReview.spotZ ?? b.z;
      const ang = this.animTime * 0.45;
      _camPos.set(vx + Math.cos(ang) * 14, 6.4, vz + Math.sin(ang) * 12);
      _camTarget.set(vx, 1.25, vz);
    } else if (this.sim.status === 'substitution' && this.sim.substitutionAnim) {
      const sub = this.sim.substitutionAnim;
      _camPos.set(sub.touchlineX + 18, 7.2, sub.touchlineZ + 12);
      _camTarget.set(sub.touchlineX + 1.5, 1.2, sub.touchlineZ * 0.5);
    } else if (this.sim.status === 'replay') {
      const ang = this.sim.replayAngle;
      if (ang === 'behind_goal') {
        const gzSign = b.z < 0 ? -1 : 1;
        _camPos.set(b.x * 0.35, 3.4, gzSign * (PITCH_HALF_L + 6.5));
        _camTarget.set(b.x * 0.6, 1.2, b.z - gzSign * 8);
      } else if (ang === 'sideline') {
        _camPos.set(-28 + Math.sin(this.animTime * 0.5) * 4, 4.6, b.z);
        _camTarget.set(b.x, 1.25, b.z);
      } else if (ang === 'closeup') {
        _camPos.set(b.x - 5.2, 2.35, b.z - 5.6);
        _camTarget.set(b.x, 1.15, b.z);
      } else {
        _camPos.set(b.x - 18 + Math.sin(this.animTime * 0.6) * 5, 11.2, b.z - 14);
        _camTarget.set(b.x, 1.3, b.z);
      }
    } else if (this.sim.status === 'goal') {
      // Heroic celebration camera tracks the celebrating scorer & converging teammates (strictly separate from replay)
      const scorer =
        (this.sim.scorerId ? this.sim.players.find((pl) => pl.id === this.sim.scorerId) : null) ??
        this.sim.players.find((pl) => pl.team === this.sim.scorerTeam && pl.celebrateTimer > 0);
      const sx = scorer ? scorer.x : b.x;
      const sz = scorer ? scorer.z : b.z;
      const sf = scorer ? scorer.facing : 0;
      const orbit = this.animTime * 0.55;
      _camPos.set(sx + Math.sin(sf + 0.65 + orbit * 0.35) * 6.8, 2.75, sz + Math.cos(sf + 0.65 + orbit * 0.35) * 6.8);
      _camTarget.set(sx, 1.35, sz);
    } else if (this.sim.status === 'penalty_shootout' && this.sim.penaltyShootout) {
      const turn = this.sim.penaltyShootout.turn;
      const attackZ = this.sim.getAttackGoalZ(turn);
      const sign = Math.sign(attackZ);
      const penZ = attackZ - sign * 11.0;
      _camPos.set(0, 3.8, penZ - sign * 10.5);
      _camTarget.set(0, 1.45, attackZ);
    } else if (sp && sp.kind === 'penalty') {
      const attackZ = this.sim.getAttackGoalZ(sp.team);
      const sign = Math.sign(attackZ);
      _camPos.set(sp.spotX * 0.25, 2.95, sp.spotZ - sign * 8.6);
      _camTarget.set(0, 1.35, attackZ);
    } else if (sp && sp.kind === 'free_kick') {
      const attackZ = this.sim.getAttackGoalZ(sp.team);
      const d = Math.hypot(sp.spotX, attackZ - sp.spotZ) || 1;
      const nx = -sp.spotX / d, nz = (attackZ - sp.spotZ) / d;
      _camPos.set(sp.spotX - nx * 7.8, 3.05, sp.spotZ - nz * 7.8);
      _camTarget.set(0, 1.4, attackZ);
    } else if (sp && sp.kind === 'corner') {
      const attackZ = this.sim.getAttackGoalZ(sp.team);
      _camPos.set(sp.spotX + Math.sign(sp.spotX) * 6.5, 8.8, sp.spotZ + Math.sign(sp.spotZ) * 6.5);
      _camTarget.set(0, 1.5, attackZ - Math.sign(attackZ) * 10);
    } else if (this.cameraMode === 'broadcast') {
      const bc = computeBroadcastCamera(b.x, b.y, b.z, b.vx, b.vz, PITCH_HALF_L);
      _camPos.set(bc.posX, bc.posY, bc.posZ);
      _camTarget.set(bc.targetX, bc.targetY, bc.targetZ);
      this.targetFov = bc.fov;
      return;
    } else if (this.cameraMode === 'tele') {
      _camPos.set(-50 + b.x * 0.18, 25, b.z * 0.58);
      _camTarget.set(b.x * 0.3 + 2, 1.2, b.z * 0.78);
      this.targetFov = 44;
      return;
    } else {
      const ap = this.sim.players[this.onlineRole === 'guest' ? this.sim.awayActiveIdx : this.sim.homeActiveIdx] ?? this.sim.players[9];
      const bz = ap.team === 'home' ? -14 : 14;
      _camPos.set(ap.x * 0.85, 8.2, ap.z + bz);
      _camTarget.set(ap.x + (b.x - ap.x) * 0.35, 1.8, ap.z - bz * 0.8);
      this.targetFov = 48;
      return;
    }
    this.targetFov = 44;
  }
  private snapCamera() {
    this.computeCameraTargets();
    this.camera.position.copy(_camPos);
    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov = this.targetFov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(_camTarget);
  }
  private updateCamera(dt: number) {
    this.computeCameraTargets();
    this.camera.position.lerp(_camPos, 1 - Math.exp(-6.5 * dt));
    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov += (this.targetFov - this.camera.fov) * (1 - Math.exp(-5.0 * dt));
      this.camera.updateProjectionMatrix();
    }
    if (this.viewMode === 'match' && this.sim.shakeTrauma > 0.01) { const sh = this.sim.shakeTrauma * this.sim.shakeTrauma * 0.65; this.camera.position.x += (Math.random() - 0.5) * sh; this.camera.position.y += (Math.random() - 0.5) * sh; }
    this.camera.lookAt(_camTarget);
  }
  private updateWeatherVisuals(dt: number) {
    if (!this.stadium) return;
    const w = this.sim.weather;
    // Wet pitch specular sheen modulation
    const targetRough = 1.0 - w.wetness * 0.54;
    this.stadium.pitchMat.roughness += (targetRough - this.stadium.pitchMat.roughness) * Math.min(1, dt * 1.5);
    this.stadium.pitchMat.envMapIntensity = 0.72 + w.wetness * 0.75;

    // Waving stadium flags scaled by wind & crowd energy
    const tier = getGraphicsTierConfig(this.quality);
    if (tier.crowdEnabledFlags && !this.isSoftwareGl) {
      const windMag = Math.max(0.5, w.windSpeedKmh / 14);
      this.weatherFlagTime += dt * (2.6 + windMag * 1.8 + this.sim.crowdIntensity * 1.5);
      for (let i = 0; i < this.stadium.flagsMesh.count; i++) {
        _mat4.fromArray(this.stadium.flagsBaseMatrices, i * 16);
        const sway = Math.sin(this.weatherFlagTime + i * 0.9) * (0.14 + Math.min(0.32, windMag * 0.12));
        _flagQuat.setFromAxisAngle(_flagAxis, sway);
        _flagRot.makeRotationFromQuaternion(_flagQuat);
        _mat4.multiply(_flagRot);
        this.stadium.flagsMesh.setMatrixAt(i, _mat4);
      }
      this.stadium.flagsMesh.instanceMatrix.needsUpdate = true;
    }

    // Rain / snow particles
    if (!this.weatherPoints || !this.weatherGeo || !this.weatherMat) return;
    const active = this.viewMode !== 'inspector' && tier.weatherParticles && (w.condition === 'rain' || w.condition === 'snow');
    this.weatherPoints.visible = active;
    if (!active) return;

    if (w.condition === 'rain') {
      this.weatherMat.color.setHex(0xb8dcff);
      this.weatherMat.size = 0.22;
      this.weatherMat.opacity = 0.35 + w.intensity * 0.35;
    } else {
      this.weatherMat.color.setHex(0xf4f8ff);
      this.weatherMat.size = 0.38;
      this.weatherMat.opacity = 0.55 + w.intensity * 0.3;
    }

    const posAttr = this.weatherGeo.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const fallSpeed = w.condition === 'rain' ? 24 + w.intensity * 10 : 3.4 + w.intensity * 2.2;
    const windVx = w.windX * (w.condition === 'rain' ? 2.2 : 1.4);
    const windVz = w.windZ * (w.condition === 'rain' ? 2.2 : 1.4);
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] += windVx * dt;
      arr[i + 1] -= fallSpeed * dt;
      arr[i + 2] += windVz * dt;
      if (arr[i + 1] < 0.1) {
        arr[i] = (Math.random() - 0.5) * 90;
        arr[i + 1] = 24 + Math.random() * 8;
        arr[i + 2] = (Math.random() - 0.5) * 124;
      }
    }
    posAttr.needsUpdate = true;
  }
  private updateCrowd(dt: number) {
    const tier = getGraphicsTierConfig(this.quality);
    if (!this.stadium || this.isSoftwareGl || tier.crowdAnimatedCount <= 0) return;
    const imp = this.sim.matchImportance === 'final' ? 0.25 : this.sim.matchImportance === 'knockout' ? 0.14 : 0;
    const energy = Math.min(1, this.sim.crowdIntensity + imp);
    if (this.sim.status !== 'goal' && energy < 0.34) return;
    if ((this.crowdFrameParity++ & 1) === 1 && this.sim.status !== 'goal') return;
    this.crowdCheerTime += dt * (4.5 + energy * 6.5);
    const amp = this.sim.status === 'goal' ? 0.62 : energy * 0.28;
    const limit = Math.min(tier.crowdAnimatedCount, this.stadium.crowdMesh.count);
    for (let i = 0; i < limit; i += 2) {
      _mat4.fromArray(this.stadium.crowdBaseMatrices, i * 16);
      _mat4.elements[13] += Math.abs(Math.sin(this.crowdCheerTime + i * 0.37)) * amp;
      this.stadium.crowdMesh.setMatrixAt(i, _mat4);
    }
    this.stadium.crowdMesh.instanceMatrix.needsUpdate = true;
  }
  private emitHud() {
    const activeIdx = this.onlineRole === 'guest' ? this.sim.awayActiveIdx : this.sim.homeActiveIdx;
    const ap = this.sim.players[activeIdx] ?? this.sim.players[9], b = this.sim.ball;
    this.lastEmittedOwner = b.ownerId;
    this.lastEmittedStatus = this.sim.status;
    this.lastEmittedCanPress = this.sim.canTeamPress('home');
    this.callbacks.onHudUpdate({
      status: this.sim.status,
      homeScore: this.sim.homeScore,
      awayScore: this.sim.awayScore,
      minute: this.netSnapshot?.minute ?? this.sim.getMinute(),
      second: this.sim.getSecond(),
      half: this.sim.half,
      addedTime: this.sim.addedTime,
      showAddedTimeBadge: this.sim.showAddedTimeBadge,
      activePlayerName: ap.name,
      activePlayerNumber: ap.number,
      activePlayerStamina: Math.round(ap.stamina),
      activePlayerPos: ap.position,
      shotCharge: this.sim.shotCharge,
      curveAmount: this.sim.curveValue,
      ballSpeedKmh: Math.round(Math.hypot(b.vx, b.vy, b.vz) * 3.6),
      ballHeightM: Math.max(0, Math.round((b.y - BALL_RADIUS) * 10) / 10),
      possession: !b.ownerId ? 'loose' : b.ownerId.startsWith('home') ? 'home' : 'away',
      lastEvent: this.sim.lastEvent,
      events: this.sim.events,
      timeline: this.sim.timeline,
      stats: { ...this.sim.stats },
      homeClubId: this.sim.homeClub.id,
      awayClubId: this.sim.awayClub.id,
      homeTeamName: this.sim.homeClub.shortName,
      homeTeamAbbr: this.sim.homeClub.abbr,
      awayTeamName: this.sim.awayClub.shortName,
      awayTeamAbbr: this.sim.awayClub.abbr,
      homePrimary: this.sim.homeClub.kit.primary,
      awayPrimary: this.sim.awayClub.kit.primary,
      cameraMode: this.cameraMode,
      muted: stadiumAudio.isMuted(),
      bannerText: this.sim.bannerText,
      bannerSubtext: this.sim.bannerSubtext,
      scorerName: this.sim.scorerName,
      scorerTeam: this.sim.scorerTeam,
      setPiece: this.sim.setPiece ? { ...this.sim.setPiece } : null,
      advantageTeam: this.sim.advantage?.beneficiary ?? null,
      refereeCard: this.sim.refereeCard ? { ...this.sim.refereeCard } : null,
      fourthOfficialBoard: this.sim.fourthOfficialBoard ? { ...this.sim.fourthOfficialBoard } : null,
      homeFormation: this.sim.homeFormation,
      awayFormation: this.sim.awayFormation,
      homeTactic: this.sim.homeTactic,
      awayTactic: this.sim.awayTactic,
      homeLineup: this.sim.players.slice(0, 11).map((p, i) => ({
        id: p.id,
        name: p.name,
        number: p.number,
        position: p.position,
        rating: p.rating,
        stamina: Math.round(p.stamina),
        yellowCards: p.yellowCards,
        redCard: p.redCard,
        isActive: i === activeIdx,
      })),
      homeBench: this.sim.homeBench.map((bm) => ({ ...bm })),
      homeSubsLeft: Math.max(0, 5 - this.sim.homeSubsUsed),
      awaySubsLeft: Math.max(0, 5 - this.sim.awaySubsUsed),
      isReplay: this.sim.status === 'replay',
      crowdIntensity: this.sim.crowdIntensity,
      kickoffWaiting: this.sim.status === 'kickoff' && this.sim.kickoffWaiting,
      penaltyShootout: this.sim.penaltyShootout
        ? {
            ...this.sim.penaltyShootout,
            homeShots: [...this.sim.penaltyShootout.homeShots],
            awayShots: [...this.sim.penaltyShootout.awayShots],
          }
        : null,
      shootoutSummary: this.sim.shootoutSummary,
      isPressing: this.sim.homePressing,
      rivalPassInFlight: this.sim.isRivalPassInFlight('home'),
      weather: { ...this.sim.weather },
      varReview: this.sim.varReview ? { ...this.sim.varReview } : null,
      replayAngle: this.sim.replayAngle,
      replayKind: this.sim.replayKind,
      injuryAlert: this.sim.injuryAlert ? { ...this.sim.injuryAlert } : null,
      entranceState: this.sim.entranceState ? { ...this.sim.entranceState } : null,
      matchImportance: this.sim.matchImportance,
      playerRatings:
        this.sim.status === 'fulltime' || this.sim.status === 'halftime'
          ? this.sim.getPlayerRatings()
          : undefined,
    });
  }
  private onKeyDown = (e: KeyboardEvent) => {
    if (this.demoMode || (this.viewMode !== 'match' && this.viewMode !== 'training')) return;
    const t = e.target as HTMLElement | null; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    stadiumAudio.unlock();
    this.commentator.unlock();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
    if (e.code === 'Escape' || e.code === 'KeyP') { if (this.callbacks.onPauseRequest) this.callbacks.onPauseRequest(); else this.togglePause(); return; }
    if (this.viewMode === 'match' && (e.code === 'Space' || e.code === 'Enter')) {
      if (this.sim.status === 'replay') { this.skipReplay(); return; }
      if (this.sim.status === 'entrance') { this.skipEntrance(); return; }
      if (this.sim.status === 'var_review') { this.skipVarReview(); return; }
    }
    if (e.code === 'KeyM') { this.toggleMute(); return; } if (e.code === 'KeyV') { this.cycleCamera(); return; }
    if ((e.code === 'Space' || e.code === 'KeyK') && !e.repeat) {
      if (this.sim.canTeamPress('home')) {
        this.pressHeldKey = true;
      } else {
        this.shootHeld = true;
        this.shootHoldStart = performance.now();
      }
    }
    if ((e.code === 'KeyJ' || e.code === 'KeyX') && !e.repeat) this.queuedPass = true;
    if ((e.code === 'KeyE' || e.code === 'KeyL') && !e.repeat) this.queuedThrough = true;
    if (e.code === 'KeyF' && !e.repeat) this.queuedCross = true;
    if (e.code === 'KeyC' && !e.repeat) this.queuedTackle = true;
    if (e.code === 'Tab' && !e.repeat) this.queuedSwitch = true;
    this.keys.add(e.code);
  };
  private onKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'Space' || e.code === 'KeyK') {
      if (this.pressHeldKey) {
        this.pressHeldKey = false;
      } else if (this.shootHeld) {
        this.queuedShootPower = Math.max(0.32, Math.min(1, (performance.now() - this.shootHoldStart) / 680));
        this.shootHeld = false;
      }
    }
    this.keys.delete(e.code);
  };
  private onVisibilityChange = () => {
    if (document.hidden) {
      this.clearInputs();
      this.commentator.stop();
      if (!this.demoMode && !this.onlineRole && this.sim.status !== 'paused' && this.sim.status !== 'halftime' && this.sim.status !== 'fulltime') {
        this.sim.togglePause();
        this.emitHud();
      }
    } else {
      this.lastTime = performance.now();
      if (!this.demoMode && this.viewMode === 'match') {
        stadiumAudio.unlock();
        this.commentator.unlock();
      }
    }
  };
  private onBlur = () => this.clearInputs();
  private onResize = () => { const w = this.container.clientWidth || window.innerWidth, h = Math.max(1, this.container.clientHeight || window.innerHeight); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.renderer.setSize(w, h); };
  private onContextLost = (e: Event) => e.preventDefault();
  private bindEvents() { window.addEventListener('keydown', this.onKeyDown); window.addEventListener('keyup', this.onKeyUp); window.addEventListener('blur', this.onBlur); window.addEventListener('resize', this.onResize); document.addEventListener('visibilitychange', this.onVisibilityChange); this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost); }
  public dispose() {
    this.disposed = true; cancelAnimationFrame(this.rafId); clearTimeout(this.rafId);
    window.removeEventListener('keydown', this.onKeyDown); window.removeEventListener('keyup', this.onKeyUp); window.removeEventListener('blur', this.onBlur); window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.setPieceRibbonGeo.dispose(); this.setPieceRibbonTex.dispose();
    for (const r of this.playerRigs) r.skeleton.dispose();
    this.refereeRig?.skeleton.dispose();
    for (const b of this.benchRigs) b.skeleton.dispose();
    this.subInRig?.skeleton.dispose();
    this.ballPbr.dispose(); this.heroBallPbr.dispose();
    const bm = this.ballMesh.material as THREE.MeshPhysicalMaterial; bm.map?.dispose(); bm.dispose(); this.ballMesh.geometry.dispose();
    const hbm = this.heroBallMesh.material as THREE.MeshPhysicalMaterial; hbm.map?.dispose(); hbm.dispose(); this.heroBallMesh.geometry.dispose();
    this.envRT?.dispose();
    this.orbitControls?.dispose();
    this.inspectorScene?.dispose();
    this.clearTrainingRigs();
    this.weatherGeo?.dispose();
    this.weatherMat?.dispose();
    this.playerShared.dispose();
    this.commentator.dispose();
    this.showcaseHome?.dispose(); this.showcaseAway?.dispose(); this.stadium?.dispose(); this.shadowTex.dispose(); this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) this.container.removeChild(this.renderer.domElement);
  }
}
