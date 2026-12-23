/**
 * M7 Korrekturrunde – HUD-Zeilen im Auge des Sturms ohne Überlappung (QA-Befunde 15, 16): Wellenzeile „Phase 2/3 · Sturmträger“,
 * Bedrohungs-Leiste, Vorrang-Warnung „Abwehr wird knapp“ (#prio .peta), Energieleiste und Zeitschalter. Prüft die Textflächen
 * (Range-Rechtecke) statt der Container. Desktop 1280×720, Pixel 7 hoch/quer, 640×360. Aufnahmen (deviceScaleFactor 1) nach
 * HUDSHOTS (falls gesetzt) bzw. tests/e2e/screenshots/m7-hud-*.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, st, adv, advUntil, call, log } from './m3-qa-helpers';
import { overlap, type R } from './m6-helpers';

const M5 = TUNING.missions.m5;
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DIR = env.HUDSHOTS || SHOTS;
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };

async function toCarrier(page: Page) {
  expect(await call(page, 'winMission', 'm4')).toBe(true);
  expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
  await adv(page, 2);
  await call(page, 'setMissionPhase', 'attack');
  await adv(page, 2);
  let s: S = await st(page);
  for (let i = 0; i < 20 && s.mission.phase === 'attack'; i++) { await call(page, 'killAllEnemies'); await adv(page, 60); s = await st(page); }
  await advUntil(page, 's.carrier !== null', 60 * (M5.carrierDelay + 5), 10);
  await advUntil(page, "s.carrier.state === 'orbit'", 60 * 40, 10);
}

/** Textflächen und Bedienelemente oben; Warnzeile gesetzt (wie bei knapper Energie) */
async function rects(page: Page, eta: string) {
  return page.evaluate((eta) => {
    const pe = document.querySelector('#prio .peta') as HTMLElement;
    pe.textContent = eta;
    // M9 Q6: Kontextknopf (Touch) mit „Klappe“ am Steigschlot – darf die Warnzeile nicht überdecken
    const ib = document.querySelector('.tbtn-interact') as HTMLElement | null;
    if (ib && document.body.classList.contains('touch-mode')) { ib.textContent = 'Klappe'; ib.style.display = ''; }
    // ungünstigster Fall wie im QA-Bild: Energie fließt ab (Kreis-Symbol vor der Bilanz, zweistellig negativ)
    const flow = document.getElementById('energy-flow')!, net = document.getElementById('energy-net')!;
    flow.innerHTML = document.querySelector('#prio .pc .pi')?.innerHTML ?? '';
    net.textContent = '−12,9/s'; net.classList.add('neg');
    const vis = (e: Element | null) => { if (!e) return false; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
    const box = (e: Element) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    const text = (e: Element | null) => {
      if (!e || !vis(e) || !e.textContent) return null;
      const rg = document.createRange(); rg.selectNodeContents(e); const r = rg.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    const one = (q: string) => { const e = document.querySelector(q); return vis(e) ? box(e!) : null; };
    const many = (q: string) => [...document.querySelectorAll(q)].filter(vis).map((e) => ({ id: (e.id || e.className || e.tagName).toString().slice(0, 24), ...box(e) }));
    return {
      wave: text(document.getElementById('wave-line')), waveText: document.getElementById('wave-line')!.textContent,
      eta: text(pe), threat: one('#threat'), bar: one('#energy-barwrap'), net: one('#energy-net'), energy: one('#energy'),
      timeSwitch: one('.time-switch'), heart: one('#heart-medal'), prio: many('#prio .pc'), belt: one('#belt'), pause: one('.tbtn-pause'),
      ctxBtn: one('.tbtn-interact'),
    };
  }, eta);
}

async function check(page: Page, label: string) {
  const errors = await boot(page);
  await toCarrier(page);
  await adv(page, 3);
  for (const eta of ['Abwehr wird knapp', 'Speicher leer in 0:08']) {
    const r = await rects(page, eta);
    log(`HUD ${label} ${eta}`, r);
    expect(r.wave, `${label}: Wellenzeile sichtbar`).not.toBeNull();
    expect(r.waveText).toContain('Phase 2/3');
    expect(r.eta, `${label}: Warnzeile sichtbar`).not.toBeNull();
    expect(r.threat, `${label}: Bedrohungs-Leiste sichtbar`).not.toBeNull();
    const vw = page.viewportSize()!;
    const pairs: [string, R | null, string, R | null][] = [
      ['Warnzeile', r.eta, 'Wellenzeile', r.wave], ['Warnzeile', r.eta, 'Bedrohungs-Leiste', r.threat], ['Warnzeile', r.eta, 'Energieleiste', r.bar],
      ['Wellenzeile', r.wave, 'Bedrohungs-Leiste', r.threat], ['Wellenzeile', r.wave, 'Zeitschalter', r.timeSwitch], ['Energieleiste', r.bar, 'Zeitschalter', r.timeSwitch],
      ['Energie', r.energy, 'Zeitschalter', r.timeSwitch], ['Warnzeile', r.eta, 'Zeitschalter', r.timeSwitch], ['Wellenzeile', r.wave, 'Herz', r.heart],
      ['Warnzeile', r.eta, 'Herz', r.heart], ['Warnzeile', r.eta, 'Gürtel', r.belt], ['Wellenzeile', r.wave, 'Gürtel', r.belt], ['Warnzeile', r.eta, 'Pause', r.pause],
      ['Wellenzeile', r.wave, 'Pause', r.pause], ['Bedrohungs-Leiste', r.threat, 'Zeitschalter', r.timeSwitch], ['Bedrohungs-Leiste', r.threat, 'Herz', r.heart],
      ['Bedrohungs-Leiste', r.threat, 'Pause', r.pause], ['Bedrohungs-Leiste', r.threat, 'Gürtel', r.belt],
      ['Warnzeile', r.eta, 'Kontextknopf', r.ctxBtn], ['Wellenzeile', r.wave, 'Kontextknopf', r.ctxBtn], ['Bedrohungs-Leiste', r.threat, 'Kontextknopf', r.ctxBtn],
    ];
    for (const p of r.prio) pairs.push(['Kontextknopf', r.ctxBtn, `Vorrang ${p.id}`, p]);
    for (const p of r.prio) pairs.push(['Bedrohungs-Leiste', r.threat, `Vorrang ${p.id}`, p]);
    for (const p of r.prio) pairs.push(['Warnzeile', r.eta, `Vorrang ${p.id}`, p], ['Wellenzeile', r.wave, `Vorrang ${p.id}`, p]);
    for (const [an, a, bn, b] of pairs) if (a && b) expect(overlap(a, b), `${label} (${eta}): ${an} überlappt ${bn} ${JSON.stringify([a, b])}`).toBe(false);
    for (const [n, q] of [['Wellenzeile', r.wave], ['Warnzeile', r.eta]] as const) expect(q!.x >= 0 && q!.x + q!.w <= vw.width + 0.5, `${label}: ${n} im Bild`).toBe(true);
  }
  await rects(page, 'Abwehr wird knapp');
  await page.screenshot({ path: `${DIR}/m7-hud-${label}.png` });
  expect(errors).toEqual([]);
}

/** QA 17: Belohnung als Zeile in der Epilog-Tafel (kein Toast unter/neben der Tafel); Tafel und Knöpfe im Bild */
async function epilog(page: Page, label: string) {
  const errors = await boot(page);
  await toCarrier(page);
  expect(await call(page, 'campaignEnd')).toBe(true);
  await advUntil(page, "s.hud.overlay === 'epilog'", 60 * (TUNING.campaign.epilogDelay + 20), 10);
  await adv(page, 30);
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const p = document.getElementById('panel')!, b = p.getBoundingClientRect(), t = document.getElementById('toast')!;
    const tb = t.getBoundingClientRect();
    return { text: p.innerText, panel: { x: b.x, y: b.y, w: b.width, h: b.height }, toast: t.textContent, toastShown: t.classList.contains('show') && getComputedStyle(t).visibility !== 'hidden', toastBox: { x: tb.x, y: tb.y, w: tb.width, h: tb.height } };
  });
  const s: S = await st(page);
  log(`Epilog ${label}`, { panel: r.panel, toast: r.toastShown ? r.toast : '', rows: s.epilog.rows });
  expect(s.epilog.rows.some((q: string) => q.startsWith('Belohnung:'))).toBe(true);
  expect(r.text).toContain('Belohnung:');
  if (r.toastShown) {
    expect(r.toast).not.toContain('Belohnung');
    expect(overlap(r.toastBox, r.panel), `${label}: Toast liegt auf der Tafel`).toBe(false);
  }
  const vw = page.viewportSize()!;
  expect(r.panel.y >= -0.5 && r.panel.y + r.panel.h <= vw.height + 0.5, `${label}: Tafel im Bild`).toBe(true);
  await page.screenshot({ path: `${DIR}/m7-epilog-${label}.png` });
  expect(errors).toEqual([]);
}

