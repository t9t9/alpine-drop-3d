import * as THREE from 'three';

export const CHUNK_LENGTH = 50;
export const CHUNK_WIDTH = 210;
export const CHUNK_SEGMENTS_X = 100;
export const CHUNK_SEGMENTS_Z = 36;
export const NUM_CHUNKS = 15;

function smoothRamp(d, start, width) {
  if (d <= start) return 0;
  if (d >= start + width) return (d - start) - 0.5 * width;
  const x = d - start;
  return (0.5 * x * x) / width;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Dramatic sweeping alpine S-curves & hairpin valley bends
export function getCenterX(z) {
  const dist = Math.max(0, -z);
  const bendScale = smoothstep(10, 140, dist); // smooth straight launch out of summit gate
  return (
    (Math.sin(z * 0.0058) * 28 +
      Math.sin(z * 0.0023 + 1.05) * 20 +
      Math.cos(z * 0.0115 - 0.6) * 8.5) *
    bendScale
  );
}

// First derivative d(centerX)/dz for banking outer canyon turns & aligning course
export function getCenterSlopeX(z) {
  const eps = 1.0;
  return (getCenterX(z + eps) - getCenterX(z - eps)) / (2 * eps);
}

// Curvature d2(centerX)/dz2 for natural Super-G banked turns!
export function getCenterCurvature(z) {
  const eps = 4.0;
  return (getCenterX(z + eps) - 2 * getCenterX(z) + getCenterX(z - eps)) / (eps * eps);
}

// Dynamic breathing valley half-width: alternates between tight glacial chutes (14m) & wide open powder bowls (33m)!
export function getValleyHalfWidth(z) {
  const dist = Math.max(0, -z);
  if (dist < 60) return 24;
  // Smooth organic alternation between dramatic narrow chutes and expansive bowls
  const wave =
    Math.sin(dist * 0.0105 - 0.5) * 0.65 +
    Math.cos(dist * 0.0047 + 0.9) * 0.35; // roughly [-1, 1]
  // Maps [-1, 1] -> [14.5m tight chute, 33m wide alpine bowl]
  return 23.5 + wave * 9.2;
}

// Returns intensity [0..1] of sculpted central snow spine dividing wide bowls into twin half-pipe lines
export function getSpineIntensity(z) {
  const dist = Math.max(0, -z);
  if (dist < 140) return 0;
  const widthFactor = smoothstep(23.5, 29.5, getValleyHalfWidth(z));
  const spineWave = smoothstep(0.15, 0.72, Math.sin(dist * 0.0145 + 1.4));
  return widthFactor * spineWave;
}

// Returns current dynamic alpine landform archetype for HUD callouts & atmosphere
export function getTerrainFeature(z) {
  const dist = Math.max(0, -z);
  if (dist < 75) return null;
  const halfW = getValleyHalfWidth(z);
  const spine = getSpineIntensity(z);

  // Check if approaching/on a steep cornice plunge (periodic every ~185m)
  const dropPhase = (dist - 125) % 185;
  if (dist > 110 && dropPhase >= 0 && dropPhase < 36) {
    return { id: 'cliff-drop', title: '절벽 급강하!', sub: '40°+ 급경사 낙하 구간' };
  }
  if (halfW < 17.5) {
    return { id: 'chute', title: '빙하 협곡', sub: '좁은 암벽 고속 활강로' };
  }
  if (spine > 0.55) {
    return { id: 'twin-ridge', title: '쌍둥이 설원 능선', sub: '중앙 스파인 좌·우 갈림길' };
  }
  if (halfW > 29.0) {
    return { id: 'bowl', title: '광활한 파우더 분지', sub: '자유 카빙 & 대형 점프 구역' };
  }
  return null;
}

export function getMountainZone(dist) {
  if (dist < 650) {
    return { id: 1, name: '설원 능선', sub: 'Alpine Ridge', steepness: 26 };
  }
  if (dist < 1450) {
    return { id: 2, name: '가파른 협곡', sub: 'Steep Gorge', steepness: 32 };
  }
  return { id: 3, name: '블랙 다이아몬드', sub: 'Black Diamond Drop', steepness: 38 };
}

function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise2D(x, y) {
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

function fbm2D(x, y, octaves = 4) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise2D(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

function ridgedFbm2D(x, y, octaves = 4) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise2D(x * freq, y * freq) * 2 - 1);
    val += amp * n * n;
    freq *= 2.08;
    amp *= 0.5;
  }
  return val;
}

