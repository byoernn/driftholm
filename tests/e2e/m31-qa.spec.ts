/**
 * QA M3.1 (unabhängige Abnahme, Desktop/Gamepad): Energie-Vorrang, zweistufige Vorwarnung, Ticken, Toast-Reihenfolge,
 * Pause, Checkpoint, Tafeln, Zeitlupe, Gleiter, Randfälle, Leistung. Spezifikation docs/specs/M3-1-energie.md, Bericht docs/qa/M3-1.md.
 * Alle Tests sammeln pageerror + console.error (boot) und prüfen am Ende []. Messwerte als [QA]-Zeilen.
 *
 * Ticken/Klänge: headless startet kein Ton ohne Geste – P, P (Pause/Fortsetzen) ruft sfx.start(); eine Init-Sonde zählt jeden
 * Oszillator, dessen Frequenz auf 1150 Hz (warnTick) bzw. die Drossel-Grundtöne gesetzt wird.
 */
import { test, expect, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, boot, st, adv, advQ, call, tap, press, release, advUntil, log, enterTurret, launch, finishWave, fakePad, padTap, reload, nearSocket } from './m3-qa-helpers';

const SHOTS = 'tests/e2e/screenshots'; // Auswahl verkleinert in docs/qa/m31-shots
const PR = TUNING.energy.priority;
const CI = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI;
const CIRC = ['defense', 'shield', 'maintenance'] as const;

/** Zählt Klänge: warnTick (1150 Hz), Drossel-Töne (Grundton fallend) */
async function audioProbe(page: Page) {
  await page.addInitScript(() => {
    const w = window as any;
    w.__ticks = 0; w.__throttleDown = 0; w.__osc = 0;
    const down = new Set([523, 440, 349]);
    const proto = (window as any).BaseAudioContext?.prototype ?? AudioContext.prototype;
    const orig = proto.createOscillator;
    proto.createOscillator = function (this: AudioContext) {
      const o = orig.call(this) as OscillatorNode;
      w.__osc++;
      const sv = o.frequency.setValueAtTime.bind(o.frequency);
      let first = true;
      o.frequency.setValueAtTime = ((v: number, t: number) => {
        if (first) { first = false; if (v === 1150) w.__ticks++; else if (down.has(v) && o.type === 'triangle') w.__throttleDown++; }
        return sv(v, t);
      }) as typeof o.frequency.setValueAtTime;
      return o;
    };
  });
}
const ticks = (page: Page): Promise<number> => page.evaluate(() => (window as any).__ticks);
/** Ton einschalten: Pause und Fortsetzen (resume → sfx.start()) */
async function startAudio(page: Page) {
  await tap(page, 'KeyP');
  await adv(page, 2);
  await tap(page, 'KeyP');
  await adv(page, 2);
  expect((await st(page)).paused).toBe(false);
}

type Ev = { t: number; k: string; c?: string; v?: unknown };
type RunLog = { samples: { t: number; free: number; eta: string; rank1: string; warn: string }[]; frames: number; simMs: number; simMsMax: number; ev: Ev[]; toasts: { t: number; text: string }[]; tickNoWarn: number; ticks: number; warnFrames: Record<string, number>; preFrames: Record<string, number>; phase: string; minFree: number };
/**
 * Bild für Bild (1×, dt 1/60) bis `stop` wahr ist; protokolliert Flanken von pre/warn/throttled/active je Kreis, Phasenwechsel,
 * Toasts, Ticks (Echtzeit) und die reine Simulationszeit je Bild (ohne state()).
 */
