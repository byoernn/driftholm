import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { COLORS } from './buildingModels';
import { artHooks } from '../art/hooks';

/**
 * M4 2.5: Kniff-Funde – Pergamentrolle mit zwei Messingkappen und rotbrauner Kordel, schwebt und wippt, warmes Glimmen,
 * keine Lichtsäule (gefunden wird mit Augen und Ohren). Dazu die Felsnase unter dem Inselrand (K1) und ein großer Moosfels (K2).
 * Eigene Formsprache (ART-DIRECTION: warm, handgemacht), prozedural, wenige Draw-Calls.
 */
export interface FindPoint { id: string; x: number; y: number; z: number; hidden?: boolean }

export class KniffFindsView {
  private items: { p: FindPoint; id: string; group: THREE.Group; glow: THREE.Mesh; baseY: number; phase: number }[] = [];
  private glowMat: THREE.MeshBasicMaterial;
  private t = 0;

  constructor(private scene: THREE.Scene, points: readonly FindPoint[]) {
    const paper = new THREE.MeshStandardMaterial({ color: '#efe0bc', flatShading: true, roughness: 0.9, emissive: '#5a3a10', emissiveIntensity: 0.25 });
    const brass = new THREE.MeshStandardMaterial({ color: COLORS.brass, flatShading: true, roughness: 0.35, metalness: 0.7 });
    const cord = new THREE.MeshStandardMaterial({ color: '#8a3b22', flatShading: true, roughness: 0.8 });
    this.glowMat = new THREE.MeshBasicMaterial({ color: '#ffc46b', transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false });
    const rollGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.62, 8);
    const capGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.07, 8);
    const cordGeo = new THREE.TorusGeometry(0.12, 0.022, 4, 10);
    const glowGeo = new THREE.SphereGeometry(0.55, 10, 8);
    points.forEach((p, i) => {
      const g = new THREE.Group();
      const roll = new THREE.Mesh(rollGeo, paper);
      roll.rotation.z = Math.PI / 2;
      g.add(roll);
      for (const sx of [-0.33, 0.33]) {
        const cap = new THREE.Mesh(capGeo, brass);
        cap.rotation.z = Math.PI / 2; cap.position.x = sx;
        g.add(cap);
      }
      const c = new THREE.Mesh(cordGeo, cord);
      c.rotation.y = Math.PI / 2;
      g.add(c);
      const glow = new THREE.Mesh(glowGeo, this.glowMat);
      g.add(glow);
      g.position.set(p.x, p.y, p.z);
      g.rotation.x = 0.35;
      scene.add(g);
      this.items.push({ p, id: p.id, group: g, glow, baseY: p.y, phase: i * 1.7 });
    });
  }

  /** Felsnase (Scheibe aus Fels, leicht zerklüftet) mit Oberseite bei topY. */
  addLedge(x: number, topY: number, z: number, radius: number, thickness: number) {
    const geo = new THREE.CylinderGeometry(radius, radius * 0.55, thickness, 9, 1);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < 0) {
        // Unterseite unregelmäßig spitz zulaufend
        const a = Math.atan2(pos.getZ(i), pos.getX(i));
        pos.setY(i, y - 0.35 * (1 + Math.sin(a * 3)));
      }
    }
    geo.computeVertexNormals();
    const rock = new THREE.MeshStandardMaterial({ color: '#7d6e5e', flatShading: true, roughness: 0.95 });
    const moss = new THREE.MeshStandardMaterial({ color: '#5f7d3a', flatShading: true, roughness: 1 });
    const m = new THREE.Mesh(geo, rock);
    m.position.set(x, topY - thickness / 2, z);
    m.castShadow = true; m.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.92, radius, 0.08, 9), moss);
    // M8 ?art=neu: gleiche Form, Fels und Moos im neuen Stil
    if (artHooks.findRock) {
      const a = artHooks.findRock(geo, 'ledge'), b = artHooks.findRock(cap.geometry, 'cap');
      m.geometry = a.geometry; m.material = a.material; cap.geometry = b.geometry; cap.material = b.material;
    }
    cap.position.set(x, topY + 0.02, z);
    cap.receiveShadow = true;
    this.scene.add(m, cap);
  }

  /**
   * M4 K1 (QA-Nachbesserung): Felswand der Kerbe über der Felsnase – Quader (Halbmaße hx radial, hy, hz seitlich), um die
   * Hochachse gedreht (yaw), leicht unregelmäßig in der Farbe des Felskegels.
   */
  addWall(w: { x: number; y: number; z: number; yaw: number; hx: number; hy: number; hz: number }) {
    const geo = new THREE.BoxGeometry(w.hx * 2, w.hy * 2, w.hz * 2, 1, 5, 4);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      // Außenfläche zerklüftet (nur nach innen, damit die Wand nie über den Collider hinaussteht), unten schmaler zulaufend
      if (x > 0) pos.setX(i, x - 0.1 * (1 + Math.sin(y * 2.3 + z * 1.7) * Math.cos(z * 0.9 - y)));
      const t = (w.hy - y) / (2 * w.hy);
      pos.setZ(i, z * (1 - 0.25 * t * t));
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#7a6250', flatShading: true, roughness: 0.95 }));
    if (artHooks.findRock) { const a = artHooks.findRock(geo, 'wall'); m.geometry = a.geometry; m.material = a.material; }
    m.position.set(w.x, w.y, w.z);
    m.rotation.y = w.yaw;
    m.castShadow = true; m.receiveShadow = true;
    this.scene.add(m);
  }

  /** Großer Moosfels (Schattenspender neben K2). */
  addMossRock(x: number, y: number, z: number, size: number, parent: THREE.Object3D = this.scene) {
    const geo = new THREE.DodecahedronGeometry(size, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#6f6a58', flatShading: true, roughness: 0.95 }));
    m.scale.set(1.2, 0.9, 1);
    m.position.set(x, y + size * 0.55, z);
    m.rotation.set(0.2, 0.7, 0.1);
    m.castShadow = true; m.receiveShadow = true;
    const moss = new THREE.Mesh(new THREE.DodecahedronGeometry(size * 0.75, 0), new THREE.MeshStandardMaterial({ color: '#56743a', flatShading: true, roughness: 1 }));
    moss.scale.set(1.25, 0.45, 1.05);
    moss.position.set(x, y + size * 1.05, z);
    moss.rotation.y = 0.4;
    m.userData.noCollider = moss.userData.noCollider = true;
    if (artHooks.findMossRock) {
      // M8 ?art=neu: zerklüfteter Block mit Moospolster (Fuß bei y, kein Collider wie bisher)
      const a = artHooks.findMossRock(size);
      const r = new THREE.Mesh(a.geometry, a.material);
      r.position.set(x, y, z); r.rotation.y = 0.7;
      r.castShadow = r.receiveShadow = true;
      r.userData.noCollider = true;
      parent.add(r);
      return;
    }
    parent.add(m, moss);
  }

  /** Wippen/Drehen (Simulationszeit), Glimmen; gefundene Rollen verschwinden. */
  update(simDt: number, found: readonly string[]) {
    const S = TUNING.progress.scroll;
    this.t += simDt;
    for (const it of this.items) {
      const vis = !found.includes(it.id) && !it.p.hidden;
      it.group.visible = vis;
      if (!vis) continue;
      // M5 4.5: Funde auf Ankerinseln wandern mit
      it.baseY = it.p.y;
      it.group.position.x = it.p.x; it.group.position.z = it.p.z;
      it.group.position.y = it.baseY + Math.sin((this.t * S.bobFreq + it.phase) * Math.PI * 2) * S.bobAmp;
      it.group.rotation.y += simDt * 0.6;
    }
    this.glowMat.opacity = 0.2 + 0.1 * Math.sin(this.t * 2.2);
  }
}
