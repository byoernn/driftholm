/**
 * QA M4 – Touch (Hauptgerät des PO: Smartphone quer). Pixel 7 quer (863×360), 640×360, 844×390.
 * Schwerpunkt Nachbesserung L1 (Touch-Gürtel eingeklappt/kompakt, Lasche „+4“) und G16/G17 mit **Abstand ≥ 4 px** (Bounding-Box)
 * statt nur „keine Überlappung“: Gürtel-Felder und Lasche gegen alle sichtbaren HUD- und Bedienelemente, in Ruhe, aufgeklappt,
 * Zeitlupe (Weiche aufgeklappt), Vorwarnung/Angriff (kompakt) mit Randmarkern. Dazu Deckkraft-Verlauf, Echtzeit der Lasche,
 * Tippziele ≥ 40 px, Toast-Lage und Touch-Texte (B1-Hinweise ohne Tastenname).
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, boot, st, adv, call, log, nearSocket } from './m3-qa-helpers';

const SHOTS = 'tests/e2e/screenshots'; // Auswahl verkleinert in docs/qa/m4-shots
const B = TUNING.belt;
const phoneDev = devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } };
const { defaultBrowserType: _dbt, ...phone } = phoneDev as typeof phoneDev & { defaultBrowserType?: string };
void _dbt;
const CI = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI;

/** Elemente, gegen die Gürtel-Felder und Lasche Abstand halten müssen (G16: Pause, Zeitschalter, Weiche, Energieleiste inkl.
 *  Wellenzeile und Kerben, Medaillon, Trefferbox, Kontextknopf, ⚙, Toast, Feuer/Sprung/Zoom/Turm). */
const OTHERS = ['#touch .tbtn', '.time-switch', '#prio .pc', '#prio .plist', '#prio .peta', '#heart-medal', '#energy-barwrap', '#energy-notches > *', '#energy-text', '#energy-net',
  '#wind-pennant', '#wave-line', '#time-display', '#score-box', '#toast', '#hint', '#markers > *', '.stick-base.visible'];
const MINE = ['#belt .slot', '#belt .belt-tab'];

type Box = { name: string; x: number; y: number; w: number; h: number };
/** sichtbare Felder des Gürtels + Lasche und alle anderen Elemente; kleinster Abstand je Paar */
async function gaps(page: Page) {
  return page.evaluate(([mine, others]) => {
    const vis = (el: Element) => {
      for (let p: Element | null = el; p; p = p.parentElement) {
        const c = getComputedStyle(p as HTMLElement);
        if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.05) return false;
      }
      return true;
    };
    const name = (el: Element, sel: string) => {
      const h = el as HTMLElement;
      return (h.id ? '#' + h.id : sel) + (typeof h.className === 'string' && h.className ? '.' + h.className.trim().split(/\s+/).join('.') : '') + ((h.textContent ?? '').trim() ? '「' + (h.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 14) + '」' : '');
    };
    const collect = (sels: string[]) => {
      const out: Box[] = [];
      const seen = new Set<Element>();
      for (const sel of sels) document.querySelectorAll(sel).forEach((el) => {
        if (seen.has(el) || !vis(el)) return;
        if (el.id === 'toast' && (!(el.textContent ?? '').trim() || !el.classList.contains('show'))) return;
        if (el.id === 'hint' && !(el.textContent ?? '').trim()) return;
        seen.add(el);
        const b = el.getBoundingClientRect();
        if (b.width < 1 || b.height < 1) return;
        out.push({ name: name(el, sel), x: b.x, y: b.y, w: b.width, h: b.height });
      });
      return out;
    };
    type Box = { name: string; x: number; y: number; w: number; h: number };
    const a = collect(mine), o = collect(others);
    const pairs: { a: string; b: string; d: number }[] = [];
    for (const p of a) for (const q of o) {
      const dx = Math.max(q.x - (p.x + p.w), p.x - (q.x + q.w), 0);
      const dy = Math.max(q.y - (p.y + p.h), p.y - (q.y + q.h), 0);
      pairs.push({ a: p.name, b: q.name, d: Math.hypot(dx, dy) });
    }
    pairs.sort((x, y) => x.d - y.d);
    const W = innerWidth, H = innerHeight;
    const outside = a.filter((p) => p.x < -0.5 || p.y < -0.5 || p.x + p.w > W + 0.5 || p.y + p.h > H + 0.5).map((p) => p.name);
    return { mine: a, others: o, closest: pairs.slice(0, 6), below4: pairs.filter((x) => x.d < 4).map((x) => `${x.a} ↔ ${x.b} (${x.d.toFixed(1)} px)`), outside };
  }, [MINE, OTHERS] as const);
}
/** Ziel-Deckkraft des Gürtels (hud.ts setzt style.opacity; CSS blendet in 0,4 s Echtzeit über) */
const beltOpacity = (page: Page) => page.evaluate(() => Number(document.getElementById('belt')!.style.opacity || '1'));
async function tapEl(page: Page, sel: string, nth = 0) {
  const b = (await page.locator(sel).nth(nth).boundingBox())!;
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await adv(page, 2);
}
const KINDS = ['windmill:crystal', 'generator:crystal', 'pylon:crystal', 'turret:crystal', 'hailTower:crystal', 'windmill:glut', 'generator:glut', 'pylon:glut'];
async function giveKinds(page: Page, n: number) {
  for (let i = 0; i < n; i++) { const [t, v] = KINDS[i].split(':'); await call(page, 'giveRelic', t, v, 1); }
}
async function ringOfEnemies(page: Page, r = 70) {
  const c = (await st(page)).camera.position;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    await call(page, 'spawnEnemy', i % 3 ? 'swarmer' : 'bomber', { x: c.x + Math.cos(a) * r, y: c.y + ((i % 3) - 1) * 25, z: c.z + Math.sin(a) * r });
  }
}

