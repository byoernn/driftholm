import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { artHooks } from '../art/hooks';
import type { Ember } from '../systems/ember';
import { columnHazeMaterial, flakeMaterial, glutGroundMaterial } from './emberShaders';

/**
 * M9 12.2 Glutriff-Darstellung: Riffsäulen (ein InstancedMesh, offener Zylinder), aufsteigende Aschewirbel/Funken (ein InstancedMesh),
 * Glutgrund tief unten (eine Fläche, folgt der Kamera), Fernsäule an H (ein Mesh), Steigfund-Bündel mit Lichtsäule. Basaltnadeln für
 * die Hochfunde (needleGeometry). Keine Allokation je Bild.
 */

const V = () => TUNING.ember.view;

/** Basaltnadel: Stapel sechskantiger Säulenstücke (versetzt, leicht verjüngt), Fuß bei y = 0, begehbare Spitze bei y = height */
export function needleGeometry(height: number): THREE.BufferGeometry {
  const art = artHooks.ember?.().needle;
  if (art) return art(height) as THREE.BufferGeometry;
  const parts: THREE.BufferGeometry[] = [];
  const n = Math.max(3, Math.round(height / 6));
  const rb = V().needleBase, rt = V().needleTop;
  // Fuß: etwas unter das Plateau gezogen, damit kein Spalt bleibt
  let y = -2;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n;
    const h = (height + 2) / n;
    const g = new THREE.CylinderGeometry(rb + (rt - rb) * t1, rb + (rt - rb) * t0, h, 6, 1, false);
    g.rotateY((i % 2) * 0.35 + i * 0.13);
    g.translate(Math.sin(i * 2.1) * 0.25, y + h / 2, Math.cos(i * 1.7) * 0.25);
    parts.push(g.toNonIndexed());
    y += h;
  }
  // abgeschrägte Kappe als Stand
  const cap = new THREE.CylinderGeometry(rt * 0.92, rt, 0.4, 6);
  cap.translate(0, height + 0.2, 0);
  parts.push(cap.toNonIndexed());
  const pos: number[] = [], col: number[] = [];
  const c = new THREE.Color(), a = new THREE.Color('#463f42'), b = new THREE.Color('#2a2628'), glow = new THREE.Color('#b8502a');
  for (const g of parts) {
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      const t = Math.max(0, Math.min(1, p.getY(i) / Math.max(1, height)));
      c.copy(b).lerp(a, t);
      // Fugen dicht über den Stoßkanten glimmen
      if (p.getY(i) < 0.5) c.lerp(glow, 0.35);
      col.push(c.r, c.g, c.b);
    }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}

let basaltMat: THREE.Material | null = null;
/** Basalt-Werkstoff der Nadeln (neuer Stil über artHooks.ember, sonst schlichter Flat-Shading-Fels) */
export function basaltMaterial(): THREE.Material {
  if (!basaltMat) basaltMat = artHooks.ember?.().basalt ?? new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
  return basaltMat!;
}

const MAX_COLS = 16;

export class EmberView {
  readonly group = new THREE.Group();
  private cols: THREE.InstancedMesh;
  private flakes: THREE.InstancedMesh;
  /** M9 Stufe 3: Vorwarn-Bodenring (zieht sich zum Fuß zusammen) und Druckring (läuft im Stoß die Säule hoch); ein Draw-Call */
  private rings: THREE.InstancedMesh;
  private ground: THREE.Mesh;
  private groundMat: THREE.Material;
  readonly beam: THREE.Mesh;
  private beamMat: THREE.MeshBasicMaterial;
  /** Steigfund-Bündel (Kiste unter Ascheschirm) und seine Lichtsäule */
  readonly bundle = new THREE.Group();
  private bundleBeam: THREE.Mesh;
  private flakeN = 0;
  /** je Flocke: Säule (Index in der sichtbaren Folge), Winkel, Abstand, Phase */
  private fa: Float32Array; private fr: Float32Array; private fp: Float32Array;
  /** Q5: je Flocke Streuung 0..1 (Größe, Asche-Anteil), Hitze/Deckkraft je Instanz, Weltmaß je Bildpixel und Meter (Uniform) */
  private fv: Float32Array;
  private flakeHeat: THREE.InstancedBufferAttribute;
  private flakePx: { value: number };
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private v = new THREE.Vector3();
  private white = new THREE.Color(1, 1, 1);
  private dim = new THREE.Color();
  private visIdx = new Int16Array(MAX_COLS);
  private visN = 0;
  /** M9 4.3: je Säule aufgelaufene Flocken-Zeit (Steigstoß: schnellerer Wirbel ohne Sprung), letzte Echtzeit */
  private colT = new Float32Array(64);
  private lastT = -1;
  /** Glut-Leuchten der Adern/Risse (neuer Stil; uniform) */
  private glow: { value: number } | null = null;
  /** Debug: sichtbare Säulen und Flocken */
  shown = { columns: 0, flakes: 0, rings: 0 };

