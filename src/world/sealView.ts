import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { SEAL_IDS, sealSpot, type SealData, type SealId } from '../systems/seals';
import { PartList } from './buildingModels';
import { artHooks } from '../art/hooks';

/**
 * M9 9.2 / 12.2 Siegelringe (Mission 9), Korrekturrunde 4c: alte Steinruine statt glattem Ring. Je Siegel ein Kranz aus behauenen
 * Steinsegmenten mit Fugen (eins abgesackt, eins angeschlagen), Moos und Asche auf den Oberseiten, die Glut glimmt nur in den Fugen.
 * Der Ring liegt waagrecht in der Ebene der Durchflug-Prüfung (Logikebene = Bildebene). Darunter ein schwebender Siegelfelsen mit zwei
 * Pfeilern, einer abgebrochen (Bruchstück liegt auf dem Felsen). Offen glimmen die Fugen warm, geschlossen sind sie kalt-grau; kurzes
 * Aufleuchten: geschlossen (weiß-kalt), Wächter im Ring bzw. falsch herum (rot-kalt) – mit „Blitze dämpfen“ gedämpft und ohne Weiß.
 * Einfacher Stil: PartList (flach schattiert); neuer Stil (`?art=neu`): Bausatz mit Atlas-Texturen (art/sealArt.ts). Keine Allokation je Bild.
 */
const tmp = { x: 0, y: 0, z: 0 };
const WARM = new THREE.Color('#ff8a2c'), COLD = new THREE.Color('#8e9aa8'), FLASH_OK = new THREE.Color('#e8f6ff'), FLASH_BAD = new THREE.Color('#ff5a5a');

/** Lage eines Steinsegments (lokal, Ring in der xz-Ebene, Mitte 0) */
export interface SealStone { a: number; len: number; y: number; tilt: number; roll: number; chip: boolean; top: 'moss' | 'ash' | null }
/** Ruinen-Anordnung je Siegel (deterministisch aus dem Index) */
export function sealRuin(i: number): { stones: SealStone[]; joints: number[]; broken: number } {
  const S = TUNING.render.ember.seal, R = TUNING.missions.m9.ringR, n = S.segments;
  let r = 0x9e3779b1 ^ (i * 0x85ebca6b);
  const rnd = () => { r = Math.imul(r ^ (r >>> 15), 0x2c1b3c6d) >>> 0; r = (r + 0x6d2b79f5) >>> 0; return (r >>> 8) / 16777216; };
  const step = (Math.PI * 2) / n, rm = R + S.d / 2;
  const sagAt = (i * 5 + 3) % n, chipAt = (i * 7 + 8) % n;
  const stones: SealStone[] = [], joints: number[] = [];
  for (let k = 0; k < n; k++) {
    const a = k * step + i * 0.4;
    const sag = k === sagAt;
    const top = rnd() < 0.35 ? 'moss' : rnd() < 0.4 ? 'ash' : null;
    stones.push({ a, len: step * rm - S.joint, y: sag ? -S.sag : (rnd() - 0.5) * 0.1, tilt: sag ? 0.14 : (rnd() - 0.5) * 0.05, roll: (rnd() - 0.5) * 0.06, chip: k === chipAt, top });
    joints.push(a + step / 2);
  }
  return { stones, joints, broken: i % 2 };
}

function simpleGeo(i: number): { stone: THREE.BufferGeometry; glow: THREE.BufferGeometry } {
  const S = TUNING.render.ember.seal, R = TUNING.missions.m9.ringR, rm = R + S.d / 2;
  const { stones, joints, broken } = sealRuin(i);
  const p = new PartList(), g = new PartList();
  const STONE = ['#a39a9c', '#938a8e', '#ada3a2'], MOSS = '#71834a', ASH = '#b5afa8', ROCK = '#6e5f5a';
  stones.forEach((s, k) => {
    const len = s.chip ? s.len * 0.7 : s.len;
    const x = Math.cos(s.a) * rm, z = Math.sin(s.a) * rm;
    // Segment tangential: lange Seite quer zum Radius
    p.add(new THREE.BoxGeometry(len, S.h, S.d), STONE[k % 3], [x, s.y, z], [s.roll, -s.a + Math.PI / 2, s.tilt]);
    if (s.chip) p.add(new THREE.BoxGeometry(s.len * 0.25, S.h * 0.55, S.d * 0.8), STONE[(k + 1) % 3], [Math.cos(s.a + 0.12) * rm, s.y - S.h * 0.2, Math.sin(s.a + 0.12) * rm], [0.2, -s.a + Math.PI / 2, -0.3]);
    if (s.top) p.add(new THREE.BoxGeometry(len * 0.55, 0.06, S.d * 0.6), s.top === 'moss' ? MOSS : ASH, [x, s.y + S.h / 2 + 0.03, z], [0, -s.a + Math.PI / 2 + 0.2, 0]);
  });
  // Glut in den Fugen (schmale Leuchtkeile, etwas eingesenkt)
  for (const a of joints) g.add(new THREE.BoxGeometry(S.joint * 0.9, S.h * 0.72, S.d * 0.86), '#ffffff', [Math.cos(a) * rm, -0.04, Math.sin(a) * rm], [0, -a + Math.PI / 2, 0]);
  // Siegelfelsen und Pfeiler (einer abgebrochen, Bruchstück auf dem Felsen)
  p.add(new THREE.DodecahedronGeometry(1, 0), ROCK, [0, -10, 0], [0.3, i, 0.2], [5.5, 3.2, 4.6]);
  for (const sd of [-1, 1]) {
    const isBroken = (sd > 0 ? 1 : 0) === broken;
    const h = isBroken ? 4.2 : 8.6;
    p.add(new THREE.CylinderGeometry(0.55, 0.85, h, 6), STONE[1], [sd * (rm + 0.4), -8.4 + h / 2, 0], [0, 0, sd * 0.06]);
    if (isBroken) {
      p.add(new THREE.CylinderGeometry(0.5, 0.55, 0.7, 6), STONE[2], [sd * (rm + 0.4) + 0.1, -8.4 + h + 0.2, 0.1], [0.4, 0, sd * 0.5]);
      p.add(new THREE.CylinderGeometry(0.5, 0.55, 2.4, 6), STONE[0], [sd * (rm - 1.6), -7.4, 1.4], [Math.PI / 2 - 0.15, 0.6, 0]);
    } else p.add(new THREE.BoxGeometry(1.3, 0.35, 1.3), STONE[2], [sd * (rm + 0.4), -8.4 + h + 0.12, 0]);
  }
  return { stone: p.merge(), glow: g.merge() };
}