test.describe('QA M4 – Touch-Gürtel (L1) und Abstände (G16/G17)', () => {
  test.use(phone);
  for (const vp of [{ width: 640, height: 360 }, null, { width: 844, height: 390 }] as const) {
    const label = vp ? `${vp.width}x${vp.height}` : 'pixel7';
    const twoRow = !!vp && vp.width === 640;

    test(`QA4-T1 ${label}: Abstand ≥ 4 px Gürtel/Lasche ↔ HUD in Ruhe, aufgeklappt, Zeitlupe, Vorwarnung kompakt mit Markern; Tippziele ≥ 40 px`, async ({ page }) => {
      test.setTimeout(180_000);
      test.skip(CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
      if (vp) await page.setViewportSize(vp);
      const errors = await boot(page);
      await call(page, 'teleport', 0, 6, 6);
      await adv(page, 60);
      await giveKinds(page, 5);
      await call(page, 'completeKniff', 'beltSlot', 1);
      await adv(page, 4);
      await page.waitForTimeout(900); // Puls des neuen Platzes (CSS 0,6 s) abklingen lassen – vergrößert die Box kurzzeitig
      const report: Record<string, unknown> = {};
      const scene = async (name: string) => {
        const g = await gaps(page);
        report[name] = { closest: g.closest.slice(0, 3).map((x) => `${x.a} ↔ ${x.b} ${x.d.toFixed(1)}`), below4: g.below4, outside: g.outside };
        for (const m of g.mine) {
          // Tippfelder ≥ 40 × 40 (Lasche 40 × 44)
          expect(m.w, `${name}: ${m.name} Breite`).toBeGreaterThanOrEqual(39.5);
          expect(m.h, `${name}: ${m.name} Höhe`).toBeGreaterThanOrEqual(39.5);
        }
        await page.screenshot({ path: `${SHOTS}/m4qa-touch-${label}-${name}.png` });
        return g;
      };
      const all: string[] = [];
      let g = await scene('ruhe');
      all.push(...g.below4.map((x) => 'ruhe: ' + x));
      // Kontextknopf mit dem längsten Text („Turm besetzen“) daneben
      await nearSocket(page, 0);
      await expect(page.locator('.tbtn-interact')).toContainText('Turm besetzen');
      g = await scene('kontextknopf');
      all.push(...g.below4.map((x) => 'kontextknopf: ' + x));
      await call(page, 'teleport', 0, 6, 6);
      await adv(page, 60);
      let s = await st(page);
      expect(s.belt.view).toMatchObject({ folded: twoRow, tab: twoRow, compact: false });
      if (twoRow) {
        await expect(page.locator('.belt-tab')).toHaveText('+4');
        await tapEl(page, '.belt-tab');
        g = await scene('aufgeklappt');
        all.push(...g.below4.map((x) => 'aufgeklappt: ' + x));
        await expect(page.locator('.belt-tab')).toHaveText('▴');
        await adv(page, 250);
      }
      // Zeitlupe: Weiche aufgeklappt (Liste mit Prognose)
      expect(await call(page, 'setTimeScale', 'slow')).toBe(true);
      await adv(page, 30);
      if (twoRow) { await tapEl(page, '.belt-tab'); }
      g = await scene('zeitlupe');
      all.push(...g.below4.map((x) => 'zeitlupe: ' + x));
      await call(page, 'setTimeScale', 'normal', { instant: true });
      await adv(page, 260);
      // Vorwarnung: kompakt (Toast „Räuber im Anflug …“ sichtbar)
      await call(page, 'startWave', 2);
      await adv(page, 30);
      s = await st(page);
      expect(s.mission.phase).toBe('warning');
      expect(s.belt.view.compact).toBe(true);
      expect(await beltOpacity(page)).toBeCloseTo(B.combatOpacityTouch, 2);
      g = await scene('vorwarnung');
      all.push(...g.below4.map((x) => 'vorwarnung: ' + x));
      // Angriff mit Randmarkern
      await call(page, 'startWave', 5, { skipWarning: true });
      await call(page, 'setEnemyAI', false);
      await adv(page, 2);
      await ringOfEnemies(page);
      await adv(page, 40);
      g = await scene('angriff');
      all.push(...g.below4.map((x) => 'angriff: ' + x));
      if (twoRow) {
        await tapEl(page, '.belt-tab');
        g = await scene('angriff-aufgeklappt');
        all.push(...g.below4.map((x) => 'angriff-aufgeklappt: ' + x));
      }
      log(`QA4-T1 ${label}`, report);
      expect(errors).toEqual([]);
      expect(all, 'Abstand < 4 px (G16/G17)').toEqual([]);
    });

    test(`QA4-T2 ${label}: kompakt – Deckkraft 0,55, nach Berührung 2 s voll (Echtzeit, auch in Zeitlupe); Lasche 4 s Echtzeit, Berührung verlängert`, async ({ page }) => {
      test.setTimeout(120_000);
      if (vp) await page.setViewportSize(vp);
      const errors = await boot(page);
      await call(page, 'teleport', 0, 6, 6);
      await adv(page, 60);
      await giveKinds(page, 5);
      await adv(page, 4);
      // in Ruhe zu Fuß: volle Deckkraft (Touch dimmt nicht nach 4 s)
      await adv(page, 6 * 60);
      expect(await beltOpacity(page)).toBe(1);
      if (twoRow) {
        // Lasche in Zeitlupe: 4 s Echtzeit (nicht 4 s Simulationszeit)
        expect(await call(page, 'setTimeScale', 'slow')).toBe(true);
        await adv(page, 30);
        await tapEl(page, '.belt-tab');
        expect((await st(page)).belt.view.expanded).toBe(true);
        await adv(page, 3 * 60);
        // Berührung eines Feldes (ohne Auswahlwechsel: gewählter Platz) verlängert
        const b0 = (await page.locator('#belt .slot').nth(0).boundingBox())!;
        await page.touchscreen.tap(b0.x + b0.width / 2, b0.y + b0.height / 2);
        await adv(page, 2);
        // Tipp auf Platz öffnet die Bauansicht – schließen
        let s = await st(page);
        log(`QA4-T2 ${label} Tipp auf Platz 1`, { view: s.buildView.open, belt: s.belt.view });
        if (s.buildView.open) { await call(page, 'press', 'TouchCancel'); await adv(page, 1); await call(page, 'release', 'TouchCancel'); await adv(page, 40); }
        await call(page, 'setTimeScale', 'normal', { instant: true });
        await adv(page, 2);
        // Platz 5 (Reihe 2) wählen → eingeklappt zeigt Reihe 2
        await tapEl(page, '.belt-tab');
        await tapEl(page, '#belt .slot', 4);
        s = await st(page);
        if (s.buildView.open) { await call(page, 'press', 'TouchCancel'); await adv(page, 1); await call(page, 'release', 'TouchCancel'); await adv(page, 40); }
        await adv(page, 260);
        s = await st(page);
        log(`QA4-T2 ${label} Reihe 2`, { sel: s.belt.selected, view: s.belt.view, rects: s.belt.rects.filter((r: S) => r.w > 0).map((r: S) => r.slot) });
        expect(s.belt.selected).toBe(4);
        expect(s.belt.view.folded).toBe(true);
        expect(s.belt.rects.filter((r: S) => r.w > 0).map((r: S) => r.slot)).toEqual([4, 5, 6, 7]);
      }
      // Vorwarnung: kompakt 0,55; Berührung → 1 für 2 s Echtzeit, auch in Zeitlupe
      await call(page, 'startWave', 2);
      await adv(page, 30);
      expect(await beltOpacity(page)).toBeCloseTo(B.combatOpacityTouch, 2);
      expect(await call(page, 'setTimeScale', 'slow')).toBe(true);
      await adv(page, 10);
      const bb = (await page.locator('#belt').boundingBox())!;
      // Berührung ohne Spielaktion: auf den Rand des Gürtels (Innenabstand), dann Deckkraft voll
      await page.touchscreen.tap(bb.x + 2, bb.y + bb.height / 2);
      await adv(page, 2);
      const full = await beltOpacity(page);
      await adv(page, 60);
      const after1 = await beltOpacity(page);
      await adv(page, 70);
      const after2 = await beltOpacity(page);
      log(`QA4-T2 ${label} kompakt`, { full, after1, after2 });
      expect(full).toBe(1);
      expect(after1).toBe(1);
      expect(after2).toBeCloseTo(B.combatOpacityTouch, 2);
      expect(errors).toEqual([]);
    });
  }
});

async function collectToasts(page: Page, frames: number): Promise<string[]> {
  return page.evaluate((frames) => {
    const d = (window as any).__driftholm; // eslint-disable-line @typescript-eslint/no-explicit-any
    const out: string[] = [];
    for (let i = 0; i < frames; i++) {
      const t = d.state().hud.toast as string;
      if (t && out[out.length - 1] !== t) out.push(t);
      d.advanceQuiet(1, 1 / 60);
    }
    return out;
  }, frames);
}
function rafSample(page: Page) {
  return page.evaluate(() => new Promise<{ avg: number; p95: number; frames: number }>((res) => {
    const d = (window as any).__driftholm; // eslint-disable-line @typescript-eslint/no-explicit-any
    d.startLoop();
    const ts: number[] = [];
    const step = (t: number) => {
      ts.push(t);
      if (ts.length < 120) { requestAnimationFrame(step); return; }
      d.stopLoop();
      const dd = ts.slice(1).map((x, i) => x - ts[i]).slice(20);
      const x = [...dd].sort((a, b) => a - b);
      res({ avg: dd.reduce((a, b) => a + b, 0) / dd.length, p95: x[Math.floor(0.95 * x.length)], frames: dd.length });
    };
    requestAnimationFrame(step);
  }));
}

test.describe('QA M4 – Touch: Hinweise und Leistung', () => {
  test.use(phone);

  test('QA4-T3 Pixel 7: Sturmkante-Hinweis und „Überladung ermüdet“ ohne Tastenname mit Touch-Bedienung, je genau 1×; Toast nie über dem Gürtel', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    // Kuppel über dem Herz (Sockel mit Herz-Deckung suchen)
    for (const q of await call(page, 'sockets')) {
      await call(page, 'build', q.id, 'pylon', 'crystal', { instant: true, free: true });
      await adv(page, 2);
      if ((await st(page)).heart.shielded) break;
      await call(page, 'demolish', q.id, { instant: true });
    }
    await call(page, 'startMission', 'm2');
    await call(page, 'setEnergy', 500);
    await call(page, 'setPriority', 'shield');
    await adv(page, 60 * 5); // Missions-Toast ablaufen lassen
    await call(page, 'startWave', 1);
    await call(page, 'setEnemyAI', false);
    const all = await collectToasts(page, 60 * 44);
    log('QA4-T3 Toasts', all);
    const storm = all.filter((x) => x.startsWith('Bomber über der Insel'));
    const fat = all.filter((x) => x.startsWith('Überladung ermüdet'));
    expect(storm.length).toBe(1);
    expect(storm[0]).toContain('Schild antippen');
    expect(fat.length).toBe(1);
    expect(fat[0]).not.toMatch(/\[(V|View)\]/);
    // F7d: Touch nennt die Bedienung
    expect(fat[0]).toContain('Vorrang-Symbol oben links tippen');
    expect(all.some((x) => /\[[A-Z]\]/.test(x)), 'kein Tastenname auf Touch').toBe(false);
    expect(errors).toEqual([]);
  });

  for (const vp of [null, { width: 640, height: 360 }] as const) {
    const label = vp ? `${vp.width}x${vp.height}` : 'pixel7';
    test(`QA4-T4 ${label}: Leistung Mission 2 Welle 6 (24 Gegner, 2 Hageltürme), Partikel ≤ maxParticlesTouch, Gürtel kompakt`, async ({ page }) => {
      test.setTimeout(240_000);
      test.skip(CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
      if (vp) await page.setViewportSize(vp);
      const errors = await boot(page);
      const base = await rafSample(page);
      for (const [id, t, v] of [[0, 'turret', 'crystal'], [1, 'turret', 'crystal'], [2, 'turret', 'glut'], [3, 'pylon', 'glut'], [4, 'generator', 'crystal'], [5, 'generator', 'glut'], [6, 'hailTower', 'crystal'], [7, 'hailTower', 'glut']] as const) {
        await call(page, 'build', id, t, v, { instant: true, free: true });
      }
      await call(page, 'startMission', 'm2');
      await call(page, 'setEnergy', 400);
      await call(page, 'startWave', 6, { skipWarning: true });
      for (const id of [0, 1, 2]) await call(page, 'setTurretAuto', id, false);
      await call(page, 'advanceQuiet', 60 * 58);
      const r = await page.evaluate(() => {
        const d = (window as any).__driftholm; // eslint-disable-line @typescript-eslint/no-explicit-any
        const draw: number[] = [], quiet: number[] = [];
        let maxEnemies = 0, maxParticles = 0;
        for (let b = 0; b < 4; b++) {
          for (let i = 0; i < 60; i++) { const t0 = performance.now(); d.advance(1, 1 / 60); draw.push(performance.now() - t0); }
          for (let i = 0; i < 120; i++) { const t0 = performance.now(); d.advanceQuiet(1, 1 / 60); quiet.push(performance.now() - t0); }
          const s = d.state();
          maxEnemies = Math.max(maxEnemies, s.enemies.length); maxParticles = Math.max(maxParticles, s.combat.particles);
        }
        const avg = (a: number[]) => a.reduce((m, n) => m + n, 0) / a.length;
        const q = (a: number[], p: number) => { const x = [...a].sort((m, n) => m - n); return x[Math.floor(p * x.length)]; };
        return { draw: { avg: avg(draw), p95: q(draw, 0.95) }, quiet: { avg: avg(quiet), p95: q(quiet, 0.95) }, maxEnemies, maxParticles, wave: d.state().mission.wave, touch: document.body.classList.contains('touch-mode') };
      });
      const raf = await rafSample(page);
      const s = await st(page);
      log(`QA4-T4 ${label}`, { base, ...r, raf, beltView: s.belt.view });
      await page.screenshot({ path: `${SHOTS}/m4qa-touch-${label}-w6.png` });
      expect(r.touch).toBe(true);
      expect(r.maxEnemies).toBeLessThanOrEqual(TUNING.combat.maxEnemies);
      expect(r.maxParticles).toBeLessThanOrEqual(TUNING.combat.maxParticlesTouch);
      expect(r.quiet.avg).toBeLessThan(1.5);
      expect(s.belt.view.compact).toBe(true);
      expect(errors).toEqual([]);
    });
  }
});