// Smooth C-infinity cumulative cornice step-down drops every 185m down the mountain!
// Creates thrilling terraced alpine drops where the slope crests briefly then plunges steeply!
function getCorniceDropsY(dist) {
  if (dist <= 95) return 0;
  const period = 185;
  const shifted = dist - 140;
  const k = Math.floor(shifted / period);
  const dropAmp = 14.5; // dramatic 14.5m vertical plunge per terrace!
  let total = Math.max(0, k) * -dropAmp;

  // Evaluate nearby smooth tanh transitions around k and k+1 for exact C-infinity continuity
  for (let stepIdx = Math.max(0, k - 1); stepIdx <= k + 1; stepIdx++) {
    const center = 140 + stepIdx * period;
    const t = (dist - center) / 17.5;
    // Smooth drop from 0 -> -dropAmp centered at `center`
    const s = 0.5 * (1 + Math.tanh(t));
    // Subtract baseline step for indices already counted in `total`
    if (stepIdx < Math.max(0, k)) {
      total += (1 - s) * dropAmp;
    } else {
      total -= s * dropAmp;
    }
  }
  return total;
}

// Exact analytical height of the dynamic alpine mountain
export function getTerrainHeight(x, z) {
  const dist = -z;

  // 1. Dynamic Base Steepness + Thrilling Cornice Plunge Terraces
  let baseDrop;
  if (dist >= 0) {
    baseDrop =
      -dist * 0.44 -
      0.10 * smoothRamp(dist, 550, 220) -
      0.11 * smoothRamp(dist, 1350, 260) +
      getCorniceDropsY(dist);
  } else {
    baseDrop = -dist * 0.32;
  }

  // 2. Dramatic Giant Alpine Rollers & Undulating Powder Waves
  const rollerScale = smoothstep(0, 70, dist);
  const rollers =
    (Math.sin(z * 0.036) * 4.4 +
      Math.sin(z * 0.0155 + 0.85) * 6.8 +
      Math.cos(z * 0.082) * 1.15) *
    (0.35 + 0.65 * rollerScale);

  const cx = getCenterX(z);
  const dx = x - cx;
  const absDx = Math.abs(dx);
  const halfW = getValleyHalfWidth(z);

  // 3. Natural Super-G Banked Turns (outer wall of sharp mountain curves banks upward!)
  const curvature = getCenterCurvature(z);
  const bankTilt = Math.max(-0.24, Math.min(0.24, curvature * 135));
  const bankedCrossSlope = dx * bankTilt * Math.min(1, absDx / 16);

  // 4. Sculpted Central Snow Spine (splits wide powder bowls into exhilarating twin half-pipe gullies!)
  const spineStrength = getSpineIntensity(z);
  let centralSpine = 0;
  if (spineStrength > 0.005) {
    const spineBell = Math.exp(-(dx * dx) / 72); // ~8.5m wide snow ridge crest down center
    centralSpine = spineStrength * 4.9 * spineBell;
  }

  // 5. Organic Wind-Sculpted Snow Drifts, Side-Hits & Moguls
  const driftFade = 1 - Math.min(0.6, Math.max(0, absDx - halfW) / 34);
  const snowDrifts =
    (Math.sin(dx * 0.13 + z * 0.028) * 1.55 +
      Math.cos(dx * 0.068 - z * 0.022) * 1.35 +
      Math.sin(dx * 0.27 + z * 0.072) * 0.42) *
    driftFade;

  // 6. Dynamic Asymmetric Canyon Walls (narrow steep rocky chutes vs sweeping open bowl rims!)
  // Subtle asymmetry so left and right cliffs rise at varied organic heights
  const asymShift = Math.sin(z * 0.0062 + 0.4) * 4.5;
  const effHalfW = Math.max(12.5, halfW + (dx >= 0 ? asymShift : -asymShift));
  const bankDist = Math.max(0, absDx - effHalfW);

  // Narrow chutes have dramatic steep vertical walls; wide bowls have sweeping surfable half-pipe banks!
  const wallSteepness = halfW < 20 ? 0.068 : 0.044;
  const valleyBank = Math.pow(bankDist, 1.92) * wallSteepness;

  // 7. Dramatic Craggy Alpine Cliff Faces & Rock Buttresses high on the canyon walls
  let cliffCrags = 0;
  if (bankDist > 9) {
    const cliffFactor = Math.min(1, (bankDist - 9) / 16);
    cliffCrags =
      (Math.sin(x * 0.21 + z * 0.16) * 4.8 +
        Math.cos(x * 0.105 - z * 0.24) * 6.5 +
        Math.sin(x * 0.41 + z * 0.33) * 2.1) *
      cliffFactor;
  }

  return (
    baseDrop +
    rollers +
    bankedCrossSlope +
    centralSpine +
    snowDrifts +
    valleyBank +
    cliffCrags
  );
}

