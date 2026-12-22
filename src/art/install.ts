import * as THREE from 'three/webgpu';
import { artHooks } from './hooks';
import { artIsland, artDecorate } from './islandArt';
import { turretArtGeos, turretArtMats } from './turretArt';
import { gliderArt } from './gliderArt';
import { ART_STATS } from './config';
import { bakeEach, bakeMode, bakeMs, prebakeTextures } from './textures';

/**
 * M8 `?art=neu`: neuen Stil einhängen (vor dem Bau der Welt aufrufen). Wird per dynamischem Import geladen,
 * damit das Hauptpaket ohne Schalter unverändert bleibt.
 */
export function installArt() {
  artHooks.island = artIsland;
  artHooks.decorate = artDecorate;
  artHooks.turretGeos = turretArtGeos;
  artHooks.turretMats = turretArtMats;
  artHooks.glider = gliderArt;
}

/** Licht des neuen Stils: etwas wärmere Sonne, kühlere Himmelsaufhellung, weichere Schattenkante */
export function tuneArtScene(scene: THREE.Scene, sun: THREE.DirectionalLight) {
  sun.color.set('#ffe8c8');
  sun.intensity = 2.9;
  sun.shadow.normalBias = 0.03;
  scene.traverse((o) => {
    const h = o as THREE.HemisphereLight;
    if (h.isHemisphereLight) { h.color.set('#bcdcff'); h.groundColor.set('#e0b282'); h.intensity = 1.15; }
  });
}

export const artInfo = () => ({ bakeMs: Math.round(bakeMs), bakeMode, bakeEach: { ...bakeEach }, tris: { ...ART_STATS } });

/** Texturen vorab in Workern backen (parallel zum Start von Physik und Renderer) */
export const prebakeArt = () => prebakeTextures();
