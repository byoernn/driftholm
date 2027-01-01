import * as THREE from 'three/webgpu';
import { wetDark, wetDim, wetOn, wetRoughDry, wetRoughWet, wetSheen, wetSheenK, wetSheenPow, heartPos, amberC, amberK } from './mood';
import { attribute, dFdx, dFdy, float, floor, fract, mix, normalMap, normalView, normalWorld, positionViewDirection, positionWorld, pow, sin, smoothstep, step, texture, uniform, uv, vec2, vec3, vertexColor } from 'three/tsl';
import { ART } from './config';
import { onTexLand, tex, usesPainted, type TexKey } from './textures';
import type { MatKey } from './kit';

/**
 * M8 Runde 4 – Werkstoff-Atlas der Bauwerke: Holz, Stein, Messing, Eisen, Fels, Tau und Segeltuch liegen in einer Textur (4 × 2 Zellen),
 * dazu eine Zelle „Glimmen“ ohne Textur (leuchtet in der Vertex-Farbe). Jedes Teil trägt seine Zelle im Attribut `cell`.
 * So zeichnet ein ganzes Bauwerk (je Baustufe) mit einem einzigen Aufruf statt einem je Werkstoff – bei voller Materialwirkung.
 * Abtastung mit eigenen Ableitungen (keine Mip-Naht an der Kachelgrenze), Normalen-Rahmen aus der ungekachelten UV.
 */

const CELLS: TexKey[] = ['wood', 'stone', 'brass', 'iron', 'rock', 'rope', 'canvas'];
/** Zellen-Nummer je Werkstoff des Baukastens */
export const CELL: Partial<Record<MatKey, number>> = { wood: 0, bark: 0, stone: 1, brass: 2, iron: 3, rock: 4, stoneRough: 4, terrain: 4, soil: 4, rope: 5, canvas: 6, glow: 7, plain: 8, grass: 4, leaves: 0 };
const COLS = 4, ROWS = 2, INSET = 0.02;

let atlas: { map: THREE.DataTexture; normal: THREE.DataTexture; orm: THREE.DataTexture } | null = null;

/** Zellen in eine Textur packen (große Texturen werden auf Zellgröße verkleinert) */
function copyCell(out: { map: Uint8Array; normal: Uint8Array; orm: Uint8Array }, s: number, W: number, k: TexKey, ci: number) {
  const t = tex(k);
  const f = t.size / s;
  const ox = (ci % COLS) * s, oy = Math.floor(ci / COLS) * s;
  for (const ch of ['map', 'normal', 'orm'] as const) {
    const src = t[ch].image.data as Uint8Array, dst = out[ch];
    // Runde 11 (Startzeit): gleiche Größe → zeilenweise kopieren; halbe Größe → 2×2-Mittel ohne innere Schleifen
    if (f === 1) {
      for (let y = 0; y < s; y++) dst.set(src.subarray(y * s * 4, (y + 1) * s * 4), ((oy + y) * W + ox) * 4);
    } else if (f === 2) {
      const sw = t.size * 4;
      for (let y = 0; y < s; y++) {
        let d = ((oy + y) * W + ox) * 4, a = y * 2 * sw;
        for (let x = 0; x < s; x++, d += 4, a += 8) {
          const b = a + sw;
          dst[d] = (src[a] + src[a + 4] + src[b] + src[b + 4] + 2) >> 2;
          dst[d + 1] = (src[a + 1] + src[a + 5] + src[b + 1] + src[b + 5] + 2) >> 2;
          dst[d + 2] = (src[a + 2] + src[a + 6] + src[b + 2] + src[b + 6] + 2) >> 2;
          dst[d + 3] = (src[a + 3] + src[a + 7] + src[b + 3] + src[b + 7] + 2) >> 2;
        }
      }
    } else for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const d = ((oy + y) * W + ox + x) * 4;
      for (let c = 0; c < 4; c++) {
        let acc = 0;
        for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) acc += src[((y * f + j) * t.size + x * f + i) * 4 + c];
        dst[d + c] = acc / (f * f);
      }
    }
  }
}

function buildAtlas() {
  const s = Math.min(...CELLS.map((k) => tex(k).size));
  const W = s * COLS, H = s * ROWS;
  const out = { map: new Uint8Array(W * H * 4), normal: new Uint8Array(W * H * 4), orm: new Uint8Array(W * H * 4) };
  CELLS.forEach((k, ci) => copyCell(out, s, W, k, ci));
  const mk = (data: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = ART.anisotropy;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.name = 'art:atlas';
    t.needsUpdate = true;
    return t;
  };
  const res = { map: mk(out.map, true), normal: mk(out.normal, false), orm: mk(out.orm, false) };
  // Runde 15: Texturen, die beim Bau noch im Worker backten (Platzhalter = schwarz), nachtragen, sobald sie eintreffen –
  // sonst blieb die Zelle schwarz (Befund: Steigschlot schwarz beim allerersten Start)
  onTexLand((k) => {
    const ci = CELLS.indexOf(k);
    if (ci < 0) return;
    copyCell(out, s, W, k, ci);
    res.map.needsUpdate = res.normal.needsUpdate = res.orm.needsUpdate = true;
  });
  return res;
}

