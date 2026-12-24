/** M10 Aufnahmen vorher/nachher (nur lokal): M10_SHOTS=<Verzeichnis> M10_TAG=vorher|nachher, Aufruf über die Mess-Config mit -g Aufnahmen. */
import { test, expect, type Page } from '@playwright/test';
const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const OUT = ENV.M10_SHOTS ?? '', TAG = ENV.M10_TAG ?? 'nachher';
const call = (p: Page, fn: string, ...a: unknown[]) => p.evaluate(([fn, a]) => (window as any).__driftholm[fn as string](...(a as unknown[])), [fn, a] as const);
const st = (p: Page) => p.evaluate(() => (window as any).__driftholm.state());
const adv = (p: Page, n: number) => p.evaluate((n) => (window as any).__driftholm.advance(n, 1 / 60), n);
async function boot(page: Page, q: string) {
  await page.goto('/' + q);
  await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 90_000 });
  await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); d.advance(90, 1 / 60); d.setSeed(1); });
}
const views = [
  { name: 'desktop', w: 1280, h: 720 },
  { name: 'pixel7-hoch', w: 412, h: 915 },
  { name: 'pixel7-quer', w: 915, h: 412 },
];
for (const art of ['neu', 'alt']) for (const v of views) {
  test(`Aufnahmen ${art} ${v.name}`, async ({ page }) => {
    test.skip(!OUT, 'nur mit M10_SHOTS=<Verzeichnis>');
    test.setTimeout(400_000);
    await page.setViewportSize({ width: v.w, height: v.h });
    const shot = async (n: string) => { await page.waitForTimeout(200); await page.screenshot({ path: `${OUT}/${n}-${art}-${v.name}-${TAG}.png` }); };
    await boot(page, `?test&webgl&art=${art}`);
    await adv(page, 60);
    await shot('1-fuss');
    if (art === 'alt' && v.name !== 'desktop') return;
    // Figur am Windrad
    const socks: any[] = await call(page, 'sockets');
    let si = socks.findIndex((q) => q.state === 'empty');
    await call(page, 'build', si, 'windmill', 'crystal', { instant: true, free: true });
    await adv(page, 30);
    const so = (await call(page, 'sockets'))[si];
    const l = Math.hypot(so.x, so.z) || 1, ux = so.x / l, uz = so.z / l;
    // Figur 3,2 m inselseitig vor dem Sockel, Kamera blickt auf das Windrad
    const px = so.x - ux * 3.2, pz = so.z - uz * 3.2;
    await call(page, 'teleport', px, so.y + 1.5, pz);
    await call(page, 'setCameraYaw', Math.atan2(-ux, -uz) + 0.35);
    await adv(page, 90);
    await shot('2-windrad');
    // Gleiter zwischen Inseln
    const nb = await call(page, 'neighborIsland');
    await call(page, 'gliderBoard');
    for (let i = 0; i < 40; i++) { await adv(page, 10); if ((await st(page)).glider.state === 'flying') break; }
    await call(page, 'gliderInput', {});
    const yaw = Math.atan2(-nb.x, -nb.z);
    const cr = (await st(page)).glider.speed;
    await call(page, 'gliderPose', { x: nb.x * 0.15, y: nb.homeGroundY + 6, z: nb.z * 0.15, yaw, pitch: 0, bank: 0 });
    await adv(page, 45);
    await shot('3-gleiter');
    await call(page, 'gliderExit');
    await adv(page, 30);
    // Krampe neben Figur (Generator)
    await call(page, 'killAllEnemies');
    let g = (await call(page, 'sockets')).findIndex((q: any) => q.state === 'empty');
    await call(page, 'build', g, 'generator', 'crystal', { instant: true, free: true });
    await adv(page, 4);
    await call(page, 'spawnClamps', g, { n: 1 });
    for (let i = 0; i < 60; i++) { await adv(page, 15); if ((await st(page)).clamps.attached.length >= 1) break; }
    await adv(page, 20);
    const go = (await call(page, 'sockets'))[g];
    const gl = Math.hypot(go.x, go.z) || 1, gx = go.x / gl, gz = go.z / gl;
    await call(page, 'teleport', go.x - gx * 2.2, go.y + 1.5, go.z - gz * 2.2);
    await call(page, 'setCameraYaw', Math.atan2(-gx, -gz) + 0.3);
    await adv(page, 60);
    await shot('4-krampe');
    console.log('[SHOT]', TAG, art, v.name, 'glider speed', cr, 'clamps', (await st(page)).clamps.attached.length);
  });
}
