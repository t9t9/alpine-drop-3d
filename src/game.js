import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  MountainTerrain,
  getCenterX,
  getCenterSlopeX,
  getValleyHalfWidth,
  getTerrainHeight,
  getTerrainNormal,
  getLocalSlopeDegrees,
  getTerrainFeature,
  getMountainZone
} from './terrain.js';
import { AlpineWorld } from './world.js';
import { SnowboardRider } from './rider.js';
import { AlpineAudio } from './audio.js';
import { t } from './i18n.js';

const STORAGE_KEY_BEST = 'alpine_drop_best_v1';

export class SnowboardGame {
  constructor(canvas, uiCallbacks) {
    this.canvas = canvas;
    this.ui = uiCallbacks;

    this.state = 'menu'; // 'menu' | 'playing' | 'paused' | 'crashed'
    this.cameraMode = 0; // 0: Chase, 1: Low Action, 2: Wide Alpine
    this.cameraModeNames = ['체이스 뷰', '액션 뷰', '와이드 뷰'];

    this.bestScore = Number(localStorage.getItem(STORAGE_KEY_BEST) || 0);
    this.audio = new AlpineAudio();

    this.keys = {
      left: false,
      right: false,
      up: false,
      down: false,
      jump: false,
      grab: false
    };
    this.touchInput = { left: false, right: false, jump: false, grab: false, tuck: false };
    this.jumpJustPressed = false;
    this.jumpBuffer = 0;

    this.initRendererAndScene();
    this.terrain = new MountainTerrain(this.scene);
    this.world = new AlpineWorld(this.scene);
    this.rider = new SnowboardRider(this.scene);

    this.resetRunState();
    this.bindEvents();

    this.clock = new THREE.Clock();
    this.elapsedTime = 0;
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  createAlpineEnvMap() {
    // Generate a true PBR PMREM environment map mimicking an open sunlit snowy alpine sky
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();

    const skyGeo = new THREE.SphereGeometry(50, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        void main() {
          float y = vDir.y;
          // Crisp azure zenith, bright horizon, sunlit snow ground bounce below
          vec3 sky = mix(vec3(0.84, 0.92, 1.0), vec3(0.11, 0.34, 0.68), smoothstep(0.0, 0.85, max(0.0, y)));
          vec3 snowBounce = mix(vec3(0.85, 0.92, 0.99), vec3(0.55, 0.68, 0.82), smoothstep(0.0, -0.7, min(0.0, y)));
          vec3 col = y >= 0.0 ? sky : snowBounce;
          float sun = max(dot(normalize(vDir), normalize(vec3(0.46, 0.44, -0.78))), 0.0);
          col += vec3(1.8, 1.65, 1.35) * pow(sun, 24.0);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    envScene.add(new THREE.Mesh(skyGeo, skyMat));

    const envRT = pmrem.fromScene(envScene, 0.035);
    this.scene.environment = envRT.texture;
    skyGeo.dispose();
    skyMat.dispose();
    pmrem.dispose();
  }

  createSunGlowSprite() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
    grad.addColorStop(0, 'rgba(255, 252, 240, 0.85)');
    grad.addColorStop(0.22, 'rgba(255, 240, 200, 0.36)');
    grad.addColorStop(0.55, 'rgba(180, 222, 255, 0.10)');
    grad.addColorStop(1, 'rgba(180, 222, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(160, 160, 1);
    return sprite;
  }

  initRendererAndScene() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#dceeff', 0.0024);

    this.createAlpineEnvMap();

    this.camera = new THREE.PerspectiveCamera(
      64,
      window.innerWidth / window.innerHeight,
      0.3,
      980
    );

    // Crisp alpine lighting: warm mountain sun + cool glacial sky hemisphere fill + IBL bounce
    this.hemiLight = new THREE.HemisphereLight('#92cbff', '#bfd9f2', 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff8eb', 2.45);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 220;
    const d = 64;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.045;
    this.sunLight.shadow.radius = 2.6;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Cool alpine bounce rim light from uphill snow
    this.rimLight = new THREE.DirectionalLight('#8ac7ff', 0.42);
    this.rimLight.position.set(-40, 30, 50);
    this.scene.add(this.rimLight);

    // Subtle atmospheric sun halo
    this.sunSprite = this.createSunGlowSprite();
    this.scene.add(this.sunSprite);

    // Post-processing: crisp alpine sun-glare bloom + ACES Filmic OutputPass
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.18, // subtle cinematic sun bloom strength
      0.52, // soft radius
      0.92  // high threshold so only sunlit highlights, glints & beacons bloom
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  resetRunState() {
    this.world.resetAllChunks();
    // Force full terrain rebuild around z = 0
    for (const chunk of this.terrain.chunks) {
      chunk.index = -9999;
    }

    const startZ = -4;
    const startX = getCenterX(startZ);
    const startY = getTerrainHeight(startX, startZ);

    this.p = {
      x: startX,
      y: startY,
      z: startZ,
      vx: 0,
      vy: 0,
      vz: -15,
      speed: 15,
      heading: 0,
      carveAngle: 0,
      crouch: 0,
      braking: false,
      grounded: true,
      airTime: 0,
      spinAngle: 0,
      flipAngle: 0,
      totalSpin: 0,
      totalFlip: 0,
      grabbing: false,
      grabTime: 0,
      onRamp: false,
      lastRampBoost: 0,
      landingSquash: 0,
      speedSurgeTimer: 0,
      lives: 3,
      maxLives: 3,
      invulnTimer: 0,
      gatesTowardHeal: 0,
      crashed: false,
      crashTime: 0,
      crashReason: ''
    };

    this.score = 0;
    this.distance = 0;
    this.altitudeDrop = 0;
    this.startY = startY;
    this.topSpeedKmh = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.tricksLanded = 0;
    this.gatesPassed = 0;
    this.currentZoneId = 1;
    this.lastFeatureId = null;
    this.featureCooldown = 0;
    this.smoothedSlopeDeg = 26;
    this.camBankRoll = 0;
    this.shakeTime = 0;
    this.shakeStrength = 0;
    this.menuOrbitTime = 0;

    // Populate initial chunks immediately so summit & steep slope are visible in menu!
    this.terrain.update(this.p.z, (newIdx, oldIdx) => {
      this.world.onChunkRecycled(newIdx, oldIdx);
    });
    this.terrain.updateAtmosphere(0, this.scene.fog, this.sunLight, this.hemiLight);

    // Position rider cleanly on start slope
    const normal = getTerrainNormal(this.p.x, this.p.z);
    this.rider.updateVisuals(0.016, {
      ...this.p,
      surfaceNormal: normal
    });

    const initCamZ = startZ + 10;
    const initCamY = Math.max(startY + 7.2, getTerrainHeight(startX, initCamZ) + 3.8);
    this.camPos = new THREE.Vector3(startX, initCamY, initCamZ);
    this.camLook = new THREE.Vector3(startX, startY - 12, startZ - 26);

    this.emitHudUpdate(true);
  }

  startGame() {
    this.audio.unlock();
    if (this.state === 'crashed' || this.state === 'paused') {
      this.resetRunState();
    }
    this.state = 'playing';
    this.ui.onStateChange(this.state);
    this.ui.onZoneBanner(getMountainZone(0));
  }

  restartGame() {
    this.audio.unlock();
    this.resetRunState();
    this.state = 'playing';
    this.ui.onStateChange(this.state);
    this.ui.onZoneBanner(getMountainZone(0));
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.audio.updateContinuous(0, 0, false, false, false);
      this.ui.onStateChange(this.state);
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.clock.getDelta(); // flush dt
      this.ui.onStateChange(this.state);
    }
  }

  cycleCamera() {
    this.cameraMode = (this.cameraMode + 1) % 3;
    const dict = t();
    this.ui.onNotice(dict.cameraNotice(dict.cameraModes[this.cameraMode]));
  }

  toggleMute() {
    const nextMuted = this.audio.enabled;
    this.audio.setMuted(nextMuted);
    return nextMuted;
  }

  setTouchControl(name, pressed) {
    if (name === 'jump' && pressed && !this.touchInput.jump) {
      this.jumpBuffer = 0.16;
    }
    this.touchInput[name] = pressed;
  }

  bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      if (this.composer) {
        this.composer.setSize(window.innerWidth, window.innerHeight);
      }
      if (this.bloomPass) {
        this.bloomPass.setSize(window.innerWidth, window.innerHeight);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = true;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.keys.up = true;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.keys.down = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') {
        this.keys.grab = true;
      }

      if (e.code === 'Space') {
        if (!this.keys.jump) {
          this.jumpBuffer = 0.16;
        }
        this.keys.jump = true;
        if (this.state === 'menu') {
          this.startGame();
        } else if (this.state === 'crashed' && this.p.crashTime > 0.45) {
          this.restartGame();
        }
      }

      if (e.code === 'KeyR' && (this.state === 'playing' || this.state === 'crashed' || this.state === 'paused')) {
        this.restartGame();
      }
      if ((e.code === 'Escape' || e.code === 'KeyP') && (this.state === 'playing' || this.state === 'paused')) {
        this.togglePause();
      }
      if (e.code === 'KeyC' && this.state === 'playing') {
        this.cycleCamera();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = false;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.keys.up = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.keys.down = false;
      if (e.code === 'Space') this.keys.jump = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') {
        this.keys.grab = false;
      }
    });
  }

