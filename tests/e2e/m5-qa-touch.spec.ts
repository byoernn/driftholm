/**
 * QA M5 – Touch (Hauptgerät des PO: Smartphone quer). 640×360, Pixel 7 quer (863×360), 844×390, echte Tipps (`page.touchscreen`).
 * Schwerpunkt: Fahrthebel-Knopf mit **Abstand ≥ 6 px** gegen alle sichtbaren HUD-/Bedienelemente (Gürtel inkl. Lasche „+4“ und
 * aufgeklappt, Weiche inkl. Liste in der Zeitlupe, Toasts, Randmarker, Wellenzeile) in Ruhe, Vorwarnung, Angriff, Zeitlupe, Turm,
 * Gleiter; Hebel neben der Tausch-Tafel (nach Mission 3); Karte mit echten Tipps (nicht erreichbarer Wegpunkt, ✕); Lesbarkeit der
 * Torwache auf Touch (F4).
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, boot, st, adv, advQ, call, advUntil, log, finishWave, m2Won, enterTurret, launch, visibleRects, overlaps } from './m3-qa-helpers';

const SHOTS = 'tests/e2e/screenshots'; // Auswahl verkleinert in docs/qa/m5-shots
const CI = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI;
const phoneDev = devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } };
const { defaultBrowserType: _dbt, ...phone } = phoneDev as typeof phoneDev & { defaultBrowserType?: string };
void _dbt;
const DV = TUNING.travel.drive;

/** Elemente, gegen die der Hebel Abstand halten muss */
const OTHERS = ['#touch .tbtn', '.time-switch', '#prio .pc', '#prio .plist', '#prio .peta', '#heart-medal', '#energy-barwrap', '#energy-text', '#energy-net',
  '#wind-pennant', '#wave-line', '#score-box', '#toast', '#hint', '#markers > *', '.stick-base.visible', '#belt .slot', '#belt .belt-tab', '#skymap', '#menu'];
async function leverGaps(page: Page) {
  return page.evaluate((others) => {
    const vis = (el: Element) => { for (let p: Element | null = el; p; p = p.parentElement) { const c = getComputedStyle(p as HTMLElement); if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.05) return false; } return true; };
    const lev = document.getElementById('drive');
    if (!lev || !vis(lev)) return { lever: null, closest: [] as { n: string; d: number }[] };
    const a = lev.getBoundingClientRect();
    const out: { n: string; d: number }[] = [];
    const seen = new Set<Element>();
    for (const sel of others) document.querySelectorAll(sel).forEach((el) => {
      if (seen.has(el) || el === lev || lev.contains(el) || el.contains(lev) || !vis(el)) return;
      seen.add(el);
      if (el.id === 'toast' && !el.classList.contains('show')) return;
      if (el.id === 'hint' && !(el.textContent ?? '').trim()) return;
      const b = el.getBoundingClientRect();
      if (b.width < 1 || b.height < 1) return;
      const dx = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width), 0), dy = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height), 0);
      const h = el as HTMLElement;
      out.push({ n: (h.id ? '#' + h.id : sel) + '「' + (h.textContent ?? '').trim().slice(0, 16) + '」', d: Math.hypot(dx, dy) });
    });
    out.sort((x, y) => x.d - y.d);
    return { lever: { x: a.x, y: a.y, w: a.width, h: a.height }, closest: out.slice(0, 3) };
  }, OTHERS);
}
async function tapEl(page: Page, sel: string) {
  const b = (await page.locator(sel).first().boundingBox())!;
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await adv(page, 2);
}
const KINDS = ['windmill:crystal', 'generator:crystal', 'pylon:crystal', 'turret:crystal', 'hailTower:crystal', 'windmill:glut', 'generator:glut', 'pylon:glut'];

