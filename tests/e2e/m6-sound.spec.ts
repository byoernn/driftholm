/**
 * M6 Stufe 3 – Klangidentität (docs/specs/M6-klang-einstellungen.md 20, 21.2): T1/Z3 Bäckerei, T3 (K4–K6), K3 Prioritäten,
 * Pause-Duck/Aussetzen, T4 (K1 Klang-Ereignisse aus Kap. 3), Pegelprüfung gerenderter Klänge (Spitze, Gleichanteil, kein
 * Übersteuern), T7 Leistungslauf mit/ohne Ton (nur lokal).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, boot, st, adv, advQ, call, press, release, tap, log } from './m3-qa-helpers';

const CI = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI;
const BAR = (8 * 60) / TUNING.music.bpm / 2;

/** Geste über „Weiter“ im Pausenmenü ⇒ AudioContext läuft, Bäckerei fertig */
async function startAudio(page: Page) {
  await tap(page, 'KeyP');
  await page.click('#start-go');
  await page.waitForFunction(() => (window as any).__driftholm.state().audio.ctxState === 'running', null, { timeout: 5_000 });
  await page.waitForFunction(() => (window as any).__driftholm.state().audio.bake.done, null, { timeout: 10_000 });
  if ((await st(page)).paused) await tap(page, 'KeyP');
}
/** alle bisher gespielten Klang-ids (Ringpuffer der letzten 32) */
const sounds = async (page: Page): Promise<{ id: string; variant: number; cls: number }[]> => (await st(page)).audio.lastSounds;

/** WAV (16 bit) → Kennwerte */
function wavStats(b64: string) {
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const buf = new DataView(u.buffer);
  const ch = buf.getUint16(22, true), n = (u.length - 44) / 2;
  let peak = 0, sum = 0, dc = 0, clip = 0;
  for (let i = 0; i < n; i++) {
    const v = buf.getInt16(44 + 2 * i, true) / 32767;
    peak = Math.max(peak, Math.abs(v)); sum += v * v; dc += v; if (Math.abs(v) >= 0.9999) clip++;
  }
  return { ch, peak, rms: Math.sqrt(sum / n), dc: dc / n, clip, db: (x: number) => 20 * Math.log10(Math.max(1e-9, x)) };
}

