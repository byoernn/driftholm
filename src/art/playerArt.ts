import * as THREE from 'three/webgpu';
import { Kit, bevelCyl, chamferBox, lathe, rodBetween, taperTube, type MatKey, type PartOpts } from './kit';
import { atlasMaterial, toAtlas } from './atlas';
import { ART, ART_RUNTIME, ART_STATS, tris } from './config';

/**
 * M8 Runde 5 – Spielfigur „Bastler“: erwachsene Handwerkerin/Handwerker in Arbeitskleidung. Lederschürze über dem Hemd,
 * hochgekrempelte Ärmel, Werkzeuggurt (Hammer, Schlüssel, Taschen), Lederkappe mit Schutzbrille auf der Stirn, Schal,
 * Rückentriebwerk aus zwei Messing-Druckkesseln im Holzgestell. Von hinten lesbar: Kessel-Paar, Brillenriemen, Schalenden.
 *
 * Proportionen erwachsen (Kopf ≈ 1/7 der Größe, schmale Schultern über breiter Hüfte, lange Beine). Ein Material (Atlas),
 * fünf Teile (Körper, zwei Beine, zwei Arme) für einfache Gelenkposen beim Laufen, Springen und Fliegen. Füße bei y = 0, Blick −Z.
 */
const C = {
  shirt: '#8fb0bc', sleeve: '#82a3b0', trousers: '#6f5a46', leather: '#a06a3e', leatherDark: '#6e4a2c', boot: '#5a4030',
  skin: '#d6a07c', hair: '#4a3020', scarf: '#c0503a', lens: '#20303a', brass: '#ffe2b0', iron: '#c8ccd4', wood: '#c89a6a',
};
const F = () => ART.figure;
/** Touch-Sparstufe: weniger Segmente an Drehkörpern und Kugeln */
const LO = () => ART_RUNTIME.touch;
const sg = (n: number) => (LO() ? Math.max(4, Math.round(n * 0.7)) : n);

function part(k: Kit, geo: THREE.BufferGeometry, mat: MatKey, o: PartOpts) { k.add(geo, mat, { wear: 0.3, ...o }); }