async function runLog(page: Page, maxFrames: number, stop: string): Promise<RunLog> {
  return page.evaluate(([maxFrames, stop]) => {
    const d = (window as any).__driftholm, w = window as any;
    const f = new Function('s', `return (${stop});`) as (s: any) => boolean;
    const C = ['defense', 'shield', 'maintenance'];
    const prev: Record<string, any> = {};
    const ev: any[] = [], toasts: any[] = [], samples: any[] = [];
    const warnFrames: Record<string, number> = { defense: 0, shield: 0, maintenance: 0 }, preFrames: Record<string, number> = { defense: 0, shield: 0, maintenance: 0 };
    let simMs = 0, simMsMax = 0, lastToast = '', lastPhase = '', tickNoWarn = 0, minFree = Infinity;
    let tk = w.__ticks ?? 0;
    const t0all = w.__ticks ?? 0;
    let i = 0;
    for (; i < (maxFrames as number); i++) {
      const t0 = performance.now();
      d.advanceQuiet(1, 1 / 60);
      const ms = performance.now() - t0;
      simMs += ms; if (ms > simMsMax) simMsMax = ms;
      const s = d.state();
      const t = +(i / 60).toFixed(3);
      minFree = Math.min(minFree, s.energy.free);
      if (s.mission.phase !== lastPhase) { ev.push({ t, k: 'phase', v: s.mission.phase }); lastPhase = s.mission.phase; }
      let anyWarn = false;
      for (const c of C) {
        const k = s.energy.circles[c];
        if (k.warn) { warnFrames[c]++; anyWarn = true; }
        if (k.pre) preFrames[c]++;
        const p = prev[c] ?? {};
        for (const key of ['pre', 'warn', 'throttled', 'active']) if (!!k[key] !== !!p[key]) ev.push({ t, k: key + (k[key] ? '+' : '-'), c, v: key === 'warn' && k.warn ? +(k.eta ?? -1).toFixed(1) : +s.energy.free.toFixed(1) });
        prev[c] = { pre: k.pre, warn: k.warn, throttled: k.throttled, active: k.active };
      }
      const nt = w.__ticks ?? 0;
      if (nt > tk && !anyWarn) tickNoWarn += nt - tk;
      tk = nt;
      if (i % 30 === 0 && anyWarn) samples.push({ t, free: +s.energy.free.toFixed(1), eta: s.hud.priority.eta, rank1: s.energy.priority, warn: C.filter((c) => s.energy.circles[c].warn).map((c) => c[0] + ':' + (s.energy.circles[c].eta ?? -1).toFixed(1)).join(' ') });
      if (s.hud.toast && s.hud.toast !== lastToast) toasts.push({ t, text: s.hud.toast });
      lastToast = s.hud.toast;
      if (f(s)) break;
    }
    return { samples, frames: i + 1, simMs: simMs / (i + 1), simMsMax, ev, toasts, tickNoWarn, ticks: (w.__ticks ?? 0) - t0all, warnFrames, preFrames, phase: d.state().mission.phase, minFree };
  }, [maxFrames, stop] as const);
}
/** Auswertung: je Kreis Warn-Episoden (Stufe 2), Drosselungen (active+), Vorlauf und Fehlalarme (keine Drosselung ≤ 20 s nach Ende) */
function analyse(r: RunLog) {
  const out: Record<string, { warnEp: number; warnS: number; preS: number; throttles: number; leads: number[]; falseEp: number; falseS: number }> = {};
  for (const c of CIRC) {
    const eps: { a: number; b: number }[] = [];
    let open = -1;
    for (const e of r.ev) if (e.c === c && e.k === 'warn+') open = e.t; else if (e.c === c && e.k === 'warn-' && open >= 0) { eps.push({ a: open, b: e.t }); open = -1; }
    if (open >= 0) eps.push({ a: open, b: r.frames / 60 });
    const thr = r.ev.filter((e) => e.c === c && e.k === 'active+').map((e) => e.t);
    const leads = thr.map((t) => { const ep = [...eps].reverse().find((q) => q.a <= t + 1e-6); return ep && ep.b >= t - 0.2 ? +(t - ep.a).toFixed(1) : -1; });
    const fal = eps.filter((q) => !thr.some((t) => t >= q.a && t <= q.b + 20));
    out[c] = { warnEp: eps.length, warnS: +(r.warnFrames[c] / 60).toFixed(1), preS: +(r.preFrames[c] / 60).toFixed(1), throttles: thr.length, leads, falseEp: fal.length, falseS: +fal.reduce((a, q) => a + q.b - q.a, 0).toFixed(1) };
  }
  return out;
}
/** Nachbesserung 2 (F1): angezeigte Rang-1-Zahl steigt in aufeinanderfolgenden Proben (0,5 s) nie */
function noCountdownJump(r: RunLog) {
  let lastN = Infinity, lastT = -1;
  for (const q of r.samples) {
    const m = q.eta.match(/(\d+):(\d\d)/);
    if (!m) { lastN = Infinity; continue; }
    const n = +m[1] * 60 + +m[2];
    if (q.t - lastT <= 0.5 + 1e-6) expect(n, `Zahl bei ${q.t} s`).toBeLessThanOrEqual(lastN);
    lastN = n; lastT = q.t;
  }
}
/** Welle läuft (Kampf), Gegner ohne KI, Mission angehalten */
async function combatCalm(page: Page, wave = 1) {
  await call(page, 'startWave', wave, { skipWarning: true });
  await call(page, 'setEnemyAI', false);
  await call(page, 'killAllEnemies');
  await call(page, 'pauseMission');
  await adv(page, 2);
  expect((await st(page)).mission.phase).toBe('attack');
}
/** Rang-1-Vorwarnung herbeiführen: Schild vor, 2 Kuppeln, kein Wind, 30 E → Bilanz ≈ −1,5 E/s */
async function rank1Warn(page: Page) {
  await call(page, 'setWind', 0);
  await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
  await call(page, 'build', 6, 'pylon', 'crystal', { instant: true, free: true });
  await call(page, 'setPriority', 'shield');
  await call(page, 'setEnergy', 25);
  const n = await advUntil(page, 's.energy.circles.shield.warn', 20 * 60, 6);
  expect(n, 'Vorwarnung Schild').toBeGreaterThanOrEqual(0);
}
const FESTUNG: [number, string][] = [[2, 'turret'], [5, 'turret'], [3, 'pylon'], [6, 'pylon'], [4, 'windmill'], [7, 'generator']];

