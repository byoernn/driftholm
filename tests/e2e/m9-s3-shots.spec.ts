/**
 * M9 Stufe 3 – Aufnahmen und Pixel-7-Messung (nur lokal mit M9_SHOTS=<Verzeichnis>; sonst übersprungen): Riffsäule ruhig /
 * Vorwarnung / Stoß (Lead-Befund: im Standbild unterscheidbar), Schlotsäule in der Totale (darf den Gürtel nicht verdecken),
 * Glutgrund, Mission 7 (Kerne, Wellenzeile), Segler kreisend und stürzend – je Desktop und Pixel 7 quer, ?art=neu und alt.
 * Messung: renderInfo() (Draw-Calls/Dreiecke) in der Totale an L während einer Welle mit Seglern.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, adv, advUntil, boot, call, log, st } from './m3-qa-helpers';

const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DIR = ENV.M9_SHOTS && !ENV.CI ? ENV.M9_SHOTS : '';
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };
const V = TUNING.build.buildings.vent, P = TUNING.ember.pulse;

async function measure(page: Page, tag: string) {
  await adv(page, 3);
  const r = await call(page, 'renderInfo');
  log(`M9 S3 Messung ${tag}`, { calls: r.calls, triangles: r.triangles });
  return r;
}

for (const [device, use] of [['desktop', {}], ['pixel7', strip(devices['Pixel 7 landscape'] ?? devices['Pixel 7'])]] as const) {
  for (const art of ['neu', 'alt'] as const) {
    test.describe(`M9 Stufe 3 Aufnahmen ${device} ${art}`, () => {
      test.use({ ...(use as object), deviceScaleFactor: 1 });
      test(`Aufnahmen ${device} ${art}`, async ({ page }) => {
        test.skip(!DIR, 'nur mit M9_SHOTS=<Verzeichnis>');
        test.setTimeout(400_000);
        const shot = async (n: string) => { await page.waitForTimeout(300); await page.screenshot({ path: `${DIR}/${n}-${device}-${art}.png` }); };
        const errors = await boot(page, `?test&webgl&art=${art}`);
        // Runde 14: Nachgeladenes (Wolken, Gras, Trümmer, ferne Inseln) sofort zeigen
        expect(await call(page, 'revealAll')).toBe(true);
        expect(await call(page, 'winMission', 'm4')).toBe(true);
        expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
        expect(await call(page, 'winMission', 'm5')).toBe(true);
        expect(await call(page, 'travelTo', 'I', { instant: true })).toBe('');
        await adv(page, 2);
        expect(await call(page, 'travelTo', 'J', { instant: true })).toBe('');
        await adv(page, 30);
        // Schlot auf Sockel 6, offen
        await call(page, 'demolish', 6, { instant: true });
        await adv(page, 2);
        expect(await call(page, 'build', 6, 'vent', 'crystal', { instant: true, free: true })).toBe(true);
        await adv(page, Math.round(V.toggleTime * 60) + 30);
        const so = (await call(page, 'sockets'))[6];
        // Totale (Bauansicht) – Schlotsäule darf den Gürtel/HUD nicht verdecken
        await call(page, 'press', 'KeyB');
        await adv(page, 2);
        await call(page, 'release', 'KeyB');
        await adv(page, 60);
        await shot('totale-bau');
        for (let i = 0; i < 4 && (await st(page)).buildView.open; i++) { await call(page, 'press', 'Escape'); await adv(page, 2); await call(page, 'release', 'Escape'); await adv(page, 40); }
        expect((await st(page)).buildView.open).toBe(false);
        // Schlotsäule über der Insel (schräge Totale)
        const l = Math.hypot(so.x, so.z), ux = so.x / l, uz = so.z / l;
        await call(page, 'photoCam', so.x + ux * 60, so.y + 30, so.z + uz * 60 + 30, so.x, so.y + 30, so.z);
        await adv(page, 2);
        await shot('schlot-saeule');
        // Q5: Schlotsäule nah (Schlot und aufsteigende Funken/Ascheflocken, 22 m neben der Säule, leicht von unten)
        await call(page, 'photoCam', so.x + ux * 22 - uz * 6, so.y + 5, so.z + uz * 22 + ux * 6, so.x, so.y + 14, so.z);
        await adv(page, 2);
        await shot('schlot-nah');
        // Glutgrund: Blick schräg nach unten über den Rand
        await call(page, 'photoCam', ux * 40, so.y + 10, uz * 40, ux * 220, so.y - 260, uz * 220);
        await adv(page, 2);
        await shot('glutgrund');
        // Riffsäule ruhig / Vorwarnung / Stoß
        await call(page, 'setMissionPhase', 'calm', 1);
        await advUntil(page, 's.mission.phase === "attack"', 60 * 40, 10);
        await call(page, 'killAllEnemies');
        let s: S = await st(page);
        const col = s.ember.columns.filter((c: S) => c.on && c.kind === 'riff').sort((a: S, b: S) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
        await call(page, 'photoCam', col.x * 0.3, 14, col.z * 0.3, col.x, 14, col.z);
        await adv(page, 2);
        // ruhig: warten, bis keine Säule im Steigstoß ist
        await advUntil(page, `s.ember.columns.every((c) => c.pulse === 'idle')`, 60 * 30, 10);
        await adv(page, 30);
        await shot('saeule-ruhig');
        expect(await call(page, 'forcePulse', col.id)).toBe(col.id);
        await adv(page, Math.round(P.warn * 60 * 0.8));
        await shot('saeule-vorwarnung');
        await adv(page, Math.round(P.warn * 60 * 0.2) + 30);
        s = await st(page);
        expect(s.ember.columns.find((c: S) => c.id === col.id).pulse).toBe('blow');
        await shot('saeule-stoss');
        // Mission 7 an L
        await call(page, 'photoCam');
        expect(await call(page, 'winMission', 'm6')).toBe(true);
        await adv(page, 2);
        expect(await call(page, 'travelTo', 'K', { instant: true })).toBe('');
        await adv(page, 2);
        expect(await call(page, 'travelTo', 'L', { instant: true })).toBe('');
        await adv(page, 300);
        await shot('m7-ruhe');
        s = await st(page);
        const c2 = s.mission.cores.list[1];
        await call(page, 'setMissionPhase', 'calm', 1);
        await advUntil(page, 's.mission.phase === "attack"', 60 * 40, 10);
        for (let i = 0; i < TUNING.build.sockets.length; i++) await call(page, 'setTurretAuto', i, false);
        await adv(page, 400);
        await call(page, 'photoCam', 0, 60, 0, c2.x, c2.y, c2.z);
        const rl = await measure(page, `${device} ${art} Welle an L`);
        await shot('m7-welle');
        // Segler kreisend (nah an Kern 2) und stürzend
        await call(page, 'killAllEnemies');
        const ids: number[] = await call(page, 'spawnSoarers', 1, { column: 'L:c2', phase: 'circle' });
        await adv(page, 60);
        s = await st(page);
        let q = s.soarers.find((e: S) => e.id === ids[0]);
        const cl = Math.hypot(c2.x, c2.z) || 1, ox = c2.x / cl, oz = c2.z / cl;
        // Kamera 42 m vom Kern, knapp über dem Segler; Blickrichtung so gewählt, dass keine Wolke auf der Sichtlinie (oder um die
        // Kamera) liegt (Befund Stufe 3: Wolkenbank verdeckte die Nadeln; der einfache Stil hat kein Nah-Ausblenden)
        const cam = await page.evaluate(([cx, cy, cz, ty]) => {
          const D = (window as unknown as { __driftholm: Record<string, (...a: unknown[]) => unknown> }).__driftholm;
          const puffs: { x: number; y: number; z: number; s: number }[] = [];
          for (let i = 0; i < 2000; i++) { const p = D.cloudPuff(i) as { x: number; y: number; z: number; s: number } | null; if (!p) break; puffs.push(p); }
          let best = { x: cx + 42, y: cy, z: cz, clear: -1e9 };
          for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2, x = cx + Math.cos(a) * 42, z = cz + Math.sin(a) * 42;
            let clear = 1e9;
            for (const p of puffs) {
              // Abstand Puff-Mitte – Strecke Kamera → Ziel, minus Puff-Größe
              const vx = cx - x, vy = ty - cy, vz = cz - z, wx = p.x - x, wy = p.y - cy, wz = p.z - z;
              const t = Math.max(0, Math.min(1, (vx * wx + vy * wy + vz * wz) / (vx * vx + vy * vy + vz * vz)));
              clear = Math.min(clear, Math.hypot(wx - vx * t, wy - vy * t, wz - vz * t) - p.s * 1.6);
            }
            if (clear > best.clear) best = { x, y: cy, z, clear };
          }
          return best;
        }, [c2.x, q.y + 4, c2.z, q.y - 2] as const);
        log('M9 S3 Segler-Kamera', cam);
        await call(page, 'photoCam', cam.x, cam.y, cam.z, c2.x, q.y - 2, c2.z);
        await adv(page, 2);
        await shot('segler-kreisend');
        expect(await advUntil(page, `s.soarers.some((e) => e.id === ${ids[0]} && e.phase === 'dive')`, 60 * 60, 2)).toBeGreaterThanOrEqual(0);
        await adv(page, 12);
        s = await st(page);
        q = s.soarers.find((e: S) => e.id === ids[0]);
        if (q) await call(page, 'photoCam', c2.x + ox * 34 - oz * 8, q.y + 2, c2.z + oz * 34 + ox * 8, q.x, q.y - 4, q.z);
        await adv(page, 1);
        await shot('segler-sturz');
        await call(page, 'photoCam');
        log(`M9 S3 ${device} ${art}`, { calls: rl.calls, triangles: rl.triangles, wave: s.hud.waveText });
        expect(errors).toEqual([]);
      });
    });
  }
}
