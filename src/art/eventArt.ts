import * as THREE from 'three/webgpu';
import { Kit, chamferBox, lathe, rodBetween, taperTube, type V3 } from './kit';
import { atlasMaterial, toAtlas } from './atlas';
import { band } from './buildingArt';
import { ART_RUNTIME, ART_STATS, tris } from './config';

/**
 * M8 Runde 12 – Reise-Ereignisse im neuen Stil (eigene Entwürfe): Krämerfloß, Wrack-Trümmer, Kisten.
 * Gleiche Lage und Maße wie die alten Modelle in src/world/eventView.ts (Deck-Oberkante y = 0,25, Planke Richtung −a,
 * Laternen auf y = 2,35 im Kranz 0,85·r), damit Collider und Kontextknopf unverändert passen.
 */

/** Materialien teilen: der Wrack-Abbau gibt sie nicht frei (userData.artShared) */
const shared = (m: THREE.Mesh) => { m.userData.artShared = true; return m; };
let matSolid: THREE.Material | null = null, matCloth: THREE.Material | null = null;
const solid = () => (matSolid ??= atlasMaterial());
const cloth = () => (matCloth ??= atlasMaterial({ side: THREE.DoubleSide, lift: 0.3 }));

/** Kiste mit Brettfugen, Messingbändern und Schloss (in einen Bausatz) */
function crateInto(k: Kit, size: number, pos: V3, rotY = 0) {
  const m = new THREE.Matrix4().makeRotationY(rotY).setPosition(pos[0], pos[1], pos[2]);
  const h = size * 0.8;
  k.add(chamferBox(size, h, size, 0.03), 'wood', { m, tint: '#e2c39a' });
  for (const y of [-h / 6, h / 6]) for (const sd of [-1, 1]) {
    k.add(chamferBox(size * 1.01, 0.025, 0.02, 0.004), 'wood', { pos: [0, y, sd * size * 0.5], m, tint: '#7a5638', occlude: false });
    k.add(chamferBox(0.02, 0.025, size * 1.01, 0.004), 'wood', { pos: [sd * size * 0.5, y, 0], m, tint: '#7a5638', occlude: false });
  }
  for (const sx of [-1, 1]) k.add(chamferBox(0.06, h * 1.04, size * 1.05, 0.01), 'brass', { pos: [sx * size * 0.32, 0, 0], m });
  k.add(chamferBox(0.13, 0.15, 0.05, 0.012), 'brass', { pos: [0, size * 0.1, size * 0.53], m });
}

const crateGeos = new Map<number, THREE.BufferGeometry>();
/** einzelne Kiste (Wrack-Deck, Treibgut, Ware) */
export function crateArt(size: number): THREE.Mesh {
  let g = crateGeos.get(size);
  if (!g) {
    const k = new Kit(500 + Math.round(size * 100));
    crateInto(k, size, [0, 0, 0]);
    g = toAtlas(k.finish({ ground: null }));
    g.computeBoundingSphere();
    crateGeos.set(size, g);
    ART_STATS[`kiste ${size}`] = tris(g);
  }
  const m = shared(new THREE.Mesh(g, solid()));
  m.castShadow = true;
  return m;
}

/** Fass aus Dauben mit Eisenreifen (liegend oder stehend über m) */
function barrelInto(k: Kit, m: THREE.Matrix4, h = 0.8, r = 0.35, open = false) {
  const n = 10;
  for (let i = 0; i < n; i++) {
    if (open && i < 3) continue;
    const p0 = (i / n) * Math.PI * 2;
    k.add(lathe([[r * 0.86, -h / 2], [r, -h / 4], [r * 1.04, 0], [r, h / 4], [r * 0.86, h / 2]], 1, p0 + 0.02, (Math.PI * 2) / n - 0.04), 'wood', { m, uv: 'cyl', tint: i % 3 ? '#c79a6a' : '#b08458', vary: 0.1 });
  }
  for (const y of [-h * 0.34, h * 0.34]) k.add(band(r * 0.95, 0.05, 0.015, 14), 'iron', { pos: [0, y, 0], m, uv: 'cyl', occlude: false });
  if (!open) for (const y of [-h / 2 + 0.03, h / 2 - 0.03]) k.add(lathe([[0, -0.01], [r * 0.86, -0.01], [r * 0.86, 0.01], [0, 0.01]], 10), 'wood', { pos: [0, y, 0], m, tint: '#a57a4e' });
}

