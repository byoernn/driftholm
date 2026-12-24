import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { artHooks } from '../art/hooks';

/**
 * M7 7.2/7.5 – Sturmlaterne auf der Ankerinsel des Laternenfels (nur Bild): Turm aus Glaskammern in einem Holzgerüst, lantern.height m
 * hoch, lanternNeed Kammern, die sich nacheinander füllen (kaltes Licht, kurzes Aufglühen beim Funken). Nach dem Sieg steht eine
 * Lichtsäule bis in die Wolken (nebelfrei, auch aus der Ferne sichtbar). Eigene Form: sechseckiger Turm mit schrägen Streben und
 * Kupferhaube, keine Vorlage. Keine Allokation je Bild.
 */
const L = () => TUNING.missions.m4.lantern;

interface Chamber { glass: THREE.Mesh; core: THREE.Mesh; mat: THREE.MeshStandardMaterial; coreMat: THREE.MeshBasicMaterial; lit: boolean; flash: number }

export class LanternView {
  readonly group = new THREE.Group();
  private chambers: Chamber[] = [];
  private beam: THREE.Mesh;
  private beamMat: THREE.MeshBasicMaterial;
  private halo: THREE.Mesh;
  private haloMat: THREE.MeshBasicMaterial;
  private sparks = 0;
  private burning = false;
  private v = new THREE.Vector3();

