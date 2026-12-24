import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import type { BaseSim, SimEvent, SpawnPoint } from '../systems/base';
import { parseRelicKey, type BuildingType, type RelicKey, type Variant } from '../systems/types';
import { COLORS, symbolGeo } from './buildingModels';
import { artHooks } from '../art/hooks';

/**
 * Relikte (Spezifikation 4.3): facettierter Körper in einer Messing-Fassung mit Prägesymbol, wippt und dreht sich.
 * Nicht gefundene Relikte tragen eine weiche Lichtsäule; abgelegte nur ein Glimmen. Geteilte Geometrien/Materialien.
 */

interface Shared {
  crystalBody: THREE.BufferGeometry; glutBody: THREE.BufferGeometry;
  crystalEdges: THREE.BufferGeometry; glutEdges: THREE.BufferGeometry;
  ring: THREE.BufferGeometry; cup: THREE.BufferGeometry; beam: THREE.BufferGeometry; glow: THREE.BufferGeometry;
  crystalMat: THREE.Material; glutMat: THREE.Material; crystalEdge: THREE.LineBasicMaterial; glutEdge: THREE.LineBasicMaterial;
  brass: THREE.Material; beamCrystal: THREE.Material; beamGlut: THREE.Material; glowCrystal: THREE.Material; glowGlut: THREE.Material;
}

let shared: Shared | null = null;
function getShared(): Shared {
  if (shared) return shared;
  const crystalBody = new THREE.OctahedronGeometry(0.32, 0);
  crystalBody.scale(1, 1.45, 1);
  const glutBody = new THREE.DodecahedronGeometry(0.3, 0);
  glutBody.scale(1, 1.15, 1);
  const beam = new THREE.CylinderGeometry(0.22, 0.32, TUNING.relics.beamHeight, 10, 4, true);
  beam.translate(0, TUNING.relics.beamHeight / 2, 0);
  // Vertex-Farbe: unten hell, oben schwarz → mit additiver Mischung weich auslaufend
  const pos = beam.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = 1 - pos.getY(i) / TUNING.relics.beamHeight;
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = t * t;
  }
  beam.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const beamMat = (c: string) => new THREE.MeshBasicMaterial({ color: c, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const glow = new THREE.SphereGeometry(0.55, 10, 8);
  const glowMat = (c: string) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false });
  // Runde 17 (?art=neu): geschliffene Edelsteine mit Kristallglanz statt flacher Körper mit Drahtkanten
  const fxa = artHooks.fx?.();
  shared = {
    crystalBody: fxa ? fxa.gemGeometry(0.78, 0.3, 7) : crystalBody, glutBody: fxa ? fxa.gemGeometry(0.66, 0.32, 6) : glutBody,
    crystalEdges: new THREE.EdgesGeometry(crystalBody), glutEdges: new THREE.EdgesGeometry(glutBody),
    ring: new THREE.TorusGeometry(0.47, 0.045, 6, 20),
    cup: new THREE.CylinderGeometry(0.12, 0.2, 0.14, 8),
    beam, glow,
    crystalMat: fxa ? fxa.crystalMaterial('#4a9cf0', 1.1) : new THREE.MeshStandardMaterial({ color: COLORS.crystal, emissive: '#3f8fd0', emissiveIntensity: 0.55, flatShading: true, transparent: true, opacity: 0.82, roughness: 0.15 }),
    glutMat: fxa ? fxa.crystalMaterial('#ff7a2e', 1.2) : new THREE.MeshStandardMaterial({ color: '#6a2e1c', emissive: '#ff5a1c', emissiveIntensity: 0.35, flatShading: true, roughness: 0.7 }),
    crystalEdge: new THREE.LineBasicMaterial({ color: '#eaf7ff' }),
    glutEdge: new THREE.LineBasicMaterial({ color: '#ffb060' }),
    brass: new THREE.MeshStandardMaterial({ color: COLORS.brass, metalness: 0.65, roughness: 0.35, flatShading: true }),
    beamCrystal: beamMat('#8fd0ff'), beamGlut: beamMat('#ffa060'),
    glowCrystal: glowMat('#8fd0ff'), glowGlut: glowMat('#ffa060'),
  };
  return shared;
}

