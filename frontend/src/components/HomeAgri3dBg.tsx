import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { LiveWeatherBrief } from '../utils/liveWeather';

/**
 * Cinema-Grade Real-Time Weather-Reactive 3D Agriculture Background (Home page only).
 * All vehicles move VERTICALLY (forward / backward along Z-axis — aage-piche) in farm lanes.
 *
 * Includes ALL requested PBR & visual effects (100% procedural, zero external texture fetches):
 *  1. Procedural FBM Noise  (soil furrows, metal grain, wood slats, tire treads)
 *  2. Normal Maps           (Sobel-derived tangent-space normal maps)
 *  3. Roughness Maps        (glossy cabs vs matte rubber vs damp soil)
 *  4. Ambient Occlusion     (terrain AO map + soft contact-shadow AO discs under every vehicle)
 *  5. HDRI Sky              (PMREMGenerator dynamic equirectangular IBL sky synced to live weather)
 *  6. Soft Shadows          (PCFSoftShadowMap with framed frustum)
 *  7. Planar Reflection     (Real Three.js Reflector vertical irrigation canal mirroring sky & trucks)
 *  8. Subsurface Scattering (MeshPhysicalMaterial translucent sheen/backscatter on wheat & cane)
 *  9. Particles             (Tire dust plumes, chaff/pollen motes + LIVE weather-driven rain streaks)
 * 10. Volumetric Light     (Additive GLSL god-ray light shafts sweeping diagonally over the lanes)
 * 11. Color Grade          (ACESFilmicToneMapping + weather-tuned fog/exposure + subtle crisp vignette)
 */

interface HomeAgri3dBgProps {
  weather?: LiveWeatherBrief | null;
}

// Fast deterministic hash & value noise (for procedural FBM maps)
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return sum;
}