  getActiveInputs() {
    return {
      left: this.keys.left || this.touchInput.left,
      right: this.keys.right || this.touchInput.right,
      up: this.keys.up || this.touchInput.tuck,
      down: this.keys.down,
      jump: this.keys.jump || this.touchInput.jump,
      grab: this.keys.grab || this.touchInput.grab
    };
  }

  triggerCrash(reason) {
    if (this.p.crashed) return;
    this.p.crashed = true;
    this.p.crashTime = 0;
    this.p.crashReason = reason;
    this.state = 'crashed';

    this.shakeTime = 0.42;
    this.shakeStrength = 0.9;
    this.audio.playCrash();
    this.audio.updateContinuous(0, 0, false, false, false);

    // Big snow explosion burst on crash
    this.world.emitSpray(this.p.x, this.p.y + 0.4, this.p.z, 0, 5.5, -2, 34, 4.2);

    const finalScore = Math.floor(this.score);
    const isNewBest = finalScore > this.bestScore;
    if (isNewBest) {
      this.bestScore = finalScore;
      localStorage.setItem(STORAGE_KEY_BEST, String(this.bestScore));
    }

    this.ui.onCrash({
      reason,
      score: finalScore,
      bestScore: this.bestScore,
      isNewBest,
      distance: Math.floor(this.distance),
      altitudeDrop: Math.floor(this.altitudeDrop),
      topSpeedKmh: Math.round(this.topSpeedKmh),
      tricksLanded: this.tricksLanded,
      gatesPassed: this.gatesPassed
    });
    this.ui.onStateChange(this.state);
  }

