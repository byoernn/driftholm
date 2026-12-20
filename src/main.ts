import * as THREE from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-compat';
import { TUNING } from './config/tuning';
import { isTouchDevice } from './input/touch';
import { Input, requestPointerLockSafe } from './input/input';
import { createIsland, decorateIsland } from './world/island';
import { createSky } from './world/sky';
import { Player } from './player/player';
import { Turret } from './turret/turret';
import { dirFromAngles } from './turret/turretLogic';
import { CameraRig } from './camera/cameraRig';
import { DEG } from './core/math';
import { Targets } from './world/targets';
import { Projectiles } from './world/projectiles';
import { Hud } from './ui/hud';
import { Sfx } from './audio/audio';

type Mode = 'foot' | 'turret';

async function boot() {
  const params = new URLSearchParams(location.search);
  const testMode = params.has('test');
  await RAPIER.init();

  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: params.has('webgl') });
  const touchDevice = isTouchDevice();
  renderer.setPixelRatio(Math.min(devicePixelRatio, touchDevice ? TUNING.render.maxPixelRatioTouch : TUNING.render.maxPixelRatio));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  document.getElementById('app')!.appendChild(renderer.domElement);
  await renderer.init();
  const backendName = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(TUNING.camera.fovFoot, innerWidth / innerHeight, 0.1, 4000);
  const sky = createSky(scene, touchDevice ? TUNING.render.shadowMapSizeTouch : TUNING.render.shadowMapSize);

  // Physik
  const world = new RAPIER.World({ x: 0, y: TUNING.physics.gravity, z: 0 });

  // Heimatinsel
  const island = createIsland(3, 30, { plateau: 1.6, depth: 34 });
  scene.add(island.group);
  world.createCollider(RAPIER.ColliderDesc.trimesh(island.colliderVertices, island.colliderIndices));

  const turretSpots = [
    { x: 11, z: -9, yaw: Math.atan2(-11, 9) },
    { x: -12, z: 6, yaw: Math.atan2(12, -6) },
  ];
  const turrets = turretSpots.map((s) => {
    const p = new THREE.Vector3(s.x, island.heightAt(s.x, s.z) - 0.15, s.z);
    const t = new Turret(p, s.yaw);
    scene.add(t.group);
    world.createCollider(RAPIER.ColliderDesc.cylinder(0.75, 1.45).setTranslation(p.x, p.y + 0.75, p.z));
    world.createCollider(RAPIER.ColliderDesc.cylinder(0.6, 1.0).setTranslation(p.x, p.y + 1.8, p.z));
    return t;
  });

  const spawn = new THREE.Vector3(0, island.heightAt(0, 6) + 2, 6);
  decorateIsland(island, 11, [...turretSpots.map((s) => ({ x: s.x, z: s.z, r: 4.5 })), { x: spawn.x, z: spawn.z, r: 4 }]);
  // Bäume/Felsen bekommen einfache Collider
  island.group.children.forEach((c) => {
    if (c === island.group.children[0]) return;
    if (c.position.y < -1) return;
    world.createCollider(RAPIER.ColliderDesc.cylinder(1.0, 0.35 * c.scale.x + 0.15).setTranslation(c.position.x, c.position.y + 1, c.position.z));
  });

  const player = new Player(RAPIER, world, spawn);
  scene.add(player.mesh);

  const input = new Input(renderer.domElement);
  const rig = new CameraRig(camera);
  rig.yaw = 0;
  const targets = new Targets(scene);
  const shots = new Projectiles(scene);
  const hud = new Hud();
  hud.setBackend(backendName);
  const sfx = new Sfx();

  let mode: Mode = 'foot';
  let activeTurret = 0;
  let paused = !testMode;
  const overlay = document.getElementById('start')!;
  const canvas = renderer.domElement;
  /** Start per Maus läuft: erst entpausieren, wenn Pointer-Lock da ist (oder fehlschlägt). */
  let mouseStartPending = false;

  const showPause = () => {
    paused = true;
    mouseStartPending = false;
    input.lockOnClick = false;
    overlay.classList.remove('hidden');
    sfx.setJetpack(false);
  };
  const resume = () => {
    paused = false;
    mouseStartPending = false;
    input.lockOnClick = !input.usingTouch;
    overlay.classList.add('hidden');
    sfx.start();
  };
  overlay.addEventListener('click', () => {
    if (!paused || mouseStartPending) return;
    sfx.start(); // Audio braucht die Nutzergeste
    if (input.usingTouch) { enterFullscreenLandscape(); resume(); return; }
    mouseStartPending = true;
    // Ohne Pointer-Lock (verweigert/Fehler) trotzdem spielbar starten – Hinweis "Klicken für Mausblick" erscheint im HUD
    void requestPointerLockSafe(canvas).then(() => { if (mouseStartPending) resume(); });
  });
  if (testMode) overlay.classList.add('hidden');
  else input.lockOnClick = false;
  document.addEventListener('pointerlockchange', () => {
    // Esc gibt den Pointer-Lock frei (Browser) → Pause
    if (!document.pointerLockElement && !testMode && !paused) showPause();
  });
  /** P / Gamepad-Start pausiert bzw. setzt fort; Gamepad-A startet vom Startbildschirm. */
  const handlePause = (): boolean => {
    if (paused) {
      if (input.pressed('pause') || input.padPressed('jump')) { resume(); return true; }
    } else if (input.pressed('pause')) {
      showPause();
      if (document.pointerLockElement) document.exitPointerLock();
      return true;
    }
    return false;
  };

  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  const castDistance = (o: THREE.Vector3, d: THREE.Vector3, max: number) => {
    ray.origin = { x: o.x, y: o.y, z: o.z };
    ray.dir = { x: d.x, y: d.y, z: d.z };
    const hit = world.castRay(ray, max, true, undefined, undefined, player.collider);
    return hit ? hit.timeOfImpact : max;
  };

  const feet = new THREE.Vector3();
  const nearestTurret = (): number => {
    player.getPosition(feet);
    feet.y -= TUNING.player.halfHeight + TUNING.player.radius;
    let best = -1, bestD = Infinity;
    turrets.forEach((t, i) => {
      const d = t.reach(feet);
      if (d >= 0 && d < bestD) { best = i; bestD = d; }
    });
    return best;
  };

  const enterTurret = (i: number) => {
    rig.startTransition();
    mode = 'turret';
    activeTurret = i;
    player.mesh.visible = false;
    sfx.click();
  };
  const exitTurret = () => {
    const t = turrets[activeTurret];
    rig.startTransition();
    mode = 'foot';
    player.setPosition(t.exitPoint(island.heightAt));
    rig.yaw = t.state.aimYaw; rig.pitch = TUNING.camera.exitPitch;
    player.mesh.visible = true;
    sfx.click();
  };

  let acc = 0;
  let time = 0;
  /** geglättete Frame-Zeit; fps = 1 / avgDt (nicht Mittel der Kehrwerte) */
  let avgDt = 1 / 60;
  let last = performance.now();
  /** Sprung-Flanke bis zum nächsten tatsächlich laufenden Fixed-Step puffern (120/144 Hz: Frames ohne Substep) */
  let jumpEdge = false;
  const tmp = new THREE.Vector3();
  const barrelDir = new THREE.Vector3();
  const sunDir = new THREE.Vector3(-0.55, 0.42, -0.72).normalize().multiplyScalar(120);

  const frame = (now: number) => {
    const raw = Math.max(0, (now - last) / 1000);
    last = now;
    if (raw > 0) avgDt += (raw - avgDt) * TUNING.debug.fpsSmoothing;
    tick(Math.min(0.1, raw));
  };

  const tick = (dt: number, draw = true) => {
    input.poll(dt, mode === 'turret' ? TUNING.turret.aimSensitivity : TUNING.camera.mouseSensitivity,
      mode === 'turret' ? TUNING.touch.aimSensitivity : TUNING.touch.lookSensitivity);
    // im Umschalt-Frame keine Spieleingaben auswerten (A zum Starten soll nicht springen)
    const toggled = handlePause();
    // gepufferte Sprungflanke darf keine Pause überleben
    if (paused || toggled) jumpEdge = false;
    if (!paused && !toggled) {
      time += dt;
      // Moduswechsel
      if (input.pressed('interact')) {
        if (mode === 'foot') { const i = nearestTurret(); if (i >= 0 && !player.dead) enterTurret(i); }
        else exitTurret();
      }
      if (mode === 'turret' && input.pressed('nextTurret') && turrets.length > 1) {
        rig.startTransition();
        activeTurret = (activeTurret + 1) % turrets.length;
        sfx.click();
      }

      if (mode === 'foot') rig.look(input.look.x, input.look.y);
      else turrets[activeTurret].aim(input.look.x, input.look.y);

      // Feste Physikschritte
      if (mode === 'foot') { if (input.pressed('jump')) jumpEdge = true; }
      else jumpEdge = false;
      acc += dt;
      const h = TUNING.physics.fixedStep;
      while (acc >= h) {
        if (mode === 'foot') {
          player.fixedStep(h, input.move, rig.yaw, input.held('sprint'), jumpEdge, input.held('jump'));
          jumpEdge = false;
        }
        turrets.forEach((t, i) => {
          const shot = t.step(h, mode === 'turret' && i === activeTurret && input.held('fire'));
          if (shot) {
            shots.fire(shot.origin, shot.dir);
            rig.addKick(TUNING.turret.recoilKickDeg * DEG);
            rig.addShake(TUNING.camera.shakePerShot);
            sfx.shot();
          }
        });
        player.beforePhysics();
        world.step();
        player.afterPhysics();
        acc -= h;
      }

      // Darstellung zwischen den letzten beiden Physikzuständen interpolieren
      player.update(dt, acc / h);
      turrets.forEach((t) => t.sync());
      targets.update(dt, time);
      shots.update(dt, (a, b) => {
        const hit = targets.hitTest(a, b);
        if (hit) { hud.showHit(); sfx.hit(); rig.addShake(TUNING.camera.shakePerHit); return true; }
        return false;
      });
    }
    sfx.setJetpack(!paused && mode === 'foot' && !player.dead && player.state.jetpackActive);
    sky.update(time);

    // Kamera
    let barrel: { x: number; y: number } | null = null;
    if (mode === 'foot') {
      rig.apply(rig.footPose(player.renderPosition, castDistance, dt), dt);
    } else {
      const t = turrets[activeTurret];
      const zoom = input.held('aim');
      rig.apply(rig.turretPose(t.getPivot(), t.state.aimYaw, t.state.aimPitch, zoom), dt);
      const [x, y, z] = dirFromAngles(t.state.yaw, t.state.pitch);
      tmp.copy(t.getPivot()).add(barrelDir.set(x, y, z).multiplyScalar(150)).project(camera);
      barrel = { x: tmp.x * innerWidth / 2, y: -tmp.y * innerHeight / 2 };
    }

    // Schatten folgen dem Geschehen
    const focus = mode === 'foot' ? player.renderPosition : turrets[activeTurret].group.position;
    sky.sun.target.position.copy(focus);
    sky.sun.position.copy(focus).add(sunDir);

    // Kontexthinweise
    const pad = input.usingGamepad;
    const nearForTouch = mode === 'foot' ? nearestTurret() : -1;
    input.touch.update({
      mode, paused,
      interactLabel: player.dead ? '' : mode === 'turret' ? 'Aussteigen' : nearForTouch >= 0 ? 'Turm besetzen' : '',
    });
    const key = (k: string, p: string) => `<kbd>${pad ? p : k}</kbd>`;
    const lockHint = !testMode && !paused && !pad && !input.usingTouch && !input.pointerLocked ? `<kbd>Klick</kbd> Klicken für Mausblick<br>` : '';
    if (input.usingTouch) {
      hud.setHint('');
    } else if (mode === 'foot') {
      const near = nearForTouch;
      hud.setHint(lockHint + (near >= 0
        ? `${key('E', 'Y')} Geschützturm besetzen`
        : `${key('WASD', 'L')} Laufen · ${key('Leertaste', 'A')} Springen (halten: Jetpack) · ${key('Shift', 'L3')} Sprinten`));
    } else {
      hud.setHint(lockHint + `${key('Maus', 'R')} Zielen · ${key('LMB', 'RT')} Feuer · ${key('RMB', 'LT')} Zoom · ${key('Q', 'LB/RB')} Nächster Turm · ${key('E', 'Y')} Aussteigen`);
    }
    const t = turrets[activeTurret];
    hud.update(dt, { mode, fuel: player.state.fuel, heat: t.heatRatio, overheated: t.isOverheated, score: targets.score, barrel, gamepad: pad });

    if (draw) renderer.render(scene, camera);
    input.endFrame();
  };

  renderer.setAnimationLoop(frame);

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  // Debug-API für QA (Playwright)
  (window as unknown as { __driftholm: unknown }).__driftholm = {
    backend: backendName,
    state: () => {
      const p = player.position, t = turrets[activeTurret];
      return {
        mode, fps: Math.round(1 / avgDt), time,
        player: { x: p.x, y: p.y, z: p.z, vx: player.state.vx, vy: player.state.vy, vz: player.state.vz, grounded: player.state.grounded, fuel: player.state.fuel, jetpack: player.state.jetpackActive, dead: player.dead },
        turret: { index: activeTurret, yaw: t.state.yaw, pitch: t.state.pitch, aimYaw: t.state.aimYaw, aimPitch: t.state.aimPitch, heat: t.state.heat, overheated: t.state.overheated },
        camera: {
          fov: camera.fov, transitioning: rig.transitioning, yaw: rig.yaw, pitch: rig.pitch,
          position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
          quaternion: { x: camera.quaternion.x, y: camera.quaternion.y, z: camera.quaternion.z, w: camera.quaternion.w },
        },
        score: targets.score, shots: shots.count, paused,
        nearTurret: nearestTurret(),
      };
    },
    press: (code: string) => input.simulate(code, true),
    release: (code: string) => input.simulate(code, false),
    look: (dx: number, dy: number) => input.simulateLook(dx, dy),
    /** Simuliert n Frames mit festem dt (unabhängig von der echten Bildrate). */
    /** Rendert nur den letzten Frame – Simulation bleibt identisch, Tests laufen ohne GPU schnell. */
    advance: (frames: number, dt = 1 / 60) => { for (let i = 0; i < frames; i++) tick(dt, i === frames - 1); },
    stopLoop: () => renderer.setAnimationLoop(null),
    startLoop: () => { last = performance.now(); renderer.setAnimationLoop(frame); },
    teleport: (x: number, y: number, z: number) => player.setPosition(new THREE.Vector3(x, y, z)),
    /** Übungsziele: Position und Zustand */
    targets: () => targets.snapshot(),
    turretPositions: () => turrets.map((t) => ({ x: t.group.position.x, y: t.group.position.y, z: t.group.position.z })),
    tuning: TUNING,
  };
}

/** Auf dem Smartphone: Vollbild und Querformat (wo der Browser es erlaubt). */
function enterFullscreenLandscape() {
  const el = document.documentElement;
  const req = el.requestFullscreen?.bind(el);
  if (!req || document.fullscreenElement) return;
  req({ navigationUI: 'hide' })
    .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
    .catch(() => { /* iOS/Desktop: kein Vollbild/Lock – egal */ });
}

boot().catch((e) => {
  console.error(e);
  const el = document.getElementById('error');
  if (el) { el.textContent = 'Fehler beim Start: ' + (e?.message ?? e); el.style.display = 'block'; }
});
