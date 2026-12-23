/**
 * M8 Grafik-Neubau (docs/specs/M8-grafik-neubau.md): Vorher/Nachher-Aufnahmen und Messwerte, nur auf Anforderung.
 * `SHOTS=1 ART=alt|neu npx playwright test m8-grafik --workers 1` legt Bilder in docs/qa/grafik-shots/ ab
 * (Name: <art>-<backend>-<gerät>-<szene>.jpg) und schreibt Zeichenaufrufe/Dreiecke/Bildzeit ins Log.
 * Ohne SHOTS läuft nur der Rauchtest: ?art=neu startet fehlerfrei in WebGL2, Fotokamera und Zeicheninfo antworten.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, devices, type Page } from '@playwright/test';
import { boot, call, adv, advUntil, log, press, release } from './m3-qa-helpers';
import { TUNING } from '../../src/config/tuning';

const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SHOTS = !!ENV.SHOTS && !ENV.CI;
const ART = ENV.ART === 'neu' ? 'neu' : 'alt';
const ONLY = ENV.SCENES ? ENV.SCENES.split(',') : null;
const DIR = 'docs/qa/grafik-shots';
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };

/** Szenen: Kamera [x, y, z, zielX, zielY, zielZ] (Heimatinsel: Türme an Sockel 0/1, Gleiter am Steg) */
const SCENES: Record<string, number[]> = {
  total: [52, 14, 40, 0, -4, 0],
  unterseite: [34, -30, 42, 0, -14, 0],
  turm: [16.2, 3.1, -4.2, 11, 1.4, -9],
  turmnah: [13.4, 2.4, -6.4, 11, 1.7, -9],
  gleiter: [22.6, 2.6, -3.0, 25.5, 0.9, -6.8],
  gebaeude: [22, 7, 18, 6, 1.5, 6],
  rand: [-24, 3, -26, -14, 0, -16],
  gegner: [6, 5, -20, 11, 8, -32],
  himmel: [0, 6, 18, -40, 30, -60],
  wolkenfix: [-53.2, 6.13, -7.35, -147.3, 0.126, -20.36],
  boden: [-1, 2.2, -5, -6, 0.4, -12],
  wurzeln: [12, -9, 40, 4, -13, 20],
  saum: [31, -7, 33, 20, -1, 20],
  truemmer: [-8, -3, 44, -27, -5, 27],
  rinnsal: [12, 0, 42, 3.6, -5, 25],
  // Runde 4: Herzstein nah, Gebäudegruppen (Windrad/Generator/Kraftmast bzw. Hagelturm/Truhenhaus/Turm), Steg
  herz: [-3.2, 3.2, -6.4, 0, 2.0, 0],
  gruppe: [17, 5.5, 21, 4.5, 1.8, 8.5],
  gruppe2: [-17, 5, -18, -7, 1.4, -9.5],
  steg: [21, 2.5, -11.5, 26, 0.2, -6.5],
  nahWindrad: [10.8, 4.6, -3.6, 13.5, 4.0, 3.6],
  nahKraftmast: [10.5, 3.6, 18, 5.9, 2.4, 12.7],
  nahGenerator: [-1, 3.6, 18.5, -4.8, 1.6, 13.2],
  nahHagel: [-19, 3.8, -0.5, -13.2, 1.8, -4.8],
  nahTruhe: [-1.2, 3.8, -18, -5.9, 1.8, -12.7],
  // Runde 5: Gegnergruppe auf Distanz, Gegner nah, Herzkristall nah, Steuerpult
  kampf: [2, 6, -6, -24, 15, -46],
  gegnernah: [7.2, 10.2, -24.8, 13, 10.4, -34],
  herzstein: [-1.5, 2.9, -2.3, 0, 2.3, 0],
  // Runde 12: Herzkristall schräg auf eine Facettenkante (Kern bricht an der Kante)
  herzkante: [-2.6, 2.6, -0.6, 0, 2.3, 0],
  pult: [-3.4, 2.3, -1.9, -1.5, 1.2, 0.8],
};

