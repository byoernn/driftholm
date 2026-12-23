import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { SEAL_IDS, sealSpot, type SealData, type SealId } from '../systems/seals';

/**
 * M9 9.2 / 12.2 Siegelringe (Mission 9): je Siegel ein dicker Steinring mit eingelegten Messing-Rauten (Muster, keine Schrift), leicht
 * schräg in seiner Glutsäule, gehalten von zwei geborstenen Steinpfeilern auf einem schwebenden Siegelfelsen (Ruine, keine Figuren).
 * Offen glüht der Ring innen warm, geschlossen ist er kalt-grau. Kurzes Aufleuchten: geschlossen (weiß-kalt), Wächter im Ring
 * (rot-kalt), falsch herum (rot-kalt). Beide Stile teilen die Form; keine Allokation je Bild.
 */
const tmp = { x: 0, y: 0, z: 0 };
const WARM = new THREE.Color('#ff9a3c'), COLD = new THREE.Color('#9aa6b4'), FLASH_OK = new THREE.Color('#e8f6ff'), FLASH_BAD = new THREE.Color('#ff5a5a');

export class SealView {
  readonly group = new THREE.Group();
  private rings: THREE.Group[] = [];
  private glowMats: THREE.MeshStandardMaterial[] = [];
  private flashT = [-1e9, -1e9, -1e9];
  private flashKind: ('closed' | 'blocked' | 'wrong')[] = ['closed', 'closed', 'closed'];
  private c = new THREE.Color();

  constructor() {
    this.group.name = 'ember:seals';
    const M = TUNING.missions.m9, R = M.ringR;
    const stone = new THREE.MeshStandardMaterial({ color: '#5a5258', roughness: 0.95, flatShading: true });
    const rock = new THREE.MeshStandardMaterial({ color: '#463c3c', roughness: 1, flatShading: true });
    const brass = new THREE.MeshStandardMaterial({ color: '#c9a24a', roughness: 0.45, metalness: 0.7, flatShading: true });
    const ringGeo = new THREE.TorusGeometry(R + 0.55, 0.62, 6, 28);
    const innerGeo = new THREE.TorusGeometry(R - 0.02, 0.2, 5, 28);
    const runeGeo = new THREE.OctahedronGeometry(0.28, 0);
    runeGeo.scale(1, 0.55, 1);
    const pillarGeo = new THREE.CylinderGeometry(0.55, 0.85, 1, 6);
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    SEAL_IDS.forEach((id, i) => {
      const g = new THREE.Group();
      g.name = `ember:seal ${id}`;
      const ring = new THREE.Group();
      // leicht schräg (zeigt die Durchflug-Richtung: die Öffnung blickt nach oben)
      ring.rotation.set(Math.PI / 2 + 0.2, 0, 0.12 * (i - 1));
      ring.add(new THREE.Mesh(ringGeo, stone));
      const gm = new THREE.MeshStandardMaterial({ color: '#ffb066', emissive: '#ff7a1c', emissiveIntensity: 1.4, roughness: 0.4 });
      this.glowMats.push(gm);
      ring.add(new THREE.Mesh(innerGeo, gm));
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2, m = new THREE.Mesh(runeGeo, brass);
        m.position.set(Math.cos(a) * (R + 0.55), Math.sin(a) * (R + 0.55), 0.6);
        m.rotation.z = a;
        ring.add(m);
      }
      g.add(ring);
      // Siegelfelsen: schwebender Brocken 9 m unter dem Ring, zwei geborstene Pfeiler bis an den Ring
      const fr = new THREE.Mesh(rockGeo, rock);
      fr.scale.set(5.5, 3.2, 4.6); fr.position.set(0, -10, 0); fr.rotation.set(0.3, i, 0.2);
      g.add(fr);
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(pillarGeo, stone);
        const h = 7.5 + s * 0.8;
        p.scale.set(1, h, 1); p.position.set(s * (R + 0.9), -7.5 + h / 2, 0); p.rotation.z = s * 0.06;
        g.add(p);
      }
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

  /** Je Bild: show = Insel liegt am Siegelriff; d = Siegel (null = alle offen), base = Herzstein-Fuß, t = Spielzeit */
  update(show: boolean, d: SealData | null, base: number, t: number) {
    this.group.visible = show;
    if (!show) return;
    for (let i = 0; i < this.rings.length; i++) {
      const g = this.rings[i];
      sealSpot(i, tmp);
      g.position.set(tmp.x, base + tmp.y, tmp.z);
      g.visible = true;
      const closed = !!d && d[SEAL_IDS[i]];
      const m = this.glowMats[i];
      const ft = t - this.flashT[i];
      if (ft >= 0 && ft < 0.9) {
        const k = 1 - ft / 0.9;
        this.c.copy(closed ? COLD : WARM).lerp(this.flashKind[i] === 'closed' ? FLASH_OK : FLASH_BAD, k);
        m.color.copy(this.c); m.emissive.copy(this.c); m.emissiveIntensity = 1 + k * 1.5;
      } else if (closed) {
        m.color.copy(COLD); m.emissive.setRGB(0.05, 0.06, 0.08); m.emissiveIntensity = 1;
      } else {
        m.color.copy(WARM); m.emissive.copy(WARM); m.emissiveIntensity = 1.2 + 0.3 * Math.sin(t * 2.2 + i);
      }
    }
  }
}
