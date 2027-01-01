import * as THREE from 'three/webgpu';
import { artHooks } from './hooks';
import { artIsland, artDecorate, GAP_CHECK } from './islandArt';
import { basaltNeedle } from './basaltArt';
import { turretArtGeos, turretArtMats } from './turretArt';
import { gliderArt } from './gliderArt';
import { cloudArt } from './cloudArt';
import { artBuildingMats, artModelGeo, artScaffoldGeo, artSocketGeometry } from './buildingArt';
import { heartArt, heartStoneMaterial } from './heartArt';
import { carrierArt, enemyArt } from './enemyArt';
import { clampArt } from './clampArt';
import { sealArt } from './sealArt';
import { forgeArt } from './forgeArt';
import { lanternFrameArt } from './lanternArt';
import { crateArt, traderRaftArt, wreckDecoArt } from './eventArt';
import { playerArt } from './playerArt';
import { benchArt, helmArt } from './helmArt';
import { findMossRock, findRock } from './findArt';
import { padArt, waterfallArt } from './padArt';
import { fxArt } from './fxArt';
import { ART_RUNTIME, ART_STATS } from './config';
import { emberGlow, glutRockNeedle } from './materials';
import { geoHits, geoMisses } from './geoCache';
export { createReveal } from './reveal';
import { isTouchDevice } from '../input/touch';
import { bakeDone, bakeFull, bakeFullMs, bakeEach, bakeMode, bakeMs, cacheHits, prebakeTextures, texList } from './textures';

/**
 * M8 `?art=neu`: neuen Stil einhängen (vor dem Bau der Welt aufrufen). Wird per dynamischem Import geladen,
 * damit das Hauptpaket ohne Schalter unverändert bleibt.
 */
export function installArt() {
  ART_RUNTIME.touch = isTouchDevice();
  artHooks.island = artIsland;
  artHooks.texList = texList;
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
  artHooks.fx = fxArt;
  artHooks.clamp = clampArt;
  artHooks.seal = sealArt;
  artHooks.forge = forgeArt;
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
  // M9 12.2: Glutriff – Basalt der Nadeln und Glut-Leuchten der Adern (Säulen und Glutgrund: emberShaders, beide Stile)
  artHooks.ember = () => ({ basalt: glutRockNeedle(), glow: emberGlow, needle: basaltNeedle });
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

export const artInfo = () => ({ bakeMs: Math.round(bakeMs), bakeMode, cacheHits, bakeFullMs: Math.round(bakeFullMs), geoCache: { hits: geoHits, misses: geoMisses }, bakeEach: { ...bakeEach }, tris: { ...ART_STATS }, homeGap: { ...GAP_CHECK }, hookMs: Object.fromEntries(Object.entries(HOOK_MS).map(([k, v]) => [k, `${Math.round(v)} ms × ${HOOK_N[k]}`])) });

/** Texturen vorab in Workern backen (parallel zum Start von Physik und Renderer) */
export const prebakeArt = () => prebakeTextures();
/** Runde 14: alle Backaufträge fertig (vor dem ersten Bild abwarten; der Weltbau lief parallel) */
export const artBakeDone = () => bakeDone();
/** Runde 14: alle Texturen in voller Auflösung (Aufnahmen/Tests) */
export const artBakeFull = () => bakeFull();

/**
 * Runde 14 (Startzeit): Schattendurchgang – undurchsichtige Materialien brauchen dort keine Farbe. three.js übernimmt sonst für jedes
 * Material mit `map`/`colorNode` dessen ganzen Farbgraphen (Atlas, Rauschen …) in den Schatten-Shader, nur um Alpha zu lesen: ein
 * eigenes Schattenprogramm je Material. Ohne Alphatest/Transparenz/Maske teilen sie sich jetzt einen Tiefen-Shader (je Lageknoten).
 */
export function shareShadowNodes(renderer: unknown) {
  type Nodes = { version: number; colorNode: unknown; depthNode: unknown; positionNode: unknown };
  const r = renderer as { _getShadowNodes?: (m: THREE.Material) => Nodes };
  const orig = r._getShadowNodes?.bind(r);
  if (!orig) return;
  const plain = new WeakMap<Nodes, Nodes>();
  r._getShadowNodes = (m: THREE.Material) => {
    const c = orig(m);
    const n = m as THREE.Material & { castShadowNode?: unknown; maskNode?: unknown; maskShadowNode?: unknown; alphaMap?: unknown };
    if (!c.colorNode || m.transparent || m.alphaTest > 0 || m.alphaHash || n.castShadowNode || n.maskNode || n.maskShadowNode || n.alphaMap) return c;
    let p = plain.get(c);
    if (!p) { p = { ...c, colorNode: null }; plain.set(c, p); }
    return p;
  };
}