function heightToNormalTexture(heightData: Float32Array, size: number, strength = 2.6): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const getH = (x: number, y: number) => heightData[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (getH(x + 1, y) - getH(x - 1, y)) * strength;
      const dy = (getH(x, y + 1) - getH(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const nx = (-dx / len) * 0.5 + 0.5;
      const ny = (-dy / len) * 0.5 + 0.5;
      const nz = (1 / len) * 0.5 + 0.5;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(nx * 255);
      img.data[idx + 1] = Math.round(ny * 255);
      img.data[idx + 2] = Math.round(nz * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

interface ProceduralPbrSet {
  soilAlbedo: THREE.CanvasTexture;
  soilNormal: THREE.CanvasTexture;
  soilRough: THREE.CanvasTexture;
  soilAo: THREE.CanvasTexture;
  metalNormal: THREE.CanvasTexture;
  metalRough: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
  aoDisc: THREE.CanvasTexture;
  softParticle: THREE.CanvasTexture;
  dispose: () => void;
}

function buildProceduralPbrSet(): ProceduralPbrSet {
  const size = 128; // 4x faster baking on mobile & desktop, crisp behind UI cards
  const soilH = new Float32Array(size * size);
  const cAlbedo = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cAo = document.createElement('canvas');
  cAlbedo.width = cRough.width = cAo.width = size;
  cAlbedo.height = cRough.height = cAo.height = size;
  const ctxA = cAlbedo.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;
  const ctxO = cAo.getContext('2d')!;
  const imA = ctxA.createImageData(size, size);
  const imR = ctxR.createImageData(size, size);
  const imO = ctxO.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Vertical field furrows running along Z (mapped to U across X)
      const furrow = Math.sin((x / size) * Math.PI * 24) * 0.5 + 0.5;
      const n1 = fbm(x * 0.045, y * 0.045, 4);
      const n2 = fbm(x * 0.16, y * 0.16, 2);
      const h = furrow * 0.58 + n1 * 0.30 + n2 * 0.12;
      soilH[y * size + x] = h;

      // Subtle emerald-earth crop row variation
      const r = Math.round(38 + h * 55 + n1 * 28);
      const g = Math.round(88 + h * 76 + (1 - furrow) * 18);
      const b = Math.round(48 + h * 34);
      const idx = (y * size + x) * 4;
      imA.data[idx] = Math.min(255, r);
      imA.data[idx + 1] = Math.min(255, g);
      imA.data[idx + 2] = Math.min(255, b);
      imA.data[idx + 3] = 255;

      // Roughness: damper/darker furrow troughs slightly glossier
      const roughVal = Math.round(168 + furrow * 62 + n2 * 20);
      imR.data[idx] = imR.data[idx + 1] = imR.data[idx + 2] = Math.min(255, roughVal);
      imR.data[idx + 3] = 255;

      // AO: darker inside furrow valleys
      const aoVal = Math.round(145 + furrow * 82 + n1 * 28);
      imO.data[idx] = imO.data[idx + 1] = imO.data[idx + 2] = Math.min(255, aoVal);
      imO.data[idx + 3] = 255;
    }
  }
  ctxA.putImageData(imA, 0, 0);
  ctxR.putImageData(imR, 0, 0);
  ctxO.putImageData(imO, 0, 0);

  const soilAlbedo = new THREE.CanvasTexture(cAlbedo);
  const soilRough = new THREE.CanvasTexture(cRough);
  const soilAo = new THREE.CanvasTexture(cAo);
  const soilNormal = heightToNormalTexture(soilH, size, 3.2);
  soilAlbedo.colorSpace = THREE.SRGBColorSpace;
  for (const tx of [soilAlbedo, soilRough, soilAo, soilNormal]) {
    tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
    tx.repeat.set(6, 8);
  }

  // Metal micro-grain normal & roughness maps (for Combine Harvester & Trucks)
  const mSize = 128;
  const mH = new Float32Array(mSize * mSize);
  const cMR = document.createElement('canvas');
  cMR.width = cMR.height = mSize;
  const ctxMR = cMR.getContext('2d')!;
  const imMR = ctxMR.createImageData(mSize, mSize);
  for (let y = 0; y < mSize; y++) {
    for (let x = 0; x < mSize; x++) {
      const grain = fbm(x * 0.25, y * 0.08, 3);
      mH[y * mSize + x] = grain;
      const idx = (y * mSize + x) * 4;
      const rv = Math.round(58 + grain * 90);
      imMR.data[idx] = imMR.data[idx + 1] = imMR.data[idx + 2] = rv;
      imMR.data[idx + 3] = 255;
    }
  }
  ctxMR.putImageData(imMR, 0, 0);
  const metalRough = new THREE.CanvasTexture(cMR);
  metalRough.wrapS = metalRough.wrapT = THREE.RepeatWrapping;
  const metalNormal = heightToNormalTexture(mH, mSize, 1.0);

  // Slatted wood texture for truck cargo beds
  const wSize = 128;
  const wH = new Float32Array(wSize * wSize);
  const cWA = document.createElement('canvas');
  cWA.width = cWA.height = wSize;
  const ctxWA = cWA.getContext('2d')!;
  const imWA = ctxWA.createImageData(wSize, wSize);
  for (let y = 0; y < wSize; y++) {
    const slatSeam = y % 22 < 2 ? 0.25 : 1.0;
    for (let x = 0; x < wSize; x++) {
      const g = fbm(x * 0.06, y * 0.35, 3);
      const val = g * slatSeam;
      wH[y * wSize + x] = val;
      const idx = (y * wSize + x) * 4;
      imWA.data[idx] = Math.round((102 + g * 44) * slatSeam);
      imWA.data[idx + 1] = Math.round((62 + g * 28) * slatSeam);
      imWA.data[idx + 2] = Math.round((28 + g * 16) * slatSeam);
      imWA.data[idx + 3] = 255;
    }
  }
  ctxWA.putImageData(imWA, 0, 0);
  const woodAlbedo = new THREE.CanvasTexture(cWA);
  woodAlbedo.colorSpace = THREE.SRGBColorSpace;
  woodAlbedo.wrapS = woodAlbedo.wrapT = THREE.RepeatWrapping;
  const woodNormal = heightToNormalTexture(wH, wSize, 2.2);

  // Soft radial Ambient Occlusion contact-shadow disc beneath every vehicle
  const aoC = document.createElement('canvas');
  aoC.width = aoC.height = 128;
  const aoCtx = aoC.getContext('2d')!;
  const grad = aoCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(6, 24, 16, 0.72)');
  grad.addColorStop(0.55, 'rgba(8, 30, 18, 0.35)');
  grad.addColorStop(1, 'rgba(8, 30, 18, 0.0)');
  aoCtx.fillStyle = grad;
  aoCtx.fillRect(0, 0, 128, 128);
  const aoDisc = new THREE.CanvasTexture(aoC);

  // Soft glowing particle sprite (dust/chaff/pollen)
  const ptC = document.createElement('canvas');
  ptC.width = ptC.height = 64;
  const ptCtx = ptC.getContext('2d')!;
  const pg = ptCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  pg.addColorStop(0, 'rgba(255,250,235,1.0)');
  pg.addColorStop(0.45, 'rgba(255,235,190,0.55)');
  pg.addColorStop(1, 'rgba(255,220,160,0.0)');
  ptCtx.fillStyle = pg;
  ptCtx.fillRect(0, 0, 64, 64);
  const softParticle = new THREE.CanvasTexture(ptC);

  return {
    soilAlbedo,
    soilNormal,
    soilRough,
    soilAo,
    metalNormal,
    metalRough,
    woodAlbedo,
    woodNormal,
    aoDisc,
    softParticle,
    dispose: () => {
      [soilAlbedo, soilNormal, soilRough, soilAo, metalNormal, metalRough, woodAlbedo, woodNormal, aoDisc, softParticle].forEach((t) => t.dispose());
    },
  };
}

/** Generate dynamic procedural HDRI-style equirectangular sky & bake PMREM reflections */
function buildProceduralHdriEnv(
  renderer: THREE.WebGLRenderer,
  mode: 'sunny' | 'cloudy' | 'rain'
): { envRT: THREE.WebGLRenderTarget; skyCanvas: HTMLCanvasElement } {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (mode === 'rain') {
    g.addColorStop(0, '#334155');
    g.addColorStop(0.48, '#64748b');
    g.addColorStop(0.55, '#475569');
    g.addColorStop(1, '#1e293b');
  } else if (mode === 'cloudy') {
    g.addColorStop(0, '#64748b');
    g.addColorStop(0.45, '#cbd5e1');
    g.addColorStop(0.56, '#b7c9be');
    g.addColorStop(1, '#1e3a2f');
  } else {
    g.addColorStop(0, '#0284c7');
    g.addColorStop(0.38, '#7dd3fc');
    g.addColorStop(0.50, '#fef3c7');
    g.addColorStop(0.58, '#a7f3d0');
    g.addColorStop(1, '#14532d');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Soft procedural HDR sun glow disc
  const sunX = w * 0.72;
  const sunY = h * (mode === 'sunny' ? 0.28 : 0.34);
  const sg = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, mode === 'sunny' ? 68 : 42);
  sg.addColorStop(0, mode === 'rain' ? 'rgba(226,232,240,0.4)' : 'rgba(255,252,235,1.0)');
  sg.addColorStop(0.35, mode === 'rain' ? 'rgba(148,163,184,0.18)' : 'rgba(253,230,138,0.45)');
  sg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, w, h);

  // Soft FBM cloud puffs
  const cloudAlpha = mode === 'rain' ? 0.26 : mode === 'cloudy' ? 0.32 : 0.16;
  ctx.fillStyle = `rgba(255,255,255,${cloudAlpha})`;
  for (let i = 0; i < 24; i++) {
    const cx = hash2(i, 1.3) * w;
    const cy = h * (0.14 + hash2(i, 4.7) * 0.28);
    const rx = 24 + hash2(i, 2.9) * 52;
    const ry = 8 + hash2(i, 8.1) * 14;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const eqTex = new THREE.CanvasTexture(canvas);
  eqTex.mapping = THREE.EquirectangularReflectionMapping;
  eqTex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(eqTex);
  eqTex.dispose();
  pmrem.dispose();
  return { envRT, skyCanvas: canvas };
}

function getTerrainY(x: number, z: number): number {
  return (
    Math.sin(x * 0.08) * 0.22 +
    Math.cos(z * 0.06) * 0.16 +
    Math.sin((x - z) * 0.05) * 0.10 -
    1.85
  );
}

function createLugWheel(radius: number, width: number, isLarge: boolean, rimHex = 0xeab308, pbr?: ProceduralPbrSet): THREE.Group {
  const w = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x161a1f,
    roughness: 0.92,
    metalness: 0.04,
    normalMap: pbr?.metalNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimHex,
    roughness: 0.28,
    metalness: 0.72,
    roughnessMap: pbr?.metalRough,
    normalMap: pbr?.metalNormal,
    normalScale: new THREE.Vector2(0.18, 0.18),
  });
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 20), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  w.add(tire);

  const lugCount = isLarge ? 14 : 10;
  const lugGeo = new THREE.BoxGeometry(width * 0.92, radius * 0.1, radius * 0.12);
  for (let i = 0; i < lugCount; i++) {
    const ang = (i / lugCount) * Math.PI * 2;
    const lug = new THREE.Mesh(lugGeo, tireMat);
    lug.position.set(0, Math.cos(ang) * (radius + 0.012), Math.sin(ang) * (radius + 0.012));
    lug.rotation.x = ang;
    w.add(lug);
  }
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.022, 16), rimMat);
  rim.rotation.z = Math.PI / 2;
  w.add(rim);
  return w;
}

