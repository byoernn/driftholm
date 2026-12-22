import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { COLORS, PartList, buildingMaterials } from './buildingModels';
import type { GliderSim } from '../systems/glider';
import { artHooks } from '../art/hooks';

/**
 * Darstellung des Gleiters (M3 6.1, eigener Entwurf): Segeltuch-Deltaflügel (Spannweite 6 m) mit hochgebogenen
 * Flügelenden auf Holzrippen, Messing-Gondel mit Schubpropeller hinten, Kufen für die Startschiene, zwei kurze MG-Läufe.
 * Cremeweiß mit rotbraunem Flickstreifen – Werkstatt-Look der Insel. Dazu Nachbau-Gerüst am Steg und Windlinien.
 * Modell lokal: vorne = −Z, rechts = +X, oben = +Y; Ursprung = Flugmittelpunkt.
 */

/** Dreieck mit Farbe in eine Geometrie (flach, beidseitig über das Material). */
function tri(pos: number[], col: number[], a: number[], b: number[], c: number[], color: string) {
  const k = new THREE.Color(color);
  pos.push(...a, ...b, ...c);
  for (let i = 0; i < 3; i++) col.push(k.r, k.g, k.b);
}

function canvasGeo(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [];
  const S = 3; // halbe Spannweite
  const nose = [0, 0.18, -2.3], tail = [0, 0.1, 0.75];
  const C = COLORS;
  for (const s of [-1, 1]) {
    const tip = [s * S, 0.42, 1.25];
    const mid = [s * 1.5, 0.3, -0.4];
    const back = [s * 1.4, 0.24, 1.05];
    // Flügel in vier Bahnen; die zweite Bahn links ist der Flickstreifen
    tri(pos, col, nose, mid, [0, 0.16, -0.6], C.canvas);
    tri(pos, col, [0, 0.16, -0.6], mid, back, s < 0 ? C.patch : C.canvas);
    tri(pos, col, [0, 0.16, -0.6], back, tail, C.canvas);
    tri(pos, col, mid, tip, back, s < 0 ? '#e6d8bc' : C.canvas);
    // Flügelende hochgebogen
    tri(pos, col, tip, [s * 3.05, 0.95, 1.45], [s * 2.6, 0.38, 0.75], '#e6d8bc');
    tri(pos, col, tip, [s * 2.75, 0.42, 1.5], [s * 3.05, 0.95, 1.45], C.patch);
  }
  // Seitenflosse über dem Heck
  tri(pos, col, [0, 0.12, 0.2], [0, 0.95, 1.05], [0, 0.1, 0.95], C.canvas);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function frameGeo(): THREE.BufferGeometry {
  const C = COLORS, p = new PartList();
  // Rippen: Kiel, Vorderkanten, Querspant, Hinterkanten
  p.rod([0, 0.16, -2.3], [0, 0.1, 0.8], 0.05, C.woodDark, 5);
  for (const s of [-1, 1]) {
    p.rod([0, 0.18, -2.3], [s * 3, 0.42, 1.25], 0.045, C.wood, 5);
    p.rod([s * 1.5, 0.3, -0.4], [s * 1.4, 0.24, 1.05], 0.03, C.wood, 4);
    p.rod([0, 0.16, -0.6], [s * 2.2, 0.38, 0.6], 0.03, C.wood, 4);
    p.rod([s * 3, 0.42, 1.25], [s * 1.4, 0.24, 1.05], 0.03, C.woodDark, 4);
    // Streben Gondel → Flügel
    p.rod([s * 0.25, -0.2, -0.6], [s * 1.2, 0.26, -0.3], 0.03, C.brassDark, 4);
    p.rod([s * 0.25, -0.2, 0.5], [s * 1.1, 0.22, 0.6], 0.03, C.brassDark, 4);
    // Kufen
    p.add(new THREE.BoxGeometry(0.07, 0.06, 2.2), C.woodDark, [s * 0.32, -0.66, -0.05]);
    p.rod([s * 0.3, -0.62, -0.7], [s * 0.22, -0.3, -0.6], 0.025, C.brassDark, 4);
    p.rod([s * 0.3, -0.62, 0.6], [s * 0.22, -0.3, 0.5], 0.025, C.brassDark, 4);
    // MG-Läufe
    p.add(new THREE.CylinderGeometry(0.045, 0.05, 0.9, 6), '#5d5348', [s * 0.42, -0.25, -1.2], [Math.PI / 2, 0, 0]);
    p.add(new THREE.CylinderGeometry(0.07, 0.07, 0.25, 6), C.brass, [s * 0.42, -0.25, -0.8], [Math.PI / 2, 0, 0]);
  }
  // Messing-Gondel (Tropfen), Sitzbügel, Motorgehäuse
  const pod = new THREE.SphereGeometry(0.42, 10, 7);
  pod.scale(0.85, 0.8, 2.3);
  p.add(pod, C.brass, [0, -0.25, -0.05]);
  p.add(new THREE.TorusGeometry(0.3, 0.04, 4, 10, Math.PI), C.copper, [0, 0.0, -0.45], [0, 0, 0]);
  p.add(new THREE.CylinderGeometry(0.2, 0.26, 0.45, 8), C.brassDark, [0, -0.25, 1.0], [Math.PI / 2, 0, 0]);
  p.add(new THREE.SphereGeometry(0.09, 6, 4), C.ink, [0, -0.25, 1.26]);
  return p.merge();
}

function propGeo(): THREE.BufferGeometry {
  const p = new PartList();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    p.add(new THREE.BoxGeometry(0.11, 0.62, 0.035), COLORS.woodLight, [Math.sin(a) * 0.32, Math.cos(a) * 0.32, 0], [0.25, 0, -a]);
  }
  p.add(new THREE.ConeGeometry(0.09, 0.18, 6), COLORS.brass, [0, 0, 0.05], [Math.PI / 2, 0, 0]);
  return p.merge();
}

