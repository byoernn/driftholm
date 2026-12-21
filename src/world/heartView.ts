import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { rng } from '../core/math';
import { COLORS } from './buildingModels';

/**
 * Herzstein (M3 2): bernsteinwarmer Stein, schwebend über einer gedrechselten Holz-Messing-Wiege, von Wurzeln umfasst.
 * Puls und Farbe folgen den HP (Gold → Orange → Signalrot), leuchtende Risse in 3 Stufen, weißer Blitz bei Treffern.
 * Eigene Formsprache (ART-DIRECTION: warm, handgemacht) – prozedural, wenige Draw-Calls.
 */
export class HeartView {
  readonly group = new THREE.Group();
  private stone: THREE.Mesh;
  private stoneMat: THREE.MeshStandardMaterial;
  private cracks: THREE.LineSegments[] = [];
  private crackMat: THREE.LineBasicMaterial;
  private halo: THREE.Mesh;
  private haloMat: THREE.MeshBasicMaterial;
  private spin = 0;
  private phase = 0;
  private flash = 0;
  private cFull = new THREE.Color(TUNING.heart.colorFull);
  private cMid = new THREE.Color(TUNING.heart.colorMid);
  private cLow = new THREE.Color(TUNING.heart.colorLow);
  private col = new THREE.Color();
  private white = new THREE.Color('#ffffff');
  /** Stein-Mitte (Welt) – für Kamera/Partikel */
  readonly center = new THREE.Vector3();

