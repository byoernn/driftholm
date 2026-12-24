/**
 * M9 Stufe 5 – Aufnahmen (nur lokal mit M9_SHOTS=<Verzeichnis>; sonst übersprungen; TT3): Glutesse im Glühen (Totale vom Inselrand),
 * Atem (Bälge offen, Male), Schlacke im Flug mit Mal, Aufstieg / Herd offen (Phase 3), Erkalten, Epilog 2, HUD mit Esse-Leiste –
 * je Desktop und Pixel 7 quer, ?art=neu und alt. Messung: renderInfo() in Phase 3.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, adv, advUntil, boot, call, log, st } from './m3-qa-helpers';

const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DIR = ENV.M9_SHOTS && !ENV.CI ? ENV.M9_SHOTS : '';
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };
const F = TUNING.enemies.forge, C2 = TUNING.campaign.chapter2;

/** Kamera unter dem Inselrand seitlich der Esse (Phase 2 liegt sie tief unter der Insel), Blick auf den Rand der Glocke */
async function deepCam(page: Page, s: S, side = 34, up = 22) {
  const l = Math.hypot(s.forge.x, s.forge.z) || 1, ux = s.forge.x / l, uz = s.forge.z / l;
  const cx = s.forge.x - ux * 30 - uz * side, cz = s.forge.z - uz * 30 + ux * side;
  await call(page, 'photoCam', cx, s.forge.top + up, cz, s.forge.x, s.forge.top - 8, s.forge.z);
  await adv(page, 2);
}
/** Kamera vom Inselrand auf die Esse (Phase 3, oben) */
async function forgeCam(page: Page, s: S, back = 30, up = 14, lookY = 0) {
  const l = Math.hypot(s.forge.x, s.forge.z) || 1, ux = s.forge.x / l, uz = s.forge.z / l;
  await call(page, 'photoCam', -ux * back + uz * 12, up, -uz * back - ux * 12, s.forge.x, s.forge.top + lookY, s.forge.z);
  await adv(page, 2);
}

for (const [device, use] of [['desktop', {}], ['pixel7', strip(devices['Pixel 7 landscape'] ?? devices['Pixel 7'])]] as const) {
  for (const art of ['neu', 'alt'] as const) {
    test.describe(`M9 Stufe 5 Aufnahmen ${device} ${art}`, () => {
      test.use({ ...(use as object), deviceScaleFactor: 1 });
      test(`Aufnahmen ${device} ${art}`, async ({ page }) => {
        test.skip(!DIR, 'nur mit M9_SHOTS=<Verzeichnis>');
        test.setTimeout(400_000);
        const shot = async (n: string) => { await page.waitForTimeout(300); await page.screenshot({ path: `${DIR}/${n}-${device}-${art}.png` }); };
        const errors = await boot(page, `?test&webgl&art=${art}`);
        expect(await call(page, 'revealAll')).toBe(true);
        expect(await call(page, 'winMission', 'm4')).toBe(true);
        expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
        expect(await call(page, 'winMission', 'm9')).toBe(true);
        await adv(page, 4);
        expect(await call(page, 'travelTo', 'N', { instant: true })).toBe('');
        await adv(page, 10);
        await call(page, 'setEnemyAI', false);
        await call(page, 'startWave', 2, { skipWarning: true });
        await adv(page, 120);
        let s: S = await st(page);
        expect(s.forge).not.toBeNull();
        // Glühen: Totale
        await deepCam(page, s);
        await shot('esse-gluehen');
        // Korrekturrunde: Blick von oben in die Schale – geschlossener Grund, Kaltherd darüber
        await call(page, 'photoCam', s.forge.x + 6, s.forge.top + 34, s.forge.z + 10, s.forge.x, s.forge.top - 20, s.forge.z);
        await adv(page, 2);
        await shot('esse-schale');
        // HUD (Spielkamera, Blick zur Esse)
        await call(page, 'photoCam');
        await call(page, 'setCameraYaw', Math.atan2(-s.forge.x, -s.forge.z));
        await call(page, 'setCameraPitch', -0.35);
        expect(await call(page, 'forgeBreathe')).toBe(true);
        await adv(page, 60);
        await shot('hud-atem');
        // Atem: Bälge offen, Male
        s = await st(page);
        await deepCam(page, s, 26, 14);
        await shot('esse-atem');
        // Schlacke im Flug (bis ein Brocken unterwegs ist)
        await advUntil(page, 's.forge && s.forge.slag.thrown > 0', 60 * 30, 10);
        await adv(page, 60);
        s = await st(page);
        await call(page, 'photoCam', 0, 30, 40, 0, 0, 0);
        await adv(page, 2);
        await shot('schlacke');
        // Phase 3: Aufstieg, Herd offen
        expect(await call(page, 'forgePhase', 3)).toBe(true);
        await adv(page, Math.round(60 * F.riseTime * 0.5));
        s = await st(page);
        await deepCam(page, s, 40, 10);
        await shot('esse-aufstieg');
        await advUntil(page, "s.forge && s.forge.state === 'open'", 60 * (F.riseTime + 2), 30);
        await adv(page, 60);
        s = await st(page);
        await forgeCam(page, s, 22, s.forge.top + 16, -4);
        const r = await call(page, 'renderInfo');
        log(`M9 S5 Messung ${device} ${art} (Phase 3)`, { calls: r.calls, triangles: r.triangles, forgeDC: s.forge.drawCalls });
        await shot('herd-offen');
        // Erkalten
        expect(await call(page, 'chapter2End')).toBe(true);
        await adv(page, Math.round(60 * (F.coolTime + 1.5)));
        s = await st(page);
        if (s.forge) await forgeCam(page, s, 30, 12, -4);
        await shot('erkalten');
        await call(page, 'photoCam');
        expect(await advUntil(page, "s.hud.overlay === 'epilog2'", 60 * (F.crashTime + C2.epilogDelay + 6), 30)).toBeGreaterThanOrEqual(0);
        await adv(page, 90);
        await shot('epilog2');
        expect(errors).toEqual([]);
      });
    });
  }
}
