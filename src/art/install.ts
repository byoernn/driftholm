import * as THREE from 'three/webgpu';
import { artHooks } from './hooks';
import { artIsland, artDecorate, GAP_CHECK } from './islandArt';
import { turretArtGeos, turretArtMats } from './turretArt';
import { gliderArt } from './gliderArt';
import { cloudArt } from './cloudArt';
import { artBuildingMats, artModelGeo, artScaffoldGeo, artSocketGeometry } from './buildingArt';
import { heartArt, heartStoneMaterial } from './heartArt';
import { carrierArt, enemyArt } from './enemyArt';
import { lanternFrameArt } from './lanternArt';
import { crateArt, traderRaftArt, wreckDecoArt } from './eventArt';
import { playerArt } from './playerArt';
import { benchArt, helmArt } from './helmArt';
import { findMossRock, findRock } from './findArt';
import { padArt, waterfallArt } from './padArt';
import { ART_RUNTIME, ART_STATS } from './config';
import { emberColumnMaterial, emberGlow, emberGroundMaterial, glutRockNeedle } from './materials';
import { TUNING } from '../config/tuning';
import { isTouchDevice } from '../input/touch';
import { bakeEach, bakeMode, bakeMs, cacheHits, prebakeTextures } from './textures';

/**
 * M8 `?art=neu`: neuen Stil einhängen (vor dem Bau der Welt aufrufen). Wird per dynamischem Import geladen,
 * damit das Hauptpaket ohne Schalter unverändert bleibt.
 */
export function installArt() {
  ART_RUNTIME.touch = isTouchDevice();
  artHooks.island = artIsland;
  artHooks.decorate = artDecorate;
  artHooks.turretGeos = turretArtGeos;
  artHooks.turretMats = turretArtMats;
  artHooks.glider = gliderArt;
  artHooks.clouds = cloudArt;
  artHooks.buildingGeo = artModelGeo;
  artHooks.buildingMats = artBuildingMats;
  artHooks.scaffoldGeo = artScaffoldGeo;
  artHooks.socketGeo = artSocketGeometry;
  artHooks.heart = heartArt;
  artHooks.launchPad = padArt;
  artHooks.waterfall = waterfallArt;
  artHooks.enemies = enemyArt;
  artHooks.carrier = carrierArt;
  artHooks.lanternFrame = lanternFrameArt;
  artHooks.traderRaft = traderRaftArt;
  artHooks.wreckDeco = wreckDecoArt;
  artHooks.crate = crateArt;
  artHooks.player = playerArt;
  artHooks.helm = helmArt;
  artHooks.bench = benchArt;
  artHooks.heartStoneMaterial = heartStoneMaterial;
  artHooks.findRock = findRock;
  artHooks.findMossRock = findMossRock;
  // M9 12.2: Glutriff – Basalt der Nadeln, Riffsäule (Fresnel, Schlieren), Glutgrund
  artHooks.ember = () => ({ basalt: glutRockNeedle(), column: emberColumnMaterial(TUNING.ember.view.columnOpacity * 2.2), ground: emberGroundMaterial(), glow: emberGlow });
  // Runde 11: Bauzeit je Hook messen (Startzeit-Arbeit; artInfo().hookMs) – nur beim Aufruf, nichts pro Bild
  const h = artHooks as unknown as Record<string, unknown>;
  for (const k of Object.keys(h)) {
    const f = h[k];
    if (typeof f !== 'function') continue;
    h[k] = (...a: unknown[]) => { const t0 = performance.now(); try { return (f as (...x: unknown[]) => unknown)(...a); } finally { const kk = k === 'island' || k === 'decorate' ? `${k} ${a[1] as number >= 1000 ? 'fern' : a[1]}` : k; HOOK_MS[kk] = (HOOK_MS[kk] ?? 0) + performance.now() - t0; HOOK_N[kk] = (HOOK_N[kk] ?? 0) + 1; } };
  }
}
const HOOK_MS: Record<string, number> = {};
const HOOK_N: Record<string, number> = {};

/** Licht des neuen Stils: etwas wärmere Sonne, kühlere Himmelsaufhellung, weichere Schattenkante */
export function tuneArtScene(scene: THREE.Scene, sun: THREE.DirectionalLight) {
  sun.color.set('#ffe8c8');
  sun.intensity = 2.6;
  sun.shadow.normalBias = 0.03;
  scene.traverse((o) => {
    const h = o as THREE.HemisphereLight;
    if (h.isHemisphereLight) { h.color.set('#bcdcff'); h.groundColor.set('#dcc6a6'); h.intensity = 1.05; }
  });
}

export const artInfo = () => ({ bakeMs: Math.round(bakeMs), bakeMode, cacheHits, bakeEach: { ...bakeEach }, tris: { ...ART_STATS }, homeGap: { ...GAP_CHECK }, hookMs: Object.fromEntries(Object.entries(HOOK_MS).map(([k, v]) => [k, `${Math.round(v)} ms × ${HOOK_N[k]}`])) });

/** Texturen vorab in Workern backen (parallel zum Start von Physik und Renderer) */
export const prebakeArt = () => prebakeTextures();
