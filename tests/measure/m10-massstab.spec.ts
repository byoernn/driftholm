/**
 * M10 Maßstab & Tempo – Messskript (keine Abnahme, nur Messwerte; nicht Teil von test:e2e).
 * Aufruf: PW_PORT=4393 npx playwright test --config tests/measure/playwright.measure.config.ts --trace off
 * Misst: Bildanteil der Figur (Desktop, Pixel 7 hoch/quer), Inselquerung zu Fuß (Gehen/Sprint), Abstände Heimat ↔ Nachbarinsel.
 */
import { test, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';

const DT = 1 / 60;
const FIG_H = 1.75; // Modellhöhe Figur (src/art/playerArt.ts, Hutoberkante ≈ 1,75 m)
const CENTER = TUNING.player.halfHeight + TUNING.player.radius; // Kapselmitte über den Füßen
const out = (k: string, v: unknown) => console.log(`[MESS] ${k}: ${JSON.stringify(v)}`);

async function boot(page: Page) {
  await page.goto('/?test&webgl');
  await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 90_000 });
  await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); d.advance(90, 1 / 60); });
}
const st = (page: Page) => page.evaluate(() => (window as any).__driftholm.state());
const adv = (page: Page, n: number) => page.evaluate((n) => (window as any).__driftholm.advance(n, 1 / 60), n);

/** Projiziert Welt-Punkte mit Kamera-Pose aus der Debug-API auf normierte Bildkoordinaten (0 oben … 1 unten). */
function projectY(cam: any, aspect: number, p: { x: number; y: number; z: number }) {
  const q = cam.quaternion; // inverse Rotation anwenden
  const v = { x: p.x - cam.position.x, y: p.y - cam.position.y, z: p.z - cam.position.z };
  const qx = -q.x, qy = -q.y, qz = -q.z, qw = q.w;
  const ix = qw * v.x + qy * v.z - qz * v.y, iy = qw * v.y + qz * v.x - qx * v.z, iz = qw * v.z + qx * v.y - qy * v.x, iw = -qx * v.x - qy * v.y - qz * v.z;
  const x = ix * qw + iw * -qx + iy * -qz - iz * -qy, y = iy * qw + iw * -qy + iz * -qx - ix * -qz, z = iz * qw + iw * -qz + ix * -qy - iy * -qx;
  const t = Math.tan((cam.fov * Math.PI) / 360);
  return { sx: 0.5 + (x / -z) / (t * aspect) / 2, sy: 0.5 - (y / -z) / t / 2, depth: -z };
}

const views = [
  { name: 'desktop-1280x720', w: 1280, h: 720 },
  { name: 'pixel7-hoch-412x915', w: 412, h: 915 },
  { name: 'pixel7-quer-915x412', w: 915, h: 412 },
];

for (const v of views) {
  test(`Bildanteil Figur ${v.name}`, async ({ page }) => {
    await page.setViewportSize({ width: v.w, height: v.h });
    await boot(page);
    await adv(page, 60);
    const s = await st(page);
    const feet = { x: s.player.x, y: s.player.y - CENTER, z: s.player.z };
    const head = { ...feet, y: feet.y + FIG_H };
    const a = projectY(s.camera, v.w / v.h, feet), b = projectY(s.camera, v.w / v.h, head);
    const share = a.sy - b.sy;
    const vfov = s.camera.fov, hfov = (2 * Math.atan(Math.tan((vfov * Math.PI) / 360) * (v.w / v.h)) * 180) / Math.PI;
    // sichtbare Breite (m) in Figurentfernung
    const widthAtFig = 2 * a.depth * Math.tan((hfov * Math.PI) / 360);
    out(v.name, { figShareOfHeight: +share.toFixed(3), figPx: Math.round(share * v.h), feetY: +a.sy.toFixed(3), headY: +b.sy.toFixed(3), depth: +a.depth.toFixed(2), vfov, hfov: +hfov.toFixed(1), widthAtFigM: +widthAtFig.toFixed(1), widthInFigH: +(widthAtFig / FIG_H).toFixed(1), camPitch: s.camera.pitch });
    await page.screenshot({ path: `test-results/m10-${v.name}.png` });
  });
}

test('Inselquerung und Inselabstände', async ({ page }) => {
  test.setTimeout(300_000);
  await boot(page);
  const geo = await page.evaluate(() => {
    const d = (window as any).__driftholm; const e: number[] = [];
    for (let i = 0; i < 72; i++) e.push(d.homeEdge((i / 72) * Math.PI * 2));
    return { e, nb: d.neighborIsland() };
  });
  const mean = geo.e.reduce((a: number, b: number) => a + b, 0) / geo.e.length;
  out('heimatinsel', { radiusMin: Math.min(...geo.e).toFixed(1), radiusMean: mean.toFixed(1), radiusMax: Math.max(...geo.e).toFixed(1), diameterInFigH: ((2 * mean) / FIG_H).toFixed(1) });
  const nbDist = Math.hypot(geo.nb.x, geo.nb.z);
  out('nachbarinsel', { centerDist: nbDist.toFixed(1), edgeGap: geo.nb.edgeGap.toFixed(1), dy: (geo.nb.groundY - geo.nb.homeGroundY).toFixed(1) });
  for (const sprint of [false, true]) {
    const e0 = await page.evaluate(() => (window as any).__driftholm.homeEdge(Math.PI));
    const e1 = await page.evaluate(() => (window as any).__driftholm.homeEdge(0));
    await page.evaluate(([x]) => { const d = (window as any).__driftholm; d.teleport(x, d.homeGround(x, 0) + 2, 0); d.setCameraYaw(-Math.PI / 2); }, [-e0 + 1.5]);
    await adv(page, 60);
    await page.evaluate((sp) => { const d = (window as any).__driftholm; d.press('KeyW'); if (sp) d.press('ShiftLeft'); }, sprint);
    let t = 0; let s = await st(page); const x0 = s.player.x;
    while (s.player.x < e1 - 1.5 && t < 40) { await adv(page, 6); t += 6 * DT; s = await st(page); }
    await page.evaluate(() => { const d = (window as any).__driftholm; d.release('KeyW'); d.release('ShiftLeft'); });
    out(sprint ? 'querung-sprint' : 'querung-gehen', { strecke: (s.player.x - x0).toFixed(1), zeit: t.toFixed(2), mps: ((s.player.x - x0) / t).toFixed(2) });
  }
});
