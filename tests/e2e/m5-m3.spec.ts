/**
 * M5 – Reisen, Etappe 3: Mission 3 „Schleierpass“ (docs/specs/M5-reisen.md 9, 18.3 T8) über die Debug-API – Passage D→E mit
 * Fahrthebel, Wellen nach Fahrzeit, Tor, Sieg; Niederlage → Welle wiederholen / Mission neu beginnen; Hinterhalt hält die Werkbank
 * (R29-Rest); Leistung V15. Läuft mit `/?test&webgl`, Zeit deterministisch. Lange Simulationen auf CI übersprungen.
 */
import { test, expect, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, boot, st, adv, advQ, call, advUntil, log, tap, finishWave, m2Won } from './m3-qa-helpers';

const CI = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI;
const M3 = TUNING.missions.m3, DV = TUNING.travel.drive;

test.describe('M5 Reisen – Etappe 3: Mission 3 (Desktop)', () => {
  test('T8: Karte „Mission beginnen“, Hebel C, Volle Fahrt → Welle 1 + Tor, Halt bei gateAt, Torwelle, Sieg „Durch den Schleier“ (R33–R39)', async ({ page }) => {
    test.skip(CI, 'lange Simulation');
    test.setTimeout(300_000);
    const errors = await boot(page);
    await m2Won(page);
    // R33: Karte an D – D–E bietet „Mission beginnen“
    expect(await call(page, 'openMap')).toBe(true);
    expect(await call(page, 'mapTap', 'E')).toBe(true);
    let ms = await call(page, 'mapState');
    expect(ms.info.button).toBe('Mission beginnen');
    expect(ms.info.lines).toContain('Die Mission beginnt mit dem Ablegen');
    expect(ms.info.canGo).toBe(true);
    await adv(page, 20); // Karte zeichnet ihr Infofeld alle 0,2 s neu
    await page.screenshot({ path: `${SHOTS}/m5-m3-karte-desktop.png` });
    expect(await call(page, 'mapConfirm')).toBe('');
    await adv(page, 2);
    let s = await st(page);
    expect(s.mission).toMatchObject({ id: 'm3', phase: 'calm', missionStart: true });
    expect(s.voyage.trip).toMatchObject({ passage: true, gate: 0, to: 'E' });
    expect(s.voyage.driveUnlocked).toBe(true);
    expect(s.hud.toast).toMatch(/^Schleierpass – Ablegen, Räuber in 0:\d\d$/);
    // Hinweis-Toast 1× (in der Schlange hinter dem Ablegen-Toast)
    expect(await advUntil(page, "s.hud.toast.startsWith('Fahrthebel [C]')", 60 * 8, 5)).toBeGreaterThanOrEqual(0);
    // R34: C schaltet cruise → full → drift → cruise; Toast; Hebel sichtbar
    expect((await st(page)).voyage.drive).toBe('cruise');
    expect((await call(page, 'hudRects')).drive.visible).toBe(true);
    await tap(page, 'KeyC');
    s = await st(page);
    expect(s.voyage.drive).toBe('full');
    expect(s.hud.toast).toBe(`Fahrthebel: ${DV.names.full}`);
    await tap(page, 'KeyC');
    expect((await st(page)).voyage.drive).toBe('drift');
    await tap(page, 'KeyC');
    expect((await st(page)).voyage.drive).toBe('cruise');
    // nicht in der Pause
    await tap(page, 'KeyP');
    expect((await st(page)).paused).toBe(true);
    await tap(page, 'KeyC');
    expect((await st(page)).voyage.drive).toBe('cruise');
    await tap(page, 'KeyP');
    expect((await st(page)).paused).toBe(false);
    // R35: Volle Fahrt voll versorgt – Bedarf = full.rate · passWindMul · Zugsegel
    await call(page, 'setDrive', 'full');
    // voll versorgt messen: Speicher während der Messung voll halten (sonst hängt das Ergebnis am Speicherstand der Testinsel)
    for (let i = 0; i < 10; i++) { await call(page, 'setEnergy', 1e6); await advQ(page, 60); }
    let ps = await call(page, 'passageState');
    expect(ps.supply).toBeCloseTo(1, 2);
    const sailMul = ps.sails > 0 ? 1 - TUNING.progress.kniffe.sail.rateCut * ps.sails : 1;
    expect(ps.demand).toBeCloseTo(DV.full.rate * M3.passWindMul * sailMul, 1);
    expect(ps.speed).toBeCloseTo(DV.full.speed, 0);
    // Welle 1 kommt nach Fahrzeit (Vorwarnung at − warningTime)
    expect(await advUntil(page, "s.mission.phase === 'warning'", 60 * 60, 10)).toBeGreaterThanOrEqual(0);
    ps = await call(page, 'passageState');
    expect(Math.abs(ps.time - (M3.list[0].at! - M3.warningTime))).toBeLessThan(0.2);
    expect((await st(page)).hud.waveText).toMatch(/^Räuber im Anflug · 0:\d\d$/);
    await advUntil(page, "s.mission.phase === 'attack'", 60 * 20, 5);
    await adv(page, 60);
    s = await st(page);
    expect(s.hud.waveText).toMatch(new RegExp(`^Welle 1/${M3.list.length + 1} · \\d+ Räuber · \\d+/${M3.length} m$`));
    await page.screenshot({ path: `${SHOTS}/m5-m3-welle-desktop.png` });
    // V15: Spiel-Tick ohne Zeichnen in der Welle während der Fahrt
    const tick = await page.evaluate(() => { const d = (window as any).__driftholm; const t0 = performance.now(); d.advanceQuiet(300, 1 / 60); return (performance.now() - t0) / 300; }); // eslint-disable-line @typescript-eslint/no-explicit-any
    log('V15 Tick ms (Welle 1 in Fahrt, advanceQuiet)', tick.toFixed(3));
    // Wellen abschließen, Speicher voll halten, bis zum Tor
    for (let i = 0; i < 40; i++) {
      s = await st(page);
      if (s.voyage.trip?.gate === 1) break;
      if (s.mission.phase === 'attack') await finishWave(page);
      await call(page, 'setEnergy', s.energy.capacity);
      await call(page, 'setHeartHp', s.heart.max);
      await advQ(page, 60 * 5);
    }
    ps = await call(page, 'passageState');
    expect(ps.gate).toBe(1);
    // R37: Halt bei gateAt ± 1
    await advQ(page, 60 * (M3.gateBrake + 1));
    ps = await call(page, 'passageState');
    log('T8 Tor', ps);
    expect(Math.abs(ps.dist - M3.gateAt)).toBeLessThanOrEqual(1);
    expect(ps.speed).toBe(0);
    expect(ps.scenery).toBe(true);
    // R37/R38: eine beim Tor laufende Welle wird zu Ende gekämpft; nicht begonnene entfallen (zusammenhängend bis Welle 5)
    for (let i = 0; i < 20; i++) {
      s = await st(page);
      if (s.mission.phase === 'attack' && s.mission.wavesDone === M3.list.length) break;
      if (s.mission.phase === 'attack') await finishWave(page);
      await advQ(page, 60 * 2);
    }
    ps = await call(page, 'passageState');
    log('T8 entfallen', ps.skipped);
    expect(ps.skipped.length).toBeGreaterThanOrEqual(2);
    ps.skipped.forEach((w: number, i: number) => expect(w).toBe(M3.list.length - ps.skipped.length + 1 + i));
    await adv(page, 90);
    expect((await st(page)).hud.waveText).toMatch(/^Torwelle · \d+ Räuber/);
    await page.screenshot({ path: `${SHOTS}/m5-m3-tor-desktop.png` });
    // V15: alle drei Gruppen der Torwelle erschienen (Herz per Debug gehalten), dann messen
    await page.evaluate(() => { const d = (window as any).__driftholm; for (let k = 0; k < 35 * 6; k++) { d.setHeartHp(1e9); d.advanceQuiet(10, 1 / 60); } }); // eslint-disable-line @typescript-eslint/no-explicit-any
    const nG = (await st(page)).enemies.length;
    const tickG = await page.evaluate(() => { const d = (window as any).__driftholm; let t = 0; for (let k = 0; k < 10; k++) { d.setHeartHp(1e9); const t0 = performance.now(); d.advanceQuiet(10, 1 / 60); t += performance.now() - t0; } return t / 100; }); // eslint-disable-line @typescript-eslint/no-explicit-any
    log('V15 Tick ms (Torwelle, advanceQuiet)', { ms: tickG.toFixed(3), enemies: nG });
    expect(tickG).toBeLessThanOrEqual(1.5);
    const learned0 = (await st(page)).progress.learned.sail;
    // Torwelle beenden (Herz gehalten – die Testinsel ist schwächer als die M3-Insel des Balance-Plans)
    await page.evaluate(() => { const d = (window as any).__driftholm; for (let k = 0; k < 600 && d.state().mission.phase === 'attack'; k++) { d.setHeartHp(1e9); d.killAllEnemies(); d.advanceQuiet(10, 1 / 60); } }); // eslint-disable-line @typescript-eslint/no-explicit-any
    await adv(page, 2);
    s = await st(page);
    log('T8 nach Torwelle', { phase: s.mission.phase, done: s.mission.wavesDone, heart: s.heart.hp, enemies: s.enemies.length, learned: s.progress.learned });
    // R39: Torwelle → Zugsegel +1
    expect(s.progress.learned.sail).toBe(learned0 + 1);
    ps = await call(page, 'passageState');
    expect(ps.gate).toBe(2);
    // R37: Ankunft am Ende der Strecke → Sieg-Tafel
    expect(await advUntil(page, "s.mission.phase === 'won'", 60 * 120, 10)).toBeGreaterThanOrEqual(0);
    await adv(page, 2);
    s = await st(page);
    expect(s.voyage.node).toBe('E');
    expect(s.mission.missionsWon).toContain('m3');
    expect(s.hud.panelButtons).toEqual(['Zur Himmelskarte', 'Weiter bauen', 'Mission neu beginnen']);
    expect(await page.locator('#panel').innerText()).toContain(M3.victoryTitle);
    await page.screenshot({ path: `${SHOTS}/m5-m3-sieg-desktop.png` });
    expect(errors).toEqual([]);
  });

  test('T8c (CI, Review R7): Kern der Passage über die Debug-API – Torwache wächst sichtbar, Halt am Tor, Torwelle ≤ 24, Hebel im Checkpoint (R5), Welle wiederholen, Sieg, Mission neu beginnen → an D', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await m2Won(page);
    expect(await call(page, 'travelTo', 'E')).toBe('');
    await adv(page, 2);
    let s = await st(page);
    expect(s.mission).toMatchObject({ id: 'm3', phase: 'calm' });
    // Wellenzeile nennt die Torwache (Grundbesetzung)
    const G = M3.gateGrow, base = M3.gate.groups.reduce((a, g) => a + g.swarmers + g.bombers, 0);
    expect(s.hud.waveText).toContain(`Torwache ${base}`);
    // Welle 1: Hebel per Taste im Kampf → Checkpoint übernimmt die Stellung (R5); Niederlage → Welle wiederholen
    expect(await advUntil(page, "s.mission.phase === 'warning'", 60 * 60, 10)).toBeGreaterThanOrEqual(0);
    await adv(page, 2);
    const d0 = (await st(page)).voyage.drive;
    await tap(page, 'KeyC');
    const d1 = (await st(page)).voyage.drive;
    expect(d1).not.toBe(d0);
    expect((await st(page)).mission.phase).toBe('warning');
    await call(page, 'damageHeart', 1e6);
    await advUntil(page, "s.hud.panelButtons.length > 0", 60 * 10, 10);
    expect((await st(page)).hud.panelButtons[0]).toBe('Welle 1 wiederholen');
    expect(await call(page, 'defeatChoice', 'retry')).toBe(true);
    await adv(page, 2);
    const pr = await call(page, 'passageState');
    expect(pr.drive).toBe(d1);
    expect(pr.passage).toBe(true);
    expect((await st(page)).mission.phase).toBe('warning');
    // Fahrzeit über die Sollzeit hinaus (Wellen schnell beenden), dann bis kurz vor das Tor springen
    await call(page, 'setDrive', 'drift');
    for (let i = 0; i < 40; i++) {
      const ps = await call(page, 'passageState');
      if (ps.time >= G.from + G.every + 1) break;
      s = await st(page);
      if (s.mission.phase === 'attack') await finishWave(page);
      await call(page, 'setEnergy', s.energy.capacity);
      await call(page, 'setHeartHp', s.heart.max);
      await advQ(page, 60 * 10);
    }
    let ps = await call(page, 'passageState');
    expect(ps.guard.grown).toBeGreaterThanOrEqual(2);
    expect(ps.guard.size).toBe(base + ps.guard.grown * (G.swarmers + G.bombers));
    s = await st(page);
    if (s.mission.phase === 'calm') expect(s.hud.waveText).toContain(`Torwache ${ps.guard.size}`);
    await call(page, 'advanceTrip', 10000);
    for (let i = 0; i < 30; i++) {
      s = await st(page);
      if (s.voyage.trip?.gate === 1 && s.mission.wavesDone === M3.list.length) break;
      if (s.mission.phase === 'attack') await finishWave(page);
      await call(page, 'setEnergy', s.energy.capacity);
      await advQ(page, 60 * 3);
    }
    await advQ(page, 60 * (M3.gateBrake + 1));
    ps = await call(page, 'passageState');
    expect(ps.gate).toBe(1);
    expect(Math.abs(ps.dist - M3.gateAt)).toBeLessThanOrEqual(1);
    expect(ps.guard.gateT).toBeGreaterThan(0);
    const size = ps.guard.size;
    // Torwelle: alle Gruppen erscheinen, nie mehr als 24 zugleich
    expect(await advUntil(page, "s.mission.phase === 'attack'", 60 * 30, 5)).toBeGreaterThanOrEqual(0);
    let maxN = 0;
    for (let k = 0; k < 8; k++) {
      await page.evaluate(() => { const d = (window as any).__driftholm; for (let j = 0; j < 24; j++) { d.setHeartHp(1e9); d.advanceQuiet(10, 1 / 60); } }); // eslint-disable-line @typescript-eslint/no-explicit-any
      maxN = Math.max(maxN, (await st(page)).enemies.length);
    }
    log('T8c Torwache', { size, maxN });
    expect(maxN).toBeLessThanOrEqual(TUNING.combat.maxEnemies);
    expect(maxN).toBeGreaterThan(0);
    await page.evaluate(() => { const d = (window as any).__driftholm; for (let k = 0; k < 600 && d.state().mission.phase === 'attack'; k++) { d.setHeartHp(1e9); d.killAllEnemies(); d.advanceQuiet(10, 1 / 60); } }); // eslint-disable-line @typescript-eslint/no-explicit-any
    log('T8c nach Torwelle', { phase: (await st(page)).mission.phase, ps: await call(page, 'passageState') });
    await call(page, 'setDrive', 'full');
    expect(await advUntil(page, "s.mission.phase === 'won'", 60 * 90, 10)).toBeGreaterThanOrEqual(0);
    await adv(page, 2);
    s = await st(page);
    expect(s.voyage.node).toBe('E');
    expect(s.mission.missionsWon).toContain('m3');
    // R40: „Mission neu beginnen“ → angelegt an D, legt sofort wieder ab
    expect(s.hud.panelButtons).toContain('Mission neu beginnen');
    expect(await call(page, 'victoryChoice', 'restart')).toBe(true);
    await adv(page, 2);
    s = await st(page);
    expect(s.mission).toMatchObject({ id: 'm3', phase: 'calm', wavesDone: 0 });
    expect(s.voyage.trip.from).toBe('D');
    expect(errors).toEqual([]);
  });

  test('T8b: Treiben → alle Wellen (W1–W4, QA-Nachbesserung: W5 entfällt) + Tor; Niederlage → Welle wiederholen (Strecke, Hebel vom Checkpoint), Mission neu beginnen → an D (R38, R40)', async ({ page }) => {
    test.skip(CI, 'lange Simulation');
    test.setTimeout(300_000);
    const errors = await boot(page);
    await m2Won(page);
    expect(await call(page, 'travelTo', 'E')).toBe('');
    await call(page, 'setDrive', 'drift');
    const faced: number[] = [];
    let cp: { dist: number; drive: string } | null = null;
    let w5 = false;
    for (let i = 0; i < 80; i++) {
      const s = await st(page);
      if (s.voyage.trip?.gate === 1) break;
      if (s.mission.phase === 'warning' && !faced.includes(s.mission.wave)) faced.push(s.mission.wave);
      if (s.mission.phase === 'attack') {
        // Welle 2: Niederlage erzwingen und wiederholen
        if (s.mission.wave === 2 && !cp) {
          cp = { dist: (await call(page, 'passageState')).dist, drive: s.voyage.drive };
          await call(page, 'setDrive', 'full');
          await call(page, 'damageHeart', s.heart.max * 2);
          await advUntil(page, "s.hud.panelButtons.length > 0", 60 * 10, 10);
          expect((await st(page)).hud.panelButtons[0]).toBe('Welle 2 wiederholen');
          expect(await call(page, 'defeatChoice', 'retry')).toBe(true);
          await adv(page, 2);
          const r = await st(page);
          const ps = await call(page, 'passageState');
          log('T8b Welle wiederholen', { ps, phase: r.mission.phase, wave: r.mission.wave });
          expect(r.mission.phase).toBe('warning');
          expect(r.mission.wave).toBe(2);
          expect(ps.drive).toBe('drift');
          expect(ps.dist).toBeLessThan(cp.dist + 0.5);
          expect(ps.passage).toBe(true);
          continue;
        }
        if (s.mission.wave === M3.list.length && !w5) {
          // V15: schwerste Welle in Fahrt (letzte Welle vor dem Tor, beide Gruppen erschienen)
          for (let k = 0; k < 6; k++) { await call(page, 'setHeartHp', s.heart.max); await advQ(page, 60 * 5); }
          const n5 = (await st(page)).enemies.length;
          const sp = (await call(page, 'passageState')).speed;
          const t5 = await page.evaluate(() => { const d = (window as any).__driftholm; let t = 0; for (let k = 0; k < 10; k++) { d.setHeartHp(1e9); const t0 = performance.now(); d.advanceQuiet(10, 1 / 60); t += performance.now() - t0; } return t / 100; }); // eslint-disable-line @typescript-eslint/no-explicit-any
          log(`V15 Tick ms (Welle ${M3.list.length} in Fahrt, advanceQuiet)`, { ms: t5.toFixed(3), enemies: n5, speed: sp });
          expect(t5).toBeLessThanOrEqual(1.5);
          w5 = true;
        }
        await finishWave(page);
      }
      await call(page, 'setEnergy', s.energy.capacity);
      await call(page, 'setHeartHp', s.heart.max);
      await advQ(page, 60 * 5);
    }
    const ps = await call(page, 'passageState');
    log('T8b Treiben', { faced, skipped: ps.skipped, time: ps.time });
    expect(ps.gate).toBe(1);
    expect(ps.skipped).toEqual([]);
    expect(faced).toEqual(M3.list.map((_: unknown, i: number) => i + 1));
    // Niederlage in der Torwelle → „Mission neu beginnen“: angelegt an D, Mission 3 von vorn, legt wieder ab
    await advUntil(page, "s.mission.phase === 'attack'", 60 * 20, 5);
    await call(page, 'damageHeart', 100000);
    await advUntil(page, "s.hud.panelButtons.length > 0", 60 * 10, 10);
    expect(await call(page, 'defeatChoice', 'restart')).toBe(true);
    await adv(page, 2);
    const s = await st(page);
    const p2 = await call(page, 'passageState');
    log('T8b neu begonnen', { p2, node: s.voyage.node, mission: s.mission });
    expect(s.mission).toMatchObject({ id: 'm3', phase: 'calm', wavesDone: 0 });
    expect(p2.passage).toBe(true);
    expect(p2.dist).toBeLessThan(5);
    expect(s.voyage.trip.from).toBe('D');
    expect(errors).toEqual([]);
  });

  test('R29: Hinterhalt hält den Werkbank-Auftrag (held), Zeit schnell → normal, Checkpoint geschrieben; nach dem Sieg läuft er weiter', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await boot(page);
    await call(page, 'startWave', 5, { skipWarning: true });
    await adv(page, 2);
    await finishWave(page);
    await adv(page, 2);
    await call(page, 'victoryChoice', 'continue');
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 30);
    await call(page, 'setEnergy', (await st(page)).energy.capacity);
    await call(page, 'learnKniff', 'stack', 1);
    expect(await call(page, 'startKniff', 'stack')).toBeTruthy();
    await advQ(page, 60);
    let s = await st(page);
    expect(s.progress.job).toMatchObject({ id: 'stack', held: false });
    expect(await call(page, 'travelTo', 'B', { event: 'ambush' })).toBe('');
    await call(page, 'setTimeScale', 'fast');
    await call(page, 'advanceTrip', 10000);
    expect(await advUntil(page, "s.mission.side && s.mission.phase === 'warning'", 60 * 60, 5)).toBeGreaterThanOrEqual(0);
    await adv(page, 2);
    s = await st(page);
    expect(s.mission.checkpoint).toBe(true);
    expect(s.timeScale.step).toBe('normal');
    await advQ(page, 60 * (TUNING.travel.ambush.warningTime + 2));
    await adv(page, 2);
    s = await st(page);
    expect(s.mission.phase).toBe('attack');
    const p0 = s.progress.job.progress;
    await advQ(page, 60 * 5);
    s = await st(page);
    log('R29 Werkbank im Hinterhalt', s.progress.job);
    expect(s.progress.job.held).toBe(true);
    expect(s.progress.job.progress).toBeCloseTo(p0, 6);
    for (let i = 0; i < 20 && (await st(page)).mission.side; i++) { await call(page, 'killAllEnemies'); await advQ(page, 4 * 60); }
    await advQ(page, 60 * 3);
    s = await st(page);
    expect(s.mission.side).toBeNull();
    expect(s.progress.job === null || s.progress.job.held === false).toBe(true);
    expect(errors).toEqual([]);
  });
});