const mats = new Map<string, THREE.MeshStandardNodeMaterial>();

/** Werte je Atlas-Material (Randglanz, Fülllicht, Metall, Sturm-Glanz); der Shader liest sie je Objekt aus `material.userData.atlas` */
/** edge (Runde 22): dunkle Außenkante 0..1 (nur Silhouette, z. B. Figur im Glutriff vor heller Säule); 0 = aus */
export interface AtlasParams { rim: THREE.Color; rimPow: number; rimK: number; lift: number; metal: number; storm: THREE.Color; moss: number; edge: number }
type AtlasGraph = Pick<THREE.MeshStandardNodeMaterial, 'colorNode' | 'normalNode' | 'roughnessNode' | 'metalnessNode' | 'aoNode' | 'emissiveNode'>;
let graph: AtlasGraph | null = null;

/**
 * Runde 14 (Startzeit): EIN Knotengraph für alle Atlas-Materialien. Die Unterschiede (Randglanz der Figur/Gegner, Fülllicht,
 * Metall, Sturm-Glanz) sind Uniforms, die je gezeichnetem Objekt aus `material.userData.atlas` gelesen werden. Gleiche Knoten ⇒
 * gleicher Cache-Schlüssel: three.js baut den Shader nur einmal (je Seite/Instanzierung) statt je Variante, und alle Varianten
 * teilen sich Programm und Pipeline.
 */
