import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { rng } from '../core/math';
import { artHooks } from '../art/hooks';

interface Target { mesh: THREE.Group; alive: boolean; respawn: number; radius: number; speed: number; phase: number; height: number; }

/** Übungsziele: Ballonbojen mit Segeln, die um die Insel kreisen (M1-Schießstand). */
export class Targets {
  readonly group = new THREE.Group();
  private list: Target[] = [];
  private r = rng(7);
  private particles: { m: THREE.Mesh; v: THREE.Vector3; life: number }[] = [];
  // Runde 18 (?art=neu): Treffer-Funken als Lichtsterne statt Tetraeder, Ballon als glatte Tropfenform mit Bahnen
  private fxa = artHooks.fx?.();
  private partGeo: THREE.BufferGeometry = this.fxa ? this.fxa.sparkStar(0.9) : new THREE.TetrahedronGeometry(0.35, 0);
  private partMat: THREE.Material = this.fxa ? this.fxa.tracerMaterial('#ffcf70') : new THREE.MeshStandardMaterial({ color: '#ffcf70', emissive: '#ff8a3c', emissiveIntensity: 1.2, flatShading: true });
  score = 0;
  /** M3 4.1: in Vorwarnung/Angriff ausgeblendet und nicht treffbar (keine Verwechslung mit Gegnern) */
  enabled = true;
  private ab = new THREE.Vector3();
  private ac = new THREE.Vector3();
  private closest = new THREE.Vector3();
  private hitPos = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    const art = !!this.fxa;
    const flat = (c: string, e = 0) => new THREE.MeshStandardMaterial({ color: c, flatShading: !art, roughness: art ? 0.55 : 0.7, emissive: c, emissiveIntensity: e, vertexColors: art });
    for (let i = 0; i < TUNING.targets.count; i++) {
      const g = new THREE.Group();
      const balloon = new THREE.Mesh(art ? this.fxa.balloonGeometry(TUNING.targets.radius) : new THREE.IcosahedronGeometry(TUNING.targets.radius, 1), flat(i % 2 ? '#d9573b' : '#e7b13c', art ? 0.05 : 0.15));
      if (!art) balloon.scale.set(1, 1.15, 1);
      const basket = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.6), flat('#6b4a30'));
      basket.position.y = -1.7;
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 4), flat('#3a2a20'));
      rope.position.y = -1.15;
      g.add(balloon, basket, rope);
      g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
      this.group.add(g);
      const t: Target = { mesh: g, alive: true, respawn: 0, radius: 0, speed: 0, phase: 0, height: 0 };
      this.reset(t);
      this.list.push(t);
    }
    scene.add(this.group);
  }

  private reset(t: Target) {
    const T = TUNING.targets, r = this.r;
    t.radius = T.orbitMin + r() * (T.orbitMax - T.orbitMin);
    t.speed = (0.05 + r() * 0.08) * (r() < 0.5 ? 1 : -1);
    t.phase = r() * Math.PI * 2;
    t.height = 4 + r() * 30;
    t.alive = true;
    t.mesh.visible = true;
  }

  setEnabled(on: boolean) { this.enabled = on; this.group.visible = on; }

  update(dt: number, time: number) {
    for (const t of this.list) {
      if (!t.alive) {
        t.respawn -= dt;
        if (t.respawn <= 0) this.reset(t);
        continue;
      }
      const a = t.phase + time * t.speed;
      t.mesh.position.set(Math.cos(a) * t.radius, t.height + Math.sin(time * 0.7 + t.phase) * 1.5, Math.sin(a) * t.radius);
      t.mesh.rotation.y = -a;
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.v.y -= 9 * dt;
      p.m.position.addScaledVector(p.v, dt);
      p.m.rotation.x += dt * 5;
      p.m.scale.setScalar(Math.max(0.01, p.life));
      if (p.life <= 0) { this.group.remove(p.m); this.particles.splice(i, 1); }
    }
  }

  /** Prüft Segment a->b gegen alle Ziele. Gibt die Trefferposition zurück (wiederverwendeter Vektor – sofort kopieren). */
  hitTest(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3 | null {
    if (!this.enabled) return null;
    const ab = this.ab.copy(b).sub(a), len2 = ab.lengthSq();
    const hitR = TUNING.targets.radius * TUNING.targets.hitRadiusFactor;
    for (const t of this.list) {
      if (!t.alive) continue;
      const c = t.mesh.position;
      const tt = len2 > 0 ? Math.max(0, Math.min(1, this.ac.copy(c).sub(a).dot(ab) / len2)) : 0;
      const closest = this.closest.copy(a).addScaledVector(ab, tt);
      if (closest.distanceTo(c) < hitR) {
        t.alive = false; t.mesh.visible = false; t.respawn = TUNING.targets.respawnTime;
        this.score++;
        this.burst(c);
        return this.hitPos.copy(c);
      }
    }
    return null;
  }

  private burst(at: THREE.Vector3) {
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(this.partGeo, this.partMat);
      m.position.copy(at);
      const v = new THREE.Vector3(this.r() - 0.5, this.r() * 0.8, this.r() - 0.5).normalize().multiplyScalar(6 + this.r() * 10);
      this.group.add(m);
      this.particles.push({ m, v, life: 0.9 + this.r() * 0.5 });
    }
  }

  /** Für Debug/QA: Positionen und Zustand aller Ziele. */
  snapshot() {
    return this.list.map((t) => ({ x: t.mesh.position.x, y: t.mesh.position.y, z: t.mesh.position.z, alive: t.alive, visible: this.enabled && t.alive }));
  }

  get aliveCount() { return this.list.filter((t) => t.alive).length; }
}
