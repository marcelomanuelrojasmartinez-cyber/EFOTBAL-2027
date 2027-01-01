import * as THREE from 'three';
import type { ClubKit } from './types';
import { PITCH_LENGTH, PITCH_WIDTH } from './physics';

export interface PbrMapSet {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/** Deterministic PRNG so procedural PBR maps remain crisp and artifact-free across builds. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Converts a scalar heightfield [0..1] into a seamlessly tiled tangent-space normal map.
 * Uses linear color space (NoColorSpace) as required for PBR data maps.
 */
function heightToNormalTexture(
  heightData: Float32Array,
  width: number,
  height: number,
  strength: number,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
  wrap = true,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  const out = img.data;

  const sample = (x: number, y: number) => {
    const sx = wrap ? ((x % width) + width) % width : Math.max(0, Math.min(width - 1, x));
    const sy = wrap ? ((y % height) + height) % height : Math.max(0, Math.min(height - 1, y));
    return heightData[sy * width + sx];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Sobel 3x3 gradient for smooth, low-aliasing surface normals
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);

      const idx = (y * width + x) * 4;
      out[idx] = Math.max(0, Math.min(255, Math.round((-dx * invLen * 0.5 + 0.5) * 255)));
      out[idx + 1] = Math.max(0, Math.min(255, Math.round((-dy * invLen * 0.5 + 0.5) * 255)));
      out[idx + 2] = Math.max(0, Math.min(255, Math.round((dz * invLen * 0.5 + 0.5) * 255)));
      out[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Converts a scalar roughness field [0..1] into a linear grayscale roughnessMap. */
function scalarToRoughnessTexture(
  roughData: Float32Array,
  width: number,
  height: number,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
  wrap = true,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  const out = img.data;
  for (let i = 0; i < width * height; i++) {
    const v = Math.max(0, Math.min(255, Math.round(roughData[i] * 255)));
    const idx = i * 4;
    out[idx] = v;
    out[idx + 1] = v;
    out[idx + 2] = v;
    out[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createPitchTextures(maxAnisotropy: number) {
  const W = 1024;
  const H = 1536;
  const padX = 96;
  const padZ = 110;
  const fieldW = W - padX * 2;
  const fieldH = H - padZ * 2;
  const rand = mulberry32(202601);

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  // Rich outer apron emerald-slate border so pitch edges transition smoothly into the track apron
  ctx.fillStyle = '#153a21';
  ctx.fillRect(0, 0, W, H);

  // Subtle mowed surround border matching modern European stadiums
  ctx.fillStyle = '#1b4e27';
  ctx.fillRect(padX - 28, padZ - 28, fieldW + 56, fieldH + 56);

  // Crisp alternating mowed grass bands (EA SPORTS FC-style deep velvet emerald contrast)
  const stripes = 18;
  const sh = fieldH / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1f6c2e' : '#154e22';
    ctx.fillRect(padX, padZ + i * sh, fieldW, sh + 1);
    // Subtle sun/floodlight nap gradient inside each stripe
    const sg = ctx.createLinearGradient(0, padZ + i * sh, 0, padZ + (i + 1) * sh);
    sg.addColorStop(0, i % 2 === 0 ? 'rgba(130,220,120,0.05)' : 'rgba(0,0,0,0.05)');
    sg.addColorStop(1, i % 2 === 0 ? 'rgba(0,0,0,0.04)' : 'rgba(95,185,105,0.035)');
    ctx.fillStyle = sg;
    ctx.fillRect(padX, padZ + i * sh, fieldW, sh + 1);
  }

  // Subtle longitudinal cross-cut mow pattern for realistic broadcast depth
  const vw = fieldW / 12;
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(180,240,165,0.03)' : 'rgba(4,18,8,0.05)';
    ctx.fillRect(padX + i * vw, padZ, vw, fieldH);
  }

  // Subtle soft vignette darkening right under the goal-line boards for grounded ambient occlusion
  const aoLeft = ctx.createLinearGradient(0, 0, padX + 24, 0);
  aoLeft.addColorStop(0, 'rgba(6,16,10,0.42)');
  aoLeft.addColorStop(1, 'rgba(6,16,10,0)');
  ctx.fillStyle = aoLeft;
  ctx.fillRect(0, 0, padX + 24, H);
  const aoRight = ctx.createLinearGradient(W, 0, W - padX - 24, 0);
  aoRight.addColorStop(0, 'rgba(6,16,10,0.42)');
  aoRight.addColorStop(1, 'rgba(6,16,10,0)');
  ctx.fillStyle = aoRight;
  ctx.fillRect(W - padX - 24, 0, padX + 24, H);

  // Soft natural wear in both goal mouths & center circle
  const addWear = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    g.addColorStop(0, `rgba(122,102,62,${alpha})`);
    g.addColorStop(0.55, `rgba(92,98,54,${alpha * 0.48})`);
    g.addColorStop(1, 'rgba(30,85,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  addWear(W / 2, padZ + 28, 76, 44, 0.25);
  addWear(W / 2, padZ + fieldH - 28, 76, 44, 0.25);
  addWear(W / 2, H / 2, 48, 48, 0.1);

  // Dense directional grass blade texture across the turf (subtle so lines & players stay razor sharp)
  for (let i = 0; i < 36000; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const len = 2 + rand() * 4.5;
    const bright = rand() > 0.45;
    ctx.fillStyle = bright ? 'rgba(110,200,90,0.065)' : 'rgba(4,20,8,0.11)';
    ctx.fillRect(x, y, rand() > 0.65 ? 1.5 : 2.2, len);
  }

  // Painted chalk field markings (crisp white with subtle grass bleed)
  const scaleX = fieldW / PITCH_WIDTH;
  const scaleZ = fieldH / PITCH_LENGTH;
  ctx.strokeStyle = 'rgba(246,251,246,0.96)';
  ctx.lineWidth = 4.8;
  ctx.strokeRect(padX, padZ, fieldW, fieldH);
  ctx.beginPath();
  ctx.moveTo(padX, padZ + fieldH / 2);
  ctx.lineTo(padX + fieldW, padZ + fieldH / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(W / 2, H / 2, 9.15 * scaleX, 9.15 * scaleZ, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(248,252,248,0.98)';
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 5.5, 0, Math.PI * 2);
  ctx.fill();

  // Corner arcs
  const cr = 1.65 * scaleX;
  const drawArc = (x: number, y: number, a0: number, a1: number) => {
    ctx.beginPath();
    ctx.arc(x, y, cr, a0, a1);
    ctx.stroke();
  };
  drawArc(padX, padZ, 0, Math.PI * 0.5);
  drawArc(padX + fieldW, padZ, Math.PI * 0.5, Math.PI);
  drawArc(padX, padZ + fieldH, -Math.PI * 0.5, 0);
  drawArc(padX + fieldW, padZ + fieldH, Math.PI, Math.PI * 1.5);

  // Technical area painted dashed boxes on home sideline (west side = left)
  ctx.save();
  ctx.strokeStyle = 'rgba(245,250,245,0.72)';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([6, 6]);
  ctx.strokeRect(padX - 42, H / 2 - 220, 30, 140);
  ctx.strokeRect(padX - 42, H / 2 + 80, 30, 140);
  ctx.restore();

  const drawBox = (top: boolean) => {
    const dir = top ? 1 : -1;
    const y0 = top ? padZ : padZ + fieldH;
    ctx.strokeRect(W / 2 - (40.3 * scaleX) / 2, top ? y0 : y0 - 16.5 * scaleZ, 40.3 * scaleX, 16.5 * scaleZ);
    ctx.strokeRect(W / 2 - (18.32 * scaleX) / 2, top ? y0 : y0 - 5.5 * scaleZ, 18.32 * scaleX, 5.5 * scaleZ);
    const spy = y0 + dir * 11 * scaleZ;
    ctx.beginPath();
    ctx.arc(W / 2, spy, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(W / 2, spy, 9.15 * scaleX, 9.15 * scaleZ, 0, top ? 0.64 : Math.PI + 0.64, top ? Math.PI - 0.64 : Math.PI * 2 - 0.64);
    ctx.stroke();
  };
  drawBox(true);
  drawBox(false);

  const albedo = new THREE.CanvasTexture(c);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = maxAnisotropy;

  // Seamless tiling grass-blade height & physically calibrated turf roughness (0.72 - 0.94)
  const size = 256;
  const hData = new Float32Array(size * size);
  const rData = new Float32Array(size * size);
  const rRand = mulberry32(202602);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const macro =
        Math.sin((x / size) * Math.PI * 2 * 3 + Math.cos((y / size) * Math.PI * 2 * 2) * 0.8) * 0.16 +
        Math.cos((y / size) * Math.PI * 2 * 4) * 0.12;
      const blade = Math.sin(x * 1.55 + Math.sin(y * 0.38) * 2.1) * 0.14 + rRand() * 0.64;
      const h = 0.5 + macro + (blade - 0.35) * 0.58;
      hData[y * size + x] = h;
      rData[y * size + x] = 0.74 + (1 - Math.max(0, Math.min(1, h))) * 0.2 + (rRand() - 0.5) * 0.04;
    }
  }

  for (let i = 0; i < 2200; i++) {
    const gx = Math.floor(rRand() * size);
    const gy = Math.floor(rRand() * size);
    const len = 3 + Math.floor(rRand() * 5);
    const val = 0.78 + rRand() * 0.22;
    for (let k = 0; k < len; k++) {
      const yy = (gy + k) % size;
      hData[yy * size + gx] = Math.max(hData[yy * size + gx], val);
      rData[yy * size + gx] = Math.min(rData[yy * size + gx], 0.70 + rRand() * 0.08);
    }
  }

  const normalMap = heightToNormalTexture(hData, size, size, 2.25, maxAnisotropy, 12, 16, true);
  const roughness = scalarToRoughnessTexture(rData, size, size, maxAnisotropy, 10, 14, true);
  return { albedo, roughness, normalMap };
}

export function createBallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  // Pearl-white laminated polyurethane match ball base
  ctx.fillStyle = '#edf1f5';
  ctx.fillRect(0, 0, W, H);

  // Subtle surface grain so highlights stay rich under floodlights
  const rand = mulberry32(202611);
  for (let i = 0; i < 4500; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(15,23,42,0.025)' : 'rgba(255,255,255,0.22)';
    ctx.fillRect(rand() * W, rand() * H, 2, 2);
  }

  // Modern thermally-bonded flowing aero panels (high contrast for broadcast readability & spin visibility)
  const drawAeroWing = (ox: number, oy: number, sx: number, sy: number, primary: string, accent: string) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(sx, sy);
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(0, -108);
    ctx.bezierCurveTo(64, -84, 118, -32, 134, 42);
    ctx.bezierCurveTo(72, 24, 14, 44, -28, 92);
    ctx.bezierCurveTo(-56, 36, -68, -42, 0, -108);
    ctx.closePath();
    ctx.fill();

    // Accent racing stripe inset along leading curve
    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(2, -96);
    ctx.bezierCurveTo(54, -74, 100, -28, 116, 34);
    ctx.stroke();

    // Fine white inner seam highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4, -82);
    ctx.bezierCurveTo(38, -56, 74, -18, 86, 26);
    ctx.stroke();
    ctx.restore();
  };

  // Symmetrical wrapping wings around equator & polar zones
  drawAeroWing(128, 138, 0.88, 0.86, '#0d1b2f', '#00e676');
  drawAeroWing(640, 138, 0.88, 0.86, '#0d1b2f', '#38bdf8');
  drawAeroWing(384, 374, -0.88, -0.86, '#14213d', '#ef4444');
  drawAeroWing(896, 374, -0.88, -0.86, '#14213d', '#f59e0b');

  // Subtle recessed panel thermal-bond seams across the shell
  ctx.strokeStyle = 'rgba(15,23,42,0.42)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, H * 0.5);
  ctx.bezierCurveTo(W * 0.25, H * 0.16, W * 0.75, H * 0.84, W, H * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, H * 0.26);
  ctx.bezierCurveTo(W * 0.34, H * 0.68, W * 0.66, H * 0.1, W, H * 0.26);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, H * 0.74);
  ctx.bezierCurveTo(W * 0.34, H * 0.32, W * 0.66, H * 0.9, W, H * 0.74);
  ctx.stroke();

  // Crisp subtle pentagon/star corner hubs where panels meet
  const hubs = [
    [256, 256],
    [768, 256],
    [512, 128],
    [0, 384],
    [1024, 384],
  ];
  for (const [hx, hy] of hubs) {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
      const r = 20;
      if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  // Crisp match stamp branding on two opposite white panels
  for (const [bx, by] of [[384, 152], [896, 152]]) {
    ctx.save();
    ctx.translate(bx, by);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'italic 900 26px "Barlow Condensed", "Arial Black", sans-serif';
    ctx.fillText('EFOTBAL 26', 0, -6);
    ctx.fillStyle = '#00a859';
    ctx.font = '800 13px "Barlow Condensed", system-ui, sans-serif';
    ctx.fillText('MATCH PRO', 0, 14);
    ctx.restore();
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = maxAnisotropy;
  return t;
}

/** Matching 1024x512 normal + roughness maps for thermally-bonded seams and micro-dimpled grip. */
export function createBallPbrMaps(maxAnisotropy: number): PbrMapSet {
  const W = 1024;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e6e6e6';
  ctx.fillRect(0, 0, W, H);

  // Recessed thermal-bond seam grooves matching createBallTexture()
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(0, H * 0.5);
  ctx.bezierCurveTo(W * 0.25, H * 0.16, W * 0.75, H * 0.84, W, H * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, H * 0.26);
  ctx.bezierCurveTo(W * 0.34, H * 0.68, W * 0.66, H * 0.1, W, H * 0.26);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, H * 0.74);
  ctx.bezierCurveTo(W * 0.34, H * 0.32, W * 0.66, H * 0.9, W, H * 0.74);
  ctx.stroke();

  const hubs = [
    [256, 256],
    [768, 256],
    [512, 128],
    [0, 384],
    [1024, 384],
  ];
  for (const [hx, hy] of hubs) {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
      if (k === 0) ctx.moveTo(Math.cos(a) * 21, Math.sin(a) * 21);
      else ctx.lineTo(Math.cos(a) * 21, Math.sin(a) * 21);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  const raw = ctx.getImageData(0, 0, W, H).data;
  const hData = new Float32Array(W * H);
  const rData = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const seam = raw[i * 4] / 255;
      // Aerodynamic micro-dimple polyurethane texture across panels
      const dimple = Math.sin(x * 0.65) * Math.cos(y * 0.65 + (x % 8 < 4 ? 0 : Math.PI * 0.5)) * 0.055;
      hData[i] = seam * 0.88 + dimple;
      // Glossy laminated TPU panels (~0.20-0.29), matte thermal-bond grooves (~0.84)
      rData[i] = seam < 0.45 ? 0.84 : 0.21 + (dimple < 0 ? 0.07 : 0.0);
    }
  }

  const normalMap = heightToNormalTexture(hData, W, H, 1.55, maxAnisotropy, 1, 1, true);
  const roughnessMap = scalarToRoughnessTexture(rData, W, H, maxAnisotropy, 1, 1, true);
  return {
    normalMap,
    roughnessMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createHeroBallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f2f6fa';
  ctx.fillRect(0, 0, W, H);
  const rand = mulberry32(202603);
  for (let i = 0; i < 6000; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(9,14,20,0.032)' : 'rgba(255,255,255,0.25)';
    ctx.fillRect(rand() * W, rand() * H, 2, 2);
  }
  const drawRibbon = (offsetX: number, flip: boolean) => {
    ctx.save();
    ctx.translate(offsetX, flip ? H : 0);
    if (flip) ctx.scale(1, -1);
    ctx.fillStyle = '#090e14';
    ctx.beginPath();
    ctx.moveTo(0, 44);
    ctx.bezierCurveTo(95, 110, 175, 220, 260, 310);
    ctx.lineTo(214, 348);
    ctx.bezierCurveTo(126, 244, 58, 138, 0, 88);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#00ff85';
    ctx.beginPath();
    ctx.moveTo(16, 92);
    ctx.bezierCurveTo(86, 162, 146, 250, 208, 338);
    ctx.lineTo(186, 355);
    ctx.bezierCurveTo(118, 256, 62, 172, 0, 112);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1b2736';
    ctx.beginPath();
    ctx.moveTo(28, 30);
    ctx.bezierCurveTo(125, 106, 198, 198, 286, 285);
    ctx.lineTo(268, 304);
    ctx.bezierCurveTo(182, 214, 112, 128, 12, 48);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawRibbon(-100, false);
  drawRibbon(385, true);
  drawRibbon(890, false);
  ctx.strokeStyle = 'rgba(9, 14, 20, 0.24)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, H * 0.5);
  ctx.bezierCurveTo(W * 0.25, H * 0.22, W * 0.75, H * 0.78, W, H * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, H * 0.28);
  ctx.bezierCurveTo(W * 0.32, H * 0.65, W * 0.68, H * 0.14, W, H * 0.28);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, H * 0.74);
  ctx.bezierCurveTo(W * 0.32, H * 0.38, W * 0.68, H * 0.88, W, H * 0.74);
  ctx.stroke();
  const drawLogoAt = (cx: number, cy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(242, 246, 250, 0.96)';
    ctx.beginPath();
    ctx.ellipse(0, -10, 108, 118, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-42, -92);
    ctx.lineTo(42, -92);
    ctx.lineTo(0, -18);
    ctx.closePath();
    ctx.fillStyle = '#090e14';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#00ff85';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -64, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * 7;
      const py = -64 + Math.sin(a) * 7;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#090e14';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#090e14';
    ctx.font = 'italic 900 44px "Barlow Condensed", "Arial Black", sans-serif';
    ctx.fillText('EFOTBAL', 0, 22);
    ctx.fillStyle = '#00b85c';
    ctx.font = 'italic 900 54px "Barlow Condensed", "Arial Black", sans-serif';
    ctx.fillText('26', 0, 66);
    ctx.restore();
  };
  drawLogoAt(256, 256);
  drawLogoAt(768, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAnisotropy;
  return t;
}

/** Matching thermally-bonded panel seam & micro-texture PBR maps for the hero match ball. */
export function createHeroBallPbrMaps(maxAnisotropy: number): PbrMapSet {
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#dcdcdc';
  ctx.fillRect(0, 0, W, H);
  // Match curved thermally-bonded seam channels
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(0, H * 0.5);
  ctx.bezierCurveTo(W * 0.25, H * 0.22, W * 0.75, H * 0.78, W, H * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, H * 0.28);
  ctx.bezierCurveTo(W * 0.32, H * 0.65, W * 0.68, H * 0.14, W, H * 0.28);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, H * 0.74);
  ctx.bezierCurveTo(W * 0.32, H * 0.38, W * 0.68, H * 0.88, W, H * 0.74);
  ctx.stroke();

  const raw = ctx.getImageData(0, 0, W, H).data;
  const hData = new Float32Array(W * H);
  const rData = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const seam = raw[i * 4] / 255;
      // Hex-style aero micro-debossing on thermally bonded panels
      const hex = Math.sin(x * 0.78) * Math.cos(y * 0.68 + (x % 8 < 4 ? 0 : Math.PI * 0.5)) * 0.055;
      hData[i] = seam * 0.88 + hex;
      rData[i] = seam < 0.45 ? 0.78 : 0.20 + (hex < 0 ? 0.07 : 0.0);
    }
  }
  const normalMap = heightToNormalTexture(hData, W, H, 1.5, maxAnisotropy, 1, 1, true);
  const roughnessMap = scalarToRoughnessTexture(rData, W, H, maxAnisotropy, 1, 1, true);
  return {
    normalMap,
    roughnessMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Athletic micro-mesh jersey/shorts/sock weave normal + roughness maps. */
export function createFabricPbrMaps(maxAnisotropy: number, repeatX = 5, repeatY = 5): PbrMapSet {
  const size = 128;
  const hData = new Float32Array(size * size);
  const rData = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Interlocking diagonal twill + breathable athletic micro-mesh pores
      const warp = Math.sin((x / size) * Math.PI * 2 * 32);
      const weft = Math.sin((y / size) * Math.PI * 2 * 32);
      const pore = Math.sin(((x + y) / size) * Math.PI * 2 * 16) * Math.sin(((x - y) / size) * Math.PI * 2 * 16);
      const h = 0.5 + (warp * weft) * 0.16 + pore * 0.22;
      hData[y * size + x] = h;
      // Matte breathable mesh pores (~0.92), slightly smoother raised synthetic threads (~0.76)
      rData[y * size + x] = 0.86 - pore * 0.09 - (warp * weft) * 0.03;
    }
  }
  const normalMap = heightToNormalTexture(hData, size, size, 1.35, maxAnisotropy, repeatX, repeatY, true);
  const roughnessMap = scalarToRoughnessTexture(rData, size, size, maxAnisotropy, repeatX, repeatY, true);
  return {
    normalMap,
    roughnessMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Fine pebbled synthetic leather grain for football boots and GK latex gloves. */
export function createLeatherPbrMaps(maxAnisotropy: number): PbrMapSet {
  const size = 128;
  const rand = mulberry32(202604);
  const hData = new Float32Array(size * size);
  const rData = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const grain =
        Math.sin((x / size) * Math.PI * 2 * 14 + Math.cos((y / size) * Math.PI * 2 * 11) * 1.1) * 0.24 +
        Math.cos((y / size) * Math.PI * 2 * 18) * 0.16 +
        (rand() - 0.5) * 0.24;
      const h = 0.5 + grain;
      hData[y * size + x] = h;
      rData[y * size + x] = 0.34 + (1 - Math.max(0, Math.min(1, h))) * 0.24;
    }
  }
  const normalMap = heightToNormalTexture(hData, size, size, 1.25, maxAnisotropy, 3, 3, true);
  const roughnessMap = scalarToRoughnessTexture(rData, size, size, maxAnisotropy, 3, 3, true);
  return {
    normalMap,
    roughnessMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Subtle organic skin micro-relief + realistic soft-matte specular variation. */
export function createSkinPbrMaps(maxAnisotropy: number): PbrMapSet {
  const size = 128;
  const rand = mulberry32(202605);
  const hData = new Float32Array(size * size);
  const rData = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const p = rand();
    hData[i] = 0.45 + p * 0.18;
    // Skin roughness 0.52 - 0.68 for natural soft floodlight sheen without plastic glare
    rData[i] = 0.52 + (1 - p) * 0.16;
  }
  const normalMap = heightToNormalTexture(hData, size, size, 0.55, maxAnisotropy, 4, 4, true);
  const roughnessMap = scalarToRoughnessTexture(rData, size, size, maxAnisotropy, 4, 4, true);
  return {
    normalMap,
    roughnessMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Fine directional strand normal map + high matte roughness for hair & eyebrows. */
export function createHairPbrMaps(maxAnisotropy: number): PbrMapSet {
  const size = 128;
  const rand = mulberry32(202606);
  const hData = new Float32Array(size * size);
  const rData = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const strand = Math.sin((x / size) * Math.PI * 2 * 40 + Math.sin((y / size) * Math.PI * 2 * 3) * 0.9);
      const h = 0.5 + strand * 0.34 + (rand() - 0.5) * 0.12;
      hData[y * size + x] = h;
      rData[y * size + x] = 0.78 + (1 - (strand * 0.5 + 0.5)) * 0.15;
    }
  }
  const normalMap = heightToNormalTexture(hData, size, size, 1.35, maxAnisotropy, 3, 2, true);
  const roughnessMap = scalarToRoughnessTexture(rData, size, size, maxAnisotropy, 3, 2, true);
  return {
    normalMap,
    roughnessMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Brushed/powder-coated metal maps for goalposts, crossbars, floodlight frames, and roof trusses. */
export function createMetalPbrMaps(maxAnisotropy: number, repeatX = 2, repeatY = 2): PbrMapSet {
  const size = 128;
  const rand = mulberry32(202607);
  const hData = new Float32Array(size * size);
  const rData = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const streak = (rand() - 0.5) * 0.22;
    for (let x = 0; x < size; x++) {
      const fine = Math.sin((y / size) * Math.PI * 2 * 28) * 0.08 + streak + (rand() - 0.5) * 0.06;
      hData[y * size + x] = 0.5 + fine;
      rData[y * size + x] = 0.26 + Math.abs(fine) * 0.65;
    }
  }
  const normalMap = heightToNormalTexture(hData, size, size, 0.75, maxAnisotropy, repeatX, repeatY, true);
  const roughnessMap = scalarToRoughnessTexture(rData, size, size, maxAnisotropy, repeatX, repeatY, true);
  return {
    normalMap,
    roughnessMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Architectural poured concrete & formwork seams for stadium stands/bowls. */
export function createConcretePbrMaps(maxAnisotropy: number, repeatX = 6, repeatY = 2): PbrMapSet {
  const size = 256;
  const rand = mulberry32(202608);
  const hData = new Float32Array(size * size);
  const rData = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const seamY = y % 64 === 0 || y % 64 === 1 ? -0.25 : 0;
    for (let x = 0; x < size; x++) {
      const seamX = x % 128 === 0 || x % 128 === 1 ? -0.22 : 0;
      const macro =
        Math.sin((x / size) * Math.PI * 2 * 3) * Math.cos((y / size) * Math.PI * 2 * 2) * 0.08;
      const agg = (rand() - 0.5) * 0.24;
      const h = 0.55 + macro + agg + seamX + seamY;
      hData[y * size + x] = h;
      rData[y * size + x] = 0.80 + (1 - Math.max(0, Math.min(1, h))) * 0.16;
    }
  }
  const normalMap = heightToNormalTexture(hData, size, size, 1.25, maxAnisotropy, repeatX, repeatY, true);
  const roughnessMap = scalarToRoughnessTexture(rData, size, size, maxAnisotropy, repeatX, repeatY, true);
  return {
    normalMap,
    roughnessMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

function isLightColor(hex: string): boolean {
  const c = hex.replace('#', '');
  if (c.length !== 6) return false;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 > 190;
}

/** Exact whitelist of real local club crest PNGs in /public/assets/crests/ (prevents 404s for nations). */
const KNOWN_CLUB_CRESTS = new Set<string>([
  'alaves', 'arsenal', 'aston-villa', 'athletic', 'atletico', 'barcelona', 'betis', 'bournemouth',
  'brentford', 'brighton', 'celta', 'chelsea', 'crystal-palace', 'elche', 'espanyol', 'everton',
  'fulham', 'getafe', 'ipswich', 'leicester', 'levante', 'liverpool', 'malaga', 'man-city',
  'man-united', 'newcastle', 'nottingham-forest', 'osasuna', 'racing', 'rayo', 'real-madrid',
  'real-sociedad', 'sevilla', 'southampton', 'tottenham', 'valencia', 'valladolid', 'villarreal',
  'west-ham', 'wolves',
]);

interface CachedCrestEntry {
  status: 'loading' | 'loaded' | 'error';
  img: HTMLImageElement;
  listeners: Array<(img: HTMLImageElement) => void>;
}

const crestImageCache = new Map<string, CachedCrestEntry>();

function requestClubCrestImage(clubId: string | undefined, onLoaded: (img: HTMLImageElement) => void): HTMLImageElement | null {
  if (!clubId || !KNOWN_CLUB_CRESTS.has(clubId) || typeof Image === 'undefined') return null;
  const existing = crestImageCache.get(clubId);
  if (existing) {
    if (existing.status === 'loaded') return existing.img;
    if (existing.status === 'loading') existing.listeners.push(onLoaded);
    return null;
  }
  const img = new Image();
  const entry: CachedCrestEntry = { status: 'loading', img, listeners: [onLoaded] };
  crestImageCache.set(clubId, entry);
  img.onload = () => {
    entry.status = 'loaded';
    const cbs = entry.listeners.splice(0, entry.listeners.length);
    for (const cb of cbs) cb(img);
  };
  img.onerror = () => {
    entry.status = 'error';
    entry.listeners.length = 0;
  };
  img.src = `/assets/crests/${clubId}.png`;
  return null;
}

function drawCrestImageFitted(ctx: CanvasRenderingContext2D, img: HTMLImageElement, cx: number, cy: number, size: number) {
  const nw = img.naturalWidth || 1;
  const nh = img.naturalHeight || 1;
  const ratio = Math.min(size / nw, size / nh);
  const dw = nw * ratio;
  const dh = nh * ratio;
  ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
}

function drawRoyalCrest(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, colors?: [string, string, string]) {
  const cMain = colors?.[0] ?? '#f8fafc';
  const cGold = colors?.[1] ?? '#d4af37';
  const cBand = colors?.[2] ?? '#1d4ed8';
  ctx.save();
  ctx.translate(cx, cy);
  // Subtle crown
  ctx.fillStyle = cGold;
  ctx.beginPath();
  ctx.arc(0, -r * 0.96, r * 0.42, Math.PI, 0);
  ctx.lineTo(r * 0.34, -r * 0.62);
  ctx.lineTo(-r * 0.34, -r * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(0, -r * 1.15, r * 0.12, 0, Math.PI * 2);
  ctx.fill();
  // Outer gold ring
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  ctx.fillStyle = cGold;
  ctx.fill();
  // Inner shield circle
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = cMain;
  ctx.fill();
  // Diagonal sash
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = cBand;
  ctx.rotate(-0.62);
  ctx.fillRect(-r, -r * 0.16, r * 2, r * 0.32);
  ctx.restore();
  // Gold monogram ring
  ctx.strokeStyle = cGold;
  ctx.lineWidth = Math.max(1.2, r * 0.11);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawBrandMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  // Crisp 3-bar diagonal athletic triangle mark
  const bars = [
    { x: -size * 0.68, h: size * 0.38 },
    { x: -size * 0.18, h: size * 0.68 },
    { x: size * 0.32, h: size * 0.98 },
  ];
  for (const bar of bars) {
    ctx.beginPath();
    ctx.moveTo(bar.x - size * 0.18, size * 0.42);
    ctx.lineTo(bar.x + size * 0.08, size * 0.42);
    ctx.lineTo(bar.x - bar.h * 0.42 + size * 0.08, size * 0.42 - bar.h);
    ctx.lineTo(bar.x - bar.h * 0.42 - size * 0.18, size * 0.42 - bar.h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export interface JerseyTextureOptions {
  shirtNumber?: number;
  playerName?: string;
  clubId?: string;
  clubAbbr?: string;
  crestColors?: [string, string, string];
  sponsorText?: string;
}

export function createJerseyTexture(
  kit: ClubKit,
  isGk: boolean,
  shirtNumber?: number,
  options?: JerseyTextureOptions,
): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const p = isGk ? kit.gkPrimary : kit.primary;
  const s = isGk ? kit.gkSecondary : kit.secondary;
  const isLight = isLightColor(p);
  const isReal =
    !isGk &&
    (options?.clubId === 'real-madrid' ||
      options?.clubAbbr === 'RMA' ||
      (p.toLowerCase() === '#f5f6f4' && s.toLowerCase() === '#d4af37'));

  // Calibrated off-white albedo under studio/stadium lighting so jacquard, crest & prints never clip
  const baseFill = isLight && !isGk ? '#d0d4d9' : p;
  ctx.fillStyle = baseFill;
  ctx.fillRect(0, 0, W, H);

  // Subtle woven jacquard micro-pattern matching modern match jerseys
  ctx.fillStyle = isLight ? 'rgba(15,23,42,0.055)' : 'rgba(255,255,255,0.045)';
  for (let y = 0; y < H; y += 26) {
    for (let x = 0; x < W; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x + 13, y + 2);
      ctx.lineTo(x + 24, y + 13);
      ctx.lineTo(x + 13, y + 24);
      ctx.lineTo(x + 2, y + 13);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Club pattern overlays
  if (!isGk) {
    ctx.fillStyle = s;
    if (kit.pattern === 'stripes') {
      for (let x = 0; x < W; x += 64) ctx.fillRect(x, 0, 32, H);
    } else if (kit.pattern === 'halves') {
      ctx.fillRect(128, 0, 128, H);
      ctx.fillRect(384, 0, 128, H);
    } else if (kit.pattern === 'sash') {
      ctx.beginPath();
      ctx.moveTo(150, 0);
      ctx.lineTo(220, 0);
      ctx.lineTo(360, H);
      ctx.lineTo(290, H);
      ctx.closePath();
      ctx.fill();
    } else if (kit.pattern === 'band') {
      ctx.fillRect(0, 192, W, 96);
    }
  }

  const ink = isGk ? '#0f172a' : isReal ? '#111418' : isLight ? '#111827' : '#ffffff';
  const stripeColor = isReal ? '#111418' : isGk ? '#0f172a' : isLight ? '#111827' : kit.accent;

  // Shoulder 3-stripe trim running along right (u=0.25 -> x=128) & left (u=0.75 -> x=384)
  for (const sx of [128, 384]) {
    for (const off of [-20, 0, 20]) {
      ctx.fillStyle = stripeColor;
      ctx.fillRect(sx + off - 4, 0, 8, 56);
    }
  }

  // Subtle side panel tailoring seams + stitched seam highlight
  ctx.fillStyle = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(0,0,0,0.18)';
  ctx.fillRect(125, 48, 6, H - 64);
  ctx.fillRect(381, 48, 6, H - 64);

  // Subtle ambient occlusion shading at armpits & bottom waist hem for 3D sculpted depth
  const hemAo = ctx.createLinearGradient(0, H - 72, 0, H);
  hemAo.addColorStop(0, 'rgba(0,0,0,0)');
  hemAo.addColorStop(1, isLight ? 'rgba(15,23,42,0.14)' : 'rgba(0,0,0,0.28)');
  ctx.fillStyle = hemAo;
  ctx.fillRect(0, H - 72, W, 72);
  for (const ax of [128, 384]) {
    const pitAo = ctx.createRadialGradient(ax, 128, 4, ax, 128, 56);
    pitAo.addColorStop(0, isLight ? 'rgba(15,23,42,0.11)' : 'rgba(0,0,0,0.22)');
    pitAo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pitAo;
    ctx.fillRect(ax - 58, 72, 116, 112);
  }

  // Ribbed bottom hem trim + double stitch line
  ctx.fillStyle = isLight ? 'rgba(15,23,42,0.14)' : 'rgba(255,255,255,0.14)';
  ctx.fillRect(0, H - 22, W, 3);
  ctx.fillRect(0, H - 10, W, 10);

  // FRONT CENTER (u = 0.50 -> x = 256, strictly left-to-right on chest)
  const fx = 256;
  // Crisp ribbed V-neck collar (white + bold black outer & inner trim)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(fx - 72, 0);
  ctx.lineTo(fx + 72, 0);
  ctx.lineTo(fx, 112);
  ctx.closePath();
  ctx.fillStyle = isLight ? '#e4e7eb' : p;
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = stripeColor;
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(fx - 58, 0);
  ctx.lineTo(fx, 96);
  ctx.lineTo(fx + 58, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(fx - 40, 0);
  ctx.lineTo(fx + 40, 0);
  ctx.lineTo(fx, 68);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fill();
  ctx.restore();

  // Brand mark (viewer left = fx - 64)
  drawBrandMark(ctx, fx - 64, 146, 28, ink);

  // Stamp real club crest PNG once loaded; fallback cleanly to procedural royal crest while loading/for nations
  const chestCrestCx = fx + 66;
  const chestCrestCy = 146;
  const chestCrestSize = 72;
  const drawChestCrestBgClear = () => {
    ctx.save();
    ctx.fillStyle = baseFill;
    ctx.fillRect(chestCrestCx - 40, chestCrestCy - 42, 80, 82);
    ctx.restore();
  };

  // Front chest sponsor typography
  if (!isGk && (isReal || options?.sponsorText)) {
    const line1 = isReal ? 'Emirates' : (options?.sponsorText ?? '');
    const line2 = isReal ? 'FLY BETTER' : '';
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 44px "Barlow Condensed", "Inter", system-ui, sans-serif';
    ctx.fillText(line1, fx, 224);
    if (line2) {
      ctx.font = 'italic 800 24px "Barlow Condensed", "Inter", system-ui, sans-serif';
      ctx.fillText(line2, fx, 258);
    }
  } else if (!isGk && shirtNumber !== undefined) {
    ctx.fillStyle = ink;
    ctx.font = 'italic 900 48px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(shirtNumber), fx, 240);
  }

  // BACK CENTER (wrapped seamlessly at x = 0 and x = W so RepeatWrapping puts it centered at -Z!)
  const num = shirtNumber ?? options?.shirtNumber;
  const backName = (options?.playerName ?? '').trim().toUpperCase();
  const drawBackPrint = (bx: number) => {
    ctx.fillStyle = stripeColor;
    ctx.fillRect(bx - 52, 0, 104, 16);
    if (backName) {
      ctx.fillStyle = ink;
      ctx.font = '800 40px "Barlow Condensed", "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(backName, bx, 96);
    }
    if (num !== undefined) {
      ctx.fillStyle = ink;
      ctx.font = '900 184px "Barlow Condensed", "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(num), bx, 218);
      if (isReal) {
        drawRoyalCrest(ctx, bx, 280, 14, ['#f8fafc', '#d1d5db', '#111418']);
      }
    }
  };
  drawBackPrint(0);
  drawBackPrint(W);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;

  const readyCrest = requestClubCrestImage(options?.clubId, (loadedImg) => {
    drawChestCrestBgClear();
    drawCrestImageFitted(ctx, loadedImg, chestCrestCx, chestCrestCy, chestCrestSize);
    t.needsUpdate = true;
  });
  if (readyCrest) {
    drawCrestImageFitted(ctx, readyCrest, chestCrestCx, chestCrestCy, chestCrestSize);
  } else {
    drawRoyalCrest(ctx, chestCrestCx, chestCrestCy, 28, options?.crestColors ?? (isReal ? ['#f5f6f4', '#d4af37', '#1d4ed8'] : undefined));
  }

  return t;
}

/** Short-sleeve fabric with 3 shoulder-to-cuff stripes & side sponsor/competition badge. */
export function createSleeveTexture(
  kit: ClubKit,
  isGk: boolean,
  side: -1 | 1,
  clubId?: string,
): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const p = isGk ? kit.gkPrimary : kit.primary;
  const isLight = isLightColor(p);
  const isReal = !isGk && (clubId === 'real-madrid' || (p.toLowerCase() === '#f5f6f4' && kit.secondary.toLowerCase() === '#d4af37'));
  const stripeColor = isReal ? '#111418' : isGk ? '#0f172a' : isLight ? '#111827' : kit.accent;

  ctx.fillStyle = isLight && !isGk ? '#d0d4d9' : p;
  ctx.fillRect(0, 0, S, S);

  // Subtle ribbed cuff trim
  ctx.fillStyle = isLight ? 'rgba(15,23,42,0.16)' : 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, S - 18, S, 18);

  // 3 vertical stripes down the outer side of the sleeve
  // Remember: looking from +Z, side < 0 (-X) is viewer's LEFT, side > 0 (+X) is viewer's RIGHT
  const outerX = side < 0 ? 64 : 192;
  for (const off of [-22, 0, 22]) {
    ctx.fillStyle = stripeColor;
    ctx.fillRect(outerX + off - 5, 0, 10, S - 42);
  }

  // Sleeve badge centered on outer arm face matching reference front & back!
  if (!isGk && isReal) {
    if (side > 0) {
      // Viewer RIGHT on front (+X = player's real LEFT arm): round HP badge
      ctx.beginPath();
      ctx.arc(outerX, 156, 30, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'italic 900 34px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('hp', outerX, 158);
    } else {
      // Viewer LEFT on front (-X = player's real RIGHT arm): circular star tournament patch
      ctx.beginPath();
      ctx.arc(outerX, 156, 30, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', outerX, 157);
    }
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Shorts leg texture with front player number & crest (screen LEFT = -X) or brand mark (screen RIGHT = +X). */
export function createShortLegTexture(
  kit: ClubKit,
  isGk: boolean,
  side: -1 | 1,
  shirtNumber?: number,
  clubId?: string,
  crestColors?: [string, string, string],
): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const base = isGk ? kit.gkSecondary : kit.shorts;
  const isLight = isLightColor(base);
  const isReal = !isGk && (clubId === 'real-madrid' || (kit.primary.toLowerCase() === '#f5f6f4' && kit.secondary.toLowerCase() === '#d4af37'));
  const ink = isLight ? '#111418' : '#f8fafc';

  ctx.fillStyle = isLight && !isGk ? '#d0d4d9' : base;
  ctx.fillRect(0, 0, S, S);

  // Subtle fabric micro-diamond texture
  ctx.fillStyle = isLight ? 'rgba(15,23,42,0.048)' : 'rgba(255,255,255,0.035)';
  for (let y = 0; y < S; y += 24) {
    for (let x = 0; x < S; x += 24) {
      ctx.fillRect(x, y, 10, 10);
    }
  }

  // Subtle waist AO & bottom hem seam
  const shortsBaseFill = isLight && !isGk ? '#d0d4d9' : base;
  const sTopAo = ctx.createLinearGradient(0, 0, 0, 44);
  sTopAo.addColorStop(0, isLight ? 'rgba(15,23,42,0.14)' : 'rgba(0,0,0,0.28)');
  sTopAo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sTopAo;
  ctx.fillRect(0, 0, S, 44);
  ctx.fillStyle = isLight ? 'rgba(15,23,42,0.24)' : 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, S - 10, S, 10);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;

  // Front print centered at x = 128 (u = 0.5 after rotateY(Math.PI)), clear of hip saddle seam
  if (side < 0) {
    // Screen LEFT (-X = player's real RIGHT leg): bold number + real club crest below
    if (shirtNumber !== undefined) {
      ctx.fillStyle = ink;
      ctx.font = '900 82px "Barlow Condensed", "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(shirtNumber), 128, 132);
    }
    if (isReal || crestColors || clubId) {
      const readyCrest = requestClubCrestImage(clubId, (loadedImg) => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(128, 206, 29, 0, Math.PI * 2);
        ctx.fillStyle = shortsBaseFill;
        ctx.fill();
        ctx.restore();
        drawCrestImageFitted(ctx, loadedImg, 128, 206, 54);
        t.needsUpdate = true;
      });
      if (readyCrest) {
        drawCrestImageFitted(ctx, readyCrest, 128, 206, 54);
      } else {
        drawRoyalCrest(ctx, 128, 206, 26, crestColors ?? ['#f5f6f4', '#d4af37', '#1d4ed8']);
      }
    }
  } else {
    // Screen RIGHT (+X = player's real LEFT leg): clean 3-bar athletic mark near hem
    drawBrandMark(ctx, 128, 202, 30, ink);
  }

  return t;
}

/** Athletic knee-high socks with 3 crisp horizontal cuff bands & vertical shin club mark. */
export function createSocksTexture(
  kit: ClubKit,
  isGk: boolean,
  clubAbbr = 'RMCF',
  clubId?: string,
): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const base = isGk ? kit.gkPrimary : kit.socks;
  const isLight = isLightColor(base);
  const isReal = !isGk && (clubId === 'real-madrid' || (kit.primary.toLowerCase() === '#f5f6f4' && kit.secondary.toLowerCase() === '#d4af37'));
  const bandColor = isReal ? '#111418' : isLight ? '#111827' : kit.accent;

  ctx.fillStyle = isLight && !isGk ? '#d0d4d9' : base;
  ctx.fillRect(0, 0, S, S);

  // Subtle vertical knit ribbing
  ctx.fillStyle = isLight ? 'rgba(15,23,42,0.045)' : 'rgba(255,255,255,0.04)';
  for (let x = 0; x < S; x += 6) ctx.fillRect(x, 0, 2, S);

  // 3 crisp horizontal cuff bands near top
  ctx.fillStyle = bandColor;
  ctx.fillRect(0, 14, S, 12);
  ctx.fillRect(0, 34, S, 12);
  ctx.fillRect(0, 54, S, 12);

  // Front shin mark centered at x = 128
  const shinLabel = isReal ? 'RMCF' : clubAbbr.slice(0, 4).toUpperCase();
  ctx.fillStyle = bandColor;
  ctx.font = 'italic 900 32px "Barlow Condensed", "Inter", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(shinLabel, 128, 122);
  drawBrandMark(ctx, 128, 170, 26, bandColor);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Modern football boot upper texture matching reference (off-white/cream knit + 3 blue/violet diagonal stripes + black heel tab), plus dark/volt variants. */
export function createBootUpperTexture(variant: 'hero' | 'dark' | 'volt' = 'hero'): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const isHero = variant === 'hero';
  const isVolt = variant === 'volt';

  ctx.fillStyle = isHero ? '#eeebdf' : isVolt ? '#d5f24d' : '#181c24';
  ctx.fillRect(0, 0, S, S);

  ctx.strokeStyle = isHero ? 'rgba(180,175,158,0.34)' : isVolt ? 'rgba(30,50,10,0.18)' : 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  for (let i = 0; i < S; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, S);
    ctx.stroke();
  }

  ctx.fillStyle = isHero ? '#4f63d2' : isVolt ? '#0f172a' : '#ef4444';
  for (const baseX of [32, 160]) {
    for (const off of [0, 22, 44]) {
      ctx.beginPath();
      ctx.moveTo(baseX + off, 76);
      ctx.lineTo(baseX + off + 13, 76);
      ctx.lineTo(baseX + off + 36, 184);
      ctx.lineTo(baseX + off + 23, 184);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.fillStyle = '#111418';
  ctx.fillRect(0, 0, S, 32);

  ctx.fillStyle = isHero ? '#cde64a' : isVolt ? '#111827' : '#22c55e';
  ctx.fillRect(0, S - 16, S, 16);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function createNetTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.strokeStyle = 'rgba(240,245,242,0.75)';
  ctx.lineWidth = 2.4;
  for (let i = -128; i < 256; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 128, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createShadowDiscTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(0,0,0,0.68)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.3)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createAdBoardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  const panels = [
    { label: 'EFOTBAL 26', sub: 'NEXT-GEN FOOTBALL', bg: '#061528', accent: '#00ff85' },
    { label: 'CHAMPIONS', sub: 'EUROPEAN NIGHTS', bg: '#0c102b', accent: '#38bdf8' },
    { label: 'LALIGA EA', sub: 'THE POWER OF FUTBOL', bg: '#200c14', accent: '#ff4655' },
    { label: 'MUNDIAL 2026', sub: '62 SELECCIONES', bg: '#091f18', accent: '#facc15' },
  ];
  panels.forEach((p, idx) => {
    const x0 = idx * 256;
    const g = ctx.createLinearGradient(x0, 0, x0 + 252, 96);
    g.addColorStop(0, p.bg);
    g.addColorStop(1, '#090e18');
    ctx.fillStyle = g;
    ctx.fillRect(x0, 0, 252, 96);
    ctx.fillStyle = p.accent;
    ctx.fillRect(x0, 0, 252, 8);
    ctx.fillRect(x0, 88, 252, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(x0 + 20, 0);
    ctx.lineTo(x0 + 56, 0);
    ctx.lineTo(x0 + 26, 96);
    ctx.lineTo(x0 - 10, 96);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'italic 900 28px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.label, x0 + 126, 40);
    ctx.fillStyle = p.accent;
    ctx.font = '700 11px "Barlow Condensed", sans-serif';
    ctx.fillText(p.sub, x0 + 126, 68);
  });
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Atmospheric gradient sky dome for Night (floodlight halo + stars), Dusk (amber horizon), or Day. */
export function createStadiumSkyTexture(mode: 'night' | 'dusk' | 'day' = 'night'): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  if (mode === 'day') {
    grad.addColorStop(0, '#1e5ba8');
    grad.addColorStop(0.45, '#5da3e8');
    grad.addColorStop(0.7, '#b8dbf5');
    grad.addColorStop(1, '#dcebf7');
  } else if (mode === 'dusk') {
    grad.addColorStop(0, '#0e1936');
    grad.addColorStop(0.38, '#28325f');
    grad.addColorStop(0.58, '#a44d53');
    grad.addColorStop(0.72, '#eb9552');
    grad.addColorStop(1, '#261b26');
  } else {
    grad.addColorStop(0, '#040812');
    grad.addColorStop(0.36, '#0a152a');
    grad.addColorStop(0.56, '#152946');
    grad.addColorStop(0.68, '#1b354c');
    grad.addColorStop(1, '#050910');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  if (mode === 'night') {
    const rand = mulberry32(202699);
    for (let i = 0; i < 220; i++) {
      const sx = rand() * W;
      const sy = rand() * (H * 0.44);
      const r = rand() < 0.85 ? 0.7 : 1.4;
      ctx.fillStyle = `rgba(225,240,255,${0.25 + rand() * 0.55})`;
      ctx.fillRect(sx, sy, r, r);
    }
    // Subtle soft atmospheric stadium floodlight glow near horizon
    const glow = ctx.createRadialGradient(W * 0.5, H * 0.62, 10, W * 0.5, H * 0.62, 175);
    glow.addColorStop(0, 'rgba(130,225,255,0.22)');
    glow.addColorStop(0.5, 'rgba(56,189,248,0.08)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Soft translucent turf scuff/divot mark texture placed during tackles & hard sprints. */
export function createTurfWearTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 16, 2, 32, 16, 28);
  g.addColorStop(0, 'rgba(52,38,20,0.46)');
  g.addColorStop(0.55, 'rgba(38,48,22,0.22)');
  g.addColorStop(1, 'rgba(38,48,22,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Dense procedural packed-stadium seating & spectator texture (EA SPORTS FC style).
 * Eliminates empty grey stair slabs by rendering thousands of fans, scarves, jackets,
 * concrete stair aisles, and dark shadow depth directly onto stadium bowl faces.
 */
export function createCrowdTierTexture(
  teamHex: string,
  secondaryHex: string,
  maxAnisotropy: number,
  seed = 777,
): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const rand = mulberry32(seed);

  // Dark concrete under-bowl shadow base
  ctx.fillStyle = '#0e1520';
  ctx.fillRect(0, 0, W, H);

  const primary = new THREE.Color(teamHex);
  const secondary = new THREE.Color(secondaryHex);
  const palette = [
    '#1b2433',
    '#283448',
    '#415169',
    '#cbd5e1',
    '#e2e8f0',
    '#0f172a',
    '#334155',
    `#${primary.getHexString()}`,
    `#${secondary.getHexString()}`,
    '#f59e0b',
  ];
  const skins = ['#d4a373', '#c68d63', '#8d5524', '#e6b89c', '#a97452'];

  const rows = 14;
  const cols = 64;
  const rowH = H / rows;
  const colW = W / cols;

  for (let r = 0; r < rows; r++) {
    const ry = r * rowH;
    // Deep riser shadow line beneath each row of seats
    ctx.fillStyle = 'rgba(2,5,10,0.75)';
    ctx.fillRect(0, ry + rowH * 0.72, W, rowH * 0.3);

    for (let col = 0; col < cols; col++) {
      // Periodic concrete stairwell aisles (every 16 cols)
      if (col % 16 === 0) {
        ctx.fillStyle = '#253040';
        ctx.fillRect(col * colW, ry, colW, rowH);
        ctx.fillStyle = 'rgba(240,200,70,0.45)';
        ctx.fillRect(col * colW + 2, ry + rowH * 0.76, colW - 4, 1.5);
        continue;
      }

      const px = col * colW;
      // 9% empty seat slot showing dark stadium seat color
      if (rand() < 0.09) {
        ctx.fillStyle = rand() < 0.5 ? '#16253b' : '#1b2c44';
        ctx.fillRect(px + 1, ry + rowH * 0.35, colW - 1.5, rowH * 0.52);
        continue;
      }

      // Packed spectator shoulders/torso
      const pickRoll = rand();
      const shirt =
        pickRoll < 0.36
          ? palette[7]
          : pickRoll < 0.52
            ? palette[8]
            : palette[Math.floor(rand() * 7)];
      ctx.fillStyle = shirt;
      ctx.globalAlpha = 0.78 + rand() * 0.22;
      ctx.fillRect(px + 0.5, ry + rowH * 0.38, colW - 0.8, rowH * 0.52);

      // Subtle team scarf flash
      if (rand() < 0.14) {
        ctx.fillStyle = rand() < 0.65 ? palette[7] : '#facc15';
        ctx.fillRect(px + 0.6, ry + rowH * 0.36, colW - 1.2, 2.2);
      }

      // Head dot
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = skins[Math.floor(rand() * skins.length)];
      ctx.beginPath();
      ctx.arc(px + colW * 0.5 + (rand() - 0.5) * 1.4, ry + rowH * 0.26, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Subtle horizontal ambient occlusion row darkening toward lower seats
    ctx.fillStyle = `rgba(0,0,0,${0.26 - (r / rows) * 0.14})`;
    ctx.fillRect(0, ry, W, rowH);
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAnisotropy;
  return t;
}

/** Longitudinal striated muscle fiber normal + satin-damp roughness maps for the anatomical mannequin. */
export function createMusclePbrMaps(maxAnisotropy: number): PbrMapSet {
  const size = 256;
  const rand = mulberry32(202609);
  const hData = new Float32Array(size * size);
  const rData = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      // Parallel muscle fiber bundles with slight organic sway
      const sway = Math.sin(v * 2) * 0.25 + Math.cos(v * 3) * 0.1;
      const bundle = Math.sin(u * 14 + sway) * 0.34;
      const micro = Math.sin(u * 52 + sway * 1.6) * 0.18;
      const grain = (rand() - 0.5) * 0.08;
      const h = 0.5 + bundle + micro + grain;
      hData[y * size + x] = h;
      // Raised muscle ridges catch damp satin highlights (0.34), grooves stay more matte (0.58)
      rData[y * size + x] = 0.46 - bundle * 0.26 - micro * 0.14 + Math.abs(grain) * 0.2;
    }
  }
  const normalMap = heightToNormalTexture(hData, size, size, 1.85, maxAnisotropy, 3, 2, true);
  const roughnessMap = scalarToRoughnessTexture(rData, size, size, maxAnisotropy, 3, 2, true);
  return {
    normalMap,
    roughnessMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Cortical ivory bone micro-pore normal + matte-satin roughness maps. */
export function createBonePbrMaps(maxAnisotropy: number): PbrMapSet {
  const size = 128;
  const rand = mulberry32(202610);
  const hData = new Float32Array(size * size);
  const rData = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const macro =
        Math.sin((x / size) * Math.PI * 2 * 4) * Math.cos((y / size) * Math.PI * 2 * 3) * 0.14;
      const pore = (rand() - 0.5) * 0.26;
      const h = 0.55 + macro + pore;
      hData[y * size + x] = h;
      rData[y * size + x] = 0.42 + (1 - Math.max(0, Math.min(1, h))) * 0.28;
    }
  }
  const normalMap = heightToNormalTexture(hData, size, size, 0.95, maxAnisotropy, 2, 2, true);
  const roughnessMap = scalarToRoughnessTexture(rData, size, size, maxAnisotropy, 2, 2, true);
  return {
    normalMap,
    roughnessMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Dark slate calibrated turntable disc texture with subtle radial rings and degree ticks. */
export function createPedestalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const cx = S / 2;
  const cy = S / 2;

  const bg = ctx.createRadialGradient(cx, cy, 12, cx, cy, S * 0.5);
  bg.addColorStop(0, '#18222e');
  bg.addColorStop(0.68, '#0f1620');
  bg.addColorStop(1, '#090d14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Concentric measurement rings
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  for (const r of [68, 132, 194, 240]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Cardinal axis lines
  ctx.strokeStyle = 'rgba(34,197,94,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 240, cy);
  ctx.lineTo(cx + 240, cy);
  ctx.moveTo(cx, cy - 240);
  ctx.lineTo(cx, cy + 240);
  ctx.stroke();

  // Outer degree tick ring
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const major = i % 3 === 0;
    const r0 = major ? 222 : 230;
    const r1 = 240;
    ctx.strokeStyle = major ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = major ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAnisotropy;
  return t;
}

/**
 * Procedural facial albedo shading texture mapped to SphereGeometry rotated by rotateY(PI):
 * u = 0.5 (x = 256) faces +Z front center; v = 0.5 (y = 128) sits along eye equator.
 * Adds subtle eye-socket AO, brow shadow, nose bridge highlight, warm cheeks, jawline contour & optional stubble.
 */
export function createFaceTexture(skinTone: string, hasStubble = false): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const base = new THREE.Color(skinTone);
  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, W, H);

  // Subtle vertical light falloff (forehead warm highlight -> under-chin AO)
  const vGrad = ctx.createLinearGradient(0, 0, 0, H);
  vGrad.addColorStop(0.0, 'rgba(0,0,0,0.16)');
  vGrad.addColorStop(0.32, 'rgba(255,232,210,0.10)');
  vGrad.addColorStop(0.56, 'rgba(0,0,0,0.0)');
  vGrad.addColorStop(0.84, 'rgba(18,8,4,0.22)');
  vGrad.addColorStop(1.0, 'rgba(10,5,3,0.34)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, W, H);

  const fx = W / 2; // +Z front center
  const eyeY = H * 0.48;

  // Soft side temple & cheek hollow shading so heads read 3D from broadcast & close-up angles
  for (const dir of [-1, 1]) {
    const cxH = fx + dir * 72;
    const cheekHollow = ctx.createRadialGradient(cxH, eyeY + 42, 6, cxH, eyeY + 42, 54);
    cheekHollow.addColorStop(0, 'rgba(20,8,4,0.16)');
    cheekHollow.addColorStop(1, 'rgba(20,8,4,0)');
    ctx.fillStyle = cheekHollow;
    ctx.fillRect(cxH - 56, eyeY - 12, 112, 112);

    // Subtle warm blush over cheekbones
    const cxB = fx + dir * 38;
    const blush = ctx.createRadialGradient(cxB, eyeY + 26, 2, cxB, eyeY + 26, 26);
    blush.addColorStop(0, 'rgba(195,88,68,0.14)');
    blush.addColorStop(1, 'rgba(195,88,68,0)');
    ctx.fillStyle = blush;
    ctx.fillRect(cxB - 28, eyeY, 56, 56);

    // Recessed eye socket ambient occlusion around each 3D eye sphere
    const cxS = fx + dir * 24;
    const socket = ctx.createRadialGradient(cxS, eyeY + 2, 3, cxS, eyeY + 2, 22);
    socket.addColorStop(0, 'rgba(18,8,4,0.30)');
    socket.addColorStop(0.65, 'rgba(22,10,5,0.14)');
    socket.addColorStop(1, 'rgba(22,10,5,0)');
    ctx.fillStyle = socket;
    ctx.fillRect(cxS - 24, eyeY - 22, 48, 48);

    // Subtle lower-lid bag highlight
    const lid = ctx.createRadialGradient(cxS, eyeY + 12, 1, cxS, eyeY + 12, 12);
    lid.addColorStop(0, 'rgba(255,228,204,0.10)');
    lid.addColorStop(1, 'rgba(255,228,204,0)');
    ctx.fillStyle = lid;
    ctx.fillRect(cxS - 12, eyeY + 4, 24, 18);
  }

  // Soft brow-ridge highlight above sockets
  const browHl = ctx.createRadialGradient(fx, eyeY - 18, 4, fx, eyeY - 18, 52);
  browHl.addColorStop(0, 'rgba(255,235,216,0.14)');
  browHl.addColorStop(1, 'rgba(255,235,216,0)');
  ctx.fillStyle = browHl;
  ctx.fillRect(fx - 54, eyeY - 46, 108, 40);

  // Subtle nose-bridge highlight and base shadow
  const noseHl = ctx.createLinearGradient(fx - 10, eyeY - 4, fx + 10, eyeY - 4);
  noseHl.addColorStop(0, 'rgba(255,235,215,0)');
  noseHl.addColorStop(0.5, 'rgba(255,238,220,0.16)');
  noseHl.addColorStop(1, 'rgba(255,235,215,0)');
  ctx.fillStyle = noseHl;
  ctx.fillRect(fx - 10, eyeY - 4, 20, 32);

  const philtrumAo = ctx.createRadialGradient(fx, eyeY + 32, 2, fx, eyeY + 32, 18);
  philtrumAo.addColorStop(0, 'rgba(20,8,4,0.20)');
  philtrumAo.addColorStop(1, 'rgba(20,8,4,0)');
  ctx.fillStyle = philtrumAo;
  ctx.fillRect(fx - 20, eyeY + 18, 40, 28);

  // Optional subtle facial stubble shadow around jaw & upper lip
  if (hasStubble) {
    const stubble = ctx.createRadialGradient(fx, eyeY + 58, 10, fx, eyeY + 58, 62);
    stubble.addColorStop(0, 'rgba(18,14,12,0.24)');
    stubble.addColorStop(0.65, 'rgba(18,14,12,0.14)');
    stubble.addColorStop(1, 'rgba(18,14,12,0)');
    ctx.fillStyle = stubble;
    ctx.fillRect(fx - 66, eyeY + 26, 132, 86);
  }

  // Soft posterior neck/scalp hairline darkening at back (u=0 / u=1)
  const backGradL = ctx.createLinearGradient(0, 0, 120, 0);
  backGradL.addColorStop(0, 'rgba(0,0,0,0.14)');
  backGradL.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = backGradL;
  ctx.fillRect(0, 0, 120, H);
  const backGradR = ctx.createLinearGradient(W, 0, W - 120, 0);
  backGradR.addColorStop(0, 'rgba(0,0,0,0.14)');
  backGradR.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = backGradR;
  ctx.fillRect(W - 120, 0, 120, H);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
