/**
 * M7 Stufe 3 – Nachtrag (docs/specs/M7-sturmguertel.md Kap. 26 Nachtrag): Ladungsbindung (Funke im Kampf hält Vorrang Wartung
 * chargeBind s fest, Umschalten abgewiesen mit Toast), Fernlicht der Laterne vom Funkenriff F (7.5), HUD-Warnzeilen mit dunkler
 * Kontur und Lederplatte vor hellem Himmel. Screenshots `tests/e2e/screenshots/m7-s3b-*`.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, st, adv, advUntil, call, log } from './m3-qa-helpers';
import { overlap, type R } from './m6-helpers';

const M4 = TUNING.missions.m4;
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };

/** HUD-Zeile überlappt keine anderen Bedienelemente */
async function noOverlap(page: Page, sel: string, label: string) {
  const boxes = await page.evaluate((sel) => {
    const box = (e: Element) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    const me = document.querySelector(sel)!;
    const others = ['#belt', '#energy', '#heart-medal', '#prio', '#touch .tb', '#touch button', '#wave-line', '#time-display', '#wind-pennant', '#gust-touch', '#score-box']
      .flatMap((q) => [...document.querySelectorAll(q)])
      .filter((e) => e !== me && !me.contains(e) && !e.contains(me))
      .filter((e) => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0 && r.width > 0 && r.height > 0; })
      .map((e) => ({ id: (e.id || e.className || e.tagName).toString().slice(0, 30), ...box(e) }));
    return { me: box(me), others };
  }, sel);
  for (const o of boxes.others) expect(overlap(boxes.me as R, o as R), `${label}: ${sel} überlappt ${o.id}`).toBe(false);
}

/** Warnzeile: Vorwarnung von Welle 1 (Wolkenmeer, heller Himmel); Ausschnitt um die Zeile als eigenes Bild */
async function warnLine(page: Page, label: string) {
  const errors = await boot(page);
  await call(page, 'setMissionPhase', 'warning', 25);
  await adv(page, 10);
  const s: S = await st(page);
  expect(s.mission.phase).toBe('warning');
  const look = await page.evaluate(() => {
    const e = document.querySelector('#wave-line')!, cs = getComputedStyle(e), r = e.getBoundingClientRect();
    return { cls: e.className, text: e.textContent, shadow: cs.textShadow, bg: cs.backgroundImage, opacity: cs.opacity, x: r.x, y: r.y, w: r.width, h: r.height };
  });
  expect(look.cls).toContain('warn');
  // dunkle Kontur (mehrere Schatten) und Platte; Deckkraft bleibt voll (Puls über die Farbe)
  expect(look.shadow.split('px').length).toBeGreaterThan(8);
  expect(look.bg).toContain('gradient');
  expect(Number(look.opacity)).toBe(1);
  await noOverlap(page, '#wave-line', `${label} Warnzeile`);
  const vw = page.viewportSize()!;
  const pad = 40, x = Math.max(0, look.x - pad), y = Math.max(0, look.y - pad);
  await page.screenshot({ path: `${SHOTS}/m7-s3b-warnzeile-${label}.png` });
  await page.screenshot({ path: `${SHOTS}/m7-s3b-warnzeile-nah-${label}.png`, clip: { x, y, width: Math.min(vw.width - x, look.w + pad * 2), height: Math.min(vw.height - y, look.h + pad * 2) } });
  // ungünstigster Fall: reine weiße Wolke hinter der Zeile (Leinwand ausgeblendet, weißer Grund)
  await page.evaluate(() => { document.querySelectorAll('canvas').forEach((c) => { (c as HTMLElement).style.visibility = 'hidden'; }); document.body.style.background = '#ffffff'; });
  await page.screenshot({ path: `${SHOTS}/m7-s3b-warnzeile-weiss-${label}.png`, clip: { x, y, width: Math.min(vw.width - x, look.w + pad * 2), height: Math.min(vw.height - y, look.h + pad * 2) } });
  await page.evaluate(() => { document.querySelectorAll('canvas').forEach((c) => { (c as HTMLElement).style.visibility = ''; }); document.body.style.background = ''; });
  log(`Warnzeile ${label}`, look);
  expect(errors).toEqual([]);
}

