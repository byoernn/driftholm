import * as THREE from 'three/webgpu';
import type RAPIER_NS from '@dimforge/rapier3d-compat';
import { TUNING } from '../config/tuning';
import { createIsland, type IslandData } from './island';
import { COLORS } from './buildingModels';
import { artHooks } from '../art/hooks';
import { neighborPlacement } from '../systems/geometry';
import type { CargoState, WreckState } from '../systems/travelEvents';

const DEG = Math.PI / 180;

/**
 * M5 6/7 – Besucher am Ankerplatz: Wrack (zerschelltes Lastenfloß auf einer kleinen Felsinsel, Deck-Kisten, Treibgut-Bündel mit
 * Lichtsäule und Seil am Gleiter) und Krämerfloß (Plattform, Flickenballon, Laternenkranz, Planke). Eigene Formen; nur Darstellung
 * und Collider – Inhalte und Zustand liegen in systems/travelEvents.ts.
 */
export class EventView {
  /** Wrack-Insel (je Ereignis-Seed neu) */
  wreck: IslandData | null = null;
  private wreckSeed = -1;
  private wreckDeco = new THREE.Group();
  private wreckColliders: { c: RAPIER_NS.Collider; lx: number; ly: number; lz: number }[] = [];
  /** Endlage des Wracks am Ankerplatz (Mitte) und aktuelle Lage */
  readonly wreckDock = new THREE.Vector3();
  readonly wreckPos = new THREE.Vector3();
  wreckGap = 0;
  private crates: THREE.Object3D[] = [];
  private bundles: THREE.Group[] = [];
  private ropes: THREE.Line[] = [];
  private beamMat: THREE.MeshBasicMaterial;
  /** Floß */
  readonly raft = new THREE.Group();
  readonly raftDock = new THREE.Vector3();
  readonly raftPos = new THREE.Vector3();
  /** Planken-Ende an der Inselkante (Kontextknopf „Handeln“) */
  readonly plankEnd = new THREE.Vector3();
  raftGap = 0;
  private raftCollider: RAPIER_NS.Collider | null = null;
  private lanterns: THREE.Mesh[] = [];
  private readonly tv = { x: 0, y: 0, z: 0 };
  /** M7 6: Sturmgut-Bündel (verschnürte Last unter einer Sturmplane), Lichtsäulen, Seile */
  private cargo: { g: THREE.Group; canopy: THREE.Object3D; beam: THREE.Mesh; rope: THREE.Line }[] = [];