function atlasGraph(): AtlasGraph {
  if (graph) return graph;
  atlas ??= buildAtlas();
  const cell = attribute('cell', 'float');
  const raw = uv();
  const scale = vec2(1 / COLS, 1 / ROWS).mul(1 - 2 * INSET);
  const cxy = vec2(cell.sub(floor(cell.mul(1 / COLS)).mul(COLS)), floor(cell.mul(1 / COLS)));
  const auv = cxy.add(fract(raw).mul(1 - 2 * INSET).add(INSET)).mul(vec2(1 / COLS, 1 / ROWS)).min(vec2(1, 1));
  const gx = dFdx(raw).mul(scale), gy = dFdy(raw).mul(scale);
  // Zelle 7 = Glimmen (leuchtet), Zelle 8 = schlicht (nur Vertex-Farbe, z. B. Haut, Glas)
  const glow = step(float(6.5), cell).mul(float(1).sub(step(float(7.5), cell)));
  const plain = step(float(7.5), cell);
  const flat = glow.add(plain);
  const alb = texture(atlas.map, auv).grad(gx, gy);
  const orm = texture(atlas.orm, auv).grad(gx, gy);
  // Holz: verwittert – etwas heller und grauer als die Grundtextur (Sonne, Wind, Alter)
  const isWood = float(1).sub(step(float(0.5), cell));
  const lum = alb.r.mul(0.3).add(alb.g.mul(0.55)).add(alb.b.mul(0.15));
  const weathered = mix(alb.rgb, vec3(lum.mul(1.04), lum, lum.mul(0.9)), 0.3).mul(1.32);
  // Runde 24: gemalte Kacheln je Zelle (1 = gemalt): Helligkeit je Werkstoff, keine Holz-Aufhellung, Tönung nur mit Anteil tintKeep
  const PA = ART.painted, cellIs = (i: number) => step(float(i - 0.5), cell).mul(float(1).sub(step(float(i + 0.5), cell)));
  const pOn = (k: TexKey) => (usesPainted(k) ? 1 : 0);
  const painted = cellIs(0).mul(pOn('wood')).add(cellIs(1).mul(pOn('stone'))).add(cellIs(2).mul(pOn('brass'))).add(cellIs(4).mul(pOn('rock'))).add(cellIs(6).mul(pOn('canvas')));
  const gain = float(1).add(cellIs(0).mul(pOn('wood') * (PA.gain.wood - 1))).add(cellIs(1).mul(pOn('stone') * (PA.gain.stone - 1)))
    .add(cellIs(2).mul(pOn('brass') * (PA.gain.brass - 1))).add(cellIs(4).mul(pOn('rock') * (PA.gain.rock - 1))).add(cellIs(6).mul(pOn('canvas') * (PA.gain.canvas - 1)));
  const vc = vertexColor().rgb, vcl = vc.dot(vec3(0.2126, 0.7152, 0.0722));
  // Farbton der Vertex-Farbe entfernen (Helligkeit bleibt): Faktor, der mit der Vertex-Farbe multipliziert mix(grau, vc, keep) ergibt
  const untint = mix(vec3(1, 1, 1), mix(vec3(vcl, vcl, vcl), vc, PA.tintKeep).div(vc.max(0.02)), painted);
  // Stein und Fels: Moos auf nach oben zeigenden Flächen – fleckig in großen Flächen (aus der Ferne lesbar), dazu in den Fugen
  const isStone = step(float(0.5), cell).mul(float(1).sub(step(float(1.5), cell))).add(step(float(3.5), cell).mul(float(1).sub(step(float(4.5), cell))));
  const pw = positionWorld;
  const patch = sin(pw.x.mul(1.3).add(sin(pw.z.mul(0.9)).mul(1.7))).mul(sin(pw.z.mul(1.1).add(pw.y.mul(2.3)))).mul(0.5).add(0.5);
  const up = smoothstep(float(0.45), float(0.85), normalWorld.y);
  // Runde 16: Moosmenge je Material (Uniform; Siegelring im Glutriff: wenig, das Moos kommt dort als Polster-Geometrie)
  const uMoss = uniform(1).onObjectUpdate(({ material }) => ((material?.userData.atlas as AtlasParams | undefined) ?? NO_PARAMS).moss);
  const moss = up.mul(smoothstep(float(0.35), float(0.65), patch).mul(0.8).add(smoothstep(float(0.5), float(0.28), lum).mul(mix(float(0.6), float(PA.mossDark), painted)))).min(0.9).mul(isStone).mul(uMoss);
  const mossC = mix(vec3(0.22, 0.34, 0.1), vec3(0.38, 0.48, 0.16), patch);
  // Grundstimmung: Stein nass (dunkler, glänzender; mood.ts – neutral 1)
  const wetS = isStone.mul(float(1).sub(moss));
  // Runde 21: Nässe fleckig auf waagerechten Steinflächen (Rauschmaske aus der Weltlage) – unterbrochene Glanzreflexe wie v3
  const nz = sin(pw.x.mul(0.8).add(sin(pw.z.mul(0.53)).mul(2.1))).mul(sin(pw.z.mul(0.71).add(sin(pw.x.mul(0.37)).mul(1.7)))).add(sin(pw.x.mul(2.9).add(pw.z.mul(2.3))).mul(0.3));
  // Runde 22: Fugen (wenig Verdeckungs-Licht im ORM-Atlas) bleiben matt und trocken
  const wetM = smoothstep(float(0.75), float(0.95), normalWorld.y).mul(smoothstep(float(0.0), float(0.3), nz)).mul(smoothstep(float(0.55), float(0.8), orm.r)).mul(isStone).mul(wetOn);
  const base = mix(mix(alb.rgb, weathered, isWood.mul(float(1).sub(painted))).mul(gain).mul(untint), mossC, moss).mul(mix(float(1), wetDark, wetS)).mul(float(1).sub(wetM.mul(wetDim)));
  const colorNode = mix(base, vec3(1, 1, 1), flat);
  // Werte je Objekt (aus dem Material des gerade gezeichneten Objekts)
  const P = (m: THREE.Material | null) => (m?.userData.atlas as AtlasParams | undefined) ?? NO_PARAMS;
  const U = {
    rim: uniform(new THREE.Color()).onObjectUpdate(({ material }) => P(material).rim),
    rimPow: uniform(5).onObjectUpdate(({ material }) => P(material).rimPow),
    rimK: uniform(0).onObjectUpdate(({ material }) => P(material).rimK),
    lift: uniform(0).onObjectUpdate(({ material }) => P(material).lift),
    metal: uniform(0.55).onObjectUpdate(({ material }) => P(material).metal),
    storm: uniform(new THREE.Color()).onObjectUpdate(({ material }) => P(material).storm),
    edge: uniform(0).onObjectUpdate(({ material }) => P(material).edge ?? 0),
  };
  const ndv = float(1).sub(normalView.dot(positionViewDirection).abs());
  // Runde 22: dunkle Außenkante (Silhouette, Fresnel-Band ganz außen) – dunkelt Albedo, Fülllicht und Randglanz ab (der warme Rand liegt dann innen)
  const edgeF = float(1).sub(smoothstep(float(0.8), float(0.96), ndv).mul(U.edge));
  let em = vertexColor().rgb.mul(glow).mul(1.3);
  em = em.add(U.rim.mul(pow(ndv, U.rimPow).mul(U.rimK)).mul(edgeF));
  // Runde 7: Fülllicht (Eigenhelligkeit aus der Albedo) – Figur bleibt im Gegenlicht lesbar
  em = em.add(colorNode.mul(vertexColor().rgb).mul(U.lift).mul(edgeF));
  // M7 4.4 Sturm-Glanz der Gegner (sonst 0)
  em = em.add(U.storm.mul(ndv.mul(ndv).mul(1.4).add(0.6)));
  // Runde 21: Fake-Spiegelung der Wolkendecke auf nassen Flecken (streifender Blick), am Herzstein ein bernsteinfarbener Reflex (kein Punktlicht)
  const graze = pow(ndv, float(3));
  // Runde 22: steilere Fresnel-Kurve (frontal halb so stark, flach stärker), in kurze Glanzstreifen zerteilt (gestreckte Wellen)
  const streak = smoothstep(float(0.35), float(0.95), sin(pw.x.mul(1.9).add(pw.z.mul(0.45)).add(sin(pw.z.mul(2.6).add(pw.x.mul(0.3))).mul(1.3))));
  em = em.add(vec3(wetSheen as any).mul(wetM.mul(pow(ndv, wetSheenPow)).mul(streak.mul(0.75).add(0.25)).mul(wetSheenK)));
  const dH = positionWorld.xz.sub(vec2(heartPos.x, heartPos.z)).length();
  em = em.add(vec3(amberC as any).mul(wetM.mul(smoothstep(float(4.5), float(1.0), dH)).mul(graze.mul(0.7).add(0.3)).mul(amberK)));
  graph = {
    colorNode: colorNode.mul(edgeF),
    normalNode: normalMap(mix(texture(atlas.normal, auv).grad(gx, gy).rgb, vec3(0.5, 0.5, 1), flat)),
    // Stein: trocken wetRoughDry, nasse Flecken wetRoughWet (+0,1 Streuung); neutral (wetOn 0) = Atlas-Rauheit
    // (Moos auf nassen Flecken glänzt mit, etwas weniger)
    roughnessNode: mix(mix(mix(orm.g, mix(wetRoughDry, wetRoughWet.add(nz.mul(0.05).add(0.05)), wetM.div(isStone.mul(wetOn).max(1e-3)).min(1)), isStone.mul(wetOn)), mix(float(1), float(0.5), wetM), moss), mix(float(0.35), float(0.62), plain), flat),
    // ohne Umgebungsbild wirken volle Metalle im Schatten schwarz – Messing/Eisen bleiben halb matt
    metalnessNode: orm.b.mul(float(1).sub(flat)).mul(U.metal),
    aoNode: mix(orm.r, float(1), flat),
    emissiveNode: em,
  };
  return graph;
}
const NO_PARAMS: AtlasParams = { rim: new THREE.Color(0, 0, 0), rimPow: 5, rimK: 0, lift: 0, metal: 0.55, storm: new THREE.Color(0, 0, 0), moss: 1, edge: 0 };