test.describe('M7 Stufe 3 Nachtrag – Desktop 1280×720', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('Ladungsbindung: Funke im Kampf hält Vorrang Wartung fest, Umschalten abgewiesen mit Toast, danach frei', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    await call(page, 'winMission', 'm3');
    expect(await call(page, 'travelTo', 'G', { instant: true })).toBe('');
    await adv(page, 2);
    let s: S = await st(page);
    expect(s.mission.id).toBe('m4');
    await call(page, 'setEnergy', 300);
    expect(await call(page, 'build', 2, 'lightningRod', 'glut', { instant: true, free: true })).toBeTruthy();
    await adv(page, 2);
    // Ruhe: Funke ohne Bindung
    expect(await call(page, 'setPriority', 'maintenance')).toBe(true);
    expect(await call(page, 'setCharges', 2, 1)).toBe(true);
    await advUntil(page, 's.mission.lantern.sparks >= 1', 120);
    s = await st(page);
    expect(s.rods.bind).toBe(0);
    expect(await call(page, 'setPriority', 'defense')).toBe(true);
    // Kampf: Funke ⇒ Bindung
    await call(page, 'setMissionPhase', 'warning', 60);
    await adv(page, 2);
    expect(await call(page, 'setPriority', 'maintenance')).toBe(true);
    expect(await call(page, 'setCharges', 2, 1)).toBe(true);
    await advUntil(page, 's.mission.lantern.sparks >= 2', 120);
    s = await st(page);
    expect(s.rods.bind).toBeGreaterThan(M4.chargeBind - 2);
    expect(await call(page, 'setPriority', 'defense')).toBe(false);
    await adv(page, 2);
    s = await st(page);
    expect(s.energy.priority).toBe('maintenance');
    expect(s.hud.toast).toContain('Ladungsbindung');
    await page.screenshot({ path: `${SHOTS}/m7-s3b-ladungsbindung-1280x720.png` });
    await adv(page, Math.ceil(M4.chargeBind * 60) + 10);
    s = await st(page);
    expect(s.rods.bind).toBe(0);
    expect(await call(page, 'setPriority', 'defense')).toBe(true);
    log('Ladungsbindung', { toast: s.hud.toast, sparks: s.mission.lantern.sparks });
    expect(errors).toEqual([]);
  });

  test('Energie-Hinweis (26.1 Nachtrag): Prognose unter Bedarf ab 3 Funken ⇒ Toast ohne Lösung; mehr Speicher ⇒ erlischt', async ({ page }) => {
    test.setTimeout(180_000);
    const H = M4.energyHint;
    const errors = await boot(page);
    await call(page, 'winMission', 'm3');
    expect(await call(page, 'travelTo', 'G', { instant: true })).toBe('');
    await adv(page, 2);
    let s: S = await st(page);
    expect(s.mission.id).toBe('m4');
    // vor dem Prüfzeitraum: kein Hinweis, auch bei knapper Bilanz
    expect(await call(page, 'setLantern', H.from - 1)).toBe(true);
    await adv(page, 10);
    s = await st(page);
    expect(s.mission.lantern.energyHint).toBe(false);
    const f0 = s.mission.lantern.forecast;
    expect(f0).toBeLessThan(H.need); // Startinsel: Kapazität + Erzeugung × horizon reicht nicht
    expect(await call(page, 'setLantern', H.from)).toBe(true);
    await advUntil(page, 's.mission.lantern.energyHint', 60);
    // Toast steht in der Warteschlange hinter der Ankunftsmeldung
    await advUntil(page, "(s.hud.toast || '').includes('Energie')", 60 * 12, 10);
    s = await st(page);
    expect(s.hud.toast).toContain('reicht die Energie absehbar nicht');
    // nennt das Problem, keine Lösung (kein Gebäudename)
    for (const w of ['Generator', 'Speicher', 'Mast', 'bau']) expect(s.hud.toast).not.toContain(w);
    await page.screenshot({ path: `${SHOTS}/m7-s3b-energiehinweis-1280x720.png` });
    // Reaktion: Generatoren bis die Prognose über need × (1 + hysteresis) steigt ⇒ Hinweis erlischt
    await call(page, 'setEnergy', 2000);
    for (const sock of [3, 4, 5, 6, 7, 8]) {
      s = await st(page);
      if (s.mission.lantern.forecast > H.need * (1 + H.hysteresis)) break;
      await call(page, 'build', sock, 'generator', 'crystal', { instant: true, free: true });
      await adv(page, 2);
    }
    await adv(page, 5);
    s = await st(page);
    expect(s.mission.lantern.forecast).toBeGreaterThan(H.need * (1 + H.hysteresis));
    expect(s.mission.lantern.energyHint).toBe(false);
    log('Energie-Hinweis', { f0, f1: s.mission.lantern.forecast, toast: s.hud.toast });
    expect(errors).toEqual([]);
  });

  test('Fernlicht (7.5): nach dem Sieg ist die Lichtsäule vom Funkenriff F aus zu sehen, an G die echte Säule', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    await call(page, 'winMission', 'm3');
    expect(await call(page, 'travelTo', 'G', { instant: true })).toBe('');
    await adv(page, 2);
    // vor dem Sieg: kein Fernlicht
    expect(await call(page, 'travelTo', 'F', { instant: true })).toBe('');
    await adv(page, 2);
    let s: S = await st(page);
    expect(s.lanternFar.visible).toBe(false);
    expect(await call(page, 'winMission', 'm4')).toBe(true);
    expect(await call(page, 'travelTo', 'F', { instant: true })).toBe('');
    await adv(page, 30);
    s = await st(page);
    expect(s.lanternFar.visible).toBe(true);
    const d = Math.hypot(s.lanternFar.x, s.lanternFar.z);
    expect(d).toBeGreaterThan(M4.lantern.far.minDist - 1);
    const pl = s.player;
    await call(page, 'setCameraYaw', Math.atan2(-(s.lanternFar.x - pl.x), -(s.lanternFar.z - pl.z)));
    await adv(page, 30);
    await page.screenshot({ path: `${SHOTS}/m7-s3b-fernlicht-1280x720.png` });
    // an G: echte Säule, Fernlicht aus
    expect(await call(page, 'travelTo', 'G', { instant: true })).toBe('');
    await adv(page, 30);
    s = await st(page);
    expect(s.lantern.visible).toBe(true);
    expect(s.lanternFar.visible).toBe(false);
    log('Fernlicht', { d, far: s.lanternFar });
    expect(errors).toEqual([]);
  });

  test('Warnzeile mit Kontur und Platte vor hellem Himmel', async ({ page }) => {
    test.setTimeout(120_000);
    await warnLine(page, '1280x720');
  });
});

test.describe('M7 Stufe 3 Nachtrag – Touch quer', () => {
  test.use(strip(devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } }));
  test('Warnzeile pixel7-quer', async ({ page }) => {
    test.setTimeout(120_000);
    await warnLine(page, 'pixel7-quer');
  });
});
