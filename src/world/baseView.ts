import * as THREE from 'three/webgpu';
import type RAPIER_T from '@dimforge/rapier3d-compat';
import { TUNING } from '../config/tuning';
import { Turret } from '../turret/turret';
import type { BaseSim, SimEvent, SocketSim } from '../systems/base';
import type { Mark } from '../systems/buildView';
import { buildingStats, parseRelicKey, ventFullOutput, type BuildingType, type RelicKey, type Variant } from '../systems/types';
import { buildingMaterials, COLORS, domeGeometry, modelGeo, PartList, scaffoldGeo, socketGeometry, type ModelGeo } from './buildingModels';
import { artHooks } from '../art/hooks';

type R = typeof RAPIER_T;

/** Darstellung einer Baustufe mit Überschwingen. */
interface StagePart { obj: THREE.Object3D; pop: number }

interface BuildingVisual {
  type: BuildingType; variant: Variant;
  root: THREE.Group;
  stages: StagePart[];
  shown: number;
  turret: Turret | null;
  head?: THREE.Group; rotor?: THREE.Group; banner?: THREE.Object3D[];
  flywheel?: THREE.Object3D; crystal?: THREE.Object3D; crystalY?: number;
  dome?: THREE.Group;
  steam?: { mesh: THREE.Mesh; t: number }[]; steamFrom?: THREE.Vector3; steamTimer: number;
  headYaw: number;
  /** M4: zweiter Flügelkranz, Druckkessel (Kniffe), Truhen-Glimmer, Hagelturm-Kopf */
  rotor2?: THREE.Object3D; boiler?: THREE.Object3D; glimmers?: THREE.Mesh[]; hailHead?: THREE.Group;
  /** M7: Blitzfänger-Glaskugel (eigenes Material: glimmt mit der Ladung), Ladungszeichen, Zinken-Spitzen (lokal) */
  orb?: THREE.Mesh; orbMat?: THREE.MeshStandardMaterial; rodMark?: THREE.Mesh; tips?: [number, number, number][]; markPr?: string;
  /** M9: Steigschlot-Klappe (Drehung um x am Scharnier), Glutfenster (eigenes Material: glüht nach Erzeugung), Kehle (lokal) */
  flap?: THREE.Group; ventMat?: THREE.MeshStandardMaterial; mouth?: [number, number, number];
}

interface SocketVisual {
  id: number;
  group: THREE.Group;
  bottom: THREE.Vector3;
  top: number;
  groove: THREE.Mesh;
  diamond: THREE.Mesh;
  markRing: THREE.Mesh;
  markDash: THREE.Mesh;
  scaffold: THREE.Mesh | null;
  dust: THREE.Mesh;
  dustMat: THREE.MeshBasicMaterial;
  dustT: number;
  building: BuildingVisual | null;
  collider: RAPIER_T.Collider | null;
  hammerT: number;
  lastProgress: number;
}

