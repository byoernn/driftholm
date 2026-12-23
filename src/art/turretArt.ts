import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { Kit, bevelCyl, chamferBox, lathe, rodBetween, type MatKey } from './kit';
import { artMaterial, artMaterials } from './materials';
import { atlasMaterial, toAtlas } from './atlas';
import { ART_STATS, tris } from './config';

/**
 * M8 Geschützturm „Fasswall-Kanone“ (eigener Entwurf): Sockel aus grob behauenen Feldsteinen unter einer gemauerten Trommel,
 * darin glimmende Kristall-/Glutsplitter als Band; darauf eine drehbare Fass-Lafette aus Dauben mit Eisenreifen, ein
 * Plankenschild mit Eisenbändern, das Verschlussstück aus Messing mit Kühlrippen und Trommelmagazin, zwei Eisenläufe mit
 * Messingmanschetten. Gleiche Knoten, Drehpunkte und Maße wie das bisherige Modell (turret.ts), nur neue Teile.
 */

type Slot = 'base' | 'ring' | 'accent' | 'housing' | 'seat' | 'shield' | 'breech' | 'barrel' | 'tip';
interface Built { geos: Record<Slot, THREE.BufferGeometry>; keys: Record<Slot, MatKey[]> }

let built: Built | null = null;

/** Ring/Akzent liegen im Modell mit rotation.x = +90° – Geometrie hier vorab zurückdrehen */
const unrotX = (g: THREE.BufferGeometry) => { g.rotateX(-Math.PI / 2); return g; };

