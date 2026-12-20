import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';

interface Shot { mesh: THREE.Mesh; vel: THREE.Vector3; life: number; }

/** Gepoolte Leuchtspurgeschosse. */
export class Projectiles {
  private pool: Shot[] = [];
  private active: Shot[] = [];
  private geo = new THREE.BoxGeometry(0.12, 0.12, 2.4);
  private mat = new THREE.MeshBasicMaterial({ color: '#ffe08a' });
  private prev = new THREE.Vector3();
  private look = new THREE.Vector3();
  constructor(private scene: THREE.Scene) {}

  fire(origin: THREE.Vector3, dir: THREE.Vector3) {
    const s = this.pool.pop() ?? { mesh: new THREE.Mesh(this.geo, this.mat), vel: new THREE.Vector3(), life: 0 };
    s.mesh.position.copy(origin);
    s.mesh.lookAt(this.look.copy(origin).add(dir));
    s.vel.copy(dir).multiplyScalar(TUNING.turret.projectileSpeed);
    s.life = TUNING.turret.projectileLife;
    this.scene.add(s.mesh);
    this.active.push(s);
  }

  /** `hit(a,b)` prüft das Segment dieses Schritts; true = Geschoss verbraucht. */
  update(dt: number, hit: (a: THREE.Vector3, b: THREE.Vector3) => boolean) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const s = this.active[i];
      const a = this.prev.copy(s.mesh.position);
      s.vel.y -= TUNING.turret.projectileGravity * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.life -= dt;
      if (hit(a, s.mesh.position) || s.life <= 0) {
        this.scene.remove(s.mesh);
        this.active.splice(i, 1);
        this.pool.push(s);
      }
    }
  }
  get count() { return this.active.length; }
}
