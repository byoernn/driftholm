import * as THREE from 'three/webgpu';
import type RAPIER_T from '@dimforge/rapier3d-compat';
import { TUNING } from '../config/tuning';
import { angleDelta, DEG } from '../core/math';
import { createMoveState, stepMovement, type MoveInput } from './movement';

type R = typeof RAPIER_T;

/** Spielfigur: Rapier-Kinematik-Controller + stilisiertes Modell. */
export class Player {
  readonly mesh = new THREE.Group();
  readonly state = createMoveState();
  readonly body: RAPIER_T.RigidBody;
  readonly collider: RAPIER_T.Collider;
  private controller: RAPIER_T.KinematicCharacterController;
  private facing = 0;
  private flame: THREE.Mesh;
  private bodyMesh: THREE.Group;
  private walkPhase = 0;
  private spawn = new THREE.Vector3();
  dead = false;
  private deadTimer = 0;

  constructor(R: R, private world: RAPIER_T.World, spawn: THREE.Vector3) {
    const P = TUNING.player;
    this.spawn.copy(spawn);
    this.body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y, spawn.z));
    this.collider = world.createCollider(R.ColliderDesc.capsule(P.halfHeight, P.radius), this.body);
    this.controller = world.createCharacterController(0.02);
    this.controller.enableAutostep(0.45, 0.25, true);
    this.controller.enableSnapToGround(0.35);
    this.controller.setMaxSlopeClimbAngle(50 * DEG);
    this.controller.setMinSlopeSlideAngle(55 * DEG);
    this.controller.setApplyImpulsesToDynamicBodies(true);

    // Modell: Abenteurer:in mit Fliegerjacke, Schal und Rückentriebwerk
    this.bodyMesh = new THREE.Group();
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
    this.bodyMesh.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    this.mesh.add(this.bodyMesh);
  }

  get position(): THREE.Vector3 {
    const t = this.body.translation();
    return new THREE.Vector3(t.x, t.y, t.z);
  }

  setPosition(p: THREE.Vector3) {
    this.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
    this.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
    this.state.vx = this.state.vy = this.state.vz = 0;
  }

  /** Ein fester Physikschritt. camYaw bestimmt, was "vorne" ist. */
  fixedStep(dt: number, move: { x: number; y: number }, camYaw: number, sprint: boolean, jumpPressed: boolean, jumpHeld: boolean) {
    if (this.dead) {
      this.deadTimer -= dt;
      if (this.deadTimer <= 0) { this.dead = false; this.setPosition(this.spawn); }
      return;
    }
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    const inp: MoveInput = {
      dirX: rx * move.x + fx * move.y,
      dirZ: rz * move.x + fz * move.y,
      sprint, jumpPressed, jumpHeld,
    };
    const res = stepMovement(this.state, inp, dt, this.controller.computedGrounded());
    this.controller.computeColliderMovement(this.collider, { x: res.dx, y: res.dy, z: res.dz });
    const m = this.controller.computedMovement();
    // Decke getroffen -> vertikale Geschwindigkeit kappen
    if (res.dy > 0 && m.y < res.dy * 0.5) this.state.vy = Math.min(this.state.vy, 0);
    const t = this.body.translation();
    this.body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });

    if (t.y < TUNING.player.killY) { this.dead = true; this.deadTimer = TUNING.player.respawnDelay; }
  }

  /** Visuelles Update pro Frame (Interpolation, Animation). */
  update(dt: number, alpha: number) {
    const t = this.body.translation();
    this.mesh.position.set(t.x, t.y, t.z);
    void alpha;
    const s = this.state;
    const speed = Math.hypot(s.vx, s.vz);
    if (speed > 0.3) {
      const target = Math.atan2(-s.vx, -s.vz);
      const d = angleDelta(this.facing, target);
      const maxTurn = TUNING.player.turnSpeedDeg * DEG * dt;
      this.facing += Math.max(-maxTurn, Math.min(maxTurn, d));
    }
    this.bodyMesh.rotation.y = this.facing;
    // Lauf-Wippen und Neigung
    this.walkPhase += dt * speed * 2.2;
    const bob = s.grounded ? Math.abs(Math.sin(this.walkPhase)) * 0.06 * Math.min(1, speed / 3) : 0;
    this.bodyMesh.position.y = -(TUNING.player.halfHeight + TUNING.player.radius) + bob;
    this.bodyMesh.rotation.x = s.grounded ? -Math.min(0.15, speed * 0.015) : 0;
    this.flame.visible = s.jetpackActive;
    if (s.jetpackActive) this.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
  }
}