/** Körper ohne Gliedmaßen: Rumpf, Schürze, Gurt, Kopf, Triebwerk */
function bodyGeo() {
  const k = new Kit(5);
  // Becken (Hose) und Rumpf (Hemd) als Drehkörper, vorn-hinten abgeflacht
  part(k, lathe([[0, 0.78], [0.2, 0.8], [0.235, 0.9], [0.22, 0.99], [0, 1.0]], sg(8)), 'canvas', { scale: [1, 1, 0.78], tint: C.trousers, uv: 'cyl', grain: 1 });
  part(k, lathe([[0, 0.96], [0.215, 0.98], [0.235, 1.12], [0.265, 1.3], [0.255, 1.4], [0.17, 1.47], [0.07, 1.5], [0, 1.5]], sg(8)), 'canvas', { scale: [1, 1, 0.74], tint: C.shirt, uv: 'cyl', grain: 1 });
  // Gurt mit Schnalle
  part(k, lathe([[0.232, 0.94], [0.255, 0.94], [0.255, 1.02], [0.232, 1.02]], sg(10)), 'canvas', { scale: [1, 1, 0.8], tint: C.leatherDark, uv: 'cyl' });
  part(k, chamferBox(0.09, 0.07, 0.03, 0.01), 'brass', { pos: [0, 0.98, -0.205], tint: C.brass });
  // Werkzeug am Gurt: Taschen links/rechts, Hammer links, Schlüssel rechts
  for (const s of [-1, 1]) part(k, chamferBox(0.12, 0.14, 0.08, 0.02), 'canvas', { pos: [s * 0.22, 0.92, -0.06], rot: [0, s * 0.3, 0], tint: C.leather });
  rodBetween(k, [-0.27, 1.0, 0.04], [-0.29, 0.72, 0.06], 0.018, 'wood', { tint: C.wood }, 5);
  part(k, chamferBox(0.05, 0.05, 0.15, 0.012), 'iron', { pos: [-0.29, 0.72, 0.06], tint: C.iron });
  part(k, chamferBox(0.03, 0.24, 0.015, 0.005), 'brass', { pos: [0.27, 0.86, 0.06], rot: [0, 0, -0.15], tint: C.brass });
  part(k, new THREE.TorusGeometry(0.035, 0.012, 3, 6), 'brass', { pos: [0.285, 0.74, 0.06], tint: C.brass });
  // Lederschürze: um den Körper gewölbter Rock (Teil-Drehkörper vorn), Latz bis zur Brust, Tasche, Nackenband
  const front = Math.PI, arc = (w: number) => [front - w, 2 * w] as const;
  const [p0, pl] = arc(0.95);
  part(k, lathe([[0.3, 0.5], [0.268, 0.75], [0.25, 0.95], [0.252, 1.0]], 6, p0, pl), 'canvas', { scale: [1, 1, 0.82], tint: C.leather, uv: 'cyl', grain: 1 });
  part(k, lathe([[0.3, 0.5], [0.268, 0.75], [0.25, 0.95], [0.252, 1.0]].reverse() as [number, number][], 6, p0, pl), 'canvas', { scale: [0.99, 1, 0.81], tint: C.leatherDark });
  const [q0, ql] = arc(0.55);
  part(k, lathe([[0.255, 0.98], [0.26, 1.15], [0.285, 1.3], [0.27, 1.38]], 4, q0, ql), 'canvas', { scale: [1, 1, 0.8], tint: C.leather, uv: 'cyl', grain: 1 });
  part(k, chamferBox(0.2, 0.1, 0.03, 0.01), 'canvas', { pos: [0, 0.8, -0.235], rot: [0.08, 0, 0], tint: C.leatherDark });
  part(k, chamferBox(0.04, 0.04, 0.012, 0.004), 'brass', { pos: [0, 0.84, -0.252], tint: C.brass });
  for (const s of [-1, 1]) rodBetween(k, [s * 0.14, 1.36, -0.2], [s * 0.07, 1.5, -0.02], 0.014, 'canvas', { tint: C.leatherDark }, 3);
  // Tragegurte des Triebwerks über den Schultern
  for (const s of [-1, 1]) {
    rodBetween(k, [s * 0.13, 1.2, -0.19], [s * 0.15, 1.46, -0.06], 0.022, 'canvas', { tint: C.leatherDark }, 4);
    rodBetween(k, [s * 0.15, 1.46, -0.06], [s * 0.14, 1.4, 0.2], 0.022, 'canvas', { tint: C.leatherDark }, 4);
  }
  // Hals, Kopf (leicht oval), Nase, Ohren
  part(k, bevelCyl(0.065, 0.12, 0.01, 7), 'plain', { pos: [0, 1.53, 0], tint: C.skin });
  part(k, new THREE.SphereGeometry(1, sg(9), sg(7)), 'plain', { pos: [0, 1.665, -0.01], scale: [0.1, 0.125, 0.11], tint: C.skin });
  part(k, new THREE.ConeGeometry(0.022, 0.06, 4), 'plain', { pos: [0, 1.65, -0.125], rot: [-Math.PI / 2, 0, 0], tint: C.skin });
  for (const s of [-1, 1]) {
    part(k, new THREE.SphereGeometry(1, sg(4), sg(3)), 'plain', { pos: [s * 0.1, 1.655, 0.0], scale: [0.015, 0.03, 0.022], tint: C.skin });
    // Augen und Brauen (freundlich: Brauen leicht gehoben)
    part(k, new THREE.SphereGeometry(1, sg(5), sg(4)), 'plain', { pos: [s * 0.036, 1.68, -0.113], scale: [0.013, 0.016, 0.012], tint: '#2a1e18' });
    part(k, chamferBox(0.04, 0.009, 0.012, 0.003), 'canvas', { pos: [s * 0.037, 1.705, -0.112], rot: [0, 0, s * -0.18], tint: C.hair });
  }
  part(k, chamferBox(0.045, 0.008, 0.01, 0.003), 'plain', { pos: [0, 1.618, -0.111], tint: '#9a5a4a' });
  // Haar im Nacken, Lederkappe mit Schirmrand, Brille auf der Stirn (Riemen rundum)
  part(k, new THREE.SphereGeometry(1, sg(8), sg(4), 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.4), 'canvas', { pos: [0, 1.66, 0.015], scale: [0.107, 0.12, 0.112], tint: C.hair });
  part(k, new THREE.SphereGeometry(1, sg(9), sg(4), 0, Math.PI * 2, 0, Math.PI * 0.5), 'canvas', { pos: [0, 1.7, 0.0], scale: [0.115, 0.1, 0.122], tint: C.leather });
  part(k, lathe([[0.112, 1.695], [0.13, 1.695], [0.13, 1.71], [0.112, 1.715]], sg(10)), 'canvas', { scale: [1, 1, 1.06], tint: C.leatherDark });
  part(k, lathe([[0.118, 1.725], [0.126, 1.725], [0.126, 1.75], [0.118, 1.75]], sg(10)), 'canvas', { scale: [1, 1, 1.06], tint: '#3a2a20' });
  for (const s of [-1, 1]) {
    part(k, new THREE.TorusGeometry(0.036, 0.012, 4, 8), 'brass', { pos: [s * 0.045, 1.745, -0.122], rot: [-0.35, 0, 0], tint: C.brass });
    part(k, bevelCyl(0.03, 0.02, 0.004, 8), 'plain', { pos: [s * 0.045, 1.745, -0.12], rot: [Math.PI / 2 - 0.35, 0, 0], tint: C.lens });
  }
  // Schal: Wulst um den Hals, Knoten hinten mit zwei wehenden Enden
  part(k, new THREE.TorusGeometry(0.1, 0.04, 5, 10), 'canvas', { pos: [0, 1.5, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.85, 1], tint: C.scarf });
  part(k, new THREE.SphereGeometry(0.045, sg(5), sg(4)), 'canvas', { pos: [0.03, 1.49, 0.1], tint: C.scarf });
  k.add(taperTube([new THREE.Vector3(0.03, 1.49, 0.1), new THREE.Vector3(0.07, 1.38, 0.16), new THREE.Vector3(0.05, 1.24, 0.2)], [0.04, 0.035, 0.02], 4), 'canvas', { scale: [1, 1, 0.5], tint: C.scarf });
  // Runde 16: langes Ende über die rechte Schulter neben dem Kessel – aus der weiteren Kamera (Figur von hinten, klein im Bild) der
  // rote Farbtupfer gegen das Grün; vorher verdeckten die Kessel beide Enden
  k.add(taperTube([new THREE.Vector3(0.06, 1.48, 0.1), new THREE.Vector3(0.19, 1.45, 0.22), new THREE.Vector3(0.26, 1.32, 0.34), new THREE.Vector3(0.29, 1.12, 0.4)], [0.05, 0.05, 0.042, 0.025], 4), 'canvas', { scale: [1, 1, 1], tint: C.scarf });
  // Rückentriebwerk: Holzgestell, zwei Messingkessel mit Eisenbändern, Ventilrad, Düsen
  part(k, chamferBox(0.36, 0.5, 0.06, 0.015), 'wood', { pos: [0, 1.13, 0.2], tint: C.wood, grain: 1 });
  for (const s of [-1, 1]) {
    part(k, bevelCyl(0.095, 0.46, 0.03, 9), 'brass', { pos: [s * 0.11, 1.12, 0.31], tint: C.brass });
    part(k, new THREE.SphereGeometry(0.095, sg(9), sg(3), 0, Math.PI * 2, 0, Math.PI / 2), 'brass', { pos: [s * 0.11, 1.35, 0.31], tint: C.brass });
    for (const y of [0.97, 1.27]) part(k, lathe([[0.096, y - 0.02], [0.108, y - 0.02], [0.108, y + 0.02], [0.096, y + 0.02]], sg(9)), 'iron', { pos: [s * 0.11, 0, 0.31], tint: C.iron });
    part(k, new THREE.CylinderGeometry(0.035, 0.07, 0.1, 7), 'iron', { pos: [s * 0.11, 0.81, 0.31], tint: '#9aa0a8' });
    part(k, bevelCyl(0.04, 0.06, 0.01, 7), 'iron', { pos: [s * 0.11, 0.88, 0.31], tint: C.iron });
  }
  part(k, new THREE.TorusGeometry(0.05, 0.012, 3, 8), 'iron', { pos: [0, 1.42, 0.3], rot: [Math.PI / 2, 0, 0], tint: '#b04030' });
  rodBetween(k, [0, 1.36, 0.3], [0, 1.42, 0.3], 0.01, 'iron', { tint: C.iron }, 4);
  return finish(k, 'figur:körper');
}

