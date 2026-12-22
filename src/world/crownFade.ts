import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { approach, sphereOccludes } from '../core/math';

interface Crown { mesh: THREE.Mesh; base: THREE.Material; center: THREE.Vector3; radius: number; fade: number }

/**
 * Baumkronen-Ausblendung für die Fußkamera (Befund Producer): Kronen, die zwischen Kamera und Figur liegen oder der
 * Kamera sehr nah sind, werden durchsichtig, statt die Kamera zu verkürzen (Kamera springt nicht). Je Grundmaterial
 * gibt es wenige vorab erzeugte durchsichtige Stufen (kein Shader-Neubau pro Baum, mobilgerät-tauglich).
 */
export class CrownFade {
  private crowns: Crown[] = [];
  private levels = new Map<THREE.Material, THREE.Material[]>();
  private readonly tmp = { x: 0, y: 0, z: 0 };
  /** Anzahl Kronen, die gerade die Sicht verdecken (Debug-API) bzw. sichtbar ausgeblendet sind */
  occluding = 0;
  faded = 0;

  /** Kronen-Meshes registrieren (nach dem Platzieren der Inseln; Weltmatrizen werden hier berechnet). */
  add(meshes: readonly THREE.Mesh[]) {
    for (const mesh of meshes) {
      mesh.updateWorldMatrix(true, false);
      const center = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld);
      const sc = new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld);
      mesh.geometry.computeBoundingSphere();
      const radius = (mesh.geometry.boundingSphere?.radius ?? 1) * Math.max(sc.x, sc.y, sc.z);
      const base = mesh.material as THREE.Material;
      if (!this.levels.has(base)) {
        this.levels.set(base, TUNING.camera.crownFade.fadeLevels.map((o) => {
          const m = base.clone();
          m.transparent = true; m.opacity = o; m.depthWrite = false;
          return m;
        }));
      }
      this.crowns.push({ mesh, base, center, radius, fade: 1 });
    }
  }

  /** M5 4.5: Mittelpunkte neu aus den Weltmatrizen (Kronen auf bewegten Ankerinseln). */
  recenter() {
    for (const c of this.crowns) {
      c.mesh.updateWorldMatrix(true, false);
      c.center.setFromMatrixPosition(c.mesh.matrixWorld);
    }
  }

  /** Echtzeit-dt; enabled = false (Turm, Bauansicht) blendet alles wieder ein. */
  update(cam: THREE.Vector3, target: THREE.Vector3, dt: number, enabled: boolean) {
    const F = TUNING.camera.crownFade;
    const t = this.tmp;
    t.x = target.x; t.y = target.y + F.targetHeight; t.z = target.z;
    const rate = (1 - F.minOpacity) / F.fadeTime * dt;
    let occ = 0, faded = 0;
    for (const c of this.crowns) {
      const hit = enabled && sphereOccludes(cam, t, c.center, c.radius, F.margin, F.near);
      if (hit) occ++;
      c.fade = approach(c.fade, hit ? F.minOpacity : 1, rate);
      const mats = this.levels.get(c.base)!;
      let mat: THREE.Material = c.base;
      if (c.fade < 0.999) {
        // nächste vorab erzeugte Stufe
        let best = 0;
        for (let i = 1; i < mats.length; i++) if (Math.abs(mats[i].opacity - c.fade) < Math.abs(mats[best].opacity - c.fade)) best = i;
        mat = mats[best];
        faded++;
      }
      if (c.mesh.material !== mat) c.mesh.material = mat;
    }
    this.occluding = occ;
    this.faded = faded;
  }
}