test.describe('QA M5 – Touch', () => {
  test.use(phone);
  for (const vp of [{ width: 640, height: 360 }, null, { width: 844, height: 390 }] as const) {
    const label = vp ? `${vp.width}x${vp.height}` : 'pixel7';
    test(`QA5-T1 ${label}: Fahrthebel ≥ 40 px, Abstand ≥ 6 px zu allem (Gürtel 8 Plätze/Lasche, Toast, Weiche-Liste, Marker) in Ruhe, Vorwarnung, Angriff, Zeitlupe, Turm, Gleiter; Wellenzeile im Bild`, async ({ page }) => {
      test.skip(CI, 'lange Simulation');
      test.setTimeout(300_000);
      if (vp) await page.setViewportSize(vp);
      const errors = await boot(page);
      await m2Won(page);
      await call(page, 'learnKniff', 'beltSlot', 3);
      await call(page, 'completeKniff', 'beltSlot', 3);
      for (const k of KINDS) { const [t, v] = k.split(':'); await call(page, 'giveRelic', t, v, 1); }
      expect(await call(page, 'travelTo', 'E')).toBe('');
      await adv(page, 30);
      await page.waitForTimeout(900);
      const report: Record<string, S> = {};
      const bad: string[] = [];
      const scene = async (name: string, shot = false) => {
        const g = await leverGaps(page);
        report[name] = { lever: g.lever, closest: g.closest.map((c) => `${c.n} ${c.d.toFixed(1)}`) };
        expect(g.lever, `${name}: Hebel sichtbar`).toBeTruthy();
        expect(g.lever!.w).toBeGreaterThanOrEqual(40);
        expect(g.lever!.h).toBeGreaterThanOrEqual(40);
        for (const c of g.closest) if (c.d < DV.gapPx - 0.5) bad.push(`${name}: ${c.n} ${c.d.toFixed(1)} px`);
        // Wellenzeile ganz im Bild und frei vom Medaillon
        const wl = await visibleRects(page, ['#wave-line']), md = await visibleRects(page, ['#heart-medal']);
        if (wl[0] && md[0]) {
          expect(wl[0].x).toBeGreaterThanOrEqual(0);
          expect(wl[0].x + wl[0].width).toBeLessThanOrEqual(page.viewportSize()!.width);
          expect(overlaps(wl[0], md[0]), `${name}: Wellenzeile ↔ Medaillon`).toBe(false);
        }
        if (shot) await page.screenshot({ path: `${SHOTS}/m5qa-touch-${label}-${name}.png` });
      };
      await scene('ruhe-toast', true);
      if (await page.locator('#belt .belt-tab').isVisible()) {
        await tapEl(page, '#belt .belt-tab');
        await scene('guertel-auf');
        await adv(page, 260);
      }
      await advUntil(page, "s.mission.phase === 'warning'", 60 * 60, 10);
      await adv(page, 2);
      await scene('vorwarnung');
      await advUntil(page, "s.mission.phase === 'attack'", 60 * 30, 10);
      await adv(page, 120);
      await scene('angriff', true);
      await call(page, 'setTimeScale', 'slow');
      await adv(page, 30);
      await scene('zeitlupe', true);
      if (await page.locator('#belt .belt-tab').isVisible()) { await tapEl(page, '#belt .belt-tab'); await scene('zeitlupe-guertel-auf'); }
      await call(page, 'setTimeScale', 'normal', { instant: true });
      await adv(page, 10);
      await enterTurret(page, 0);
      await page.waitForTimeout(300);
      await scene('turm');
      await tapEl(page, '.tbtn-interact');
      await adv(page, 30);
      await call(page, 'teleport', 0, 4, 5);
      await adv(page, 30);
      if ((await st(page)).glider.state === 'docked') { await launch(page); await scene('gleiter'); }
      // lange Wellenzeile (vierstellige Strecke, Torwache 24) passt neben das Medaillon
      await call(page, 'gliderHome');
      await advUntil(page, "s.mode === 'foot'", 60 * 60, 10);
      for (let i = 0; i < 40 && (await st(page)).mission.phase !== 'calm'; i++) { await finishWave(page); await advQ(page, 60 * 2); }
      await call(page, 'setDrive', 'drift');
      log(`QA5-T1 ${label}`, report);
      expect(bad).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  for (const vp of [{ width: 640, height: 360 }, { width: 844, height: 390 }] as const) {
    const label = `${vp.width}x${vp.height}`;
    test(`QA5-T2 ${label}: Karte mit echten Tipps (nicht erreichbarer Wegpunkt, ✕); nach Mission 3: Hebel neben Tausch-Tafel, Kontextknopf „Handeln“`, async ({ page }) => {
      test.skip(CI && vp.width === 844, 'lange Simulation (CI: eine Größe genügt)');
      test.setTimeout(300_000);
      await page.setViewportSize(vp);
      const errors = await boot(page);
      // M1 gewonnen → Karte über die Sieg-Tafel; Tipp auf D (nicht direkt erreichbar) → kein Knopf; ✕ schließt
      await call(page, 'startWave', 5, { skipWarning: true });
      await adv(page, 2);
      await finishWave(page);
      await adv(page, 2);
      expect(await call(page, 'victoryChoice', 'map')).toBe(true);
      await adv(page, 20);
      const c = await call(page, 'mapNodeCenter', 'D');
      await page.touchscreen.tap(c.x, c.y);
      await adv(page, 15);
      let ms = await call(page, 'mapState');
      log(`QA5-T2 ${label} D`, ms.info);
      expect(ms.selected).toBe('D');
      expect(ms.info.canGo).toBe(false);
      expect(ms.info.lines.join(' ') + ms.info.blocked).toContain('Nicht direkt erreichbar');
      const b = await call(page, 'mapNodeCenter', 'B');
      await page.touchscreen.tap(b.x, b.y);
      await adv(page, 15);
      ms = await call(page, 'mapState');
      expect(ms.info.canGo).toBe(true);
      await page.touchscreen.tap(ms.rects.close.x + ms.rects.close.w / 2, ms.rects.close.y + ms.rects.close.h / 2);
      await adv(page, 5);
      expect((await call(page, 'mapState')).open).toBe(false);
      // weiter bis nach Mission 3 (Hebel sichtbar), dann Händler C–D: Hebel ↔ Tafel
      await call(page, 'teleport', 0, 4, 5);
      await adv(page, 30);
      await call(page, 'travelTo', 'B', { instant: true });
      await call(page, 'travelTo', 'D', { instant: true });
      await adv(page, 2);
      await call(page, 'startWave', 6, { skipWarning: true });
      await adv(page, 2);
      await finishWave(page);
      await advQ(page, 60 * 8);
      await call(page, 'victoryChoice', 'continue');
      await call(page, 'teleport', 0, 4, 5);
      await adv(page, 30);
      expect(await call(page, 'travelTo', 'E')).toBe('');
      await call(page, 'setDrive', 'full');
      for (let i = 0; i < 80; i++) {
        const s = await st(page);
        if (s.mission.phase === 'won') break;
        if (s.mission.phase === 'attack') await call(page, 'killAllEnemies');
        await call(page, 'setEnergy', s.energy.capacity);
        await call(page, 'setHeartHp', 1e9);
        if (s.voyage.trip?.status === 'sailing') await call(page, 'advanceTrip', 10000);
        await advQ(page, 60 * 5);
      }
      await adv(page, 2);
      await call(page, 'victoryChoice', 'continue');
      await call(page, 'travelTo', 'D', { instant: true });
      await call(page, 'teleport', 0, 4, 5);
      await adv(page, 20);
      await call(page, 'giveRelic', 'turret', 'glut', 2);
      expect(await call(page, 'travelTo', 'C', { event: 'trader' })).toBe('');
      await call(page, 'advanceTrip', 10000);
      await advUntil(page, "s.voyage.trip && s.voyage.trip.status === 'event' && s.voyage.trip.event.phase === 'active'", 60 * 40, 10);
      const pl = (await st(page)).trader.plank;
      await call(page, 'teleport', pl.x * 0.93, pl.y + 1.2, pl.z * 0.93);
      await adv(page, 60);
      await page.waitForTimeout(300);
      await expect(page.locator('.tbtn-interact')).toContainText('Handeln');
      await tapEl(page, '.tbtn-interact');
      await adv(page, 5);
      await page.waitForTimeout(300);
      expect((await st(page)).trader.open).toBe(true);
      const lev = (await visibleRects(page, ['#drive']))[0];
      expect(lev).toBeTruthy();
      const rows = await visibleRects(page, ['#menu .row', '#menu', '.menu-row', '.tbtn-cancel']);
      for (const r of rows) expect(overlaps(lev, r), `Hebel ↔ ${r.name}`).toBe(false);
      await page.screenshot({ path: `${SHOTS}/m5qa-touch-${label}-haendler-hebel.png` });
      expect(errors).toEqual([]);
    });
  }

  for (const vp of [{ width: 640, height: 360 }, { width: 863, height: 360 }, { width: 844, height: 390 }] as const) {
    test(`QA5-T3 ${vp.width}x${vp.height} F4/F6/F7 (behoben): Touch „Wache 18“ statt „Tor 18“, Zeitlupe vor dem Wachsen „Wache wächst in m:ss“; Wellenzeile frei von Liste und Medaillon`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize(vp);
      const errors = await boot(page);
      await m2Won(page);
      expect(await call(page, 'travelTo', 'E')).toBe('');
      await advQ(page, 60 * 12);
      const wave = (await st(page)).hud.waveText;
      await call(page, 'setTimeScale', 'slow');
      await adv(page, 30);
      const line = await page.locator('#prio .pdrive').evaluate((el) => el.textContent ?? '');
      const wl = (await visibleRects(page, ['#wave-line']))[0];
      const list = (await visibleRects(page, ['#prio .plist']))[0];
      log(`QA5-T3 ${vp.width}x${vp.height}`, { wave, line, wl, list });
      await page.screenshot({ path: `${SHOTS}/m5qa-touch-${vp.width}x${vp.height}-torwache-zeitlupe.png` });
      expect(errors).toEqual([]);
      expect(line).not.toMatch(/Tor in .* · Tor \d+$/);
      expect(wave).toMatch(/· Wache 18$/);
      expect(line).toMatch(/· Wache wächst in \d:\d\d$/);
      expect(wl && list).toBeTruthy();
      expect(overlaps(wl, list)).toBe(false);
      // sichtbarer Text der Wellenzeile (nicht nur der Kasten) frei vom Medaillon und von der aufgeklappten Liste
      const text = await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById('wave-line')!); const b = r.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height, name: 'wave-text' }; });
      const medal = (await visibleRects(page, ['#heart-medal']))[0];
      log(`QA5-T3 ${vp.width}x${vp.height} Text`, { text, medal });
      expect(overlaps(text, medal)).toBe(false);
      expect(overlaps(text, list)).toBe(false);
    });
  }
});
