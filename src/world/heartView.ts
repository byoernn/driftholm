import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { rng } from '../core/math';
import { COLORS } from './buildingModels';
import { artHooks } from '../art/hooks';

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
  /** Stärke des Eigenleuchtens (neuer Stil: schwächer, damit die Facetten lesbar bleiben) */
  private glowK = 1;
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

  /** M5 3.1/5.4: Steuerpult an der Wiege (Messing-Steuerrad, Kartentisch, Mast) und Zugsegel je Stufe */
  private wheel!: THREE.Group;
  private sails: THREE.Mesh[] = [];
  private sailLevel = -1;
  private wheelSpin = 0;

  constructor(scene: THREE.Scene, groundY: number) {
    const H = TUNING.heart;
    const wood = new THREE.MeshStandardMaterial({ color: COLORS.wood, flatShading: true, roughness: 0.85 });
    const brass = new THREE.MeshStandardMaterial({ color: COLORS.brass, flatShading: true, roughness: 0.4, metalness: 0.7 });
    const root = new THREE.MeshStandardMaterial({ color: '#6b4a30', flatShading: true, roughness: 0.95 });
    // Wiege: gedrechselte Schale (Lathe) auf einem Fuß
    const prof: THREE.Vector2[] = [];
    const prof2 = [[0.0, 0], [0.9, 0], [1.05, 0.12], [0.62, 0.35], [0.55, 0.85], [0.75, 1.05], [1.25, 1.35], [1.38, 1.6], [1.2, 1.62], [0.9, 1.4], [0.3, 1.3]];
    for (const [x, y] of prof2) prof.push(new THREE.Vector2(x, y));
    // M8 ?art=neu: Sockel, Fassung und Kristall im neuen Stil (Puls, Risse, Blitz und Lichthof bleiben gleich)
    const art = artHooks.heart?.();
    const cradle = new THREE.Mesh(new THREE.LatheGeometry(prof, 12), wood);
    cradle.castShadow = cradle.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.07, 6, 24), brass);
    ring.rotation.x = Math.PI / 2; ring.position.y = 1.58;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 18), brass);
    ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.4;
    if (art) this.group.add(art.base as THREE.Object3D);
    else this.group.add(cradle, ring, ring2);
    this.buildHelm(wood, brass);
    // Wurzeln umgreifen die Wiege
    const r = rng(23);
    for (let i = 0; i < (art ? 0 : 7); i++) {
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
    const geo: THREE.BufferGeometry = (art?.stone as THREE.BufferGeometry | undefined) ?? new THREE.IcosahedronGeometry(0.85, 1);
    if (!art) geo.scale(1, 1.35, 1);
    if (art) { this.glowK = 0.36; this.stoneMat.roughness = 0.12; this.stoneMat.metalness = 0; this.stoneMat.color.set('#ffc060'); }
    // M8 Runde 5: Kristall-Material mit innerem Leuchten, Verlauf und Facettenreflexen (liest emissive wie bisher)
    const sm = artHooks.heartStoneMaterial?.() as THREE.MeshStandardMaterial | undefined;
    if (sm) { sm.emissive.set(H.colorFull); this.stoneMat = sm; this.glowK = 0.7; }
    this.stone = new THREE.Mesh(geo, this.stoneMat);
    this.stone.position.y = art ? art.stoneY : 1.62 + H.floatHeight + 0.85 * 1.35 * 0.8;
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
    // neuer Stil: kein Lichtball um den Kristall (verdeckt die Facetten); der Puls liegt im Eigenleuchten
    if (art) this.halo.visible = false;
    this.group.add(this.halo);
    // Gesamthöhe passend zum Collider (3,2 m)
    const k = 0.82;
    this.group.scale.setScalar(k);
    this.group.position.set(0, groundY, 0);
    this.center.set(0, groundY + this.stone.position.y * k, 0);
    scene.add(this.group);
    this.buildBench(scene, groundY);
  }

  /** Steuerpult (eigene Form: Pult mit schrägem Kartentisch, Rad seitlich, kurzer Mast mit Rah) – Lage aus TUNING.travel.helm */
  private buildHelm(wood: THREE.MeshStandardMaterial, brass: THREE.MeshStandardMaterial) {
    const HL = TUNING.travel.helm;
    const art = artHooks.helm?.(HL.mastHeight);
    if (art) {
      // M8 ?art=neu: Pult, Rad und Segel im neuen Stil (gleiche Lage, gleiche Rad- und Segellogik)
      const r = art.root as THREE.Object3D;
      this.wheel = art.wheel as THREE.Group;
      this.sails.push(...(art.sails as THREE.Mesh[]));
      r.position.set(HL.x, 0, HL.z);
      r.rotation.y = HL.yawDeg * Math.PI / 180;
      this.group.add(r);
      return;
    }
    const g = new THREE.Group();
    const paper = new THREE.MeshStandardMaterial({ color: '#eadbb8', flatShading: true, roughness: 0.95, side: THREE.DoubleSide });
    const canvas = new THREE.MeshStandardMaterial({ color: COLORS.canvas, flatShading: true, roughness: 1, side: THREE.DoubleSide });
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, parent: THREE.Object3D = g) => {
      const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; parent.add(o); return o;
    };
    // Pult: Pfosten und schräger Kartentisch mit Karte
    add(new THREE.BoxGeometry(0.22, 1.05, 0.22), wood, 0, 0.52, 0);
    add(new THREE.BoxGeometry(0.9, 0.07, 0.6), wood, 0, 1.08, 0, -0.35);
    add(new THREE.PlaneGeometry(0.7, 0.44), paper, 0, 1.125, 0.01, -0.35 - Math.PI / 2);
    // Steuerrad seitlich am Pfosten: Messingkranz mit sechs Speichen und Griffen
    this.wheel = new THREE.Group();
    this.wheel.position.set(0.2, 0.75, 0);
    this.wheel.rotation.y = Math.PI / 2;
    add(new THREE.TorusGeometry(0.34, 0.035, 5, 16), brass, 0, 0, 0, 0, 0, 0, this.wheel);
    const spoke = new THREE.CylinderGeometry(0.02, 0.02, 0.86, 4), knob = new THREE.CylinderGeometry(0.03, 0.025, 0.12, 5);
    for (let i = 0; i < 3; i++) add(spoke, wood, 0, 0, 0, 0, 0, i * Math.PI / 3, this.wheel);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; add(knob, wood, Math.cos(a) * 0.47, Math.sin(a) * 0.47, 0, 0, 0, a - Math.PI / 2, this.wheel); }
    add(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 8), brass, 0, 0, 0, Math.PI / 2, 0, 0, this.wheel);
    g.add(this.wheel);
    // Mast mit Rah hinter dem Pult; Zugsegel (Stufe 1: Rahsegel, Stufe 2: Toppsegel darüber)
    const mh = HL.mastHeight;
    add(new THREE.CylinderGeometry(0.05, 0.07, mh, 6), wood, -0.35, mh / 2, 0);
    add(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 5), wood, -0.3, mh * 0.62, 0, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 5), wood, -0.3, mh * 0.93, 0, Math.PI / 2);
    const s1 = add(new THREE.PlaneGeometry(1.35, mh * 0.36, 3, 2), canvas, -0.27, mh * 0.43, 0, 0, Math.PI / 2);
    const s2 = add(new THREE.PlaneGeometry(0.9, mh * 0.26, 2, 2), canvas, -0.27, mh * 0.79, 0, 0, Math.PI / 2);
    // leichte Bauchung (Wind von vorn der Fahrt)
    for (const sm of [s1, s2]) {
      const pos = sm.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setZ(i, 0.12 * (1 - (x * x) / 0.5)); }
      sm.geometry.computeVertexNormals();
      sm.visible = false;
    }
    this.sails.push(s1, s2);
    g.position.set(HL.x, 0, HL.z);
    g.rotation.y = HL.yawDeg * Math.PI / 180;
    this.group.add(g);
  }

  /** Zugsegel-Stufe sichtbar machen (0–2); Rad dreht sich leicht, solange die Insel fährt (Darstellung) */
  setHelm(sailLevel: number, sailing: boolean, simDt: number) {
    if (sailLevel !== this.sailLevel) {
      this.sailLevel = sailLevel;
      for (let i = 0; i < this.sails.length; i++) this.sails[i].visible = sailLevel > i;
    }
    if (sailing) { this.wheelSpin += simDt * TUNING.travel.helm.wheelSpin; this.wheel.rotation.z = Math.sin(this.wheelSpin) * 0.5; }
  }

  private buildBench(scene: THREE.Scene, groundY: number) {
    const W = TUNING.progress.workbench;
    const wood = new THREE.MeshStandardMaterial({ color: COLORS.wood, flatShading: true, roughness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: '#5a3b22', flatShading: true, roughness: 0.9 });
    const iron = new THREE.MeshStandardMaterial({ color: '#4a4f55', flatShading: true, roughness: 0.6, metalness: 0.6 });
    const paper = new THREE.MeshStandardMaterial({ color: '#eadbb8', flatShading: true, roughness: 0.95, side: THREE.DoubleSide });
    const b = this.bench;
    const art = artHooks.bench?.() as THREE.Object3D | undefined;
    if (art) b.add(art);
    if (!art) {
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
    }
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
  /** M6 „Blitze dämpfen“: Aufhellung beim Treffer höchstens dieser Anteil (1 = wie bisher) */
  flashMax = 1;
  /** aktuelle Treffer-Aufhellung 0..1 (Debug) */
  flashLevel = 0;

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
    this.flashLevel = this.flash > 0 ? this.flashMax : 0;
    const w = Math.max(white, this.flashLevel);
    if (w > 0) this.col.lerp(this.white, w);
    this.stoneMat.emissive.copy(this.col);
    this.stoneMat.emissiveIntensity = (0.55 + 0.75 * pulse) * this.glowK + w * 1.5;
    this.haloMat.color.copy(this.col);
    this.haloMat.opacity = 0.12 + 0.2 * pulse + w * 0.4;
    for (let i = 0; i < 3; i++) this.cracks[i].visible = crackStage > i;
    this.crackMat.opacity = 0.6 + 0.4 * pulse;
  }
}
