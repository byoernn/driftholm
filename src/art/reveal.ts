import * as THREE from 'three/webgpu';
import { REVEAL_ART } from './config';
import { restartCloudFade } from './cloudArt';

/**
 * M8 Runde 14 (Startzeit): nicht spielkritische Teile erst NACH dem ersten Bild zeigen – je Bild eine Gruppe. Ihre Shader werden
 * damit nicht im ersten Bild übersetzt (das erste Bild steht früher), und sie erscheinen ohne Aufploppen:
 * - Wolken: blenden über die Deckkraft ein,
 * - Grasbüschel: wachsen je Büschel aus dem Boden (Instanzmatrizen, gestaffelt),
 * - schwebende Trümmer: steigen kurz aus der Tiefe auf,
 * - Bäume (Runde 15): wachsen gestaffelt aus dem Boden (Stamm und Krone skaliert; Baumgruppe und Collider bleiben unverändert).
 * Gruppen werden über `visible` verborgen; nichts davon hat Collider oder Spiellogik.
 */
interface Group { name: string; show: () => void; tick?: (t: number, end: boolean) => boolean }
/** 3×3-Anteil einer Spaltenmatrix (Drehung·Maßstab) */
const LIN = [0, 1, 2, 4, 5, 6, 8, 9, 10];

export function createReveal(scene: THREE.Scene) {
  const clouds: THREE.Object3D[] = [], tufts: THREE.InstancedMesh[] = [], debris: THREE.Object3D[] = [];
  const trees: { trunk: THREE.Object3D; crown: THREE.Object3D; cy: number; delay: number }[] = [];
  scene.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (mat && !Array.isArray(mat) && mat.name === 'art:cloud') clouds.push(o);
    else if (o.name === 'art:tufts' && (o as THREE.InstancedMesh).isInstancedMesh) tufts.push(o as THREE.InstancedMesh);
    else if (o.name === 'art:debris') debris.push(o);
    else if (o.name === 'art:crown' && o.parent) {
      const trunk = o.parent.children.find((c) => c.name === 'art:trunk');
      if (trunk) trees.push({ trunk, crown: o, cy: o.position.y, delay: 0 });
    }
  });
  const R = REVEAL_ART;
  const groups: Group[] = [];
  if (clouds.length) groups.push({ name: 'wolken', show: () => { for (const o of clouds) o.visible = true; restartCloudFade(); } });
  if (tufts.length) {
    // Ausgangsmatrizen merken; jede Instanz wächst um ihren eigenen Fußpunkt (3×3-Anteil skaliert, Lage bleibt)
    const base = tufts.map((m) => (m.instanceMatrix.array as Float32Array).slice());
    let t0 = -1;
    groups.push({
      name: 'gras',
      show: () => { for (const m of tufts) m.visible = true; },
      tick: (t, end) => {
        if (t0 < 0) t0 = t;
        const age = end ? 1e9 : t - t0;
        let done = true;
        for (let j = 0; j < tufts.length; j++) {
          const m = tufts[j], a = m.instanceMatrix.array as Float32Array, b = base[j];
          for (let i = 0; i < m.count; i++) {
            // gestaffelt (feste Streuung je Büschel), weich auslaufend
            const delay = ((i * 0.618034) % 1) * R.grassStagger;
            const q = Math.min(1, Math.max(0, (age - delay) / R.grassGrow));
            if (q < 1) done = false;
            const f = Math.max(1e-3, 1 - (1 - q) * (1 - q) * (1 - q));
            const o = i * 16;
            for (let k = 0; k < 9; k++) a[o + LIN[k]] = b[o + LIN[k]] * f;
          }
          m.instanceMatrix.needsUpdate = true;
        }
        return done;
      },
    });
    // vor dem ersten Zeigen auf (fast) null schrumpfen
    // Hüllkugel vorher aus den vollen Matrizen (sonst schneidet die Sichtprüfung gewachsenes Gras weg)
    for (const m of tufts) { if (!m.boundingSphere) m.computeBoundingSphere(); const a = m.instanceMatrix.array as Float32Array; for (let i = 0; i < m.count; i++) for (let k = 0; k < 9; k++) a[i * 16 + LIN[k]] *= 1e-3; m.instanceMatrix.needsUpdate = true; }
  }
  if (debris.length) {
    const y0 = debris.map((o) => o.position.y);
    let t0 = -1;
    groups.push({
      name: 'trümmer',
      show: () => { for (const o of debris) o.visible = true; },
      tick: (t, end) => {
        if (t0 < 0) t0 = t;
        const q = end ? 1 : Math.min(1, (t - t0) / R.debrisRise), e = 1 - (1 - q) * (1 - q) * (1 - q);
        for (let i = 0; i < debris.length; i++) debris[i].position.y = y0[i] - R.debrisDrop * (1 - e);
        return q >= 1;
      },
    });
    debris.forEach((o, i) => { o.position.y = y0[i] - R.debrisDrop; });
  }
  if (trees.length) {
    // Reihenfolge nach Lage gestreut (keine Welle über die Insel), Stamm zuerst, Krone folgt
    trees.forEach((tr, i) => { tr.delay = ((i * 0.618034) % 1) * R.treeStagger; });
    const grow = (tr: (typeof trees)[number], q: number) => {
      const ft = Math.max(1e-3, 1 - Math.pow(1 - Math.min(1, q * 1.4), 3));
      const fc = Math.max(1e-3, 1 - Math.pow(1 - Math.max(0, Math.min(1, q * 1.4 - 0.4)), 3));
      tr.trunk.scale.setScalar(ft);
      tr.crown.scale.setScalar(fc);
      tr.crown.position.y = tr.cy * ft;
    };
    let t0 = -1;
    groups.push({
      name: 'bäume',
      show: () => { for (const tr of trees) { tr.trunk.visible = true; tr.crown.visible = true; } },
      tick: (t, end) => {
        if (t0 < 0) t0 = t;
        const age = end ? 1e9 : t - t0;
        let done = true;
        for (const tr of trees) {
          const q = Math.min(1, Math.max(0, (age - tr.delay) / R.treeGrow));
          if (q < 1) done = false;
          grow(tr, q);
        }
        return done;
      },
    });
    for (const tr of trees) { grow(tr, 0); tr.trunk.visible = false; tr.crown.visible = false; }
  }
  for (const o of [...clouds, ...tufts, ...debris]) o.visible = false;

  let next = 0;
  const active: Group[] = [];
  return {
    /** noch Gruppen zu zeigen oder Übergänge im Gang */
    get busy() { return next < groups.length || active.length > 0; },
    /** nach einem gezeichneten Bild: nächste Gruppe zeigen (eine je Bild), laufende Übergänge fortschreiben (t: Spielzeit in s) */
    step(t: number) {
      if (next < groups.length) { const g = groups[next++]; g.show(); if (g.tick) active.push(g); }
      for (let i = active.length - 1; i >= 0; i--) if (active[i].tick!(t, false)) active.splice(i, 1);
    },
    /** alles sofort fertig zeigen (Debug/Aufnahmen) */
    finish() {
      while (next < groups.length) { const g = groups[next++]; g.show(); if (g.tick) active.push(g); }
      for (const g of active) g.tick!(0, true);
      active.length = 0;
    },
  };
}