const _normalTmp = new THREE.Vector3();

export function getTerrainNormal(x, z, target = _normalTmp) {
  const eps = 0.45;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);
  target.set(hL - hR, 2 * eps, hD - hU).normalize();
  return target;
}

// Real-time local downhill slope steepness in degrees at (x, z) for live HUD telemetry!
export function getLocalSlopeDegrees(x, z) {
  const eps = 1.5;
  const hBack = getTerrainHeight(x, z + eps);
  const hFwd = getTerrainHeight(x, z - eps);
  const grad = Math.max(0, (hBack - hFwd) / (2 * eps));
  return Math.round((Math.atan(grad) * 180) / Math.PI);
}

// High-resolution procedural PBR snow maps (tileable height -> normal + roughness + albedo)
function createSnowPBRMaps() {
  const size = 512;
  const heightField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const ay = v * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const ax = u * Math.PI * 2;

      const sastrugi =
        Math.sin(ax * 3 + Math.sin(ay * 2) * 1.1) * 0.32 +
        Math.sin(ax * 7 - ay * 3 + Math.cos(ax * 2) * 0.8) * 0.18 +
        Math.cos(ay * 6 + Math.sin(ax * 4) * 0.7) * 0.14 +
        Math.sin(ax * 15 + ay * 9) * 0.07;

      const g1 = valueNoise2D(u * 32, v * 32) * 0.18;
      const g2 = valueNoise2D(u * 64 + 11.3, v * 64 + 5.7) * 0.11;
      const grain = (hash2(x * 1.7, y * 2.3) - 0.5) * 0.09;

      heightField[y * size + x] = 0.5 + sastrugi * 0.32 + (g1 + g2 - 0.14) * 0.65 + grain;
    }
  }

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d');
  const nImg = nCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');
  const rImg = rCtx.createImageData(size, size);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');
  const aImg = aCtx.createImageData(size, size);

  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = heightField[y * size + xm];
      const hR = heightField[y * size + xp];
      const hD = heightField[ym * size + x];
      const hU = heightField[yp * size + x];
      const hC = heightField[y * size + x];

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const invLen = 1 / Math.hypot(dx, dy, 1.0);

      const idx = (y * size + x) * 4;
      nImg.data[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      const sparkle = hash2(x * 5.3, y * 7.1) > 0.975 ? -0.35 : 0;
      const roughVal = Math.max(0.18, Math.min(0.86, 0.52 + (0.5 - hC) * 0.45 + sparkle));
      const rByte = Math.round(roughVal * 255);
      rImg.data[idx] = rByte;
      rImg.data[idx + 1] = rByte;
      rImg.data[idx + 2] = rByte;
      rImg.data[idx + 3] = 255;

      const shade = Math.max(0.88, Math.min(1.0, 0.94 + (hC - 0.5) * 0.16));
      aImg.data[idx] = Math.round(shade * 248);
      aImg.data[idx + 1] = Math.round(shade * 252);
      aImg.data[idx + 2] = Math.round(Math.min(255, shade * 258));
      aImg.data[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  aCtx.putImageData(aImg, 0, 0);

  const setupTex = (canvas, isColor = false) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(22, 8);
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    normalMap: setupTex(normalCanvas, false),
    roughnessMap: setupTex(roughCanvas, false),
    albedoMap: setupTex(albedoCanvas, true)
  };
}