test.describe('QA M3.1 – Vorwarnung, Ticken, Toasts in echten Wellen', () => {
  test('QA31-1 Festung W5 natürlich (Abwehr vor): Stufe 1/2, Ticken nur mit Warnung, Fehlalarm-Zeit, Sim-ms je Bild; Sieg beendet das Ticken, kein „Energie war knapp“', async ({ page }) => {
    test.setTimeout(400_000);
    test.skip(CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    await audioProbe(page);
    const errors = await boot(page);
    await call(page, 'setAutoMaintenance', true);
    await call(page, 'setCalmRules', true);
    for (const [id, type] of FESTUNG) expect(await call(page, 'build', id, type, 'crystal', { instant: true, free: true })).toBe(true);
    await call(page, 'setEnergy', 200);
    await startAudio(page);
    expect(await page.evaluate(() => (window as any).__osc)).toBeGreaterThanOrEqual(0);
    await call(page, 'startWave', 5);
    const r = await runLog(page, 220 * 60, "s.mission.phase !== 'warning' && s.mission.phase !== 'attack'");
    const a = analyse(r);
    log('QA31-1 Phase / Bilder / Sim-ms Ø / max', [r.phase, r.frames, r.simMs.toFixed(3), r.simMsMax.toFixed(2)]);
    log('QA31-1 Kreise', a);
    log('QA31-1 Ticks gesamt / ohne Warnung / min frei', [r.ticks, r.tickNoWarn, r.minFree.toFixed(1)]);
    log('QA31-1 Ereignisse', r.ev.filter((e) => e.k !== 'pre+' && e.k !== 'pre-').slice(0, 60));
    log('QA31-1 Toasts', r.toasts);
    log('QA31-1 Proben während Stufe 2 (alle 0,5 s)', r.samples);
    expect(r.phase).toBe('won');
    expect(r.tickNoWarn, 'Ticken nur bei Stufe 2').toBe(0);
    noCountdownJump(r);
    for (const c of CIRC) expect(a[c].warnEp, `Stufe-2-Einsätze ${c}`).toBeLessThanOrEqual(1);
    // Ticken ≈ 2 Hz während der Warnzeit (Summe aller Kreise ist eine Obergrenze – das Ticken ist eins für alle)
    const warnAny = Math.max(...CIRC.map((c) => a[c].warnS));
    expect(r.ticks).toBeLessThanOrEqual(Math.ceil(CIRC.reduce((s, c) => s + a[c].warnS, 0) * PR.tickHz) + CIRC.reduce((s, c) => s + a[c].warnEp, 0) + 1);
    if (warnAny > 2) expect(r.ticks).toBeGreaterThan(0);
    // Sieg: Tafel steht, kein Ticken mehr, keine Knapp-Meldung
    const t0 = await ticks(page);
    await adv(page, 240);
    const s = await st(page);
    expect(s.hud.overlay).toBe('victory');
    expect(await ticks(page)).toBe(t0);
    expect(CIRC.some((c) => s.energy.circles[c].warn || s.energy.circles[c].pre)).toBe(false);
    expect(r.toasts.some((q) => q.text.startsWith('Energie war knapp'))).toBe(false);
    await page.screenshot({ path: `${SHOTS}/qa31-1-sieg.png` });
    await call(page, 'victoryChoice', 'continue');
    await adv(page, 300);
    const s2 = await st(page);
    expect(s2.hud.toast.startsWith('Energie war knapp')).toBe(false);
    expect(await ticks(page)).toBe(t0);
    expect(errors).toEqual([]);
  });

  test('QA31-2 Knappe Festung W4 natürlich (kein Erzeuger, 100 E): jede Drosselung mit Stufe-2-Vorlauf, Wellenende-Toasts in Reihenfolge, „Energie war knapp“ genau 1×, Hinweis 1×', async ({ page }) => {
    test.setTimeout(400_000);
    test.skip(CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    await audioProbe(page);
    const errors = await boot(page);
    await call(page, 'setAutoMaintenance', true);
    await call(page, 'setCalmRules', true);
    for (const [id, type] of FESTUNG.slice(0, 4)) expect(await call(page, 'build', id, type, 'crystal', { instant: true, free: true })).toBe(true);
    await call(page, 'setEnergy', 100);
    await startAudio(page);
    await call(page, 'startWave', 4);
    const r = await runLog(page, 220 * 60, "s.mission.phase === 'calm' && s.mission.timer < 70");
    const a = analyse(r);
    log('QA31-2 Phase / Bilder / min frei', [r.phase, r.frames, r.minFree.toFixed(1)]);
    log('QA31-2 Kreise', a);
    log('QA31-2 Ticks gesamt / ohne Warnung', [r.ticks, r.tickNoWarn]);
    log('QA31-2 Ereignisse', r.ev.filter((e) => e.k !== 'pre+' && e.k !== 'pre-'));
    log('QA31-2 Toasts', r.toasts);
    log('QA31-2 Proben während Stufe 2 (alle 0,5 s)', r.samples);
    expect(r.phase).toBe('calm');
    expect(r.tickNoWarn).toBe(0);
    const throttles = CIRC.reduce((s, c) => s + a[c].throttles, 0);
    expect(throttles, 'Szenario drosselt').toBeGreaterThan(0);
    // erste Drosselung je Kreis mit Stufe-2-Vorlauf; danach tickt Stufe 2 dieses Kreises bis Wellenende nicht mehr (F2 – der
    // gedrosselte Zustand ist sichtbar)
    for (const c of CIRC) if (a[c].leads.length) expect(a[c].leads[0], `Vorlauf Stufe 2 vor Drosselung ${c}`).toBeGreaterThanOrEqual(6);
    for (const c of CIRC) expect(a[c].warnEp, `Stufe-2-Einsätze ${c}`).toBeLessThanOrEqual(1);
    noCountdownJump(r);
    // Toasts: Vorwarnungs-Toast nennt den Vorrang, Drossel-Toast je Kreis 1×, Hinweis 1×
    const texts = r.toasts.map((q) => q.text);
    expect(texts.some((t) => t === 'Räuber im Anflug · Vorrang: Abwehr [V]')).toBe(true);
    expect(texts.filter((t) => t === '[T] Zeitlupe · [V] Vorrang wechseln').length).toBe(1);
    for (const n of ['Abwehr', 'Schild', 'Wartung']) expect(texts.filter((t) => t.startsWith(`${n} gedrosselt`)).length).toBeLessThanOrEqual(1);
    const i0 = texts.findIndex((t) => t === 'Welle 4 überstanden');
    expect(i0).toBeGreaterThanOrEqual(0);
    expect(texts[i0 + 1]).toMatch(/^Belohnung/);
    const after = texts.slice(i0);
    expect(after.filter((t) => t === 'Energie war knapp – mehr Erzeuger bauen').length).toBe(1);
    expect(after.some((t) => t.includes('gedrosselt') || t.includes('Zeitlupe'))).toBe(false);
    expect(texts.filter((t) => t === 'Energie war knapp – mehr Erzeuger bauen').length).toBe(1);
    // restliche Ruhe: kein zweites Mal, kein Ticken
    const t0 = await ticks(page);
    const r2 = await runLog(page, 40 * 60, 'false');
    expect(r2.toasts.filter((q) => q.text.startsWith('Energie war knapp')).length).toBe(0);
    expect(await ticks(page)).toBe(t0);
    await page.screenshot({ path: `${SHOTS}/qa31-2-ruhe.png` });
    expect(errors).toEqual([]);
  });

  test('QA31-3 Langer Kampf ohne Folge: 60 s Gegner in Reichweite bei reichlich Speicher – Stufe 2 tickt nicht dauerhaft', async ({ page }) => {
    test.setTimeout(300_000);
    test.skip(CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    await audioProbe(page);
    const errors = await boot(page);
    for (const [id, type] of FESTUNG) await call(page, 'build', id, type, 'crystal', { instant: true, free: true });
    await call(page, 'setEnergy', 200);
    await startAudio(page);
    await combatCalm(page, 3);
    // Ziele ohne KI, nachgeliefert, sobald einer fällt: Dauerfeuer 60 s
    const res = await page.evaluate(() => {
      const d = (window as any).__driftholm, w = window as any;
      const h = d.state().heart;
      const t0 = w.__ticks;
      let warn = 0, pre = 0, thr = 0, minFree = Infinity, spawned = 0;
      for (let i = 0; i < 60 * 60; i++) {
        d.advanceQuiet(1, 1 / 60);
        const s = d.state();
        if (s.enemies.length < 2) { const a = spawned++ * 1.3; d.spawnEnemy(spawned % 2 ? 'swarmer' : 'bomber', { x: h.x + Math.cos(a) * 40, y: h.y + 30, z: h.z + Math.sin(a) * 40 }); }
        if (s.energy.circles.defense.warn) warn++;
        if (s.energy.circles.defense.pre) pre++;
        if (s.energy.circles.defense.throttled) thr++;
        minFree = Math.min(minFree, s.energy.free);
      }
      return { warnS: warn / 60, preS: pre / 60, thrS: thr / 60, ticks: w.__ticks - t0, minFree, spawned, shots: d.state().turrets.map((t: any) => t.shotsFired) };
    });
    log('QA31-3 Dauerfeuer 60 s: Stufe 2 s / Stufe 1 s / gedrosselt s / Ticks / min frei / Schüsse', res);
    // Ticken nur, wenn die Drosselung tatsächlich naht: ohne Drosselung höchstens ein kurzer Einsatz
    if (res.thrS === 0) expect(res.warnS, 'Stufe 2 ohne Folge').toBeLessThanOrEqual(15);
    expect(errors).toEqual([]);
  });
});

test.describe('QA M3.1 – Pause, Tafeln, Checkpoint', () => {
  test('QA31-4 Pause friert alles ein: kein Ticken, Energie/Prognose/Toast stehen; nach Fortsetzen wieder 2 Hz', async ({ page }) => {
    await audioProbe(page);
    const errors = await boot(page);
    await startAudio(page);
    await combatCalm(page);
    await rank1Warn(page);
    // 2 s laufen lassen → ≈ 4 Ticks
    let t0 = await ticks(page);
    await adv(page, 120);
    const running = (await ticks(page)) - t0;
    const s0 = await st(page);
    log('QA31-4 Ticks in 2 s / Text', [running, s0.hud.priority.eta]);
    expect(running).toBeGreaterThanOrEqual(3);
    expect(running).toBeLessThanOrEqual(5);
    // Pause
    await tap(page, 'KeyP');
    t0 = await ticks(page);
    const a = await st(page);
    await adv(page, 300);
    const b = await st(page);
    log('QA31-4 Pause 5 s: Ticks / E vorher-nachher / eta', [(await ticks(page)) - t0, a.energy.stored.toFixed(3), b.energy.stored.toFixed(3), a.hud.priority.eta, b.hud.priority.eta]);
    expect(b.paused).toBe(true);
    expect((await ticks(page)) - t0).toBe(0);
    expect(b.energy.stored).toBe(a.energy.stored);
    expect(b.energy.circles.shield.eta).toBe(a.energy.circles.shield.eta);
    expect(b.hud.priority.eta).toBe(a.hud.priority.eta);
    expect(b.time).toBe(a.time);
    // V in der Pause wirkt nicht
    await tap(page, 'KeyV');
    await press(page, 'Pad8'); await adv(page, 1); await release(page, 'Pad8'); await adv(page, 1);
    expect((await st(page)).energy.priority).toBe('shield');
    await page.screenshot({ path: `${SHOTS}/qa31-4-pause.png` });
    await tap(page, 'KeyP');
    t0 = await ticks(page);
    await adv(page, 60);
    const resumed = (await ticks(page)) - t0;
    log('QA31-4 Ticks 1 s nach Fortsetzen', resumed);
    expect(resumed).toBeGreaterThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test('QA31-5 Niederlage während der Vorwarnung: Ticken endet mit der Sequenz, kein „Energie war knapp“; Wiederholen stellt Vorrang des Checkpoints her', async ({ page }) => {
    test.setTimeout(150_000);
    await audioProbe(page);
    const errors = await boot(page);
    await call(page, 'setAutoMaintenance', true);
    await call(page, 'setCalmRules', true);
    await startAudio(page);
    // natürliche Vorwarnung mit Vorrang Schild → Checkpoint
    await call(page, 'setPriority', 'shield');
    await call(page, 'startWave', 1);
    await adv(page, 2);
    let s = await st(page);
    expect(s.mission.phase).toBe('warning');
    expect(s.mission.checkpoint).toBe(true);
    // in der Vorwarnung umgestellt (genau der Moment, den der Toast „Vorrang: … [V]“ anregt)
    await tap(page, 'KeyV');
    expect((await st(page)).energy.priority).toBe('maintenance');
    await call(page, 'setEnemyAI', false);
    await call(page, 'setMissionPhase', 'attack');
    await adv(page, 2);
    await call(page, 'pauseMission');
    await call(page, 'killAllEnemies');
    await call(page, 'setPriority', 'shield');
    await rank1Warn(page);
    // erst gedrosselt (energyShort-Kandidat), dann wieder Warnung
    await call(page, 'setEnergy', 0);
    await adv(page, 30);
    expect((await st(page)).energy.circles.shield.throttled).toBe(true);
    await call(page, 'setEnergy', 30);
    await advUntil(page, 's.energy.circles.shield.warn', 20 * 60, 6);
    s = await st(page);
    log('QA31-5 vor Niederlage: warn / eta', [s.energy.circles.shield.warn, s.hud.priority.eta]);
    await call(page, 'resumeMission');
    const t0 = await ticks(page);
    await call(page, 'setHeartHp', 0);
    const toasts: string[] = [];
    for (let i = 0; i < 40; i++) { await adv(page, 6); const q = await st(page); if (q.hud.toast && !toasts.includes(q.hud.toast)) toasts.push(q.hud.toast); }
    s = await st(page);
    log('QA31-5 Ticks in der Sequenz / Toasts / Tafel', [(await ticks(page)) - t0, toasts, s.hud.overlay]);
    expect((await ticks(page)) - t0).toBeLessThanOrEqual(1);
    await advUntil(page, "s.hud.overlay === 'defeat'", 400);
    s = await st(page);
    expect(s.hud.overlay).toBe('defeat');
    expect(s.hud.priority.visible).toBe(false);
    expect(CIRC.some((c) => s.energy.circles[c].warn)).toBe(false);
    const t1 = await ticks(page);
    await adv(page, 120);
    expect(await ticks(page)).toBe(t1);
    // V/View auf der Tafel: wirkt nicht
    await tap(page, 'KeyV');
    await press(page, 'Pad8'); await adv(page, 1); await release(page, 'Pad8'); await adv(page, 1);
    expect((await st(page)).energy.priority).toBe('shield');
    await page.screenshot({ path: `${SHOTS}/qa31-5-niederlage.png` });
    expect(await call(page, 'defeatChoice', 'retry')).toBe(true);
    const afterRetry: string[] = [];
    for (let i = 0; i < 60; i++) { await adv(page, 6); const q = await st(page); if (q.hud.toast && !afterRetry.includes(q.hud.toast)) afterRetry.push(q.hud.toast); if (q.hud.toast && !toasts.includes(q.hud.toast)) toasts.push(q.hud.toast); }
    log('QA31-5 Toasts nach „Welle wiederholen“ (6 s)', afterRetry);

    s = await st(page);
    log('QA31-5 nach Wiederholen: Phase / Vorrang / Toasts', [s.mission.phase, s.energy.priority, toasts]);
    expect(s.mission.phase).toBe('warning');
    expect(toasts.some((t) => t.startsWith('Energie war knapp'))).toBe(false);
    // Vorrang = zuletzt gewählte Stellung (Nachbesserung 2, F3): zuletzt Schild (V in der Vorwarnung → Wartung, danach Schild)
    expect(s.energy.priority).toBe('shield');
    expect(toasts.some((t) => t === 'Räuber im Anflug · Vorrang: Schild [V]')).toBe(true);
    expect(errors).toEqual([]);
    // F4 (behoben in Nachbesserung 2): veraltete Kampf-Hinweise der verlorenen Welle gehören nicht in die neue Vorwarnung
    expect(afterRetry.some((t) => t.includes('gedrosselt') || t.includes('Zeitlupe'))).toBe(false);
  });

  test('QA31-6 Speichern/Laden mitten im Kampf mit Vorrang und Dämpfungsschuld (Checkpoint, ?save)', async ({ page }) => {
    test.setTimeout(150_000);
    const Q = '?test&webgl&save';
    const errors = await boot(page, Q + '&fresh');
    const raw = async () => JSON.parse((await page.evaluate(() => localStorage.getItem('driftholm.save.v1')))!);
    // Ruhe: Wahl wird ohne explizites save() geschrieben (saveDirty)
    await tap(page, 'KeyV');
    await tap(page, 'KeyV');
    expect((await st(page)).energy.priority).toBe('maintenance');
    await adv(page, 5);
    expect((await raw()).priority).toBe('maintenance');
    await reload(page, Q);
    expect((await st(page)).energy.priority).toBe('maintenance');
    // Vorwarnung → Checkpoint mit Wartung
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'setEnergy', 60);
    await call(page, 'resumeMission');
    await call(page, 'setMissionPhase', 'calm', 0.2);
    await advQ(page, 30);
    expect((await st(page)).mission.phase).toBe('warning');
    const cp = (await raw()).checkpoint;
    expect(cp.priority).toBe('maintenance');
    const cpE = cp.energy ?? cp.stored;
    log('QA31-6 Checkpoint: Vorrang / Energie', [cp.priority, cpE]);
    await advQ(page, 16 * 60);
    expect((await st(page)).mission.phase).toBe('attack');
    await call(page, 'setEnemyAI', false);
    // Angriff: Schild vor, Speicher leer, Bombe unter der Kuppel → Schuld
    await call(page, 'setPriority', 'shield');
    await call(page, 'setEnergy', 0);
    await adv(page, 30);
    await call(page, 'damageHeart', 60);
    await adv(page, 1);
    let s = await st(page);
    log('QA31-6 Schuld nach Treffer (credit Schild) / frei', [s.energy.circles.shield.credit.toFixed(3), s.energy.free.toFixed(3)]);
    const live = await raw();
    log('QA31-6 Speicher im Angriff: Vorrang / Phase-Feld', [live.priority, live.mission?.phase]);
    // Vorrang ist eine Spielerentscheidung (Nachbesserung 2, F3): der gespeicherte Checkpoint trägt die zuletzt gewählte Stellung
    expect(live.checkpoint.priority).toBe('shield');
    expect(live.mission?.phase).toBe('warning');
    // Neuladen (pagehide) → Welle beginnt erneut beim Checkpoint
    await reload(page, Q);
    s = await st(page);
    log('QA31-6 nach Neuladen: Phase / Vorrang / E / Kredite', [s.mission.phase, s.energy.priority, s.energy.stored.toFixed(2), CIRC.map((c) => s.energy.circles[c].credit)]);
    expect(s.mission.phase).toBe('warning');
    expect(s.energy.priority).toBe('shield');
    for (const c of CIRC) expect(s.energy.circles[c].credit).toBe(0);
    expect(Number.isFinite(s.energy.stored)).toBe(true);
    expect(s.energy.stored).toBeGreaterThanOrEqual(0);
    // Schuld im Laden: nie negativ, nie NaN im HUD
    const txt = await page.locator('#energy').innerText();
    expect(txt).not.toMatch(/NaN|Infinity|-0\b/);
    expect(errors).toEqual([]);
  });
});

test.describe('QA M3.1 – Bedienung', () => {
  test('QA31-7 Vorrang per V/View im Gebäudemenü, Herzstein-Menü, Zeitlupe und Gamepad-Stick-Flug; Sieg-Tafel sperrt; Klick nur bei freiem Zeiger', async ({ page }) => {
    test.setTimeout(150_000);
    await fakePad(page);
    const errors = await boot(page);
    await combatCalm(page);
    const prio = async () => (await st(page)).energy.priority as string;
    // Gebäudemenü (Halten E am Turm)
    await nearSocket(page, 0);
    await press(page, 'KeyE');
    await adv(page, 40);
    await release(page, 'KeyE');
    await adv(page, 20);
    expect((await st(page)).buildingMenu.open).toBe(true);
    await tap(page, 'KeyV');
    let s = await st(page);
    expect(s.energy.priority).toBe('shield');
    expect(s.buildingMenu.open, 'Menü bleibt offen').toBe(true);
    await padTap(page, 8);
    expect(await prio()).toBe('maintenance');
    expect((await st(page)).buildingMenu.open).toBe(true);
    await tap(page, 'Escape');
    await adv(page, 30);
    // Zeitlupe: View schaltet, Liste folgt
    await call(page, 'setReserve', 8);
    await tap(page, 'KeyT');
    await adv(page, 20);
    expect((await st(page)).hud.priority.expanded).toBe(true);
    await padTap(page, 8);
    expect(await prio()).toBe('defense');
    await tap(page, 'KeyT');
    await adv(page, 20);
    // Sieg-Tafel: V/View wirkungslos
    await call(page, 'startWave', 5, { skipWarning: true });
    await adv(page, 2);
    await finishWave(page);
    await advUntil(page, "s.hud.overlay === 'victory'", 600);
    s = await st(page);
    expect(s.hud.overlay).toBe('victory');
    await tap(page, 'KeyV');
    await padTap(page, 8);
    expect(await prio()).toBe('defense');
    expect((await st(page)).hud.overlay).toBe('victory');
    expect(errors).toEqual([]);
  });

  test('QA31-8 Zeitlupe: Liste nach Rang sortiert (alle drei Stellungen), Prognose-Text = Stufe-2-Prognose, Prozent = Versorgung', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'setWind', 0);
    await combatCalm(page);
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'build', 6, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'damage', 0, 200);
    await call(page, 'repair', 0);
    await call(page, 'setEnergy', 60);
    await adv(page, 60);
    await call(page, 'setReserve', 8);
    await tap(page, 'KeyT');
    await adv(page, 30);
    const order = async () => page.evaluate(() => [...document.querySelectorAll('#prio .pl')]
      .map((el) => ({ o: Number(getComputedStyle(el).order), t: (el as HTMLElement).innerText, y: el.getBoundingClientRect().y }))
      .sort((a, b) => a.y - b.y).map((q) => q.t));
    const want: Record<string, string[]> = { defense: ['Abwehr', 'Schild', 'Wartung'], shield: ['Schild', 'Abwehr', 'Wartung'], maintenance: ['Wartung', 'Abwehr', 'Schild'] };
    for (const p of ['shield', 'maintenance', 'defense']) {
      await call(page, 'setPriority', p);
      await adv(page, 6);
      const o = await order();
      const s = await st(page);
      log(`QA31-8 Liste ${p}`, o);
      expect(o.map((t) => t.split(/[: ]/)[0])).toEqual(want[p]);
      // Prognose-Text gegen den Zustand
      for (const t of o) {
        const name = t.split(/[: ]/)[0];
        const c = CIRC[['Abwehr', 'Schild', 'Wartung'].indexOf(name)];
        const k = s.energy.circles[c];
        const m = t.match(/drosselt in (\d+):(\d\d)/);
        // angezeigte Zahl = geglättete Stufe-2-Zahl (shown, aufgerundet; Nachbesserung 2, F1/F7)
        if (m) { expect(k.warn).toBe(true); expect(Math.abs(+m[1] * 60 + +m[2] - Math.ceil(k.shown - 1e-9))).toBeLessThanOrEqual(1); }
        else if (/kein Bedarf/.test(t)) expect(k.demand).toBeLessThanOrEqual(PR.demandMin + 1e-9);
        else if (/wird knapp/.test(t)) expect(k.pre || k.warn).toBe(true);
        else { const pc = t.match(/(\d+) %/); expect(pc, t).not.toBeNull(); expect(Math.abs(+pc![1] - k.supply * 100)).toBeLessThanOrEqual(1); }
        if (k.pre && !m) log(`QA31-8 ${name}: Stufe 1 aktiv, Liste ohne Prognose`, t);
      }
    }
    await page.screenshot({ path: `${SHOTS}/qa31-8-zeitlupe.png` });
    expect(errors).toEqual([]);
  });
});

test.describe('QA M3.1 – Gleiter', () => {
  test('QA31-9 Nicken: frisch invertiert für Stick (Gamepad), gespeichertes „0“ → direkt; Erst-Hinweis Gamepad „Stick hoch“, mit „0“ „Nase hoch“, je Gerät 1×', async ({ page }) => {
    test.setTimeout(150_000);
    await fakePad(page);
    const errors = await boot(page);
    await page.evaluate(() => { localStorage.removeItem('driftholm.opt.invertPitch'); localStorage.removeItem('driftholm.hint.gliderPitch'); });
    await reload(page, '?test&webgl');
    // Gamepad benutzen (usingGamepad)
    await padTap(page, 12);
    await adv(page, 5);
    expect(await call(page, 'gliderBoard')).toBe(true);
    await adv(page, 1);
    const hint1 = (await st(page)).hud.toast as string;
    log('QA31-9 Hinweis Gamepad', hint1);
    expect(hint1).toBe('Stick hoch = Nase runter · umstellbar im Pausemenü');
    await advUntil(page, "s.glider.state === 'flying'", 400);
    await call(page, 'gliderAutoLevel', false);
    await call(page, 'gliderPose', { y: 60, pitch: 0, bank: 0, speed: 20 });
    // linker Stick nach oben (Achse 1 = −1)
    await page.evaluate(() => { const p = (window as any).__pad; p.axes = [0, -1, 0, 0]; });
    const p0 = (await st(page)).glider.pitchDeg;
    await adv(page, 15);
    const p1 = (await st(page)).glider.pitchDeg;
    await page.evaluate(() => { const p = (window as any).__pad; p.axes = [0, 0, 0, 0]; });
    log('QA31-9 Stick hoch, invertiert: Nicken °', [p0.toFixed(1), p1.toFixed(1)]);
    expect(p1).toBeLessThan(p0 - 3);
    // gespeichertes „0“ → direkt; Hinweis nicht erneut (Gerät kennt ihn)
    await page.evaluate(() => localStorage.setItem('driftholm.opt.invertPitch', '0'));
    await reload(page, '?test&webgl');
    expect((await st(page)).glider.invertPitch).toBe(false);
    await padTap(page, 12);
    expect(await call(page, 'gliderBoard')).toBe(true);
    const seen: string[] = [];
    for (let i = 0; i < 30; i++) { await adv(page, 10); seen.push((await st(page)).hud.toast); }
    expect(seen.some((t) => t.includes('Nase'))).toBe(false);
    await call(page, 'gliderAutoLevel', false);
    await call(page, 'gliderPose', { y: 60, pitch: 0, bank: 0, speed: 20 });
    await page.evaluate(() => { const p = (window as any).__pad; p.axes = [0, -1, 0, 0]; });
    const q0 = (await st(page)).glider.pitchDeg;
    await adv(page, 15);
    const q1 = (await st(page)).glider.pitchDeg;
    await page.evaluate(() => { const p = (window as any).__pad; p.axes = [0, 0, 0, 0]; });
    log('QA31-9 Stick hoch, direkt: Nicken °', [q0.toFixed(1), q1.toFixed(1)]);
    expect(q1).toBeGreaterThan(q0 + 3);
    // neues Gerät (Hinweis-Schlüssel weg) mit „0“: „Nase hoch“
    await page.evaluate(() => localStorage.removeItem('driftholm.hint.gliderPitch'));
    await reload(page, '?test&webgl');
    expect(await call(page, 'gliderBoard')).toBe(true);
    await adv(page, 1);
    const hint2 = (await st(page)).hud.toast as string;
    log('QA31-9 Hinweis Maus, direkt', hint2);
    expect(hint2).toBe('Maus hoch = Nase hoch · umstellbar im Pausemenü');
    expect(errors).toEqual([]);
  });

  test('QA31-10 Gleiter im Kampf: Reparatur-Auftrag am Steg erlischt beim Abheben, Zerstörung danach → Nachbau wartet (0 E); kein Auto-Nachbau', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    await call(page, 'setAutoMaintenance', true);
    await call(page, 'build', 6, 'generator', 'crystal', { instant: true, free: true });
    await call(page, 'setWind', 0);
    await call(page, 'setEnergy', 150);
    await combatCalm(page);
    // beschädigt am Steg
    await call(page, 'gliderDamage', 40);
    await adv(page, 30);
    let s = await st(page);
    log('QA31-10 beschädigt angedockt: hp / held / ordered', [s.glider.hp, s.glider.held, s.glider.ordered]);
    expect(s.glider.held).toBe(true);
    const hp0 = s.glider.hp;
    await adv(page, 120);
    expect((await st(page)).glider.hp).toBe(hp0);
    // Halten am Steg → Reparatur-Auftrag
    const dock = s.launchPad.dock;
    await call(page, 'teleport', dock.x, s.launchPad.deckY + 2, dock.z);
    await adv(page, 60);
    await press(page, 'KeyE');
    await adv(page, Math.round(TUNING.maintenance.holdTime * 60) + 6);
    await release(page, 'KeyE');
    await adv(page, 30);
    s = await st(page);
    log('QA31-10 nach Halten: ordered / held / hp / Toast', [s.glider.ordered, s.glider.held, s.glider.hp, s.hud.toast]);
    expect(s.glider.ordered).toBe(true);
    // Abheben, bevor die Reparatur fertig ist
    await launch(page);
    await adv(page, 30);
    s = await st(page);
    log('QA31-10 nach Abheben: ordered / hp', [s.glider.ordered, s.glider.hp]);
    expect(s.glider.ordered).toBe(false);
    // Zerstörung im Flug → Nachbau wartet, kostet nichts
    await call(page, 'gliderDamage', 1000);
    await advUntil(page, "s.glider.saved === 'rebuilding'", 600, 10);
    await adv(page, 60);
    s = await st(page);
    const e0 = s.energy.stored;
    const left0 = s.glider.rebuildLeft;
    await advQ(page, 10 * 60);
    s = await st(page);
    log('QA31-10 zerstört im Kampf: held / ordered / ΔE 10 s / rebuildLeft', [s.glider.held, s.glider.ordered, (s.energy.stored - e0).toFixed(2), left0, s.glider.rebuildLeft]);
    expect(s.glider.held).toBe(true);
    expect(s.glider.ordered).toBe(false);
    expect(s.glider.rebuildLeft).toBe(left0);
    expect(s.energy.stored).toBeGreaterThanOrEqual(e0 - 0.01);
    // „Wartung vor“ → läuft sofort
    await call(page, 'setPriority', 'maintenance');
    await adv(page, 60);
    s = await st(page);
    expect(s.glider.held).toBe(false);
    expect(s.glider.rebuildLeft).toBeLessThan(left0);
    expect(errors).toEqual([]);
  });
});

