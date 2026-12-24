import * as THREE from 'three/webgpu';
import type RAPIER_T from '@dimforge/rapier3d-compat';
import { TUNING } from '../config/tuning';
import { DEG } from '../core/math';
import { COLORS, PartList, buildingMaterials } from './buildingModels';
import { artHooks } from '../art/hooks';

/**
 * Startsteg des Gleiters (M3 6.1) – fester Holzsteg am Inselrand in Richtung 345°, ragt über den Rand, mit Messing-Startschiene.
 * Eigener Look (ART-DIRECTION „Handwerk-Fantasy“): Planken auf zwei Längsbalken, schräge Streben zum Fels, Poller mit Tauwerk
 * am Fuß, Messing-Drehteller am Liegeplatz, Fangbügel und Signallaterne am äußeren Ende, Windsack am Mast.
 * Steg-Achse zeigt nach außen (lokal +X).
 */
export interface LaunchPad {
  group: THREE.Group;
  /** Fußpunkt (inselseitiges Ende) auf dem Gelände und äußeres Ende (Weltkoordinaten) */
  foot: THREE.Vector3;
  tip: THREE.Vector3;
  /** Richtung nach außen (Polarwinkel, rad) */
  angle: number;
  /** Oberkante der Planken (y) */
  deckY: number;
  /** Windsack (flattert, dreht in den Wind) und Signallaterne (blinkt im Startlauf) */
  sock: THREE.Object3D;
  lamp: THREE.Mesh;
  collider: RAPIER_T.Collider;
}

