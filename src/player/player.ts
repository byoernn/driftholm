import { FOOT_QUERY_GROUPS } from '../core/physicsGroups';
import * as THREE from 'three/webgpu';
import type RAPIER_T from '@dimforge/rapier3d-compat';
import { TUNING } from '../config/tuning';
import { angleDelta, DEG } from '../core/math';
import { artHooks } from '../art/hooks';
import { createMoveState, resetMoveState, stepMovement, type MoveInput } from './movement';

type R = typeof RAPIER_T;

/** Spielfigur: Rapier-Kinematik-Controller + stilisiertes Modell. */
export class Player {
  readonly mesh = new THREE.Group();
  readonly state = createMoveState();
  readonly body: RAPIER_T.RigidBody;
  readonly collider: RAPIER_T.Collider;
  private controller: RAPIER_T.KinematicCharacterController;
  private facing = 0;
  private flame: THREE.Object3D;
  /** M8 ?art=neu: Gelenkposen der neuen Figur */
  private pose: ((phase: number, move: number, grounded: boolean, jet: boolean, vy: number, dt: number) => void) | null = null;
  private bodyMesh: THREE.Group;
  private walkPhase = 0;
  private spawn = new THREE.Vector3();
  dead = false;
  private deadTimer = 0;
  /** Physik-Position vor/nach dem letzten world.step (für Interpolation) */
  private prevPos = new THREE.Vector3();
  private currPos = new THREE.Vector3();
  /** interpolierte Darstellungsposition (Mesh, Kameraziel) */
  readonly renderPosition = new THREE.Vector3();
  private inp: MoveInput = { dirX: 0, dirZ: 0, sprint: false, jumpPressed: false, jumpHeld: false };