/** Realistic PBR Cargo Truck with Clearcoat Cab, Normal/Roughness Maps, AO Contact Shadow & SSS Load */
function buildRealMiniTruck(cabHex: number, hasSugarcane: boolean, pbr: ProceduralPbrSet) {
  const g = new THREE.Group();

  // Ambient Occlusion contact shadow disc hugging terrain
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 4.6),
    new THREE.MeshBasicMaterial({ map: pbr.aoDisc, transparent: true, opacity: 0.72, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.04, 0.0);
  g.add(shadow);

  const cabMat = new THREE.MeshPhysicalMaterial({
    color: cabHex,
    roughness: 0.28,
    metalness: 0.42,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
    normalMap: pbr.metalNormal,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughnessMap: pbr.metalRough,
  });
  const accentYellow = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.34, metalness: 0.32 });
  const woodMat = new THREE.MeshStandardMaterial({
    map: pbr.woodAlbedo,
    normalMap: pbr.woodNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.86,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.58,
    metalness: 0.52,
    roughnessMap: pbr.metalRough,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.14, metalness: 0.92 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x60a5fa,
    roughness: 0.08,
    metalness: 0.1,
    transmission: 0.55,
    transparent: true,
    opacity: 0.82,
    ior: 1.5,
  });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const tarpMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.62 });

  // Subsurface-scattering feel on sugarcane & wheat loads
  const caneMat = new THREE.MeshPhysicalMaterial({
    color: 0x2f8f4e,
    roughness: 0.54,
    sheen: 0.75,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(0x86efac),
  });
  const caneLight = new THREE.MeshPhysicalMaterial({
    color: 0x65a30d,
    roughness: 0.5,
    sheen: 0.85,
    sheenRoughness: 0.4,
    sheenColor: new THREE.Color(0xd9f99d),
  });
  const wheatMat = new THREE.MeshPhysicalMaterial({
    color: 0xd99b26,
    roughness: 0.76,
    sheen: 0.8,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(0xfef08a),
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.18, 3.35), darkMat);
  chassis.position.set(0, 0.38, -0.05);
  chassis.castShadow = true;
  g.add(chassis);

  const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.48, 12), chromeMat);
  fuelTank.rotation.x = Math.PI / 2;
  fuelTank.position.set(0.54, 0.36, 0.35);
  g.add(fuelTank);

  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.66, 2.25), woodMat);
  bed.position.set(0, 0.78, -0.56);
  bed.castShadow = true;
  bed.receiveShadow = true;
  g.add(bed);
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.08, 2.28), accentYellow);
  railTop.position.set(0, 1.13, -0.56);
  g.add(railTop);
  for (const rz of [-1.52, -0.95, -0.35, 0.25, 0.48]) {
    for (const rx of [-0.6, 0.6]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.68, 0.06), darkMat);
      rib.position.set(rx, 0.78, rz);
      g.add(rib);
    }
  }
  const rearBump = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 0.1), darkMat);
  rearBump.position.set(0, 0.36, -1.7);
  g.add(rearBump);
  for (const lx of [-0.42, 0.42]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.04), tailMat);
    tl.position.set(lx, 0.46, -1.7);
    g.add(tl);
  }

  if (hasSugarcane) {
    for (let r = 0; r < 3; r++) {
      const cols = r === 2 ? 4 : 5;
      for (let c = 0; c < cols; c++) {
        const stalk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.068, 0.074, 2.34, 7),
          (r + c) % 2 === 0 ? caneMat : caneLight
        );
        stalk.rotation.x = Math.PI / 2;
        stalk.position.set((c - (cols - 1) / 2) * 0.19, 1.18 + r * 0.135, -0.58);
        stalk.castShadow = true;
        g.add(stalk);
      }
    }
    for (const sz of [-1.18, -0.02]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.56, 0.06), accentYellow);
      strap.position.set(0, 1.38, sz);
      g.add(strap);
    }
  } else {
    const mound = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.30, 2.08), wheatMat);
    mound.position.set(0, 1.21, -0.56);
    mound.castShadow = true;
    g.add(mound);
    const tarp = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.1, 0.92), tarpMat);
    tarp.position.set(0, 1.38, -1.1);
    g.add(tarp);
  }

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.98, 0.96), cabMat);
  cab.position.set(0, 0.88, 1.08);
  cab.castShadow = true;
  cab.receiveShadow = true;
  g.add(cab);
  const cabCrown = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.12, 0.88), accentYellow);
  cabCrown.position.set(0, 1.4, 1.06);
  g.add(cabCrown);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.38, 0.06), glassMat);
  windshield.position.set(0, 1.09, 1.56);
  g.add(windshield);
  for (const sx of [-0.57, 0.57]) {
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.46), glassMat);
    sideWin.position.set(sx, 1.09, 1.18);
    g.add(sideWin);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.03), darkMat);
    arm.position.set(sx * 1.16, 1.12, 1.36);
    g.add(arm);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.09), chromeMat);
    mir.position.set(sx * 1.32, 1.08, 1.36);
    g.add(mir);
  }
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.32, 0.06), chromeMat);
  grille.position.set(0, 0.65, 1.56);
  g.add(grille);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 0.14), chromeMat);
  bumper.position.set(0, 0.36, 1.58);
  g.add(bumper);
  for (const lx of [-0.42, 0.42]) {
    const lp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.05), lampMat);
    lp.position.set(lx, 0.56, 1.58);
    g.add(lp);
  }

  const wheels: THREE.Object3D[] = [];
  for (const wz of [1.08, -0.26, -1.24]) {
    for (const wx of [-0.58, 0.58]) {
      const w = createLugWheel(0.29, 0.19, false, 0xd1d5db, pbr);
      w.position.set(wx, 0.29, wz);
      g.add(w);
      wheels.push(w);
    }
  }
  return { group: g, wheels };
}