test.describe('M7 HUD – Desktop', () => {
  test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  test('QA 15: 1280×720 – Warnzeile, Wellenzeile, Bedrohungs-Leiste getrennt', async ({ page }) => { test.setTimeout(180_000); await check(page, 'd1280'); });
  test('QA 15: 1024×640', async ({ page }) => { test.setTimeout(180_000); await page.setViewportSize({ width: 1024, height: 640 }); await check(page, 'd1024'); });
  test('QA 17: 1280×720 – Epilog', async ({ page }) => { test.setTimeout(180_000); await epilog(page, 'd1280'); });
});
test.describe('M7 HUD – Touch hoch', () => {
  test.use({ ...strip(devices['Pixel 7']), deviceScaleFactor: 1 });
  test('QA 16: Pixel 7 hoch – Energie und Wellenzeile frei vom Zeitschalter', async ({ page }) => { test.setTimeout(180_000); await check(page, 'p7h'); });
  test('QA 17: Pixel 7 hoch – Epilog mit Belohnung in der Tafel', async ({ page }) => { test.setTimeout(180_000); await epilog(page, 'p7h'); });
});
test.describe('M7 HUD – Touch quer', () => {
  test.use({ ...strip(devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } }), deviceScaleFactor: 1 });
  test('Pixel 7 quer', async ({ page }) => { test.setTimeout(180_000); await check(page, 'p7q'); });
  test('640×360', async ({ page }) => { test.setTimeout(180_000); await page.setViewportSize({ width: 640, height: 360 }); await check(page, 'q640'); });
  test('QA 17: Pixel 7 quer – Epilog', async ({ page }) => { test.setTimeout(180_000); await epilog(page, 'p7q'); });
  test('QA 17: 640×360 – Epilog', async ({ page }) => { test.setTimeout(180_000); await page.setViewportSize({ width: 640, height: 360 }); await epilog(page, 'q640'); });
});
