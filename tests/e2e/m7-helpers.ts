/**
 * M7 Stufe 1 – gemeinsame E2E-Hilfen (Desktop m7.spec.ts, Touch m7-touch.spec.ts): Böen-Vorwarnung am Ankerplatz F.
 * T3 (Teil Stufe 1): forceGust – Wimpel-Pfeil, Schlierenwand, Gleiter-Versatz, Figur am Boden/in der Luft; A9, A10, A17.
 */
import { expect, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, adv, advUntil, boot, call, log, st } from './m3-qa-helpers';

const G = TUNING.storm.gust;

/** Mission 3 gewonnen, Insel ankert an F (Sturmgürtel, Ruhe): Stufe 1 */
export async function toStormBelt(page: Page) {
  await call(page, 'winMission', 'm3');
  expect(await call(page, 'travelTo', 'F', { instant: true })).toBe('');
  await adv(page, 2);
  const s: S = await st(page);
  expect(s.storm.region).toBe('storm');
  expect(s.storm.level).toBe(1);
}

/** Böe aus 250° (Stärke 2) erzwingen, Vorwarnung zur Hälfte ansehen (Screenshot), Wimpel und Schlierenwand prüfen */
export async function gustWarning(page: Page, label: string) {
  // Überblendung der Sicht abwarten (A17: 4 s)
  await adv(page, Math.ceil(TUNING.storm.blendTime * 60) + 2);
  let s: S = await st(page);
  expect(s.storm.fog.near).toBeCloseTo(TUNING.storm.fog[1].near, 0);
  expect(s.storm.fog.far).toBeCloseTo(TUNING.storm.fog[1].far, 0);
  expect(s.storm.rain).toBeGreaterThan(0);
  expect(await call(page, 'forceGust', 250, 2)).toBe(true);
  await adv(page, Math.round(G.warn * 60 * 0.5));
  s = await st(page);
  expect(s.storm.gust.phase).toBe('warn');
  expect(s.storm.wall).toBe(G.streakWall);
  expect(s.storm.pennant.phase).toBe('warn');
  await page.waitForTimeout(400); // CSS-Einblendung des Pfeils (Echtzeit, 0,25 s)
  const pen = await page.evaluate(() => {
    const p = document.getElementById('wind-pennant')!, a = document.getElementById('gust-arrow')!;
    const r = p.getBoundingClientRect();
    return { cls: p.className, arrow: getComputedStyle(a).opacity, shown: getComputedStyle(p).display !== 'none' && r.width > 0, x: r.x, y: r.y, w: r.width, h: r.height };
  });
  // Touch: Ersatz-Wimpel rechts unter dem Zähler – sichtbar, überlappt keine Bedienelemente, Gürtel, Energiezeile oder Zähler
  const touchPen = await page.evaluate(() => {
    const g = document.getElementById('gust-touch')!;
    if (getComputedStyle(g).display === 'none') return null;
    const box = (e: Element) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    const others = ['#belt', '#energy', '#score-box', '#heart-medal', '#prio', '#touch .tb', '#touch button', '#time-display', '#wave-line']
      .flatMap((q) => [...document.querySelectorAll(q)])
      .filter((e) => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; })
      .map((e) => ({ id: (e.id || e.className || e.tagName).toString().slice(0, 30), ...box(e) }));
    return { me: box(g), others };
  });
  if (touchPen) {
    const ov = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    const vw = page.viewportSize()!;
    expect(touchPen.me.x >= 0 && touchPen.me.y >= 0 && touchPen.me.x + touchPen.me.w <= vw.width).toBe(true);
    for (const o of touchPen.others) expect(ov(touchPen.me, o), `${label}: Touch-Wimpel überlappt ${o.id}`).toBe(false);
    log(`Touch-Wimpel ${label}`, touchPen.me);
  }
  log(`Wimpel ${label}`, pen);
  expect(pen.cls).toContain('gust-warn');
  // Pfeil: Klasse sofort, Deckkraft erst nach der CSS-Überblendung (Echtzeit) – auf das Ende warten statt einmal zu lesen
  if (pen.shown) {
    await expect.poll(() => page.evaluate(() => Number(getComputedStyle(document.getElementById('gust-arrow')!).opacity)), { timeout: 5000 })
      .toBeGreaterThan(0.5);
  }
  await page.screenshot({ path: `${SHOTS}/m7-gust-${label}.png` });
  return pen;
}

/** A10: Vorwarnung 2,5 s ± 1 Frame, Böe 3 s; Beschleunigungen Gleiter 6 ± 0,1 (Stufe 2), Figur am Boden 0 */
export async function gustTiming(page: Page) {
  expect(await call(page, 'forceGust', 250, 2)).toBe(true);
  const warnFrames = await advUntil(page, "s.storm.gust.phase === 'blow'", 400);
  expect(Math.abs(warnFrames - G.warn * 60)).toBeLessThanOrEqual(1);
  await adv(page, 60);
  const s: S = await st(page);
  expect(s.storm.gust.env).toBeCloseTo(1, 5);
  expect(Math.abs(s.storm.gust.accel - TUNING.storm.levels[2].gustAccel)).toBeLessThanOrEqual(0.1);
  // Figur steht: keine Wirkung
  expect(s.player.grounded).toBe(true);
  expect(s.storm.player.gust).toBe(0);
  const blowFrames = await advUntil(page, "s.storm.gust.phase === 'idle'", 400);
  expect(Math.abs(blowFrames + 60 - G.duration * 60)).toBeLessThanOrEqual(1);
}

export async function tapAt(page: Page, x: number, y: number) { await page.touchscreen.tap(x, y); await adv(page, 2); }
export async function tapEl(page: Page, sel: string) {
  const b = (await page.locator(sel).first().boundingBox())!;
  await tapAt(page, b.x + b.width / 2, b.y + b.height / 2);
}

