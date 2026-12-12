import * as THREE from 'three';

function createBoardTopsheetTexture() {
  const w = 128, h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Deep carbon graphite base
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(0.5, '#1e293b');
  bg.addColorStop(1, '#090f1d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Diagonal alpine racing chevron graphic
  ctx.fillStyle = '#ff4b1a';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.18);
  ctx.lineTo(w, h * 0.34);
  ctx.lineTo(w, h * 0.56);
  ctx.lineTo(0, h * 0.40);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.44);
  ctx.lineTo(w, h * 0.60);
  ctx.lineTo(w, h * 0.66);
  ctx.lineTo(0, h * 0.50);
  ctx.closePath();
  ctx.fill();

  // Subtle center spine accent
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(w * 0.48, 20, w * 0.04, h - 40);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFabricRoughnessTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Subtle technical ripstop nylon weave pattern
      const weave = ((x % 4 === 0 || y % 4 === 0) ? 14 : 0) + ((x + y) % 2) * 8;
      const v = 135 + weave;
      const idx = (y * size + x) * 4;
      img.data[idx] = v;
      img.data[idx + 1] = v;
      img.data[idx + 2] = v;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

export class SnowboardRider {
  constructor(scene) {
    this.root = new THREE.Group();
    this.slopeAlign = new THREE.Group();
    this.trickPivot = new THREE.Group();
    this.carveLean = new THREE.Group();

    this.root.add(this.slopeAlign);
    this.slopeAlign.add(this.trickPivot);
    this.trickPivot.add(this.carveLean);

    this.fabricTex = createFabricRoughnessTexture();
    this.buildBoard();
    this.buildBody();
    scene.add(this.root);

    this.scarfWaveTime = 0;
  }