async function prepare(page: Page) {
  for (const [s, t, v] of [[2, 'windmill', 'crystal'], [3, 'pylon', 'glut'], [4, 'generator', 'crystal'], [5, 'hailTower', 'crystal'], [6, 'vault', 'glut'], [7, 'turret', 'glut']] as const) {
    // GERUEST=1: Hagelturm im Bau (Gerüst und Baustufen sichtbar)
    await call(page, 'build', s, t, v, { instant: !(ENV.GERUEST && t === 'hailTower'), free: true });
  }
  // Schildkuppel aus (verdeckt sonst die Totale und die Gebäudegruppen)
  await call(page, 'togglePylon', 3).catch(() => null);
  await call(page, 'spawnEnemy', 'swarmer', { x: 11, y: 9, z: -30 });
  await call(page, 'spawnEnemy', 'bomber', { x: 15, y: 12, z: -38, yaw: 2.4 });
  // Runde 5: Gegnergruppe auf Distanz (nur für die Kampfszene – Messwerte der Totale bleiben mit Runde 4 vergleichbar)
  if (!ONLY || ONLY.includes('kampf')) for (const [t, x, y, z, yaw] of [['swarmer', -22, 15, -44, 0.6], ['swarmer', -26, 17, -42, 0.9], ['swarmer', -19, 13.5, -47, 0.4], ['swarmer', -29, 14, -47, 0.8],
    ['swarmer', -24, 19, -50, 0.7], ['bomber', -31, 15, -55, 0.5], ['bomber', -18, 17.5, -58, 0.7]] as const) {
    await call(page, 'spawnEnemy', t, { x, y, z, yaw });
  }
  await call(page, 'setEnemyAI', false).catch(() => null);
  // Türme und Hagelturm schießen sonst die Foto-Gegner ab
  for (const id of [0, 1, 5, 7]) await call(page, 'setTurretAuto', id, false).catch(() => null);
  // Baustaub der Sofort-Bauten verfliegen lassen
  await adv(page, 300);
  await page.addStyleTag({ content: 'body *:not(canvas):not(#app){visibility:hidden !important}' });
}