export class MountainTerrain {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.sunDirUniform = { value: new THREE.Vector3(0.45, 0.42, -0.78).normalize() };
    this.sunColorUniform = { value: new THREE.Color('#fff6e5') };

    const maps = createSnowPBRMaps();
    this.snowMaps = maps;

    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: maps.albedoMap,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(0.34, 0.34),
      roughnessMap: maps.roughnessMap,
      roughness: 0.74,
      metalness: 0.04,
      envMapIntensity: 0.9
    });

    // Inject view-dependent snow crystal micro-glints & cool glacial snow subsurface scattering
    this.material.onBeforeCompile = (shader) => {
      shader.uniforms.uSunDir = this.sunDirUniform;
      shader.uniforms.uSunColor = this.sunColorUniform;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vTerrainWorldPos;
          varying vec3 vTerrainWorldNormal;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          varying vec3 vTerrainWorldPos;
          varying vec3 vTerrainWorldNormal;

          float snowHash(vec3 p) {
            p = fract(p * 0.3183099 + 0.1);
            p *= 17.0;
            return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
          }`
        )
        .replace(
          '#include <dithering_fragment>',
          `
          vec3 vDir = normalize(cameraPosition - vTerrainWorldPos);
          float camDist = length(cameraPosition - vTerrainWorldPos);
          float snowMask = smoothstep(0.64, 0.86, vTerrainWorldNormal.y);
          float distFade = 1.0 - smoothstep(14.0, 78.0, camDist);

          if (snowMask > 0.01 && distFade > 0.01) {
            vec3 cell = floor(vTerrainWorldPos * 3.4);
            float rnd = snowHash(cell);
            vec3 microN = normalize(vTerrainWorldNormal + vec3(
              snowHash(cell + 13.7) - 0.5,
              0.25,
              snowHash(cell + 29.1) - 0.5
            ) * 0.9);
            vec3 halfVec = normalize(normalize(uSunDir) + vDir);
            float specGlint = pow(max(dot(microN, halfVec), 0.0), 42.0);
            float sparkle = smoothstep(0.84, 0.99, rnd) * specGlint * snowMask * distFade;
            gl_FragColor.rgb += uSunColor * sparkle * 1.45;
          }

          float ndl = dot(normalize(vTerrainWorldNormal), normalize(uSunDir));
          float sssWrap = clamp((ndl + 0.35) / 1.35, 0.0, 1.0);
          gl_FragColor.rgb += vec3(0.032, 0.068, 0.108) * (1.0 - sssWrap) * snowMask * 0.58;

          #include <dithering_fragment>`
        );
    };

    this.chunks = [];
    this.createChunks();

    this.distantPeaks = this.createAlpineMassifRing();
    scene.add(this.distantPeaks);

    this.skyDome = this.createSkyDome();
    scene.add(this.skyDome);
  }

  createChunks() {
    for (let i = 0; i < NUM_CHUNKS; i++) {
      const geo = new THREE.PlaneGeometry(
        CHUNK_WIDTH,
        CHUNK_LENGTH,
        CHUNK_SEGMENTS_X,
        CHUNK_SEGMENTS_Z
      );
      geo.rotateX(-Math.PI / 2);

      const posCount = geo.attributes.position.count;
      const colors = new Float32Array(posCount * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const mesh = new THREE.Mesh(geo, this.material);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      this.group.add(mesh);

      this.chunks.push({ mesh, geo, index: -9999 });
    }
  }

  buildChunk(chunk, chunkIndex) {
    chunk.index = chunkIndex;
    const zStart = -(chunkIndex - 1) * CHUNK_LENGTH;

    const pos = chunk.geo.attributes.position;
    const col = chunk.geo.attributes.color;
    const normal = new THREE.Vector3();

    const snowBright = new THREE.Color('#fbfdff');
    const snowMid = new THREE.Color('#d6e7f7');
    const snowIceShadow = new THREE.Color('#95bce0');
    const glacierIce = new THREE.Color('#7ec8f2');
    const spineCrest = new THREE.Color('#ffffff');
    const rockDark = new THREE.Color('#27313d');
    const rockMid = new THREE.Color('#4d5b6c');
    const rockSnowDust = new THREE.Color('#9cb2c8');
    const tmpColor = new THREE.Color();
    const snowCol = new THREE.Color();

    const cols = CHUNK_SEGMENTS_X + 1;
    const rows = CHUNK_SEGMENTS_Z + 1;

    for (let r = 0; r < rows; r++) {
      const tz = r / CHUNK_SEGMENTS_Z;
      const wz = zStart - (1 - tz) * CHUNK_LENGTH;
      const cx = getCenterX(wz);
      const halfW = getValleyHalfWidth(wz);
      const spineStr = getSpineIntensity(wz);

      for (let c = 0; c < cols; c++) {
        const tx = c / CHUNK_SEGMENTS_X - 0.5;
        const wx = cx + tx * CHUNK_WIDTH;
        const wy = getTerrainHeight(wx, wz);

        const idx = r * cols + c;
        pos.setXYZ(idx, wx, wy, wz);

        getTerrainNormal(wx, wz, normal);
        const dx = wx - cx;
        const absDx = Math.abs(dx);

        const sunDot = Math.max(0, Math.min(1, normal.x * 0.45 + normal.y * 0.78 + normal.z * 0.32));
        const strata = fbm2D(wx * 0.08, wy * 0.15 + wz * 0.06, 3);

        // Luminous sunlit snow vs rich glacier-blue shadowed troughs
        snowCol
          .copy(snowIceShadow)
          .lerp(snowMid, Math.pow(sunDot, 0.72))
          .lerp(snowBright, Math.pow(sunDot, 1.9) * 0.85);

        // Exposed glacial blue ice sheen on ultra-steep downhill plunges (> 36°)
        const forwardSteep = Math.max(0, -normal.z);
        if (forwardSteep > 0.58 && absDx < halfW + 4) {
          const iceMix = Math.min(0.45, (forwardSteep - 0.58) * 1.9 * (0.5 + strata * 0.7));
          snowCol.lerp(glacierIce, iceMix);
        }

        // Bright sunlit snow crest highlight along central split-ridge spines
        if (spineStr > 0.1 && absDx < 8.5) {
          const crestHighlight = spineStr * Math.exp(-(dx * dx) / 30) * 0.24;
          snowCol.lerp(spineCrest, crestHighlight);
        }

        // Dramatic exposed stratified granite on steep canyon walls (adapts dynamically to narrow chutes!)
        const wallStart = halfW + 5;
        const steepRockFactor = Math.max(0, (0.82 - normal.y) * 3.9);
        const canyonFactor = Math.max(0, Math.min(1, (absDx - wallStart) / 13));
        const rockMix = Math.max(
          0,
          Math.min(1, steepRockFactor * canyonFactor + (absDx > wallStart + 18 && normal.y < 0.85 ? 0.58 : 0))
        );

        if (rockMix > 0.01) {
          tmpColor.copy(rockDark).lerp(rockMid, strata * 0.85 + sunDot * 0.25);
          if (normal.y > 0.62) {
            tmpColor.lerp(rockSnowDust, (normal.y - 0.62) * 2.1);
          }
          tmpColor.lerp(snowCol, 1 - rockMix);
        } else {
          tmpColor.copy(snowCol);
        }

        col.setXYZ(idx, tmpColor.r, tmpColor.g, tmpColor.b);
      }
    }

    pos.needsUpdate = true;
    col.needsUpdate = true;
    chunk.geo.computeVertexNormals();
    chunk.geo.computeBoundingSphere();
  }

  update(riderZ, onChunkRecycled) {
    const currentChunk = Math.floor(-riderZ / CHUNK_LENGTH);
    const minChunk = currentChunk - 1;
    const maxChunk = currentChunk + NUM_CHUNKS - 2;

    const existing = new Set(this.chunks.map((c) => c.index));
    const needed = [];
    for (let idx = minChunk; idx <= maxChunk; idx++) {
      if (!existing.has(idx)) needed.push(idx);
    }

    if (needed.length > 0) {
      for (const chunk of this.chunks) {
        if (chunk.index < minChunk || chunk.index > maxChunk) {
          const nextIdx = needed.shift();
          if (nextIdx === undefined) break;
          const oldIdx = chunk.index;
          this.buildChunk(chunk, nextIdx);
          if (onChunkRecycled) onChunkRecycled(nextIdx, oldIdx);
        }
      }
    }

    const cx = getCenterX(riderZ);
    const cy = getTerrainHeight(cx, riderZ);
    this.distantPeaks.position.set(cx, cy - 235, riderZ);
    this.skyDome.position.set(cx, cy, riderZ);
  }

  createAlpineMassifRing() {
    const group = new THREE.Group();

    const massifMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.03,
      flatShading: false
    });

    const layers = [
      { count: 11, arcSpan: Math.PI * 0.92, radiusMin: 440, radiusVar: 65, width: 210, depth: 150, heightMin: 215, heightVar: 115, yOffset: -30, hazeTint: 0.22 },
      { count: 13, arcSpan: Math.PI * 1.12, radiusMin: 610, radiusVar: 85, width: 295, depth: 200, heightMin: 310, heightVar: 155, yOffset: -60, hazeTint: 0.48 }
    ];

    const rockDark = new THREE.Color('#2c3c4f');
    const rockMid = new THREE.Color('#51667d');
    const glacierBlue = new THREE.Color('#bfd8ee');
    const snowPeak = new THREE.Color('#f4f9ff');
    const aerialBlue = new THREE.Color('#a6c9e8');
    const tmp = new THREE.Color();

    layers.forEach((layer, lIdx) => {
      for (let i = 0; i < layer.count; i++) {
        const t = layer.count > 1 ? i / (layer.count - 1) - 0.5 : 0;
        const angle = t * layer.arcSpan;
        const radius = layer.radiusMin + ((i * 41 + lIdx * 17) % layer.radiusVar);
        const px = Math.sin(angle) * radius;
        const pz = -Math.cos(angle) * radius;
        const peakH = layer.heightMin + ((i * 59 + lIdx * 31) % layer.heightVar);

        const seg = 22;
        const geo = new THREE.PlaneGeometry(layer.width, layer.depth, seg, seg);
        geo.rotateX(-Math.PI / 2);

        const pos = geo.attributes.position;
        const seedX = i * 17.3 + lIdx * 43.1;
        const seedZ = i * 29.7 + lIdx * 11.9;

        for (let v = 0; v < pos.count; v++) {
          const lx = pos.getX(v);
          const lz = pos.getZ(v);
          const nx = lx / (layer.width * 0.5);
          const nz = lz / (layer.depth * 0.5);
          const radial = Math.hypot(nx, nz);
          const falloff = Math.max(0, 1 - radial);
          const smoothFalloff = falloff * falloff * (3 - 2 * falloff);

          const ridge = ridgedFbm2D(nx * 2.4 + seedX, nz * 2.4 + seedZ, 4);
          const detail = fbm2D(nx * 5.2 + seedZ, nz * 5.2 + seedX, 3) * 0.25;
          const h = peakH * smoothFalloff * (0.42 + ridge * 0.95 + detail);
          pos.setY(v, h);
        }

        geo.computeVertexNormals();

        const norm = geo.attributes.normal;
        const colors = new Float32Array(pos.count * 3);

        for (let v = 0; v < pos.count; v++) {
          const vy = pos.getY(v);
          const ny = norm.getY(v);
          const nx = norm.getX(v);
          const hNorm = Math.min(1, vy / (peakH * 0.85));

          const snowAmount = Math.max(
            0,
            Math.min(1, (ny - 0.50) * 3.1 + (hNorm - 0.32) * 1.15)
          );

          const sunSide = Math.max(0, Math.min(1, 0.5 + nx * 0.55));
          const rCol = tmp.copy(rockDark).lerp(rockMid, sunSide);
          const sCol = glacierBlue.clone().lerp(snowPeak, Math.min(1, sunSide * 0.85 + hNorm * 0.25));
          rCol.lerp(sCol, snowAmount);
          rCol.lerp(aerialBlue, layer.hazeTint * (1 - hNorm * 0.35));

          colors[v * 3] = rCol.r;
          colors[v * 3 + 1] = rCol.g;
          colors[v * 3 + 2] = rCol.b;
        }

        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        const mesh = new THREE.Mesh(geo, massifMat);
        mesh.position.set(px, layer.yOffset, pz);
        mesh.rotation.y = -angle + (i % 2 === 0 ? 0.3 : -0.3);
        group.add(mesh);
      }
    });

    return group;
  }

  createSkyDome() {
    const geo = new THREE.SphereGeometry(760, 40, 24);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color('#0c3b75') },
        uMidColor: { value: new THREE.Color('#5ca6e0') },
        uHorizonColor: { value: new THREE.Color('#dceeff') },
        uSunColor: { value: new THREE.Color('#fff6dc') },
        uSunDir: this.sunDirUniform,
        uTime: { value: 0 }
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uTime;
        varying vec3 vWorldDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbmCloud(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise2(p);
            p = p * 2.05 + vec2(3.1, 1.7);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y, -0.15, 1.0);

          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(-0.04, 0.26, h));
          col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));

          vec3 sunD = normalize(uSunDir);
          float sunAmt = max(dot(d, sunD), 0.0);
          col += uSunColor * pow(sunAmt, 8.0) * 0.24;
          col += uSunColor * pow(sunAmt, 42.0) * 0.45;
          col += vec3(1.0, 0.99, 0.94) * smoothstep(0.9978, 0.9994, sunAmt) * 1.4;

          if (d.y > 0.03) {
            vec2 uv = d.xz / (d.y + 0.24) * 1.35 + vec2(uTime * 0.008, -uTime * 0.004);
            float c1 = fbmCloud(uv);
            float c2 = fbmCloud(uv * 2.1 + vec2(4.2, -2.1));
            float cloudMask = smoothstep(0.52, 0.78, c1 * 0.72 + c2 * 0.35) * smoothstep(0.03, 0.22, d.y) * (1.0 - smoothstep(0.65, 0.95, d.y));
            vec3 cloudCol = mix(vec3(0.86, 0.92, 0.98), uSunColor * 1.08, pow(sunAmt, 3.0) * 0.7 + 0.25);
            col = mix(col, cloudCol, cloudMask * 0.55);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    return new THREE.Mesh(geo, mat);
  }

  updateAtmosphere(dist, sceneFog, sunLight, hemiLight, elapsedTime = 0) {
    const tGold = Math.min(1, Math.max(0, (dist - 480) / 520));
    const tSunset = Math.min(1, Math.max(0, (dist - 1250) / 600));

    const topMorning = new THREE.Color('#0c3b75');
    const topGold = new THREE.Color('#14366b');
    const topSunset = new THREE.Color('#1a224d');

    const midMorning = new THREE.Color('#63ace3');
    const midGold = new THREE.Color('#80b0db');
    const midSunset = new THREE.Color('#c47480');

    const horMorning = new THREE.Color('#dceeff');
    const horGold = new THREE.Color('#f7e3cb');
    const horSunset = new THREE.Color('#ffba92');

    const u = this.skyDome.material.uniforms;
    u.uTopColor.value.copy(topMorning).lerp(topGold, tGold).lerp(topSunset, tSunset);
    u.uMidColor.value.copy(midMorning).lerp(midGold, tGold).lerp(midSunset, tSunset);
    u.uHorizonColor.value.copy(horMorning).lerp(horGold, tGold).lerp(horSunset, tSunset);
    u.uTime.value = elapsedTime;

    this.sunDirUniform.value
      .set(0.46, 0.44 - tGold * 0.12 - tSunset * 0.14, -0.78)
      .normalize();

    const sunCol = new THREE.Color('#fff9ee')
      .lerp(new THREE.Color('#ffe0ae'), tGold)
      .lerp(new THREE.Color('#ffae7a'), tSunset);
    this.sunColorUniform.value.copy(sunCol);

    if (sceneFog) {
      sceneFog.color.copy(u.uHorizonColor.value);
    }
    if (sunLight) {
      sunLight.color.copy(sunCol);
      sunLight.intensity = 2.45 - tSunset * 0.3;
    }
    if (hemiLight) {
      hemiLight.color.copy(u.uMidColor.value);
    }
  }
}