export function createLaunchPad(scene: THREE.Scene, RAPIER: typeof RAPIER_T, world: RAPIER_T.World, edge: (a: number) => number, heightAt: (x: number, z: number) => number): LaunchPad {
  const G = TUNING.glider;
  const a = G.padAngleDeg * DEG;
  const ux = Math.cos(a), uz = Math.sin(a);
  const r0 = edge(a) - G.padInset;
  const foot = new THREE.Vector3(ux * r0, heightAt(ux * r0, uz * r0), uz * r0);
  const deckY = foot.y + 0.25;
  const L = G.padLength, Wd = G.padWidth;
  const C = COLORS;
  const p = new PartList();
  // Planken (lokal: +X nach außen), leicht unregelmäßig
  const n = 12;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * (L / n);
    const w = Wd + (i % 3 === 1 ? 0.08 : i % 3 === 2 ? -0.05 : 0);
    p.add(new THREE.BoxGeometry(L / n - 0.05, 0.1, w), i % 2 ? C.wood : C.woodLight, [x, 0.2, (i % 2 ? 0.02 : -0.02)]);
  }
  // Längsbalken und Querjoche
  for (const s of [-1, 1]) p.add(new THREE.BoxGeometry(L + 0.3, 0.2, 0.16), C.woodDark, [L / 2 - 0.15, 0.05, s * (Wd / 2 - 0.1)]);
  for (const x of [0.3, L * 0.5, L - 0.3]) p.add(new THREE.BoxGeometry(0.18, 0.16, Wd + 0.3), C.woodDark, [x, -0.1, 0]);
  // Messing-Startschiene mit Nieten
  p.add(new THREE.BoxGeometry(L - 0.2, 0.05, 0.14), C.brass, [L / 2, 0.275, 0]);
  for (let i = 0; i < 7; i++) p.add(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 6), C.brassDark, [0.4 + i * (L - 0.8) / 6, 0.31, 0]);
  // Messing-Drehteller am Liegeplatz
  p.add(new THREE.CylinderGeometry(0.55, 0.55, 0.04, 16), C.brassDark, [G.dockOffset, 0.27, 0]);
  p.add(new THREE.TorusGeometry(0.55, 0.035, 4, 18), C.brass, [G.dockOffset, 0.29, 0], [Math.PI / 2, 0, 0]);
  // Fangbügel am äußeren Ende
  p.rod([L - 0.1, 0.25, -0.45], [L + 0.05, 0.8, -0.3], 0.04, C.brass, 6);
  p.rod([L - 0.1, 0.25, 0.45], [L + 0.05, 0.8, 0.3], 0.04, C.brass, 6);
  p.rod([L + 0.05, 0.8, -0.3], [L + 0.05, 0.8, 0.3], 0.04, C.brass, 6);
  // schräge Streben zum Fels (zwei Paare) und Tau-Abspannung
  for (const x of [L * 0.45, L * 0.85]) for (const s of [-1, 1]) p.rod([x, 0.0, s * 0.5], [x - 2.6, -2.8, s * 0.35], 0.09, C.woodDark, 6);
  for (const s of [-1, 1]) p.rod([L - 0.2, 0.0, s * 0.55], [L * 0.45 - 2.6, -2.8, s * 0.35], 0.025, C.rope, 4);
  // Poller mit Tauwicklung am Fuß
  for (const s of [-1, 1]) {
    p.add(new THREE.CylinderGeometry(0.13, 0.15, 0.9, 7), C.woodDark, [0.1, 0.45, s * (Wd / 2 + 0.25)]);
    p.add(new THREE.TorusGeometry(0.15, 0.045, 4, 10), C.rope, [0.1, 0.62, s * (Wd / 2 + 0.25)], [Math.PI / 2, 0, 0]);
    p.add(new THREE.TorusGeometry(0.15, 0.045, 4, 10), C.rope, [0.1, 0.5, s * (Wd / 2 + 0.25)], [Math.PI / 2, 0, 0]);
  }
  // Mast mit Laternenarm am äußeren Ende (rechts), Werkzeugkiste am Fuß (links)
  const mastX = L - 0.5, mastZ = Wd / 2 + 0.12, mastH = 2.3;
  p.add(new THREE.CylinderGeometry(0.06, 0.08, mastH, 6), C.woodDark, [mastX, 0.2 + mastH / 2, mastZ]);
  p.rod([mastX, 0.2 + mastH - 0.15, mastZ], [mastX + 0.45, 0.2 + mastH - 0.05, mastZ], 0.03, C.brassDark, 5);
  p.add(new THREE.BoxGeometry(0.7, 0.42, 0.42), C.wood, [0.75, 0.46, -(Wd / 2 + 0.38)], [0, 0.15, 0]);
  p.add(new THREE.BoxGeometry(0.74, 0.06, 0.46), C.brassDark, [0.75, 0.69, -(Wd / 2 + 0.38)], [0, 0.15, 0]);
  // M8 ?art=neu: feste Teile und Windsack im neuen Stil (gleiche Maße, gleiche Knoten)
  const art = artHooks.launchPad?.(L, Wd, G.dockOffset, [L - 0.5, Wd / 2 + 0.12, 2.3]);
  const mesh = new THREE.Mesh(art ? art.geometry as THREE.BufferGeometry : p.merge(), art ? art.material as THREE.Material : buildingMaterials().matte);
  mesh.castShadow = mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.add(mesh);
  // Signallaterne (leuchtet warm, blinkt im Startlauf)
  // Runde 18 (?art=neu): kleine Laterne (Kolben, Kappe, Fuß) statt Oktaeder
  const fxa = artHooks.fx?.();
  const lamp = new THREE.Mesh(fxa ? fxa.lampGeometry(0.12) : new THREE.OctahedronGeometry(0.13, 0), new THREE.MeshBasicMaterial({ color: '#ffc46a', vertexColors: !!fxa }));
  lamp.position.set(mastX + 0.45, 0.2 + mastH - 0.25, mastZ);
  group.add(lamp);
  // Windsack: Segeltuch-Kegel mit rotbraunen Ringen, dreht sich um den Mast
  const sp = new PartList();
  for (let i = 0; i < 4; i++) {
    const r1 = 0.17 - i * 0.03, r2 = 0.14 - i * 0.03;
    const g = new THREE.CylinderGeometry(r2, r1, 0.3, 8, 1, true);
    g.rotateZ(Math.PI / 2);
    sp.add(g, i % 2 ? C.patch : C.canvas, [0.2 + i * 0.3, 0, 0]);
  }
  sp.add(new THREE.TorusGeometry(0.17, 0.02, 4, 10), C.brass, [0.05, 0, 0], [0, Math.PI / 2, 0]);
  const sock = new THREE.Mesh(art ? art.sock as THREE.BufferGeometry : sp.merge(), art ? art.material as THREE.Material : buildingMaterials().canvas);
  sock.position.set(mastX, 0.2 + mastH, mastZ);
  group.add(sock);
  group.position.set(foot.x, foot.y, foot.z);
  group.rotation.y = -a;
  scene.add(group);
  // begehbarer Collider der Planken
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);
  const c = new THREE.Vector3(L / 2, 0.19, 0).applyQuaternion(q).add(foot);
  const collider = world.createCollider(RAPIER.ColliderDesc.cuboid(L / 2, 0.06, Wd / 2).setTranslation(c.x, c.y, c.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
  const tip = new THREE.Vector3(L, 0.25, 0).applyQuaternion(q).add(foot);
  return { group, foot, tip, angle: a, deckY, sock, lamp, collider };
}