async function shoot(page: Page, backend: string, device: string) {
  for (const [name, c] of Object.entries(SCENES)) {
    if (ONLY && !ONLY.includes(name)) continue;
    await call(page, 'photoCam', ...c);
    await adv(page, 3);
    const info = await call(page, 'renderInfo');
    log(`M8 ${ART} ${backend} ${device} ${name}`, info);
    if (ENV.TRIS) log(`M8 ${ART} ${backend} ${device} ${name} Dreiecke je Teil`, await call(page, 'triBreakdown'));
    await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-${name}.jpg`, quality: 82, type: 'jpeg' });
  }
  if (ONLY?.includes('wasserfall')) {
    // Stille Bucht (Knoten E) liegt am Anleger (135°); Wasserfall auf der Seite zur Heimatinsel
    await call(page, 'travelTo', 'E', { instant: true, force: true });
    await adv(page, 30);
    await call(page, 'photoCam', -12, 1, 22, -27, -9, 34);
    await adv(page, 3);
    await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-wasserfall.jpg`, quality: 82, type: 'jpeg' });
  }
  if (!ONLY || ONLY.includes('fern')) {
    // die drei nächsten Ferninseln je aus 2,4 × Radius Abstand (Bruchkanten, Gegenstücke, Wurzeln)
    const fi = (await call(page, 'farIslands')).map((q: any, i: number) => ({ ...q, i, d: Math.hypot(q.x, q.z) })).sort((a: any, b: any) => a.d - b.d).slice(0, 3);
    for (const [k, q] of fi.entries()) {
      for (const [suf, side] of [['', 0.5], ['b', -1.6]] as const) {
        const ux = -q.x / q.d, uz = -q.z / q.d, D = q.r * 2.6;
        await call(page, 'photoCam', q.x + ux * D - uz * D * side, q.y + q.r * 0.5, q.z + uz * D + ux * D * side, q.x, q.y - q.r * 0.35, q.z);
        await adv(page, 3);
        await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-fern${k + 1}${suf}.jpg`, quality: 82, type: 'jpeg' });
      }
    }
  }
  if (!ONLY || ONLY.includes('fundort')) {
    // Fundorte: Felsnase K1 unter dem Heimatrand, Moosfels K2 auf der Nachbarinsel (Kamera nach den Fundpunkten)
    const f = await call(page, 'finds');
    for (const p of f) {
      const l = Math.hypot(p.x, p.z) || 1, ux = p.x / l, uz = p.z / l;
      const nm = p.id === 'K1' ? 'fundort' : 'moosfels';
      if (p.id === 'K1') await call(page, 'photoCam', p.x + ux * 7 - uz * 3, p.y + 2.5, p.z + uz * 7 + ux * 3, p.x, p.y - 0.5, p.z);
      else await call(page, 'photoCam', p.x - ux * 2 - uz * 5, p.y + 2.6, p.z - uz * 2 + ux * 5, p.x + ux * 2, p.y, p.z + uz * 2);
      await adv(page, 3);
      await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-${nm}.jpg`, quality: 82, type: 'jpeg' });
    }
  }
  if (!ONLY || ONLY.includes('bombernah')) {
    // Bomber in Seitenansicht: Kamera quer zur Flugrichtung (Nase +X, Drehung um −yaw)
    const b = (await call(page, 'state')).enemies.find((q: any) => q.type === 'bomber' && Math.abs(q.x - 15) < 3 && Math.abs(q.z + 38) < 3);
    if (b) {
      const nx = Math.cos(b.yaw), nz = Math.sin(b.yaw), sx = -nz, sz = nx;
      await call(page, 'photoCam', b.x + sx * 13 - nx * 2, b.y + 2.5, b.z + sz * 13 - nz * 2, b.x, b.y, b.z);
      await adv(page, 3);
      await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-bombernah.jpg`, quality: 82, type: 'jpeg' });
    }
  }
  if (!ONLY || ONLY.includes('figur')) {
    // Figur von hinten (Blick der Figur −Z) und schräg von vorn, Füße am Boden
    await call(page, 'photoCam');
    await call(page, 'teleport', 8, 2, -3);
    await adv(page, 60);
    const p = (await call(page, 'state')).player;
    const fy = p.y - 0.9;
    for (const [nm, c] of [['figur', [p.x + 1.0, fy + 1.9, p.z + 2.7, p.x, fy + 1.0, p.z]], ['figurvorn', [p.x - 1.3, fy + 1.5, p.z - 2.2, p.x, fy + 0.95, p.z]]] as const) {
      await call(page, 'photoCam', ...c);
      await adv(page, 3);
      await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-${nm}.jpg`, quality: 82, type: 'jpeg' });
    }
    // Laufen und Triebwerk in der Spielkamera (Posen)
    await call(page, 'photoCam');
    await call(page, 'setCameraYaw', 0.9);
    await press(page, 'KeyW'); await adv(page, 34);
    await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-figurlauf.jpg`, quality: 82, type: 'jpeg' });
    await press(page, 'Space'); await adv(page, 70);
    log(`M8 ${ART} figurjet Triebwerk`, (await call(page, 'state')).player.jetpack);
    {
      // nah von schräg hinten unten, damit die Düsenflammen zu sehen sind
      const q = (await call(page, 'state')).player;
      await call(page, 'photoCam', q.x + 1.6, q.y - 0.6, q.z + 2.6, q.x, q.y - 0.5, q.z);
      await adv(page, 2);
    }
    await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-figurjet.jpg`, quality: 82, type: 'jpeg' });
    await call(page, 'photoCam');
    await release(page, 'Space'); await release(page, 'KeyW'); await adv(page, 90);
    // Herz bei wenig Leben (Signalfarbe)
    await call(page, 'setHeartHp', 120);
    await call(page, 'photoCam', ...SCENES.herzstein); await adv(page, 3);
    await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-herzschwach.jpg`, quality: 82, type: 'jpeg' });
  }
  if (ONLY?.includes('geist')) {
    // Bauansicht mit Geister-Vorschau (Windrad aus dem Gürtel)
    await call(page, 'photoCam');
    await call(page, 'demolish', 4, { instant: true });
    await call(page, 'giveRelic', 'windmill', 'crystal', 1);
    await call(page, 'teleport', 0, 4, 6);
    await adv(page, 30);
    await press(page, 'Digit1'); await adv(page, 2); await release(page, 'Digit1');
    await adv(page, 50);
    await call(page, 'viewTap', 4);
    await adv(page, 10);
    await call(page, 'photoCam', -1, 5.5, 19.5, -4.8, 3.2, 13.2);
    await adv(page, 3);
    await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-geist.jpg`, quality: 82, type: 'jpeg' });
    await press(page, 'Escape'); await adv(page, 2); await release(page, 'Escape'); await adv(page, 40);
  }
  if (ONLY && ONLY.includes('objekte')) {
    // Runde 11: kleine Objekte nah – Bombe im Fall, Explosion mit Trümmern, Fracht-Schirme (vorher|nachher mit ART=alt|neu)
    const shot = async (nm: string) => page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-${nm}.jpg`, quality: 82, type: 'jpeg' });
    await call(page, 'dropBomb', { x: 30, z: 30, y: 60 });
    await adv(page, 6);
    const b = (await call(page, 'bombs'))[0];
    await call(page, 'photoCam', b.x + 2.6, b.y + 0.8, b.z + 2.6, b.x, b.y, b.z);
    await call(page, 'stopLoop');
    await adv(page, 1);
    await shot('bombe');
    await call(page, 'fxTest', 'explosion', 40, 40, -40);
    await adv(page, 9);
    await call(page, 'photoCam', 40 + 9, 42, -40 + 9, 40, 40, -40);
    await adv(page, 1);
    await shot('truemmer');
    await call(page, 'chuteTest', -40, 50, 40);
    await adv(page, 90);
    await call(page, 'photoCam', -36 + 9, 44, 40 + 10, -38, 44, 40);
    await adv(page, 1);
    await shot('schirme');
  }
  if (ONLY && ONLY.includes('wolken')) {
    // Runde 13: Wolken nah (Puffs überlagern sich ohne Innenkonturen), sehr nah (sanft ausgeblendet), getönt (Schnittstelle für M9)
    let best: any = null;
    for (let i = 0; i < 900; i++) {
      const p = await call(page, 'cloudPuff', i);
      if (!p) break;
      const d = Math.hypot(p.x, p.z);
      if (p.y > 0 && d > 120 && d < 300 && (!best || p.s > best.s)) best = p;
    }
    log('M8 Wolke nah', best);
    if (best) {
      const l = Math.hypot(best.x, best.z), ux = best.x / l, uz = best.z / l;
      const shot = async (nm: string) => { await adv(page, 3); await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-${nm}.jpg`, quality: 82, type: 'jpeg' }); };
      await call(page, 'photoCam', best.x - ux * 95, best.y + 6, best.z - uz * 95, best.x, best.y, best.z); await shot('wolkennah');
      await call(page, 'photoCam', best.x - ux * 24, best.y + 2, best.z - uz * 24, best.x, best.y, best.z); await shot('wolkendurch');
      await call(page, 'cloudTint', '#ff9a5a', 0.6);
      await call(page, 'photoCam', best.x - ux * 95, best.y + 6, best.z - uz * 95, best.x, best.y, best.z); await shot('wolkentoenung');
      await call(page, 'cloudTint', '#ffffff', 0);
    }
  }
  if (ONLY && ONLY.includes('ereignisse')) {
    // Runde 12: Reise-Ereignisse am Ankerplatz – Wrack und Krämerfloß (vorher|nachher mit ART=alt|neu)
    const shotAt = async (nm: string, p: number[], dist: number, side: number, up: number) => {
      const l = Math.hypot(p[0], p[2]) || 1, ux = p[0] / l, uz = p[2] / l;
      await call(page, 'photoCam', p[0] + ux * dist - uz * side, p[1] + up, p[2] + uz * dist + ux * side, p[0], p[1] + 1.2, p[2]);
      await adv(page, 3);
      await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-${nm}.jpg`, quality: 82, type: 'jpeg' });
    };
    const w = await call(page, 'eventShow', 'wreck');
    await adv(page, 2);
    await shotAt('wrack', w, 3, -8, 6.5);
    // Runde 13: Segel nah (Saum, Faltenwurf)
    await call(page, 'photoCam', w[0] + 3.0, w[1] + 3.6, w[2] + 3.6, w[0] - 2.2, w[1] + 2.6, w[2] - 1.2);
    await adv(page, 3);
    await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-wracksegel.jpg`, quality: 82, type: 'jpeg' });
    const f = await call(page, 'eventShow', 'trader');
    await adv(page, 2);
    await shotAt('floss', f, 9, 6, 3.5);
    await call(page, 'eventShow', '');
  }
  if (ONLY && ONLY.includes('blitz')) {
    // Runde 9: Blitzfänger (Kristall auf Sockel 2, Glut auf Sockel 6) nah, Kugel und Zinken
    for (const [sock, v] of [[2, 'crystal'], [6, 'glut']] as const) {
      await call(page, 'demolish', sock, { instant: true });
      await adv(page, 30);
      expect(await call(page, 'build', sock, 'lightningRod', v, { instant: true, free: true })).toBeTruthy();
    }
    await adv(page, 60);
    const rods = (await call(page, 'state')).rods.list;
    for (const [i, r] of rods.entries()) {
      const o = r.view.orb;
      await call(page, 'photoCam', o[0] + 5.5, o[1] - 2.5, o[2] + 6.5, o[0], o[1] - 3.2, o[2]);
      await adv(page, 3);
      await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-blitz${i + 1}.jpg`, quality: 82, type: 'jpeg' });
    }
  }
  if (ONLY && ONLY.includes('laterne')) {
    // Runde 9: Sturmlaterne auf dem Laternenfels (G)
    expect(await call(page, 'travelTo', 'G', { instant: true })).toBe('');
    await adv(page, 30);
    const L = (await call(page, 'state')).lantern;
    await call(page, 'photoCam', L.x + 9, L.y - 4, L.z + 10, L.x, L.y - 5.5, L.z);
    await adv(page, 3);
    await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-laterne.jpg`, quality: 82, type: 'jpeg' });
  }
  if (ONLY && ONLY.includes('traeger')) {
    // Runde 9: Sturmträger (Mission 5) – Seite, schräg von unten, Luke offen, Sturmstufe 3 (Lesbarkeit der Ringe im Nebel)
    expect(await call(page, 'winMission', 'm4')).toBe(true);
    expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
    await adv(page, 2);
    await call(page, 'setMissionPhase', 'attack');
    await adv(page, 2);
    for (let i = 0; i < 20 && (await call(page, 'state')).mission.phase === 'attack'; i++) { await call(page, 'killAllEnemies'); await adv(page, 60); }
    await advUntil(page, 's.carrier !== null', 60 * (TUNING.missions.m5.carrierDelay + 5), 10);
    await advUntil(page, "s.carrier.state === 'orbit'", 60 * 40, 10);
    await call(page, 'setTurretAuto', 0, false); await call(page, 'setTurretAuto', 1, false);
    const shotC = async (nm: string, side: number, up: number, back: number) => {
      const c = (await call(page, 'state')).carrier;
      const nx = Math.cos(c.yaw), nz = Math.sin(c.yaw), sx = -nz, sz = nx;
      await call(page, 'photoCam', c.x + sx * side - nx * back, c.y + up, c.z + sz * side - nz * back, c.x + nx * 2, c.y, c.z + nz * 2);
      await adv(page, 3);
      await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-${nm}.jpg`, quality: 82, type: 'jpeg' });
      return c;
    };
    const c0 = await shotC('traeger', 46, 8, 6);
    log(`M8 ${ART} Sturmträger`, { drawCalls: c0.drawCalls, marks: c0.marks });
    await shotC('traegerunten', 30, -16, -12);
    await call(page, 'openHatch');
    await adv(page, 120);
    await shotC('traegerluke', 26, -12, 4);
    await call(page, 'setStorm', 3);
    await adv(page, 240);
    await shotC('traegersturm', 60, 6, 10);
    await call(page, 'setStorm', null);
    return;
  }
  if (ONLY && !ONLY.includes('spielsicht')) return;
  // Spielsicht (Figur, Fußkamera)
  await call(page, 'photoCam');
  await call(page, 'teleport', 8, 2, -3);
  await call(page, 'setCameraYaw', 0.9);
  await adv(page, 60);
  await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-spielsicht.jpg`, quality: 82, type: 'jpeg' });
}