test.describe('QA M3.1 – Randfälle', () => {
  test('QA31-11 Randfälle: volle Kapazität, 0 E ohne Verbraucher, Kuppel aus, keine Türme – keine Warnung ohne Bedarf, Weiche grau, keine NaN-Texte', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await combatCalm(page);
    const snap = async (label: string) => {
      const s = await st(page);
      const cls = await page.evaluate(() => [...document.querySelectorAll('#prio .pc')].map((e) => (e as HTMLElement).className));
      const txt = (await page.locator('#energy').innerText()).replace(/\s+/g, ' ');
      log(`QA31-11 ${label}`, { free: s.energy.free.toFixed(1), net: s.energy.netSmoothed.toFixed(2), c: CIRC.map((c) => `${c}:${s.energy.circles[c].demand.toFixed(2)}/${s.energy.circles[c].warn ? 'W' : ''}${s.energy.circles[c].pre ? 'P' : ''}${s.energy.circles[c].throttled ? 'T' : ''}`), cls, txt });
      expect(txt).not.toMatch(/NaN|Infinity|undefined/);
      return { s, cls };
    };
    // volle Kapazität
    await call(page, 'setEnergy', 10_000);
    await adv(page, 120);
    let r = await snap('voll');
    expect(r.s.energy.free).toBeGreaterThan(r.s.energy.capacity - 2);
    expect(CIRC.some((c) => r.s.energy.circles[c].warn || r.s.energy.circles[c].throttled)).toBe(false);
    // Kuppel aus: Schild ohne Bedarf → grau, keine Warnung auch bei 0 E
    await call(page, 'togglePylon', 3);
    await call(page, 'setEnergy', 0);
    await adv(page, 120);
    r = await snap('Kuppel aus, 0 E');
    expect(r.s.energy.circles.shield.demand).toBeLessThanOrEqual(PR.demandMin);
    expect(r.s.energy.circles.shield.warn).toBe(false);
    expect(r.cls[1]).toMatch(/idle/);
    // keine Türme: Abwehr ohne Bedarf, auch mit Gegnern in der Nähe
    await call(page, 'demolish', 0, { instant: true });
    await call(page, 'demolish', 1, { instant: true });
    const h = (await st(page)).heart;
    await call(page, 'spawnEnemy', 'bomber', { x: h.x + 30, y: h.y + 30, z: h.z });
    await call(page, 'setEnergy', 0);
    await adv(page, 120);
    r = await snap('keine Türme, Gegner nah, 0 E');
    expect(r.s.energy.circles.defense.warn).toBe(false);
    expect(r.s.energy.circles.defense.pre).toBe(false);
    expect(r.cls[0]).toMatch(/idle/);
    expect(r.s.hud.priority.eta).toBe('');
    // Zeitlupe bei 0 E ohne Bedarf: Liste vollständig, keine NaN
    await call(page, 'setReserve', 8);
    await tap(page, 'KeyT');
    await adv(page, 30);
    const list = await page.locator('#prio').innerText();
    log('QA31-11 Zeitlupe bei 0 E', list.replace(/\s+/g, ' '));
    expect(list).not.toMatch(/NaN|Infinity|undefined/);
    await page.screenshot({ path: `${SHOTS}/qa31-11-randfall.png` });
    expect(errors).toEqual([]);
  });

  test('QA31-12 Leistung: Simulations-ms je Bild Welle 5 (18 Gegner, Festung, Gleiter feuert) – Vergleich mit M3 (0,34 ms)', async ({ page }) => {
    test.setTimeout(400_000);
    test.skip(CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const errors = await boot(page);
    // gleicher Aufbau wie M3 QA-14 (3 Türme, Kuppel), zusätzlich Kreise mit Bedarf
    expect(await call(page, 'build', 5, 'turret', 'crystal', { instant: true, free: true })).toBe(true);
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    for (const t of [0, 1, 5]) await call(page, 'setTurretAuto', t, false);
    await call(page, 'startWave', 5, { skipWarning: true });
    await advQ(page, 36 * 60);
    let s = await st(page);
    expect(s.enemies.length).toBe(18);
    for (const t of [0, 1, 5]) await call(page, 'setTurretAuto', t, true);
    await launch(page);
    await call(page, 'gliderPose', { x: 40, y: s.heart.y + 35, z: 40, yaw: 0.8, pitch: 0, bank: 0, speed: TUNING.glider.speedCruise });
    await call(page, 'gliderInput', { steerX: 0.35, fire: true });
    const cost = await page.evaluate(() => {
      const d = (window as any).__driftholm;
      const q: number[] = [];
      for (let k = 0; k < 5; k++) { const t0 = performance.now(); d.advanceQuiet(60, 1 / 60); q.push((performance.now() - t0) / 60); }
      const ts: number[] = [];
      for (let i = 0; i < 90; i++) { const t0 = performance.now(); d.advance(1, 1 / 60); ts.push(performance.now() - t0); }
      ts.sort((a, b) => a - b);
      return { quietMs: q.map((x) => +x.toFixed(3)), quietMin: Math.min(...q), drawMean: ts.reduce((a, b) => a + b, 0) / ts.length, drawP95: ts[Math.floor(ts.length * 0.95)] };
    });
    s = await st(page);
    log('QA31-12 Sim-ms je Bild (5 × 60 Bilder) / mit Zeichnen Ø / p95 / Gegner', [cost.quietMs, cost.drawMean.toFixed(2), cost.drawP95.toFixed(2), s.enemies.length]);
    expect(cost.quietMin).toBeLessThan(2);
    expect(errors).toEqual([]);
  });
});
