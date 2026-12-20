import * as THREE from 'three/webgpu';
import type RAPIER_T from '@dimforge/rapier3d-compat';
import { TUNING } from '../config/tuning';
import { DEG } from '../core/math';
import { COLORS, PartList, buildingMaterials } from './buildingModels';

/**
 * Startsteg des Gleiters (M3 6.1) – fester Holzsteg am Inselrand in Richtung 345°, ragt über den Rand, mit Messing-Startschiene.
 * Platzhalter-Geometrie für das Gleiter-Arbeitspaket (Lage, Collider begehbar). Steg-Achse zeigt nach außen.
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
}

export function createLaunchPad(scene: THREE.Scene, RAPIER: typeof RAPIER_T, world: RAPIER_T.World, edge: (a: number) => number, heightAt: (x: number, z: number) => number): LaunchPad {
  const G = TUNING.glider;
  const a = G.padAngleDeg * DEG;
  const ux = Math.cos(a), uz = Math.sin(a);
  const r0 = edge(a) - G.padInset;
  const foot = new THREE.Vector3(ux * r0, heightAt(ux * r0, uz * r0), uz * r0);
  const deckY = foot.y + 0.25;
  const L = G.padLength, Wd = G.padWidth;
  const p = new PartList();
  // Planken (lokal: +X nach außen)
  for (let i = 0; i < 10; i++) {
    const x = (i + 0.5) * (L / 10);
    p.add(new THREE.BoxGeometry(L / 10 - 0.04, 0.12, Wd), i % 2 ? COLORS.wood : COLORS.woodLight, [x, 0.19, 0]);
  }
  // Längsbalken, Stützen, Messing-Startschiene
  for (const s of [-1, 1]) p.add(new THREE.BoxGeometry(L, 0.18, 0.14), COLORS.woodDark, [L / 2, 0.06, s * (Wd / 2 - 0.07)]);
  p.add(new THREE.BoxGeometry(L, 0.06, 0.12), COLORS.brass, [L / 2, 0.28, 0]);
  p.add(new THREE.BoxGeometry(0.2, 0.25, 0.5), COLORS.brassDark, [L - 0.15, 0.36, 0]);
  for (const x of [0.4, L * 0.55]) for (const s of [-1, 1]) p.rod([x, 0.1, s * 0.5], [x - 0.9, -2.2, s * 0.3], 0.09, COLORS.woodDark, 5);
  const mesh = new THREE.Mesh(p.merge(), buildingMaterials().matte);
  mesh.castShadow = mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.add(mesh);
  group.position.set(foot.x, foot.y, foot.z);
  group.rotation.y = -a;
  scene.add(group);
  // begehbarer Collider der Planken
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);
  const c = new THREE.Vector3(L / 2, 0.19, 0).applyQuaternion(q).add(foot);
  world.createCollider(RAPIER.ColliderDesc.cuboid(L / 2, 0.06, Wd / 2).setTranslation(c.x, c.y, c.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
  const tip = new THREE.Vector3(L, 0.25, 0).applyQuaternion(q).add(foot);
  return { group, foot, tip, angle: a, deckY };
}