/** Sack: verformte Kugel aus Segeltuch, oben abgebunden */
function sackInto(k: Kit, pos: V3, s: number, rotY: number) {
  const g = new THREE.SphereGeometry(0.32, 9, 6);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const sag = y < 0 ? 1.15 : 0.85 - y * 0.6;
    P.setXYZ(i, x * sag, y * 1.1 + (y < -0.2 ? (y + 0.2) * -0.6 : 0), z * sag);
  }
  g.computeVertexNormals();
  const m = new THREE.Matrix4().makeRotationY(rotY).setPosition(pos[0], pos[1], pos[2]);
  k.add(g, 'canvas', { m, scale: [s, s, s], tint: '#d4bd92', vary: 0.12 });
  k.add(band(0.07 * s, 0.05, 0.02, 8), 'rope', { pos: [0, 0.3 * s, 0], m, uv: 'cyl', occlude: false });
}

/** Krämerfloß: Weidenkorb-Rumpf mit Bohlendeck, Geländer aus Seil, Mast mit Flickenballon, Laternenkranz, Planke, Marktstand */
export function traderRaftArt(r: number, plank: number, a: number): { root: THREE.Group; lanterns: THREE.Mesh[] } {
  const k = new Kit(611), lo = ART_RUNTIME.touch;
  // Rumpf: flache Schale (Planken in Daubenform), Bohlen-Deck oben bei y = 0,25
  const hull: [number, number][] = [[0, -0.6], [r * 0.45, -0.55], [r * 0.8, -0.35], [r * 0.97, -0.02], [r * 1.0, 0.14], [r * 0.96, 0.18]];
  const nh = lo ? 10 : 14;
  for (let i = 0; i < nh; i++) k.add(lathe(hull, 1, (i / nh) * Math.PI * 2, (Math.PI * 2) / nh), 'wood', { uv: 'cyl', tint: i % 2 ? '#8a623f' : '#7a5435', vary: 0.1 });
  k.add(band(r * 0.98, 0.1, 0.04, 24), 'rope', { pos: [0, 0.12, 0], uv: 'cyl' });
  k.add(band(r * 0.86, 0.08, 0.03, 24), 'iron', { pos: [0, -0.22, 0], uv: 'cyl', occlude: false });
  for (let z = -r + 0.2; z < r - 0.1; z += 0.33) {
    const L = 2 * Math.sqrt(Math.max(0, r * r - (Math.abs(z) + 0.15) ** 2)) * 0.97;
    if (L < 0.4) continue;
    k.add(chamferBox(L + (k.rnd() - 0.5) * 0.15, 0.08, 0.3, 0.02), 'wood', { pos: [(k.rnd() - 0.5) * 0.08, 0.21, z], rot: [0, (k.rnd() - 0.5) * 0.03, 0], tint: k.rnd() < 0.3 ? '#c7a074' : '#d9b88f', vary: 0.1 });
  }
  // Planke zur Inselkante (wie bisher: Mitte, Drehung um y = −a, Neigung um z)
  const pc: V3 = [-Math.cos(a) * (r + plank * 0.5 - 0.3), 0.6, -Math.sin(a) * (r + plank * 0.5 - 0.3)];
  const tilt = Math.atan2(-0.6, plank * 2) * (Math.cos(a) >= 0 ? 1 : -1);
  const pm = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, -a, tilt)).setPosition(pc[0], pc[1], pc[2]);
  for (const z of [-0.2, 0, 0.2]) k.add(chamferBox(plank * 2, 0.06, 0.18, 0.015), 'wood', { pos: [0, 0, z], m: pm, tint: '#c9a37a' });
  for (let x = -plank + 0.3; x < plank; x += 0.55) k.add(chamferBox(0.05, 0.04, 0.6, 0.01), 'wood', { pos: [x, 0.05, 0], m: pm, tint: '#8a623f', occlude: false });
  // Geländer: Pfosten am Rand, Seil dazwischen (zur Planke hin offen)
  const np = 10, open = Math.atan2(-Math.sin(a), -Math.cos(a));
  const posts: V3[] = [];
  for (let i = 0; i < np; i++) {
    const b = (i / np) * Math.PI * 2;
    const d = Math.atan2(Math.sin(b - open), Math.cos(b - open));
    if (Math.abs(d) < 0.45) { posts.push([NaN, 0, 0]); continue; }
    const p: V3 = [Math.cos(b) * r * 0.93, 0.25, Math.sin(b) * r * 0.93];
    rodBetween(k, p, [p[0] * 1.02, 1.05, p[2] * 1.02], 0.055, 'wood', { tint: '#8a623f' }, 6);
    posts.push([p[0] * 1.02, 0.95, p[2] * 1.02]);
  }
  for (let i = 0; i < np; i++) {
    const p = posts[i], q = posts[(i + 1) % np];
    if (Number.isNaN(p[0]) || Number.isNaN(q[0])) continue;
    rodBetween(k, p, q, 0.022, 'rope', { occlude: false }, 4);
  }
  // Mast und Rah
  rodBetween(k, [0, 0.2, 0], [0, 4.6, 0], 0.12, 'wood', { tint: '#9a7048' }, 8);
  k.add(band(0.13, 0.12, 0.03, 10), 'iron', { pos: [0, 2.0, 0], uv: 'cyl' });
  // Laternenkranz: Messingring auf vier Stützen, Leinen zum Ballon
  const lr = r * 0.85;
  k.add(band(lr, 0.07, 0.035, 32), 'brass', { pos: [0, 2.6, 0], uv: 'cyl' });
  for (let i = 0; i < 4; i++) {
    const b = (i / 4) * Math.PI * 2 + Math.PI / 4;
    rodBetween(k, [Math.cos(b) * lr * 0.2, 2.0, Math.sin(b) * lr * 0.2], [Math.cos(b) * lr, 2.6, Math.sin(b) * lr], 0.035, 'iron', {}, 5);
  }
  // Flickenballon: Bahnen abwechselnd hell/rostrot, zwei geflickte Bahnen, Netz aus Leinen
  const by = 6.4, R = 1.9, Hs = 1.25;
  const env: [number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const t = -0.92 + (i / 10) * 1.92;
    const th = Math.asin(Math.max(-1, Math.min(1, t)));
    env.push([Math.max(0.3, Math.cos(th) * R * (t < 0 ? 0.9 + 0.1 * (1 + t) : 1)), by + Math.sin(th) * R * Hs]);
  }
  env.push([0.001, by + R * Hs]);
  const ng = lo ? 8 : 12;
  const tints = ['#efe1bf', '#c8553f', '#e9d6a8', '#b8643f'];
  for (let i = 0; i < ng; i++) {
    const t = i === 3 ? '#8e9a6a' : i === 8 ? '#a88a5c' : tints[i % 4];
    k.add(lathe(env, lo ? 2 : 3, (i / ng) * Math.PI * 2, (Math.PI * 2) / ng), 'canvas', { uv: 'cyl', tint: t, vary: 0.05, occlude: false });
  }
  // aufgenähte Flicken (eben, an der Hülle ausgerichtet)
  for (let i = 0; i < 5; i++) {
    const ph = k.rnd() * Math.PI * 2, el = -0.2 + k.rnd() * 0.9;
    const n = new THREE.Vector3(Math.cos(ph) * Math.cos(el), Math.sin(el) * Hs, Math.sin(ph) * Math.cos(el)).normalize();
    const p = new THREE.Vector3(Math.cos(ph) * Math.cos(el) * R, by + Math.sin(el) * R * Hs, Math.sin(ph) * Math.cos(el) * R).addScaledVector(n, 0.02);
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), n, new THREE.Vector3(0, 1, 0)).setPosition(p);
    k.add(chamferBox(0.5 + k.rnd() * 0.3, 0.4 + k.rnd() * 0.3, 0.02, 0.005), 'canvas', { m, tint: i % 2 ? '#7f8c5e' : '#d79a52', occlude: false });
  }
  const neckY = by - R * Hs * 0.92;
  k.add(band(0.32, 0.1, 0.03, 10), 'rope', { pos: [0, neckY, 0], uv: 'cyl', occlude: false });
  const nl = lo ? 6 : 8;
  for (let i = 0; i < nl; i++) {
    const b = (i / nl) * Math.PI * 2;
    const eq: V3 = [Math.cos(b) * R * 0.99, by, Math.sin(b) * R * 0.99];
    rodBetween(k, [Math.cos(b) * lr, 2.62, Math.sin(b) * lr], [Math.cos(b) * R * 0.86, by - R * Hs * 0.5, Math.sin(b) * R * 0.86], 0.018, 'rope', { occlude: false }, 3);
    rodBetween(k, [Math.cos(b) * R * 0.86, by - R * Hs * 0.5, Math.sin(b) * R * 0.86], eq, 0.016, 'rope', { occlude: false }, 3);
  }
  k.add(band(R * 1.0, 0.05, 0.02, 24), 'rope', { pos: [0, by, 0], uv: 'cyl', occlude: false });
  // Laternen: Eisenkappe und Bügel fest, Glas als eigene Teile (pulsieren)
  const lanternPos: V3[] = [];
  for (let i = 0; i < 8; i++) {
    const b = (i / 8) * Math.PI * 2;
    const p: V3 = [Math.cos(b) * lr, 2.35, Math.sin(b) * lr];
    lanternPos.push(p);
    k.add(lathe([[0, 0.12], [0.11, 0.12], [0.05, 0.2], [0, 0.22]], 6), 'iron', { pos: p, occlude: false });
    k.add(lathe([[0, -0.15], [0.09, -0.15], [0.09, -0.12], [0, -0.12]], 6), 'iron', { pos: p, occlude: false });
    rodBetween(k, [p[0], p[1] + 0.2, p[2]], [p[0], 2.6, p[2]], 0.012, 'iron', { occlude: false }, 3);
  }
  // Marktstand: zwei Stangen, gestreiftes Sonnendach, Ware darunter (Kisten, Fass, Säcke)
  const sx = 0.9, sz = 0.2;
  for (const dz of [-1.3, 1.3]) rodBetween(k, [sx + 0.9, 0.25, sz + dz], [sx + 0.9, 2.0, sz + dz], 0.05, 'wood', { tint: '#9a7048' }, 6);
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Matrix4().makeRotationZ(0.42).setPosition(sx + 0.35, 1.78, sz - 1.25 + i * 0.5 + 0.25);
    k.add(chamferBox(1.3, 0.025, 0.5, 0.005), 'canvas', { m, tint: i % 2 ? '#c8553f' : '#efe1bf', vary: 0.04, occlude: false });
  }
  crateInto(k, 0.6, [0.9, 0.55, 0.6], 0.1);
  crateInto(k, 0.5, [1.2, 0.5, -0.5], 0.6);
  crateInto(k, 0.42, [1.0, 1.0, 0.55], -0.3);
  barrelInto(k, new THREE.Matrix4().setPosition(-0.6, 0.65, -1.0));
  barrelInto(k, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(-1.1, 0.55, 0.2), 0.75, 0.3);
  for (let i = 0; i < 3; i++) sackInto(k, [1.6 - i * 0.3, 0.55, -1.05 + i * 0.25], 0.9 + i * 0.1, i);
  // Seilrolle und Anker-Haken am Deck
  k.add(new THREE.TorusGeometry(0.22, 0.05, 5, 12), 'rope', { pos: [-0.3, 0.3, 1.4], rot: [Math.PI / 2, 0, 0] });
  const g = toAtlas(k.finish({ ground: null }));
  g.computeBoundingSphere();
  ART_STATS['krämerfloß'] = tris(g);
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(g, solid());
  mesh.castShadow = true; mesh.receiveShadow = true;
  root.add(mesh);
  const glass = lathe([[0, -0.12], [0.07, -0.11], [0.09, 0.0], [0.07, 0.11], [0, 0.12]], 6);
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ffcf7a' });
  const lanterns = lanternPos.map((p) => { const l = new THREE.Mesh(glass, lampMat); l.position.set(p[0], p[1], p[2]); root.add(l); return l; });
  return { root, lanterns };
}