/** A1/A2: Startbildschirm ohne ?test – HUD unsichtbar, Treffer in #start; nach dem Tipp HUD sichtbar */
export async function startScreen(page: Page, label: string, touch: boolean) {
  const errors = await boot(page, '?webgl');
  let s: S = await st(page);
  expect(s.startScreen).toEqual({ visible: true, hudHidden: true });
  const vis = await page.evaluate(() => ['#belt', '#hud', '#touch', '#toast'].map((q) => { const e = document.querySelector(q); return e ? getComputedStyle(e).visibility : 'none'; }));
  expect(vis, `${label}: #belt/#hud/#touch/#toast unsichtbar`).toEqual(['hidden', 'hidden', 'hidden', 'hidden']);
  const hits = await page.evaluate(() => {
    const mid = (q: string) => { const r = document.querySelector(q)!.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; };
    const inStart = (p: { x: number; y: number }) => { const e = document.elementFromPoint(p.x, p.y); return !!e && !!e.closest('#start'); };
    const belt = mid('#belt'), h1 = mid('#start h1');
    return { belt, h1, beltIn: belt.w > 0 && belt.h > 0 ? inStart(belt) : null, h1In: inStart(h1) };
  });
  log(`A1 ${label}`, hits);
  expect(hits.h1In, `${label}: h1-Mitte liegt in #start`).toBe(true);
  // Gürtel ist gemessen (Layout läuft weiter) und seine Mitte trifft den Startbildschirm, nicht das HUD
  expect(hits.beltIn, `${label}: Gürtel-Mitte liegt in #start`).toBe(true);
  // M7 Stufe 2 (Lead-Punkt 3): Untertitel und Hilfezeilen mit Rand, zentriert (Hochformat klebte am linken Rand).
  // Titelbild: im Querformat steht das Menü als Spalte links (Insel rechts frei) – zentriert in der Inhaltsbox von #start
  const pad = await page.evaluate(() => {
    const st = document.getElementById('start')!, cs = getComputedStyle(st), sr = st.getBoundingClientRect();
    const boxL = sr.left + parseFloat(cs.paddingLeft), boxR = sr.right - parseFloat(cs.paddingRight);
    return [...document.querySelectorAll('#start p')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => {
      const rg = document.createRange(); rg.selectNodeContents(e); const r = rg.getBoundingClientRect();
      // Rand zum Bildschirm (l, r) und Lage in der Menüspalte (cl, cr)
      return { t: (e.textContent ?? '').slice(0, 20), l: r.left, r: window.innerWidth - r.right, cl: r.left - boxL, cr: boxR - r.right };
    });
  });
  for (const q of pad) {
    expect(q.l, `${label}: „${q.t}“ links mit Rand`).toBeGreaterThanOrEqual(12);
    expect(q.r, `${label}: „${q.t}“ rechts mit Rand`).toBeGreaterThanOrEqual(12);
    expect(Math.abs(q.cl - q.cr), `${label}: „${q.t}“ zentriert in der Menüspalte`).toBeLessThanOrEqual(24);
  }
  // Titelbild sichtbar, Menü links über dem Himmel (Querformat) bzw. oben (Hochformat)
  const art = await page.evaluate(() => {
    const a = document.getElementById('title-art')!, img = a.querySelector('img')!, go = document.getElementById('start-go')!.getBoundingClientRect();
    return { vis: getComputedStyle(a).visibility, src: img.currentSrc, goX: go.left + go.width / 2, goY: go.top + go.height / 2, w: innerWidth, h: innerHeight };
  });
  expect(art.vis, `${label}: Titelbild sichtbar`).toBe('visible');
  expect(art.src, `${label}: Titelbild als WebP`).toMatch(/titel-(quer|hoch)-\d+.*\.webp$/);
  if (art.w > art.h) expect(art.goX, `${label}: Menü links`).toBeLessThan(art.w / 2);
  else expect(art.goY, `${label}: Menü oben`).toBeLessThan(art.h / 2);
  await page.screenshot({ path: `${SHOTS}/m7-start-${label}.png` });
  // A3: Einstellungen vom Startbildschirm geöffnet und geschlossen – HUD bleibt verborgen
  if (touch) await tapEl(page, '#opt-settings'); else { await page.click('#opt-settings'); await adv(page, 2); }
  expect((await st(page)).settingsMenu.open).toBe(true);
  expect((await st(page)).startScreen.hudHidden).toBe(true);
  if (touch) await tapEl(page, '#settings .st-back'); else { await page.click('#settings .st-back'); await adv(page, 2); }
  s = await st(page);
  expect(s.settingsMenu.open).toBe(false);
  expect(s.startScreen).toEqual({ visible: true, hudHidden: true });
  // A2: Spielstart – HUD sichtbar
  if (touch) await tapEl(page, '#start-go');
  else { await page.evaluate(() => (document.getElementById('start-go') as HTMLElement).click()); await adv(page, 2); }
  await page.waitForFunction(() => !document.body.classList.contains('at-start'), null, { timeout: 5_000 }).catch(() => {});
  if (!touch && (await st(page)).startScreen.visible) {
    // Desktop: der Start wartet auf den Pointer-Lock (headless ohne Geste) – Fortsetzen wie die Pause
    await page.keyboard.press('KeyP'); await adv(page, 2);
  }
  s = await st(page);
  expect(s.startScreen).toEqual({ visible: false, hudHidden: false });
  // Titelbild nach dem Start ausgeblendet (weich, Ende der Überblendung abwarten)
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.getElementById('title-art')!).visibility), { timeout: 10_000 }).toBe('hidden');
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('belt')!).visibility)).toBe('visible');
  expect(errors).toEqual([]);
}

