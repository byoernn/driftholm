/**
 * M5 – Reisen, Etappe 3 (Touch): TT3 Fahrthebel-Knopf (R49) und TT5 Screenshots Mission 3 auf 640×360, Pixel 7 quer (863×360) und
 * 844×390 – Hebel in Fuß/Turm/Gleiter, Bounding-Box gegen Weiche, Zeitschalter, Pause, Medaillon, Gürtel (eingeklappt/aufgeklappt),
 * Tipp schaltet die Stufe und fängt die Berührung ab; Screenshots `tests/e2e/screenshots/m5-m3-*` (Fahrthebel, Welle im Pass, Tor, Sieg).
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, st, adv, advQ, call, advUntil, log, finishWave, m2Won, enterTurret, launch, visibleRects, overlaps } from './m3-qa-helpers';

const CI = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI;
const phoneDev = devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } };
const { defaultBrowserType: _dbt, ...phone } = phoneDev as typeof phoneDev & { defaultBrowserType?: string };
void _dbt;
const M3 = TUNING.missions.m3, DV = TUNING.travel.drive;

async function tapEl(page: Page, sel: string) {
  const b = (await page.locator(sel).boundingBox())!;
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await adv(page, 2);
}
/** R49: Hebel ≥ 40 px, ≥ gapPx zur Weiche, keine Überlappung mit den übrigen Bedienelementen */
async function checkLever(page: Page, label: string) {
  const lever = (await visibleRects(page, ['#drive']))[0];
  expect(lever, `${label}: Hebel sichtbar`).toBeTruthy();
  expect(lever.width).toBeGreaterThanOrEqual(40);
  expect(lever.height).toBeGreaterThanOrEqual(40);
  const others = await visibleRects(page, ['.tbtn', '.time-switch', '#belt', '#heart-medal', '#prio .pc', '#markers > *']);
  for (const o of others) expect(overlaps(lever, o), `${label}: Hebel überlappt ${o.name}`).toBe(false);
  const prio = await visibleRects(page, ['#prio .pc']);
  for (const p of prio) {
    const gx = Math.max(p.x - (lever.x + lever.width), lever.x - (p.x + p.width));
    const gy = Math.max(p.y - (lever.y + lever.height), lever.y - (p.y + p.height));
    expect(Math.max(gx, gy), `${label}: Abstand zur Weiche ${p.name}`).toBeGreaterThanOrEqual(DV.gapPx - 0.5);
  }
  return lever;
}