/** Bein (Drehpunkt Hüfte bei y = 0): Hose, Knie, Stiefel mit Messingschnalle */
function legGeo(s: number) {
  const k = new Kit(9 + s);
  const h = F().hipY;
  k.add(taperTube([new THREE.Vector3(0, 0.05, 0), new THREE.Vector3(0, 0.45 - h, -0.01), new THREE.Vector3(0, 0.16 - h, 0.005)], [0.095, 0.075, 0.06], 7, false), 'canvas', { tint: C.trousers, uv: 'cyl' });
  part(k, bevelCyl(0.07, 0.2, 0.02, 7), 'canvas', { pos: [0, 0.12 - h, 0], tint: C.boot });
  part(k, chamferBox(0.12, 0.09, 0.25, 0.03), 'canvas', { pos: [0, 0.045 - h, -0.045], tint: C.boot });
  part(k, chamferBox(0.13, 0.025, 0.27, 0.008), 'wood', { pos: [0, 0.012 - h, -0.045], tint: '#5a4030' });
  part(k, chamferBox(0.03, 0.03, 0.012, 0.004), 'brass', { pos: [s * 0.06, 0.17 - h, -0.03], tint: C.brass });
  return finish(k, 'figur:bein');
}

/** Arm (Drehpunkt Schulter): Ärmel bis zum Ellbogen, hochgekrempelt, Unterarm, Lederhandschuh */
function armGeo(s: number) {
  const k = new Kit(13 + s);
  k.add(taperTube([new THREE.Vector3(0, 0.03, 0), new THREE.Vector3(s * 0.02, -0.26, 0)], [0.07, 0.06], 7), 'canvas', { tint: C.sleeve, uv: 'cyl' });
  part(k, lathe([[0.058, -0.3], [0.072, -0.3], [0.072, -0.25], [0.058, -0.25]], sg(7)), 'canvas', { pos: [s * 0.02, 0, 0], tint: C.shirt });
  k.add(taperTube([new THREE.Vector3(s * 0.02, -0.28, 0), new THREE.Vector3(s * 0.025, -0.5, -0.03)], [0.05, 0.04], 6), 'plain', { tint: C.skin });
  part(k, chamferBox(0.08, 0.11, 0.07, 0.02), 'canvas', { pos: [s * 0.025, -0.56, -0.03], tint: C.leatherDark });
  part(k, lathe([[0.045, -0.51], [0.058, -0.51], [0.058, -0.47], [0.045, -0.47]], sg(6)), 'canvas', { pos: [s * 0.025, 0, -0.03], tint: C.leatherDark });
  return finish(k, 'figur:arm');
}