/** Modell eines Relikts (Körper, Fassung, Symbol, optional Lichtsäule und Glimmen). */
function relicModel(type: BuildingType, variant: Variant, withBeam: boolean): { root: THREE.Group; spin: THREE.Group; beam: THREE.Mesh | null } {
  const S = getShared();
  const root = new THREE.Group();
  const spin = new THREE.Group();
  const glut = variant === 'glut';
  const body = new THREE.Mesh(glut ? S.glutBody : S.crystalBody, glut ? S.glutMat : S.crystalMat);
  const edges = new THREE.LineSegments(glut ? S.glutEdges : S.crystalEdges, glut ? S.glutEdge : S.crystalEdge);
  const ring = new THREE.Mesh(S.ring, S.brass);
  const cup = new THREE.Mesh(S.cup, S.brass);
  cup.position.y = -0.5;
  const sym = new THREE.Mesh(symbolGeo(type), S.brass);
  sym.scale.setScalar(0.32);
  sym.position.y = -0.72;
  body.castShadow = true;
  spin.add(body, ring, cup, sym);
  if (!artHooks.fx) spin.add(edges);
  root.add(spin);
  let beam: THREE.Mesh | null = null;
  if (withBeam) {
    beam = new THREE.Mesh(S.beam, glut ? S.beamGlut : S.beamCrystal);
    beam.position.y = -TUNING.relics.floatHeight;
    beam.renderOrder = 6;
    root.add(beam);
  } else {
    const g = new THREE.Mesh(S.glow, glut ? S.glowGlut : S.glowCrystal);
    root.add(g);
  }
  return { root, spin, beam };
}

interface SpawnVisual { sp: SpawnPoint; id: string; base: THREE.Vector3; root: THREE.Group; spin: THREE.Group; beam: THREE.Mesh | null; bounce: number; bounceDir: THREE.Vector3; phase: number }
interface DroppedVisual { key: RelicKey; root: THREE.Group; spin: THREE.Group; phase: number }
interface Flyer { root: THREE.Group; from: THREE.Vector3; t: number; dur: number; active: boolean; key: RelicKey }

export class RelicsView {
  readonly group = new THREE.Group();
  private spawns: SpawnVisual[] = [];
  private dropped: DroppedVisual[] = [];
  private flyers: Flyer[] = [];
  private tmp = new THREE.Vector3();

  constructor(scene: THREE.Scene, spawnPoints: readonly SpawnPoint[]) {
    for (const sp of spawnPoints) {
      const m = relicModel(sp.type, sp.variant, true);
      m.root.position.set(sp.x, sp.y, sp.z);
      this.group.add(m.root);
      this.spawns.push({ sp, id: sp.id, base: new THREE.Vector3(sp.x, sp.y, sp.z), root: m.root, spin: m.spin, beam: m.beam, bounce: 0, bounceDir: new THREE.Vector3(1, 0, 0), phase: sp.x * 0.37 + sp.z * 0.11 });
    }
    scene.add(this.group);
  }

  onEvent(e: SimEvent, player: THREE.Vector3, socketPos: (id: number) => THREE.Vector3) {
    if (e.kind === 'collected') {
      const v = this.spawns.find((s) => s.id === e.id);
      if (v) { v.root.visible = false; this.fly(e.key, v.root.position, TUNING.relics.pickupFlyTime); }
    } else if (e.kind === 'beltFull' && e.spawn) {
      const v = this.spawns.find((s) => s.id === e.spawn);
      if (v && v.bounce <= 0) {
        v.bounce = TUNING.relics.bounceTime;
        v.bounceDir.set(v.base.x - player.x, 0, v.base.z - player.z).normalize();
      }
    } else if (e.kind === 'relicReturned') {
      // Kristall kehrt als Funke vom Sockel zurück
      const p = socketPos(e.socket);
      this.tmp.set(p.x, p.y + TUNING.relics.returnFlyHeight, p.z);
      this.fly(e.key, this.tmp, TUNING.relics.returnFlyTime);
    }
  }