test.describe('M5 Reisen – Etappe 3: Mission 3 (Touch)', () => {
  test.use(phone);
  for (const vp of [{ width: 640, height: 360 }, null, { width: 844, height: 390 }] as const) {
    const label = vp ? `${vp.width}x${vp.height}` : 'pixel7';
    test(`TT3/TT5 ${label}: Fahrthebel-Knopf (Fuß, Turm, Gleiter), Bounding-Box, Tipp schaltet; Screenshots Welle, Tor, Sieg (R49, R55)`, async ({ page }) => {
      test.skip(CI && !!vp && vp.width === 844, 'lange Simulation (CI: zwei Größen genügen)');
      test.setTimeout(300_000);
      if (vp) await page.setViewportSize(vp);
      const errors = await boot(page);
      await expect(page.locator('#touch')).toHaveClass(/active/);
      await m2Won(page);
      // vor Mission 3: kein Hebel
      expect((await visibleRects(page, ['#drive'])).length).toBe(0);
      expect(await call(page, 'travelTo', 'E')).toBe('');
      await adv(page, 30);
      // Fuß
      const lever = await checkLever(page, `${label} Fuß`);
      log(`TT3 ${label} Hebel`, lever);
      // Tipp schaltet Fahrt → Volle Fahrt, Figur bewegt sich nicht (Tipp fängt die Berührung ab)
      const p0 = (await st(page)).player;
      await tapEl(page, '#drive');
      let s = await st(page);
      expect(s.voyage.drive).toBe('full');
      expect(s.hud.toast).toBe(`Fahrthebel: ${DV.names.full}`);
      expect(Math.hypot(s.player.vx, s.player.vz)).toBeLessThan(0.5);
      void p0;
      await page.screenshot({ path: `${SHOTS}/m5-m3-hebel-touch-${label}.png` });
      // Gürtel aufgeklappt (Kniff-Stufen: Platz 3 und 4)
      await call(page, 'learnKniff', 'beltSlot', 2);
      await call(page, 'completeKniff', 'beltSlot', 2);
      await adv(page, 10);
      await checkLever(page, `${label} Gürtel 4 Plätze`);
      // Welle im Pass: Turm und Gleiter (Hebel gedimmt 80 %)
      expect(await advUntil(page, "s.mission.phase === 'attack'", 60 * 90, 10)).toBeGreaterThanOrEqual(0);
      await adv(page, 90);
      await checkLever(page, `${label} Welle`);
      await page.screenshot({ path: `${SHOTS}/m5-m3-welle-touch-${label}.png` });
      // Zeitlupe: Weiche aufgeklappt, Antriebs-Zeile
      await call(page, 'setTimeScale', 'slow');
      await adv(page, 30);
      s = await st(page);
      const line = await page.locator('#prio .pdrive').evaluate((el) => el.textContent ?? '');
      log(`TT3 ${label} Zeitlupe-Zeile`, { line, step: s.timeScale.step });
      expect(line).toMatch(/^Antrieb: \d+ % · \d+,\d m\/s · Tor in \d+:\d\d · Wache (\d+|wächst in \d+:\d\d)$/);
      await checkLever(page, `${label} Zeitlupe`);
      await page.screenshot({ path: `${SHOTS}/m5-m3-zeitlupe-touch-${label}.png` });
      await call(page, 'setTimeScale', 'normal');
      await adv(page, 10);
      await enterTurret(page, 0);
      await checkLever(page, `${label} Turm`);
      // CSS-Übergang 0,2 s Echtzeit – auf langsamen CI-Runnern darauf warten
      await expect.poll(async () => Math.round(Number(await page.locator('#drive').evaluate((el) => getComputedStyle(el).opacity)) * 100) / 100, { timeout: 5_000 }).toBe(0.8);
      await tapEl(page, '#drive');
      expect((await st(page)).voyage.drive).toBe('drift');
      expect((await st(page)).mode).toBe('turret');
      await call(page, 'teleport', 0, 4, 5);
      await adv(page, 30);
      s = await st(page);
      if (s.mode === 'turret') { await tapEl(page, '.tbtn-interact'); await adv(page, 20); }
      if ((await st(page)).glider.state === 'docked') {
        await launch(page);
        await checkLever(page, `${label} Gleiter`);
        await tapEl(page, '#drive');
        expect((await st(page)).voyage.drive).toBe('cruise');
        expect(await call(page, 'gliderHome')).toBe(true);
        await advUntil(page, "s.mode === 'foot' && s.glider.state === 'docked'", 60 * 90, 10);
      }
      // bis zum Tor (Wellen per Debug beenden), Screenshot Tor
      await call(page, 'setDrive', 'full');
      for (let i = 0; i < 40; i++) {
        s = await st(page);
        if (s.voyage.trip?.gate === 1) break;
        if (s.mission.phase === 'attack') await finishWave(page);
        await call(page, 'setEnergy', s.energy.capacity);
        await call(page, 'setHeartHp', s.heart.max);
        await advQ(page, 60 * 5);
      }
      expect((await call(page, 'passageState')).gate).toBe(1);
      // eine beim Tor laufende Welle wird zu Ende gekämpft, dann beginnt die Torwelle
      for (let i = 0; i < 20 && !((await st(page)).mission.phase === 'attack' && (await st(page)).mission.wavesDone === M3.list.length); i++) {
        if ((await st(page)).mission.phase === 'attack') await finishWave(page);
        await call(page, 'setHeartHp', 1e9);
        await advQ(page, 60 * 2);
      }
      await page.evaluate(() => { const d = (window as any).__driftholm; for (let k = 0; k < 9; k++) { d.setHeartHp(1e9); d.advanceQuiet(10, 1 / 60); } }); // eslint-disable-line @typescript-eslint/no-explicit-any
      await checkLever(page, `${label} Tor`);
      s = await st(page);
      log(`TT5 ${label} Tor`, { wave: s.hud.waveText, dist: (await call(page, 'passageState')).dist });
      await page.screenshot({ path: `${SHOTS}/m5-m3-tor-touch-${label}.png` });
      expect(s.hud.waveText).toMatch(/^Torwelle/);
      await page.evaluate(() => { const d = (window as any).__driftholm; for (let k = 0; k < 600 && d.state().mission.phase === 'attack'; k++) { d.setHeartHp(1e9); d.killAllEnemies(); d.advanceQuiet(10, 1 / 60); } }); // eslint-disable-line @typescript-eslint/no-explicit-any
      expect(await advUntil(page, "s.mission.phase === 'won'", 60 * 120, 10)).toBeGreaterThanOrEqual(0);
      await adv(page, 30);
      s = await st(page);
      expect(s.hud.panelButtons[0]).toBe('Zur Himmelskarte');
      // Sieg-Tafel: Hebel ausgeblendet
      expect((await visibleRects(page, ['#drive'])).length).toBe(0);
      await page.screenshot({ path: `${SHOTS}/m5-m3-sieg-touch-${label}.png` });
      expect(errors.filter((e: S) => !String(e).includes('favicon'))).toEqual([]);
    });
  }
});