export class SealView {
  readonly group = new THREE.Group();
  private rings: THREE.Group[] = [];
  private glowMats: THREE.MeshStandardMaterial[] = [];
  private flashT = [-1e9, -1e9, -1e9];
  private flashKind: ('closed' | 'blocked' | 'wrong')[] = ['closed', 'closed', 'closed'];
  private c = new THREE.Color();
  /** Barrierefreiheit (Blitze dämpfen): Aufleuchten gekappt, kein weißer Blitz */
  calmFlash = false;

  constructor() {
    this.group.name = 'ember:seals';
    const art = artHooks.seal?.();
    const simple = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
    SEAL_IDS.forEach((id, i) => {
      const g = new THREE.Group();
      g.name = `ember:seal ${id}`;
      const sg = simpleGeo(i);
      const body = new THREE.Mesh(art ? art.stone(i) : sg.stone, art ? art.material : simple);
      body.castShadow = true; body.receiveShadow = true;
      g.add(body);
      const gm = new THREE.MeshStandardMaterial({ color: '#ffb066', emissive: '#ff7a1c', emissiveIntensity: 1.4, roughness: 0.6 });
      this.glowMats.push(gm);
      g.add(new THREE.Mesh(sg.glow, gm));
      g.visible = false;
      this.rings.push(g);
      this.group.add(g);
    });
  }

  /** Aufleuchten (geschlossen, gesperrt, falsch herum) */
  flash(id: SealId, kind: 'closed' | 'blocked' | 'wrong', t: number) {
    const i = SEAL_IDS.indexOf(id);
    if (i < 0) return;
    this.flashT[i] = t; this.flashKind[i] = kind;
  }

  /**
   * Je Bild: show = Insel liegt am Siegelriff; d = Siegel (null = keine laufende Mission 9), allCold = Mission 9 gewonnen (alle Ringe
   * kalt), base = Herzstein-Fuß, t = Spielzeit
   */
  update(show: boolean, d: SealData | null, base: number, t: number, allCold = false) {
    this.group.visible = show;
    if (!show) return;
    const S = TUNING.render.ember.seal;
    for (let i = 0; i < this.rings.length; i++) {
      const g = this.rings[i];
      sealSpot(i, tmp);
      g.position.set(tmp.x, base + tmp.y, tmp.z);
      g.visible = true;
      const closed = allCold || (!!d && d[SEAL_IDS[i]]);
      const m = this.glowMats[i];
      const ft = t - this.flashT[i];
      if (ft >= 0 && ft < S.flashTime) {
        const k = 1 - ft / S.flashTime;
        const to = this.calmFlash ? (closed ? COLD : WARM) : this.flashKind[i] === 'closed' ? FLASH_OK : FLASH_BAD;
        this.c.copy(closed ? COLD : WARM).lerp(to, this.calmFlash ? 0 : k);
        m.color.copy(this.c); m.emissive.copy(this.c);
        m.emissiveIntensity = (closed ? 0.3 : S.glow) + k * (this.calmFlash ? S.calmBoost : S.flashBoost);
      } else if (closed) {
        m.color.copy(COLD); m.emissive.setRGB(0.05, 0.06, 0.08); m.emissiveIntensity = 1;
      } else {
        m.color.copy(WARM); m.emissive.copy(WARM); m.emissiveIntensity = S.glow + (this.calmFlash ? 0.3 * S.pulse : S.pulse) * Math.sin(t * 2.2 + i);
      }
    }
  }
}