  constructor(touch: boolean) {
    const art = artHooks.ember?.();
    this.glow = art?.glow ?? null;
    // Säule: offener 16-Seiten-Zylinder, Fuß bei y = 0, Höhe 1; Alpha läuft oben und unten aus (Fassung „Einfach“)
    const cg = new THREE.CylinderGeometry(1, 1, 1, 16, 4, true);
    cg.translate(0, 0.5, 0);
    const cp = cg.attributes.position as THREE.BufferAttribute, ca: number[] = [];
    for (let i = 0; i < cp.count; i++) {
      const y = cp.getY(i), k = Math.min(1, y / 0.15) * Math.min(1, (1 - y) / 0.3);
      ca.push(1, 0.62 + 0.2 * y, 0.32 + 0.2 * y, Math.max(0, k));
    }
    cg.setAttribute('color', new THREE.Float32BufferAttribute(ca, 4));
    // ohne Nebel: additiv + Nebelfarbe würde die Säule zur weißen Wand aufhellen
    // M9 Stufe 3 (Lead-Befund): heiße Luft statt Glaszylinder – weicher Rand, Schlieren, Flimmern, oben ausfransend, nahe Kamera aus
    const colMat = columnHazeMaterial(V().columnOpacity * (art ? 1.9 : 1.6), touch ? 0 : 1);
    this.cols = new THREE.InstancedMesh(cg, colMat, MAX_COLS);
    for (let i = 0; i < MAX_COLS; i++) this.cols.setColorAt(i, this.white);
    this.cols.count = 0; this.cols.frustumCulled = false; this.cols.renderOrder = 5;
    this.cols.name = 'ember:columns';
    // Flocken: kleine Funken/Aschestücke, steigen in der Säule auf
    const per = touch ? V().flakesTouch : V().flakesPerColumn;
    const nF = per * 8;
    // Q5: weiche Billboard-Funken/Ascheflocken (Hitze, Deckkraft je Instanz), Größe in Bildschirmpixeln begrenzt, nah ausgeblendet
    const fg = new THREE.PlaneGeometry(1, 1);
    this.flakeHeat = new THREE.InstancedBufferAttribute(new Float32Array(nF * 2), 2);
    this.flakeHeat.setUsage(THREE.DynamicDrawUsage);
    const fm = flakeMaterial(this.flakeHeat, touch);
    this.flakePx = fm.pxWorld;
    this.flakes = new THREE.InstancedMesh(fg, fm.material, nF);
    this.flakes.count = 0; this.flakes.frustumCulled = false; this.flakes.renderOrder = 5;
    this.flakes.name = 'ember:flakes';
    this.flakeN = nF;
    this.fa = new Float32Array(nF); this.fr = new Float32Array(nF); this.fp = new Float32Array(nF);
    let seed = 12345;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    this.fv = new Float32Array(nF);
    for (let i = 0; i < nF; i++) { this.fa[i] = rnd() * Math.PI * 2; this.fr[i] = Math.sqrt(rnd()); this.fp[i] = rnd(); this.fv[i] = rnd(); }
    this.flakePer = per;
    // Glutgrund: große Fläche tief unten (Nebel blendet sie zu Glutschimmer)
    // Scheibe bis nahe an die Sichtweite; der äußere Ring läuft in Alpha aus (Vertex-Alpha), damit keine Kante gegen die Kuppel steht
    const R = V().groundSize / 2;
    const gg = new THREE.RingGeometry(0.01, R, 48, 6);
    gg.rotateX(-Math.PI / 2);
    const gp = gg.attributes.position as THREE.BufferAttribute, ga: number[] = [];
    for (let i = 0; i < gp.count; i++) {
      const r = Math.hypot(gp.getX(i), gp.getZ(i)) / R, k = Math.min(1, Math.max(0, (1 - r) / 0.55));
      ga.push(1, 1, 1, k * k * (3 - 2 * k));
    }
    gg.setAttribute('color', new THREE.Float32BufferAttribute(ga, 4));
    // M9 Stufe 3: Glutgrund als Lava-/Aschekruste (mehrskalige Schollen, Strömungsbänder, wenige Glutadern, Dunst) – beide Stile
    const gm = glutGroundMaterial(this.glow, touch ? 0 : 1);
    this.groundMat = gm.material;
    this.glow = gm.glow;
    this.groundFog = gm.fog;
    this.ground = new THREE.Mesh(gg, this.groundMat);
    this.ground.name = 'ember:ground';
    this.ground.frustumCulled = false;
    this.ground.renderOrder = -5;
    // Fernsäule an H (2.2.3): nebelfrei, additiv
    const F = TUNING.campaign.chapter2.farBeam;
    this.beamMat = new THREE.MeshBasicMaterial({ color: F.color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
    const bg = new THREE.CylinderGeometry(F.radius * 0.6, F.radius, F.height, 12, 1, true);
    bg.translate(0, F.height / 2, 0);
    this.beam = new THREE.Mesh(bg, this.beamMat);
    this.beam.visible = false; this.beam.frustumCulled = false; this.beam.renderOrder = 6;
    this.beam.name = 'ember:farBeam';
    // Steigfund-Bündel: Kiste, Ascheschirm (flacher Kegel), Leinen; Lichtsäule wie Treibgut (nebelfrei)
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 1.4), new THREE.MeshStandardMaterial({ color: '#8a5a32', flatShading: true, roughness: 0.9 }));
    const shade = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.2, 8, 1, true), new THREE.MeshStandardMaterial({ color: '#6f6660', flatShading: true, side: THREE.DoubleSide, roughness: 1 }));
    shade.position.y = 3.4;
    const lines = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 0.6, 2.4, 4, 1, true), new THREE.MeshBasicMaterial({ color: '#3a2a20', wireframe: true }));
    lines.position.y = 1.8;
    const glowM = new THREE.MeshBasicMaterial({ color: '#ffd08a', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    this.bundleBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 80, 8, 1, true), glowM);
    this.bundleBeam.position.y = 40;
    this.bundle.add(crate, shade, lines, this.bundleBeam);
    this.bundle.visible = false;
    this.bundle.name = 'ember:updraft';
    // weicher Ring: Alpha 0 innen und außen, voll in der Mitte (kein harter Strich)
    const rg = new THREE.RingGeometry(0.7, 1, 48, 2);
    rg.rotateX(-Math.PI / 2);
    const rp = rg.attributes.position as THREE.BufferAttribute, ra: number[] = [];
    for (let i = 0; i < rp.count; i++) { const rr = Math.hypot(rp.getX(i), rp.getZ(i)); ra.push(1, 1, 1, rr > 0.8 && rr < 0.9 ? 1 : 0); }
    rg.setAttribute('color', new THREE.Float32BufferAttribute(ra, 4));
    const rm = new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
    this.rings = new THREE.InstancedMesh(rg, rm, MAX_COLS * 2);
    for (let i = 0; i < MAX_COLS * 2; i++) this.rings.setColorAt(i, this.white);
    this.rings.count = 0; this.rings.frustumCulled = false; this.rings.renderOrder = 6;
    this.rings.name = 'ember:rings';
    this.group.add(this.cols, this.flakes, this.rings, this.ground, this.beam, this.bundle);
  }
  private flakePer: number;
  private groundFog: { near: { value: number }; far: { value: number }; color: { value: THREE.Color } };
  /** Nebel der Szene (main setzt ihn): der Glutgrund rechnet seinen Nebel selbst, mit dunklerer Farbe */
  fogSrc: THREE.Fog | null = null;

  /**
   * Je Bild: Säulen und Flocken aus dem Glut-Zustand (Stufe 0 ⇒ alles aus), Glutgrund unter der Kamera. y0 = Höhe des Herzstein-Fußes
   * (Säulenhöhen sind relativ dazu), t = Echtzeit für das Aufsteigen der Flocken.
   */
  update(ember: Ember, camX: number, camZ: number, y0: number, t: number, flakesOn: boolean, dimFlashes = false) {
    const on = ember.level > 0;
    this.ground.visible = on;
    if (!on) {
      this.cols.count = 0; this.flakes.count = 0; this.rings.count = 0; this.rings.visible = false; this.shown.columns = 0; this.shown.flakes = 0; this.shown.rings = 0;
      return;
    }
    this.ground.position.set(camX, y0 - V().groundDepth, camZ);
    if (this.fogSrc) { const f = this.fogSrc, gf = this.groundFog; gf.near.value = f.near; gf.far.value = f.far; gf.color.value.copy(f.color); }
    if (this.glow) {
      const G = V().glow, lv = Math.min(3, ember.level);
      // 4.4 „Blitze dämpfen“: Glut-Puls in Stufe 3 aus
      this.glow.value = G[lv] + (lv === 3 && !dimFlashes ? V().glowPulse * Math.sin(t * Math.PI * 2 * V().glowPulseHz) : 0);
    }
    const dt = this.lastT < 0 ? 0 : Math.min(0.1, Math.max(0, t - this.lastT));
    this.lastT = t;
    const P = TUNING.ember.pulse;
    // sichtbare Säulen (höchstens MAX_COLS, nächste zur Kamera zuerst wäre teurer – die Belegung ist klein)
    let n = 0, nr = 0;
    for (let i = 0; i < ember.count && n < MAX_COLS; i++) {
      const c = ember.columns[i];
      if (!c.on) continue;
      this.visIdx[n] = i;
      // M9 4.3: Vorwarnung – Säule wird heller und flackert; Stoß – heller und etwas breiter; Schlotsäule wächst mit der Klappe (str)
      const warn = c.pulse === 'warn' ? Math.min(1, c.pt / P.warn) : 0, blow = c.pulse === 'blow' ? (c.pmul - 1) / (P.mul - 1) : 0;
      const boost = (1 + 0.9 * warn * (0.75 + 0.25 * Math.sin(t * 18 + i)) + 0.7 * blow) * c.str;
      const r = (c.core + c.outer) * 0.5 * (0.6 + 0.4 * c.str) * (1 + 0.08 * blow + 0.04 * warn * Math.sin(t * 14 + i));
      if (i < this.colT.length) this.colT[i] += dt * (1 + 1.5 * warn + 2.5 * blow);
      this.v.set(c.x, y0 + c.bottom, c.z);
      this.q.identity();
      this.s.set(r, c.top - c.bottom, r);
      this.m.compose(this.v, this.q, this.s);
      this.cols.setMatrixAt(n, this.m);
      // nahe Säulen (Kamera im oder am Mantel) blassen aus – additiv heißt: dunklere Farbe = durchsichtiger
      const d = Math.hypot(camX - c.x, camZ - c.z), k = Math.min(1, Math.max(0.18, (d - r * 0.5) / (r * 2.5)));
      const kb = Math.min(1.6, k * boost);
      // Stoß: kräftigere, rötere Glut; Vorwarnung: heller gelblich
      this.cols.setColorAt(n, this.dim.setRGB(kb * (1 + 0.15 * blow), kb * (1 - 0.3 * blow + 0.1 * warn), kb * (1 - 0.5 * blow)));
      // Ringe: Vorwarnung = Bodenring am sichtbaren Fuß, zieht sich zusammen; Stoß = zwei Druckringe laufen die Säule hoch
      const foot = y0 + Math.max(c.bottom, -12), h = c.top - Math.max(c.bottom, -12);
      // Vorwarnung: zwei Bodenringe laufen von außen zum Fuß zusammen (Sog), Flackern
      const wfoot = y0 + Math.max(c.bottom, -2);
      for (let j = 0; j < 2 && warn > 0 && nr < MAX_COLS * 2; j++) {
        const ph = ((i < this.colT.length ? this.colT[i] : t) * 0.5 + j * 0.5) % 1;
        const rr = r * (0.7 + 1.1 * (1 - ph));
        this.v.set(c.x, wfoot, c.z); this.q.identity(); this.s.set(rr, 1, rr);
        this.m.compose(this.v, this.q, this.s); this.rings.setMatrixAt(nr, this.m);
        const a = (0.35 + 0.6 * warn) * Math.sin(ph * Math.PI) * (0.75 + 0.25 * Math.sin(t * 18 + i)) * Math.max(0.5, k);
        this.rings.setColorAt(nr, this.dim.setRGB(a, a * 0.78, a * 0.4)); nr++;
      }
      if (blow > 0) {
        for (let j = 0; j < 2 && nr < MAX_COLS * 2; j++) {
          const ph = ((i < this.colT.length ? this.colT[i] : t) * 0.35 + j * 0.5) % 1;
          const rr = r * (1.05 + 0.25 * ph);
          this.v.set(c.x, foot + ph * h, c.z); this.q.identity(); this.s.set(rr, 1 + 3 * ph, rr);
          this.m.compose(this.v, this.q, this.s); this.rings.setMatrixAt(nr, this.m);
          const a = blow * Math.sin(Math.min(1, ph * 4) * Math.PI / 2) * (1 - ph) * k * 0.9;
          this.rings.setColorAt(nr, this.dim.setRGB(a, a * 0.55, a * 0.2)); nr++;
        }
      }
      n++;
    }
    // count 0 zeichnet im WebGPU-Renderer sonst alle Instanzen – unsichtbar schalten
    this.rings.count = nr; this.rings.visible = nr > 0; this.shown.rings = nr;
    if (nr) { this.rings.instanceMatrix.needsUpdate = true; this.rings.instanceColor!.needsUpdate = true; }
    this.visN = n;
    this.cols.count = n;
    if (n) { this.cols.instanceMatrix.needsUpdate = true; this.cols.instanceColor!.needsUpdate = true; }
    this.shown.columns = n;
    // Flocken: je Säule flakePer, steigen von der Basis (Insel-Nähe, −30 m) bis +60 m und kehren zurück
    let f = 0;
    if (flakesOn) {
      const per = this.flakePer, rise = TUNING.ember.ash.rise * 4, FL = V().flake, hb = this.flakeHeat.array as Float32Array;
      for (let k = 0; k < this.visN && f + per <= this.flakeN; k++) {
        const ci = this.visIdx[k], c = ember.columns[ci];
        const cr = c.core * 1.1 * (0.6 + 0.4 * c.str);
        const ct = ci < this.colT.length ? this.colT[ci] : t;
        const cw = c.pulse === 'warn' ? Math.min(1, c.pt / P.warn) : 0, cb = c.pulse === 'blow' ? (c.pmul - 1) / (P.mul - 1) : 0;
        for (let j = 0; j < per; j++, f++) {
          const ph = (this.fp[f] + ct * rise / 90) % 1;
          // Spirale: Winkel wächst mit der Höhe (Aschefäden winden sich hoch); Vorwarnung: Funken sammeln sich eng am Fuß
          const a = this.fa[f] + ph * 7 + ct * 0.9;
          const rr = this.fr[f] * cr * (1 - 0.55 * cw) * (0.55 + 0.45 * ph);
          const yy = (y0 - 30) + ph * 90 * (1 - 0.6 * cw) + 26 * cw * (1 - ph);
          this.v.set(c.x + Math.cos(a) * rr, yy, c.z + Math.sin(a) * rr);
          this.q.identity();
          // Vorwarnung: Funken etwas größer und dichter zur Mitte gezogen; Stoß: größer und heißer
          const vr = this.fv[f];
          const sc = FL.size * (0.7 + 0.6 * vr) * (1 + 0.6 * cw + 0.4 * cb);
          this.s.set(sc, sc, sc);
          this.m.compose(this.v, this.q, this.s);
          this.flakes.setMatrixAt(f, this.m);
          // Hitze: glühend am Fuß, kühlt beim Steigen zu Asche ab (ein Teil ist von Beginn an Asche); Deckkraft blendet unten/oben weich
          const ash = vr < FL.ashShare ? 0.35 : 0;
          const heat = Math.max(0, Math.min(1, 1 - ph * FL.cool - ash + 0.5 * cw + 0.6 * cb));
          hb[f * 2] = heat; hb[f * 2 + 1] = Math.min(1, Math.sin(ph * Math.PI) * 1.6);
        }
      }
    }
    this.flakes.count = f;
    if (f) { this.flakes.instanceMatrix.needsUpdate = true; this.flakeHeat.needsUpdate = true; }
    this.shown.flakes = f;
  }

  /** Q5: Pixel-Grenze der Flocken – Kamera-Öffnungswinkel (Grad, senkrecht) und Bildhöhe (CSS-Pixel); je Bild */
  setView(fovDeg: number, heightPx: number) { this.flakePx.value = 2 * Math.tan(fovDeg * Math.PI / 360) / Math.max(1, heightPx); }

  /** Fernsäule an H (Kurs headingDeg, Abstand dist m) oder aus */
  setBeam(on: boolean, headingDeg = 0, dist = 0, y0 = 0, realT = 0) {
    this.beam.visible = on;
    if (!on) return;
    const h = headingDeg * Math.PI / 180, d = Math.max(260, dist);
    this.beam.position.set(Math.cos(h) * d, y0 - 80, Math.sin(h) * d);
    this.beamMat.opacity = 0.38 * (0.9 + 0.1 * Math.sin(realT * 1.1));
  }

  /** Steigfund-Bündel an (x, y, z) zeigen (oder ausblenden); Lichtsäule nur solange es steigt */
  setBundle(on: boolean, x = 0, y = 0, z = 0, beam = true) {
    this.bundle.visible = on;
    if (!on) return;
    this.bundle.position.set(x, y, z);
    this.bundleBeam.visible = beam;
  }
}