function scaffoldGeo(): THREE.BufferGeometry {
  const C = COLORS, p = new PartList();
  // zwei Böcke mit Querbalken über dem Liegeplatz, Seile
  for (const z of [-1.4, 1.2]) {
    for (const s of [-1, 1]) p.rod([s * 1.9, -0.75, z], [s * 0.25, 1.4, z], 0.06, C.woodDark, 5);
    p.rod([-0.7, 1.15, z], [0.7, 1.15, z], 0.05, C.wood, 5);
  }
  p.rod([0, 1.35, -1.5], [0, 1.35, 1.3], 0.06, C.wood, 5);
  for (const z of [-0.6, 0.5]) p.rod([0, 1.3, z], [0, 0.35, z], 0.015, C.rope, 3);
  return p.merge();
}

export class GliderView {
  readonly group = new THREE.Group();
  private model = new THREE.Group();
  private canvas: THREE.Mesh;
  private frame: THREE.Mesh;
  private prop: THREE.Mesh;
  private scaffold: THREE.Mesh;
  private lines: THREE.LineSegments;
  private linePos: Float32Array;
  private lineSeed: Float32Array;
  private lineMat: THREE.LineBasicMaterial;
  private propAngle = 0;
  private dir = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    const mats = buildingMaterials();
    // M8 ?art=neu: neues Modell über artHooks
    const art = artHooks.glider?.();
    this.canvas = art ? new THREE.Mesh(art.canvas.geometry, art.canvas.material) : new THREE.Mesh(canvasGeo(), mats.canvas);
    this.frame = art ? new THREE.Mesh(art.frame.geometry, art.frame.material) : new THREE.Mesh(frameGeo(), mats.matte);
    this.prop = art ? new THREE.Mesh(art.prop.geometry, art.prop.material) : new THREE.Mesh(propGeo(), mats.matte);
    this.prop.position.set(0, -0.25, 1.32);
    for (const m of [this.canvas, this.frame, this.prop]) { m.castShadow = true; this.model.add(m); }
    this.model.rotation.order = 'YXZ';
    this.group.add(this.model);
    this.scaffold = new THREE.Mesh(scaffoldGeo(), mats.matte);
    this.scaffold.castShadow = true;
    this.scaffold.visible = false;
    this.group.add(this.scaffold);
    // Windlinien: kurze Striche in einer Kiste um die Kamera, gegen die Flugrichtung
    const n = TUNING.glider.windLines;
    this.linePos = new Float32Array(n * 6);
    this.lineSeed = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) this.lineSeed[i] = Math.random();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3).setUsage(THREE.DynamicDrawUsage));
    this.lineMat = new THREE.LineBasicMaterial({ color: '#fff8ec', transparent: true, opacity: 0, depthWrite: false });
    this.lines = new THREE.LineSegments(g, this.lineMat);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    this.group.add(this.lines);
    scene.add(this.group);
  }

  /** Abgleich mit der Simulation (realDt für Propeller und Windlinien). rebuild = Fortschritt des Nachbaus 0..1 (−1 = keiner). */
  sync(g: GliderSim, realDt: number, simDt: number, rebuild: number, camera: THREE.Camera) {
    const f = g.f;
    const rebuilding = g.state === 'rebuilding' || g.state === 'destroyed';
    this.model.visible = true;
    this.canvas.visible = !rebuilding;
    this.prop.visible = !rebuilding;
    this.frame.visible = !rebuilding || rebuild > 0.15;
    this.scaffold.visible = rebuilding;
    this.model.position.set(f.x, f.y, f.z);
    this.model.rotation.set(f.pitch, f.yaw, -f.bank, 'YXZ');
    if (rebuilding) {
      // Gerüst über dem Liegeplatz; Rumpf wächst mit dem Fortschritt
      this.scaffold.position.copy(this.model.position);
      this.scaffold.rotation.set(0, f.yaw, 0);
      const k = 0.4 + 0.6 * Math.max(0, rebuild);
      this.model.scale.set(k, k, k);
    } else this.model.scale.set(1, 1, 1);
    // Propeller: Drehzahl folgt der Geschwindigkeit (Zeitlupe mit simDt)
    const spin = g.state === 'docked' ? 0.6 : 4 + f.speed * 1.4;
    this.propAngle += spin * simDt;
    this.prop.rotation.z = this.propAngle;
    this.updateLines(g, realDt, camera);
  }

  private updateLines(g: GliderSim, realDt: number, camera: THREE.Camera) {
    const G = TUNING.glider, f = g.f;
    const flying = g.state === 'flying' || g.state === 'autopilot';
    const k = flying && g.pilot ? Math.min(1, Math.max(0, (f.speed - G.windLinesFrom) / (G.speedBoost - G.windLinesFrom))) : 0;
    const target = 0.55 * k;
    this.lineMat.opacity += (target - this.lineMat.opacity) * Math.min(1, realDt * 6);
    this.lines.visible = this.lineMat.opacity > 0.01;
    if (!this.lines.visible) return;
    const d = this.dir.set(g.vx, g.vy, g.vz);
    const v = d.length();
    if (v < 1e-3) return;
    d.multiplyScalar(1 / v);
    const cam = camera.position;
    const n = G.windLines, box = 14, len = 1.2 + v * 0.06;
    const travel = v * realDt * 1.6;
    const hl = Math.hypot(d.x, d.z) || 1, rx = -d.z / hl, rz = d.x / hl;
    for (let i = 0; i < n; i++) {
      const sd = this.lineSeed;
      // Seed läuft gegen die Flugrichtung; Wiederholung über die Kiste (2·box)
      sd[i * 3 + 2] = (sd[i * 3 + 2] + travel / (2 * box)) % 1;
      const ox = (sd[i * 3] - 0.5) * 2 * box, oy = (sd[i * 3 + 1] - 0.5) * box, oz = (0.5 - sd[i * 3 + 2]) * 2 * box;
      // Kisten-Koordinaten: x quer (waagerecht), y oben, z entlang der Flugrichtung
      const px = cam.x + rx * ox + d.x * oz, py = cam.y + oy + d.y * oz, pz = cam.z + rz * ox + d.z * oz;
      const j = i * 6;
      this.linePos[j] = px; this.linePos[j + 1] = py; this.linePos[j + 2] = pz;
      this.linePos[j + 3] = px - d.x * len; this.linePos[j + 4] = py - d.y * len; this.linePos[j + 5] = pz - d.z * len;
    }
    (this.lines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}