/** Bildzeit (ms je advance-Bild mit Zeichnen) über n Bilder, Median aus 3 */
async function frameTime(page: Page, n = 40) {
  const runs: number[] = [];
  for (let i = 0; i < 3; i++) {
    runs.push(await page.evaluate((n) => { const d = (window as any).__driftholm; const t = performance.now(); for (let k = 0; k < n; k++) d.advance(1); return (performance.now() - t) / n; }, n));
  }
  return +[...runs].sort((a, b) => a - b)[1].toFixed(2);
}

const DEVICES = (ENV.DEVICES ?? 'desktop,pixel7').split(',');
const BACKENDS = (ENV.BACKENDS ?? 'webgpu,webgl').split(',');
/**
 * Echtes WebGPU nur mit GPU=1 (Chromium mit --enable-unsafe-webgpu). In der Container-Umgebung verliert SwiftShader-WebGPU das
 * Gerät (alt wie neu) – ohne GPU=1 nimmt „webgpu“ den automatischen Weg des Spiels, also den WebGL2-Rückfall ohne Adapter.
 */
const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium';
const gpuLaunch = { launchOptions: { executablePath: LOCAL_CHROMIUM, args: ['--enable-unsafe-webgpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } };
// ?webgl erzwingt WebGL2 auch mit dem Schalter, daher gilt er für alle Aufnahmen
if (SHOTS && ENV.GPU) test.use(gpuLaunch);
for (const [device, use] of [['desktop', {}], ['pixel7', strip(devices['Pixel 7 landscape'] ?? devices['Pixel 7'])]] as const) {
  if (!DEVICES.includes(device)) continue;
  for (const backend of BACKENDS) {
    test.describe(`M8 Grafik ${device} ${backend}`, () => {
      test.use(use as object);
      test(`Aufnahmen ${backend}`, async ({ page }) => {
        test.skip(!SHOTS, 'Aufnahmen nur mit SHOTS=1');
        test.setTimeout(300_000);
        const q = `?test${backend === 'webgl' ? '&webgl' : ''}${ART === 'neu' ? '&art=neu' : '&art=alt'}`;
        const t0 = Date.now();
        // Pixel 7: CPU 4× gedrosselt wie in m6-perf (Backzeit/Startzeit als grobe Handy-Schätzung)
        if (device === 'pixel7') await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
        const errors = await boot(page, q);
        log(`M8 ${ART} ${backend} ${device} Start bis Debug-API (ms)`, Date.now() - t0);
        log(`M8 ${ART} ${backend} ${device} Renderer`, await page.evaluate(() => (window as any).__driftholm.backend));
        log(`M8 ${ART} ${backend} ${device} Stil-Info`, await call(page, 'artInfo'));
        if (ART === 'neu') {
          // zweiter Start im selben Browser: Texturen aus dem Cache (IndexedDB)
          await adv(page, 30);
          const t1 = Date.now();
          const errors2 = await boot(page, q);
          log(`M8 ${ART} ${backend} ${device} Start warm (ms)`, Date.now() - t1);
          log(`M8 ${ART} ${backend} ${device} Stil-Info warm`, await call(page, 'artInfo'));
          expect(errors2).toEqual([]);
        }
        // Runde 14: nach dem ersten Bild Nachgeladenes (Gras, Trümmer, Wolken, ferne Inseln, volle Texturen) sofort fertig zeigen
        await call(page, 'revealAll');
        await prepare(page);
        if (!ONLY) {
          await call(page, 'photoCam', ...SCENES.total);
          log(`M8 ${ART} ${backend} ${device} Bildzeit total (ms)`, await frameTime(page));
          await call(page, 'photoCam', ...SCENES.turm);
          log(`M8 ${ART} ${backend} ${device} Bildzeit turm (ms)`, await frameTime(page));
        }
        if (!ENV.PERFONLY) await shoot(page, backend, device);
        expect(errors).toEqual([]);
      });
    });
  }
}

test('M8 Rauchtest: ?art=neu startet in WebGL2 ohne Fehler', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await boot(page, '?test&webgl&art=neu');
  await prepare(page);
  await call(page, 'photoCam', ...SCENES.turm);
  await adv(page, 3);
  const info = await call(page, 'renderInfo');
  expect(info.triangles).toBeGreaterThan(0);
  await call(page, 'photoCam');
  await adv(page, 3);
  expect(errors).toEqual([]);
});

test('M8 Inselform (?art=neu): Figur läuft über das Relief, Bauplätze sind eben', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = await boot(page, '?test&webgl&art=neu');
  // Bauplätze: Höhenspanne über der Sockelscheibe klein (wie im alten Stil, Unit-Test vergleicht genau)
  const spans = await page.evaluate(() => {
    const d = (window as any).__driftholm;
    const T = d.tuning?.build;
    const socks: { x: number; z: number }[] = T?.sockets ?? [{ x: 11, z: -9 }, { x: -12, z: 6 }, { x: 13.52, z: 3.62 }, { x: 5.92, z: 12.69 }, { x: -4.79, z: 13.16 }, { x: -13.16, z: -4.79 }, { x: -5.92, z: -12.69 }, { x: 3.62, z: -13.52 }];
    return socks.map((s) => {
      let lo = Infinity, hi = -Infinity;
      for (let k = 0; k < 16; k++) for (const r of [0.5, 1, 1.6]) { const h = d.homeGround(s.x + Math.cos(k / 16 * 6.283) * r, s.z + Math.sin(k / 16 * 6.283) * r); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      return hi - lo;
    });
  });
  log('M8 Sockel-Höhenspanne (m)', spans.map((v: number) => +v.toFixed(2)));
  for (const v of spans) expect(v).toBeLessThan(0.45);
  // Laufen: von einem Punkt nahe der Mitte in 6 Richtungen bis über das Relief am Rand
  const walks: { moved: number; gap: number; grounded: boolean }[] = [];
  for (let k = 0; k < 6; k++) {
    const yaw = (k / 6) * Math.PI * 2;
    const sx = Math.cos(yaw + 1) * 4, sz = Math.sin(yaw + 1) * 4;
    await page.evaluate(([x, z]) => { const d = (window as any).__driftholm; d.teleport(x, d.homeGround(x, z) + 1.2, z); }, [sx, sz]);
    await call(page, 'setCameraYaw', yaw);
    await adv(page, 30);
    const a = (await call(page, 'state')).player;
    await page.evaluate(() => (window as any).__driftholm.press('KeyW'));
    await adv(page, 150);
    await page.evaluate(() => (window as any).__driftholm.release('KeyW'));
    await adv(page, 30);
    const b = (await call(page, 'state')).player;
    const g = await page.evaluate(([x, z]) => (window as any).__driftholm.homeGround(x, z), [b.x, b.z]);
    walks.push({ moved: Math.hypot(b.x - a.x, b.z - a.z), gap: b.y - g, grounded: b.grounded });
  }
  log('M8 Laufen über das Relief', walks.map((w) => ({ m: +w.moved.toFixed(1), gap: +w.gap.toFixed(2), g: w.grounded })));
  for (const w of walks) {
    expect(w.moved).toBeGreaterThan(5);
    // Füße auf dem Netz (Kapselmitte über dem Boden, nicht durchgefallen, nicht schwebend)
    expect(w.gap).toBeGreaterThan(0.3);
    expect(w.gap).toBeLessThan(2.2);
  }
  expect(errors).toEqual([]);
});

test('M8 Runde 9 (?art=neu): Abbruchwand der Heimat – Gleiter-Collider folgt der sichtbaren Wand', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await boot(page, '?test&webgl&art=neu');
  const info = await call(page, 'artInfo');
  log('M8 Abbruchwand', info.homeGap);
  expect(Number.isFinite(info.homeGap.colliderExcess)).toBe(true);
  // Collider unter dem Rand höchstens 5 cm vor der sichtbaren Wandebene (vorher bis zu mehreren Metern)
  expect(info.homeGap.colliderExcess).toBeLessThanOrEqual(0.05);
  expect(errors).toEqual([]);
});