/** Sockel, Gebäude, Gerüste, Kuppeln, Bauansicht-Markierungen und Collider der Heimatinsel. */
export class BaseView {
  readonly group = new THREE.Group();
  readonly sockets: SocketVisual[] = [];
  /** in diesem Bild fällige Hammerschläge (Sockel-IDs) – vom Aufrufer abgespielt und geleert */
  readonly hammerHits: number[] = [];
  private mats: ReturnType<typeof buildingMaterials> = artHooks.buildingMats?.() ?? buildingMaterials();
  private markMats: Record<Mark | 'selected' | 'touched', THREE.MeshBasicMaterial>;
  private grooveDim: THREE.MeshBasicMaterial;
  private grooveBright: THREE.MeshBasicMaterial;
  private diamondMat: THREE.Material;
  private arrow: THREE.Mesh;
  private ghosts = new Map<string, THREE.Group>();
  private ghostShown: THREE.Group | null = null;
  private debris: THREE.InstancedMesh;
  private debrisState: { life: number; p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3 }[] = [];
  private debrisActive = false;
  private steamGeo = new THREE.SphereGeometry(0.22, 6, 4);
  private turretGhostGeo: THREE.BufferGeometry | null = null;
  private tmpM = new THREE.Matrix4();
  private tmpQ = new THREE.Quaternion();
  private tmpS = new THREE.Vector3();
  private realTime = 0;
  /** M4 Hagelturm: gewünschte Kopf-Richtung je Sockel (Gierwinkel, vom Spiel gesetzt) und Bombenwache-Glimmen */
  readonly hailYaw: number[] = TUNING.build.sockets.map(() => NaN);
  readonly hailWatch: boolean[] = TUNING.build.sockets.map(() => false);
  /** M5 4.3: Windräder drehen sich in den scheinbaren Wind (nur Darstellung; vom Spiel gesetzt, Grad, AUS dieser Richtung) */
  windFromDeg: number = TUNING.wind.fromDeg;
  // Runde 18 (?art=neu): Glimmer im Truhenhaus als winzige geschliffene Steine mit Kristallglanz statt Oktaeder
  private fxa = artHooks.fx?.();
  private glimmerCrystal: THREE.Material = this.fxa ? this.fxa.crystalMaterial('#4a9cf0', 1.2) : new THREE.MeshBasicMaterial({ color: '#9fdcff' });
  private glimmerGlut: THREE.Material = this.fxa ? this.fxa.crystalMaterial('#ff7a2e', 1.2) : new THREE.MeshBasicMaterial({ color: '#ffa860' });
  private glimmerGeo: THREE.BufferGeometry = this.fxa ? this.fxa.gemGeometry(0.2, 0.075, 6) : new THREE.OctahedronGeometry(0.07, 0);
  private hailGlow = new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending });
  private hailGlowGeo = new THREE.SphereGeometry(0.32, 8, 6);
  /** M7: Ladungszeichen über dem Blitzfänger (kleine Raute), Kuppel-Farbe normal/Funkenkuppel */
  private rodMarkGeo: THREE.BufferGeometry = this.fxa ? this.fxa.shadedGem(0.55, 0.19, 6) : new THREE.OctahedronGeometry(0.22, 0);
  private domeBase = new THREE.Color('#fff3dc');
  private domeSpark = new THREE.Color('#d8f4ff');

  constructor(scene: THREE.Scene, private RAPIER: R, private world: RAPIER_T.World, heightAt: (x: number, z: number) => number) {
    const B = TUNING.build;
    const sg = socketGeometry();
    const basic = (c: string, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false });
    this.markMats = {
      free: basic(COLORS.brass, 0.85), selected: basic('#fff3c4', 1), occupied: basic('#8b8578', 0.7),
      unsuitable: basic('#8b8578', 0.55), blocked: basic(COLORS.glut === '#ff8a3c' ? '#c8452f' : '#c8452f', 0.95), touched: basic('#d8d0c0', 0.9),
    };
    this.grooveDim = basic('#e6c46a', 0.28);
    this.grooveBright = basic('#ffe08a', 0.85);
    this.diamondMat = new THREE.MeshStandardMaterial({ color: COLORS.brass, metalness: 0.6, roughness: 0.35, flatShading: true, emissive: '#6a4a10', emissiveIntensity: 0.4 });
    const ringGeo = new THREE.RingGeometry(B.socketRadius + 0.12, B.socketRadius + 0.34, 40);
    ringGeo.rotateX(-Math.PI / 2);
    const dashGeo = dashedRing(B.socketRadius + 0.12, B.socketRadius + 0.34, 16);
    // Runde 17 (?art=neu): geschliffener Bernstein-Edelstein mit Kristallglanz statt flacher Messing-Raute
    const fxa = artHooks.fx?.();
    const diamondGeo: THREE.BufferGeometry = fxa ? fxa.gemGeometry(0.62, 0.21, 8) : new THREE.OctahedronGeometry(0.28, 0);
    if (fxa) this.diamondMat = fxa.crystalMaterial('#ffb347', 1.1);
    else diamondGeo.scale(0.8, 1.3, 0.8);
    const dustGeo = new THREE.RingGeometry(0.8, 1, 32);
    dustGeo.rotateX(-Math.PI / 2);

    for (const s of B.sockets) {
      const bottom = new THREE.Vector3(s.x, heightAt(s.x, s.z) - 0.15, s.z);
      const top = bottom.y + B.socketHeight;
      const g = new THREE.Group();
      g.position.copy(bottom);
      const power = (TUNING.build.buildings.pylon.onlySockets ?? []).includes(s.id);
      // lokale −X-Achse zeigt zur Inselmitte (Kraftlinien-Bänder)
      const rotY = Math.atan2(-s.z, s.x);
      // M8 ?art=neu: Fundament je Platz (folgt dem Hang, weltachsig, eine Geometrie)
      const artPlate = artHooks.socketGeo?.(s.x, s.z, bottom.y, rotY, heightAt, power) as THREE.BufferGeometry | undefined;
      const plate = new THREE.Mesh(artPlate ?? (power ? sg.powerPlate : sg.plate), this.mats.matte);
      const brass = new THREE.Mesh(power ? sg.powerBrass : sg.brass, this.mats.metal);
      if (artPlate) brass.visible = false;
      else plate.rotation.y = brass.rotation.y = rotY;
      plate.castShadow = plate.receiveShadow = true;
      brass.receiveShadow = true;
      const groove = new THREE.Mesh(sg.groove, this.grooveDim);
      groove.position.y = B.socketHeight + 0.025;
      const diamond = new THREE.Mesh(diamondGeo, this.diamondMat);
      diamond.position.y = 2.2;
      const markRing = new THREE.Mesh(ringGeo, this.markMats.free);
      markRing.position.y = B.socketHeight + 0.06;
      markRing.visible = false;
      markRing.renderOrder = 2;
      const markDash = new THREE.Mesh(dashGeo, this.markMats.blocked);
      markDash.position.y = B.socketHeight + 0.06;
      markDash.visible = false;
      markDash.renderOrder = 2;
      const dustMat = new THREE.MeshBasicMaterial({ color: '#e8d8bc', transparent: true, opacity: 0, depthWrite: false });
      const dust = new THREE.Mesh(dustGeo, dustMat);
      dust.position.y = B.socketHeight + 0.1;
      dust.visible = false;
      g.add(plate, brass, groove, diamond, markRing, markDash, dust);
      this.group.add(g);
      world.createCollider(RAPIER.ColliderDesc.cylinder(B.socketHeight / 2, B.socketRadius).setTranslation(bottom.x, bottom.y + B.socketHeight / 2, bottom.z));
      this.sockets.push({ id: s.id, group: g, bottom, top, groove, diamond, markRing, markDash, scaffold: null, dust, dustMat, dustT: -1, building: null, collider: null, hammerT: 0, lastProgress: 0 });
    }

    const arrowGeo = new THREE.ConeGeometry(0.45, 1.0, 4);
    arrowGeo.rotateX(Math.PI);
    this.arrow = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: '#ffe7a0', depthWrite: false, transparent: true, opacity: 0.95 }));
    this.arrow.visible = false;
    this.arrow.renderOrder = 3;
    this.group.add(this.arrow);

    // Bretter-Partikel (Zerstörung) als eine Instanz-Geometrie
    const N = TUNING.build.debrisCount * 3;
    this.debris = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.06, 0.16), new THREE.MeshStandardMaterial({ color: COLORS.wood, flatShading: true }), N);
    this.debris.count = 0;
    this.debris.frustumCulled = false;
    for (let i = 0; i < N; i++) this.debrisState.push({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3() });
    this.group.add(this.debris);
    scene.add(this.group);
  }

  /** Oberkante der Sockelscheibe. */
  socketTop(id: number): number { return this.sockets[id].top; }
  socketBottom(id: number): THREE.Vector3 { return this.sockets[id].bottom; }

  /** Turm auf Sockel (fertig oder im Bau) – null, wenn keiner. */
  turret(id: number): Turret | null { return this.sockets[id]?.building?.turret ?? null; }

  /** Ankerpunkt über dem Gebäude für HUD-Elemente (Fortschrittsring, HP-Leiste). */
  anchor(id: number, out: THREE.Vector3): THREE.Vector3 {
    const s = this.sockets[id];
    const type = s.building?.type;
    const h = type ? TUNING.build.buildings[type].collider.height : 1.2;
    return out.set(s.bottom.x, s.top + h + 0.6, s.bottom.z);
  }

  /** M7: Weltlage einer Zinken-Spitze (i beliebig, wird umgebrochen) bzw. der Glaskugel (i < 0) eines Blitzfängers; false = keiner */
  rodPoint(id: number, i: number, out: THREE.Vector3): boolean {
    const b = this.sockets[id]?.building;
    if (!b || !b.orb || !b.tips) return false;
    if (i < 0) out.set(0, b.orb.position.y, 0);
    else { const t = b.tips[i % b.tips.length]; out.set(t[0], t[1], t[2]); }
    return !!b.root.localToWorld(out);
  }

  /** Debug/Tests: Darstellung eines Blitzfängers (Kugel sichtbar, Weltlage von Kugel und erster Spitze) */
  rodView(id: number) {
    const b = this.sockets[id]?.building;
    if (!b?.orb) return null;
    b.root.updateWorldMatrix(true, true);
    const orb = new THREE.Vector3(), tip = new THREE.Vector3();
    const ok = this.rodPoint(id, -1, orb) && this.rodPoint(id, 0, tip);
    let vis = true;
    b.orb.traverseAncestors((o) => { if (!o.visible) vis = false; });
    return { ok, orbVisible: vis && b.orb.visible, orb: orb.toArray(), tip: tip.toArray(), tips: b.tips?.length ?? 0 };
  }

  /** Ereignisse der Simulation (Staubring, Bretter). */
  onEvent(e: SimEvent) {
    if (e.kind === 'buildDone') {
      const s = this.sockets[e.socket];
      s.dustT = 0; s.dust.visible = true;
    } else if (e.kind === 'destroyed') {
      this.burst(this.sockets[e.socket]);
    }
  }

  /**
   * Abgleich mit der Simulation und Animation. simDt = Simulationszeit dieses Bilds, realDt = Echtzeit.
   * player = Füße der Figur (für Nähe), near = Sockel in Reichweite.
   */
  /** M3: Kuppel-Aufhellen 0..1 (vom Spiel bei Absorption gesetzt) */
  domeFlash = 0;
  /** M6 „Blitze dämpfen“: Kuppel-Aufhellung höchstens dieser Anteil */
  flashMax = 1;
  /** aktuelle Kuppel-Aufhellung 0..1 (Debug) */
  get domeFlashLevel() { return this.domeFlash * this.flashMax; }

  sync(sim: BaseSim, simDt: number, realDt: number, player: THREE.Vector3, near: number) {
    this.realTime += realDt;
    const B = TUNING.build;
    const wind = sim.wind;
    for (const sv of this.sockets) {
      const s = sim.sockets[sv.id];
      this.syncBuilding(sv, s, simDt, wind, sim.time, sim);
      // leere Sockel: glimmende Rillen + schwebende Raute bis markerRange
      const empty = s.state === 'empty';
      const dist = Math.hypot(player.x - sv.bottom.x, player.z - sv.bottom.z);
      sv.groove.visible = empty;
      sv.groove.material = near === sv.id ? this.grooveBright : this.grooveDim;
      sv.diamond.visible = empty && dist <= B.markerRange;
      if (sv.diamond.visible) {
        sv.diamond.rotation.y += realDt * 1.2;
        const lift = near === sv.id ? 0.7 : 0;
        sv.diamond.position.y = 2.0 + lift + Math.sin(this.realTime * 2 + sv.id) * 0.12;
      }
      // Staubring
      if (sv.dustT >= 0) {
        sv.dustT += simDt;
        const t = sv.dustT / B.dustTime;
        if (t >= 1) { sv.dustT = -1; sv.dust.visible = false; }
        else {
          const r = 1.2 + (B.dustRadius - 1.2) * (1 - (1 - t) * (1 - t));
          sv.dust.scale.set(r, 1, r);
          sv.dustMat.opacity = 0.6 * (1 - t);
        }
      }
    }
    // Kuppel atmet (geteiltes Material)
    const P = TUNING.build.buildings.pylon;
    // M3 5.3: bei abgefangenem Schaden atmet die Kuppel kurz heller (Echtzeit-Abklingen)
    this.domeFlash = Math.max(0, this.domeFlash - realDt * P.domeFlashDecay);
    // M3.1 4.3: blasser mit sinkender Versorgung, Flackern unter flickerBelow; Ruhebetrieb matt
    let level = 0;
    for (const q of sim.sockets) if (q.state === 'ready' && q.type === 'pylon' && q.on) level = Math.max(level, q.spin > 0 ? q.supply * q.spin : 0);
    const matte = sim.calmRules && !sim.inCombat;
    let k = matte ? P.domeMatte : Math.max(P.domeMatte, level);
    if (!matte && level < TUNING.energy.priority.flickerBelow) k *= 1 - P.domeFlickerDepth + P.domeFlickerDepth * Math.abs(Math.sin(sim.time * P.domeFlickerHz * Math.PI));
    // M3.1 Nachtrag: überladen (Vorrang Schild) leuchtet die Kuppel kräftiger
    if (!matte) k *= 1 + P.domeBoostGlow * sim.boostEff * level;
    // M7 5.3: Funkenkuppel – kalt-weißer Schimmer, etwas kräftiger, flackert leicht
    const spark = sim.sparkDome > 0 ? Math.min(1, sim.sparkDome / 0.5) : 0;
    this.mats.dome.color.copy(this.domeBase).lerp(this.domeSpark, spark);
    if (spark > 0) k *= 1.35 + 0.15 * Math.sin(this.realTime * 31);
    this.mats.dome.opacity = (P.domeOpacity + P.domeBreathAmp * Math.sin(sim.time * Math.PI * 2 * P.domeBreathHz)) * k + P.domeFlashOpacity * this.domeFlash * this.flashMax;
    this.updateDebris(simDt);
  }

  private syncBuilding(sv: SocketVisual, s: SocketSim, simDt: number, wind: number, simTime: number, sim: BaseSim) {
    if (s.state === 'empty') {
      if (sv.building) this.removeBuilding(sv);
      return;
    }
    if (!sv.building || sv.building.type !== s.type || sv.building.variant !== s.variant) {
      if (sv.building) this.removeBuilding(sv);
      this.createBuilding(sv, s.type!, s.variant!);
    }
    const b = sv.building!;
    // sichtbare Stufen
    const n = TUNING.build.scaffoldStages;
    let count: number;
    if (s.state === 'building') count = Math.min(n - 1, Math.floor(s.progress * n + 1e-6));
    else if (s.state === 'demolishing') count = Math.max(0, n - Math.floor(s.progress * n + 1e-6));
    else count = n;
    if (count !== b.shown) {
      for (let k = 0; k < n; k++) {
        const vis = k < count;
        if (vis && k >= b.shown && b.shown >= 0 && s.state !== 'demolishing') b.stages[k].pop = TUNING.build.popTime;
        if (b.turret) for (const o of b.turret.stage(k)) o.visible = vis;
        else b.stages[k].obj.visible = vis;
      }
      b.shown = count;
    }
    // Überschwingen 1 → popScale → 1
    for (const st of b.stages) {
      if (st.pop <= 0) continue;
      st.pop = Math.max(0, st.pop - simDt);
      const t = 1 - st.pop / TUNING.build.popTime;
      const sc = 1 + (TUNING.build.popScale - 1) * Math.sin(t * Math.PI);
      if (b.turret) { /* Turmteile haben eigene Skalierung: nur Sichtbarkeit */ } else st.obj.scale.setScalar(sc);
    }
    // Gerüst
    const scaffold = s.state !== 'ready';
    if (scaffold && !sv.scaffold) {
      sv.scaffold = new THREE.Mesh((artHooks.scaffoldGeo?.(b.type) as THREE.BufferGeometry | undefined) ?? scaffoldGeo(b.type), this.mats.matte);
      sv.scaffold.position.y = TUNING.build.socketHeight;
      sv.scaffold.castShadow = true;
      sv.group.add(sv.scaffold);
    }
    if (sv.scaffold) {
      sv.scaffold.visible = scaffold;
      if (scaffold) sv.scaffold.scale.y = s.state === 'building' ? Math.min(1, (count + 1) / n) : 1;
    }
    // Hammerschlag (Simulationszeit) – nur, wenn der Bau vorankommt
    if (s.state === 'building' || (s.state === 'ready' && s.repairing)) {
      const moving = s.state === 'building' ? s.progress > sv.lastProgress + 1e-9 : !s.waiting;
      sv.hammerT -= simDt;
      if (sv.hammerT <= 0) {
        sv.hammerT = TUNING.build.hammerInterval + (Math.random() * 2 - 1) * TUNING.build.hammerJitter;
        if (moving) this.hammerHits.push(sv.id);
      }
    }
    sv.lastProgress = s.progress;

    const working = s.state === 'ready';
    // Windrad: Kopf dreht sich zum Wind, Rotor 2,4·wind rad/s, Banner flattert
    if (b.head && b.rotor) {
      const W = TUNING.build.buildings.windmill;
      const a = this.windFromDeg * Math.PI / 180;
      const want = Math.atan2(-Math.cos(a), -Math.sin(a));
      let d = want - b.headYaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const maxT = (W.yawFollowDegPerSec * Math.PI / 180) * simDt;
      b.headYaw += Math.max(-maxT, Math.min(maxT, d));
      b.head.rotation.y = b.headYaw;
      if (working) b.rotor.rotation.z += W.rotorSpeed * wind * simDt;
      if (b.banner) {
        const f = W.bannerFlutterHz * (0.5 + wind);
        b.banner.forEach((seg, i) => { seg.rotation.y = Math.sin(simTime * Math.PI * 2 * f + i * 0.9) * (0.15 + 0.12 * i) * (0.4 + wind); });
      }
    }
    // M4 7: Kniff-Ausbau sichtbar (zweiter, gegenläufiger Kranz; Druckkessel)
    if (b.rotor2) {
      b.rotor2.visible = sim.progress.done.windmill > 0 && b.shown >= 4;
      if (working && b.rotor2.visible) b.rotor2.rotation.z -= TUNING.build.buildings.windmill.rotorSpeed * TUNING.build.buildings.windmill.rotor2SpeedMul * wind * simDt;
    }
    if (b.boiler) b.boiler.visible = sim.progress.done.generator > 0 && b.shown >= 2;
    // M4 4.1: Fächer-Füllstand als Glimmer im Gitterfenster
    if (b.glimmers) {
      const on = working;
      b.glimmers.forEach((m, i) => {
        const v = on ? sim.vault.slots[i] : null;
        m.visible = !!v;
        if (v) { m.material = v.key.endsWith(':glut') ? this.glimmerGlut : this.glimmerCrystal; m.rotation.y = simTime * TUNING.build.buildings.vault.glimmerSpin + i; }
      });
    }
    // M4 5.4: Hagelturm-Kopf dreht zur Zielrichtung; Bombenwache: Messing-Glimmen am Verschluss
    if (b.hailHead) {
      const want = this.hailYaw[sv.id];
      if (Number.isFinite(want) && working) {
        let d = want - b.headYaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        const maxT = TUNING.combat.hail.turnSpeed * simDt;
        b.headYaw += Math.max(-maxT, Math.min(maxT, d));
      }
      b.hailHead.rotation.y = b.headYaw;
      const glow = b.hailHead.children[b.hailHead.children.length - 1] as THREE.Mesh;
      glow.visible = working && this.hailWatch[sv.id];
      const G = TUNING.build.buildings.hailTower.watchGlow;
      if (glow.visible) this.hailGlow.opacity = G.base + G.amp * Math.sin(this.realTime * G.speed);
    }
    if (b.flywheel && working) b.flywheel.rotation.x += TUNING.build.buildings.generator.flywheelSpeed * simDt;
    if (b.steam && b.steamFrom) {
      b.steamTimer -= simDt;
      if (working && b.steamTimer <= 0) {
        b.steamTimer = TUNING.build.buildings.generator.steamInterval;
        const puff = b.steam.find((p) => p.t < 0);
        if (puff) { puff.t = 0; puff.mesh.visible = true; }
      }
      for (const p of b.steam) {
        if (p.t < 0) continue;
        p.t += simDt;
        const life = TUNING.build.buildings.generator.steamInterval * b.steam.length;
        if (p.t >= life) { p.t = -1; p.mesh.visible = false; continue; }
        const k = p.t / life;
        p.mesh.position.set(b.steamFrom.x + k * 0.4, b.steamFrom.y + k * 1.6, b.steamFrom.z);
        p.mesh.scale.setScalar(0.5 + k * 1.6 * (1 - k * 0.6));
      }
    }
    if (b.crystal) {
      const P = TUNING.build.buildings.pylon;
      b.crystal.rotation.y += (P.crystalSpinDegPerSec * Math.PI / 180) * simDt;
      b.crystal.position.y = b.crystalY! + Math.sin(simTime * 1.4) * 0.08;
    }
    // M7 5.3: Glaskugel glimmt (geladen pulsierend), Ladungszeichen in der Farbe des Vorrang-Kreises
    if (b.orbMat && b.rodMark) {
      const R = TUNING.build.buildings.lightningRod;
      const charged = working && s.charges > 0;
      b.orbMat.emissiveIntensity = charged ? R.orbCharged * (0.75 + 0.25 * Math.sin(this.realTime * Math.PI * 2 * R.orbPulseHz)) : R.orbIdle;
      b.rodMark.visible = charged;
      if (charged) {
        const pr = sim.inCombat ? sim.priority : 'maintenance';
        if (b.markPr !== pr) { b.markPr = pr; (b.rodMark.material as THREE.MeshBasicMaterial).color.set(R.markColors[pr]); }
        b.rodMark.rotation.y = this.realTime * 2;
        b.rodMark.scale.setScalar(0.8 + 0.25 * s.charges);
      }
    }
    // M9 6.3: Klappe schwingt mit der Stellung (Simulation: flap 0..1 über toggleTime), Glutfenster glüht nach Erzeugung
    if (b.flap) b.flap.rotation.x = (TUNING.build.buildings.vent.flapOpenDeg * Math.PI / 180) * (working ? s.flap : 0);
    if (b.ventMat) {
      const full = ventFullOutput(b.variant);
      const k = working ? sim.ventOutput(s) / full : 0;
      b.ventMat.emissiveIntensity = 0.15 + 1.1 * k * (0.85 + 0.15 * Math.sin(this.realTime * 5.3 + s.id));
    }
    // Kuppel sichtbar, solange eingeschaltet (Ruhebetrieb matt, Teilversorgung blass – nie schlagartig weg)
    if (b.dome) b.dome.visible = working && s.type === 'pylon' && s.on;
  }

  private createBuilding(sv: SocketVisual, type: BuildingType, variant: Variant) {
    const root = new THREE.Group();
    root.position.y = TUNING.build.socketHeight;
    const stages: StagePart[] = [];
    const b: BuildingVisual = { type, variant, root, stages, shown: -1, turret: null, steamTimer: 0, headYaw: 0 };
    const facing = Math.atan2(-sv.bottom.x, -sv.bottom.z);
    if (type === 'turret') {
      const t = new Turret(sv.bottom, facing, variant === 'glut');
      this.group.parent!.add(t.group);
      b.turret = t;
      for (let k = 0; k < 4; k++) stages.push({ obj: t.group, pop: 0 });
    } else {
      // Blitzfänger: neues Modell nur, wenn es Kugel, Kugelhöhe und Zinken liefert (sonst fehlen Ladungszeichen und Funken)
      let g = artHooks.buildingGeo?.(type, variant) as ModelGeo | undefined;
      if (g && type === 'lightningRod' && !(g.orb && g.orbY !== undefined && g.tips?.length)) g = undefined;
      g ??= modelGeo(type, variant);
      const has = (x: THREE.BufferGeometry | null): x is THREE.BufferGeometry => !!x && x.getAttribute('position').count > 0;
      const mk = (st: { matte: THREE.BufferGeometry | null; metal: THREE.BufferGeometry | null }) => {
        const grp = new THREE.Group();
        if (has(st.matte)) { const m = new THREE.Mesh(st.matte, this.mats.matte); m.castShadow = m.receiveShadow = true; grp.add(m); }
        if (has(st.metal)) { const m = new THREE.Mesh(st.metal, this.mats.metal); m.castShadow = true; grp.add(m); }
        return grp;
      };
      const groups = g.stages.map(mk);
      if (type === 'windmill') {
        const head = new THREE.Group();
        groups[2].position.y = g.headY!;
        groups[2].add(head);
        const hm = new THREE.Mesh(g.head!.matte, this.mats.matte), hx = new THREE.Mesh(g.head!.metal, this.mats.metal);
        hm.castShadow = hx.castShadow = true;
        head.add(hm);
        if (has(g.head!.metal)) head.add(hx);
        // Rotor vorne (lokal −z), Stufe 3
        const rotorWrap = new THREE.Group();
        rotorWrap.position.z = -0.7;
        const rotor = new THREE.Group();
        const rm = new THREE.Mesh(g.rotor!, this.mats.metal), rc = new THREE.Mesh(g.rotorCanvas!, this.mats.canvas);
        rm.castShadow = rc.castShadow = true;
        rotor.add(rm, rc);
        rotorWrap.add(rotor);
        // Banner hinten (lokal +z), Segmente hängen aneinander
        let parent: THREE.Object3D = rotorWrap.parent ?? head;
        const banner: THREE.Object3D[] = [];
        const bannerRoot = new THREE.Group();
        bannerRoot.position.set(0, 0.05, 1.7);
        parent = bannerRoot;
        g.banner!.forEach((geo, i) => {
          const seg = new THREE.Group();
          if (i > 0) seg.position.z = 0.42;
          seg.add(new THREE.Mesh(geo, this.mats.canvas));
          parent.add(seg);
          parent = seg;
          banner.push(seg);
        });
        // M4: zweiter Kranz vor dem ersten (lokal −z), anfangs unsichtbar
        const r2 = new THREE.Mesh(g.rotor2!, this.mats.canvas);
        r2.position.z = -0.32;
        r2.visible = false;
        r2.castShadow = true;
        rotorWrap.add(r2);
        b.rotor2 = r2;
        head.add(rotorWrap, bannerRoot);
        groups[3] = rotorWrap;
        b.head = head; b.rotor = rotor; b.banner = banner;
        b.headYaw = 0;
      } else if (type === 'generator') {
        const fw = new THREE.Group();
        fw.position.y = g.flywheelY!;
        const m = new THREE.Mesh(g.flywheel!, this.mats.metal);
        m.castShadow = true;
        fw.add(m);
        groups[3] = fw;
        b.flywheel = m;
        const ph = new THREE.Mesh(g.porthole!.geo, this.mats.porthole);
        ph.position.set(...g.porthole!.pos);
        groups[1].add(ph);
        b.steam = [];
        const sf = g.steamFrom!;
        b.steamFrom = new THREE.Vector3(sf[0], sf[1], sf[2]);
        for (let i = 0; i < 3; i++) {
          const p = new THREE.Mesh(this.steamGeo, this.mats.steam);
          p.visible = false;
          root.add(p);
          b.steam.push({ mesh: p, t: -1 });
        }
        b.steamTimer = Math.random();
        const boiler = new THREE.Group();
        const bm = new THREE.Mesh(g.boiler!.matte, this.mats.matte), bx = new THREE.Mesh(g.boiler!.metal, this.mats.metal);
        bm.castShadow = bx.castShadow = true;
        boiler.add(bm);
        if (has(g.boiler!.metal)) boiler.add(bx);
        boiler.visible = false;
        root.add(boiler);
        b.boiler = boiler;
      } else if (type === 'vault') {
        b.glimmers = g.glimmers!.map((pos) => {
          const m = new THREE.Mesh(this.glimmerGeo, this.glimmerCrystal);
          m.position.set(...pos);
          m.visible = false;
          groups[1].add(m);
          return m;
        });
      } else if (type === 'hailTower') {
        const head = new THREE.Group();
        head.position.y = g.headY!;
        const hm = new THREE.Mesh(g.head!.matte, this.mats.matte), hx = new THREE.Mesh(g.head!.metal, this.mats.metal);
        hm.castShadow = hx.castShadow = true;
        const glow = new THREE.Mesh(this.hailGlowGeo, this.hailGlow);
        glow.position.set(0, 0.42, -0.05);
        glow.visible = false;
        head.add(hm, glow);
        if (has(g.head!.metal)) head.add(hx);
        groups[3] = head;
        b.hailHead = head;
        b.headYaw = facing;
      } else if (type === 'lightningRod') {
        const mat = (variant === 'glut' ? this.mats.glowGlut : this.mats.glowCrystal).clone() as THREE.MeshStandardMaterial;
        mat.transparent = true; mat.opacity = 0.85;
        const orb = new THREE.Mesh(g.orb!, mat);
        orb.position.y = g.orbY!;
        groups[3].add(orb);
        const mark = new THREE.Mesh(this.rodMarkGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false, toneMapped: false, vertexColors: !!this.fxa }));
        mark.position.y = g.orbY! + TUNING.build.buildings.lightningRod.markLift;
        mark.visible = false;
        groups[3].add(mark);
        b.orb = orb; b.orbMat = mat; b.rodMark = mark; b.tips = g.tips;
      } else if (type === 'vent') {
        // M9: Klappe am Scharnier (Stufe 3), Glutfenster am Schlotkörper (Stufe 1)
        const flap = new THREE.Group();
        if (g.flap && g.flapAt) {
          flap.position.set(...g.flapAt);
          const fx = new THREE.Mesh(g.flap.metal, this.mats.metal); fx.castShadow = true; flap.add(fx);
          if (g.flap.matte && has(g.flap.matte)) { const fm = new THREE.Mesh(g.flap.matte, this.mats.matte); fm.castShadow = true; flap.add(fm); }
          groups[3].add(flap);
        }
        b.flap = flap;
        const mat = (variant === 'glut' ? this.mats.glowGlut : this.mats.glowCrystal).clone() as THREE.MeshStandardMaterial;
        if (g.glowWindow) {
          const w = new THREE.Mesh(g.glowWindow.geo, mat);
          w.position.set(...g.glowWindow.pos); w.rotation.y = g.glowWindow.rotY;
          groups[1].add(w);
        }
        b.ventMat = mat; b.mouth = g.mouth;
      } else {
        const cw = new THREE.Group();
        const c = new THREE.Mesh(g.crystal!, variant === 'glut' ? this.mats.glowGlut : this.mats.glowCrystal);
        cw.add(c);
        groups[3] = cw;
        b.crystal = c; b.crystalY = g.crystalY!;
        c.position.y = g.crystalY!;
        // Kuppel
        const dg = domeGeometry();
        const dome = new THREE.Group();
        const shell = new THREE.Mesh(dg.shell, this.mats.dome);
        const seams = new THREE.LineSegments(dg.seams, this.mats.domeSeam);
        shell.renderOrder = seams.renderOrder = 5;
        dome.add(shell, seams);
        const rad = buildingStats('pylon', variant).domeRadius;
        dome.scale.set(rad, rad * TUNING.build.buildings.pylon.domeHeight, rad);
        dome.visible = false;
        root.add(dome);
        b.dome = dome;
      }
      // Teile, die schon einen Knoten haben (Windrad: Rotor am Kopf), bleiben dort – sonst säße der Rotor am Boden
      groups.forEach((grp) => { if (!grp.parent) root.add(grp); stages.push({ obj: grp, pop: 0 }); grp.visible = false; });
      sv.group.add(root);
    }
    // Collider des fertigen Gebäudes ab Baustart (niemand läuft in eine Baustelle)
    const col = TUNING.build.buildings[type].collider;
    sv.collider = this.world.createCollider(this.RAPIER.ColliderDesc.cylinder(col.height / 2, col.radius).setTranslation(sv.bottom.x, sv.top + col.height / 2, sv.bottom.z));
    sv.building = b;
    sv.hammerT = TUNING.build.hammerInterval * Math.random();
  }

  private removeBuilding(sv: SocketVisual) {
    const b = sv.building!;
    if (b.turret) b.turret.group.removeFromParent();
    else sv.group.remove(b.root);
    if (sv.scaffold) { sv.group.remove(sv.scaffold); sv.scaffold = null; }
    if (sv.collider) { this.world.removeCollider(sv.collider, false); sv.collider = null; }
    // eigene Materialien des Blitzfängers (Kugel, Ladungszeichen) freigeben
    b.orbMat?.dispose();
    b.ventMat?.dispose();
    (b.rodMark?.material as THREE.Material | undefined)?.dispose();
    sv.building = null;
  }

  /**
   * Bauansicht-Markierungen: Ring je Sockel nach Zustand, Pfeil + Geister-Vorschau über dem gewählten Sockel.
   * marks = null → alles aus.
   */
  setMarks(marks: readonly Mark[] | null, selected: number, touched: number, key: RelicKey | null, realDt: number) {
    const V = TUNING.build.view;
    const pulse = 1 + 0.06 * Math.sin(this.realTime * Math.PI * 2 * V.pulseHz);
    this.markMats.free.opacity = 0.65 + 0.25 * Math.sin(this.realTime * Math.PI * 2 * V.pulseHz);
    for (const sv of this.sockets) {
      const m = marks?.[sv.id];
      sv.markRing.visible = !!m && m !== 'blocked';
      sv.markDash.visible = m === 'blocked';
      if (!m) continue;
      if (m === 'free') {
        sv.markRing.material = sv.id === selected ? this.markMats.selected : this.markMats.free;
        sv.markRing.scale.setScalar(sv.id === selected ? 1.08 : pulse);
      } else if (m !== 'blocked') {
        sv.markRing.material = sv.id === touched ? this.markMats.touched : this.markMats[m];
        sv.markRing.scale.setScalar(1);
      }
      if (m === 'blocked') sv.markDash.rotation.y += realDt * 0.6;
    }
    // Pfeil + Geist
    const sel = marks && selected >= 0 ? this.sockets[selected] : null;
    this.arrow.visible = !!sel;
    if (sel) {
      this.arrow.position.set(sel.bottom.x, sel.top + V.arrowHeight + Math.sin(this.realTime * Math.PI * 2 * V.arrowBobHz) * V.arrowBobAmp, sel.bottom.z);
      this.arrow.rotation.y += realDt * 1.5;
    }
    const parsed = sel && key ? parseRelicKey(key) : null;
    const ghost = parsed ? this.ghost(parsed.type, parsed.variant) : null;
    if (this.ghostShown && this.ghostShown !== ghost) this.ghostShown.visible = false;
    this.ghostShown = ghost;
    if (ghost && sel) {
      ghost.visible = true;
      ghost.position.set(sel.bottom.x, sel.top, sel.bottom.z);
      ghost.rotation.y = parsed!.type === 'turret' ? Math.atan2(-sel.bottom.x, -sel.bottom.z) : 0;
    }
  }

  private ghost(type: BuildingType, variant: Variant): THREE.Group {
    const k = `${type}:${variant}`;
    let g = this.ghosts.get(k);
    if (g) return g;
    g = new THREE.Group();
    const mat = variant === 'glut' ? this.mats.ghostGlut : this.mats.ghostCrystal;
    let geo: THREE.BufferGeometry, edges: THREE.BufferGeometry;
    if (type === 'turret') {
      if (!this.turretGhostGeo) {
        // aus der echten Turm-Geometrie abgeleitet (Review R6): Turm mit Fuß auf Höhe −socketHeight, also Oberkante Sockel = 0
        const p = new PartList();
        const t = new Turret(new THREE.Vector3(0, -TUNING.build.socketHeight, 0), 0);
        t.group.updateMatrixWorld(true);
        t.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) p.addMesh(o as THREE.Mesh, '#fff'); });
        this.turretGhostGeo = p.merge();
      }
      geo = this.turretGhostGeo;
      edges = new THREE.EdgesGeometry(geo, 35);
    } else {
      const m = modelGeo(type, variant);
      geo = m.ghost; edges = m.ghostEdges;
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 4;
    const lines = new THREE.LineSegments(edges, this.mats.ghostEdge);
    lines.renderOrder = 4;
    g.add(mesh, lines);
    g.visible = false;
    this.group.add(g);
    this.ghosts.set(k, g);
    return g;
  }

  private burst(sv: SocketVisual) {
    let n = 0;
    for (const d of this.debrisState) {
      if (d.life > 0) continue;
      d.life = TUNING.build.debrisLife * (0.7 + Math.random() * 0.5);
      d.p.set(sv.bottom.x + (Math.random() - 0.5) * 1.6, sv.top + 0.5 + Math.random() * 2, sv.bottom.z + (Math.random() - 0.5) * 1.6);
      d.v.set((Math.random() - 0.5) * 6, 3 + Math.random() * 4, (Math.random() - 0.5) * 6);
      d.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      d.w.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
      if (++n >= TUNING.build.debrisCount) break;
    }
    this.debrisActive = true;
  }

  private updateDebris(dt: number) {
    if (!this.debrisActive) return;
    let k = 0;
    for (const d of this.debrisState) {
      if (d.life <= 0) continue;
      d.life -= dt;
      d.v.y += TUNING.physics.gravity * 0.6 * dt;
      d.p.addScaledVector(d.v, dt);
      d.r.x += d.w.x * dt; d.r.y += d.w.y * dt; d.r.z += d.w.z * dt;
      this.tmpQ.setFromEuler(d.r);
      const sc = Math.max(0.01, Math.min(1, d.life * 2));
      this.tmpM.compose(d.p, this.tmpQ, this.tmpS.set(sc, sc, sc));
      this.debris.setMatrixAt(k++, this.tmpM);
    }
    this.debris.count = k;
    this.debris.instanceMatrix.needsUpdate = true;
    if (k === 0) this.debrisActive = false;
  }
}

/** Gestrichelter Ring (rote Markierung „Figur steht im Weg“). */
function dashedRing(r0: number, r1: number, dashes: number): THREE.BufferGeometry {
  const p = new PartList();
  const step = (Math.PI * 2) / dashes;
  for (let i = 0; i < dashes; i++) {
    const g = new THREE.RingGeometry(r0, r1, 4, 1, i * step, step * 0.55);
    g.rotateX(-Math.PI / 2);
    p.add(g, '#ffffff');
  }
  const geo = p.merge();
  geo.deleteAttribute('color');
  return geo;
}
