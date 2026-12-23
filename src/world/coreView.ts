import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import type { Cores } from '../systems/cores';

/**
 * M9 7.3 / 12.4: Glutkerne (Mission 7) – Kugel aus warmem Glas in einer Steinfassung, Ascheschirm beim Absinken, blinkender
 * Restzeit-Ring am geraubten Kern; Glutpfeile der Segler (ein InstancedMesh). Beide Stile teilen die schlichte Form (die Kugel trägt
 * ihr eigenes Glühen; kein Bloom-Zwang). Keine Allokation je Bild.
 */
const K = 4;

export class CoreView {
  readonly group = new THREE.Group();
  private cores: THREE.Group[] = [];
  private glass: THREE.MeshStandardMaterial[] = [];
  private chutes: THREE.Mesh[] = [];
  private rings: THREE.Mesh[] = [];
  private ringMat: THREE.MeshBasicMaterial;
  private darts: THREE.InstancedMesh;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private v = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0); private dir = new THREE.Vector3();

  constructor() {
    this.group.name = 'ember:cores';
    const glassGeo = new THREE.IcosahedronGeometry(0.55, 1);
    const setGeo = new THREE.CylinderGeometry(0.42, 0.62, 0.42, 6, 1, true);
    setGeo.translate(0, -0.42, 0);
    const prongGeo = new THREE.ConeGeometry(0.1, 0.7, 4);
    const stone = new THREE.MeshStandardMaterial({ color: '#3a3336', roughness: 0.95, flatShading: true, side: THREE.DoubleSide });
    const chuteGeo = new THREE.ConeGeometry(1.4, 0.8, 8, 1, true);
    chuteGeo.translate(0, 2.2, 0);
    const chuteMat = new THREE.MeshStandardMaterial({ color: '#8a7f78', roughness: 1, side: THREE.DoubleSide, flatShading: true });
    const ringGeo = new THREE.RingGeometry(1.1, 1.35, 24);
    this.ringMat = new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    for (let i = 0; i < K; i++) {
      const g = new THREE.Group();
      g.name = `ember:core c${i + 1}`;
      const mat = new THREE.MeshStandardMaterial({ color: '#ffb066', emissive: '#ff7a1c', emissiveIntensity: 1.6, roughness: 0.15, metalness: 0, transparent: true, opacity: 0.92 });
      this.glass.push(mat);
      g.add(new THREE.Mesh(glassGeo, mat));
      g.add(new THREE.Mesh(setGeo, stone));
      for (let p = 0; p < 3; p++) {
        const pr = new THREE.Mesh(prongGeo, stone);
        const a = (p / 3) * Math.PI * 2;
        pr.position.set(Math.cos(a) * 0.48, -0.05, Math.sin(a) * 0.48);
        pr.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
        g.add(pr);
      }
      const ch = new THREE.Mesh(chuteGeo, chuteMat);
      ch.visible = false;
      g.add(ch);
      this.chutes.push(ch);
      const ring = new THREE.Mesh(ringGeo, this.ringMat);
      ring.visible = false;
      g.add(ring);
      this.rings.push(ring);
      g.visible = false;
      this.cores.push(g);
      this.group.add(g);
    }
    // Glutpfeil: schlanker Kegel mit glühender Spitze (Spitze zeigt in Flugrichtung)
    const dg = new THREE.ConeGeometry(0.16, 1.3, 5);
    this.darts = new THREE.InstancedMesh(dg, new THREE.MeshBasicMaterial({ color: '#ffb35c' }), TUNING.render.ember.dartPool);
    this.darts.count = 0;
    this.darts.frustumCulled = false;
    this.darts.name = 'ember:darts';
    this.group.add(this.darts);
  }

  /** Bild: Kerne nach Zustand (auf der Nadel, getragen, am Schirm, am Boden, am Haken), Glutpfeile */
  update(cores: Cores | null, carriedLeft: (i: number) => number, darts: readonly { alive: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number }[], t: number, camQ: THREE.Quaternion, dimFlashes = false) {
    for (let i = 0; i < K; i++) {
      const g = this.cores[i], c = cores?.list[i];
      const vis = !!c && c.st !== 'got' && c.st !== 'regrow';
      g.visible = vis;
      if (!vis || !c) continue;
      g.position.set(c.x, c.y, c.z);
      const glow = 1.3 + 0.5 * Math.sin(t * 2.4 + i * 1.7);
      // „Blitze dämpfen“: geraubter Kern ruhig hell statt schnellem Blinken (Ring bleibt stehen)
      this.glass[i].emissiveIntensity = c.st === 'carried' ? (dimFlashes ? 2.2 : 2.2 + Math.sin(t * 14) * 0.8) : glow;
      this.chutes[i].visible = c.st === 'falling';
      const r = this.rings[i];
      r.visible = c.st === 'carried' && (dimFlashes || Math.sin(t * 12) > -0.3);
      if (r.visible) {
        // Restzeit-Ring: schrumpft mit der verbleibenden Tragezeit, schaut zur Kamera
        const k = Math.max(0.25, carriedLeft(i));
        r.scale.setScalar(0.8 + k * 1.4);
        r.quaternion.copy(camQ);
      }
    }
    let n = 0;
    for (const d of darts) {
      if (!d.alive || n >= this.darts.instanceMatrix.count) continue;
      this.dir.set(d.vx, d.vy, d.vz);
      const l = this.dir.length() || 1;
      this.dir.multiplyScalar(1 / l);
      this.q.setFromUnitVectors(this.up, this.dir);
      this.v.set(d.x, d.y, d.z);
      this.s.set(1, 1, 1);
      this.m.compose(this.v, this.q, this.s);
      this.darts.setMatrixAt(n++, this.m);
    }
    this.darts.count = n; this.darts.visible = n > 0;
    if (n > 0) this.darts.instanceMatrix.needsUpdate = true;
  }
}