function build(): Built {
  const top = TUNING.build.socketHeight;
  const hb = 1.1 - top; // Höhe der Trommel
  const geos = {} as Record<Slot, THREE.BufferGeometry>, keys = {} as Record<Slot, MatKey[]>;
  const put = (slot: Slot, kit: Kit, ground: number | null, post?: (g: THREE.BufferGeometry) => void) => {
    const r = kit.finish({ ground });
    post?.(r.geometry);
    // Runde 4: alles außer dem Glimmband im Werkstoff-Atlas (ein Zeichenaufruf je Teil)
    if (slot !== 'accent') toAtlas(r);
    geos[slot] = r.geometry; keys[slot] = r.keys;
  };

  // ---------- Sockel: Feldsteinkranz + gemauerte Trommel (lokal: Mitte, −hb/2 … +hb/2) ----------
  {
    const k = new Kit(11);
    const y0 = -hb / 2;
    // gemauerte Trommel mit leichter Neigung und gefaster Oberkante
    k.add(lathe([[0, y0], [1.24, y0], [1.22, y0 + hb * 0.6], [1.17, hb / 2 - 0.05], [1.12, hb / 2], [0, hb / 2]], 22), 'stone', { uv: 'cyl', tint: '#f2e9dc' });
    // Feldsteine unten: unregelmäßig, gefast, leicht gekippt
    const n = 13;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + k.rnd() * 0.15;
      const w = 0.5 + k.rnd() * 0.22, h = 0.3 + k.rnd() * 0.14, d = 0.38 + k.rnd() * 0.1;
      const rr = 1.26 + k.rnd() * 0.05;
      k.add(chamferBox(w, h, d, 0.07), 'stoneRough', { pos: [Math.sin(a) * rr, y0 + h / 2 - 0.04, Math.cos(a) * rr], rot: [(k.rnd() - 0.5) * 0.12, a + (k.rnd() - 0.5) * 0.15, (k.rnd() - 0.5) * 0.1], tint: '#efe6da' });
    }
    // Lafette darüber verdeckt die Oberkante
    k.occluder(0, hb / 2 + 0.55, 0, 0.9);
    put('base', k, y0);
  }

  // ---------- Drehkranz: Messingband mit Nieten ----------
  {
    const k = new Kit(12);
    k.add(lathe([[0.96, -0.07], [1.12, -0.07], [1.16, -0.03], [1.16, 0.03], [1.12, 0.07], [0.96, 0.07]], 32), 'brass', { uv: 'cyl' });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      k.add(lathe([[0.035, 0], [0.032, 0.02], [0.015, 0.035], [0, 0.038]], 6), 'iron', { pos: [0, 0, 1.15], rot: [Math.PI / 2, 0, 0], m: new THREE.Matrix4().makeRotationY(a), occlude: false });
    }
    put('ring', k, null, unrotX);
  }

  // ---------- Akzent: Band aus Kristall-/Glutsplittern ----------
  {
    const k = new Kit(13);
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const g = new THREE.OctahedronGeometry(0.1, 0);
      g.scale(1.7, 0.55, 0.45);
      k.add(g, 'glow', { pos: [Math.sin(a) * 1.25, (i % 2) * 0.03, Math.cos(a) * 1.25], rot: [0, a, 0], occlude: false, vary: 0 });
    }
    put('accent', k, null, unrotX);
  }

  // ---------- Lafette: Fass aus Dauben mit Eisenreifen, Bohlendeck (lokal um y = 0, Höhe 0,7) ----------
  {
    const k = new Kit(14);
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      // Daube: leicht bauchig über zwei gekippte Hälften
      const g = chamferBox(0.33, 0.68, 0.07, 0.018);
      // Daube bauchig biegen (Fassform)
      const P = g.attributes.position;
      for (let v = 0; v < P.count; v++) { const y = P.getY(v); P.setZ(v, P.getZ(v) + 0.06 * (1 - (y / 0.34) ** 2)); }
      k.add(g, 'wood', { pos: [Math.sin(a) * 0.86, 0, Math.cos(a) * 0.86], rot: [0, a, 0], grain: 1, tint: i % 3 === 0 ? '#e6d2b8' : '#fff4e4' });
    }
    for (const y of [-0.22, 0.22]) k.add(lathe([[0.93, y - 0.045], [0.955, y - 0.03], [0.955, y + 0.03], [0.93, y + 0.045]], 28), 'iron', { uv: 'cyl' });
    // Deck aus Bohlen
    for (let i = -3; i <= 3; i++) {
      const w = Math.sqrt(Math.max(0.01, 0.9 * 0.9 - (i * 0.24) ** 2)) * 2;
      k.add(chamferBox(0.23, 0.06, w, 0.015), 'wood', { pos: [i * 0.245, 0.33, 0], grain: 2, tint: i % 2 ? '#e0cbb0' : '#f6e8d4' });
    }
    // Lagerböcke für die Schildzapfen
    for (const s of [-1, 1]) {
      k.add(chamferBox(0.14, 0.42, 0.5, 0.03), 'wood', { pos: [s * 0.52, 0.55, -0.05], grain: 1, tint: '#cdb293' });
      k.add(chamferBox(0.16, 0.05, 0.54, 0.01), 'iron', { pos: [s * 0.52, 0.74, -0.05] });
    }
    k.occluder(0, -0.75, 0, 1.2).occluder(0, 0.75, -0.2, 0.45);
    put('housing', k, -0.36);
  }

  // ---------- Sitz: Brett auf Bock, Polster aus geöltem Tuch ----------
  {
    const k = new Kit(15);
    k.add(chamferBox(0.5, 0.07, 0.4, 0.02), 'wood', { pos: [0, -0.02, 0], grain: 0 });
    k.add(chamferBox(0.44, 0.07, 0.34, 0.03), 'canvas', { pos: [0, 0.05, 0], tint: '#8c5a3a' });
    rodBetween(k, [-0.18, -0.05, 0.15], [-0.2, 0.42, 0.24], 0.03, 'wood');
    rodBetween(k, [0.18, -0.05, 0.15], [0.2, 0.42, 0.24], 0.03, 'wood');
    k.add(chamferBox(0.46, 0.14, 0.05, 0.015), 'wood', { pos: [0, 0.36, 0.23], rot: [-0.2, 0, 0], grain: 0 });
    put('seat', k, null);
  }

  // ---------- Schild: Bohlen auf Bogen, Eisenbänder, Nieten (Bogen −0,9 … +0,9 rad um +z wie bisher) ----------
  {
    const k = new Kit(16);
    const n = 7, R = 0.95;
    for (let i = 0; i < n; i++) {
      const th = -0.9 + (i + 0.5) * (1.8 / n);
      const h = 0.6 + (i % 2) * 0.06 + (i === 3 ? 0.05 : 0);
      k.add(chamferBox(0.25, h, 0.07, 0.018), 'wood', { pos: [Math.sin(th) * R, (h - 0.9) / 2, Math.cos(th) * R], rot: [0, th, 0], grain: 1, tint: i % 2 ? '#d7c0a2' : '#f2e2cc' });
    }
    for (const y of [-0.36, 0.0]) {
      k.add(lathe([[R + 0.035, y - 0.04], [R + 0.05, y - 0.03], [R + 0.05, y + 0.03], [R + 0.035, y + 0.04]], 14, -0.92, 1.84), 'iron', { uv: 'cyl' });
      for (let i = 0; i < 6; i++) {
        const th = -0.8 + i * 0.32;
        k.add(lathe([[0.026, 0], [0.02, 0.015], [0, 0.024]], 6), 'brass', { pos: [0, y, R + 0.045], rot: [Math.PI / 2, 0, 0], m: new THREE.Matrix4().makeRotationY(th), occlude: false });
      }
    }
    put('shield', k, null);
  }

  // ---------- Verschluss: Messinggehäuse mit Kühlrippen, Holzwangen, Trommelmagazin, Handräder ----------
  {
    const k = new Kit(17);
    const body = lathe([[0, -0.42], [0.2, -0.42], [0.24, -0.36], [0.24, 0.3], [0.2, 0.38], [0, 0.38]], 16);
    k.add(body, 'brass', { rot: [Math.PI / 2, 0, 0], uv: 'cyl' });
    for (let i = 0; i < 5; i++) k.add(lathe([[0.24, -0.02], [0.3, -0.012], [0.3, 0.012], [0.24, 0.02]], 16), 'iron', { rot: [Math.PI / 2, 0, 0], pos: [0, 0, -0.3 + i * 0.1], uv: 'cyl', occlude: false });
    for (const s of [-1, 1]) {
      k.add(chamferBox(0.1, 0.36, 0.72, 0.025), 'wood', { pos: [s * 0.34, -0.02, 0.02], grain: 2 });
      // Handrad
      k.add(lathe([[0.13, -0.02], [0.15, -0.012], [0.15, 0.012], [0.13, 0.02]], 14), 'iron', { rot: [0, 0, Math.PI / 2], pos: [s * 0.44, 0.0, 0.2], uv: 'cyl' });
      for (let j = 0; j < 4; j++) { const a = j * Math.PI / 2; rodBetween(k, [s * 0.44, 0, 0.2], [s * 0.44, Math.sin(a) * 0.14, 0.2 + Math.cos(a) * 0.14], 0.012, 'iron', { occlude: false }, 5); }
      k.add(bevelCyl(0.035, 0.12, 0.01, 8), 'brass', { rot: [0, 0, Math.PI / 2], pos: [s * 0.4, 0, 0.2] });
    }
    // Trommelmagazin oben
    k.add(bevelCyl(0.2, 0.16, 0.03, 18), 'brass', { pos: [0, 0.33, 0.12], rot: [0, 0, 0], uv: 'cyl' });
    k.add(bevelCyl(0.06, 0.05, 0.01, 10), 'iron', { pos: [0, 0.43, 0.12] });
    put('breech', k, null);
  }

  // ---------- Lauf: Eisenrohr, Messingmanschetten (lokal entlang y, Mündung bei +0,9) ----------
  {
    const k = new Kit(18);
    k.add(lathe([[0, -0.9], [0.11, -0.9], [0.125, -0.86], [0.125, -0.55], [0.105, -0.5], [0.095, 0.82], [0.085, 0.9], [0.05, 0.9], [0.05, 0.75]], 14), 'iron', { uv: 'cyl' });
    for (const y of [-0.7, -0.15, 0.45]) k.add(lathe([[0.1, y - 0.06], [0.128, y - 0.045], [0.128, y + 0.045], [0.1, y + 0.06]], 14), 'brass', { uv: 'cyl', occlude: false });
    put('barrel', k, null);
  }

  // ---------- Mündung: gefräster Messingkranz (Achse z wie der Torus des Altmodells) ----------
  {
    const k = new Kit(19);
    k.add(lathe([[0.08, -0.05], [0.125, -0.04], [0.135, 0.0], [0.12, 0.05], [0.075, 0.05], [0.07, 0.0]], 14), 'brass', { uv: 'cyl', rot: [Math.PI / 2, 0, 0], occlude: false });
    put('tip', k, null);
  }
  ART_STATS['turm (alle teile, 2 läufe)'] = (Object.keys(geos) as Slot[]).reduce((a, k) => a + tris(geos[k]) * (k === 'barrel' || k === 'tip' ? 2 : 1), 0);
  return { geos, keys };
}

export function turretArtGeos() { return (built ??= build()).geos; }

const matCache = new Map<boolean, Record<string, THREE.Material | THREE.Material[]>>();
export function turretArtMats(glut: boolean) {
  let m = matCache.get(glut);
  if (m) return m;
  const { keys } = (built ??= build());
  const v = glut ? 'glut' : 'crystal';
  const A = atlasMaterial();
  m = {
    stone: A, brass: A, accent: artMaterials(keys.accent, v), wood: A, woodDark: A,
    shield: A, breech: A, barrel: A,
  };
  // Mündungskranz nutzt im Turm das Messing-Material des Rings (gleicher Schlüssel)
  matCache.set(glut, m);
  void artMaterial;
  return m;
}
