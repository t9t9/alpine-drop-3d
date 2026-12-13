# ALPINE DROP — 3D Steep Mountain Snowboard Game

**English** | [한국어](README.ko.md)

A 3D alpine snowboarding game built with **Three.js, WebGL PBR shaders, and procedural Web Audio**, featuring steep snow-covered mountains, dynamic landforms, big-air tricks, and an instant in-game **English / Korean (한국어)** language toggle.

![ALPINE DROP Summit Title Screen](screenshots/01_title.png)

## Gameplay Clips (640×480 · 2x Speed)

| Close Chase Carving & Cliff Drop | 360° Spin + Indy Grab Tricks | Wide Alpine Canyon Run |
| :---: | :---: | :---: |
| ![Carving 2x](screenshots/gameplay_01_carving_2x.gif) | ![Tricks 2x](screenshots/gameplay_02_tricks_2x.gif) | ![Wide View 2x](screenshots/gameplay_03_dynamic_wide_2x.gif) |

## Screenshots

| Close Chase View Carving | Slalom Speed Gate |
| :---: | :---: |
| ![Close Chase Carving](screenshots/02_carve.png) | ![Slalom Speed Gate](screenshots/03_speed_gate.png) |

| Mid-Air Indy Grab Trick | 40°+ Cliff Drop & Alpenglow |
| :---: | :---: |
| ![Mid-Air Trick](screenshots/04_big_air_trick.png) | ![Cliff Plunge](screenshots/05_cliff_drop.png) |

![Wide Alpine Panorama View](screenshots/06_wide_alpine.png)

## Core Features & Architecture

- **Dynamic Procedural Alpine Terrain (`src/terrain.js`)**
  - Endless chunk-recycled steep downhill mountain progressing through **Alpine Ridge** → **Steep Gorge** → **Black Diamond** zones with smooth atmospheric shifts from crisp morning blue to golden alpenglow.
  - Dramatic terrain variety: **40°+ terraced cornice cliff drops** every ~185m, alternating **narrow glacial chutes** and **open powder bowls**, Super-G **banked S-curves**, and sculpted central **twin-ridge snow spines**.
  - 512×512 procedural wind-swept **sastrugi snow normal, roughness, and albedo maps**, view-dependent **snow crystal micro-sparkle** shader, stratified rocky canyon cliffs, ridged-FBM distant alpine massifs, and a Rayleigh/Mie cloud sky dome.
- **PBR Lighting, IBL & Post-Processing (`src/game.js`)**
  - Procedural **PMREM alpine environment map** for crisp reflections on chrome-mirrored ski goggles, clearcoat snowboard, and metallic lift poles.
  - `EffectComposer` + `UnrealBloomPass` + `ACESFilmic` tone mapping with real-time rider-tracking directional shadows.
  - 3 switchable camera views (`C`): tight **Chase View**, low **Action View**, and panoramic **Wide View**, complete with carving bank roll and speed/slope-reactive FOV.
- **Rich Alpine World & Particle Effects (`src/world.js`)**
  - Organic 5-tier snow-draped spruce trees with bark & needle textures, fractured granite boulders, corduroy groomed snow kickers, fluttering World Cup slalom gates, warm-lit ridge chalets, and steel ski-lift pylons.
  - Custom shader billowing **powder snow spray**, recessed shaded **carve tracks**, and ambient 3D falling snow.
- **Articulated 3D Snowboarder & Beginner-Friendly Physics (`src/rider.js`, `src/game.js`)**
  - Rounded twin-tip camber board, mirrored goggles, and articulated arms (front/left arm leading downslope toward the direction of travel, back/right arm counterbalancing turns).
  - **3-Shield protection system** with smooth glancing deflection and 2.4s invulnerability after an impact, shield regeneration every 3 speed gates or new zone entry, mid-air auto-leveling, and soft rough-landing recovery (no instant game-over on missed flips).
- **Procedural Web Audio Engine (`src/audio.js`)**
  - Zero external audio assets: real-time synthesized snow-carving hiss modulated by speed & edge angle, alpine wind rush, jump pops, landing thuds, gate chords, and rising combo chimes.
- **Bilingual UI (`src/i18n.js`)**
  - Built-in **English / 한국어** toggle on both the title screen and in-game HUD.

## Controls

| Key | Action |
| :--- | :--- |
| `A / D` or `◀ / ▶` | Carve left/right · Mid-air spin (180°–720°+) |
| `W / S` or `▲ / ▼` | Aero tuck / Power brake · Mid-air frontflip / backflip |
| `Space` | Ollie jump (press at kicker lip for Super Boost) |
| `Shift` or `E` | Mid-air Indy Grab bonus |
| `C` | Cycle camera view (Chase / Action / Wide) |
| `P` or `Esc` | Pause |
| `R` | Instant restart |

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:5173/` in your browser to ride.