  constructor(R: R, private world: RAPIER_T.World, spawn: THREE.Vector3) {
    const P = TUNING.player;
    this.spawn.copy(spawn);
    this.prevPos.copy(spawn); this.currPos.copy(spawn); this.renderPosition.copy(spawn);
    this.body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y, spawn.z));
    this.collider = world.createCollider(R.ColliderDesc.capsule(P.halfHeight, P.radius), this.body);
    const C = P.controller;
    this.controller = world.createCharacterController(C.offset);
    this.controller.enableAutostep(C.autostepMaxHeight, C.autostepMinWidth, true);
    this.controller.enableSnapToGround(C.snapToGround);
    this.controller.setMaxSlopeClimbAngle(C.maxSlopeClimbDeg * DEG);
    this.controller.setMinSlopeSlideAngle(C.minSlopeSlideDeg * DEG);
    this.controller.setApplyImpulsesToDynamicBodies(true);

    this.bodyMesh = new THREE.Group();
    const art = artHooks.player?.();
    if (art) {
      // M8 ?art=neu: Figur „Bastler“ (Füße bei 0, Blick −Z) mit Gelenkposen
      this.bodyMesh.add(art.body as THREE.Object3D);
      this.flame = art.flame as THREE.Object3D;
      this.pose = art.pose;
      this.bodyMesh.position.y = -(P.halfHeight + P.radius);
      // M10: gleichmäßig skaliert (Füße bei 0 → bleiben auf dem Kapselboden); Flamme und Gelenke skalieren mit
      this.bodyMesh.scale.setScalar(P.modelScale);
      this.mesh.add(this.bodyMesh);
      return;
    }
    // Modell: Abenteurer:in mit Fliegerjacke, Schal und Rückentriebwerk
    const flat = (c: string) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.8 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.5, 3, 8), flat('#2f6f8a'));
    torso.position.y = 0.95;
    const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.45, 3, 6), flat('#4a3b2e'));
    legs.position.y = 0.45;
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), flat('#e8b48a'));
    head.position.y = 1.55;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), flat('#7a4a2a'));
    cap.position.y = 1.58;
    const goggles = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 12), flat('#d9a441'));
    goggles.position.set(0, 1.66, 0); goggles.rotation.x = Math.PI / 2 - 0.2;
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.07, 6, 10), flat('#c8452f'));
    scarf.position.y = 1.32; scarf.rotation.x = Math.PI / 2;
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.22), flat('#8c6a3c'));
    pack.position.set(0, 1.0, 0.32);
    const nozzleMat = flat('#b8b0a0');
    const n1 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.22, 8), nozzleMat); n1.position.set(-0.12, 0.7, 0.36);
    const n2 = n1.clone(); n2.position.x = 0.12;
    this.flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.6, 8), new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.85 }));
    this.flame.position.set(0, 0.35, 0.36); this.flame.rotation.x = Math.PI;
    this.bodyMesh.add(legs, torso, head, cap, goggles, scarf, pack, n1, n2, this.flame);
    this.bodyMesh.position.y = -(P.halfHeight + P.radius);
    this.bodyMesh.scale.setScalar(P.modelScale);
    this.bodyMesh.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    this.mesh.add(this.bodyMesh);
  }

  /** Physik-Position nach dem letzten Schritt (gecacht, nicht verändern). */
  get position(): THREE.Vector3 { return this.currPos; }

  getPosition(out: THREE.Vector3): THREE.Vector3 { return out.copy(this.currPos); }

  /** Blickrichtung der Figur (Gierwinkel; vorne = (−sin, −cos)). */
  get facingYaw(): number { return this.facing; }

  setPosition(p: { x: number; y: number; z: number }) {
    this.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
    this.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
    this.state.vx = this.state.vy = this.state.vz = 0;
    // kein Interpolations-Schlieren über den Teleport
    this.prevPos.set(p.x, p.y, p.z); this.currPos.copy(this.prevPos); this.renderPosition.copy(this.prevPos);
  }

  /** M5: mit einer bewegten Ankerinsel mitnehmen (verschiebt, ohne die Geschwindigkeit zu löschen). */
  shift(dx: number, dy: number, dz: number) {
    const n = this.body.nextTranslation();
    this.body.setNextKinematicTranslation({ x: n.x + dx, y: n.y + dy, z: n.z + dz });
  }

  /** Vor world.step aufrufen. */
  beforePhysics() { this.prevPos.copy(this.currPos); }

  /** Nach world.step aufrufen. */
  afterPhysics() {
    const t = this.body.translation();
    this.currPos.set(t.x, t.y, t.z);
  }

  private respawn() {
    this.dead = false;
    resetMoveState(this.state);
    this.setPosition(this.spawn);
  }

  /** M7 4.2: Böen-Beschleunigung (m/s², Welt xz) – vom Spiel je Schritt aus dem Sturm gesetzt; wirkt nur in der Luft */
  gustX = 0; gustZ = 0;
  /** M9 4.2: Thermik-Anteil 0..1 und Stufenfaktor – vom Spiel je Schritt aus der Glut gesetzt; wirkt nur in der Luft */
  liftFrac = 0; liftMul = 1;
  /** M7 4.3: sanfter Schubs vom Blitz weg – Restzeit (s) und Geschwindigkeit (m/s, Welt xz); läuft über den Controller (kein Sturz) */
  private nudgeT = 0; private nudgeVx = 0; private nudgeVz = 0;
  nudge(nx: number, nz: number, dist: number, time = 0.25) {
    if (this.dead) return;
    this.nudgeT = time; this.nudgeVx = nx * dist / time; this.nudgeVz = nz * dist / time;
  }

  /** Ein fester Physikschritt. camYaw bestimmt, was "vorne" ist. */
  fixedStep(dt: number, move: { x: number; y: number }, camYaw: number, sprint: boolean, jumpPressed: boolean, jumpHeld: boolean) {
    if (this.dead) {
      this.deadTimer -= dt;
      if (this.deadTimer <= 0) this.respawn();
      return;
    }
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    const inp = this.inp;
    inp.dirX = rx * move.x + fx * move.y;
    inp.dirZ = rz * move.x + fz * move.y;
    inp.sprint = sprint; inp.jumpPressed = jumpPressed; inp.jumpHeld = jumpHeld;
    inp.gustX = this.gustX; inp.gustZ = this.gustZ;
    inp.liftFrac = this.liftFrac; inp.liftMul = this.liftMul;
    const res = stepMovement(this.state, inp, dt, this.controller.computedGrounded());
    if (this.nudgeT > 0) {
      const k = Math.min(dt, this.nudgeT);
      this.nudgeT -= dt;
      res.dx += this.nudgeVx * k; res.dz += this.nudgeVz * k;
    }
    this.controller.computeColliderMovement(this.collider, { x: res.dx, y: res.dy, z: res.dz }, undefined, FOOT_QUERY_GROUPS);
    const m = this.controller.computedMovement();
    // Decke getroffen -> vertikale Geschwindigkeit kappen
    if (res.dy > 0 && m.y < res.dy * TUNING.player.controller.ceilingHitRatio) this.state.vy = Math.min(this.state.vy, 0);
    const t = this.body.translation();
    this.body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });

    if (t.y < TUNING.player.killY) {
      this.dead = true;
      this.deadTimer = TUNING.player.respawnDelay;
      // Bewegungszustand zurücksetzen: kein Jetpack/Sound/Flamme während der Wartezeit
      this.state.vx = this.state.vy = this.state.vz = 0;
      this.state.jetpackActive = false;
      this.state.jetLatched = false;
      this.body.setNextKinematicTranslation(t);
    }
  }

  /** Visuelles Update pro Frame (Interpolation, Animation). */
  update(dt: number, alpha: number) {
    this.renderPosition.lerpVectors(this.prevPos, this.currPos, alpha);
    this.mesh.position.copy(this.renderPosition);
    const s = this.state;
    const P = TUNING.player;
    const speed = Math.hypot(s.vx, s.vz);
    if (speed > 0.3) {
      const target = Math.atan2(-s.vx, -s.vz);
      const d = angleDelta(this.facing, target);
      const maxTurn = P.turnSpeedDeg * DEG * dt;
      this.facing += Math.max(-maxTurn, Math.min(maxTurn, d));
    }
    this.bodyMesh.rotation.y = this.facing;
    // Lauf-Wippen und Neigung
    this.walkPhase += dt * speed * P.walkBobFreq;
    const bob = s.grounded ? Math.abs(Math.sin(this.walkPhase)) * P.walkBobHeight * Math.min(1, speed / P.walkBobFullSpeed) : 0;
    this.bodyMesh.position.y = -(P.halfHeight + P.radius) + bob;
    this.bodyMesh.rotation.x = s.grounded ? -Math.min(P.leanMax, speed * P.leanPerSpeed) : 0;
    this.flame.visible = s.jetpackActive;
    if (s.jetpackActive) this.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
    this.pose?.(this.walkPhase, Math.min(1, speed / P.walkBobFullSpeed), s.grounded, s.jetpackActive, s.vy, dt);
  }
}
