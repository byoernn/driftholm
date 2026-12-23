import * as THREE from 'three/webgpu';
import { Kit, bevelCyl, lathe, taperTube } from './kit';
import { atlasMaterial, toAtlas } from './atlas';
import { band, fieldstone } from './buildingArt';
import { ART_STATS, tris } from './config';
import { TUNING } from '../config/tuning';

/**
 * M8 Runde 4 – Herzstein „Krone im Steinring“ (eigener Entwurf). Eigene Form, weil ein gestufter Feldstein-Sockel, aus dem vier
 * geschmiedete Klauen wie eine offene Krone aufsteigen und einen großen, unregelmäßig facettierten Kristall über einer
 * Messingschale halten, die stärkste, höchste Silhouette der Insel ergibt – Mittelpunkt und Ziel aller Angriffe auf einen Blick.
 * Wurzeln greifen über den Sockel ins Gelände (das Herz gehört zur Insel). Maße lokal vor der Skalierung 0,82 der HeartView.
 */
export function heartArt() {
  const k = new Kit(301);
  // Sockel: Kern (Mauerwerk aus der Textur), Lage 1 grobe Feldsteine, Lage 2 behauene Steine, Deckplatte
  k.add(lathe([[0, -0.3], [1.58, -0.3], [1.52, 0.45], [1.28, 0.55], [1.22, 0.95], [1.05, 1.05], [0, 1.05]], 18), 'stone', { uv: 'cyl', tint: '#d8ccbc' });
  const n1 = 10;
  for (let i = 0; i < n1; i++) {
    const a = (i / n1) * Math.PI * 2 + k.rnd() * 0.15;
    fieldstone(k, Math.cos(a) * 1.5, 0.2, Math.sin(a) * 1.5, 0.82 + k.rnd() * 0.2, 0.55, 0.55, -a + Math.PI / 2);
  }
  const n2 = 8;
  for (let i = 0; i < n2; i++) {
    const a = ((i + 0.5) / n2) * Math.PI * 2;
    fieldstone(k, Math.cos(a) * 1.2, 0.76, Math.sin(a) * 1.2, 0.86, 0.42, 0.4, -a + Math.PI / 2, 'stone', '#fff4e6');
  }
  k.add(bevelCyl(1.08, 0.18, 0.05, 24), 'stone', { pos: [0, 1.12, 0], tint: '#fff8ee', uv: 'box' });
  k.add(band(1.07, 0.05, 0.025, 32), 'brass', { pos: [0, 1.17, 0], uv: 'cyl' });
  // Glimmfugen in der Deckplatte (warmer Akzent, fest)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    k.add(new THREE.BoxGeometry(0.05, 0.03, 0.32), 'glow', { pos: [Math.cos(a) * 0.86, 1.215, Math.sin(a) * 0.86], rot: [0, -a + Math.PI / 2, 0], tint: '#ffb44a', vary: 0, occlude: false });
  }
  // Fassung: Messingschale
  k.add(lathe([[0, 1.2], [0.55, 1.2], [0.72, 1.42], [0.8, 1.6], [0.72, 1.63], [0.56, 1.46], [0, 1.4]], 18), 'brass', { uv: 'cyl' });
  // Krone: vier geschmiedete Klauen (Eisen), Messingbünde, oberer Ring
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const c = Math.cos(a), s = Math.sin(a);
    const pr: [number, number][] = [[0.95, 1.18], [1.22, 1.85], [1.26, 2.55], [1.06, 3.25], [0.7, 3.82], [0.46, 4.08]];
    const path = pr.map(([r, y]) => new THREE.Vector3(c * r, y, s * r));
    k.add(taperTube(path, [0.14, 0.13, 0.12, 0.1, 0.07, 0.035], 6), 'brass', { uv: 'keep', tint: '#c89870' });
    k.add(lathe([[0, -0.08], [0.09, -0.02], [0.05, 0.1], [0, 0.16]], 6), 'brass', { pos: [c * 0.46, 4.08, s * 0.46], rot: [0, 0, 0], occlude: false });
    for (const [rr, yy] of [[1.24, 2.2], [1.08, 3.22]] as const) k.add(band(0.12, 0.12, 0.035, 8), 'iron', { pos: [c * rr, yy, s * rr], uv: 'cyl', occlude: false });
    // Fuß der Klaue: Eisenschuh auf der Deckplatte
    k.add(lathe([[0, 0], [0.2, 0], [0.16, 0.14], [0, 0.16]], 6), 'iron', { pos: [c * 0.95, 1.17, s * 0.95] });
  }
  k.add(band(1.02, 0.06, 0.03, 28), 'brass', { pos: [0, 3.28, 0], uv: 'cyl', occlude: false });
  // Wurzeln: greifen über den Sockel ins Gelände (nicht zum Steuerpult hin)
  const helmA = Math.atan2(TUNING.travel.helm.z, TUNING.travel.helm.x);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const d = Math.atan2(Math.sin(a - helmA), Math.cos(a - helmA));
    if (Math.abs(d) < 0.55) continue;
    const pts: THREE.Vector3[] = [];
    for (let j = 0; j <= 5; j++) {
      const t = j / 5;
      const r = 1.3 + t * 1.1, y = 0.5 - t * 0.7 + Math.sin(t * 3.1) * 0.12;
      const aa = a + Math.sin(t * 2.3 + i) * 0.18;
      pts.push(new THREE.Vector3(Math.cos(aa) * r, y, Math.sin(aa) * r));
    }
    k.add(taperTube(pts, [0.22, 0.2, 0.17, 0.13, 0.09, 0.05], 6), 'bark', { uv: 'keep', tint: '#d8c0a8' });
  }
  const g = toAtlas(k.finish({ ground: 0 }));
  const base = new THREE.Mesh(g, atlasMaterial());
  base.castShadow = base.receiveShadow = true;

  // Kristall: großer, unregelmäßig facettierter Hauptkristall und drei kleine Nebenkristalle am Fuß
  const pos: number[] = [];
  const crystal = (prof: [number, number][], segs: number, seed: number, m: THREE.Matrix4) => {
    const lg = lathe(prof, segs).toNonIndexed();
    const P = lg.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      // Zitterung je Ort (gleiche Ecken bleiben verbunden)
      const h = Math.sin(Math.round(v.x * 97) * 12.9898 + Math.round(v.y * 97) * 78.233 + Math.round(v.z * 97) * 37.719 + seed) * 43758.5453;
      const j = (h - Math.floor(h)) - 0.5;
      const rr = Math.hypot(v.x, v.z);
      if (rr > 1e-3) { v.x *= 1 + j * 0.22; v.z *= 1 + j * 0.22; }
      v.y += j * 0.08;
      v.applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
    }
    lg.dispose();
  };
  crystal([[0, -1.02], [0.56, -0.38], [0.52, 0.58], [0, 1.28]], 6, 1, new THREE.Matrix4().makeRotationY(0.3));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.6;
    const m = new THREE.Matrix4().makeRotationY(-a).premultiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.42, -0.62, Math.sin(a) * 0.42));
    m.multiply(new THREE.Matrix4().makeRotationZ(-0.55)).multiply(new THREE.Matrix4().makeScale(0.32, 0.36, 0.32));
    crystal([[0, -0.6], [0.5, -0.2], [0.45, 0.45], [0, 1.0]], 5, 7 + i, m);
  }
  const stone = new THREE.BufferGeometry();
  stone.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  stone.computeVertexNormals();
  ART_STATS['herzstein'] = tris(g) + tris(stone);
  return { base, stone, stoneY: 2.88 };
}
