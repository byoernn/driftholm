import * as THREE from 'three/webgpu';
import { fbm, makeNoise2D, rng } from '../core/math';
import { artHooks } from '../art/hooks';

export interface IslandData {
  group: THREE.Group;
  /** Geometrie für den Physik-Collider (Weltkoordinaten relativ zur Insel) */
  colliderVertices: Float32Array;
  colliderIndices: Uint32Array;
  /** Felskegel der Unterseite (Randring + Schichten) – nur für Gleiter-Kollision, nicht für die Figur */
  rockVertices: Float32Array;
  rockIndices: Uint32Array;
  /** Höhe der Oberfläche an (x,z), für Platzierung von Objekten */
  heightAt: (x: number, z: number) => number;
  /** Randradius der Oberseite in Richtung a (atan2(z, x), lokal) */
  edge: (a: number) => number;
  radius: number;
  /**
   * Weitester Punkt des Oberseiten-Rands (Randring-Polygon) in Richtung `a`, gemessen als Projektion auf diese Richtung, über alle
   * Randpunkte, deren seitlicher Abstand zur Richtung höchstens `halfWidth` m ist (plus je ein Nachbarpunkt). Eine senkrechte
   * Wand mit der Außenfläche in diesem Abstand verdeckt den Rand dort vollständig (M4 K1).
   */
  rimReach: (a: number, halfWidth: number) => number;
}

/** Höhe des äußersten Oberseiten-Rings (lokal) – der Rand der Insel */
export const ISLAND_RIM_Y = 0.1;

const GRASS_A = new THREE.Color('#7fae4f');
const GRASS_B = new THREE.Color('#a9c35a');
const DIRT = new THREE.Color('#9a7448');
const ROCK_A = new THREE.Color('#8a6f5c');
const ROCK_B = new THREE.Color('#5e4a40');
const ROCK_C = new THREE.Color('#b08a68');
// M9 12.2: Glutfels (Glutriff) – Asche oben (grau-ocker), Basalt unten mit warmen Glutadern
const ASH_A = new THREE.Color('#8f857a');
const ASH_B = new THREE.Color('#a89a86');
const ASH_RIM = new THREE.Color('#4a4244');
const BASALT_A = new THREE.Color('#4a4446');
const BASALT_B = new THREE.Color('#2c2729');
const BASALT_VEIN = new THREE.Color('#a0482a');

/**
 * Prozedurale schwebende Insel: welliges Plateau oben, zerklüfteter Felskegel unten.
 * Flat Shading + Vertex-Farben für einen handgemachten, stilisierten Look.
 */