/**
 * Das eine Material aller Bauwerke (Stufen, Sockel, Gerüst, Steg, Herz-Fassung, Figur). `rim` (Runde 5): kalter Randglanz für die
 * Gegner (Silhouette auf große Distanz), `side` für doppelseitige Tuchflächen. `own`: eigenes Material (z. B. eigener Sturm-Glanz).
 */
export function atlasMaterial(o: { rim?: string; side?: THREE.Side; rimPow?: number; rimK?: number; lift?: number; metal?: number; own?: string; moss?: number } = {}): THREE.MeshStandardNodeMaterial {
  const key = `${o.rim ?? ''}:${o.side ?? 0}:${o.rimPow ?? 5}:${o.rimK ?? 0.6}:${o.lift ?? 0}:${o.metal ?? 0.55}:${o.own ?? ''}:${o.moss ?? 1}`;
  const have = mats.get(key);
  if (have) return have;
  const g = atlasGraph();
  const m = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: o.side ?? THREE.FrontSide });
  Object.assign(m, g);
  const params: AtlasParams = {
    rim: new THREE.Color(o.rim ?? '#000000'), rimPow: o.rimPow ?? 5, rimK: o.rim ? o.rimK ?? 0.6 : 0,
    lift: o.lift ?? 0, metal: o.metal ?? 0.55, storm: new THREE.Color(0, 0, 0), moss: o.moss ?? 1, edge: 0,
  };
  m.userData.atlas = params;
  m.name = 'art:atlas' + (o.rim ? ':rim' : '');
  mats.set(key, m);
  return m;
}

/** Kit-Ergebnis (Gruppen je Werkstoff) → eine Geometrie mit Zellen-Attribut, ohne Gruppen */
export function toAtlas(r: { geometry: THREE.BufferGeometry; keys: MatKey[] }): THREE.BufferGeometry {
  const g = r.geometry;
  const n = g.getAttribute('position').count;
  const cell = new Float32Array(n);
  for (const gr of g.groups) cell.fill(CELL[r.keys[gr.materialIndex ?? 0]] ?? 0, gr.start, gr.start + gr.count);
  g.setAttribute('cell', new THREE.BufferAttribute(cell, 1));
  g.clearGroups();
  return g;
}