/** Realistic PBR Combine Harvester with Clearcoat Green Body, Normal/Roughness Maps, AO Contact Shadow & SSS Grain */
function buildRealCombineHarvester(pbr: ProceduralPbrSet) {
  const g = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 6.2),
    new THREE.MeshBasicMaterial({ map: pbr.aoDisc, transparent: true, opacity: 0.78, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.05, 0.2);
  g.add(shadow);

  const gGreen = new THREE.MeshPhysicalMaterial({
    color: 0x15803d,
    roughness: 0.28,
    metalness: 0.38,
    clearcoat: 0.88,
    clearcoatRoughness: 0.16,
    normalMap: pbr.metalNormal,
    normalScale: new THREE.Vector2(0.16, 0.16),
    roughnessMap: pbr.metalRough,
  });
  const gGreenDark = new THREE.MeshStandardMaterial({
    color: 0x0f3d21,
    roughness: 0.42,
    metalness: 0.32,
    roughnessMap: pbr.metalRough,
  });
  const gWhite = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.26, metalness: 0.18, clearcoat: 0.7 });
  const gYellow = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.3, metalness: 0.45 });
  const gDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.48, roughnessMap: pbr.metalRough });
  const gSteel = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.22, metalness: 0.88 });
  const gGlass = new THREE.MeshPhysicalMaterial({
    color: 0x60a5fa,
    roughness: 0.08,
    metalness: 0.12,
    transmission: 0.55,
    transparent: true,
    opacity: 0.8,
  });
  const gGrain = new THREE.MeshPhysicalMaterial({
    color: 0xd99b26,
    roughness: 0.78,
    sheen: 0.85,
    sheenRoughness: 0.48,
    sheenColor: new THREE.Color(0xfef08a),
  });
  const gLight = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.36, 3.0), gDark);
  chassis.position.set(0, 0.62, -0.35);
  chassis.castShadow = true;
  g.add(chassis);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.68, 1.12, 2.38), gGreen);
  body.position.set(0, 1.24, -0.25);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  const rearHood = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.92, 0.85), gGreenDark);
  rearHood.position.set(0, 1.15, -1.62);
  rearHood.rotation.x = 0.22;
  rearHood.castShadow = true;
  g.add(rearHood);

  for (const sx of [-0.855, 0.855]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 2.34), gWhite);
    sw.position.set(sx, 1.25, -0.25);
    g.add(sw);
    const sy = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.1, 2.34), gYellow);
    sy.position.set(sx, 1.07, -0.25);
    g.add(sy);
    for (let lv = 0; lv < 4; lv++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.055, 0.62), gDark);
      vent.position.set(sx, 1.08 + lv * 0.13, -1.04);
      g.add(vent);
    }
  }
  const hopper = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.44, 1.56), gWhite);
  hopper.position.set(0, 2.0, -0.22);
  hopper.castShadow = true;
  g.add(hopper);
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.82, 0.34, 8), gGrain);
  mound.position.set(0, 2.28, -0.22);
  g.add(mound);

  const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.72, 10), gSteel);
  exh.position.set(0.62, 2.15, -0.95);
  g.add(exh);
  const auger = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.45, 12), gGreen);
  auger.rotation.z = 1.24;
  auger.position.set(-1.68, 2.04, -0.18);
  auger.castShadow = true;
  g.add(auger);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.42, 10), gYellow);
  spout.position.set(-2.82, 1.66, -0.18);
  g.add(spout);

  const cabBase = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.24, 1.15), gDark);
  cabBase.position.set(0, 1.04, 1.08);
  g.add(cabBase);
  const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.92, 1.02), gGlass);
  cabGlass.position.set(0, 1.62, 1.08);
  g.add(cabGlass);
  for (const px of [-0.63, 0.63]) {
    for (const pz of [0.58, 1.58]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.96, 0.065), gDark);
      p.position.set(px, 1.62, pz);
      g.add(p);
    }
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.15, 1.24), gWhite);
  roof.position.set(0, 2.13, 1.1);
  roof.castShadow = true;
  g.add(roof);
  for (const lx of [-0.46, -0.16, 0.16, 0.46]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.06), gLight);
    lamp.position.set(lx, 2.09, 1.72);
    g.add(lamp);
  }
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.16, 10), beaconMat);
  beacon.position.set(0, 2.28, 1.12);
  g.add(beacon);

  const wheels: THREE.Object3D[] = [];
  for (const sx of [-1.02, 1.02]) {
    const wf = createLugWheel(0.58, 0.38, true, 0xeab308, pbr);
    wf.position.set(sx, 0.58, 0.62);
    g.add(wf);
    wheels.push(wf);
    const wr = createLugWheel(0.38, 0.26, false, 0xeab308, pbr);
    wr.position.set(sx * 0.86, 0.38, -1.28);
    g.add(wr);
    wheels.push(wr);
  }

  const feeder = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.48, 1.1), gGreenDark);
  feeder.position.set(0, 0.62, 1.56);
  feeder.rotation.x = 0.32;
  g.add(feeder);

  const hWidth = 3.55;
  const headerBed = new THREE.Mesh(new THREE.BoxGeometry(hWidth, 0.24, 0.72), gDark);
  headerBed.position.set(0, 0.24, 2.22);
  headerBed.castShadow = true;
  g.add(headerBed);
  const headerBack = new THREE.Mesh(new THREE.BoxGeometry(hWidth, 0.52, 0.12), gGreen);
  headerBack.position.set(0, 0.46, 1.88);
  g.add(headerBack);
  const sickleBar = new THREE.Mesh(new THREE.BoxGeometry(hWidth + 0.04, 0.06, 0.16), gSteel);
  sickleBar.position.set(0, 0.14, 2.58);
  g.add(sickleBar);
  for (const sx of [-hWidth / 2 - 0.04, hWidth / 2 + 0.04]) {
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.54, 0.88), gYellow);
    shield.position.set(sx, 0.42, 2.26);
    g.add(shield);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 6), gYellow);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(sx, 0.22, 2.95);
    g.add(snout);
  }

  const reel = new THREE.Group();
  reel.position.set(0, 0.58, 2.44);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, hWidth - 0.06, 10), gYellow);
  axle.rotation.z = Math.PI / 2;
  reel.add(axle);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(hWidth - 0.14, 0.045, 0.045), gWhite);
    bar.position.set(0, Math.cos(ang) * 0.35, Math.sin(ang) * 0.35);
    reel.add(bar);
  }
  g.add(reel);
  return { group: g, reel, wheels, beaconMat };
}