  private fly(key: RelicKey, from: THREE.Vector3, dur: number) {
    let f = this.flyers.find((x) => !x.active && x.key === key);
    if (!f) {
      const k = parseRelicKey(key)!;
      const m = relicModel(k.type, k.variant, false);
      f = { root: m.root, from: new THREE.Vector3(), t: 0, dur, active: false, key };
      this.group.add(m.root);
      this.flyers.push(f);
    }
    f.from.copy(from); f.t = 0; f.dur = dur; f.active = true; f.root.visible = true;
    f.root.position.copy(from);
  }

  /** collected aus der Sim, abgelegte Relikte abgleichen, Wippen/Drehen (Simulationszeit), Lichtsäulen bis beamRange. */
  sync(sim: BaseSim, simDt: number, realDt: number, camPos: THREE.Vector3, player: THREE.Vector3) {
    const R = TUNING.relics;
    const t = sim.time;
    const spin = (R.spinDegPerSec * Math.PI) / 180;
    for (const s of this.spawns) {
      const collected = sim.collected.has(s.id);
      // M5 4.5: Fundorte von Ankerinseln wandern mit (Lage aus dem SpawnPoint); fehlt die Insel, ist der Fund verborgen
      if (collected || s.sp.hidden) { s.root.visible = false; continue; }
      s.base.set(s.sp.x, s.sp.y, s.sp.z);
      s.root.visible = true;
      let off = 0;
      if (s.bounce > 0) {
        s.bounce = Math.max(0, s.bounce - realDt);
        off = Math.sin((1 - s.bounce / R.bounceTime) * Math.PI) * R.bounceDistance;
      }
      s.root.position.set(s.base.x + s.bounceDir.x * off, s.base.y + Math.sin(t * Math.PI * 2 * R.bobFreq + s.phase) * R.bobAmp, s.base.z + s.bounceDir.z * off);
      s.spin.rotation.y += spin * simDt;
      if (s.beam) {
        // Lichtsäule nur aus der Ferne: aus der Nähe würde sie das Bild überstrahlen
        const d = camPos.distanceTo(s.base);
        s.beam.visible = d <= R.beamRange && d >= R.beamMinRange;
      }
    }
    // abgelegte Relikte (Liste der Sim spiegeln; Visuals je Art wiederverwenden)
    const list = sim.dropped;
    for (let i = 0; i < list.length; i++) {
      let v = this.dropped[i];
      if (!v || v.key !== list[i].key) {
        if (v) this.group.remove(v.root);
        const k = parseRelicKey(list[i].key)!;
        const m = relicModel(k.type, k.variant, false);
        this.group.add(m.root);
        v = { key: list[i].key, root: m.root, spin: m.spin, phase: i * 1.7 };
        this.dropped[i] = v;
      }
      const d = list[i];
      v.root.visible = true;
      v.root.position.set(d.x, d.y + Math.sin(t * Math.PI * 2 * R.bobFreq + v.phase) * R.bobAmp, d.z);
      v.spin.rotation.y += spin * simDt;
    }
    for (let i = list.length; i < this.dropped.length; i++) this.dropped[i].root.visible = false;
    // Flieger (Aufsammeln, Rückkehr)
    for (const f of this.flyers) {
      if (!f.active) continue;
      f.t += realDt;
      const k = Math.min(1, f.t / f.dur);
      this.tmp.set(player.x, player.y + 0.6, player.z);
      f.root.position.lerpVectors(f.from, this.tmp, k * k);
      f.root.scale.setScalar(1 - 0.7 * k);
      if (k >= 1) { f.active = false; f.root.visible = false; f.root.scale.setScalar(1); }
    }
  }
}