/** Wrack-Trümmer (lokal zur Wrack-Insel): zersplitterte Bohlen, Spanten, Kiel, gebrochener Mast, zerrissenes Segel, Fass, Seil */
export function wreckDecoArt(seed: number, heightAt: (x: number, z: number) => number, radius: number): THREE.Group {
  const k = new Kit(700 + (seed % 997)), c = new Kit(900 + (seed % 991));
  let s = seed >>> 0;
  const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  // Bohlen mit gesplitterten Enden
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, rr = r() * radius * 0.6;
    const lx = Math.cos(a) * rr, lz = Math.sin(a) * rr, L = 1.6 + r() * 1.4;
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((r() - 0.5) * 0.3, r() * Math.PI, (r() - 0.5) * 0.3)).setPosition(lx, heightAt(lx, lz) + 0.08, lz);
    const tint = i % 3 ? '#8a623f' : '#c7a074';
    k.add(chamferBox(L, 0.09, 0.3, 0.02), 'wood', { m, tint, vary: 0.12 });
    // Splitter: zwei bis drei spitze Späne am Bruchende
    const n = 2 + Math.floor(r() * 2);
    for (let j = 0; j < n; j++) {
      const z0 = -0.1 + j * 0.1, len = 0.2 + r() * 0.3;
      k.add(taperTube([new THREE.Vector3(L / 2 - 0.02, 0, z0), new THREE.Vector3(L / 2 + len, (r() - 0.5) * 0.06, z0 + (r() - 0.5) * 0.08)], [0.035, 0.004], 3), 'wood', { m, uv: 'keep', tint, occlude: false });
    }
  }
  // Kiel und Spanten: gebogene, oben abgebrochene Rippen
  const kx0 = -2.0, kx1 = 1.8, kz = 1.2;
  k.add(taperTube([new THREE.Vector3(kx0, heightAt(kx0, kz) - 0.05, kz), new THREE.Vector3((kx0 + kx1) / 2, heightAt(0, kz) + 0.08, kz), new THREE.Vector3(kx1, heightAt(kx1, kz) + 0.02, kz)], [0.16, 0.18, 0.14], 6), 'wood', { uv: 'keep', tint: '#6e4c31' });
  for (let i = 0; i < 4; i++) {
    const lx = -1.5 + i * 1.0, base = heightAt(lx, kz) + 0.1;
    const end = 0.55 + r() * 0.35, side = i % 2 ? 1 : -1;
    for (const sd of [-1, 1]) {
      const reach = sd === side ? end : 0.85;
      const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= 5; j++) {
        const t = (j / 5) * reach * Math.PI * 0.5;
        pts.push(new THREE.Vector3(lx + 0.15 * (i - 1.5) * Math.sin(t), base + Math.sin(t) * 1.1, kz + sd * (1 - Math.cos(t)) * 1.1));
      }
      k.add(taperTube(pts, [0.1, 0.095, 0.09, 0.085, 0.07, 0.03], 5), 'wood', { uv: 'keep', tint: '#7a5435' });
    }
  }
  // gebrochener Mast mit Splitterkrone und Rahstumpf
  const mb = new THREE.Vector3(-0.8, heightAt(-0.8, -1.4), -1.4);
  const mdir = new THREE.Vector3(-Math.sin(0.5), Math.cos(0.5), 0);
  const mt = mb.clone().addScaledVector(mdir, 3.0);
  k.add(taperTube([mb, mb.clone().addScaledVector(mdir, 1.5), mt], [0.17, 0.15, 0.12], 7, false), 'wood', { uv: 'keep', tint: '#9a7048' });
  for (let j = 0; j < 5; j++) {
    const a = (j / 5) * Math.PI * 2;
    const off = new THREE.Vector3(Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08);
    k.add(taperTube([mt.clone().add(off), mt.clone().add(off).addScaledVector(mdir, 0.15 + r() * 0.3)], [0.05, 0.005], 3), 'wood', { uv: 'keep', tint: '#c7a074', occlude: false });
  }
  k.add(band(0.17, 0.1, 0.03, 10), 'iron', { m: new THREE.Matrix4().makeRotationZ(0.5).setPosition(mb.x - Math.sin(0.5) * 0.8, mb.y + Math.cos(0.5) * 0.8, mb.z), uv: 'cyl', occlude: false });
  // zerbrochenes Fass, Seilrolle, eine Kiste mit eingedrücktem Deckel
  const bx = 1.4, bz = -1.6;
  barrelInto(k, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.PI / 2, 0.7, 0)).setPosition(bx, heightAt(bx, bz) + 0.3, bz), 0.8, 0.35, true);
  k.add(new THREE.TorusGeometry(0.3, 0.06, 5, 14), 'rope', { pos: [0.4, heightAt(0.4, -0.3) + 0.07, -0.3], rot: [Math.PI / 2, 0, 0.3] });
  k.add(new THREE.TorusGeometry(0.22, 0.055, 5, 12), 'rope', { pos: [0.45, heightAt(0.4, -0.3) + 0.17, -0.25], rot: [Math.PI / 2 + 0.2, 0, 0] });
  // zerrissenes Segel (Runde 13): Bahnen mit Nähten, Faltenwurf (hängt von der Rah, unten durchgesackt und eingerollt),
  // Liektau als Saum an Ober- und Vorderkante, Riss von der Ecke her mit fein gezacktem Rand und losen Fäden
  // (eigenes, beidseitiges Material)
  // hängt senkrecht an einer schräg gebrochenen Rah am Masttopp (nicht mehr als steife Tafel im Raum)
  const sw = 2.4, sh = 1.7, nx = lo2(20), ny = lo2(14), panels = 4;
  const sm = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, 0.9, 0.12)).setPosition(mt.x + 0.15, mt.y - 0.1 - sh / 2, mt.z + 0.2);
  { const ya = new THREE.Vector3(-sw / 2 - 0.2, sh / 2 + 0.05, 0).applyMatrix4(sm), yb = new THREE.Vector3(sw / 2 + 0.1, sh / 2 + 0.05, 0).applyMatrix4(sm);
    k.add(taperTube([ya, ya.clone().lerp(yb, 0.5), yb], [0.06, 0.07, 0.04], 6), 'wood', { uv: 'keep', tint: '#9a7048' }); }
  // Lage eines Segelpunkts (u, v ∈ 0..1, v = 1 oben an der Rah)
  const drape = (u: number, v: number) => {
    const hang = 1 - v;
    // unten zusammengerafft (Tuch hängt durch und zieht sich zur Mitte)
    const x = (u - 0.5) * sw * (1 - hang * 0.18) + Math.sin(u * 8 + v * 1.5) * 0.05 * hang;
    const y = (v - 0.5) * sh - hang * hang * 0.25;
    // Falten (senkrechte Wellen, unten tiefer), Bauch, unten eingerollte Kante
    const z = Math.sin(u * 8 + v * 1.5) * 0.24 * (0.25 + hang) + Math.sin(u * 3.1 - 0.4) * 0.35 * hang + hang * hang * hang * 0.6 * (u - 0.2);
    return new THREE.Vector3(x, y, z);
  };
  // Riss: von unten rechts schräg nach oben, Rand fein gezackt; ein kleineres Loch links. Ecken jenseits des Risses werden auf
  // die Risslinie gezogen (Rand folgt der Linie statt Gitter-Treppen); Dreiecke ganz im Riss entfallen
  const tearU = (v: number) => 0.62 + v * 0.2 + Math.sin(v * 31) * 0.02 + Math.sin(v * 13 + 1) * 0.035;
  const torn = (u: number, v: number) => u > tearU(v) + 1e-4 || Math.hypot((u - 0.22) * 1.3, v - 0.35) < 0.09 + Math.sin(Math.atan2(v - 0.35, u - 0.22) * 7) * 0.012 - 1e-4;
  const clampUV = (u: number, v: number): [number, number] => {
    u = Math.min(u, tearU(v));
    const du = (u - 0.22) * 1.3, dv = v - 0.35, d = Math.hypot(du, dv), R = 0.09 + Math.sin(Math.atan2(dv, du) * 7) * 0.012;
    if (d < R && d > 1e-6) { u = 0.22 + (du / d) * R / 1.3; v = 0.35 + (dv / d) * R; }
    return [u, v];
  };
  const verts = (u0: number, v0: number, u1: number, v1: number, tri: number[][]) => tri.map(([iu, iv]) => { const [u, v] = clampUV(iu ? u1 : u0, iv ? v1 : v0); return drape(u, v); });
  for (let pnl = 0; pnl < panels; pnl++) {
    const sp: number[] = [];
    const ia = Math.round((pnl / panels) * nx), ib = Math.round(((pnl + 1) / panels) * nx);
    for (let j = 0; j < ny; j++) for (let i = ia; i < ib; i++) {
      const u0 = i / nx, u1 = (i + 1) / nx, v0 = j / ny, v1 = (j + 1) / ny;
      for (const t of [[[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 1], [0, 1]]]) {
        if (t.every((p) => torn(p[0] ? u1 : u0, p[1] ? v1 : v0))) continue;
        for (const v of verts(u0, v0, u1, v1, t)) sp.push(v.x, v.y, v.z);
      }
    }
    if (!sp.length) continue;
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    sg.computeVertexNormals();
    c.add(sg, 'canvas', { m: sm, tint: pnl % 2 ? '#e2d6b6' : '#dccfac', vary: 0.02, occlude: false });
  }
  // Liektau (Saum) oben und an der Vorderkante, jeweils nur über erhaltenem Tuch
  const line = (pts: THREE.Vector3[], rad: number, mat: 'rope' | 'canvas', tint?: string) => {
    for (let q = 0; q + 1 < pts.length; q++) {
      const a0 = pts[q].clone().applyMatrix4(sm), a1 = pts[q + 1].clone().applyMatrix4(sm);
      rodBetween(c, [a0.x, a0.y, a0.z], [a1.x, a1.y, a1.z], rad, mat, { occlude: false, tint }, 3);
    }
  };
  const run = (f: (t: number) => [number, number], n: number) => { const out: THREE.Vector3[] = []; for (let q = 0; q <= n; q++) { const [u, v] = f(q / n); if (torn(u, v)) break; out.push(drape(u, v)); } return out; };
  line(run((t) => [t, 1], 12), 0.025, 'rope');
  line(run((t) => [0, 1 - t], 10), 0.022, 'rope');
  // lose Fäden am Riss
  for (let q = 0; q < 5; q++) {
    const v = 0.15 + q * 0.15, u = tearU(v) - 0.01;
    const p0 = drape(u, v).applyMatrix4(sm), p1 = p0.clone().add(new THREE.Vector3(0.05, -0.18 - r() * 0.15, 0.03));
    rodBetween(c, [p0.x, p0.y, p0.z], [p1.x, p1.y, p1.z], 0.006, 'rope', { occlude: false, tint: '#d9c8a2' }, 3);
  }
  // Ballonhülle, eingefallen über den Felsen gelegt (Bahnen, Flicken)
  const dx = 1.6, dz = 1.8, dy = heightAt(dx, dz);
  for (let i = 0; i < 6; i++) {
    const g = lathe([[1.3, 0], [1.1, 0.25], [0.7, 0.42], [0.2, 0.48], [0.001, 0.48]], 2, (i / 6) * Math.PI * 1.6, (Math.PI * 1.6) / 6);
    const Pq = g.attributes.position;
    for (let v = 0; v < Pq.count; v++) Pq.setY(v, Pq.getY(v) * (0.7 + 0.3 * Math.sin(Pq.getX(v) * 3 + Pq.getZ(v) * 2)));
    g.computeVertexNormals();
    c.add(g, 'canvas', { pos: [dx, dy - 0.02, dz], rot: [0.08, 0.4, -0.05], tint: i % 2 ? '#c8553f' : '#efe1bf', vary: 0.06, occlude: false });
  }
  const group = new THREE.Group();
  const gk = toAtlas(k.finish({ ground: null }));
  const gc = toAtlas(c.finish({ ground: null }));
  const m1 = shared(new THREE.Mesh(gk, solid())), m2 = shared(new THREE.Mesh(gc, cloth()));
  m1.castShadow = m2.castShadow = true;
  group.add(m1, m2);
  ART_STATS['wrack'] = tris(gk) + tris(gc);
  return group;
}

function lo2(n: number) { return ART_RUNTIME.touch ? Math.max(4, Math.round(n * 0.6)) : n; }