  constructor(private scene: THREE.Scene, private world: RAPIER_NS.World, private RAPIER: typeof RAPIER_NS, private homeEdge: (a: number) => number, homeGround: (x: number, z: number) => number) {
    const beam = new THREE.CylinderGeometry(0.25, 0.4, 60, 10, 1, true);
    beam.translate(0, 30, 0);
    this.beamMat = new THREE.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const W = TUNING.travel.wreck;
    for (let i = 0; i < W.deckCount; i++) { const c = crate(0.7); c.visible = false; scene.add(c); this.crates.push(c); }
    for (let i = 0; i < W.driftCount; i++) {
      const g = new THREE.Group();
      const box = crate(0.8);
      g.add(box);
      // kleiner Segeltuch-Schirm über der Kiste
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.1, 0.7, 7, 1, true), new THREE.MeshStandardMaterial({ color: COLORS.canvas, side: THREE.DoubleSide, flatShading: true }));
      canopy.position.y = 1.5;
      g.add(canopy);
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + Math.PI / 4;
        const line = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.2, 3), new THREE.MeshBasicMaterial({ color: COLORS.rope }));
        line.position.set(Math.cos(a) * 0.55, 0.95, Math.sin(a) * 0.55);
        line.rotation.z = Math.cos(a) * 0.35; line.rotation.x = -Math.sin(a) * 0.35;
        g.add(line);
      }
      const b = new THREE.Mesh(beam, this.beamMat);
      b.position.y = -30;
      b.renderOrder = 6;
      g.add(b);
      g.visible = false;
      scene.add(g);
      this.bundles.push(g);
      const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, -1, 0)]), new THREE.LineBasicMaterial({ color: COLORS.rope }));
      rope.visible = false;
      rope.frustumCulled = false;
      scene.add(rope);
      this.ropes.push(rope);
    }
    // M7 6: Sturmgut – Ballen in geteerter Plane, Messing-Ring zum Einhaken, darüber eine geflickte Sturmplane als Lastschirm
    const tarp = new THREE.MeshStandardMaterial({ color: '#5d6a73', flatShading: true, roughness: 0.95 });
    const patch = new THREE.MeshStandardMaterial({ color: COLORS.patch, flatShading: true, side: THREE.DoubleSide, roughness: 0.95 });
    const sail = new THREE.MeshStandardMaterial({ color: '#c9c0a6', flatShading: true, side: THREE.DoubleSide, roughness: 0.95 });
    const ropeMat = new THREE.MeshBasicMaterial({ color: COLORS.rope });
    const brassM = new THREE.MeshStandardMaterial({ color: COLORS.brass, metalness: 0.6, roughness: 0.4 });
    for (let i = 0; i < TUNING.travel.cargo.count; i++) {
      const g = new THREE.Group();
      const bale = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), tarp);
      bale.scale.set(1.15, 0.8, 0.95);
      g.add(bale);
      for (const z of [-0.25, 0.25]) {
        const lash = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.035, 3, 10), ropeMat);
        lash.scale.set(1.15, 0.85, 1); lash.position.z = z;
        g.add(lash);
      }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 4, 8), brassM);
      ring.position.y = 0.6;
      g.add(ring);
      const canopy = new THREE.Group();
      const shell = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.42), sail);
      shell.scale.y = 0.75;
      canopy.add(shell);
      const p = new THREE.Mesh(new THREE.SphereGeometry(1.52, 4, 3, 0.4, 1.1, 0.15, 0.9), patch);
      p.scale.y = 0.75;
      canopy.add(p);
      canopy.position.y = 2.2;
      g.add(canopy);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const line = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.9, 3), ropeMat);
        line.position.set(Math.cos(a) * 0.65, 1.55, Math.sin(a) * 0.65);
        line.rotation.z = Math.cos(a) * 0.55; line.rotation.x = -Math.sin(a) * 0.55;
        g.add(line);
      }
      const b = new THREE.Mesh(beam, this.beamMat);
      b.position.y = -30;
      b.renderOrder = 6;
      g.add(b);
      g.visible = false;
      scene.add(g);
      const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, -1, 0)]), new THREE.LineBasicMaterial({ color: COLORS.rope }));
      rope.visible = false;
      rope.frustumCulled = false;
      scene.add(rope);
      this.cargo.push({ g, canopy, beam: b, rope });
    }
    // Krämerfloß
    const T = TUNING.travel.trader;
    const a = TUNING.travel.dock.angleDeg * DEG;
    const e = homeEdge(a);
    const ux = Math.cos(a), uz = Math.sin(a);
    const yEdge = homeGround(ux * (e - 0.3), uz * (e - 0.3));
    this.plankEnd.set(ux * (e - 0.2), yEdge, uz * (e - 0.2));
    const rc = e + T.dockGap + T.raftRadius;
    this.raftDock.set(ux * rc, yEdge + T.yOffset, uz * rc);
    this.raftPos.copy(this.raftDock);
    this.raftGap = rc - T.raftRadius - e;
    // M8 Runde 13 (Startzeit): Floß-Modell erst beim ersten Erscheinen bauen (selten gebraucht, im neuen Stil ~0,1 s)
    this.raftBuild = () => this.buildRaft(T.raftRadius, T.dockGap + T.plankLength * 0.5, a);
    this.raft.visible = false;
    scene.add(this.raft);
  }

  private buildRaft(r: number, plank: number, a: number) {
    const R = this.raft;
    // M8 ?art=neu: Floß aus dem Bausatz (gleiche Maße, Laternen pulsieren wie bisher)
    const art = artHooks.traderRaft?.(r, plank, a);
    if (art) { R.add(art.root); this.lanterns.push(...(art.lanterns as THREE.Mesh[])); return; }
    const wood = new THREE.MeshStandardMaterial({ color: COLORS.wood, flatShading: true, roughness: 0.9 });
    const dark = new THREE.MeshStandardMaterial({ color: COLORS.woodDark, flatShading: true });
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.9, 0.5, 9), wood);
    R.add(deck);
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(r * 1.8, 0.08, 0.32), dark);
      s.position.set(0, 0.27, -r * 0.75 + i * r * 0.3);
      R.add(s);
    }
    // Planke zur Inselkante (Richtung zur Heimatinsel = −a)
    const pl = new THREE.Mesh(new THREE.BoxGeometry(plank * 2, 0.08, 0.6), dark);
    pl.position.set(-Math.cos(a) * (r + plank * 0.5 - 0.3), 0.6, -Math.sin(a) * (r + plank * 0.5 - 0.3));
    pl.rotation.y = -a;
    pl.rotation.z = Math.atan2(-0.6, plank * 2) * (Math.cos(a) >= 0 ? 1 : -1);
    R.add(pl);
    // Mast, Flickenballon, Laternenkranz
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.2, 6), dark);
    mast.position.y = 2.3;
    R.add(mast);
    const balloon = new THREE.Mesh(new THREE.SphereGeometry(1.9, 10, 8), new THREE.MeshStandardMaterial({ color: COLORS.canvas, flatShading: true, roughness: 0.95 }));
    balloon.scale.set(1, 1.25, 1);
    balloon.position.y = 6.4;
    R.add(balloon);
    for (let i = 0; i < 5; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.75, 6, 4, 0, 1.2, 0.6, 1.0), new THREE.MeshStandardMaterial({ color: i % 2 ? COLORS.patch : COLORS.copper, flatShading: true, side: THREE.DoubleSide }));
      p.scale.set(1.92 / 0.75, 2.4 / 0.75, 1.92 / 0.75);
      p.rotation.y = i * 1.3;
      p.position.y = 6.4;
      R.add(p);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.85, 0.05, 4, 24), new THREE.MeshStandardMaterial({ color: COLORS.brass, metalness: 0.6, roughness: 0.4 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 2.6;
    R.add(ring);
    // Runde 18 (?art=neu): Laternen (Kolben, Kappe, Fuß) statt Oktaeder, eine geteilte Geometrie
    const fxa = artHooks.fx?.();
    const lampMat = new THREE.MeshBasicMaterial({ color: '#ffcf7a', vertexColors: !!fxa });
    const lampGeo: THREE.BufferGeometry = fxa ? fxa.lampGeometry(0.15) : new THREE.OctahedronGeometry(0.16, 0);
    for (let i = 0; i < 8; i++) {
      const b = i / 8 * Math.PI * 2;
      const l = new THREE.Mesh(lampGeo, lampMat);
      l.position.set(Math.cos(b) * r * 0.85, 2.35, Math.sin(b) * r * 0.85);
      R.add(l);
      this.lanterns.push(l);
    }
    // Ware: zwei Kisten und ein Fass
    const c1 = crate(0.6); c1.position.set(0.9, 0.55, 0.6); R.add(c1);
    const c2 = crate(0.5); c2.position.set(1.2, 0.5, -0.5); c2.rotation.y = 0.6; R.add(c2);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.8, 8), wood);
    barrel.position.set(-0.6, 0.65, -1.0);
    R.add(barrel);
  }

  /** Wrack für den Ereignis-Seed aufbauen (Insel, Deko, Collider) – nur bei neuem Seed. */
  showWreck(seed: number) {
    if (this.wreck && this.wreckSeed === seed) return;
    this.hideWreck();
    const W = TUNING.travel.wreck;
    const d = createIsland(seed, W.radius, { plateau: W.plateau, depth: W.depth });
    const pl = neighborPlacement(this.homeEdge, d.edge, TUNING.travel.dock.angleDeg, W.edgeGap);
    this.wreckDock.set(pl.x, W.yOffset, pl.z);
    this.wreckPos.copy(this.wreckDock);
    this.wreckGap = W.edgeGap;
    d.group.position.copy(this.wreckPos);
    this.scene.add(d.group);
    this.wreck = d;
    this.wreckSeed = seed;
    // Deko: zersplitterte Planken, Rippen, zerrissenes Ballonsegel, Mastrest
    const g = this.wreckDeco;
    g.clear();
    // M8 ?art=neu: Trümmer aus dem Bausatz (Materialien geteilt, userData.artShared – werden beim Abbau nicht freigegeben)
    const art = artHooks.wreckDeco?.(seed, d.heightAt, W.radius);
    if (art) g.add(art);
    else {
      // Review R6: Deko-Materialien einmal anlegen und wiederverwenden (hideWreck gibt nur die Insel-Materialien frei)
      const M = (this.wreckMats ??= {
        wood: new THREE.MeshStandardMaterial({ color: COLORS.woodDark, flatShading: true, roughness: 0.95 }),
        light: new THREE.MeshStandardMaterial({ color: COLORS.woodLight, flatShading: true, roughness: 0.95 }),
        canvas: new THREE.MeshStandardMaterial({ color: COLORS.canvas, side: THREE.DoubleSide, flatShading: true, roughness: 1 }),
      });
      const wood = M.wood, light = M.light;
      let s = seed >>> 0;
      const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
      for (let i = 0; i < 9; i++) {
        const a = r() * Math.PI * 2, rr = r() * W.radius * 0.6;
        const lx = Math.cos(a) * rr, lz = Math.sin(a) * rr;
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.6 + r() * 1.4, 0.1, 0.32), i % 3 ? wood : light);
        p.position.set(lx, d.heightAt(lx, lz) + 0.08, lz);
        p.rotation.set((r() - 0.5) * 0.3, r() * Math.PI, (r() - 0.5) * 0.3);
        g.add(p);
      }
      for (let i = 0; i < 4; i++) {
        const lx = -1.5 + i * 1.0, lz = 1.2;
        const rib = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.09, 4, 8, Math.PI * 0.8), wood);
        rib.position.set(lx, d.heightAt(lx, lz) + 0.1, lz);
        rib.rotation.set(0, Math.PI / 2, 0.15 * (i - 1.5));
        g.add(rib);
      }
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 3.2, 6), wood);
      mast.position.set(-0.8, d.heightAt(-0.8, -1.4) + 1.4, -1.4);
      mast.rotation.z = 0.5;
      g.add(mast);
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.0, 4, 3), M.canvas);
      const sp = sail.geometry.attributes.position;
      for (let i = 0; i < sp.count; i++) sp.setZ(i, (r() - 0.5) * 0.5);
      sail.geometry.computeVertexNormals();
      sail.position.set(-1.6, d.heightAt(-0.8, -1.4) + 2.2, -1.2);
      sail.rotation.set(0.3, 0.8, 0.4);
      g.add(sail);
    }
    d.group.add(g);
    const R = this.RAPIER;
    const p = this.wreckPos;
    this.wreckColliders.push({ c: this.world.createCollider(R.ColliderDesc.trimesh(d.colliderVertices, d.colliderIndices).setTranslation(p.x, p.y, p.z)), lx: 0, ly: 0, lz: 0 });
  }

  private wreckMats: { wood: THREE.MeshStandardMaterial; light: THREE.MeshStandardMaterial; canvas: THREE.MeshStandardMaterial } | null = null;

  hideWreck() {
    for (const c of this.wreckColliders) this.world.removeCollider(c.c, false);
    this.wreckColliders = [];
    if (this.wreck) {
      this.scene.remove(this.wreck.group);
      const keep = this.wreckMats;
      this.wreck.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        // Review R6: Materialien der Wrack-Insel freigeben (Deko-Materialien bleiben für das nächste Wrack)
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        if (m.userData?.artShared) return;
        for (const q of mats) if (!keep || (q !== keep.wood && q !== keep.light && q !== keep.canvas)) q.dispose();
      });
      this.wreck = null;
    }
    this.wreckSeed = -1;
    for (const c of this.crates) c.visible = false;
    for (const b of this.bundles) b.visible = false;
    for (const r of this.ropes) r.visible = false;
  }

  /** Lage des Wracks: Abstand off (m) vom Ankerplatz in Richtung dir (rad). */
  placeWreck(off: number, dir: number) {
    if (!this.wreck) return;
    const x = this.wreckDock.x + Math.cos(dir) * off, z = this.wreckDock.z + Math.sin(dir) * off;
    if (x === this.wreckPos.x && z === this.wreckPos.z) return;
    this.wreckPos.set(x, this.wreckDock.y, z);
    this.wreck.group.position.copy(this.wreckPos);
    const on = off < TUNING.travel.dock.colliderDrop;
    for (const c of this.wreckColliders) {
      this.tv.x = c.lx + x; this.tv.y = c.ly + this.wreckDock.y; this.tv.z = c.lz + z;
      c.c.setTranslation(this.tv);
      c.c.setEnabled(on);
    }
  }

  /** Boden des Wracks an (x, z) oder null (nicht über dem Wrack) */
  wreckGround(x: number, z: number): number | null {
    const d = this.wreck;
    if (!d) return null;
    const lx = x - this.wreckPos.x, lz = z - this.wreckPos.z;
    if (Math.hypot(lx, lz) > d.edge(Math.atan2(lz, lx))) return null;
    return d.heightAt(lx, lz) + this.wreckPos.y;
  }

  private raftBuild: (() => void) | null = null;

  showRaft(on: boolean) {
    if (on && this.raftBuild) { const b = this.raftBuild; this.raftBuild = null; b(); }
    if (this.raft.visible === on) return;
    this.raft.visible = on;
    if (on && !this.raftCollider) {
      const T = TUNING.travel.trader;
      this.raftCollider = this.world.createCollider(this.RAPIER.ColliderDesc.cylinder(0.25, T.raftRadius).setTranslation(this.raftPos.x, this.raftPos.y, this.raftPos.z));
    } else if (!on && this.raftCollider) { this.world.removeCollider(this.raftCollider, false); this.raftCollider = null; }
  }

  placeRaft(off: number, dir: number, time: number) {
    const x = this.raftDock.x + Math.cos(dir) * off, z = this.raftDock.z + Math.sin(dir) * off;
    const bob = Math.sin(time * 0.9) * 0.12;
    this.raftPos.set(x, this.raftDock.y + bob, z);
    this.raft.position.copy(this.raftPos);
    this.raft.rotation.z = Math.sin(time * 0.7) * 0.02;
    if (this.raftCollider) {
      this.tv.x = x; this.tv.y = this.raftDock.y; this.tv.z = z;
      this.raftCollider.setTranslation(this.tv);
      this.raftCollider.setEnabled(off < 1);
    }
    for (let i = 0; i < this.lanterns.length; i++) this.lanterns[i].scale.setScalar(0.85 + 0.15 * Math.sin(time * 3 + i));
  }

  /** Kisten, Treibgut und Seile aus dem Wrack-Zustand (je Bild) */
  syncParts(w: WreckState, visible: boolean, time: number, gx: number, gy: number, gz: number) {
    const W = TUNING.travel.wreck;
    let ci = 0, bi = 0;
    for (let i = 0; i < w.parts.length; i++) {
      const p = w.parts[i], q = w.pos[i];
      const taken = w.taken.includes(p.id);
      const hooked = w.hooked.includes(p.id);
      if (p.kind === 'deck') {
        const c = this.crates[ci++];
        if (!c) continue;
        c.visible = visible && !taken;
        c.position.set(q.x, q.y - TUNING.relics.floatHeight + 0.35, q.z);
        c.rotation.y = p.a;
      } else {
        const b = this.bundles[bi], rope = this.ropes[bi];
        bi++;
        if (!b) continue;
        const show = (visible || hooked) && !taken;
        b.visible = show;
        const bob = hooked || w.returning(i) ? 0 : Math.sin(time * W.bobFreq * Math.PI * 2 + i) * W.bobAmp;
        b.position.set(q.x, q.y + bob - 0.8, q.z);
        b.rotation.y = time * 0.2 + i;
        // Lichtsäule nur am Platz
        b.children[b.children.length - 1].visible = !hooked && !w.returning(i);
        rope.visible = show && hooked;
        if (rope.visible) {
          const pa = rope.geometry.attributes.position as THREE.BufferAttribute;
          pa.setXYZ(0, gx, gy - 0.3, gz);
          pa.setXYZ(1, q.x, q.y + 0.9, q.z);
          pa.needsUpdate = true;
        }
      }
    }
  }

  /** M7 6: Sturmgut-Bündel aus dem Zustand (je Bild); Lichtsäule bis beamRange m um die Kamera, Plane flattert */
  syncCargo(c: CargoState | null, time: number, gx: number, gy: number, gz: number, cam: THREE.Vector3) {
    const C = TUNING.travel.cargo;
    for (let i = 0; i < this.cargo.length; i++) {
      const v = this.cargo[i];
      if (!c || i >= c.parts.length) { v.g.visible = false; v.rope.visible = false; continue; }
      const id = c.parts[i].id, q = c.pos[i];
      const hooked = c.hooked.includes(id);
      const show = hooked || (!c.taken.includes(id) && !c.gone.includes(id));
      v.g.visible = show;
      v.rope.visible = show && hooked;
      if (!show) continue;
      v.g.position.set(q.x, q.y - 0.4, q.z);
      v.g.rotation.y = time * 0.15 + i * 2;
      v.g.rotation.z = Math.sin(time * 0.9 + i) * 0.12;
      // Plane flattert (eigener Rhythmus je Bündel)
      const f = Math.sin(time * 5.3 + i * 1.7);
      v.canopy.scale.set(1 + 0.05 * f, 1 - 0.07 * f, 1 + 0.04 * Math.sin(time * 4.1 + i));
      v.beam.visible = !hooked && !c.returning(i) && Math.hypot(q.x - cam.x, q.z - cam.z) <= C.beamRange;
      if (v.rope.visible) {
        const pa = v.rope.geometry.attributes.position as THREE.BufferAttribute;
        pa.setXYZ(0, gx, gy - 0.3, gz);
        pa.setXYZ(1, q.x, q.y + 0.4, q.z);
        pa.needsUpdate = true;
      }
    }
  }
}

/** Kiste mit Messingbeschlägen (eigene Form) */
function crate(size: number): THREE.Object3D {
  const art = artHooks.crate?.(size) as THREE.Object3D | undefined;
  if (art) return art;
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.8, size), new THREE.MeshStandardMaterial({ color: COLORS.woodLight, flatShading: true, roughness: 0.85 }));
  g.add(box);
  const brass = new THREE.MeshStandardMaterial({ color: COLORS.brass, metalness: 0.6, roughness: 0.4 });
  for (const sx of [-1, 1]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.06, size * 0.84, size * 1.04), brass);
    band.position.x = sx * size * 0.32;
    g.add(band);
  }
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.05), brass);
  lock.position.set(0, size * 0.1, size * 0.53);
  g.add(lock);
  return g;
}
