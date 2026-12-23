import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { createSky } from '../../src/world/sky';
import { TUNING } from '../../src/config/tuning';

/** Review M7 (3): Grundlicht nach tuneArtScene neu erfassen – nach Sturm und Blitz gelten wieder die Werte des neuen Stils */
describe('Himmel: Grundwerte nach rebase()', () => {
  it('Sturm und Aufhellung kehren zu den neu gesetzten Lichtwerten zurück', () => {
    const scene = new THREE.Scene();
    const sky = createSky(scene, 256);
    let hemi: THREE.HemisphereLight | null = null;
    scene.traverse((o) => { if ((o as THREE.HemisphereLight).isHemisphereLight) hemi = o as THREE.HemisphereLight; });
    expect(hemi).not.toBeNull();
    const h = hemi as unknown as THREE.HemisphereLight;
    // wie tuneArtScene: andere Licht-Grundwerte
    sky.sun.intensity = 2.6; sky.sun.color.set('#ffe8c8');
    h.intensity = 1.05; h.color.set('#bcdcff'); h.groundColor.set('#dcc6a6');
    sky.rebase();
    const T = TUNING.storm.blendTime;
    sky.setStorm(3, T + 1);
    sky.setFlash(0.5); sky.setStorm(3, 0.016); sky.setFlash(0);
    sky.setStorm(0, T + 1);
    expect(sky.sun.intensity).toBeCloseTo(2.6, 5);
    expect(sky.sun.color.getHexString()).toBe(new THREE.Color('#ffe8c8').getHexString());
    expect(h.intensity).toBeCloseTo(1.05, 5);
    expect(h.color.getHexString()).toBe(new THREE.Color('#bcdcff').getHexString());
    expect(h.groundColor.getHexString()).toBe(new THREE.Color('#dcc6a6').getHexString());
  });
});