export function createIsland(seed: number, radius: number, opts: { plateau?: number; depth?: number; notches?: readonly { deg: number; halfDeg: number }[]; glut?: boolean } = {}): IslandData {
  const glut = !!opts.glut;
  const GA = glut ? ASH_A : GRASS_A, GB = glut ? ASH_B : GRASS_B, GD = glut ? ASH_RIM : DIRT;
  const noise = makeNoise2D(seed);
  const r = rng(seed + 7);
  const plateau = opts.plateau ?? 1.4;
  const depth = opts.depth ?? radius * 1.1;
  const rings = 14, segs = 48;

  // Randradius variiert mit dem Winkel -> organische Silhouette
  const edge = (a: number) => radius * (0.82 + 0.28 * fbm(noise, Math.cos(a) * 1.3 + 10, Math.sin(a) * 1.3 + 10, 3));
  const heightAt = (x: number, z: number) => {
    const a = Math.atan2(z, x);
    const d = Math.hypot(x, z) / edge(a);
    const hills = (fbm(noise, x * 0.06, z * 0.06, 4) - 0.5) * 2 * plateau;
    const falloff = Math.max(0, 1 - Math.pow(d, 4));
    return hills * falloff + 0.4 * falloff;
  };

  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const c = new THREE.Color();

  // Oberseite: Ringe von innen nach außen
  pos.push(0, heightAt(0, 0), 0); col.push(GA.r, GA.g, GA.b);
  for (let i = 1; i <= rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      const rr = (i / rings) * edge(a);
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      const y = i === rings ? ISLAND_RIM_Y : heightAt(x, z);
      pos.push(x, y, z);
      const t = fbm(noise, x * 0.15 + 50, z * 0.15, 2);
      c.copy(GA).lerp(GB, t);
      if (i >= rings - 1) c.lerp(GD, i === rings ? 0.85 : 0.35);
      col.push(c.r, c.g, c.b);
    }
  }
  const ringStart = (i: number) => 1 + (i - 1) * segs;
  for (let j = 0; j < segs; j++) idx.push(0, ringStart(1) + ((j + 1) % segs), ringStart(1) + j);
  for (let i = 1; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = ringStart(i) + j, b = ringStart(i) + ((j + 1) % segs);
      const cc = ringStart(i + 1) + j, d = ringStart(i + 1) + ((j + 1) % segs);
      idx.push(a, b, cc, b, d, cc);
    }
  }
  const topVertexCount = pos.length / 3;
  const topIndexCount = idx.length;

  // Unterseite: Felskegel mit Schichten, endet in einer Spitze
  const notches = opts.notches ?? [];
  const inNotch = (a: number) => notches.some((n) => {
    const d = Math.abs(((a - n.deg * Math.PI / 180) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
    return d <= n.halfDeg * Math.PI / 180;
  });
  const layers = 9;
  const edgeRing = ringStart(rings);
  let prev = edgeRing;
  for (let L = 1; L <= layers; L++) {
    const t = L / layers;
    const start = pos.length / 3;
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      const shrink = Math.pow(1 - t, 1.35);
      const jag = 0.75 + 0.5 * noise(j * 0.9 + L * 3.1, L * 1.7);
      let rr = edge(a) * shrink * (L === layers ? 0 : jag) + (L === layers ? 0 : 0.3);
      // Kerbe (M4 K1): im Winkelfenster ragt der Felskegel nicht über den Rand hinaus
      if (notches.length && inNotch(a)) rr = Math.min(rr, edge(a));
      const y = -depth * t - (r() * 0.6) * depth * 0.08;
      pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr);
      const band = (Math.sin(y * 1.6) * 0.5 + 0.5);
      if (glut) {
        // Basalt, dunkler nach unten; schmale Glutadern in einzelnen Fugen
        c.copy(BASALT_A).lerp(BASALT_B, t * 0.9);
        if (band > 0.93 && (j + L) % 3 === 0) c.lerp(BASALT_VEIN, 0.75);
      } else c.copy(ROCK_A).lerp(ROCK_C, band * 0.6).lerp(ROCK_B, t * 0.8);
      col.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < segs; j++) {
      const a = prev + j, b = prev + ((j + 1) % segs);
      const cc = start + j, d = start + ((j + 1) % segs);
      idx.push(a, cc, b, b, cc, d);
    }
    prev = start;
  }

  // M8 Runde 15: mit dem neuen Stil ersetzt artHooks.island Netz und Material – die alte Darstellung wird dann nicht gebaut
  let mesh: THREE.Mesh;
  if (artHooks.island) mesh = new THREE.Mesh(new THREE.BufferGeometry());
  else {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    const nonIndexed = geo.toNonIndexed();
    nonIndexed.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
    mesh = new THREE.Mesh(nonIndexed, mat);
  }
  mesh.castShadow = true; mesh.receiveShadow = true;

  const group = new THREE.Group();
  group.add(mesh);

  // Collider nur aus der Oberseite (+ Rand) – genügt zum Laufen
  const colliderVertices = new Float32Array(pos.slice(0, topVertexCount * 3));
  const colliderIndices = new Uint32Array(idx.slice(0, topIndexCount));

  // Felskegel: ab dem Randring, Indizes auf diesen Ausschnitt umgerechnet
  const rockVertices = new Float32Array(pos.slice(edgeRing * 3));
  const rockIndices = new Uint32Array(idx.slice(topIndexCount).map((i) => i - edgeRing));

  const rimReach = (a0: number, halfWidth: number) => {
    const ux = Math.cos(a0), uz = Math.sin(a0);
    let best = 0;
    for (let j = 0; j < segs; j++) {
      // Nachbarpunkte mitnehmen: die Sehne zu ihnen kann ins Fenster reichen
      let near = false;
      for (let k = -1; k <= 1 && !near; k++) {
        const a = (((j + k) % segs + segs) % segs / segs) * Math.PI * 2, e = edge(a);
        const px = Math.cos(a) * e, pz = Math.sin(a) * e;
        near = px * ux + pz * uz > 0 && Math.abs(-px * uz + pz * ux) <= halfWidth;
      }
      if (!near) continue;
      const a = (j / segs) * Math.PI * 2, e = edge(a);
      best = Math.max(best, Math.cos(a) * e * ux + Math.sin(a) * e * uz);
    }
    return best;
  };

  const data: IslandData = { group, colliderVertices, colliderIndices, rockVertices, rockIndices, heightAt, edge, radius, rimReach };
  // M8 ?art=neu: neue Darstellung, gleiche Collider-Daten (M9: Glutfels mit eigenen Werkstoffen)
  artHooks.island?.(data, seed, glut ? { glut: true } : undefined);
  return data;
}