  constructor() {
    const H = L().height, n = TUNING.missions.m4.lanternNeed;
    const wood = new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: '#3d2c1e', roughness: 0.9 });
    const copper = new THREE.MeshStandardMaterial({ color: '#4f8a7c', roughness: 0.5, metalness: 0.5 });
    const bottom = 0.6, top = H - 0.9;
    // M8 Runde 9 (?art=neu): Sockel, Gerüst, Kränze und Haube aus dem neuen Stil in einer Geometrie
    const frame = artHooks.lanternFrame?.(H, n, bottom, top);
    if (frame) {
      const fm = new THREE.Mesh(frame.geometry, frame.material);
      fm.castShadow = fm.receiveShadow = true;
      fm.name = 'art:laterne';
      this.group.add(fm);
    }
    // Sockel: flacher Steinring mit Holzdeck
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.3, 0.6, 6), new THREE.MeshStandardMaterial({ color: '#7d7a72', roughness: 0.95 }));
    base.position.y = 0.3;
    if (!frame) this.group.add(base);
    // sechs Pfosten und je Seite eine schräge Strebe (Holzgerüst)
    const post = new THREE.BoxGeometry(0.22, top - bottom + 0.3, 0.22);
    const braceLen = Math.hypot(1.35, (top - bottom) / 2);
    const brace = new THREE.BoxGeometry(0.12, braceLen, 0.12);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6, b = a + Math.PI / 3;
      const m = new THREE.Mesh(post, wood);
      m.position.set(Math.cos(a) * 1.4, (bottom + top) / 2, Math.sin(a) * 1.4);
      const s = new THREE.Mesh(brace, dark);
      // Strebe von Pfosten a (unten) nach Pfosten b (Mitte), je Seite wechselnd oben/unten
      const y0 = i % 2 ? bottom : (bottom + top) / 2, y1 = y0 + (top - bottom) / 2;
      const ax = Math.cos(a) * 1.48, az = Math.sin(a) * 1.48, bx = Math.cos(b) * 1.48, bz = Math.sin(b) * 1.48;
      s.position.set((ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2);
      this.v.set(bx - ax, y1 - y0, bz - az).normalize();
      s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.v);
      s.scale.y = Math.hypot(bx - ax, y1 - y0, bz - az) / braceLen;
      if (!frame) this.group.add(m, s);
    }
    // Glaskammern: n Kammern übereinander, nach oben schmaler; zwischen den Kammern dunkle Holzringe
    const ch = (top - bottom) / n;
    for (let i = 0; i < n; i++) {
      const y = bottom + ch * (i + 0.5);
      const r = 1.15 - 0.35 * (i / Math.max(1, n - 1));
      const mat = new THREE.MeshStandardMaterial({ color: '#a9c6d6', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.45, emissive: new THREE.Color('#7fd0ff'), emissiveIntensity: 0 });
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, ch * 0.78, 6), mat);
      glass.position.y = y;
      const coreMat = new THREE.MeshBasicMaterial({ color: '#dff4ff', transparent: true, opacity: 0, fog: false, toneMapped: false });
      // Runde 18 (?art=neu): geschliffener Leuchtkern (Facetten-Helligkeit) statt Oktaeder
      const fxa = artHooks.fx?.();
      if (fxa) coreMat.vertexColors = true;
      const core = new THREE.Mesh(fxa ? fxa.shadedGem(r * 1.0, r * 0.36, 6) : new THREE.OctahedronGeometry(r * 0.45, 0), coreMat);
      core.position.y = y;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.08, r + 0.08, 0.14, 6), dark);
      ring.position.y = bottom + ch * i + 0.02;
      this.group.add(glass, core);
      if (!frame) this.group.add(ring);
      this.chambers.push({ glass, core, mat, coreMat, lit: false, flash: 0 });
    }
    // Kupferhaube mit Spitze
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.25, 1.1, 6), copper);
    roof.position.y = top + 0.55;
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 4), copper);
    tip.position.y = top + 1.4;
    if (!frame) this.group.add(roof, tip);
    // Lichtsäule nach dem Sieg (additiv, nebelfrei) und Hof um die Laterne
    this.beamMat = new THREE.MeshBasicMaterial({ color: '#cfeaff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
    const beamGeo = new THREE.CylinderGeometry(0.9, 1.6, L().beamHeight, 10, 1, true);
    beamGeo.translate(0, L().beamHeight / 2, 0);
    this.beam = new THREE.Mesh(beamGeo, this.beamMat);
    this.beam.position.y = top;
    this.beam.visible = false;
    this.beam.renderOrder = 6;
    this.haloMat = new THREE.MeshBasicMaterial({ color: '#9fd8ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    this.halo = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 8), this.haloMat);
    this.halo.position.y = (bottom + top) / 2;
    this.halo.scale.set(1, 2.2, 1);
    this.halo.visible = false;
    this.group.add(this.beam, this.halo);
  }

  /** Funkenstand setzen (0…lanternNeed); neu gefüllte Kammern glühen kurz auf */
  setSparks(n: number, _t = 0) {
    for (let i = 0; i < this.chambers.length; i++) {
      const c = this.chambers[i], lit = i < n;
      if (lit && !c.lit && n > this.sparks) c.flash = 1;
      c.lit = lit;
    }
    this.sparks = n;
  }

  /** Lichtsäule (Mission 4 gewonnen) */
  setBurning(on: boolean) {
    this.burning = on;
    this.beam.visible = on;
    if (!on) this.beamMat.opacity = 0;
  }

  /** Weltlage der Laternenspitze (Ziel des Lichtbogens) */
  top(out: { x: number; y: number; z: number }) {
    this.v.set(0, L().height - 0.6, 0);
    this.group.localToWorld(this.v);
    out.x = this.v.x; out.y = this.v.y; out.z = this.v.z;
  }

  /** je Bild (Echtzeit) */
  update(dt: number, realT: number) {
    let any = false;
    for (let i = 0; i < this.chambers.length; i++) {
      const c = this.chambers[i];
      if (c.flash > 0) c.flash = Math.max(0, c.flash - dt * 1.5);
      const pulse = 0.85 + 0.15 * Math.sin(realT * 2.2 + i * 0.9);
      const glow = c.lit ? pulse + c.flash * 1.5 : 0;
      c.mat.emissiveIntensity = glow * 1.4;
      c.coreMat.opacity = c.lit ? Math.min(1, 0.7 * pulse + c.flash) : 0;
      c.core.rotation.y = realT * 0.6 + i;
      if (c.lit) any = true;
    }
    const full = this.sparks >= this.chambers.length;
    this.halo.visible = any;
    this.haloMat.opacity = any ? (full ? 0.16 : 0.05 + 0.02 * this.sparks) * (0.9 + 0.1 * Math.sin(realT * 3)) : 0;
    if (this.burning) this.beamMat.opacity = 0.22 + 0.05 * Math.sin(realT * 1.3);
  }
}

/**
 * Kap. 26 Nachtrag (7.5): Fernlicht der brennenden Laterne – Lichtsäule am Himmel in Richtung Laternenfels, solange die Ankerinsel G
 * nicht selbst zu sehen ist (vom Funkenriff F und auf der Fahrt F–G). Ein Mesh, additiv, nebelfrei; keine Allokation je Bild.
 */
export class LanternFarBeam {
  readonly mesh: THREE.Mesh;
  private mat: THREE.MeshBasicMaterial;
  constructor() {
    const F = L().far;
    this.mat = new THREE.MeshBasicMaterial({ color: '#cfeaff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
    const geo = new THREE.CylinderGeometry(F.radius * 0.55, F.radius, F.height, 12, 1, true);
    geo.translate(0, F.height / 2, 0);
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.visible = false;
    this.mesh.renderOrder = 6;
    this.mesh.frustumCulled = false;
  }
  /** Fernlicht an (Kurs headingDeg, Abstand dist m) oder aus */
  set(on: boolean, headingDeg = 0, dist = 0, realT = 0) {
    this.mesh.visible = on;
    if (!on) { this.mat.opacity = 0; return; }
    const F = L().far, h = headingDeg * Math.PI / 180, d = Math.max(F.minDist, dist);
    this.mesh.position.set(Math.cos(h) * d, F.base, Math.sin(h) * d);
    this.mat.opacity = F.opacity * (0.9 + 0.1 * Math.sin(realT * 1.3));
  }
  get visible(): boolean { return this.mesh.visible; }
}