  buildBoard() {
    this.boardGroup = new THREE.Group();
    const topTex = createBoardTopsheetTexture();

    // Sculpted rounded twin-tip snowboard shape with waist sidecut
    const shape = new THREE.Shape();
    const hw = 0.235;
    const waist = 0.205;
    const hl = 0.92;
    shape.moveTo(0, -hl);
    shape.bezierCurveTo(hw, -hl, hw, -hl * 0.65, waist, 0);
    shape.bezierCurveTo(hw, hl * 0.65, hw, hl, 0, hl);
    shape.bezierCurveTo(-hw, hl, -hw, hl * 0.65, -waist, 0);
    shape.bezierCurveTo(-hw, -hl * 0.65, -hw, -hl, 0, -hl);

    const deckGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.014,
      bevelSegments: 3,
      curveSegments: 16
    });
    deckGeo.rotateX(Math.PI / 2);

    // Bend upturned nose & tail rockers smoothly on the board geometry!
    const pos = deckGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const bz = pos.getZ(i);
      const absZ = Math.abs(bz);
      if (absZ > 0.62) {
        const t = (absZ - 0.62) / 0.34;
        const lift = t * t * 0.14;
        pos.setY(i, pos.getY(i) + lift);
      }
    }
    deckGeo.computeVertexNormals();

    const matTop = new THREE.MeshPhysicalMaterial({
      map: topTex,
      roughness: 0.24,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.35
    });
    const matSteelEdge = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.2,
      metalness: 0.9
    });

    const deck = new THREE.Mesh(deckGeo, [matTop, matSteelEdge]);
    deck.position.y = 0.075;
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.boardGroup.add(deck);

    // Detailed snowboard bindings with high-backs & ankle straps
    const matBinding = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.48, metalness: 0.2 });
    const matStrap = new THREE.MeshStandardMaterial({ color: '#ff4b1a', roughness: 0.55 });
    for (const bz of [-0.36, 0.36]) {
      const bGroup = new THREE.Group();
      bGroup.position.set(0, 0.095, bz);
      bGroup.rotation.y = bz < 0 ? 0.3 : -0.18;

      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.22), matBinding);
      bGroup.add(plate);

      const highback = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.2), matBinding);
      highback.position.set(-0.14, 0.13, 0);
      highback.rotation.z = 0.16;
      bGroup.add(highback);

      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 6, 12, Math.PI), matStrap);
      strap.position.set(0.02, 0.08, 0);
      strap.rotation.y = Math.PI / 2;
      bGroup.add(strap);

      this.boardGroup.add(bGroup);
    }

    this.carveLean.add(this.boardGroup);
  }

  buildBody() {
    const matJacket = new THREE.MeshStandardMaterial({
      color: '#e84517',
      roughnessMap: this.fabricTex,
      roughness: 0.68,
      metalness: 0.04
    });
    const matJacketDark = new THREE.MeshStandardMaterial({
      color: '#111b2a',
      roughnessMap: this.fabricTex,
      roughness: 0.72,
      metalness: 0.06
    });
    const matPants = new THREE.MeshStandardMaterial({
      color: '#1c2738',
      roughnessMap: this.fabricTex,
      roughness: 0.78,
      metalness: 0.02
    });
    const matBoots = new THREE.MeshStandardMaterial({ color: '#0c121e', roughness: 0.45, metalness: 0.12 });
    const matHelmet = new THREE.MeshPhysicalMaterial({
      color: '#f1f5f9',
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12
    });
    // Chrome-iridium ski goggles reflecting the live alpine sky!
    const matGoggles = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      emissive: '#0369a1',
      emissiveIntensity: 0.18,
      roughness: 0.05,
      metalness: 0.95,
      clearcoat: 1.0,
      envMapIntensity: 1.9
    });
    const matGoggleFrame = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 });
    const matGaiter = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.88 });
    const matScarf = new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.78 });
    const matReflective = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      emissive: '#38bdf8',
      emissiveIntensity: 0.3,
      roughness: 0.25,
      metalness: 0.7
    });

    this.riderPivot = new THREE.Group();
    this.carveLean.add(this.riderPivot);

    // Sculpted snowboard boots
    const bootGeo = new THREE.CapsuleGeometry(0.105, 0.14, 6, 12);
    const frontBoot = new THREE.Mesh(bootGeo, matBoots);
    frontBoot.position.set(0.02, 0.21, -0.36);
    frontBoot.rotation.z = Math.PI * 0.42;
    frontBoot.castShadow = true;
    this.riderPivot.add(frontBoot);

    const backBoot = new THREE.Mesh(bootGeo, matBoots);
    backBoot.position.set(0.02, 0.21, 0.36);
    backBoot.rotation.z = Math.PI * 0.42;
    backBoot.castShadow = true;
    this.riderPivot.add(backBoot);

    // Smooth capsule legs (snow pants with knee articulation)
    const legGeo = new THREE.CapsuleGeometry(0.115, 0.36, 8, 12);
    this.frontLeg = new THREE.Mesh(legGeo, matPants);
    this.frontLeg.position.set(0, 0.52, -0.30);
    this.frontLeg.rotation.x = 0.22;
    this.frontLeg.castShadow = true;
    this.riderPivot.add(this.frontLeg);

    this.backLeg = new THREE.Mesh(legGeo, matPants);
    this.backLeg.position.set(0, 0.52, 0.30);
    this.backLeg.rotation.x = -0.22;
    this.backLeg.castShadow = true;
    this.riderPivot.add(this.backLeg);

    // Upper body pivot
    this.upperBody = new THREE.Group();
    this.upperBody.position.set(0, 0.78, 0);
    this.riderPivot.add(this.upperBody);

    // Rounded pelvis & lower jacket hem
    const hips = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.22, 8, 14), matPants);
    hips.rotation.x = Math.PI / 2;
    hips.position.set(0, 0.03, 0);
    hips.castShadow = true;
    this.upperBody.add(hips);

    // Tailored insulated hardshell ski jacket torso
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.225, 0.34, 10, 16), matJacket);
    torso.scale.set(0.92, 1.0, 1.15);
    torso.position.set(0, 0.41, 0);
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.upperBody.add(torso);

    // Shoulder reinforcement yoke (authentic alpine hardshell styling)
    const yoke = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.28, 8, 14), matJacketDark);
    yoke.rotation.x = Math.PI / 2;
    yoke.position.set(0, 0.65, 0);
    yoke.castShadow = true;
    this.upperBody.add(yoke);

    // Raised alpine jacket hood collar behind neck
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 0.16, 14), matJacket);
    hood.position.set(-0.04, 0.78, 0.02);
    hood.rotation.z = 0.2;
    this.upperBody.add(hood);

    // Technical backcountry avalanche backpack (smooth rounded silhouette + straps + reflective strip)
    const packGroup = new THREE.Group();
    packGroup.position.set(-0.24, 0.43, 0.02);
    const packBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.28, 8, 14), matJacketDark);
    packBody.scale.set(0.75, 1.0, 1.3);
    packBody.castShadow = true;
    packGroup.add(packBody);

    const packStripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.08), matReflective);
    packStripe.position.set(-0.105, 0.02, 0);
    packGroup.add(packStripe);
    this.upperBody.add(packGroup);

    // Head + Neck Gaiter + Aerodynamic Helmet + Mirrored Ski Goggles
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0.02, 0.96, -0.04);
    this.upperBody.add(this.headGroup);

    const headBase = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 14), matGaiter);
    headBase.castShadow = true;
    this.headGroup.add(headBase);

    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.212, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.64),
      matHelmet
    );
    helmet.position.y = 0.025;
    helmet.castShadow = true;
    this.headGroup.add(helmet);

    // Goggle strap wrapping cleanly around helmet
    const goggleStrap = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.028, 8, 24), matGoggleFrame);
    goggleStrap.rotation.x = Math.PI / 2;
    goggleStrap.position.y = 0.035;
    this.headGroup.add(goggleStrap);

    // Curved chrome-mirrored ski goggle lens
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.205, 0.205, 0.105, 18, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
      matGoggles
    );
    lens.position.set(0, 0.03, -0.015);
    lens.rotation.y = Math.PI;
    this.headGroup.add(lens);

    // Multi-segment wind-flowing alpine scarf
    this.scarf = new THREE.Group();
    this.scarf.position.set(-0.08, 0.76, 0.12);
    const scarfSeg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.28, 6, 8), matScarf);
    scarfSeg1.rotation.x = Math.PI / 2;
    scarfSeg1.position.set(0, 0, 0.16);
    this.scarf.add(scarfSeg1);

    this.scarfTip = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.32, 6, 8), matScarf);
    this.scarfTip.rotation.x = Math.PI / 2;
    this.scarfTip.position.set(0, -0.02, 0.44);
    this.scarf.add(this.scarfTip);
    this.upperBody.add(this.scarf);

    // Sculpted articulated arms (smooth shoulder + upper arm + elbow joint + forearm + alpine glove)
    const shoulderGeo = new THREE.SphereGeometry(0.078, 10, 8);
    const elbowGeo = new THREE.SphereGeometry(0.066, 10, 8);
    const armUpperGeo = new THREE.CapsuleGeometry(0.07, 0.21, 6, 10);
    const armForeGeo = new THREE.CapsuleGeometry(0.06, 0.21, 6, 10);
    const gloveGeo = new THREE.SphereGeometry(0.08, 10, 8);

    this.frontArm = new THREE.Group();
    this.frontArm.position.set(0.0, 0.63, -0.25);
    const fShoulder = new THREE.Mesh(shoulderGeo, matJacketDark);
    const fUpper = new THREE.Mesh(armUpperGeo, matJacket);
    fUpper.position.y = -0.14;
    fUpper.castShadow = true;
    this.frontForearm = new THREE.Group();
    this.frontForearm.position.set(0, -0.28, 0);
    const fElbow = new THREE.Mesh(elbowGeo, matJacket);
    const fFore = new THREE.Mesh(armForeGeo, matJacket);
    fFore.position.y = -0.13;
    fFore.castShadow = true;
    const fGlove = new THREE.Mesh(gloveGeo, matJacketDark);
    fGlove.position.y = -0.28;
    fGlove.castShadow = true;
    this.frontForearm.add(fElbow, fFore, fGlove);
    this.frontArm.add(fShoulder, fUpper, this.frontForearm);
    this.upperBody.add(this.frontArm);

    this.backArm = new THREE.Group();
    this.backArm.position.set(0.0, 0.63, 0.25);
    const bShoulder = new THREE.Mesh(shoulderGeo, matJacketDark);
    const bUpper = new THREE.Mesh(armUpperGeo, matJacket);
    bUpper.position.y = -0.14;
    bUpper.castShadow = true;
    this.backForearm = new THREE.Group();
    this.backForearm.position.set(0, -0.28, 0);
    const bElbow = new THREE.Mesh(elbowGeo, matJacket);
    const bFore = new THREE.Mesh(armForeGeo, matJacket);
    bFore.position.y = -0.13;
    bFore.castShadow = true;
    const bGlove = new THREE.Mesh(gloveGeo, matJacketDark);
    bGlove.position.y = -0.28;
    bGlove.castShadow = true;
    this.backForearm.add(bElbow, bFore, bGlove);
    this.backArm.add(bShoulder, bUpper, this.backForearm);
    this.upperBody.add(this.backArm);
  }

  updateVisuals(dt, state) {
    const {
      x,
      y,
      z,
      heading,
      carveAngle,
      crouch,
      braking,
      grounded,
      spinAngle,
      flipAngle,
      grabbing,
      speed,
      landingSquash,
      surfaceNormal,
      invulnTimer,
      crashed,
      crashTime
    } = state;

    this.root.position.set(x, y, z);
    // Crisp visual flicker during post-bump invulnerability protection
    this.root.visible = invulnTimer > 0 ? Math.floor(invulnTimer * 14) % 2 === 0 : true;

    const targetQuat = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    if (grounded && surfaceNormal) {
      targetQuat.setFromUnitVectors(up, surfaceNormal);
    } else {
      targetQuat.identity();
    }
    this.slopeAlign.quaternion.slerp(targetQuat, Math.min(1, dt * (grounded ? 14 : 4)));

    this.trickPivot.rotation.order = 'YXZ';
    if (crashed) {
      this.trickPivot.rotation.y = heading + crashTime * 2.2;
      this.trickPivot.rotation.x = Math.min(Math.PI * 0.48, crashTime * 3.8);
      this.trickPivot.rotation.z = Math.sin(crashTime * 6) * 0.6;
    } else {
      const brakeYaw = braking && grounded ? 0.68 * Math.sign(carveAngle || 1) : 0;
      this.trickPivot.rotation.y = heading + spinAngle + brakeYaw;
      this.trickPivot.rotation.x = flipAngle;
      this.trickPivot.rotation.z = 0;
    }

    const targetLean = grounded ? -carveAngle * 0.64 : -carveAngle * 0.25;
    this.carveLean.rotation.z += (targetLean - this.carveLean.rotation.z) * Math.min(1, dt * 12);

    const squash = Math.max(crouch * 0.34, landingSquash * 0.32, grabbing ? 0.35 : 0);
    this.upperBody.position.y = 0.78 - squash * 0.54;
    this.upperBody.rotation.z = crouch * 0.24 + (grabbing ? 0.36 : 0) - carveAngle * 0.14;
    this.upperBody.rotation.x = crouch * 0.20;
    this.upperBody.rotation.y = -carveAngle * 0.32;

    this.frontLeg.scale.y = 1 - squash * 0.42;
    this.backLeg.scale.y = 1 - squash * 0.42;
    this.frontLeg.position.y = 0.52 - squash * 0.16;
    this.backLeg.position.y = 0.52 - squash * 0.16;

    // Smoothly choreographed wide snowboarding balance arm stance + reactive left/right steering!
    // Right-hand rule on arms extending along -Y:
    //   rotX > 0 swings FORWARD (-Z nose), rotX < 0 swings BACKWARD (+Z tail)
    //   rotZ > 0 raises OUT RIGHT (+X),    rotZ < 0 raises OUT LEFT (-X)
    const armLerp = Math.min(1, dt * 11);
    const balanceWave = Math.sin(this.scarfWaveTime * 0.45) * 0.06;

    if (grabbing && !grounded) {
      // Stylish Indy Grab: back arm reaches down to board edge, front arm flings wide high for style!
      this.frontArm.rotation.x += (0.48 - this.frontArm.rotation.x) * armLerp;
      this.frontArm.rotation.z += (-1.32 - this.frontArm.rotation.z) * armLerp;
      this.frontForearm.rotation.z += (-0.28 - this.frontForearm.rotation.z) * armLerp;
      this.frontForearm.rotation.x += (0.22 - this.frontForearm.rotation.x) * armLerp;

      this.backArm.rotation.x += (0.32 - this.backArm.rotation.x) * armLerp;
      this.backArm.rotation.z += (0.28 - this.backArm.rotation.z) * armLerp;
      this.backForearm.rotation.z += (0.24 - this.backForearm.rotation.z) * armLerp;
      this.backForearm.rotation.x += (0.45 - this.backForearm.rotation.x) * armLerp;

      this.boardGroup.rotation.z += (0.24 - this.boardGroup.rotation.z) * armLerp;
    } else {
      this.boardGroup.rotation.z += (0 - this.boardGroup.rotation.z) * Math.min(1, dt * 10);
      const aero = crouch;
      const airSpread = grounded ? 0 : 0.24;
      const brakeSpread = braking && grounded ? 0.2 : 0;

      // Textbook snowboard stance:
      // - Front/left arm reaches naturally FORWARD toward the travel direction (-Z nose), leading left/right turns!
      // - Back/right arm holds out to the right (+X) with a relaxed elbow bend for counterbalance!
      const targetFrontX = THREE.MathUtils.clamp(
        (1.06 - aero * 0.24 + airSpread * 0.14) + carveAngle * 0.12 + balanceWave,
        0.55,
        1.32
      );
      const targetFrontZ = THREE.MathUtils.clamp(
        (-0.36 + aero * 0.12 - airSpread * 0.45) + carveAngle * 0.24,
        -0.78,
        -0.06
      );
      const targetFrontElbowZ = THREE.MathUtils.clamp(-0.10 + carveAngle * 0.06, -0.22, 0.04);
      const targetFrontElbowX = THREE.MathUtils.clamp(0.28 + aero * 0.18 - airSpread * 0.1, 0.12, 0.48);

      const targetBackX = THREE.MathUtils.clamp(
        (-0.22 + aero * 0.14 - airSpread * 0.12) + carveAngle * 0.24 - balanceWave,
        -0.52,
        0.18
      );
      const targetBackZ = THREE.MathUtils.clamp(
        (0.82 - aero * 0.34 + airSpread + brakeSpread) - carveAngle * 0.28,
        0.46,
        1.22
      );
      const targetBackElbowZ = THREE.MathUtils.clamp(0.44 + carveAngle * 0.08, 0.32, 0.58);
      const targetBackElbowX = 0.26 + aero * 0.22;

      this.frontArm.rotation.x += (targetFrontX - this.frontArm.rotation.x) * armLerp;
      this.frontArm.rotation.z += (targetFrontZ - this.frontArm.rotation.z) * armLerp;
      this.frontForearm.rotation.z += (targetFrontElbowZ - this.frontForearm.rotation.z) * armLerp;
      this.frontForearm.rotation.x += (targetFrontElbowX - this.frontForearm.rotation.x) * armLerp;

      this.backArm.rotation.x += (targetBackX - this.backArm.rotation.x) * armLerp;
      this.backArm.rotation.z += (targetBackZ - this.backArm.rotation.z) * armLerp;
      this.backForearm.rotation.z += (targetBackElbowZ - this.backForearm.rotation.z) * armLerp;
      this.backForearm.rotation.x += (targetBackElbowX - this.backForearm.rotation.x) * armLerp;
    }

    this.headGroup.rotation.y = -carveAngle * 0.35;

    this.scarfWaveTime += dt * (8 + speed * 0.36);
    this.scarf.rotation.x = 0.15 + Math.min(0.62, speed * 0.015) + Math.sin(this.scarfWaveTime) * 0.12;
    this.scarf.rotation.y = Math.cos(this.scarfWaveTime * 0.85) * 0.24;
    this.scarfTip.rotation.x = Math.sin(this.scarfWaveTime * 1.4 - 0.8) * 0.28;
  }
}