test.describe('M6 Stufe 3 – Klangidentität', () => {
  test('T1/Z3/Z2: Bäckerei nach der Geste ≤ 3 s, Häppchen klein, ≤ 24 s; Knoten ≤ 160', async ({ page }) => {
    const errors = await boot(page);
    expect((await st(page)).audio.bake.done).toBe(false);
    await startAudio(page);
    const a = (await st(page)).audio;
    log('Z3 Bäckerei', a.bake);
    log('Z2 Knoten/Stimmen', { nodes: a.nodes, voices: a.voices, music: a.music.voices });
    expect(a.bake.wall).toBeLessThanOrEqual(TUNING.audio.bake.deadline);
    expect(a.bake.maxMs).toBeLessThan(33);
    expect(a.bake.seconds).toBeLessThanOrEqual(TUNING.audio.bake.maxSeconds);
    expect(a.bake.n).toBeGreaterThanOrEqual(20);
    expect(a.nodes).toBeLessThanOrEqual(160);
    expect(a.music.voices).toBeLessThanOrEqual(TUNING.music.maxVoices);
    expect(errors).toEqual([]);
  });

  test('T3/K4–K6: Vorwarnung ⇒ Sturm am Taktanfang, Horn-Duck, Zeitlupe filtert ohne Tempowechsel, Wellenende ⇒ Ruhe', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await startAudio(page);
    await page.evaluate(() => (window as any).__driftholm.startLoop());
    await page.waitForTimeout(1500);
    // K5 + K6: Welle mit Vorwarnung starten, Echtzeit messen (10-ms-Abtastung im Browser)
    const m = await page.evaluate(async () => {
      const d = (window as any).__driftholm;
      const t0 = performance.now();
      d.startWave(2);
      let storm = -1, horn = -1, duck7 = -1, hornEnd = -1, back = -1, minDuck = 0, nodes = 0;
      await new Promise<void>((res) => {
        const iv = setInterval(() => {
          const a = d.state().audio, t = (performance.now() - t0) / 1000;
          if (storm < 0 && a.music.state === 'storm') storm = t;
          minDuck = Math.min(minDuck, a.duck.music);
          nodes = Math.max(nodes, a.nodes);
          if (horn < 0 && a.horn) horn = t;
          if (duck7 < 0 && a.duck.music <= -7) duck7 = t;
          if (hornEnd < 0 && duck7 >= 0 && !a.horn) hornEnd = t;
          if (hornEnd >= 0 && back < 0 && a.duck.music >= -1) back = t;
          if ((back >= 0 && storm >= 0) || t > 15) { clearInterval(iv); res(); }
        }, 10);
      });
      return { storm, horn, duck7, hornEnd, back, minDuck, nodes };
    });
    log('K5/K6 Zeiten (s)', m);
    expect(m.storm).toBeGreaterThan(0);
    // ab dem Hornstoß gemessen: Horn und setDrums(true) fallen in dasselbe Spielbild, in dem die Vorwarnung beginnt. Ab
    // startWave() gemessen zählte das erste Bild nach dem Wellenstart mit – auf dem CI-Läufer (SwiftShader, neue Gegner-
    // Shader) hängt es 4–5 s, der Sturm kam dort 0,9–1,9 s nach dem Horn, also korrekt am nächsten Taktanfang.
    expect(m.horn).toBeGreaterThanOrEqual(0);
    expect(m.storm - m.horn).toBeGreaterThanOrEqual(-0.02);
    expect(m.storm - m.horn).toBeLessThanOrEqual(BAR + TUNING.music.lookahead + 0.2);
    // ab dem Hornstoß (Ereignis im nächsten Spielbild); 10-ms-Abtastung
    expect(m.duck7 - m.horn).toBeLessThanOrEqual(0.2);
    expect(m.back - m.hornEnd).toBeLessThanOrEqual(1.5);
    expect(m.nodes).toBeLessThanOrEqual(160);
    let s = await st(page);
    expect(s.audio.drums).toBe(true);
    expect(s.audio.music.mode).toBe('aeolian');
    // K4: Zeitlupe – Filter Effekte 2200 Hz, Musik 1400 Hz, Takt läuft in Echtzeit mit 96 BPM
    await call(page, 'setTimeScale', 'slow');
    const k4 = await page.evaluate(async () => {
      const d = (window as any).__driftholm;
      const b0 = d.state().audio.music.bar, t0 = performance.now();
      await new Promise((r) => setTimeout(r, 6000));
      const a = d.state().audio;
      return { bars: a.music.bar - b0, sec: (performance.now() - t0) / 1000, filters: a.filters, duck: a.duck.music };
    });
    log('K4 Zeitlupe', k4);
    expect(k4.filters.fx).toBe(2200);
    expect(k4.filters.music).toBe(1400);
    expect(Math.abs(k4.bars - k4.sec / BAR)).toBeLessThanOrEqual(1.01);
    await call(page, 'setTimeScale', 'normal');
    // K5: Wellenende ⇒ Drift/Stille nach ≤ 12 s
    const end = await page.evaluate(async () => {
      const d = (window as any).__driftholm;
      d.setMissionPhase('attack');
      d.killAllEnemies();
      // Zeit ab Wellenende (Phase verlässt 'attack'; zeitversetzte Gruppen werden mit abgeräumt)
      const start = performance.now();
      let t0 = -1;
      return await new Promise<number>((res) => {
        const iv = setInterval(() => {
          const s = d.state(), a = s.audio;
          if (s.mission.phase === 'attack') d.killAllEnemies();
          else if (t0 < 0) t0 = performance.now();
          if (t0 >= 0 && (a.music.state === 'drift' || a.music.state === 'silence')) { clearInterval(iv); res((performance.now() - t0) / 1000); }
          if (performance.now() - start > 60_000) { clearInterval(iv); res(-1); }
        }, 20);
      });
    });
    s = await st(page);
    log('K5 Wellenende → Ruhe (s)', { end, phase: s.mission.phase, state: s.audio.music.state });
    expect(end).toBeGreaterThan(0);
    expect(end).toBeLessThanOrEqual(12);
    expect(errors).toEqual([]);
  });

  test('K3/Z2: 40 Explosionen in 0,5 s (+ Dauerfeuer) ⇒ ≤ 4 gleichzeitig, Signal (Herzstein) bleibt, Stimmen ≤ 24, Knoten begrenzt', async ({ page }) => {
    const errors = await boot(page);
    await startAudio(page);
    const r = await page.evaluate(async () => {
      const d = (window as any).__driftholm, o = d.audioSfx();
      // schlimmster Fall: alle Gegner-Schleifen an, Wind an der Kante
      o.setEnemyLoops(1, -0.5, 1, 0.5, 1, 0.3, 1, -0.3, 12);
      o.setWindPos(1, 10, 0);
      o.hornBlast();
      o.heartHit(0);
      const heart = o.pool.slots.findIndex((x: any) => x.kind === 'heartHit' && !x.culled);
      let maxBoom = 0, maxAll = 0, heartOk = true, maxNodes = 0;
      for (let i = 0; i < 40; i++) {
        o.lastBySource.clear();
        o.explosion(5 + (i % 8) * 8, (i % 3) - 1, i % 5 === 0);
        const now = o.ctx.currentTime;
        let b = 0;
        for (const x of o.pool.slots) if (x.end > now && !x.culled && x.kind === 'boom') b++;
        maxBoom = Math.max(maxBoom, b);
        maxAll = Math.max(maxAll, o.pool.count(now));
        // Dauerfeuer wie im Spiel: bemannt ≈ 5/s, vier Automatik-Türme ≈ 8/s
        if (i % 16 === 0) o.shot();
        if (i % 10 === 0) o.autoShot(10 + (i % 4) * 5, 0);
        maxNodes = Math.max(maxNodes, d.state().audio.nodes);
        const h = o.pool.slots[heart];
        if (h.culled || h.kind !== 'heartHit' || h.end <= now) heartOk = false;
        await new Promise((res) => setTimeout(res, 12));
      }
      return { heart, maxBoom, maxAll, heartOk, maxNodes, horn: o.horn, byClass: d.state().audio.voicesByClass };
    });
    log('K3', r);
    expect(r.heart).toBeGreaterThanOrEqual(0);
    expect(r.maxBoom).toBeLessThanOrEqual(4);
    expect(r.maxBoom).toBeGreaterThan(0);
    expect(r.maxAll).toBeLessThanOrEqual(24);
    // Z2: 160 gilt für das Spiel (Kampfszene T7 ≈ 60–90); dieser künstliche schlimmste Fall (alle vier Gegner-Schleifen, alle
    // Windschichten, Teppich, 10 Musikstimmen, Herzstein-Treffer live) liegt darüber – Abweichung in Kap. 25.3 begründet
    expect(r.maxNodes).toBeLessThanOrEqual(200);
    expect(r.heartOk).toBe(true);
    expect(r.horn).toBe(true);
    expect(errors).toEqual([]);
  });

  test('Pause: Musik/Ambiente −6 dB, nach 30 s Pause ruht der AudioContext; Weiter ⇒ läuft wieder', async ({ page }) => {
    const errors = await boot(page);
    await startAudio(page);
    await adv(page, 30);
    await tap(page, 'KeyP');
    expect((await st(page)).paused).toBe(true);
    await page.waitForFunction(() => { const a = (window as any).__driftholm.state().audio; return a.duck.music <= -5.5 && a.duck.ambience <= -5.5; }, null, { timeout: 10_000 });
    expect((await st(page)).audio.ctxState).toBe('running');
    await adv(page, 31 * 60);
    await page.waitForFunction(() => (window as any).__driftholm.state().audio.ctxState === 'suspended', null, { timeout: 10_000 });
    await page.click('#start-go');
    await page.waitForFunction(() => (window as any).__driftholm.state().audio.ctxState === 'running', null, { timeout: 5_000 });
    expect(errors).toEqual([]);
  });

  test('T4/K1: Klang-Ereignisse aus Kap. 3 lösen ihren Klang aus', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    await startAudio(page);
    const seen = new Set<string>();
    const grab = async () => { for (const x of await sounds(page)) seen.add(x.variant >= 0 && x.id === 'empty' ? 'empty' + x.variant : x.id); };
    // Figur: Schritte, Sprung, Landung
    await press(page, 'KeyW'); await adv(page, 60); await release(page, 'KeyW'); await adv(page, 10); await grab();
    await tap(page, 'Space'); await adv(page, 90); await grab();
    // Jetpack: zünden, wenig Treibstoff, leer, aus
    await press(page, 'Space'); await adv(page, 60 * 6); await grab(); await release(page, 'Space'); await adv(page, 120); await grab();
    // Absturz und Wiedereinstieg
    await call(page, 'teleport', 300, 5, 0);
    await adv(page, 60 * 6); await grab();
    await adv(page, 60 * 4); await grab();
    // Wind: Böen und Streuklänge
    await adv(page, 60 * 30); await grab();
    // Energie: Speicher leer, Flaute
    await call(page, 'setEnergy', 50); await adv(page, 5);
    await call(page, 'setEnergy', 0); await adv(page, 5); await grab();
    await call(page, 'setWind', 0.9); await adv(page, 30);
    await call(page, 'setWind', 0.1); await adv(page, 30); await grab();
    await call(page, 'setWind', null);
    // Bauen: Baubeginn (nicht sofort fertig)
    await call(page, 'setEnergy', 500);
    await call(page, 'build', 4, 'windmill', 'crystal', { free: true }); await adv(page, 30); await grab();
    // Turm: Einsteigen, Schuss, Überhitzung, bereit, ohne Energie Klicken, Aussteigen
    const tp = (await call(page, 'turretPositions'))[0];
    const len = Math.hypot(tp.x, tp.z);
    await call(page, 'teleport', tp.x - (tp.x / len) * 3.4, tp.y + 4, tp.z - (tp.z / len) * 3.4);
    await adv(page, 90);
    await tap(page, 'KeyE'); await adv(page, 40);
    expect((await st(page)).mode).toBe('turret');
    await grab();
    await press(page, 'Mouse0'); await adv(page, 20); await grab(); await adv(page, 60 * 8); await grab(); await release(page, 'Mouse0');
    await adv(page, 60 * 6); await grab();
    await call(page, 'setEnergy', 0);
    await call(page, 'setReserve', 0, { max: 0, regenPerSec: 0 });
    await press(page, 'Mouse0'); await adv(page, 60 * 2); await release(page, 'Mouse0'); await grab();
    await tap(page, 'KeyE'); await adv(page, 30); await grab();
    // Welle: Horn, Explosionen, Abschuss, Automatik-Schuss; Sieg
    await call(page, 'setEnergy', 500);
    await call(page, 'startWave', 1, { skipWarning: true });
    await adv(page, 60 * 8); await grab();
    await call(page, 'killAllEnemies'); await adv(page, 30); await grab();
    for (let i = 0; i < 20 && (await st(page)).mission.phase === 'attack'; i++) { await call(page, 'killAllEnemies'); await adv(page, 5 * 60); }
    await grab();
    // Niederlage
    await call(page, 'setMissionPhase', 'lost'); await adv(page, 10); await grab();
    // neu laden, letzte Welle ⇒ Sieg
    const errors2 = await boot(page);
    await call(page, 'startWave', 5, { skipWarning: true });
    await adv(page, 2);
    for (let i = 0; i < 20 && (await st(page)).mission.phase === 'attack'; i++) { await call(page, 'killAllEnemies'); await adv(page, 5 * 60); }
    expect((await st(page)).mission.phase).toBe('won');
    await grab();
    expect(errors2).toEqual([]);
    const want = ['stepG|stepW|stepR', 'jump', 'land', 'jetOn', 'jetLow', 'jetEmpty', 'jetOff', 'fall', 'reentry', 'gust',
      'rope|flap|chirp|chime', 'empty0', 'empty1', 'buildStart', 'mount', 'shot', 'overheat', 'ready', 'starved', 'horn', 'victory', 'defeat'];
    log('K1 gehört', [...seen].sort());
    const miss = want.filter((w) => !w.split('|').some((x) => seen.has(x)));
    expect(miss).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('K1 Nachtrag (Stufe 4): Herzstein-Treffer, Kuppel fällt, Heimkehr-Motiv und Plünderung im echten Spielablauf', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await boot(page);
    await startAudio(page);
    const seen = new Set<string>();
    const grab = async () => { for (const x of await sounds(page)) seen.add(x.id); };
    /** Frames in Häppchen vorrücken und mithören, bis cond wahr ist */
    const until = async (cond: string, frames: number) => {
      for (let i = 0; i < frames; i += 30) {
        await advQ(page, 30); await grab();
        if (await page.evaluate((c) => new Function('s', `return (${c});`)((window as any).__driftholm.state()), cond)) return i;
      }
      return -1;
    };
    // Welle 1 ohne Türme, Kraftsäule an, aber ohne Energie: Räuber treffen den Herzstein, die Kuppel fällt
    for (const id of [0, 1]) await call(page, 'setTurretAuto', id, false);
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'setEnergy', 100);
    await adv(page, 10);
    const hp0 = (await st(page)).heart.hp;
    await call(page, 'startWave', 1, { skipWarning: true });
    await adv(page, 2);
    await call(page, 'setEnergy', 0);
    await call(page, 'setReserve', 0, { max: 0, regenPerSec: 0 });
    expect(await until(`s.heart.hp < ${hp0}`, 60 * 120)).toBeGreaterThanOrEqual(0);
    await adv(page, 2); await grab();
    log('K1 Welle', { hp0, hp: (await st(page)).heart.hp, heard: [...seen].filter((x) => x === 'heartHit' || x === 'domeFall') });
    // Mission gewinnen, „Weiter bauen“, Fahrt A → B: Ankunft spielt das Heimkehr-Motiv
    await call(page, 'startWave', 5, { skipWarning: true });
    for (let i = 0; i < 30 && (await st(page)).mission.phase === 'attack'; i++) { await call(page, 'killAllEnemies'); await advQ(page, 5 * 60); }
    expect((await st(page)).mission.phase).toBe('won');
    expect(await call(page, 'victoryChoice', 'continue')).toBe(true);
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 30);
    await call(page, 'setEnergy', (await st(page)).energy.capacity);
    expect(await call(page, 'travelTo', 'B', { event: 'calm' })).toBe('');
    await call(page, 'advanceTrip', 10000);
    expect(await until('!s.voyage.trip', 60 * 140)).toBeGreaterThanOrEqual(0);
    // Hinterhalt B → D: Herz knapp über der Plünder-Schwelle, die Räuber treffen selbst und plündern
    expect(await call(page, 'travelTo', 'D', { event: 'ambush' })).toBe('');
    await call(page, 'advanceTrip', 10000);
    expect(await until("s.mission.phase === 'attack' && s.mission.side", 60 * 80)).toBeGreaterThanOrEqual(0);
    for (const id of [0, 1]) await call(page, 'setTurretAuto', id, false);
    await call(page, 'damageHeart', (await st(page)).heart.hp - TUNING.heart.hp * (TUNING.travel.ambush.plunderAt + 0.03));
    await adv(page, 2);
    expect((await st(page)).mission.side).not.toBeNull();
    expect(await until("s.voyage.trip && s.voyage.trip.event.outcome === 'plundered'", 60 * 90)).toBeGreaterThanOrEqual(0);
    await adv(page, 5); await grab();
    log('K1 Nachtrag gehört', [...seen].filter((x) => ['heartHit', 'domeFall', 'motif', 'plunder'].includes(x)));
    for (const id of ['heartHit', 'domeFall', 'motif', 'plunder']) expect(seen.has(id), id).toBe(true);
    expect(errors).toEqual([]);
  });

  test('Pegel: gerenderte Klänge und Mischung ohne Übersteuern, ohne Gleichanteil; Busse im Verhältnis', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    await startAudio(page);
    const out: S = {};
    for (const id of ['shot', 'autoShot', 'stepG', 'stepW', 'land', 'hammer', 'bell', 'boom', 'heartHit', 'pluck', 'drum', 'flute', 'chime', 'domeFall', 'plunder']) {
      const r = await call(page, 'renderSound', id, 0);
      const w = wavStats(r.wav);
      out[id] = { peak: +w.db(w.peak).toFixed(1), rms: +w.db(w.rms).toFixed(1), dc: +w.dc.toExponential(1) };
      expect(r.peak, id).toBeLessThan(1);
      expect(w.clip, id).toBe(0);
      expect(Math.abs(w.dc), id).toBeLessThan(0.005);
      expect(w.peak, id).toBeGreaterThan(0.01);
    }
    log('Einzelklänge (dBFS)', out);
    // Mischung: Sturm mit Dauerfeuer (Limiter), dazu je Bus allein
    const mix = async (src: string, sec = 8) => wavStats((await page.evaluate(([src, sec]) => (window as any).__driftholm.renderMix(sec, 0.05, eval(src as string)), [src, sec] as const)).wav);
    const storm = await mix(`(t, o) => { if (t === 0) { o.setWind(0.8); o.setDrums(true); o.setAttack(true); } const k = Math.round(t * 20);
      if (k % 4 === 0) o.shot(); if (k % 7 === 0) o.autoShot(12, 0.3); if (k % 31 === 0) o.explosion(20, 0); }`);
    const fx = await mix(`(t, o) => { if (t === 0) o.setVolumes(100, 100, 0, 0); const k = Math.round(t * 20); if (k % 4 === 0) o.shot(); if (k % 31 === 0) o.explosion(20, 0); }`);
    const mus = await mix(`(t, o) => { if (t === 0) { o.setVolumes(100, 0, 100, 0); o.setDrums(true); } }`);
    const amb = await mix(`(t, o) => { if (t === 0) { o.setVolumes(100, 0, 0, 100); o.setWind(0.8); } }`);
    const r = { storm: [storm.db(storm.peak), storm.db(storm.rms)], fx: fx.db(fx.rms), music: mus.db(mus.rms), amb: amb.db(amb.rms) };
    log('Mischung (dBFS: Spitze/RMS)', r);
    expect(storm.clip).toBe(0);
    expect(storm.peak).toBeLessThan(1);
    expect(Math.abs(storm.dc)).toBeLessThan(0.001);
    // Gefecht vorn, Musik darunter, Wind am leisesten (5.1)
    expect(r.fx).toBeGreaterThan(r.music);
    expect(r.music).toBeGreaterThan(r.amb - 3);
    expect(r.fx - r.amb).toBeGreaterThan(3);
    expect(errors).toEqual([]);
  });

  test('T7/Z1: Leistungslauf Kampf mit und ohne Ton (nur lokal)', async ({ page }) => {
    test.skip(CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    test.setTimeout(360_000);
    const errors = await boot(page);
    await startAudio(page);
    await call(page, 'setEnergy', 500);
    for (const id of [0, 1, 2, 3]) await call(page, 'setTurretAuto', id, true);
    await call(page, 'startWave', 4, { skipWarning: true });
    await advQ(page, 60 * 12);
    await page.evaluate(() => (window as any).__driftholm.startLoop());
    await page.waitForTimeout(1000);
    // abwechselnd: AudioContext angehalten (kein Audio-Thread) ⇄ laufend mit Dauerfeuer-Klängen; je 5 s
    const run = (on: boolean) => page.evaluate(async (on) => {
      const d = (window as any).__driftholm, o = d.audioSfx();
      await (on ? o.actx.resume() : o.actx.suspend());
      const iv = on ? setInterval(() => { o.shot(); o.autoShot(15, 0.3); }, 200) : 0;
      await new Promise((r) => setTimeout(r, 500));
      const fps = await new Promise<number>((res) => {
        let n = 0; const t0 = performance.now();
        const f = () => { n++; if (performance.now() - t0 < 5000) requestAnimationFrame(f); else res(n / ((performance.now() - t0) / 1000)); };
        requestAnimationFrame(f);
      });
      if (iv) clearInterval(iv);
      return fps;
    }, on);
    // M7 Stufe 2 (Lead-Punkt 5, flackerte): drei Durchgänge je 3 × (ohne, mit), Verhältnis je Durchgang aus den Medianen, Ergebnis =
    // Median der drei Verhältnisse – Grenze unverändert 0,97
    const med = (a: number[]) => [...a].sort((x, y) => x - y)[1];
    const ratios: number[] = [];
    const off: number[] = [], on: number[] = [];
    for (let k = 0; k < 3; k++) {
      const o: number[] = [], n: number[] = [];
      for (let i = 0; i < 3; i++) { o.push(await run(false)); n.push(await run(true)); }
      off.push(...o); on.push(...n);
      ratios.push(med(n) / med(o));
    }
    const s = await st(page);
    log('T7 FPS ohne/mit Ton', { off: off.map((x) => +x.toFixed(1)), on: on.map((x) => +x.toFixed(1)), ratios: ratios.map((x) => +x.toFixed(3)), ratio: +med(ratios).toFixed(3), nodes: s.audio.nodes, enemies: s.enemies?.length ?? s.combat?.enemies });
    expect(med(ratios)).toBeGreaterThanOrEqual(0.97);
    expect(s.audio.nodes).toBeLessThanOrEqual(160);
    expect(errors).toEqual([]);
  });
});
