import * as THREE from 'three/webgpu';
import { Kit, chamferBox } from './kit';
import { FOE, GlowParts, blade, finishFoe, spike } from './enemyArt';

/**
 * M9 12.4 Krampe (neuer Stil) – kleine kantige Klammer: drei gebogene Schieferzangen um eine türkise Kernkugel, drei kurze Beine
 * (Krallen nach unten), oben eine Nietkappe. Achsen: Nase +X, oben +Y, Mitte im Kern. ≤ 300 Dreiecke, 2 Draw-Calls (Körper +
 * Leuchtteile, instanziert). Keine Kanzel, keine Piloten.
 */
const CLA = { pincer: '#56607a', pincerDark: '#343b4e', cap: '#4a5468' };

export function clampBody(): THREE.BufferGeometry {
  const k = new Kit(331);
  // Nietkappe (flache, sechseckige Haube über dem Kern)
  k.add(chamferBox(0.7, 0.22, 0.7, 0.06), 'iron', { pos: [0, 0.48, 0], rot: [0, Math.PI / 4, 0], tint: CLA.cap, uv: 'box' });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
    // Zange: von der Kappe nach außen, dann nach unten und wieder nach innen gebogen (Sichel)
    blade(k, [[c * 0.25, 0.45, s * 0.25], [c * 0.75, 0.25, s * 0.75], [c * 0.8, -0.25, s * 0.8], [c * 0.42, -0.62, s * 0.42]], [0.2, 0.17, 0.12, 0.03], { flat: 0.5, tint: CLA.pincer });
    // Bein mit Kralle (zwischen den Zangen)
    const b = a + Math.PI / 3, cb = Math.cos(b), sb = Math.sin(b);
    spike(k, [cb * 0.25, -0.1, sb * 0.25], [cb * 0.62, -0.78, sb * 0.62], 0.07, { sides: 3, tint: CLA.pincerDark });
  }
  return finishFoe(k, 'feind:krampe');
}

export function clampGlow(): THREE.BufferGeometry {
  const g = new GlowParts();
  // Kernkugel (Instanzfarbe: türkis, Aufblitzen, festgekrallt flackernd)
  g.eye([0, 0, 0], 0.36, FOE.white, [1, 1, 1]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
    g.seam([c * 0.7, 0.22, s * 0.7], [c * 0.74, -0.2, s * 0.74], 0.035);
  }
  return g.finish('feind:krampe-glimmen');
}

export function clampArt() {
  return { body: clampBody(), glow: clampGlow() };
}