/** Deko: Bäume, Felsen, hängende Wurzeln, Wasserfall. */
let decoShared: ReturnType<typeof makeDecoShared> | null = null;
function makeDecoShared() {
  return {
    trunkMat: new THREE.MeshStandardMaterial({ color: '#6b4a30', flatShading: true, roughness: 1 }),
    leafMats: ['#5f9a3e', '#7bb04a', '#4e8a44', '#c49a3c'].map((c) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.9 })),
    rockMat: new THREE.MeshStandardMaterial({ color: '#9a8574', flatShading: true, roughness: 1 }),
    rootMat: new THREE.MeshStandardMaterial({ color: '#5a4030', flatShading: true }),
    trunkGeo: new THREE.CylinderGeometry(0.12, 0.2, 1.6, 6),
    leafGeo: new THREE.IcosahedronGeometry(1, 0),
    rockGeo: new THREE.DodecahedronGeometry(0.6, 0),
  };
}

/**
 * Deko: Bäume, Felsen, hängende Wurzeln. Materialien/Geometrien werden zwischen Inseln geteilt.
 * Gibt die Positionen (lokal) der platzierten Bäume/Felsen zurück; Baumkronen werden in `opts.crowns` gesammelt.
 */
export function decorateIsland(data: IslandData, seed: number, avoid: { x: number; z: number; r: number }[], opts: { count?: number; roots?: number; crowns?: THREE.Mesh[] } = {}): { x: number; z: number }[] {
  if (artHooks.decorate) return artHooks.decorate(data, seed, avoid, opts);
  const r = rng(seed);
  const D = (decoShared ??= makeDecoShared());
  const { trunkMat, leafMats, rockMat, trunkGeo, leafGeo, rockGeo } = D;
  const free = (x: number, z: number) => avoid.every((a) => Math.hypot(x - a.x, z - a.z) > a.r);
  const placedAt: { x: number; z: number }[] = [];

  let placed = 0, tries = 0;
  const count = opts.count ?? 22;
  while (placed < count && tries++ < 400) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * data.radius * 0.72;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (!free(x, z)) continue;
    const y = data.heightAt(x, z);
    if (r() < 0.7) {
      const tree = new THREE.Group();
      const s = 0.6 + r() * 0.6;
      const trunk = new THREE.Mesh(trunkGeo, trunkMat); trunk.position.y = 0.8; tree.add(trunk);
      const leaf = new THREE.Mesh(leafGeo, leafMats[Math.floor(r() * leafMats.length)]);
      leaf.position.y = 2.0; leaf.scale.set(1.1, 1.3, 1.1); leaf.rotation.y = r() * 6; tree.add(leaf);
      const leaf2 = leaf.clone(); leaf2.position.set(0.35, 2.6, 0.1); leaf2.scale.setScalar(0.75); tree.add(leaf2);
      opts.crowns?.push(leaf, leaf2);
      tree.scale.setScalar(s); tree.position.set(x, y - 0.05, z); tree.rotation.y = r() * 6;
      tree.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      data.group.add(tree);
    } else {
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.scale.set(0.6 + r(), 0.4 + r() * 0.6, 0.6 + r());
      rock.position.set(x, y, z); rock.rotation.set(r(), r() * 6, r());
      rock.castShadow = true; rock.receiveShadow = true;
      data.group.add(rock);
    }
    placed++;
    placedAt.push({ x, z });
  }

  // hängende Wurzeln an der Unterseite
  const rootMat = D.rootMat;
  for (let i = 0; i < (opts.roots ?? 26); i++) {
    const a = r() * Math.PI * 2, d = data.radius * (0.35 + r() * 0.45);
    const len = 2 + r() * 5;
    const root = new THREE.Mesh(new THREE.ConeGeometry(0.12 + r() * 0.1, len, 4), rootMat);
    root.position.set(Math.cos(a) * d, -data.radius * 0.35 * (1 - d / data.radius) - len / 2 - 0.5, Math.sin(a) * d);
    root.rotation.set(Math.PI + (r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3);
    data.group.add(root);
  }
  return placedAt;
}