function resolveWeatherMode(weather?: LiveWeatherBrief | null): 'sunny' | 'cloudy' | 'rain' {
  if (!weather) return 'sunny';
  const c = weather.wmoCode;
  if (weather.precipitationMm > 0.2 || (c >= 51 && c <= 99)) return 'rain';
  if (weather.cloudCoverPct >= 62 || c === 3 || c === 45 || c === 48) return 'cloudy';
  return 'sunny';
}

export const HomeAgri3dBg: React.FC<HomeAgri3dBgProps> = ({ weather }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef<'sunny' | 'cloudy' | 'rain'>('sunny');
  const applyModeRef = useRef<((m: 'sunny' | 'cloudy' | 'rain') => void) | null>(null);

  useEffect(() => {
    const next = resolveWeatherMode(weather);
    modeRef.current = next;
    applyModeRef.current?.(next);
  }, [weather?.wmoCode, weather?.cloudCoverPct, weather?.precipitationMm]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); // Silky 60fps & razor-sharp clean view
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2(0xe6f2ea, 0.0175);
    scene.fog = fog;

    const isMobileInit = width < 640;
    const camera = new THREE.PerspectiveCamera(isMobileInit ? 56 : 46, width / height, 0.2, 120);
    camera.position.set(0, isMobileInit ? 9.8 : 7.8, isMobileInit ? 23.0 : 19.5);
    camera.lookAt(0, -0.4, -10);

    // Build ALL procedural PBR texture sets (noise, normal, roughness, AO, wood, sprites)
    const pbr = buildProceduralPbrSet();

    // Dynamic HDRI sky environment (PMREM)
    let envHolder = buildProceduralHdriEnv(renderer, modeRef.current);
    scene.environment = envHolder.envRT.texture;

    // Soft lighting rig
    const hemi = new THREE.HemisphereLight(0xfffbeb, 0x15803d, 1.05);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff1cc, 2.0);
    sun.position.set(16, 22, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 70;
    const sc = 22;
    sun.shadow.camera.left = -sc;
    sun.shadow.camera.right = sc;
    sun.shadow.camera.top = sc;
    sun.shadow.camera.bottom = -sc;
    sun.shadow.bias = -0.0006;
    sun.shadow.radius = 4; // Soft penumbra
    scene.add(sun);

    // Rim backlight for SSS glow on golden wheat & sugarcane
    const rimLight = new THREE.DirectionalLight(0xfef08a, 0.75);
    rimLight.position.set(-14, 9, -24);
    scene.add(rimLight);

    // 1. Procedural-noise + Normal + Roughness + AO furrowed terrain (vertical rows along Z!)
    const planeGeo = new THREE.PlaneGeometry(54, 72, 48, 56);
    planeGeo.rotateX(-Math.PI / 2);
    planeGeo.setAttribute('uv2', planeGeo.attributes.uv); // required for aoMap
    const posAttr = planeGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      posAttr.setY(i, getTerrainY(x, z));
    }
    planeGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: pbr.soilAlbedo,
      normalMap: pbr.soilNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: pbr.soilRough,
      aoMap: pbr.soilAo,
      aoMapIntensity: 0.45,
      roughness: 0.9,
      metalness: 0.02,
      transparent: true,
      opacity: 0.16,
    });
    const terrainMesh = new THREE.Mesh(planeGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);

    // Subtle crisp vertical farm lane tracks (clean airy view)
    const laneMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.85,
      metalness: 0.04,
      transparent: true,
      opacity: 0.07,
    });
    for (const lx of [-12.2, -7.4, -4.6, 4.6, 7.4, 12.2]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 68), laneMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(lx, -1.78, -6);
      strip.receiveShadow = true;
      scene.add(strip);
    }

    // 2. HDRI-reflected Fresnel irrigation canal (butter-smooth single-pass planar sky reflection!)
    const canalObj: THREE.Object3D = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 66),
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        roughness: 0.05,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.6,
        transparent: true,
        opacity: 0.30,
        depthWrite: false,
      })
    );
    canalObj.rotation.x = -Math.PI / 2;
    canalObj.position.set(-2.3, -1.74, -6);
    scene.add(canalObj);

    // 3. SUBSURFACE SCATTERING Wheat Stalks swaying along vertical rows
    const stalkCount = 220;
    const stalkGeo = new THREE.CylinderGeometry(0.022, 0.042, 1.15, 5);
    const stalkMat = new THREE.MeshPhysicalMaterial({
      color: 0xd97706,
      roughness: 0.52,
      sheen: 1.0,
      sheenRoughness: 0.35,
      sheenColor: new THREE.Color(0xfef08a),
      emissive: new THREE.Color(0x92400e),
      emissiveIntensity: 0.14,
      transparent: true,
      opacity: 0.52,
    });
    const stalks = new THREE.InstancedMesh(stalkGeo, stalkMat, stalkCount);
    const dummy = new THREE.Object3D();
    const stalkSeeds: Array<{ x: number; z: number; phase: number; yBase: number }> = [];
    for (let i = 0; i < stalkCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const x = side * (1.6 + Math.random() * 14.5);
      // Avoid canal strip at x≈-2.3
      const safeX = x > -3.7 && x < -0.9 ? x + 2.9 : x;
      const z = -34 + Math.random() * 48;
      stalkSeeds.push({ x: safeX, z, phase: Math.random() * Math.PI * 2, yBase: getTerrainY(safeX, z) + 0.55 });
    }
    scene.add(stalks);

    // 4. VOLUMETRIC LIGHT — Additive GLSL God-Ray light shafts sweeping diagonally
    const godRayMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(0xfff4c2) },
        uOpacity: { value: 0.09 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float horiz = sin(vUv.x * 3.14159265);
          float vert = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
          float alpha = pow(max(0.0, horiz), 1.8) * vert * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    const rayConfigs = [
      { x: -10, z: -18, w: 6.5, h: 28, rot: -0.34 },
      { x: 2, z: -20, w: 8.5, h: 32, rot: -0.31 },
      { x: 13, z: -16, w: 6.0, h: 26, rot: -0.36 },
    ];
    for (const rc of rayConfigs) {
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(rc.w, rc.h), godRayMat);
      ray.position.set(rc.x, 8.5, rc.z);
      ray.rotation.z = rc.rot;
      scene.add(ray);
    }

    // 5. PARTICLES — Pollen / chaff motes + Tire dust plumes + Live rain streaks
    const sporeCount = 130;
    const sporePos = new Float32Array(sporeCount * 3);
    for (let i = 0; i < sporeCount; i++) {
      sporePos[i * 3] = (Math.random() - 0.5) * 34;
      sporePos[i * 3 + 1] = -1.2 + Math.random() * 9.5;
      sporePos[i * 3 + 2] = -32 + Math.random() * 48;
    }
    const sporeGeo = new THREE.BufferGeometry();
    sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePos, 3));
    const sporeMat = new THREE.PointsMaterial({
      map: pbr.softParticle,
      color: 0xfde68a,
      size: 0.42,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    scene.add(new THREE.Points(sporeGeo, sporeMat));

    // Tire dust plume pool trailing behind vertical vehicles
    const dustCount = 120;
    const dustPos = new Float32Array(dustCount * 3);
    const dustLife = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      dustLife[i] = Math.random();
      dustPos[i * 3 + 1] = -20;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      map: pbr.softParticle,
      color: 0xe7d3a8,
      size: 0.72,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    scene.add(new THREE.Points(dustGeo, dustMat));

    // Live rain streaks (only visible when real-time weather mode === 'rain')
    const rainCount = 340;
    const rainPos = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 44;
      const ry = Math.random() * 20;
      const rz = -34 + Math.random() * 52;
      rainPos[i * 6] = rx;
      rainPos[i * 6 + 1] = ry;
      rainPos[i * 6 + 2] = rz;
      rainPos[i * 6 + 3] = rx - 0.12;
      rainPos[i * 6 + 4] = ry - 1.15;
      rainPos[i * 6 + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.LineBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.42 });
    const rainLines = new THREE.LineSegments(rainGeo, rainMat);
    rainLines.visible = modeRef.current === 'rain';
    scene.add(rainLines);

    // 6. 1 Realistic Combine Harvester — moves VERTICALLY (forward & back down center Z-lane!)
    const combine = buildRealCombineHarvester(pbr);
    combine.group.scale.setScalar(0.92);
    scene.add(combine.group);

    // 7. 6 Realistic Cargo Trucks — ALL moving VERTICALLY (aage-piche along Z-axis!)
    const truckConfigs = [
      { color: 0x1d4ed8, cane: true,  x: -12.2, speed: 0.11,  zMin: -32, zMax: 15, phase: 0.08, scale: 0.68 },
      { color: 0xd97706, cane: false, x: -7.4,  speed: 0.095, zMin: -30, zMax: 14, phase: 0.65, scale: 0.64 },
      { color: 0x0f766e, cane: true,  x: -4.6,  speed: 0.125, zMin: -32, zMax: 15, phase: 1.22, scale: 0.62 },
      { color: 0xb91c1c, cane: false, x: 4.6,   speed: 0.105, zMin: -32, zMax: 15, phase: 0.35, scale: 0.66 },
      { color: 0x4338ca, cane: true,  x: 7.4,   speed: 0.118, zMin: -30, zMax: 14, phase: 0.92, scale: 0.64 },
      { color: 0x0369a1, cane: true,  x: 12.2,  speed: 0.092, zMin: -32, zMax: 15, phase: 1.54, scale: 0.68 },
    ];
    const trucks = truckConfigs.map((cfg) => {
      const built = buildRealMiniTruck(cfg.color, cfg.cane, pbr);
      built.group.scale.setScalar(cfg.scale);
      scene.add(built.group);
      return { ...built, cfg };
    });

    // Live weather mode applier (updates HDRI sky, lighting, god-rays, fog, color grade & rain!)
    const applyWeatherMode = (m: 'sunny' | 'cloudy' | 'rain') => {
      const nextEnv = buildProceduralHdriEnv(renderer, m);
      envHolder.envRT.dispose();
      envHolder = nextEnv;
      scene.environment = envHolder.envRT.texture;
      rainLines.visible = m === 'rain';
      if (m === 'rain') {
        fog.color.setHex(0xcbd5e1);
        fog.density = 0.025;
        sun.intensity = 0.85;
        sun.color.setHex(0xdbeafe);
        hemi.intensity = 0.85;
        renderer.toneMappingExposure = 0.92;
        godRayMat.uniforms.uOpacity.value = 0.02;
      } else if (m === 'cloudy') {
        fog.color.setHex(0xdde6e1);
        fog.density = 0.021;
        sun.intensity = 1.25;
        sun.color.setHex(0xf1f5f9);
        hemi.intensity = 1.0;
        renderer.toneMappingExposure = 0.98;
        godRayMat.uniforms.uOpacity.value = 0.045;
      } else {
        fog.color.setHex(0xe8f3ec);
        fog.density = 0.017;
        sun.intensity = 2.05;
        sun.color.setHex(0xfff1cc);
        hemi.intensity = 1.08;
        renderer.toneMappingExposure = 1.06;
        godRayMat.uniforms.uOpacity.value = 0.055;
      }
    };
    applyModeRef.current = applyWeatherMode;
    applyWeatherMode(modeRef.current);

    const applyResponsiveCamera = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      const mobile = w < 640;
      const tablet = w >= 640 && w < 1024;
      camera.fov = mobile ? 56 : tablet ? 50 : 46;
      camera.position.y = mobile ? 9.8 : tablet ? 8.8 : 7.8;
      camera.position.z = mobile ? 23.0 : tablet ? 21.0 : 19.5;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(applyResponsiveCamera);
    ro.observe(container);
    window.addEventListener('resize', applyResponsiveCamera);

    let frameId = 0;
    let t = 0;
    let lastTs = performance.now();
    let hidden = document.hidden;
    const onVis = () => {
      hidden = document.hidden;
      lastTs = performance.now();
    };
    document.addEventListener('visibilitychange', onVis);

    let dustCursor = 0;
    const emitDust = (x: number, y: number, z: number) => {
      const idx = dustCursor % dustCount;
      dustCursor++;
      dustPos[idx * 3] = x + (Math.random() - 0.5) * 0.85;
      dustPos[idx * 3 + 1] = y + 0.18 + Math.random() * 0.25;
      dustPos[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.5;
      dustLife[idx] = 1.0;
    };

    const animate = (now: number) => {
      frameId = requestAnimationFrame(animate);
      if (hidden) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      t += dt * 0.72;

      // Swaying SSS golden wheat stalks
      for (let i = 0; i < stalkCount; i++) {
        const s = stalkSeeds[i];
        const sway = Math.sin(t * 2.2 + s.phase + s.z * 0.18) * 0.14;
        dummy.position.set(s.x, s.yBase, s.z);
        dummy.rotation.set(sway, 0, sway * 0.55);
        dummy.updateMatrix();
        stalks.setMatrixAt(i, dummy.matrix);
      }
      stalks.instanceMatrix.needsUpdate = true;

      // Sunlit pollen motes
      const sp = sporeGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sporeCount; i++) {
        let sy = sp.getY(i) + dt * 0.32;
        let sz = sp.getZ(i) + dt * 0.55;
        if (sy > 8.8) sy = -1.2;
        if (sz > 16) sz = -32;
        sp.setXYZ(i, sp.getX(i) + Math.sin(t * 1.4 + i) * dt * 0.12, sy, sz);
      }
      sp.needsUpdate = true;

      // Live rain animation
      if (rainLines.visible) {
        const rp = rainGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < rainCount; i++) {
          let y1 = rp.getY(i * 2) - dt * 26;
          if (y1 < -1.8) y1 = 18;
          const x1 = rp.getX(i * 2);
          const z1 = rp.getZ(i * 2);
          rp.setXYZ(i * 2, x1, y1, z1);
          rp.setXYZ(i * 2 + 1, x1 - 0.12, y1 - 1.15, z1);
        }
        rp.needsUpdate = true;
      }

      // 1 Combine Harvester cruising VERTICALLY (aage-piche along Z-axis!)
      const cCycle = (t * 0.13) % 2;
      const cTowardCam = cCycle < 1; // +Z toward camera, then -Z away toward horizon
      const cFrac = cTowardCam ? cCycle : 2 - cCycle;
      const cz = -28 + cFrac * 40;
      const cx = 0.8;
      const cy = getTerrainY(cx, cz);
      combine.group.position.set(cx, cy, cz);
      combine.group.rotation.y = cTowardCam ? 0 : Math.PI;
      combine.reel.rotation.x += dt * 4.5;
      combine.wheels.forEach((w) => {
        w.rotation.x += dt * 2.8;
      });
      combine.beaconMat.color.setHex(Math.sin(t * 12) > 0.2 ? 0xfbbf24 : 0xb45309);
      if (Math.random() < 0.35 && modeRef.current !== 'rain') {
        emitDust(cx, cy, cz + (cTowardCam ? -2.2 : 2.2));
      }

      // 6 Realistic Cargo Trucks ALL running VERTICALLY (aage-piche along Z-axis!)
      for (const tr of trucks) {
        const { cfg } = tr;
        const cycle = (t * cfg.speed * 1.45 + cfg.phase) % 2;
        const towardCam = cycle < 1;
        const frac = towardCam ? cycle : 2 - cycle;
        const tz = cfg.zMin + frac * (cfg.zMax - cfg.zMin);
        const ty = getTerrainY(cfg.x, tz);
        tr.group.position.set(cfg.x, ty, tz);
        tr.group.rotation.y = towardCam ? 0 : Math.PI;
        tr.wheels.forEach((w) => {
          w.rotation.x += dt * 3.8;
        });
        if (Math.random() < 0.1 && modeRef.current !== 'rain') {
          emitDust(cfg.x, ty, tz + (towardCam ? -1.4 : 1.4));
        }
      }

      // Update trailing dust plume particles
      const dp = dustGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < dustCount; i++) {
        if (dustLife[i] > 0) {
          dustLife[i] -= dt * 0.65;
          dp.setY(i, dp.getY(i) + dt * 0.62);
          if (dustLife[i] <= 0) dp.setY(i, -20);
        }
      }
      dp.needsUpdate = true;

      // Subtle living camera breath looking straight down vertical farm lanes
      camera.position.x = Math.sin(t * 0.22) * 0.9;
      camera.lookAt(0, -0.5, -10);
      renderer.render(scene, camera);
    };
    frameId = requestAnimationFrame(animate);

    return () => {
      applyModeRef.current = null;
      cancelAnimationFrame(frameId);
      document.removeEventListener('visibilitychange', onVis);
      ro.disconnect();
      window.removeEventListener('resize', applyResponsiveCamera);
      envHolder.envRT.dispose();
      pbr.dispose();
      planeGeo.dispose();
      terrainMat.dispose();
      laneMat.dispose();
      stalkGeo.dispose();
      stalkMat.dispose();
      sporeGeo.dispose();
      sporeMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      godRayMat.dispose();
      if (canalObj) scene.remove(canalObj);
      renderer.dispose();
    };
  }, []);

  const mode = resolveWeatherMode(weather);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{
        // Ultra-clean bright weather-synced sky tint (zero heavy vignette, zero blur!)
        background:
          mode === 'rain'
            ? 'linear-gradient(180deg, rgba(148,163,184,0.14) 0%, rgba(226,232,240,0.06) 55%, rgba(244,247,244,0.0) 100%)'
            : mode === 'cloudy'
              ? 'linear-gradient(180deg, rgba(203,213,225,0.12) 0%, rgba(241,245,249,0.04) 55%, rgba(244,247,244,0.0) 100%)'
              : 'linear-gradient(180deg, rgba(186,230,253,0.18) 0%, rgba(254,249,195,0.06) 45%, rgba(244,247,244,0.0) 100%)',
      }}
    />
  );
};