function finish(k: Kit, name: string) {
  const g = toAtlas(k.finish({ ground: null, aoScale: 0.6 }));
  g.computeBoundingSphere();
  ART_STATS[name] = tris(g);
  return g;
}

/** Düsenflammen: zwei Kegel unter den Düsen (gleiches Flackern wie bisher, über flame.scale) */
function flameObj() {
  const m = new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.85, depthWrite: false });
  const core = new THREE.MeshBasicMaterial({ color: '#fff2c4', transparent: true, opacity: 0.9, depthWrite: false });
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const o = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.5, 7), m);
    o.position.set(s * 0.11, 0.0, 0); g.add(o);
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.26, 6), core);
    c.position.set(s * 0.11, 0.1, 0); g.add(c);
  }
  // Drehpunkt an den Düsen: Kegel zeigen nach unten (Gruppe um x gedreht), Ursprung bei der Düsenmündung
  for (const o of g.children) o.position.y += 0.25;
  g.position.set(0, 0.76, 0.31);
  g.rotation.x = Math.PI;
  return g;
}

export function playerArt() {
  const P = F();
  const mat = atlasMaterial({ rim: '#ffd6a0', rimPow: 2.5, rimK: 0.9, lift: 0.24 });
  const root = new THREE.Group();
  const body = new THREE.Mesh(bodyGeo(), mat);
  const lg = legGeo(1), ag = armGeo(1);
  const mk = (g: THREE.BufferGeometry, x: number, y: number) => {
    const piv = new THREE.Group(); piv.position.set(x, y, 0);
    piv.add(new THREE.Mesh(g, mat)); root.add(piv); return piv;
  };
  const legR = mk(lg, P.hipX, P.hipY), legL = mk(legGeo(-1), -P.hipX, P.hipY);
  const armR = mk(ag, P.shoulderX, P.shoulderY), armL = mk(armGeo(-1), -P.shoulderX, P.shoulderY);
  armR.rotation.z = -P.armOut; armL.rotation.z = P.armOut;
  root.add(body);
  const flame = flameObj();
  root.add(flame);
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.parent !== flame) o.castShadow = true; });
  ART_STATS['figur:gesamt'] = tris(body.geometry) + 2 * tris(lg) + 2 * tris(ag);
  let lean = 0;
  /** Pose je Bild: phase = Schrittphase (rad), move 0..1 Laufanteil, grounded, jet = Triebwerk an, vy = Steiggeschwindigkeit */
  const pose = (phase: number, move: number, grounded: boolean, jet: boolean, vy: number, dt: number) => {
    let leg = 0, arm = 0, legAir = 0, armAir = 0;
    if (grounded) {
      leg = Math.sin(phase) * P.legSwing * move;
      arm = Math.sin(phase) * P.armSwing * move;
    } else if (jet) {
      legAir = P.jetLegs; armAir = P.jetArms;
    } else {
      legAir = vy > 0 ? P.jumpLegs : P.fallLegs; armAir = P.jumpArms;
    }
    lean += ((grounded ? 0 : 1) - lean) * Math.min(1, dt * 8);
    legR.rotation.x = -leg + lean * legAir;
    legL.rotation.x = leg + lean * legAir * 0.6;
    armR.rotation.x = arm - lean * armAir * 0.5;
    armL.rotation.x = -arm - lean * armAir * 0.5;
    armR.rotation.z = -P.armOut - lean * armAir;
    armL.rotation.z = P.armOut + lean * armAir;
  };
  return { body: root, flame, pose };
}
