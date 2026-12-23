import * as THREE from 'three/webgpu';
import { abs, dot, mix, normalView, normalWorld, positionViewDirection, smoothstep, vec3, float } from 'three/tsl';
import { makeNoise2D } from '../core/math';
import { ART_RUNTIME } from './config';

/**
 * M8 Wolken: statt facettierter Ikosaeder weiche Puffs – glatte Normalen, Rand blendet über den Blickwinkel aus (Volumen-Imitat
 * ohne Textur, gleiche Dreieckszahl wie bisher). Oben warm-hell, unten kühl-lavendel, keine harten Kanten.
 */
export function cloudArt() {
  // Touch-Sparstufe: grobere Kugel (42 statt 80 Dreiecke je Puff) – der Rand blendet ohnehin über den Blickwinkel aus
  const g = ART_RUNTIME.touch ? new THREE.SphereGeometry(1, 7, 4).toNonIndexed() : new THREE.IcosahedronGeometry(1, 1);
  const n = makeNoise2D(1234);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const s = 1 + (n(x * 1.7 + 3, z * 1.7 + y * 1.3) - 0.5) * 0.22;
    p.setXYZ(i, x * s, y * s, z * s);
  }
  g.computeVertexNormals();
  // gleiche Ecken bekommen die Kugelnormale (weich, ohne Facetten)
  const N = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, y, z) || 1;
    N.setXYZ(i, x / l, y / l, z / l);
  }
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const up = normalWorld.y.mul(0.5).add(0.5);
  const ndv = abs(dot(normalView, positionViewDirection));
  m.colorNode = mix(vec3(0.78, 0.76, 0.86), vec3(1.0, 0.97, 0.92), smoothstep(float(0.15), float(0.85), up));
  m.opacityNode = smoothstep(float(0.0), float(0.6), ndv).mul(0.9);
  m.name = 'art:cloud';
  return { geometry: g, material: m };
}