  /** M4 2.4: Werkbock (nur während eines Auftrags) und Fortschrittsring aus Messing-Segmenten über dem Stein */
  private bench = new THREE.Group();
  private ring = new THREE.Group();
  private ringSegs: THREE.Mesh[] = [];
  private ringOn!: THREE.MeshStandardMaterial;
  private ringOff!: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene, groundY: number) {
    const H = TUNING.heart;
    const wood = new THREE.MeshStandardMaterial({ color: COLORS.wood, flatShading: true, roughness: 0.85 });
    const brass = new THREE.MeshStandardMaterial({ color: COLORS.brass, flatShading: true, roughness: 0.4, metalness: 0.7 });
    const root = new THREE.MeshStandardMaterial({ color: '#6b4a30', flatShading: true, roughness: 0.95 });
    // Wiege: gedrechselte Schale (Lathe) auf einem Fuß
    const prof: THREE.Vector2[] = [];
    const prof2 = [[0.0, 0], [0.9, 0], [1.05, 0.12], [0.62, 0.35], [0.55, 0.85], [0.75, 1.05], [1.25, 1.35], [1.38, 1.6], [1.2, 1.62], [0.9, 1.4], [0.3, 1.3]];
    for (const [x, y] of prof2) prof.push(new THREE.Vector2(x, y));
    const cradle = new THREE.Mesh(new THREE.LatheGeometry(prof, 12), wood);
    cradle.castShadow = cradle.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.07, 6, 24), brass);
    ring.rotation.x = Math.PI / 2; ring.position.y = 1.58;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 18), brass);
    ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.4;
    this.group.add(cradle, ring, ring2);
    // Wurzeln umgreifen die Wiege
    const r = rng(23);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + r() * 0.3;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 5; k++) {
        const t = k / 5;
        const rad = 2.2 - t * 1.0 + Math.sin(t * 3 + i) * 0.1;
        pts.push(new THREE.Vector3(Math.cos(a + t * 0.5) * rad, -0.1 + t * 1.9 - t * t * 0.5, Math.sin(a + t * 0.5) * rad));
      }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.11 - i * 0.004, 5, false), root);
      tube.castShadow = true;
      this.group.add(tube);
    }
    // Stein: facettierter Bernstein (kein Licht-Objekt – Leuchten über Emission, mobilgerät-tauglich)
    this.stoneMat = new THREE.MeshStandardMaterial({ color: '#d98a2b', emissive: H.colorFull, emissiveIntensity: 1.0, flatShading: true, roughness: 0.35, metalness: 0.05 });
    const geo = new THREE.IcosahedronGeometry(0.85, 1);
    geo.scale(1, 1.35, 1);
    this.stone = new THREE.Mesh(geo, this.stoneMat);
    this.stone.position.y = 1.62 + H.floatHeight + 0.85 * 1.35 * 0.8;
    this.stone.castShadow = true;
    this.group.add(this.stone);
    // Risse: leuchtende Nähte entlang ausgewählter Kanten (3 Stufen)
    this.crackMat = new THREE.LineBasicMaterial({ color: '#fff1c0', transparent: true, opacity: 0.95 });
    const edges = new THREE.EdgesGeometry(geo, 1);
    const pos = edges.attributes.position as THREE.BufferAttribute;
    const segs = pos.count / 2;
    for (let st = 0; st < 3; st++) {
      const arr: number[] = [];
      for (let s = 0; s < segs; s++) {
        if ((s * 7 + st * 3) % 9 > st) continue; // jede Stufe zeigt mehr Kanten
        for (const k of [s * 2, s * 2 + 1]) arr.push(pos.getX(k) * 1.01, pos.getY(k) * 1.01, pos.getZ(k) * 1.01);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      const l = new THREE.LineSegments(g, this.crackMat);
      l.visible = false;
      this.stone.add(l);
      this.cracks.push(l);
    }
    // weicher Lichthof (additiv), pulsiert mit
    this.haloMat = new THREE.MeshBasicMaterial({ color: H.colorFull, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.halo = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8), this.haloMat);
    this.halo.position.copy(this.stone.position);
    this.group.add(this.halo);
    // Gesamthöhe passend zum Collider (3,2 m)
    const k = 0.82;
    this.group.scale.setScalar(k);
    this.group.position.set(0, groundY, 0);
    this.center.set(0, groundY + this.stone.position.y * k, 0);
    scene.add(this.group);
    this.buildBench(scene, groundY);
  }

  private buildBench(scene: THREE.Scene, groundY: number) {
    const W = TUNING.progress.workbench;
    const wood = new THREE.MeshStandardMaterial({ color: COLORS.wood, flatShading: true, roughness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: '#5a3b22', flatShading: true, roughness: 0.9 });
    const iron = new THREE.MeshStandardMaterial({ color: '#4a4f55', flatShading: true, roughness: 0.6, metalness: 0.6 });
    const paper = new THREE.MeshStandardMaterial({ color: '#eadbb8', flatShading: true, roughness: 0.95, side: THREE.DoubleSide });
    const b = this.bench;
    // Werkbock: Platte auf zwei gespreizten Beinpaaren
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.5), wood);
    top.position.y = 0.85; b.add(top);
    const legGeo = new THREE.BoxGeometry(0.08, 0.9, 0.08);
    for (const sx of [-0.55, 0.55]) for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, dark);
      leg.position.set(sx, 0.42, sz * 0.18);
      leg.rotation.x = sz * 0.22;
      b.add(leg);
    }
    // Schraubstock (Eisen) und Spindel
    const vice = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.26), iron);
    vice.position.set(0.48, 1.0, 0); b.add(vice);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.26), iron);
    jaw.position.set(0.34, 1.0, 0); b.add(jaw);
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 5), iron);
    spindle.rotation.z = Math.PI / 2; spindle.position.set(0.66, 0.96, 0); b.add(spindle);
    // Pergament mit Gewicht
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), paper);
    sheet.rotation.x = -Math.PI / 2; sheet.rotation.z = 0.2; sheet.position.set(-0.25, 0.905, 0.02); b.add(sheet);
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.38, 6), paper);
    roll.rotation.x = Math.PI / 2; roll.position.set(-0.52, 0.94, 0.02); b.add(roll);
    b.position.set(W.prop.x, groundY, W.prop.z);
    b.rotation.y = W.prop.yawDeg * Math.PI / 180;
    b.visible = false;
    scene.add(b);
    // Ring
    this.ringOn = new THREE.MeshStandardMaterial({ color: COLORS.brass, emissive: '#ffb347', emissiveIntensity: 0.9, flatShading: true, roughness: 0.4, metalness: 0.6 });
    this.ringOff = new THREE.MeshStandardMaterial({ color: '#3a2a1c', flatShading: true, roughness: 0.9, transparent: true, opacity: 0.55 });
    const n = W.ringSegments;
    const seg = new THREE.BoxGeometry(0.12, 0.05, (2 * Math.PI * W.ringRadius) / n * 0.7);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const m = new THREE.Mesh(seg, this.ringOff);
      m.position.set(Math.cos(a) * W.ringRadius, 0, Math.sin(a) * W.ringRadius);
      m.rotation.y = -a;
      this.ring.add(m);
      this.ringSegs.push(m);
    }
    this.ring.position.set(0, groundY + TUNING.heart.height + W.ringLift, 0);
    this.ring.visible = false;
    scene.add(this.ring);
  }

  /** Werkbank-Auftrag: progress 0..1 oder < 0 (kein Auftrag); ringVisible = Spieler nah genug (ringRange). */
  setWorkbench(progress: number, ringVisible: boolean) {
    const on = progress >= 0;
    this.bench.visible = on;
    this.ring.visible = on && ringVisible;
    if (!this.ring.visible) return;
    const lit = Math.round(progress * this.ringSegs.length);
    for (let i = 0; i < this.ringSegs.length; i++) {
      const m = i < lit ? this.ringOn : this.ringOff;
      if (this.ringSegs[i].material !== m) this.ringSegs[i].material = m;
    }
  }

  hit() { this.flash = TUNING.heart.hitFlash; }

  /** ratio = HP-Anteil, crackStage 0..3; simDt für Drehung/Puls, realDt für den Blitz. white = Niederlage (Licht wird weiß, 0..1). */
  update(ratio: number, crackStage: number, simDt: number, realDt: number, white = 0) {
    const H = TUNING.heart;
    this.spin += simDt * H.spinDegPerSec * Math.PI / 180;
    this.stone.rotation.y = this.spin;
    const hz = H.pulseHzFull + (H.pulseHzEmpty - H.pulseHzFull) * (1 - ratio);
    this.phase += simDt * hz * Math.PI * 2;
    const pulse = 0.5 + 0.5 * Math.sin(this.phase);
    // Gold → Orange (bis 50 %) → Signalrot (0 %)
    if (ratio > 0.5) this.col.copy(this.cMid).lerp(this.cFull, (ratio - 0.5) / 0.5);
    else this.col.copy(this.cLow).lerp(this.cMid, ratio / 0.5);
    this.flash = Math.max(0, this.flash - realDt);
    const w = Math.max(white, this.flash > 0 ? 1 : 0);
    if (w > 0) this.col.lerp(this.white, w);
    this.stoneMat.emissive.copy(this.col);
    this.stoneMat.emissiveIntensity = 0.55 + 0.75 * pulse + w * 1.5;
    this.haloMat.color.copy(this.col);
    this.haloMat.opacity = 0.12 + 0.2 * pulse + w * 0.4;
    for (let i = 0; i < 3; i++) this.cracks[i].visible = crackStage > i;
    this.crackMat.opacity = 0.6 + 0.4 * pulse;
  }
}
