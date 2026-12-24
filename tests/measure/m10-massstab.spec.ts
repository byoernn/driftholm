/**
 * M10 Maßstab & Tempo – Messskript (keine Abnahme, nur Messwerte; nicht Teil von test:e2e).
 * Aufruf: PW_PORT=4393 npx playwright test --config tests/measure/playwright.measure.config.ts --trace off
 * Misst: Bildanteil der Figur (Desktop, Pixel 7 hoch/quer), Inselquerung zu Fuß (Gehen/Sprint), Abstände Heimat ↔ Nachbarinsel.
 * M10 Stufe 1 (Ergänzung): A4 Kopf waagrecht, A5 Touch-Knöpfe gegen Figurbox, A6 Kamerasprünge, A7/A11/A12 Tempo, Sprung, Jetpack,
 * A9 Sprung zum Mooszahn (Bot), A13/A14 Gleiter (Reise Heimat → Mooszahn, Wenderadius).
 */
import { test, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';

const DT = 1 / 60;
// Modellhöhe Figur (src/art/playerArt.ts, Hutoberkante ≈ 1,75 m) × player.modelScale (M10)
const FIG_H = 1.75 * ((TUNING.player as { modelScale?: number }).modelScale ?? 1);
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
const R = TUNING.player.radius;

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
    const headMid = projectY(s.camera, v.w / v.h, { ...feet, y: feet.y + FIG_H * 0.9 });
    out(v.name + ' A4', { headX: +headMid.sx.toFixed(3) });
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

/** Figurbox auf dem Bildschirm (px): Kapsel-Hülle Füße bis Kopf, ± Radius quer */
function figBox(s: any, w: number, h: number) {
  const feet = { x: s.player.x, y: s.player.y - CENTER, z: s.player.z };
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const dy of [0, FIG_H]) for (const dx of [-R, R]) for (const dz of [-R, R]) {
    const p = projectY(s.camera, w / h, { x: feet.x + dx, y: feet.y + dy, z: feet.z + dz });
    x0 = Math.min(x0, p.sx * w); x1 = Math.max(x1, p.sx * w); y0 = Math.min(y0, p.sy * h); y1 = Math.max(y1, p.sy * h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
const overlap = (a: any, b: any) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test.describe('A5 Touch', () => {
  const { defaultBrowserType: _d, ...touchDev } = devices['Pixel 7'] as any; void _d;
  test.use({ ...touchDev });
  for (const [name, w, h] of [['hoch', 412, 915], ['quer', 915, 412]] as const) {
    test(`A5 Touch ${name}: Knöpfe überdecken die Figur nicht`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await boot(page);
      await page.touchscreen.tap(w * 0.5, h * 0.45);
      await adv(page, 30);
      for (const scale of [100, 130]) {
        await page.evaluate((sc) => (window as any).__driftholm.setSetting('touch.scale', sc), scale);
        await adv(page, 30);
        const s = await st(page);
        const box = figBox(s, w, h);
        const rects: any[] = await page.evaluate(() => (window as any).__driftholm.touchRects());
        const hits = rects.filter((r) => overlap(r, box)).map((r) => r.key);
        out(`A5 ${name} ${scale}%`, { fig: { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.w), h: Math.round(box.h) }, buttons: rects.length, overlaps: hits });
        await page.screenshot({ path: `test-results/m10-a5-${name}-${scale}.png` });
      }
    });
  }
});

test('A7 A11 A12: Tempo, Sprunghöhe, Jetpack-Steigweg', async ({ page }) => {
  await boot(page);
  await adv(page, 30);
  await page.evaluate(() => { const d = (window as any).__driftholm; d.press('KeyW'); });
  await adv(page, 30);
  let s = await st(page);
  const walk = Math.hypot(s.player.vx, s.player.vz);
  await page.evaluate(() => (window as any).__driftholm.press('ShiftLeft'));
  await adv(page, 30);
  s = await st(page);
  const sprint = Math.hypot(s.player.vx, s.player.vz);
  await page.evaluate(() => { const d = (window as any).__driftholm; d.release('KeyW'); d.release('ShiftLeft'); });
  await adv(page, 60);
  out('A7 gehen/sprint m/s', { walk: +walk.toFixed(2), sprint: +sprint.toFixed(2) });
  const y0 = (await st(page)).player.y;
  const jump = await page.evaluate(() => {
    const d = (window as any).__driftholm; d.press('Space'); d.advance(1, 1 / 60); d.release('Space');
    let m = -Infinity; for (let i = 0; i < 90; i++) { d.advance(1, 1 / 60); m = Math.max(m, d.state().player.y); } return m;
  });
  out('A11 Sprunghöhe m', +(jump - y0).toFixed(3));
  await adv(page, 120);
  const y1 = (await st(page)).player.y;
  const jet = await page.evaluate(() => {
    const d = (window as any).__driftholm; d.press('Space');
    let m = -Infinity, t = 0, empty = -1;
    for (let i = 0; i < 60 * 6; i++) { d.advance(1, 1 / 60); const p = d.state().player; m = Math.max(m, p.y); if (empty < 0 && p.fuel <= 0) empty = i / 60; if (p.vy < -0.5 && empty >= 0) break; t = i; }
    d.release('Space'); return { m, empty, t };
  });
  out('A12 Jetpack-Steigweg m', { rise: +(jet.m - y1).toFixed(2), leerNachS: +jet.empty.toFixed(2) });
});

test('A6: Kamerasprünge beim Laufen über die Insel', async ({ page }) => {
  test.setTimeout(900_000);
  await boot(page);
  const res: any[] = [];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    const e0 = await page.evaluate((a) => (window as any).__driftholm.homeEdge(a + Math.PI), a);
    const sx = -Math.cos(a) * (e0 - 2), sz = -Math.sin(a) * (e0 - 2);
    await page.evaluate(([x, z, a, pitch]) => { const d = (window as any).__driftholm; d.teleport(x, d.homeGround(x, z) + 2, z); d.setCameraYaw(Math.atan2(-Math.cos(a), -Math.sin(a))); d.setCameraPitch(pitch); }, [sx, sz, a, TUNING_PITCH]);
    await adv(page, 60);
    const r = await page.evaluate(() => {
      const d = (window as any).__driftholm; d.press('KeyW');
      let jumps = 0, prev = -1, minD = Infinity;
      for (let i = 0; i < 300; i++) {
        d.advance(2, 1 / 60); const s = d.state(); const c = s.camera.position, p = s.player;
        const dist = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z);
        if (prev > 0 && prev - dist > 1) jumps++;
        prev = dist; minD = Math.min(minD, dist);
      }
      d.release('KeyW'); return { jumps, minD };
    });
    res.push({ deg: Math.round((a * 180) / Math.PI), ...r, minD: +r.minD.toFixed(2) });
  }
  out('A6 Kamerasprünge je 10 s', res);
});
const TUNING_PITCH = (TUNING.camera as { restPitch?: number }).restPitch ?? -0.15;

