/** Minimales DOM-HUD: Fadenkreuz, Kontext-Tasten, Treibstoff, Hitze, Punkte. */
export class Hud {
  private root = document.getElementById('hud')!;
  private hint = document.getElementById('hint')!;
  private fuel = document.getElementById('fuel')!;
  private fuelFill = document.getElementById('fuel-fill')!;
  private heat = document.getElementById('heat')!;
  private heatFill = document.getElementById('heat-fill')!;
  private crosshair = document.getElementById('crosshair')!;
  private barrelMark = document.getElementById('barrel-mark')!;
  private score = document.getElementById('score')!;
  private hitmark = document.getElementById('hitmark')!;
  private backend = document.getElementById('backend')!;
  private lastHint = '';
  private hitTimer = 0;

  setBackend(name: string) { this.backend.textContent = name; }

  setHint(html: string) {
    if (html !== this.lastHint) { this.hint.innerHTML = html; this.lastHint = html; }
  }

  update(dt: number, s: { mode: 'foot' | 'turret'; fuel: number; heat: number; overheated: boolean; score: number; barrel?: { x: number; y: number } | null; gamepad: boolean }) {
    this.root.dataset.mode = s.mode;
    this.fuel.style.opacity = s.mode === 'foot' && s.fuel < 0.999 ? '1' : '0';
    this.fuelFill.style.transform = `scaleY(${s.fuel})`;
    this.heat.style.opacity = s.mode === 'turret' ? '1' : '0';
    this.heatFill.style.transform = `scaleX(${s.heat})`;
    this.heat.classList.toggle('over', s.overheated);
    this.crosshair.style.opacity = s.mode === 'turret' ? '1' : '0';
    if (s.barrel && s.mode === 'turret') {
      this.barrelMark.style.opacity = '1';
      this.barrelMark.style.transform = `translate(${s.barrel.x}px, ${s.barrel.y}px)`;
    } else this.barrelMark.style.opacity = '0';
    this.score.textContent = String(s.score);
    this.hitTimer = Math.max(0, this.hitTimer - dt);
    this.hitmark.style.opacity = this.hitTimer > 0 ? String(this.hitTimer / 0.25) : '0';
  }

  showHit() { this.hitTimer = 0.25; }
}
