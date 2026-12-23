/**
 * M9 Stufe 2 – Aufnahmen (nur lokal mit M9_SHOTS=<Verzeichnis>; sonst übersprungen): Steigschlot offen/zu (nah), Schlotsäule über der
 * Insel, Steigstoß (Vorwarnung, Stoß) an einer Riffsäule, Mission 6 im Kampf (Wellenzeile, Bombe über der Glocke) – je Desktop und
 * Pixel 7 quer, ?art=neu und alt. Dazu Kapitel-Tafel auf Touch (Lage gegen den Gürtel, Befund Stufe 1).
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, adv, advUntil, boot, call, log, st } from './m3-qa-helpers';

const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DIR = ENV.M9_SHOTS && !ENV.CI ? ENV.M9_SHOTS : '';
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };
const V = TUNING.build.buildings.vent;
const rect = (page: Page, sel: string) => page.evaluate((s) => { const e = document.querySelector(s) as HTMLElement | null; if (!e || e.offsetParent === null) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);

for (const [device, use] of [['desktop', {}], ['pixel7', strip(devices['Pixel 7 landscape'] ?? devices['Pixel 7'])]] as const) {
  for (const art of ['neu', 'alt'] as const) {
    test.describe(`M9 Stufe 2 Aufnahmen ${device} ${art}`, () => {
      test.use({ ...(use as object), deviceScaleFactor: 1 });
      test(`Aufnahmen ${device} ${art}`, async ({ page }) => {
        test.skip(!DIR, 'nur mit M9_SHOTS=<Verzeichnis>');
        test.setTimeout(300_000);
        const shot = async (n: string) => { await page.waitForTimeout(300); await page.screenshot({ path: `${DIR}/${n}-${device}-${art}.png` }); };
        const errors = await boot(page, `?test&webgl&art=${art}`);
        // Kapitel-Tafel bei der ersten Abfahrt H → I (Lage gegen den Gürtel)
        expect(await call(page, 'winMission', 'm4')).toBe(true);
        expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
        expect(await call(page, 'winMission', 'm5')).toBe(true);
        await call(page, 'giveRelic', 'windmill', 'crystal', 3);
        expect(await call(page, 'openMap')).toBe(true);
        await call(page, 'mapSheet', 'ember');
        await call(page, 'mapTap', 'I');
        await adv(page, 20);
        expect(await call(page, 'mapConfirm')).toBe('');
        await advUntil(page, 's.ember.chapter.open', 30);
        await adv(page, 60);
        const ch = await rect(page, '#chapter'), belt = await rect(page, '#belt');
        log(`Kapitel-Tafel ${device} ${art}`, { chapter: ch, belt });
        if (ch && belt) expect(ch.y >= belt.y + belt.h || ch.y + ch.h <= belt.y || ch.x >= belt.x + belt.w || ch.x + ch.w <= belt.x).toBe(true);
        await shot('kapitel-tafel');
        // Mission 6 an J mit Schlot auf Sockel 6 (Windrad weicht)
        expect(await call(page, 'travelTo', 'I', { instant: true })).toBe('');
        await adv(page, 2);
        expect(await call(page, 'travelTo', 'J', { instant: true })).toBe('');
        await adv(page, 30);
        await call(page, 'demolish', 6, { instant: true });
        await adv(page, 2);
        expect(await call(page, 'build', 6, 'vent', 'crystal', { instant: true, free: true })).toBe(true);
        await adv(page, Math.round(V.toggleTime * 60) + 30);
        const so = (await call(page, 'sockets'))[6];
        // Schlot nah (offen), Blick von außen über den Schlot zur Inselmitte
        const l = Math.hypot(so.x, so.z), ux = so.x / l, uz = so.z / l;
        await call(page, 'photoCam', so.x + ux * 9 - uz * 4, so.y + 5, so.z + uz * 9 + ux * 4, so.x, so.y + 2.5, so.z);
        await adv(page, 2);
        await shot('schlot-offen');
        expect(await call(page, 'setVent', 6, false)).toBe(true);
        await adv(page, Math.round(V.toggleTime * 60) + 4);
        await shot('schlot-zu');
        expect(await call(page, 'setVent', 6, true)).toBe(true);
        await adv(page, Math.round(V.toggleTime * 60) + 4);
        // Schlotsäule über der Insel (Totale)
        await call(page, 'photoCam', so.x + ux * 60, so.y + 30, so.z + uz * 60 + 30, so.x, so.y + 30, so.z);
        await adv(page, 2);
        await shot('schlot-saeule');
        // Kampf: Ruhe überspringen ⇒ Welle 1 (Stufe 2), Steigstoß an einer Riffsäule
        await call(page, 'setMissionPhase', 'calm', 1);
        await advUntil(page, 's.mission.phase === "attack"', 60 * 40, 10);
        let s: S = await st(page);
        const col = s.ember.columns.filter((c: S) => c.on && c.kind === 'riff').sort((a: S, b: S) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
        await call(page, 'photoCam', col.x * 0.25, 40, col.z * 0.25, col.x, 30, col.z);
        await adv(page, 2);
        await shot('riffsaeule-ruhig');
        expect(await call(page, 'forcePulse', col.id)).toBe(col.id);
        await adv(page, Math.round(TUNING.ember.pulse.warn * 60 * 0.8));
        await shot('stoss-vorwarnung');
        await adv(page, Math.round(TUNING.ember.pulse.warn * 60 * 0.2) + 30);
        s = await st(page);
        expect(s.ember.columns.find((c: S) => c.id === col.id).pulse).toBe('blow');
        await shot('stoss');
        // Mission 6 im Kampf aus der Spielerkamera (Wellenzeile, HUD)
        await call(page, 'photoCam');
        await call(page, 'dropBomb', { x: 2, z: -3 });
        await adv(page, 30);
        await shot('m6-kampf');
        log(`M6 ${device} ${art}`, { wave: s.hud.waveText, level: s.ember.level, bell: s.ember.bell });
        expect(errors).toEqual([]);
      });
    });
  }
}