test('A9: Sprint + Sprung + Jetpack Heimat → Mooszahn (10 Versuche)', async ({ page }) => {
  test.setTimeout(900_000);
  await boot(page);
  const nb = await page.evaluate(() => (window as any).__driftholm.neighborIsland());
  const a = Math.atan2(nb.z, nb.x);
  const res: string[] = [];
  for (let seed = 1; seed <= 10; seed++) {
    const lat = ((seed - 5.5) / 4.5) * 1.5; // −1,5 … +1,5 m quer
    const r = await page.evaluate(([a, lat, nbx, nbz, nby, seed]) => {
      const d = (window as any).__driftholm; d.setSeed(seed);
      const e = d.homeEdge(a), ux = Math.cos(a), uz = Math.sin(a);
      const x = ux * (e - 7) - uz * lat, z = uz * (e - 7) + ux * lat;
      d.teleport(x, d.homeGround(x, z) + 1.5, z); d.setCameraYaw(Math.atan2(-ux, -uz)); d.advance(60, 1 / 60);
      d.press('KeyW'); d.press('ShiftLeft');
      let jumped = false, air = false, t = 0;
      for (let i = 0; i < 60 * 8; i += 2) {
        d.advance(2, 1 / 60); t = i / 60; const p = d.state().player;
        const rr = Math.hypot(p.x, p.z);
        if (!jumped && rr > d.homeEdge(Math.atan2(p.z, p.x)) - 0.8) { d.press('Space'); jumped = true; }
        if (jumped && !p.grounded) air = true;
        if (air && p.grounded && Math.hypot(p.x - nbx, p.z - nbz) < Math.hypot(p.x, p.z)) break;
        if (p.dead || p.y < nby - 15) break;
      }
      d.release('KeyW'); d.release('ShiftLeft'); d.release('Space');
      const p = d.state().player;
      const ok = p.grounded && !p.dead && Math.hypot(p.x - nbx, p.z - nbz) < Math.hypot(p.x, p.z) && p.y > nby - 3;
      d.advance(240, 1 / 60);
      return { ok, t, fuel: p.fuel };
    }, [a, lat, nb.x, nb.z, nb.groundY, seed]);
    res.push(`${seed}:${r.ok ? 'ok' : 'FEHL'}(${r.t.toFixed(1)}s, Rest ${r.fuel.toFixed(2)})`);
  }
  out('A9 Mooszahn', { erfolge: res.filter((x) => x.includes('ok')).length, res });
});

test('A13 A14: Gleiter Reise Heimat → Mooszahn, Wenderadius', async ({ page }) => {
  test.setTimeout(200_000);
  await boot(page);
  const nb = await page.evaluate(() => (window as any).__driftholm.neighborIsland());
  await page.evaluate(() => (window as any).__driftholm.gliderBoard());
  for (let i = 0; i < 40; i++) { await adv(page, 10); if ((await st(page)).glider.state === 'flying') break; }
  const G = TUNING.glider;
  const r = await page.evaluate(([nbx, nbz, y, cruise]) => {
    const d = (window as any).__driftholm; d.gliderInput({});
    const yaw = Math.atan2(-nbx, -nbz), L = Math.hypot(nbx, nbz);
    d.gliderPose({ x: 0, y: y + 25, z: 0, yaw, pitch: 0, bank: 0, speed: cruise, targetSpeed: cruise });
    let t = 0;
    for (let i = 0; i < 60 * 10; i++) { d.advance(1, 1 / 60); const g = d.state().glider; t = (i + 1) / 60; if ((g.x * nbx + g.z * nbz) / L >= L) break; }
    // Wenderadius: volle Lage
    d.gliderPose({ x: 0, y: y + 60, z: -100, yaw: 0, pitch: 0, bank: 0, speed: cruise, targetSpeed: cruise });
    d.gliderInput({ steerX: 1 });
    d.advance(180, 1 / 60);
    const a = d.state().glider; d.advance(120, 1 / 60); const b = d.state().glider;
    d.gliderInput(null);
    let dy = b.yaw - a.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    const w = Math.abs(dy) / 2, v = (a.speed + b.speed) / 2;
    return { t, radius: v / w, v, bankDeg: (b.bank * 180) / Math.PI };
  }, [nb.x, nb.z, nb.homeGroundY, G.speedCruise]);
  out('A13 Heimat → Mooszahn s', +r.t.toFixed(2));
  out('A14 Wenderadius m', { r: +r.radius.toFixed(2), v: +r.v.toFixed(2), bankDeg: +r.bankDeg.toFixed(1) });
});
