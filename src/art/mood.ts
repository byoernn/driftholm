import * as THREE from 'three/webgpu';
import { ART, type MoodPreset } from './config';

/**
 * Stilproben „Düster als Grundton“ (PO 25.12.2026): Licht-, Himmel-, Nebel- und Belichtungs-Stimmung per URL ?mood=a|b|c.
 * Modelle bleiben unverändert; geändert werden nur Himmelskuppel (Vertex-Farben neu), Nebel, Sonne mit Scheibe und Hof, Himmelslicht,
 * Belichtung, Wolken-Tönung, Glutriff-Abdunklung und ein warmes Herzlicht (nur „Blaue Stunde“). Danach muss sky.rebase() laufen.
 */
export interface MoodSky {
  sun: THREE.DirectionalLight;
  parts: { dome: THREE.Mesh; sunDisc: THREE.Mesh; halo: THREE.Mesh; hemi: THREE.HemisphereLight; fog: THREE.Fog };
  setMoodBase(near: number, far: number, ember: { fog: number; sun: number; sky: number; grey: number }, clouds?: [string, number]): void;
}

export function moodPreset(id: string | null): MoodPreset | null {
  return id && id in ART.mood ? ART.mood[id] : null;
}

/** Stimmung anwenden; gibt das Herzlicht zurück (an den Herzstein hängen) oder null */
export function applyMood(id: string, sky: MoodSky, renderer: { toneMappingExposure: number }): THREE.PointLight | null {
  const M = moodPreset(id);
  if (!M) return null;
  const { dome, sunDisc, halo, hemi, fog } = sky.parts;
  // Himmelskuppel: gleicher Verlauf wie sky.ts, neue Farben
  const [zen, mid, hor, below, abyss] = M.sky.map((c) => new THREE.Color(c));
  const g = dome.geometry as THREE.BufferGeometry, p = g.attributes.position, col = g.attributes.color as THREE.BufferAttribute, c = new THREE.Color();
  const R = (g.boundingSphere ?? (g.computeBoundingSphere(), g.boundingSphere!)).radius;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / R;
    if (y > 0.35) c.copy(mid).lerp(zen, (y - 0.35) / 0.65);
    else if (y > 0) c.copy(hor).lerp(mid, Math.pow(y / 0.35, 0.7));
    else if (y > -0.25) c.copy(hor).lerp(below, -y / 0.25);
    else c.copy(below).lerp(abyss, Math.min(1, (-y - 0.25) / 0.5));
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
  fog.color.set(M.fog[0]); fog.near = M.fog[1]; fog.far = M.fog[2];
  sky.sun.color.set(M.sun[0]); sky.sun.intensity = M.sun[1];
  const dm = sunDisc.material as THREE.MeshBasicMaterial, hm = halo.material as THREE.MeshBasicMaterial;
  dm.color.set(M.disc[0]); dm.transparent = true; dm.opacity = M.disc[1]; sunDisc.visible = M.disc[1] > 0;
  hm.color.set(M.halo[0]); hm.opacity = M.halo[1]; halo.visible = M.halo[1] > 0;
  hemi.color.set(M.hemi[0]); hemi.groundColor.set(M.hemi[1]); hemi.intensity = M.hemi[2];
  renderer.toneMappingExposure = M.exposure;
  sky.setMoodBase(M.fog[1], M.fog[2], { fog: M.emberFog, sun: M.emberSun, sky: M.emberSky, grey: M.emberGrey }, M.clouds);
  if (M.heart[1] <= 0) return null;
  const l = new THREE.PointLight(M.heart[0], M.heart[1], M.heart[2], 1.6);
  l.position.set(0, 3.2, 0);
  l.name = 'mood:herzlicht';
  return l;
}