  addComboPoints(points, label) {
    const awarded = Math.round(points * this.combo);
    this.score += awarded;
    this.combo = Math.min(8, this.combo + 1);
    this.comboTimer = 5.2;
    this.ui.onTrickPopup(label, awarded, this.combo);
  }

  updatePhysics(dt) {
    const p = this.p;
    const inp = this.getActiveInputs();
    const steerInput = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);

    if (this.jumpBuffer > 0) this.jumpBuffer -= dt;
    if (p.landingSquash > 0) p.landingSquash = Math.max(0, p.landingSquash - dt * 3.4);
    if (p.speedSurgeTimer > 0) p.speedSurgeTimer = Math.max(0, p.speedSurgeTimer - dt);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
      }
    }

    const baseTerrainY = getTerrainHeight(p.x, p.z);
    const rampInfo = this.world.getRampLiftAt(p.x, p.z);
    const surfaceY = baseTerrainY + (rampInfo ? rampInfo.lift : 0);
    const normal = getTerrainNormal(p.x, p.z);

    // Steep slope gravity along downhill (-Z) and cross-slope (X)
    const gravity = 31.0;

    if (p.grounded) {
      // Smooth carving angle & heading
      const targetCarve = steerInput;
      p.carveAngle += (targetCarve - p.carveAngle) * Math.min(1, dt * 10.5);

      const turnRate = 2.05 * (inp.down ? 1.25 : 1.0);
      p.heading = THREE.MathUtils.clamp(
        p.heading - steerInput * turnRate * dt,
        -0.88,
        0.88
      );
      // Natural gentle self-centering down the fall line when no key pressed
      if (steerInput === 0) {
        p.heading *= Math.pow(0.28, dt);
      }

      // Crouch tuck vs braking
      const targetCrouch = inp.up && !inp.down ? 1 : 0;
      p.crouch += (targetCrouch - p.crouch) * Math.min(1, dt * 9);
      p.braking = inp.down;

      // Downhill slope acceleration: steeper slope -> faster acceleration!
      const downhillSlope = Math.max(0.22, -normal.z);
      const tuckBoost = 1 + p.crouch * 0.36;
      const surgeBoost = p.speedSurgeTimer > 0 ? 1.38 : 1.0;

      // Speed along board direction
      let accel = gravity * downhillSlope * tuckBoost * surgeBoost;
      // Carving edge drag & braking drag
      const carveDrag = Math.abs(p.carveAngle) * 4.2;
      const brakeDrag = p.braking ? 23.0 : 0;
      const aeroDrag = 0.0088 * (1 - p.crouch * 0.34) * p.speed * p.speed;

      p.speed += (accel - carveDrag - brakeDrag - aeroDrag) * dt;
      const maxSpeed = (p.speedSurgeTimer > 0 ? 48 : 37 + p.crouch * 8.5) + Math.min(8, this.distance * 0.003);
      p.speed = THREE.MathUtils.clamp(p.speed, 9.5, maxSpeed);

      // Velocity components from heading + natural banking pull from sloped canyon walls & S-curves
      const curveFlow = -getCenterSlopeX(p.z) * p.speed * 0.42;
      const targetVx = -Math.sin(p.heading) * p.speed + normal.x * 20.0 + curveFlow;
      const targetVz = -Math.cos(p.heading) * p.speed;

      p.vx += (targetVx - p.vx) * Math.min(1, dt * 7.5);
      p.vz += (targetVz - p.vz) * Math.min(1, dt * 8.5);

      // Dynamic half-pipe canyon guardrail adapted to tight chutes vs wide bowls
      const cx = getCenterX(p.z);
      const halfW = getValleyHalfWidth(p.z);
      const dxCenter = p.x - cx;
      const softLimit = halfW + 7.5;
      if (Math.abs(dxCenter) > softLimit) {
        const pushBack = -Math.sign(dxCenter) * (Math.abs(dxCenter) - softLimit) * 24;
        p.vx += pushBack * dt;
      }

      const prevY = p.y;
      p.x += p.vx * dt;
      p.z += p.vz * dt;

      const nextBaseY = getTerrainHeight(p.x, p.z);
      const nextRamp = this.world.getRampLiftAt(p.x, p.z);
      const nextSurfaceY = nextBaseY + (nextRamp ? nextRamp.lift : 0);

      // Check if we just launched off a jump ramp lip!
      if (p.onRamp && !nextRamp && p.lastRampBoost > 0.08) {
        const forwardSpd = Math.hypot(p.vx, p.vz);
        p.grounded = false;
        p.vy = Math.min(12.5, Math.max(7.2, forwardSpd * p.lastRampBoost * 0.72 + 3.6));
        p.airTime = 0;
        p.spinAngle = 0;
        p.flipAngle = 0;
        p.totalSpin = 0;
        p.totalFlip = 0;
        p.grabTime = 0;
        p.onRamp = false;
        p.lastRampBoost = 0;
        this.audio.playJump(true);
        this.world.emitSpray(p.x, p.y, p.z, p.vx * 0.2, 2.5, p.vz * 0.2, 16, 2.5);
      } else if (this.jumpBuffer > 0) {
        // Player Ollie jump! Extra massive pop if jumping right off a ramp!
        this.jumpBuffer = 0;
        p.grounded = false;
        const rampExtra = nextRamp ? 6.5 + nextRamp.launchSlope * p.speed * 0.65 : 0;
        p.vy = 10.6 + p.speed * 0.14 + rampExtra;
        p.y = nextSurfaceY + 0.15;
        p.airTime = 0;
        p.spinAngle = 0;
        p.flipAngle = 0;
        p.totalSpin = 0;
        p.totalFlip = 0;
        p.grabTime = 0;
        p.onRamp = false;
        this.audio.playJump(Boolean(nextRamp));
        this.world.emitSpray(p.x, p.y, p.z, p.vx * 0.2, 2.2, p.vz * 0.2, 12, 2.0);
      } else {
        // Natural crest airtime only on extreme high-speed drops (keeps board planted in steep powder for crisp carving!)
        const slopeFollowVy = (nextSurfaceY - prevY) / dt;
        const expectedDrop = p.vy - gravity * dt;
        if (slopeFollowVy < expectedDrop - 20.0 && p.speed > 34 && !nextRamp) {
          p.grounded = false;
          p.vy = expectedDrop;
          p.airTime = 0;
          p.spinAngle = 0;
          p.flipAngle = 0;
          p.totalSpin = 0;
          p.totalFlip = 0;
          p.grabTime = 0;
        } else {
          p.y = nextSurfaceY;
          p.vy = slopeFollowVy;
          p.onRamp = Boolean(nextRamp);
          if (nextRamp) {
            p.lastRampBoost = nextRamp.launchSlope;
          }
        }
      }

      // Emit dynamic powder spray proportional to carving & braking
      const sprayIntensity = Math.abs(p.carveAngle) * (p.speed / 24) + (p.braking ? 1.5 : 0);
      if (p.grounded && sprayIntensity > 0.25 && Math.random() < Math.min(0.95, sprayIntensity * 0.7)) {
        const sideDir = p.carveAngle >= 0 ? -1 : 1;
        this.world.emitSpray(
          p.x + sideDir * 0.35,
          p.y + 0.08,
          p.z + 0.4,
          p.vx * 0.35 + sideDir * (2.5 + sprayIntensity * 2.2),
          1.2 + sprayIntensity * 1.6,
          p.vz * 0.35 + 2.0,
          p.braking ? 4 : 2,
          1.2
        );
      }
    } else {
      // ---- AIRBORNE PHYSICS & MID-AIR TRICKS ----
      p.airTime += dt;
      p.vy -= 34.0 * dt;

      // Subtle mid-air drift control so rider can line up landings cleanly
      p.vx += steerInput * 6.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      // Dynamic valley boundary even in mid-air
      const cx = getCenterX(p.z);
      const airLimit = getValleyHalfWidth(p.z) + 12;
      if (Math.abs(p.x - cx) > airLimit) {
        p.x = cx + Math.sign(p.x - cx) * airLimit;
        p.vx *= -0.35;
      }

      // Mid-air Spin (A/D) & Flip (W/S) & Grab (Shift/E)
      if (steerInput !== 0) {
        const spinDelta = -steerInput * 5.6 * dt;
        p.spinAngle += spinDelta;
        p.totalSpin += Math.abs(spinDelta);
      }
      const flipInput = (inp.up ? 1 : 0) - (inp.down ? 1 : 0);
      if (flipInput !== 0) {
        const flipDelta = -flipInput * 4.9 * dt;
        p.flipAngle += flipDelta;
        p.totalFlip += Math.abs(flipDelta);
      } else {
        // Gentle auto-leveling assist when player releases W/S in mid-air so flips land cleanly!
        const nearestUpright = Math.round(p.flipAngle / (Math.PI * 2)) * Math.PI * 2;
        p.flipAngle += (nearestUpright - p.flipAngle) * Math.min(1, dt * 6.5);
      }
      p.grabbing = inp.grab;
      if (p.grabbing) {
        p.grabTime += dt;
      }

      // Check landing against terrain + ramps
      const landBaseY = getTerrainHeight(p.x, p.z);
      const landRamp = this.world.getRampLiftAt(p.x, p.z);
      const landSurfaceY = landBaseY + (landRamp ? landRamp.lift : 0);

      if (p.y <= landSurfaceY) {
        p.y = landSurfaceY;
        p.grounded = true;
        p.grabbing = false;

        // Evaluate flip orientation: forgiving rough-landing recovery (NEVER causes game over!)
        const normalizedFlip = Math.abs(((p.flipAngle % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
        const uprightError = Math.PI - normalizedFlip;

        if (p.airTime > 0.45 && uprightError > 1.55) {
          // Soft tumble recovery: brief slowdown & snow splash, zero life lost!
          p.landingSquash = 1.0;
          p.speed = Math.max(11, p.speed * 0.72);
          p.vx *= 0.72;
          p.vz *= 0.72;
          this.combo = 1;
          this.comboTimer = 0;
          this.shakeTime = 0.2;
          this.shakeStrength = 0.3;
          this.audio.playLanding(1.0);
          this.world.emitSpray(p.x, p.y, p.z, 0, 3.6, 0, 24, 3.2);
          this.ui.onNotice(t().events.roughLanding);
        } else {
          // Clean landing! Award trick combos!
          p.landingSquash = Math.min(1, 0.45 + p.airTime * 0.45);
          this.audio.playLanding(p.airTime);
          this.world.emitSpray(p.x, p.y, p.z, 0, 2.8, 0, 18, 2.8);

          if (p.airTime > 0.85) {
            this.shakeTime = 0.16;
            this.shakeStrength = 0.24;
          }

          this.evaluateAirTricks();
        }

        p.spinAngle = 0;
        p.flipAngle = 0;
        p.totalSpin = 0;
        p.totalFlip = 0;
        p.grabTime = 0;
        p.airTime = 0;
        p.speed = Math.hypot(p.vx, p.vz);
      }
    }

    // Update continuous distance, altitude drop, passive carving score & zone transition
    const newDist = Math.max(this.distance, -p.z - 4);
    const dDist = newDist - this.distance;
    this.distance = newDist;
    this.score += dDist * (1.2 + (p.speed / 30)) * (1 + (this.combo - 1) * 0.15);
    this.altitudeDrop = Math.max(this.altitudeDrop, this.startY - p.y);

    const kmh = Math.hypot(p.vx, p.vz) * 3.2;
    if (kmh > this.topSpeedKmh) this.topSpeedKmh = kmh;

    // Live slope steepness smoothing + dynamic alpine landmark callouts!
    const rawSlopeDeg = getLocalSlopeDegrees(p.x, p.z);
    this.smoothedSlopeDeg += (rawSlopeDeg - this.smoothedSlopeDeg) * Math.min(1, dt * 4.5);

    if (this.featureCooldown > 0) this.featureCooldown -= dt;
    const feature = getTerrainFeature(p.z);
    if (feature && feature.id !== this.lastFeatureId && this.featureCooldown <= 0) {
      this.lastFeatureId = feature.id;
      this.featureCooldown = 5.5;
      this.ui.onNotice(t().features[feature.id] || `${feature.title} · ${feature.sub}`);
    } else if (!feature) {
      this.lastFeatureId = null;
    }

    // Check zone milestone transition (also restores 1 lost shield life!)
    const zone = getMountainZone(this.distance);
    if (zone.id !== this.currentZoneId) {
      this.currentZoneId = zone.id;
      this.ui.onZoneBanner(zone);
      this.audio.playGatePass();
      if (p.lives < p.maxLives) {
        p.lives += 1;
        this.ui.onNotice(t().events.zoneHeal);
      }
    }

    // Check slalom speed gates & obstacles
    this.checkGatesAndObstacles();

    // Update snow carve trail ribbon
    this.world.addTrailPoint(p.x, p.y, p.z, p.grounded, p.braking ? 0.68 : 0.44);

    // Update continuous Web Audio
    this.audio.updateContinuous(
      p.speed,
      Math.abs(p.carveAngle),
      p.grounded,
      p.braking,
      true
    );
  }

  evaluateAirTricks() {
    const p = this.p;
    const tr = t().tricks;
    const labels = [];
    let trickPts = 0;

    // Spins (180° increments, forgiving threshold)
    const spinDeg = Math.floor((p.totalSpin * 180) / Math.PI / 150) * 180;
    if (spinDeg >= 180) {
      labels.push(tr.spin(spinDeg));
      trickPts += (spinDeg / 180) * 180;
    }

    // Flips
    const flipCount = Math.floor((p.totalFlip + 0.85) / (Math.PI * 2));
    if (flipCount >= 1) {
      const flipName = p.flipAngle > 0 ? tr.backflip : tr.frontflip;
      labels.push(flipCount > 1 ? `${tr.doublePrefix}${flipName}` : flipName);
      trickPts += flipCount * 420;
    }

    // Indy Grab
    if (p.grabTime >= 0.28) {
      labels.push(tr.indyGrab);
      trickPts += Math.round(220 + p.grabTime * 200);
    }

    // Big Air bonus
    if (p.airTime >= 1.15) {
      labels.push(tr.bigAir);
      trickPts += Math.round(p.airTime * 160);
    }

    if (trickPts > 0) {
      this.tricksLanded += 1;
      this.audio.playTrickChime(this.combo);
      this.addComboPoints(trickPts, labels.join(' + '));
    }
  }

  handleObstacleBump(ob, dx) {
    const p = this.p;
    ob.hit = true;

    if (p.lives > 1) {
      // Forgiving glancing bump: lose 1 shield life, deflect cleanly past obstacle & grant 2.4s invulnerability!
      p.lives -= 1;
      p.invulnTimer = 2.4;
      const pushDir = dx >= 0 ? 1 : -1;
      p.x += pushDir * 1.45;
      p.vx = pushDir * Math.max(9.5, Math.abs(p.vx) + 5.5);
      p.speed = Math.max(12, p.speed * 0.68);
      p.vz = -Math.max(11, Math.abs(p.vz) * 0.72);
      this.combo = 1;
      this.comboTimer = 0;

      this.shakeTime = 0.28;
      this.shakeStrength = 0.55;
      this.audio.playLanding(1.1);
      this.world.emitSpray(p.x, p.y + 0.5, p.z, pushDir * 3.5, 4.2, -1.5, 24, 3.2);
      this.ui.onNotice(t().events.bumpAbsorb(p.lives));
      return;
    }

    p.lives = 0;
    const label = ob.type === 'tree' ? t().events.crashTree : t().events.crashRock;
    this.triggerCrash(label);
  }

  checkGatesAndObstacles() {
    const p = this.p;

    // 1. Slalom speed gates (passing 3 gates also regenerates 1 lost shield life!)
    for (let i = 0; i < this.world.gates.length; i++) {
      const g = this.world.gates[i];
      if (g.passed) continue;
      if (p.z <= g.z + 1.5 && p.z >= g.z - 5.0) {
        if (Math.abs(p.x - g.x) <= g.width * 0.62) {
          g.passed = true;
          this.gatesPassed += 1;
          p.speedSurgeTimer = 2.1;
          p.speed = Math.min(48, p.speed + 6.0);
          this.audio.playGatePass();
          this.addComboPoints(260, t().events.speedGate);

          if (p.lives < p.maxLives) {
            p.gatesTowardHeal += 1;
            if (p.gatesTowardHeal >= 3) {
              p.gatesTowardHeal = 0;
              p.lives += 1;
              this.ui.onNotice(t().events.gateHeal);
            }
          }

          const beam = g.group.userData.beam;
          if (beam) {
            beam.material.color.set('#facc15');
            beam.material.opacity = 0.85;
          }
          this.world.emitSpray(p.x, p.y + 0.5, p.z, 0, 3.5, -4, 14, 2.6);
        }
      }
    }

    // 2. Obstacles (very forgiving trunk/core hitboxes + branch-brush snow shower!)
    for (let i = 0; i < this.world.obstacles.length; i++) {
      const ob = this.world.obstacles[i];
      if (ob.hit) continue;
      const dz = p.z - ob.z;
      if (Math.abs(dz) > 6) continue;
      const dx = p.x - ob.x;
      const dist2d = Math.hypot(dx, dz);

      // Easy jump clearance over boulders & trees
      const clearanceY = ob.type === 'rock' ? ob.y + 1.85 : ob.y + 4.8;
      if (p.y > clearanceY) continue;

      // Tight core collision hitbox (only dead-center trunk or rock core counts as a hit!)
      const coreRadius = ob.type === 'tree'
        ? ob.radius * 0.52 + 0.25
        : ob.radius * 0.66 + 0.25;

      if (dist2d < coreRadius) {
        if (p.invulnTimer > 0) {
          // Protected during invulnerability window: harmlessly deflect with snow puff
          ob.hit = true;
          const pushDir = dx >= 0 ? 1 : -1;
          p.x += pushDir * 0.85;
          this.world.emitSpray(p.x, p.y + 0.5, p.z, pushDir * 2.5, 3.0, -1, 12, 2.2);
          continue;
        }
        this.handleObstacleBump(ob, dx);
        if (p.crashed) return;
        continue;
      }

      // Brushing outer pine boughs or grazing a rock kicks up fun snow & awards near-miss bonus!
      if (!ob.nearMissed && dz < -0.3 && dist2d < ob.radius + 2.4 && p.speed > 13) {
        ob.nearMissed = true;
        if (ob.type === 'tree' && dist2d < ob.radius + 0.7) {
          this.world.emitSpray(ob.x, p.y + 1.2, ob.z, 0, 2.4, 0, 10, 2.0);
        }
        this.addComboPoints(140, t().events.nearMiss);
      }
    }
  }

  updateCamera(dt) {
    const p = this.p;

    if (this.state === 'menu') {
      // Sweeping dramatic alpine summit hero shot showing rider & steep mountainside drop ahead!
      this.menuOrbitTime += dt;
      const swayX = Math.sin(this.menuOrbitTime * 0.35) * 4.2;
      const mx = p.x + 5.2 + swayX;
      const mz = p.z + 9.2;
      const menuTerrainY = getTerrainHeight(mx, mz);
      const my = Math.max(p.y + 6.4, menuTerrainY + 3.6);

      const targetPos = new THREE.Vector3(mx, my, mz);
      const targetLook = new THREE.Vector3(p.x - swayX * 0.25, p.y - 10.5, p.z - 32);

      this.camPos.lerp(targetPos, Math.min(1, dt * 3));
      this.camLook.lerp(targetLook, Math.min(1, dt * 3));
      const clampedY = Math.max(this.camPos.y, getTerrainHeight(this.camPos.x, this.camPos.z) + 2.6);
      this.camPos.y = clampedY;

      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.camera.fov += (62 - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Dynamic chase camera presets tuned for steep downhill slopes (always clearing uphill terrain behind rider)
    const presets = [
      // 0: Close immersive Chase View (tight behind rider with snappy Z follow even at 140 km/h)
      { distBack: 4.4, height: 2.95, clearance: 1.9, lookAhead: 20, speedPull: 0.45, airPull: 0.45, lerpZ: 18, baseFov: 60 },
      // 1: Low-Angle Action View (ultra-low board-level adrenaline view)
      { distBack: 3.5, height: 1.95, clearance: 1.4, lookAhead: 17, speedPull: 0.35, airPull: 0.35, lerpZ: 20, baseFov: 64 },
      // 2: Wide Alpine Panorama View
      { distBack: 11.2, height: 8.8, clearance: 4.6, lookAhead: 32, speedPull: 1.2, airPull: 0.9, lerpZ: 10, baseFov: 62 }
    ];
    const cfg = presets[this.cameraMode];

    const airPull = p.grounded ? 0 : Math.min(3.2, p.airTime * 1.9);
    const speedRatio = Math.min(1.2, Math.max(0, (p.speed - 12) / 28));

    const tx = p.x + p.carveAngle * (this.cameraMode === 2 ? 2.1 : 1.15);
    const tz = p.z + cfg.distBack + airPull * cfg.airPull + speedRatio * cfg.speedPull;
    const camTerrainY = getTerrainHeight(tx, tz);
    const ty = Math.max(
      p.y + cfg.height + airPull * 0.45,
      camTerrainY + cfg.clearance
    );

    const aheadZ = p.z - cfg.lookAhead;
    const aheadX = p.x - Math.sin(p.heading) * (this.cameraMode === 2 ? 6.5 : 4.2);
    const aheadTerrainY = getTerrainHeight(aheadX, aheadZ);
    // Keep the rider heroically framed in lower-center with open alpine horizon ahead
    const groundedLookY = Math.max(aheadTerrainY + 2.8, p.y - (this.cameraMode === 2 ? 9.5 : 5.2));
    const lookY = p.grounded ? groundedLookY : THREE.MathUtils.lerp(groundedLookY, p.y - 1.4, 0.76);
    const targetLook = new THREE.Vector3(aheadX, lookY, aheadZ);

    // Snappy Z tracking keeps close Chase View tightly locked to the snowboarder at high speeds
    const smoothXY = Math.min(1, dt * 9.5);
    const smoothZ = Math.min(1, dt * cfg.lerpZ);
    this.camPos.x += (tx - this.camPos.x) * smoothXY;
    this.camPos.y += (ty - this.camPos.y) * smoothXY;
    this.camPos.z += (tz - this.camPos.z) * smoothZ;
    this.camLook.lerp(targetLook, Math.min(1, dt * 11.0));

    // Hard guarantee camera NEVER dips underneath steep uphill snow surface
    const minSafeCamY = getTerrainHeight(this.camPos.x, this.camPos.z) + Math.max(1.25, cfg.clearance * 0.72);
    if (this.camPos.y < minSafeCamY) {
      this.camPos.y = minSafeCamY;
    }

    // Apply subtle impact / landing camera shake
    const finalPos = this.camPos.clone();
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const amp = this.shakeStrength * (this.shakeTime / 0.42);
      finalPos.x += (Math.random() - 0.5) * amp;
      finalPos.y += (Math.random() - 0.5) * amp;
      finalPos.y = Math.max(finalPos.y, minSafeCamY - 0.35);
    }

    this.camera.position.copy(finalPos);
    this.camera.lookAt(this.camLook);

    // Subtle dynamic camera bank roll into carves & sweeping alpine canyon curves
    const targetRoll = -p.carveAngle * 0.048;
    this.camBankRoll += (targetRoll - this.camBankRoll) * Math.min(1, dt * 6.5);
    this.camera.rotateZ(this.camBankRoll);

    // Speed & steep-plunge linked dynamic FOV!
    const plungeFov = Math.max(0, (this.smoothedSlopeDeg - 32) * 0.42);
    const targetFov = cfg.baseFov + speedRatio * 15 + plungeFov + (p.speedSurgeTimer > 0 ? 4.5 : 0);
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 5.5);
    this.camera.updateProjectionMatrix();
  }

  updateLighting() {
    const p = this.p;
    const sunDir = this.terrain.sunDirUniform.value;
    // Keep crisp sun shadow frustum aligned with the dynamic solar direction
    this.sunLight.position.set(
      p.x + sunDir.x * 105,
      p.y + Math.max(48, sunDir.y * 125),
      p.z + sunDir.z * 105 - 16
    );
    this.sunLight.target.position.set(p.x, p.y - 8, p.z - 22);
    this.sunLight.target.updateMatrixWorld();

    if (this.sunSprite) {
      this.sunSprite.position.set(
        p.x + sunDir.x * 620,
        p.y + sunDir.y * 620,
        p.z + sunDir.z * 620
      );
    }
  }

  emitHudUpdate(force = false) {
    const p = this.p;
    const kmh = Math.round(Math.hypot(p.vx, p.vz) * 3.2);
    const zone = getMountainZone(this.distance);

    this.ui.onHudUpdate({
      speedKmh: this.state === 'menu' ? 0 : kmh,
      distance: Math.floor(this.distance),
      altitudeDrop: Math.floor(this.altitudeDrop),
      score: Math.floor(this.score),
      bestScore: Math.max(this.bestScore, Math.floor(this.score)),
      combo: this.combo,
      comboProgress: Math.max(0, this.comboTimer / 5.2),
      lives: p.lives,
      maxLives: p.maxLives,
      invulnerable: p.invulnTimer > 0,
      airborne: !p.grounded,
      airTime: p.airTime,
      surge: p.speedSurgeTimer > 0,
      zoneId: zone.id,
      zoneName: (t().zones[zone.id] || t().zones[1]).name,
      steepness: Math.max(12, Math.round(this.smoothedSlopeDeg)),
      force
    });
  }

  animate() {
    requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsedTime += dt;

    if (this.state === 'playing') {
      this.updatePhysics(dt);
    } else if (this.state === 'crashed') {
      this.p.crashTime += dt;
      // Slide gently to a halt in powder after impact
      this.p.vx *= Math.pow(0.08, dt);
      this.p.vz *= Math.pow(0.08, dt);
      this.p.x += this.p.vx * dt;
      this.p.z += this.p.vz * dt;
      this.p.y = getTerrainHeight(this.p.x, this.p.z);
    }

    // Recycle terrain chunks & alpine world smoothly ahead of rider
    this.terrain.update(this.p.z, (newIdx, oldIdx) => {
      this.world.onChunkRecycled(newIdx, oldIdx);
    });
    this.terrain.updateAtmosphere(
      this.distance,
      this.scene.fog,
      this.sunLight,
      this.hemiLight,
      this.elapsedTime
    );
    this.world.updateAmbientWorld(this.elapsedTime);

    // Update articulated snowboarder model
    const normal = getTerrainNormal(this.p.x, this.p.z);
    this.rider.updateVisuals(dt, {
      ...this.p,
      surfaceNormal: normal
    });

    // Update particles, falling snow, lighting & camera
    this.world.updateParticles(dt);
    this.world.updateFallingSnow(dt, this.p);
    this.updateLighting();
    this.updateCamera(dt);

    if (this.state === 'playing') {
      this.emitHudUpdate(false);
    }

    this.composer.render();
  }
}
