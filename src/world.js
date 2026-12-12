import * as THREE from 'three';
import {
  CHUNK_LENGTH,
  getCenterX,
  getValleyHalfWidth,
  getSpineIntensity,
  getTerrainHeight,
  getTerrainNormal
} from './terrain.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// ---- Procedural PBR Asset Textures ----

function createBarkTexture() {
  const w = 128, h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#3b281c';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 180; i++) {
    const x = hash2(i, 1.3) * w;
    const y = hash2(i, 4.7) * h;
    const bw = 2 + hash2(i, 8.1) * 5;
    const bh = 18 + hash2(i, 2.9) * 44;
    const dark = hash2(i, 6.2) > 0.45;
    ctx.fillStyle = dark ? 'rgba(22, 13, 8, 0.55)' : 'rgba(86, 62, 44, 0.45)';
    ctx.fillRect(x, y, bw, bh);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNeedleFoliageTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#143326';
  ctx.fillRect(0, 0, size, size);

  // Layered directional evergreen needles + subtle frost tips
  for (let i = 0; i < 2400; i++) {
    const x = hash2(i, 1.1) * size;
    const y = hash2(i, 2.2) * size;
    const len = 6 + hash2(i, 3.3) * 10;
    const ang = (hash2(i, 4.4) - 0.5) * 1.1 + Math.PI * 0.5;
    const shade = hash2(i, 5.5);
    if (shade > 0.86) {
      ctx.strokeStyle = 'rgba(210, 232, 245, 0.42)'; // delicate frost on outer needles
    } else if (shade > 0.45) {
      ctx.strokeStyle = 'rgba(34, 86, 62, 0.78)';
    } else {
      ctx.strokeStyle = 'rgba(13, 42, 30, 0.85)';
    }
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGraniteTextures() {
  const size = 256;
  const hData = new Float32Array(size * size);
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size; colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d');
  const cImg = cCtx.createImageData(size, size);

  const normCanvas = document.createElement('canvas');
  normCanvas.width = size; normCanvas.height = size;
  const nCtx = normCanvas.getContext('2d');
  const nImg = nCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const strata =
        Math.sin(v * 5 + Math.sin(u * 2) * 1.3) * 0.3 +
        Math.cos(u * 4 - v * 3) * 0.22 +
        (hash2(x * 1.3, y * 1.7) - 0.5) * 0.35;
      const crack = Math.abs(Math.sin(u * 3 + v * 2 + Math.sin(v * 4) * 0.6));
      const h = 0.5 + strata * 0.45 - (crack < 0.08 ? 0.35 : 0);
      hData[y * size + x] = h;

      const base = Math.max(36, Math.min(138, Math.round(74 + (h - 0.5) * 85)));
      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.round(base * 0.92);
      cImg.data[idx + 1] = Math.round(base * 0.98);
      cImg.data[idx + 2] = Math.round(base * 1.08);
      cImg.data[idx + 3] = 255;
    }
  }

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (hData[y * size + xm] - hData[y * size + xp]) * 3.8;
      const dy = (hData[ym * size + x] - hData[yp * size + x]) * 3.8;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const idx = (y * size + x) * 4;
      nImg.data[idx] = Math.round((dx * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);

  const map = new THREE.CanvasTexture(colCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  return { map, normalMap };
}

function createCorduroyTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#eff6ff';
  ctx.fillRect(0, 0, size, size);

  // Groomed ski-resort snowcat corduroy grooves running along the kicker
  for (let x = 0; x < size; x += 6) {
    ctx.fillStyle = 'rgba(162, 194, 224, 0.32)';
    ctx.fillRect(x, 0, 2, size);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(x + 2, 0, 2, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTimberTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#5c3c28';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 24) {
    ctx.fillStyle = y % 48 === 0 ? 'rgba(112, 76, 49, 0.35)' : 'rgba(72, 46, 29, 0.35)';
    ctx.fillRect(0, y, size, 22);
    ctx.fillStyle = 'rgba(26, 15, 9, 0.72)';
    ctx.fillRect(0, y + 22, size, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Sculpt organic scalloped drooping spruce bough tier (way more realistic than plain cones!)
function createSpruceBoughGeometry(radius, height, lobes, seed) {
  const geo = new THREE.ConeGeometry(radius, height, 18, 4, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.05) {
      const ang = Math.atan2(z, x);
      const hNorm = (y + height * 0.5) / height; // 0 at bottom rim -> 1 at tip
      const droop = (1 - hNorm) * (1 - hNorm);
      // Organic radiating spruce branches + irregular jitter
      const branchWave = 1 + Math.sin(ang * lobes + seed) * 0.19 * droop + Math.cos(ang * (lobes * 2 - 1) - seed) * 0.08 * droop;
      const tipDroopY = -Math.pow(r / radius, 1.5) * 0.42 * droop;
      x *= branchWave;
      z *= branchWave;
      y += tipDroopY;
      pos.setXYZ(i, x, y, z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// Sculpt natural snow pillow draped atop a spruce bough tier
function createSnowBoughGeometry(radius, height, lobes, seed) {
  const geo = new THREE.ConeGeometry(radius * 0.94, height * 0.62, 18, 3, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.05) {
      const ang = Math.atan2(z, x);
      const hNorm = (y + height * 0.31) / (height * 0.62);
      const droop = (1 - hNorm);
      const wave = 1 + Math.sin(ang * lobes + seed) * 0.18 * droop;
      x *= wave;
      z *= wave;
      y -= Math.pow(r / radius, 1.4) * 0.28 * droop;
      pos.setXYZ(i, x, y, z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// Sculpt realistic fractured alpine granite boulder with vertex-blended snow cap on upward faces
function createBoulderGeometry(seed) {
  const geo = new THREE.IcosahedronGeometry(1.0, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n1 = Math.sin(vx * 3.1 + seed) * Math.cos(vy * 2.7 - seed * 0.7) * Math.sin(vz * 3.5 + seed * 1.3);
    const n2 = Math.cos(vx * 6.3 - vz * 5.2 + seed) * 0.35;
    const crag = 0.88 + n1 * 0.24 + n2 * 0.12;
    // Flatten underside slightly so boulder anchors into the snow naturally
    const ySquash = vy < -0.25 ? vy * 0.65 : vy;
    pos.setXYZ(i, vx * crag, ySquash * crag, vz * crag);
  }
  geo.computeVertexNormals();

  const norm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const rockTint = new THREE.Color('#7d8794');
  const snowTint = new THREE.Color('#f6fbff');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const ny = norm.getY(i);
    const snowMask = Math.max(0, Math.min(1, (ny - 0.42) * 3.2));
    tmp.copy(rockTint).lerp(snowTint, snowMask);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

export class AlpineWorld {
  constructor(scene) {
    this.scene = scene;
    this.chunkObjects = new Map();
    this.ramps = [];
    this.obstacles = [];
    this.gates = [];
    this.animatedFlags = [];

    this.initSharedAssets();
    this.initParticles();
    this.initTrailRibbon();
    this.initFallingSnow();
  }

  initSharedAssets() {
    const barkTex = createBarkTexture();
    const needleTex = createNeedleFoliageTexture();
    const granite = createGraniteTextures();
    const corduroyTex = createCorduroyTexture();
    const timberTex = createTimberTexture();

    this.matTrunk = new THREE.MeshStandardMaterial({
      map: barkTex,
      roughness: 0.94,
      metalness: 0.02
    });
    this.matSpruce = new THREE.MeshStandardMaterial({
      map: needleTex,
      color: '#d8efe4',
      roughness: 0.86,
      metalness: 0.02
    });
    this.matSnowPillow = new THREE.MeshStandardMaterial({
      color: '#f4f9ff',
      roughness: 0.62,
      metalness: 0.03,
      envMapIntensity: 0.85
    });
    this.matBoulder = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: granite.map,
      normalMap: granite.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.84,
      metalness: 0.06
    });
    this.matRampSnow = new THREE.MeshStandardMaterial({
      map: corduroyTex,
      color: '#f7fbff',
      roughness: 0.56,
      metalness: 0.04,
      envMapIntensity: 0.9
    });
    this.matFlagOrange = new THREE.MeshStandardMaterial({
      color: '#ff4b1a',
      emissive: '#ff3800',
      emissiveIntensity: 0.28,
      roughness: 0.55,
      side: THREE.DoubleSide
    });
    this.matFlagCyan = new THREE.MeshStandardMaterial({
      color: '#0ea5e9',
      emissive: '#0284c7',
      emissiveIntensity: 0.32,
      roughness: 0.55,
      side: THREE.DoubleSide
    });
    this.matPole = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.25,
      metalness: 0.45
    });
    this.matPoleBase = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.5,
      metalness: 0.35
    });
    this.matGateBeam = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.matWood = new THREE.MeshStandardMaterial({
      map: timberTex,
      roughness: 0.88
    });
    this.matStone = new THREE.MeshStandardMaterial({
      map: granite.map,
      normalMap: granite.normalMap,
      roughness: 0.9
    });
    this.matWindowGlow = new THREE.MeshStandardMaterial({
      color: '#ffe29c',
      emissive: '#ffae38',
      emissiveIntensity: 2.2,
      roughness: 0.2
    });
    this.matSteel = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.38,
      metalness: 0.78
    });

    // Pre-build 3 organic multi-tier spruce tree templates (geometry shared cleanly!)
    this.geoTrunk = new THREE.CylinderGeometry(0.16, 0.38, 3.2, 8);
    this.spruceTiers = [
      { r: 2.35, h: 2.6, y: 2.6, snowY: 3.18, lobes: 7 },
      { r: 2.0, h: 2.4, y: 4.15, snowY: 4.68, lobes: 7 },
      { r: 1.62, h: 2.25, y: 5.55, snowY: 6.02, lobes: 6 },
      { r: 1.22, h: 2.0, y: 6.85, snowY: 7.25, lobes: 6 },
      { r: 0.82, h: 1.7, y: 8.0, snowY: 8.32, lobes: 5 }
    ];
    this.spruceTemplates = [0, 1, 2].map((v) =>
      this.spruceTiers.map((t, idx) => ({
        bough: createSpruceBoughGeometry(t.r, t.h, t.lobes, v * 2.1 + idx * 1.4),
        snow: createSnowBoughGeometry(t.r, t.h, t.lobes, v * 2.1 + idx * 1.4),
        y: t.y,
        snowY: t.snowY
      }))
    );

    // Pre-build 3 realistic granite boulder variations
    this.boulderGeos = [
      createBoulderGeometry(1.2),
      createBoulderGeometry(4.7),
      createBoulderGeometry(9.3)
    ];

    this.geoPole = new THREE.CylinderGeometry(0.065, 0.075, 4.4, 10);
    this.geoPoleBase = new THREE.CylinderGeometry(0.14, 0.16, 0.35, 10);
    this.geoFlag = new THREE.PlaneGeometry(1.18, 0.68, 4, 2);
  }

  createPineTree(scale = 1, variant = 0) {
    const g = new THREE.Group();
    const tpl = this.spruceTemplates[variant % this.spruceTemplates.length];

    const trunk = new THREE.Mesh(this.geoTrunk, this.matTrunk);
    trunk.position.y = 1.45;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    for (let i = 0; i < tpl.length; i++) {
      const layer = tpl[i];
      const bough = new THREE.Mesh(layer.bough, this.matSpruce);
      bough.position.y = layer.y;
      bough.rotation.y = i * 0.72;
      bough.castShadow = true;
      bough.receiveShadow = true;
      g.add(bough);

      const snow = new THREE.Mesh(layer.snow, this.matSnowPillow);
      snow.position.y = layer.snowY;
      snow.rotation.y = i * 0.72;
      snow.receiveShadow = true;
      g.add(snow);
    }

    g.scale.setScalar(scale);
    return g;
  }

  createBoulder(scaleX, scaleY, scaleZ, rotY, variant = 0) {
    const geo = this.boulderGeos[variant % this.boulderGeos.length];
    const rock = new THREE.Mesh(geo, this.matBoulder);
    rock.scale.set(scaleX, scaleY, scaleZ);
    rock.rotation.set(0.08, rotY, 0.06);
    rock.position.y = scaleY * 0.45;
    rock.castShadow = true;
    rock.receiveShadow = true;
    return rock;
  }

  createJumpRamp(x, z, width, length, height) {
    const segX = 12;
    const segZ = 16;
    const geo = new THREE.PlaneGeometry(width, length, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = x + lx;
      const wz = z + lz;
      const baseH = getTerrainHeight(wx, wz);

      const u = (length * 0.5 - lz) / length;
      const edgeTaper = 1 - Math.pow(Math.abs(lx) / (width * 0.5), 3.4);

      let rampLift;
      if (u < 0.88) {
        const t = u / 0.88;
        rampLift = height * (t * t * 0.82 + t * 0.18);
      } else {
        const t = (u - 0.88) / 0.12;
        rampLift = height * (1 - t * t);
      }
      pos.setXYZ(i, wx, baseH + rampLift * Math.max(0, edgeTaper) + 0.05, wz);
    }
    geo.computeVertexNormals();

    const g = new THREE.Group();
    const rampMesh = new THREE.Mesh(geo, this.matRampSnow);
    rampMesh.receiveShadow = true;
    rampMesh.castShadow = true;
    g.add(rampMesh);

    const lipZ = z - length * 0.38;
    for (const side of [-1, 1]) {
      const px = x + side * (width * 0.52);
      const py = getTerrainHeight(px, lipZ);

      const base = new THREE.Mesh(this.geoPoleBase, this.matPoleBase);
      base.position.set(px, py + 0.15, lipZ);
      g.add(base);

      const pole = new THREE.Mesh(this.geoPole, this.matPole);
      pole.position.set(px, py + 2.15, lipZ);
      pole.castShadow = true;
      g.add(pole);

      const flag = new THREE.Mesh(this.geoFlag, this.matFlagOrange);
      flag.position.set(px - side * 0.58, py + 3.85, lipZ);
      flag.castShadow = true;
      g.add(flag);
      this.animatedFlags.push({ mesh: flag, phase: px * 0.3 + lipZ * 0.1 });
    }

    // Crisp alpine safety paint strip along kicker takeoff lip
    const lipBarGeo = new THREE.BoxGeometry(width * 0.84, 0.11, 0.48);
    const lipBar = new THREE.Mesh(lipBarGeo, this.matFlagOrange);
    const lipY = getTerrainHeight(x, lipZ) + height * 0.96;
    lipBar.position.set(x, lipY, lipZ);
    g.add(lipBar);

    return g;
  }

  createSlalomGate(x, z, width) {
    const g = new THREE.Group();
    const halfW = width * 0.5;
    const leftY = getTerrainHeight(x - halfW, z);
    const rightY = getTerrainHeight(x + halfW, z);
    const midY = getTerrainHeight(x, z);

    for (const side of [-1, 1]) {
      const px = x + side * halfW;
      const py = side < 0 ? leftY : rightY;

      const base = new THREE.Mesh(this.geoPoleBase, this.matPoleBase);
      base.position.set(px, py + 0.18, z);
      g.add(base);

      const pole = new THREE.Mesh(this.geoPole, this.matPole);
      pole.scale.set(1.15, 1.38, 1.15);
      pole.position.set(px, py + 2.9, z);
      pole.castShadow = true;
      g.add(pole);

      const flag = new THREE.Mesh(this.geoFlag, side < 0 ? this.matFlagCyan : this.matFlagOrange);
      flag.scale.set(1.3, 1.25, 1);
      flag.position.set(px - side * 0.74, py + 5.15, z);
      flag.castShadow = true;
      g.add(flag);
      this.animatedFlags.push({ mesh: flag, phase: px * 0.25 + z * 0.15 });
    }

    const beamGeo = new THREE.PlaneGeometry(width, 0.72);
    const beam = new THREE.Mesh(beamGeo, this.matGateBeam.clone());
    beam.position.set(x, midY + 4.85, z);
    g.add(beam);

    g.userData.beam = beam;
    return g;
  }

  createChalet(x, z, rotY) {
    const g = new THREE.Group();
    const y = getTerrainHeight(x, z);

    // Stone foundation
    const found = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.6, 6.4), this.matStone);
    found.position.y = 0.6;
    found.castShadow = true;
    found.receiveShadow = true;
    g.add(found);

    // Timber chalet walls
    const body = new THREE.Mesh(new THREE.BoxGeometry(7.6, 3.8, 5.8), this.matWood);
    body.position.y = 3.2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Overhanging alpine gable roof blanketed in thick snow
    const roofTimber = new THREE.Mesh(new THREE.ConeGeometry(6.3, 3.2, 4), this.matWood);
    roofTimber.rotation.y = Math.PI / 4;
    roofTimber.position.y = 6.5;
    roofTimber.castShadow = true;
    g.add(roofTimber);

    const roofSnow = new THREE.Mesh(new THREE.ConeGeometry(6.45, 3.15, 4), this.matSnowPillow);
    roofSnow.rotation.y = Math.PI / 4;
    roofSnow.position.y = 6.72;
    roofSnow.castShadow = true;
    roofSnow.receiveShadow = true;
    g.add(roofSnow);

    // Stone chimney
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.8, 0.95), this.matStone);
    chimney.position.set(1.9, 6.9, -0.8);
    chimney.castShadow = true;
    g.add(chimney);

    // Warm glowing cabin windows (triggers subtle warm bloom!)
    for (const wx of [-1.85, 0, 1.85]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.15), this.matWindowGlow);
      win.position.set(wx, 3.25, 2.93);
      g.add(win);
    }

    g.position.set(x, y - 0.8, z);
    g.rotation.y = rotY;
    return g;
  }

  createLiftTower(x, z) {
    const g = new THREE.Group();
    const y = getTerrainHeight(x, z);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 13.5, 10), this.matSteel);
    mast.position.y = 6.5;
    mast.castShadow = true;
    g.add(mast);

    const cross = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.45, 0.48), this.matSteel);
    cross.position.y = 12.6;
    cross.castShadow = true;
    g.add(cross);

    for (const sx of [-2.4, 2.4]) {
      const sheave = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.16, 12), this.matSteel);
      sheave.rotation.z = Math.PI / 2;
      sheave.position.set(sx, 12.3, 0);
      g.add(sheave);
    }

    g.position.set(x, y - 0.5, z);
    return g;
  }

  onChunkRecycled(newChunkIndex, oldChunkIndex) {
    if (this.chunkObjects.has(oldChunkIndex)) {
      const old = this.chunkObjects.get(oldChunkIndex);
      this.scene.remove(old.group);
      this.chunkObjects.delete(oldChunkIndex);
    }

    this.populateChunk(newChunkIndex);
    this.rebuildFlatLists();
  }

  populateChunk(chunkIndex) {
    const group = new THREE.Group();
    const obstacles = [];
    const ramps = [];
    const gates = [];

    const zStart = -(chunkIndex - 1) * CHUNK_LENGTH;
    const rng = mulberry32(chunkIndex * 7919 + 1337);

    // 1. Lush organic alpine spruce forest dynamically hugging narrow chutes & wide bowl rims!
    const edgeTreeCount = 20;
    for (let i = 0; i < edgeTreeCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const wz = zStart - rng() * CHUNK_LENGTH;
      const cx = getCenterX(wz);
      const halfW = getValleyHalfWidth(wz);
      const offset = halfW + 2.5 + rng() * 24;
      const wx = cx + side * offset;
      const wy = getTerrainHeight(wx, wz);

      const scale = 0.95 + rng() * 1.15;
      const tree = this.createPineTree(scale, i);
      tree.position.set(wx, wy - 0.45, wz);
      tree.rotation.set((rng() - 0.5) * 0.08, rng() * Math.PI * 2, (rng() - 0.5) * 0.08);
      group.add(tree);

      if (offset < halfW + 10) {
        obstacles.push({
          type: 'tree',
          x: wx,
          z: wz,
          y: wy,
          radius: 1.05 * scale,
          nearMissed: false
        });
      }
    }

    // Scenic alpine chalets & ski-lift pylons along dynamic high canyon ridges
    if (chunkIndex >= 2 && chunkIndex % 5 === 0) {
      const side = chunkIndex % 10 === 0 ? -1 : 1;
      const wz = zStart - CHUNK_LENGTH * 0.5;
      const cx = getCenterX(wz);
      const halfW = getValleyHalfWidth(wz);
      const chalet = this.createChalet(cx + side * (halfW + 14), wz, side < 0 ? 0.65 : -0.65);
      group.add(chalet);
    } else if (chunkIndex >= 1 && chunkIndex % 3 === 0) {
      const wz = zStart - CHUNK_LENGTH * 0.5;
      const cx = getCenterX(wz);
      const halfW = getValleyHalfWidth(wz);
      const lift = this.createLiftTower(cx + halfW + 11, wz);
      group.add(lift);
    }

    if (chunkIndex <= 0) {
      if (chunkIndex === 0) {
        const cx = getCenterX(-14);
        const startGate = this.createSlalomGate(cx, -14, 12);
        group.add(startGate);
        gates.push({ x: cx, z: -14, width: 12, passed: false, group: startGate });
      }
      this.scene.add(group);
      this.chunkObjects.set(chunkIndex, { group, obstacles, ramps, gates });
      return;
    }

    const dist = chunkIndex * CHUNK_LENGTH;
    const difficulty = Math.min(1, dist / 1800);
    const midZ = zStart - CHUNK_LENGTH * 0.5;
    const midHalfW = getValleyHalfWidth(midZ);
    const midSpine = getSpineIntensity(midZ);

    // Safe carving corridor automatically threads one side of twin-ridge spines & stays inside narrow chutes!
    const safeOffset = midSpine > 0.35
      ? (chunkIndex % 2 === 0 ? 1 : -1) * Math.min(11, midHalfW * 0.45)
      : Math.sin(chunkIndex * 1.45) * Math.min(11, midHalfW * 0.44);

    // 2. Groomed Snow Kicker Jump Ramp (starts at chunk 2 so opening drop has clean powder carving first!)
    let rampZone = null;
    if (chunkIndex >= 2 && (chunkIndex % 2 === 1 || rng() < 0.35)) {
      const wz = zStart - (16 + rng() * 18);
      const cx = getCenterX(wz);
      const hw = getValleyHalfWidth(wz);
      const rx = cx + Math.max(-hw + 6, Math.min(hw - 6, safeOffset * 0.65 + (rng() - 0.5) * 10));
      const rWidth = 7.2 + rng() * 2.0;
      const rLength = 12.5 + rng() * 2.5;
      const rHeight = 2.6 + difficulty * 0.9 + rng() * 0.7;

      const rampMesh = this.createJumpRamp(rx, wz, rWidth, rLength, rHeight);
      group.add(rampMesh);

      const rampData = { x: rx, z: wz, width: rWidth, length: rLength, height: rHeight };
      ramps.push(rampData);
      rampZone = rampData;
    }

    // 3. World Cup Slalom Speed Gate
    if (chunkIndex >= 2 && chunkIndex % 2 === 0) {
      const wz = zStart - (20 + rng() * 14);
      const cx = getCenterX(wz);
      const hw = getValleyHalfWidth(wz);
      const gx = cx + Math.max(-hw + 7, Math.min(hw - 7, safeOffset * 0.8 + (rng() - 0.5) * 8));
      const gWidth = Math.min(hw * 0.95, 11.2 - difficulty * 1.4);
      const gateMesh = this.createSlalomGate(gx, wz, gWidth);
      group.add(gateMesh);
      gates.push({ x: gx, z: wz, width: gWidth, passed: false, group: gateMesh });
    }

    // 4. Mid-slope obstacles scaled naturally to dynamic valley width (clearer in tight chutes, richer in wide bowls!)
    const widthScale = Math.max(0.45, midHalfW / 24);
    const obstacleCount = Math.floor((3 + difficulty * 5 + rng() * 2.5) * widthScale);
    for (let i = 0; i < obstacleCount; i++) {
      const wz = zStart - (3 + rng() * (CHUNK_LENGTH - 6));
      const cx = getCenterX(wz);
      const hw = getValleyHalfWidth(wz);
      const ox = cx + (rng() - 0.5) * (hw * 1.85);

      if (rampZone) {
        const dxR = Math.abs(ox - rampZone.x);
        const dzR = wz - rampZone.z;
        if (dxR < rampZone.width * 0.9 + 4 && dzR < 16 && dzR > -38) continue;
      }

      let nearGate = false;
      for (const gt of gates) {
        if (Math.abs(ox - gt.x) < gt.width * 0.72 + 3.5 && Math.abs(wz - gt.z) < 12) {
          nearGate = true;
          break;
        }
      }
      if (nearGate) continue;

      // Generous wide clear carving ribbon so beginners always have clean sightlines
      if (Math.abs(ox - (cx + safeOffset)) < 6.8) continue;

      let overlaps = false;
      for (const ob of obstacles) {
        const ddx = ox - ob.x;
        const ddz = wz - ob.z;
        if (ddx * ddx + ddz * ddz < 30) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      const wy = getTerrainHeight(ox, wz);
      const isBoulder = rng() < 0.34 + difficulty * 0.14;

      if (isBoulder) {
        const sx = 1.55 + rng() * 1.45;
        const sy = 1.1 + rng() * 1.1;
        const sz = 1.55 + rng() * 1.45;
        const boulder = this.createBoulder(sx, sy, sz, rng() * Math.PI * 2, i);
        boulder.position.set(ox, wy - 0.3, wz);
        group.add(boulder);

        obstacles.push({
          type: 'rock',
          x: ox,
          z: wz,
          y: wy,
          radius: Math.max(sx, sz) * 0.8,
          nearMissed: false
        });
      } else {
        const scale = 0.85 + rng() * 0.65;
        const tree = this.createPineTree(scale, i);
        tree.position.set(ox, wy - 0.35, wz);
        tree.rotation.set((rng() - 0.5) * 0.06, rng() * Math.PI * 2, (rng() - 0.5) * 0.06);
        group.add(tree);

        obstacles.push({
          type: 'tree',
          x: ox,
          z: wz,
          y: wy,
          radius: 1.0 * scale,
          nearMissed: false
        });
      }
    }

    this.scene.add(group);
    this.chunkObjects.set(chunkIndex, { group, obstacles, ramps, gates });
  }

  rebuildFlatLists() {
    this.ramps = [];
    this.obstacles = [];
    this.gates = [];
    for (const data of this.chunkObjects.values()) {
      for (const r of data.ramps) this.ramps.push(r);
      for (const o of data.obstacles) this.obstacles.push(o);
      for (const g of data.gates) this.gates.push(g);
    }
    // Keep animated flags pruned to currently mounted meshes
    this.animatedFlags = this.animatedFlags.filter((f) => {
      let cur = f.mesh;
      while (cur.parent) cur = cur.parent;
      return cur === this.scene;
    });
  }

  updateAmbientWorld(elapsedTime) {
    // Gentle alpine wind fluttering on course & ramp flags
    for (let i = 0; i < this.animatedFlags.length; i++) {
      const f = this.animatedFlags[i];
      f.mesh.rotation.y = Math.sin(elapsedTime * 6.5 + f.phase) * 0.22;
    }
  }

  getRampLiftAt(x, z) {
    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      const lx = x - r.x;
      const lz = z - r.z;
      if (Math.abs(lx) <= r.width * 0.5 && Math.abs(lz) <= r.length * 0.5) {
        const u = (r.length * 0.5 - lz) / r.length;
        if (u >= 0 && u <= 0.92) {
          const t = Math.min(1, u / 0.88);
          const edgeTaper = 1 - Math.pow(Math.abs(lx) / (r.width * 0.5), 3.4);
          const lift = r.height * (t * t * 0.82 + t * 0.18) * Math.max(0, edgeTaper);
          const launchSlope = (r.height / (r.length * 0.88)) * (1.64 * t + 0.18) * Math.max(0, edgeTaper);
          return { lift, launchSlope, onLip: u > 0.72, ramp: r };
        }
      }
    }
    return null;
  }

  // ---- Billowing Volumetric-Style Powder Snow Spray Shader Particles ----
  initParticles() {
    this.maxParticles = 460;
    this.particlePositions = new Float32Array(this.maxParticles * 3);
    this.particleSizes = new Float32Array(this.maxParticles);
    this.particleAlphas = new Float32Array(this.maxParticles);
    this.particles = [];
    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -9999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.65,
        baseSize: 1.0
      });
      this.particlePositions[i * 3 + 1] = -9999;
      this.particleSizes[i] = 0;
      this.particleAlphas[i] = 0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.particleSizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.particleAlphas, 1));

    // Soft organic powder cloud puff texture
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(48, 48, 4, 48, 48, 46);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    grad.addColorStop(0.38, 'rgba(238, 248, 255, 0.72)');
    grad.addColorStop(0.72, 'rgba(205, 230, 250, 0.25)');
    grad.addColorStop(1, 'rgba(195, 225, 248, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 96, 96);
    this.snowPuffTex = new THREE.CanvasTexture(canvas);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uMap: { value: this.snowPuffTex },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
      },
      vertexShader: `
        attribute float aSize;
        attribute float aAlpha;
        varying float vAlpha;
        uniform float uPixelRatio;
        void main() {
          vAlpha = aAlpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (260.0 / max(1.0, -mvPosition.z));
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a * vAlpha < 0.01) discard;
          gl_FragColor = vec4(tex.rgb, tex.a * vAlpha);
        }
      `
    });

    this.sprayPoints = new THREE.Points(geo, mat);
    this.sprayPoints.frustumCulled = false;
    this.scene.add(this.sprayPoints);
    this.particleCursor = 0;
  }

  emitSpray(x, y, z, vx, vy, vz, count = 5, spread = 1.6) {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.maxParticles;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.55;
      p.y = y + 0.14 + Math.random() * 0.26;
      p.z = z + (Math.random() - 0.5) * 0.55;
      p.vx = vx + (Math.random() - 0.5) * spread * 2.1;
      p.vy = vy + 1.3 + Math.random() * spread * 2.1;
      p.vz = vz + (Math.random() - 0.5) * spread * 1.4;
      p.life = 0;
      p.maxLife = 0.42 + Math.random() * 0.52;
      p.baseSize = 0.75 + Math.random() * 1.05;
    }
  }

  updateParticles(dt) {
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.particlePositions[i * 3 + 1] = -99999;
        this.particleAlphas[i] = 0;
        continue;
      }
      const t = p.life / p.maxLife;
      p.vy -= 11.0 * dt;
      p.vx *= 1 - 2.2 * dt;
      p.vz *= 1 - 1.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      this.particlePositions[i * 3] = p.x;
      this.particlePositions[i * 3 + 1] = p.y;
      this.particlePositions[i * 3 + 2] = p.z;
      // Powder puff expands smoothly as it billows and fades out naturally!
      this.particleSizes[i] = p.baseSize * (0.65 + t * 1.65);
      this.particleAlphas[i] = Math.sin(Math.min(1, t * 4) * Math.PI * 0.5) * (1 - t) * 0.78;
    }
    this.sprayPoints.geometry.attributes.position.needsUpdate = true;
    this.sprayPoints.geometry.attributes.aSize.needsUpdate = true;
    this.sprayPoints.geometry.attributes.aAlpha.needsUpdate = true;
  }

  // ---- Realistic Shaded Recessed Powder Carve Track ----
  initTrailRibbon() {
    this.maxTrailPts = 140;
    this.trailPoints = [];
    // 3 vertices per slice: left sunlit rim, center shadowed groove, right sunlit rim
    const positions = new Float32Array(this.maxTrailPts * 3 * 3);
    const colors = new Float32Array(this.maxTrailPts * 3 * 3);
    const indices = [];

    const rimCol = new THREE.Color('#eef6ff');
    const grooveCol = new THREE.Color('#8cb5db');
    for (let i = 0; i < this.maxTrailPts; i++) {
      const b = i * 9;
      colors[b] = rimCol.r; colors[b + 1] = rimCol.g; colors[b + 2] = rimCol.b;
      colors[b + 3] = grooveCol.r; colors[b + 4] = grooveCol.g; colors[b + 5] = grooveCol.b;
      colors[b + 6] = rimCol.r; colors[b + 7] = rimCol.g; colors[b + 8] = rimCol.b;
    }

    for (let i = 0; i < this.maxTrailPts - 1; i++) {
      const a0 = i * 3, a1 = a0 + 1, a2 = a0 + 2;
      const b0 = a0 + 3, b1 = a1 + 3, b2 = a2 + 3;
      indices.push(a0, a1, b0, a1, b1, b0);
      indices.push(a1, a2, b1, a2, b2, b1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.setDrawRange(0, 0);

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.trailMesh = new THREE.Mesh(geo, mat);
    this.trailMesh.frustumCulled = false;
    this.scene.add(this.trailMesh);
    this.lastTrailPos = new THREE.Vector3(0, 0, 999);
  }

  resetTrail() {
    this.trailPoints = [];
    this.trailMesh.geometry.setDrawRange(0, 0);
    this.lastTrailPos.set(0, 0, 999);
  }

  addTrailPoint(x, y, z, grounded, boardWidth = 0.44) {
    if (!grounded) {
      if (this.trailPoints.length > 0 && !this.trailPoints[this.trailPoints.length - 1].gap) {
        this.trailPoints.push({ gap: true });
      }
      return;
    }

    const dx = x - this.lastTrailPos.x;
    const dz = z - this.lastTrailPos.z;
    if (dx * dx + dz * dz < 0.55) return;

    this.lastTrailPos.set(x, y, z);
    const n = getTerrainNormal(x, z);
    this.trailPoints.push({
      gap: false,
      x,
      y: y + 0.08,
      z,
      nx: n.x,
      ny: n.y,
      nz: n.z,
      w: boardWidth
    });

    if (this.trailPoints.length > this.maxTrailPts) {
      this.trailPoints.shift();
    }

    const posAttr = this.trailMesh.geometry.attributes.position;
    let sliceCount = 0;
    for (let i = 0; i < this.trailPoints.length; i++) {
      const pt = this.trailPoints[i];
      const base = i * 3;
      if (pt.gap) {
        const prev = i > 0 ? this.trailPoints[i - 1] : null;
        const px = prev && !prev.gap ? prev.x : x;
        const py = prev && !prev.gap ? prev.y : y;
        const pz = prev && !prev.gap ? prev.z : z;
        posAttr.setXYZ(base, px, py - 2.5, pz);
        posAttr.setXYZ(base + 1, px, py - 2.5, pz);
        posAttr.setXYZ(base + 2, px, py - 2.5, pz);
      } else {
        const hw = pt.w;
        const hL = getTerrainHeight(pt.x - hw, pt.z) + 0.09;
        const hR = getTerrainHeight(pt.x + hw, pt.z) + 0.09;
        posAttr.setXYZ(base, pt.x - hw, hL, pt.z);
        posAttr.setXYZ(base + 1, pt.x, pt.y + 0.02, pt.z);
        posAttr.setXYZ(base + 2, pt.x + hw, hR, pt.z);
      }
      sliceCount = i;
    }
    posAttr.needsUpdate = true;
    this.trailMesh.geometry.setDrawRange(0, Math.max(0, (sliceCount - 1) * 12));
  }

  // ---- Ambient Drifting Alpine Snowflakes ----
  initFallingSnow() {
    this.snowCount = 850;
    this.snowPos = new Float32Array(this.snowCount * 3);
    this.snowVel = new Float32Array(this.snowCount * 3);
    for (let i = 0; i < this.snowCount; i++) {
      this.snowPos[i * 3] = (Math.random() - 0.5) * 95;
      this.snowPos[i * 3 + 1] = Math.random() * 45;
      this.snowPos[i * 3 + 2] = (Math.random() - 0.5) * 95;
      this.snowVel[i * 3] = -2.0 - Math.random() * 2.8;
      this.snowVel[i * 3 + 1] = -3.8 - Math.random() * 3.8;
      this.snowVel[i * 3 + 2] = (Math.random() - 0.5) * 2.2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.36,
      map: this.snowPuffTex,
      transparent: true,
      opacity: 0.68,
      depthWrite: false
    });
    this.snowField = new THREE.Points(geo, mat);
    this.snowField.frustumCulled = false;
    this.scene.add(this.snowField);
  }

  updateFallingSnow(dt, centerPos) {
    const halfBox = 48;
    const heightBox = 38;
    for (let i = 0; i < this.snowCount; i++) {
      let x = this.snowPos[i * 3] + this.snowVel[i * 3] * dt;
      let y = this.snowPos[i * 3 + 1] + this.snowVel[i * 3 + 1] * dt;
      let z = this.snowPos[i * 3 + 2] + this.snowVel[i * 3 + 2] * dt;

      while (x < centerPos.x - halfBox) x += halfBox * 2;
      while (x > centerPos.x + halfBox) x -= halfBox * 2;
      while (y < centerPos.y - 12) y += heightBox;
      while (y > centerPos.y + heightBox - 12) y -= heightBox;
      while (z < centerPos.z - halfBox) z += halfBox * 2;
      while (z > centerPos.z + halfBox) z -= halfBox * 2;

      this.snowPos[i * 3] = x;
      this.snowPos[i * 3 + 1] = y;
      this.snowPos[i * 3 + 2] = z;
    }
    this.snowField.geometry.attributes.position.needsUpdate = true;
  }

  resetAllChunks() {
    for (const data of this.chunkObjects.values()) {
      this.scene.remove(data.group);
    }
    this.chunkObjects.clear();
    this.ramps = [];
    this.obstacles = [];
    this.gates = [];
    this.animatedFlags = [];
    this.resetTrail();
  }
}
