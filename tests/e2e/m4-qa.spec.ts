/**
 * QA M4 – Ausbau (Desktop/Gamepad), aus Spielersicht. Ergänzt die Engineer-Tests `m4.spec.ts` um:
 * Funde K1/K2 mit echter Eingabe (Kante, Jetpack, Gleiter), Überladung-Ermüdung (B1) und ihre Hinweise, Fortschritts-Sicherheit
 * (Speichern/Laden in allen Phasen, Mission 2 Neustart, Relikt im Flug, Werkbank über Neuladen, Kniff doppelt), Randfälle
 * (Gürtel/Truhe voll, Werkbank ohne Energie, Schnell 3× während Auftrag, Gleiter-Zerstörung), UI-Texte gegen TUNING und
 * Leistung Mission 2 Welle 6 mit Zeichnen. Alle Tests sammeln pageerror + console.error (boot) und prüfen am Ende `errors` = [].
 */
import { test, expect, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, boot, reload, st, adv, advQ, call, advUntil, log, tap, press, release, finishWave, launch, fakePad, padTap } from './m3-qa-helpers';

const SHOTS = 'tests/e2e/screenshots'; // Auswahl verkleinert in docs/qa/m4-shots
const CI = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI;
const PF = TUNING.progress;
const KINDS = ['windmill:crystal', 'generator:crystal', 'pylon:crystal', 'turret:crystal', 'hailTower:crystal', 'windmill:glut', 'generator:glut', 'pylon:glut', 'turret:glut'];
async function giveKinds(page: Page, n: number, each = 1, from = 0) {
  for (let i = from; i < from + n; i++) { const [t, v] = KINDS[i].split(':'); await call(page, 'giveRelic', t, v, each); }
}
/** Toasts der nächsten n Frames in Reihenfolge (jeder Wechsel einmal) */
async function collectToasts(page: Page, frames: number): Promise<string[]> {
  return page.evaluate((frames) => {
    const d = (window as any).__driftholm; // eslint-disable-line @typescript-eslint/no-explicit-any
    const out: string[] = [];
    for (let i = 0; i < frames; i++) {
      const t = d.state().hud.toast as string;
      if (t && out[out.length - 1] !== t) out.push(t);
      d.advanceQuiet(1, 1 / 60);
    }
    return out;
  }, frames);
}
const yawTo = (fromX: number, fromZ: number, toX: number, toZ: number) => Math.atan2(-(toX - fromX), -(toZ - fromZ)); // Vorwärts = (−sin, −cos)

test.describe('QA M4 – Funde K1/K2 mit echter Eingabe', () => {
  test('QA4-1 K1: von der Kante bei 170° hinunter – jeder Anlauf landet auf der Felsnase (F1), Aufsammeln, Rückweg „Space + W sofort“ ≤ 4 s mit ≥ 30 % Treibstoff (F2)', async ({ page }) => {
    test.setTimeout(180_000);
    test.skip(CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const errors = await boot(page);
    const k1 = (await call(page, 'finds')).find((f: S) => f.id === 'K1');
    const L = PF.finds[0].ledge!;
    const a = (L.deg * Math.PI) / 180;
    const edge = await call(page, 'homeEdge', a);
    const out = { x: Math.cos(a), z: Math.sin(a) };
    const ledgeR = Math.hypot(k1.x, k1.z), face = ledgeR - L.radius + L.inset;
    // Nachbesserung 11.3.4: die begehbare Nase liegt ganz außerhalb des Inselrands (Wand-Außenfläche ≥ Rand)
    expect(face).toBeGreaterThanOrEqual(edge - 1e-6);
    const results: Record<string, S> = {};
    // Anlauf aus 4 m innerhalb der Kante, Blick nach außen, W gehalten bis zum Abgang; danach je Variante
    for (const variant of ['W gehalten', 'W los nach dem Abgang', 'S kurz (leichtes Gegensteuern)', 'S gehalten (Gegensteuern)']) {
      await call(page, 'teleport', out.x * (edge - 4), 6, out.z * (edge - 4));
      await adv(page, 60);
      expect((await st(page)).player.dead).toBe(false);
      await call(page, 'setCameraYaw', yawTo(0, 0, out.x, out.z));
      await adv(page, 2);
      await press(page, 'KeyW');
      let s = await st(page);
      // Abgang = kein Boden mehr unter den Füßen hinter dem Rand (die Wandkrone gehört noch zur Kante)
      for (let i = 0; i < 200 && (s.player.grounded || Math.hypot(s.player.x, s.player.z) < edge) && s.player.y > k1.y + 4; i++) { await adv(page, 1); s = await st(page); }
      const leftAt = Math.hypot(s.player.x, s.player.z);
      const vOut = s.player.vx * out.x + s.player.vz * out.z;
      if (variant !== 'W gehalten') await release(page, 'KeyW');
      if (variant.startsWith('S')) await press(page, 'KeyS');
      let landed: S = null, minY = 1e9, rAtLedge = -1;
      for (let i = 0; i < 90; i++) {
        await adv(page, 2);
        if (variant.startsWith('S kurz') && i === 4) await release(page, 'KeyS'); // ≈ 0,15 s Gegensteuern
        s = await st(page);
        if (rAtLedge < 0 && s.player.y < k1.y + 0.5) rAtLedge = Math.hypot(s.player.x, s.player.z);
        minY = Math.min(minY, s.player.y);
        if (s.player.dead || s.player.y < k1.y - 12) break;
        if (s.player.grounded && s.player.y < k1.y + 3) { landed = s.player; break; }
      }
      await release(page, 'KeyW'); await release(page, 'KeyS');
      results[variant] = { leftAt: leftAt.toFixed(2), vOut: vOut.toFixed(1), rAtLedge: rAtLedge.toFixed(1), ...(landed ? { landed: true, r: Math.hypot(landed.x, landed.z).toFixed(2), dy: (landed.y - k1.y).toFixed(2) } : { landed: false, minYBelowLedge: (k1.y - minY).toFixed(1) }) };
      if (!landed) { await advUntil(page, '!s.player.dead && s.player.grounded && s.player.y > 0', 900); await adv(page, 30); } // Respawn abwarten
    }
    log('QA4-1 Landung auf der Felsnase', { edge: edge.toFixed(2), face: face.toFixed(2), ledgeR: ledgeR.toFixed(2), outer: (ledgeR + L.radius).toFixed(2), results });
    for (const v of Object.keys(results)) expect(results[v].landed, v).toBe(true);
    // Rückweg: Treibstoff voll, Blick zur Inselmitte; Space + W sofort bzw. erst senkrecht über Randhöhe, dann W – Space jeweils
    // los, sobald man über der Insel ist
    const tryReturn = async (startR: number, strategy: 'hoch dann W' | 'Space + W sofort') => {
      await call(page, 'teleport', out.x * startR, k1.y + 1.5, out.z * startR);
      await adv(page, 90);
      await advUntil(page, 's.player.fuel >= 0.999 && s.player.grounded', 900);
      let s = await st(page);
      expect(s.player.grounded).toBe(true);
      await call(page, 'setCameraYaw', yawTo(s.player.x, s.player.z, 0, 0));
      await press(page, 'Space');
      if (strategy === 'Space + W sofort') await press(page, 'KeyW');
      let home = -1, maxUp = -1e9, spaceDown = true, wDown = strategy === 'Space + W sofort', fuelHome = -1;
      for (let i = 0; i < 48 * 15 && home < 0; i++) {
        await adv(page, 1);
        s = await st(page);
        const r = Math.hypot(s.player.x, s.player.z);
        maxUp = Math.max(maxUp, s.player.y - k1.y);
        if (strategy === 'hoch dann W' && !wDown && s.player.y > k1.y + L.below + 1) { wDown = true; await press(page, 'KeyW'); }
        if (spaceDown && r < edge - 0.5) { await release(page, 'Space'); spaceDown = false; }
        if (s.player.grounded && r < edge - 1) { home = i; fuelHome = s.player.fuel; }
        if (s.player.dead || (s.player.grounded && s.player.fuel < 0.05 && i > 60)) break;
      }
      await release(page, 'Space'); await release(page, 'KeyW');
      await advUntil(page, '!s.player.dead && s.player.grounded', 900);
      return { home: home >= 0, t: home >= 0 ? home / 60 : 99, maxUp: maxUp.toFixed(1), fuel: fuelHome };
    };
    const landR = Number(results['W gehalten'].r);
    const ret = {
      'Landepunkt (W gehalten), Space + W sofort': await tryReturn(landR, 'Space + W sofort'),
      'Wandfuß, Space + W sofort': await tryReturn(face + 0.45, 'Space + W sofort'),
      'Außenrand, Space + W sofort': await tryReturn(ledgeR + L.radius - 0.6, 'Space + W sofort'),
      'Außenrand, hoch dann W': await tryReturn(ledgeR + L.radius - 0.6, 'hoch dann W'),
    };
    log('QA4-1 Rückweg', { landR, ledgeR: ledgeR.toFixed(2), ret });
    expect((await st(page)).progress.found).toContain('K1');
    for (const [k, v] of Object.entries(ret)) {
      expect(v.home, k).toBe(true);
      if (k.includes('Space + W sofort')) {
        expect(v.t, k).toBeLessThanOrEqual(4);
        expect(v.fuel, k).toBeGreaterThanOrEqual(0.3);
      }
    }
    expect(errors).toEqual([]);
  });

  test('QA4-1b K1 (F3): von jeder Stelle der Felsnase steigt das Jetpack senkrecht frei über die Randhöhe, dann W zurück', async ({ page }) => {
    test.setTimeout(120_000);
    test.skip(CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const errors = await boot(page);
    const k1 = (await call(page, 'finds')).find((f: S) => f.id === 'K1');
    const L = PF.finds[0].ledge!;
    const a = (L.deg * Math.PI) / 180;
    const edge = await call(page, 'homeEdge', a);
    const out = { x: Math.cos(a), z: Math.sin(a) }, side = { x: -Math.sin(a), z: Math.cos(a) };
    const ledgeR = Math.hypot(k1.x, k1.z), face = ledgeR - L.radius + L.inset;
    // Stellen: Wandfuß Mitte und seitlich, Mitte, Außenrand (Abstand zur Wand ≥ Kapselradius)
    const spots: Record<string, [number, number]> = { 'Wandfuß Mitte': [face + 0.45, 0], 'Wandfuß links': [face + 0.6, -1.3], 'Wandfuß rechts': [face + 0.6, 1.3], Mitte: [ledgeR, 0], Außenrand: [ledgeR + L.radius - 0.6, 0] };
    const res: Record<string, S> = {};
    for (const [name, [r, t]] of Object.entries(spots)) {
      await call(page, 'teleport', out.x * r + side.x * t, k1.y + 1.5, out.z * r + side.z * t);
      await adv(page, 90);
      await advUntil(page, 's.player.fuel >= 0.999 && s.player.grounded', 900);
      expect((await st(page)).player.grounded, name).toBe(true);
      await call(page, 'setCameraYaw', yawTo(out.x, out.z, 0, 0));
      await press(page, 'Space');
      // senkrecht hoch (nur Space); über Randhöhe zusätzlich W, Space los, sobald man über der Insel ist.
      // Laufzeit (M5 25): dieselbe Schleife Bild für Bild im Browser ohne Zeichnen (advanceQuiet, gleiche Spiel-Logik) und ohne zwei
      // Rundreisen je Bild – vorher ≈ 2 min über der 120-s-Grenze, jetzt wenige Sekunden; Messwerte (maxUp, ceiling, home) unverändert
      const { maxUp, home, ceiling } = await page.evaluate(([k1y, below, edge]) => {
        const d = (window as any).__driftholm; // eslint-disable-line @typescript-eslint/no-explicit-any
        let maxUp = -1e9, home = false, ceiling = 0, fwd = false, spaceDown = true;
        for (let i = 0; i < 40 * 15 && !home; i++) {
          d.advanceQuiet(1, 1 / 60);
          const p = d.state().player;
          const rr = Math.hypot(p.x, p.z);
          maxUp = Math.max(maxUp, p.y - k1y);
          if (p.jetpack && Math.abs(p.vy) < 0.05 && p.y - k1y < below) ceiling++;
          if (!fwd && p.y > k1y + below + 1) { fwd = true; d.press('KeyW'); }
          if (spaceDown && rr < edge - 0.5) { spaceDown = false; d.release('Space'); }
          home = p.grounded && rr < edge - 1;
          if (p.dead) break;
        }
        return { maxUp, home, ceiling };
      }, [k1.y, L.below, edge] as const);
      await release(page, 'Space'); await release(page, 'KeyW');
      await advUntil(page, '!s.player.dead && s.player.grounded', 900);
      res[name] = { maxUp: maxUp.toFixed(1), ceiling, home };
    }
    log('QA4-1b Felsnase überall frei', { face: face.toFixed(2), edge: edge.toFixed(2), res });
    for (const [name, v] of Object.entries(res)) {
      expect(v.ceiling, name).toBe(0);
      expect(v.home, name).toBe(true);
    }
    await page.screenshot({ path: `${SHOTS}/m4qa-k1-ueberhang.png` });
    expect(errors).toEqual([]);
  });

  test('QA4-2 K2: Gleiter-Abspringen über dem Mooszahn verweigert, Jetpack-Sprung hinüber, zu Fuß zur Rolle (Klingeln), Aufsammeln, Neuladen; Rückweg per Jetpack', async ({ page }) => {
    test.setTimeout(180_000);
    test.skip(CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const errors = await boot(page, '?test&webgl&save&fresh');
    const nb = await call(page, 'neighborIsland');
    const k2 = (await call(page, 'finds')).find((f: S) => f.id === 'K2');
    const a = (300 * Math.PI) / 180;
    const rel = { x: k2.x - nb.x, z: k2.z - nb.z };
    log('QA4-2 K2', { r: Math.hypot(rel.x, rel.z).toFixed(2), deg: ((Math.atan2(rel.z, rel.x) * 180) / Math.PI + 360) % 360, y: k2.y, groundY: nb.groundY });
    expect(Math.abs(Math.hypot(rel.x, rel.z) - 9)).toBeLessThan(0.3);
    expect(Math.abs(Math.atan2(rel.z, rel.x) - (a - 2 * Math.PI))).toBeLessThan((2 * Math.PI) / 180);
    // Gleiter: Abspringen geht nur über der Heimatinsel (M3) – über dem Mooszahn verweigert
    await launch(page);
    const yaw = Math.atan2(-(nb.x - 0), -(nb.z - 0));
    await call(page, 'gliderPose', { x: nb.x * 0.6, y: nb.groundY + 9, z: nb.z * 0.6, yaw, pitch: -0.05, bank: 0, speed: 14, targetSpeed: 14 });
    await advUntil(page, `Math.hypot(s.glider.x - ${nb.x}, s.glider.z - ${nb.z}) < 5`, 600);
    let s = await st(page);
    const bailed = await call(page, 'gliderBail');
    log('QA4-2 Abspringen über dem Mooszahn', { bailed, h: s.glider.heightAboveGround, hint: await page.locator('#hint').textContent() });
    expect(bailed).toBe(false);
    await call(page, 'gliderExit');
    await adv(page, 30);
    const c0 = s.audio.chimes;
    // zu Fuß: Jetpack-Sprung von der Heimatkante zum Mooszahn (M2-Weg)
    const u = { x: nb.x / Math.hypot(nb.x, nb.z), z: nb.z / Math.hypot(nb.x, nb.z) };
    const he = await call(page, 'homeEdge', Math.atan2(u.z, u.x));
    await call(page, 'teleport', u.x * (he - 2), 6, u.z * (he - 2));
    await adv(page, 60);
    await call(page, 'setCameraYaw', yawTo(0, 0, u.x, u.z));
    await press(page, 'KeyW'); await press(page, 'Space');
    let onNb = -1;
    for (let i = 0; i < 40 && onNb < 0; i++) {
      await adv(page, 15);
      s = await st(page);
      if (s.player.grounded && Math.hypot(s.player.x - nb.x, s.player.z - nb.z) < 11) onNb = i;
      if (s.player.dead) break;
    }
    await release(page, 'KeyW'); await release(page, 'Space');
    log('QA4-2 Sprung zum Mooszahn', { onNb, dead: s.player.dead, fuel: s.player.fuel });
    expect(onNb).toBeGreaterThanOrEqual(0);
    await adv(page, 60);
    s = await st(page);
    // zu Fuß zur Rolle (Blick zur Rolle, W), Klingeln zählen (ab Absprung)
    await call(page, 'setCameraYaw', yawTo(s.player.x, s.player.z, k2.x, k2.z));
    await press(page, 'KeyW');
    let got = -1;
    for (let i = 0; i < 80 && got < 0; i++) {
      await adv(page, 6);
      s = await st(page);
      if (s.progress.found.includes('K2')) got = i;
      else await call(page, 'setCameraYaw', yawTo(s.player.x, s.player.z, k2.x, k2.z));
    }
    await release(page, 'KeyW');
    log('QA4-2 Weg zur Rolle', { got, dist: Math.hypot(s.player.x - k2.x, s.player.z - k2.z), chimes: s.audio.chimes - c0, regen: s.progress.learned.regen });
    expect(got).toBeGreaterThanOrEqual(0);
    expect(s.progress.learned.regen).toBe(1);
    expect(s.audio.chimes - c0).toBeGreaterThan(0);
    await adv(page, 2);
    await page.screenshot({ path: `${SHOTS}/m4qa-k2-mooszahn.png` });
    // Neuladen: Fund bleibt gefunden, Kniff bleibt gelernt
    await call(page, 'save');
    await reload(page, '?test&webgl&save');
    s = await st(page);
    expect(s.progress.found).toContain('K2');
    expect(s.progress.learned.regen).toBe(1);
    expect((await call(page, 'finds')).find((f: S) => f.id === 'K2').found).toBe(true);
    // Rückweg vom Mooszahn per Jetpack (wie M2: Kante zu Kante 12 m, Mooszahn 4 m tiefer)
    const edgePt = { x: nb.x - (nb.x / Math.hypot(nb.x, nb.z)) * 10, z: nb.z - (nb.z / Math.hypot(nb.x, nb.z)) * 10 };
    await call(page, 'teleport', edgePt.x, nb.groundY + 2, edgePt.z);
    await adv(page, 60);
    await call(page, 'setCameraYaw', yawTo(edgePt.x, edgePt.z, 0, 0));
    await press(page, 'KeyW'); await press(page, 'Space');
    let homeAt = -1;
    for (let i = 0; i < 40 && homeAt < 0; i++) {
      await adv(page, 15);
      s = await st(page);
      if (s.player.grounded && Math.hypot(s.player.x, s.player.z) < (await call(page, 'homeEdge', Math.atan2(s.player.z, s.player.x)))) homeAt = i;
      if (s.player.dead) break;
    }
    await release(page, 'KeyW'); await release(page, 'Space');
    log('QA4-2 Rückweg Jetpack', { homeAt, dead: s.player.dead, fuel: s.player.fuel });
    expect(homeAt).toBeGreaterThanOrEqual(0);
    expect(errors).toEqual([]);
  });
});

test.describe('QA M4 – Überladung ermüdet (B1)', () => {
  test('QA4-3 Kuppel über dem Herz, Schild vor im Angriff: voll bis 12 s, Abfall auf 0,5 in 6 s, Toast genau 1×; Abwehr vor 3 s → frisch; kein zweiter Toast', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    const P = TUNING.build.buildings.pylon;
    // Kuppel: Pylon auf dem Sockel, der das Herz deckt
    const socks = await call(page, 'sockets');
    let pylonAt = -1;
    for (const q of socks) {
      if (q.state !== 'empty') continue;
      await call(page, 'build', q.id, 'pylon', 'crystal', { instant: true, free: true });
      await adv(page, 2);
      if ((await st(page)).heart.shielded) { pylonAt = q.id; break; }
      await call(page, 'demolish', q.id, { instant: true });
      await adv(page, 2);
    }
    log('QA4-3 Kuppel-Sockel', pylonAt);
    expect(pylonAt).toBeGreaterThanOrEqual(0);
    await call(page, 'setEnergy', 1000);
    await call(page, 'setPriority', 'shield');
    await call(page, 'startWave', 3, { skipWarning: true });
    await call(page, 'setEnemyAI', false);
    const trace: { t: number; stam: number; eff: number; toast: string }[] = [];
    const toasts = await page.evaluate(() => {
      const d = (window as any).__driftholm; // eslint-disable-line @typescript-eslint/no-explicit-any
      const out: { t: number; stam: number; eff: number; toast: string }[] = [];
      for (let i = 0; i < 60 * 26; i++) {
        d.advanceQuiet(1, 1 / 60);
        if (i % 30 === 0) { const s = d.state(); out.push({ t: i / 60, stam: s.energy.boostStamina, eff: s.energy.boostEff, toast: s.hud.toast }); }
      }
      return out;
    });
    trace.push(...toasts);
    const at = (t: number) => trace.reduce((b, x) => (Math.abs(x.t - t) < Math.abs(b.t - t) ? x : b));
    log('QA4-3 Verlauf', trace.filter((_, i) => i % 4 === 0).map((x) => `${x.t.toFixed(0)}s ${x.stam.toFixed(2)}/${x.eff.toFixed(2)} ${x.toast.slice(0, 30)}`));
    // voll bis ≈ fatigueHold (+ Hochlauf boostUp), dann Abfall auf fatigueFloor
    expect(at(P.fatigueHold - 1).stam).toBe(1);
    expect(at(P.fatigueHold + P.fatigueFade + P.boostUp + 1).stam).toBeCloseTo(P.fatigueFloor, 2);
    const fat = [...new Set(trace.map((x) => x.toast).filter((x) => x.startsWith('Überladung ermüdet')))];
    expect(fat.length).toBe(1);
    expect(fat[0]).toContain('[V]');
    // Abwehr vor 3 s → frisch
    await call(page, 'setPriority', 'defense');
    await advQ(page, 60 * (P.fatigueHold + P.fatigueFade) / P.fatigueRecover + 30);
    let s = await st(page);
    expect(s.energy.boostStamina).toBe(1);
    expect(s.energy.boostStrain).toBe(0);
    // erneut Schild vor bis zur Ermüdung: kein zweiter Toast in dieser Mission
    await call(page, 'setPriority', 'shield');
    const t2 = await collectToasts(page, 60 * 22);
    s = await st(page);
    log('QA4-3 zweiter Durchlauf', { toasts: t2, stam: s.energy.boostStamina });
    expect(s.energy.boostStamina).toBeLessThan(1);
    expect(t2.filter((x) => x.startsWith('Überladung ermüdet')).length).toBe(0);
    expect(errors).toEqual([]);
  });

  test('QA4-3b „Überladung ermüdet“ kommt nach „Mission neu beginnen“ in Mission 1 wieder (F5)', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    const domeAndShield = async () => {
      for (const q of await call(page, 'sockets')) {
        if (q.state !== 'empty') continue;
        await call(page, 'build', q.id, 'pylon', 'crystal', { instant: true, free: true });
        await adv(page, 2);
        if ((await st(page)).heart.shielded) break;
        await call(page, 'demolish', q.id, { instant: true });
      }
      await call(page, 'setEnergy', 500);
      await call(page, 'setPriority', 'shield');
    };
    await domeAndShield();
    await call(page, 'startWave', 3, { skipWarning: true });
    await call(page, 'setEnemyAI', false);
    const t1 = await collectToasts(page, 60 * 24);
    expect(t1.filter((x) => x.startsWith('Überladung ermüdet')).length).toBe(1);
    await call(page, 'setMissionPhase', 'lost');
    await advUntil(page, "s.hud.overlay === 'defeat'", 60 * 10, 10);
    expect(await call(page, 'defeatChoice', 'restart')).toBe(true);
    await adv(page, 10);
    expect((await st(page)).mission.wavesDone).toBe(0);
    await domeAndShield();
    await call(page, 'startWave', 3, { skipWarning: true });
    await call(page, 'setEnemyAI', false);
    const t2 = await collectToasts(page, 60 * 24);
    log('QA4-3b nach Neubeginn', t2);
    expect(errors).toEqual([]);
    expect(t2.filter((x) => x.startsWith('Überladung ermüdet')).length).toBe(1);
  });

  test('QA4-4 Schild vor ohne Kuppel: keine Überladung, kein „Überladung ermüdet“-Toast (F4)', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await boot(page);
    await call(page, 'setPriority', 'shield');
    await call(page, 'startWave', 3, { skipWarning: true });
    await call(page, 'setEnemyAI', false);
    const t = await collectToasts(page, 60 * 25);
    const s = await st(page);
    log('QA4-4 ohne Kuppel', { toasts: t, stam: s.energy.boostStamina, strain: s.energy.boostStrain, pylons: s.energy.pylons.length });
    expect(s.energy.pylons.length).toBe(0);
    expect(t.filter((x) => x.startsWith('Überladung ermüdet'))).toEqual([]);
    expect(s.energy.boostStrain).toBe(0);
    expect(s.energy.boostStamina).toBe(1);
    expect(errors).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------
// Fortschritts-Sicherheit
// ---------------------------------------------------------------------------------------------------------------------------
const SAVEQ = '?test&webgl&save';
/** Neuladen wie ein Spieler (pagehide speichert nur in Ruhe/Sieg; im Kampf bleibt der Checkpoint) */
async function playerReload(page: Page) {
  await reload(page, SAVEQ);
  await adv(page, 2);
}
/** Nach dem Neuladen läuft das Spiel bis stopLoop() kurz in Echtzeit weiter (Test-Rahmen) – Auftrag darf ≤ 0,1 weiter sein,
 *  nie zurück; gezogene Energie passt zum Fortschritt. */
function expectJobKept(after: S, before: S, cost: number) {
  expect(after.id).toBe(before.id);
  expect(after.level).toBe(before.level);
  expect(after.progress).toBeGreaterThanOrEqual(before.progress - 0.01);
  expect(after.progress - before.progress).toBeLessThan(0.1);
  expect(Math.abs(after.drawn - after.progress * cost)).toBeLessThan(0.1);
}
const keyOf = (s: S) => ({
  learned: s.progress.learned, done: s.progress.done, found: s.progress.found, slots: s.belt.slotCount, stack: s.belt.stackLimit,
  reserve: s.timeScale.reserve.max, vault: s.vault.slots.filter(Boolean),
});

test.describe('QA M4 – Fortschritts-Sicherheit', () => {
  test('QA4-5 Mission 1: Speichern/Laden in Ruhe, Vorwarnung, Angriff, verloren, gewonnen – Kniffe, Auftrag, Truhe bleiben', async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const errors = await boot(page, SAVEQ + '&fresh');
    await call(page, 'build', 5, 'vault', 'crystal', { instant: true, free: true });
    await call(page, 'vaultGive', 'turret:glut', 2);
    await call(page, 'learnKniff', 'beltSlot', 2);
    await call(page, 'completeKniff', 'stack', 1);
    await call(page, 'findKniff', 'K1');
    await call(page, 'setEnergy', 100);
    expect(await call(page, 'startKniff', 'beltSlot')).toBe(true);
    await advQ(page, 4 * 60);
    let s = await st(page);
    const job0 = s.progress.job;
    const k0 = keyOf(s);
    log('QA4-5 Ausgang', { job0, k0 });
    // Ruhe
    await playerReload(page);
    s = await st(page);
    expect(keyOf(s)).toEqual(k0);
    expectJobKept(s.progress.job, job0, PF.kniffe.beltSlot.cost[0]);
    // Vorwarnung (natürlicher Wellenstart, Checkpoint) – Auftrag ruht
    await call(page, 'startWave', 1);
    await adv(page, 30);
    s = await st(page);
    expect(s.mission.phase).toBe('warning');
    expect(s.progress.job.held).toBe(true);
    const jobW = s.progress.job;
    await playerReload(page);
    s = await st(page);
    log('QA4-5 nach Neuladen in der Vorwarnung', { phase: s.mission.phase, wave: s.mission.wave, job: s.progress.job, toast: s.hud.toast });
    expect(s.mission.phase).toBe('warning');
    expect(keyOf(s)).toEqual(k0);
    expect(s.progress.job).not.toBeNull();
    expect(s.progress.job.progress).toBeCloseTo(jobW.progress, 2); // ruht: kein Fortschritt im Kampf, auch nicht beim Laden
    expect(s.progress.job.held).toBe(true);
    // Angriff
    await advUntil(page, "s.mission.phase === 'attack'", 60 * 20, 10);
    await call(page, 'findKniff', 'K2'); // Fund im Kampf
    await advQ(page, 60);
    s = await st(page);
    expect(s.progress.found).toContain('K2');
    await playerReload(page);
    s = await st(page);
    const foundAfterAttackReload = s.progress.found;
    log('QA4-5 nach Neuladen im Angriff', { phase: s.mission.phase, found: s.progress.found, learned: s.progress.learned, job: s.progress.job });
    expect(s.mission.phase).toBe('warning');
    expect(s.progress.learned.beltSlot).toBe(3);
    expect(s.progress.job).not.toBeNull();
    // verloren
    await advUntil(page, "s.mission.phase === 'attack'", 60 * 20, 10);
    await call(page, 'setMissionPhase', 'lost');
    await advQ(page, 60 * 6);
    s = await st(page);
    expect(s.mission.phase).toBe('lost');
    await playerReload(page);
    s = await st(page);
    log('QA4-5 nach Neuladen verloren', { phase: s.mission.phase, wave: s.mission.wave, heart: s.heart.hp, job: s.progress.job });
    expect(s.mission.phase).toBe('warning');
    expect(s.heart.hp).toBeGreaterThan(0);
    expect(s.progress.job).not.toBeNull();
    // gewonnen (Welle 5 ohne Vorwarnung, alle besiegen)
    await call(page, 'startWave', 5, { skipWarning: true });
    await finishWave(page);
    await advQ(page, 60 * 8);
    s = await st(page);
    expect(s.mission.phase).toBe('won');
    expect(s.hud.panelButtons[0]).toBe('Zur Himmelskarte');
    const learnedWon = s.progress.learned;
    await playerReload(page);
    s = await st(page);
    log('QA4-5 nach Neuladen gewonnen', { phase: s.mission.phase, overlay: s.hud.overlay, won: s.mission.missionsWon, learned: s.progress.learned, job: s.progress.job, dropped: (await call(page, 'dropped')).map((d: S) => d.key) });
    expect(s.mission.phase).toBe('won');
    expect(s.progress.learned).toEqual(learnedWon);
    // Weiter zur Sturmkante auch nach dem Neuladen: Herzstein-Zeile „Himmelskarte“ (M5 3.1)
    await call(page, 'teleport', 0, 4, 2.9);
    await adv(page, 90);
    await tap(page, 'KeyE');
    await adv(page, 10);
    s = await st(page);
    log('QA4-5 Herzstein-Menü nach Neuladen in won', s.buildingMenu.rows);
    expect(s.buildingMenu.rows).toContain('map');
    (test.info().annotations).push({ type: 'Fund im Kampf nach Neuladen', description: JSON.stringify(foundAfterAttackReload) });
    expect(errors).toEqual([]);
  });

  test('QA4-5b Fund im Kampf bleibt: Neuladen (Checkpoint), „Welle wiederholen“ und „Mission neu beginnen“ entziehen den Kniff nicht (F6)', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await boot(page, SAVEQ + '&fresh');
    await call(page, 'startWave', 1);
    await advUntil(page, "s.mission.phase === 'attack'", 60 * 20, 10);
    expect(await call(page, 'findKniff', 'K2')).toBe(true);
    await adv(page, 30);
    await playerReload(page);
    const s = await st(page);
    log('QA4-5b', { phase: s.mission.phase, found: s.progress.found, regen: s.progress.learned.regen });
    expect(errors).toEqual([]);
    expect(s.progress.found).toContain('K2');
    expect(s.progress.learned.regen).toBe(1);
    // Rest des Checkpoints unverändert: Vorwarnung derselben Welle
    expect(s.mission.phase).toBe('warning');
    expect(s.mission.wave).toBe(1);
    expect((await call(page, 'finds')).find((f: S) => f.id === 'K2').found).toBe(true);
    // Niederlage → „Welle wiederholen“ → Kniff bleibt; „Mission neu beginnen“ (Mission 1, frisch) → Kniff bleibt
    await advUntil(page, "s.mission.phase === 'attack'", 60 * 40, 10);
    await call(page, 'setMissionPhase', 'lost');
    await advUntil(page, "s.hud.overlay === 'defeat'", 60 * 10, 10);
    expect(await call(page, 'defeatChoice', 'retry')).toBe(true);
    await adv(page, 10);
    let t = await st(page);
    expect([t.progress.found, t.progress.learned.regen]).toEqual([['K2'], 1]);
    await advUntil(page, "s.mission.phase === 'attack'", 60 * 40, 10);
    await call(page, 'setMissionPhase', 'lost');
    await advUntil(page, "s.hud.overlay === 'defeat'", 60 * 10, 10);
    expect(await call(page, 'defeatChoice', 'restart')).toBe(true);
    await adv(page, 10);
    t = await st(page);
    expect(t.mission.wavesDone).toBe(0);
    expect([t.progress.found, t.progress.learned.regen, t.progress.done.regen]).toEqual([['K2'], 1, 0]);
    await playerReload(page);
    t = await st(page);
    expect([t.progress.found, t.progress.learned.regen]).toEqual([['K2'], 1]);
    expect(errors).toEqual([]);
  });

  test('QA4-6 Mission 2: Start, Neuladen im Angriff, Niederlage → „Mission neu beginnen“ (Startstand), Neuladen danach, Sieg und Neuladen', async ({ page }) => {
    test.setTimeout(300_000);
    test.skip(CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const errors = await boot(page, SAVEQ + '&fresh');
    await call(page, 'build', 6, 'turret', 'crystal', { instant: true, free: true });
    await call(page, 'learnKniff', 'beltSlot', 1);
    await call(page, 'setEnergy', 90);
    await call(page, 'startMission', 'm2');
    await adv(page, 2);
    let s = await st(page);
    expect(s.mission.id).toBe('m2');
    expect(s.mission.missionStart).toBe(true);
    const sockStart = (await call(page, 'sockets')).map((q: S) => `${q.state}:${q.type}`);
    const learnedStart = s.progress.learned;
    // Welle 1 gewinnen (Hagelturm-Relikt), Welle 2 gewinnen (Kniff windmill), etwas bauen
    for (const w of [1, 2]) { await call(page, 'startWave', w, { skipWarning: true }); await finishWave(page); await advQ(page, 60 * 6); }
    s = await st(page);
    expect(s.progress.learned.windmill).toBe(1);
    await call(page, 'build', 7, 'hailTower', 'crystal', { instant: true, free: true });
    // Welle 3 natürlich bis zum Angriff, dann Neuladen
    await call(page, 'startWave', 3);
    await advUntil(page, "s.mission.phase === 'attack'", 60 * 20, 10);
    await playerReload(page);
    s = await st(page);
    log('QA4-6 Neuladen im Angriff W3', { id: s.mission.id, phase: s.mission.phase, wave: s.mission.wave, ms: s.mission.missionStart, windmill: s.progress.learned.windmill });
    expect(s.mission.id).toBe('m2');
    expect(s.mission.phase).toBe('warning');
    expect(s.mission.wave).toBe(3);
    expect(s.mission.missionStart).toBe(true);
    expect(s.progress.learned.windmill).toBe(1);
    // Niederlage → Mission neu beginnen → Startstand der Sturmkante
    await advUntil(page, "s.mission.phase === 'attack'", 60 * 20, 10);
    await call(page, 'setMissionPhase', 'lost');
    await advUntil(page, "s.hud.overlay === 'defeat'", 60 * 10, 10);
    expect(await call(page, 'defeatChoice', 'restart')).toBe(true);
    await adv(page, 5);
    s = await st(page);
    const sockAfter = (await call(page, 'sockets')).map((q: S) => `${q.state}:${q.type}`);
    log('QA4-6 Neubeginn', { id: s.mission.id, phase: s.mission.phase, wavesDone: s.mission.wavesDone, timer: s.mission.timer, learned: s.progress.learned, toast: s.hud.toast });
    expect(s.mission.id).toBe('m2');
    expect(s.mission.phase).toBe('calm');
    expect(s.mission.wavesDone).toBe(0);
    expect(sockAfter).toEqual(sockStart);
    expect(s.progress.learned).toEqual(learnedStart);
    // Neuladen direkt nach dem Neubeginn: weiter Sturmkante mit Startstand
    await playerReload(page);
    s = await st(page);
    expect(s.mission.id).toBe('m2');
    expect(s.mission.missionStart).toBe(true);
    expect(s.mission.wavesDone).toBe(0);
    // Welle 2 erneut gewinnen → windmill wieder genau 1 (kein doppeltes Lernen)
    for (const w of [1, 2]) { await call(page, 'startWave', w, { skipWarning: true }); await finishWave(page); await advQ(page, 60 * 6); }
    s = await st(page);
    expect(s.progress.learned.windmill).toBe(1);
    // Sieg: Welle 6
    await call(page, 'startWave', 6, { skipWarning: true });
    await finishWave(page);
    await advQ(page, 60 * 8);
    s = await st(page);
    log('QA4-6 Sieg M2', { phase: s.mission.phase, buttons: s.hud.panelButtons, won: s.mission.missionsWon, learned: s.progress.learned });
    expect(s.mission.phase).toBe('won');
    expect(s.hud.panelButtons).toEqual(['Zur Himmelskarte', 'Weiter bauen', 'Mission neu beginnen']);
    await page.screenshot({ path: `${SHOTS}/m4qa-sieg-sturmkante.png` });
    await playerReload(page);
    s = await st(page);
    log('QA4-6 Neuladen nach Sieg M2', { id: s.mission.id, phase: s.mission.phase, won: s.mission.missionsWon });
    expect(s.mission.id).toBe('m2');
    expect(s.mission.phase).toBe('won');
    expect(s.mission.missionsWon).toContain('m2');
    // Herzstein-Menü in won (letzte Mission): Zeile „Himmelskarte“ wie immer (M5 3.1)
    await call(page, 'teleport', 0, 4, 2.9);
    await adv(page, 90);
    await tap(page, 'KeyE');
    await adv(page, 10);
    s = await st(page);
    log('QA4-6 Herzstein-Menü nach Sieg M2', s.buildingMenu.rows);
    expect(errors).toEqual([]);
  });

  test('QA4-7 Werkbank-Auftrag über Neuladen (Fortschritt, gezogene Energie, Restdauer) und Kniff-Freischaltung doppelt', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page, SAVEQ + '&fresh');
    const K = PF.kniffe.beltSlot;
    await call(page, 'learnKniff', 'beltSlot');
    await call(page, 'setEnergy', 100);
    await call(page, 'setWind', 0);
    expect(await call(page, 'startKniff', 'beltSlot')).toBe(true);
    await advQ(page, Math.round((K.time[0] / 2) * 60));
    let s = await st(page);
    const j0 = s.progress.job;
    log('QA4-7 Halbzeit', j0);
    expect(j0.progress).toBeCloseTo(0.5, 1);
    await call(page, 'save');
    await playerReload(page);
    await call(page, 'setWind', 0);
    s = await st(page);
    log('QA4-7 nach Neuladen', s.progress.job);
    expectJobKept(s.progress.job, j0, K.cost[0]);
    // Restdauer = Rest der Stufenzeit (kein Neustart, kein Sprung)
    const soll = (1 - s.progress.job.progress) * K.time[0] * 60;
    const left = await advUntil(page, 's.progress.job === null', 60 * K.time[0], 1);
    s = await st(page);
    log('QA4-7 Restdauer (Frames)', { left, soll, done: s.progress.done.beltSlot, slots: s.belt.slotCount });
    expect(Math.abs(left - soll)).toBeLessThanOrEqual(3);
    expect(s.belt.slotCount).toBe(6);
    // Kniff doppelt: Fund K1 zweimal, Lernen über die Stufen hinaus
    expect(await call(page, 'findKniff', 'K1')).toBe(true);
    expect(await call(page, 'findKniff', 'K1')).toBe(false);
    s = await st(page);
    expect(s.progress.learned.beltSlot).toBe(2);
    expect(await call(page, 'learnKniff', 'beltSlot', 5)).toBe(1);
    s = await st(page);
    expect(s.progress.learned.beltSlot).toBe(K.levels);
    // Neuladen: Fund bleibt einmalig, Rolle bleibt weg
    await call(page, 'save');
    await playerReload(page);
    s = await st(page);
    expect(s.progress.found).toEqual(['K1']);
    expect(s.progress.learned.beltSlot).toBe(K.levels);
    expect((await call(page, 'finds')).find((f: S) => f.id === 'K1').found).toBe(true);
    // Welle 1 von Mission 1 erneut (Debug) mit vollem beltSlot: kein Überlauf, Toast ehrlich
    await call(page, 'startWave', 1, { skipWarning: true });
    await finishWave(page);
    const t = await collectToasts(page, 60 * 10);
    s = await st(page);
    log('QA4-7 Wellen-Kniff bei vollen Stufen', { toasts: t, learned: s.progress.learned.beltSlot });
    expect(s.progress.learned.beltSlot).toBe(K.levels);
    // F7e: kein „Kniff gelernt“, wenn die Stufen schon voll sind
    expect(t.filter((x) => x.startsWith('Kniff gelernt'))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('QA4-8 Relikt im Flug zur Truhe: Neuladen während des Flugs, Gleiter-Zerstörung während des Flugs, Schnell 3×', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page, SAVEQ + '&fresh');
    await call(page, 'build', 5, 'vault', 'crystal', { instant: true, free: true });
    await giveKinds(page, 5, 1, 4); // 5 andere Arten → Gürtel voll
    const relics = await call(page, 'relics');
    const nbRelics = relics.filter((r: S) => r.island === 'neighbor');
    const r1 = nbRelics[0];
    log('QA4-8 Relikt', r1);
    // Aufsammeln (Figur direkt auf das Relikt), Funke fliegt 2,0 s
    await call(page, 'teleport', r1.x, r1.y + 0.2, r1.z);
    await adv(page, 6);
    let s = await st(page);
    expect(s.vault.flights).toBe(1);
    await advQ(page, 30);
    await call(page, 'save');
    await playerReload(page);
    s = await st(page);
    const key1 = `${r1.building}:${r1.variant}`;
    log('QA4-8 nach Neuladen im Flug', { vault: s.vault.slots.filter(Boolean), flights: s.vault.flights, belt: s.belt.slots });
    expect(s.vault.slots.some((x: S) => x?.key === key1 && x.n === 1)).toBe(true);
    expect((await call(page, 'relics')).find((r: S) => r.id === r1.id).collected).toBe(true);
    // zweites Relikt: im Flug Gleiter zerstören und Zeit auf Schnell
    const r2 = nbRelics[1];
    await call(page, 'teleport', r2.x, r2.y + 0.2, r2.z);
    await adv(page, 6);
    s = await st(page);
    expect(s.vault.flights).toBe(1);
    expect(await call(page, 'gliderDestroy')).toBe(true);
    expect(await call(page, 'setTimeScale', 'fast')).toBe(true);
    const f = await advUntil(page, 's.vault.flights === 0', 60 * 4);
    s = await st(page);
    log('QA4-8 zweiter Funke (Gleiter zerstört, Schnell)', { frames: f, vault: s.vault.slots.filter(Boolean) });
    expect(f).toBeGreaterThan(0);
    expect(s.vault.slots.some((x: S) => x?.key === `${r2.building}:${r2.variant}`)).toBe(true);
    expect(errors).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------
// Gebäude, Texte, Randfälle, Gamepad
// ---------------------------------------------------------------------------------------------------------------------------
const menuText = (page: Page) => page.evaluate(() => (document.getElementById('bmenu')!.innerText ?? '').replace(/\s+/g, ' ').trim());
const infoText = (page: Page) => page.evaluate(() => (document.getElementById('view-info')!.innerText ?? '').replace(/\s+/g, ' ').trim());
async function openSocketMenu(page: Page, id: number) {
  const so = (await call(page, 'sockets'))[id];
  const l = Math.hypot(so.x, so.z);
  await call(page, 'teleport', so.x - (so.x / l) * 3.2, so.y + 3, so.z - (so.z / l) * 3.2);
  await adv(page, 90);
  await press(page, 'KeyE');
  await adv(page, Math.round(TUNING.build.menuHoldTime * 60) + 6);
  await release(page, 'KeyE');
  await adv(page, 4);
}

test.describe('QA M4 – Gebäude, Texte, Randfälle, Gamepad', () => {
  test('QA4-9 UI-Texte gegen TUNING: Werkbank-Tafel, Herzstein-Zeile, Truhenhaus-/Hagelturm-Menü, Bauansicht-Infofeld, Toasts', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    const texts: Record<string, string> = {};
    const V = TUNING.build.buildings.vault, H = TUNING.build.buildings.hailTower, CH = TUNING.combat.hail;
    // Werkbank leer
    await call(page, 'teleport', 0, 4, 2.9);
    await adv(page, 90);
    expect(await call(page, 'workbenchOpen')).toBe(true);
    await adv(page, 2);
    texts.leer = await menuText(page);
    expect(texts.leer).toContain('Nichts zu bauen – Kniffe gibt es für überstandene Wellen und in versteckten Winkeln');
    expect(texts.leer).toContain(`ausgebaut 0/${Object.values(PF.kniffe).reduce((a, k) => a + k.levels, 0)} Stufen`);
    await tap(page, 'Escape'); await adv(page, 10);
    // alle Kniffe lernbar (7 Zeilen > maxRows 6 → „Weitere“)
    for (const id of ['beltSlot', 'stack', 'reserve', 'regen', 'windmill', 'generator']) await call(page, 'learnKniff', id, 2);
    await advQ(page, 60 * 30); // Toasts „Kniff gelernt“ (Debug) abwarten
    await call(page, 'workbenchOpen');
    await adv(page, 2);
    texts.voll = await menuText(page);
    let s = await st(page);
    const K = PF.kniffe;
    expect(texts.voll).toContain(`Gürtelöse 1/3`);
    expect(texts.voll).toContain(`+1 Gürtelplatz · ${K.beltSlot.cost[0]} E · ${K.beltSlot.time[0]} s`);
    expect(texts.voll).toContain(`Stapel bis ${TUNING.belt.stackSteps[1]} · ${K.stack.cost[0]} E · ${K.stack.time[0]} s`);
    expect(texts.voll).toContain(`Zeitreserve +2 s · ${K.reserve.cost[0]} E`);
    expect(texts.voll).toContain(`Aufladen +0,1 s/s · ${K.regen.cost[0]} E · ${K.regen.time[0]} s`);
    expect(texts.voll).toContain(`Windräder × 1,25 · ${K.windmill.cost[0]} E`);
    expect(texts.voll).toContain(`Generatoren +0,6 E/s · ${K.generator.cost[0]} E`);
    log('QA4-9 Werkbank-Zeilen', s.workbench.rows.map((r: S) => r.label));
    expect(s.workbench.rows.filter((r: S) => r.row === 'kniff').length).toBeLessThanOrEqual(PF.workbench.maxRows);
    // Auftrag Fassung Stufe 1 starten → Zeile Stufe 2 muss die Wirkung der Stufe 2 zeigen (Stapel bis 9)
    const iStack = s.workbench.rows.findIndex((r: S) => r.id === 'stack');
    await call(page, 'workbenchTap', iStack);
    await adv(page, 4);
    s = await st(page);
    expect(s.progress.job?.id).toBe('stack');
    await call(page, 'workbenchOpen');
    await adv(page, 2);
    texts.mitAuftrag = await menuText(page);
    log('QA4-9 Werkbank mit Auftrag', texts.mitAuftrag);
    await page.screenshot({ path: `${SHOTS}/m4qa-werkbank-auftrag.png` });
    expect(texts.mitAuftrag).toMatch(/Fassung 1\/2 – \d+ %/);
    expect(texts.mitAuftrag).toContain('Werkbank belegt');
    expect(texts.mitAuftrag).toContain('Fassung 2/2');
    // F7b: ausgegraute Zeilen zeigen Wirkung, Kosten und Dauer (Fassung 2/2: Stufe 2) – auch in der Debug-Zeile
    expect(texts.mitAuftrag).toContain(`Werkbank belegt · Stapel bis ${TUNING.belt.stackSteps[2]} · ${K.stack.cost[1]} E · ${K.stack.time[1]} s`);
    expect(texts.mitAuftrag).toContain(`Werkbank belegt · +1 Gürtelplatz · ${K.beltSlot.cost[0]} E · ${K.beltSlot.time[0]} s`);
    const st2 = (await st(page)).workbench.rows.find((r: S) => r.id === 'stack' && r.row === 'kniff');
    expect([st2.level, st2.cost]).toEqual([2, K.stack.cost[1]]);
    await tap(page, 'Escape'); await adv(page, 10);
    // Herzstein-Menü: Werkbank-Zeile mit laufendem Auftrag
    await tap(page, 'KeyE'); await adv(page, 6);
    texts.herz = await menuText(page);
    expect(texts.herz).toMatch(/Werkbank\s*Fassung – \d+ %/);
    await tap(page, 'Escape'); await adv(page, 10);
    // Truhenhaus und Hagelturm: Bauansicht-Infofeld (Kosten/Zeit) und Gebäudemenü
    await call(page, 'giveRelic', 'vault', 'crystal');
    await call(page, 'giveRelic', 'hailTower', 'crystal');
    await call(page, 'setEnergy', 100);
    await call(page, 'teleport', 4, 4, 4);
    await adv(page, 60);
    s = await st(page);
    const iV = s.belt.slots.findIndex((x: S) => x?.key === 'vault:crystal');
    const iH = s.belt.slots.findIndex((x: S) => x?.key === 'hailTower:crystal');
    await tap(page, `Digit${iV + 1}`); await adv(page, 40);
    texts.bauVault = await infoText(page);
    await tap(page, 'KeyR'); await adv(page, 4);
    s = await st(page);
    if (s.buildView.relicSlot !== iH) { await call(page, 'release', 'KeyR'); }
    texts.bauHagel = await infoText(page);
    log('QA4-9 Bauansicht', { vault: texts.bauVault, hagel: texts.bauHagel, sel: s.buildView.relicSlot });
    expect(texts.bauVault).toContain(`${V.cost} E`);
    expect(texts.bauVault).toMatch(new RegExp(`${V.buildTime}\\s*s`));
    expect(texts.bauVault).toContain(`${V.slots} Fächer`);
    await tap(page, 'Escape'); await adv(page, 40);
    await call(page, 'build', 6, 'vault', 'crystal', { instant: true, free: true });
    await call(page, 'build', 7, 'hailTower', 'crystal', { instant: true, free: true });
    await call(page, 'vaultGive', 'turret:glut', 2);
    await openSocketMenu(page, 6);
    texts.menuVault = await menuText(page);
    s = await st(page);
    expect(s.buildingMenu.rows).toEqual(['repair', 'demolish', 'close']);
    expect(texts.menuVault).toContain(`1/${V.slots} Fächer · Stapel bis ${TUNING.belt.stackSteps[0]}`);
    await tap(page, 'Escape'); await adv(page, 10);
    await openSocketMenu(page, 7);
    texts.menuHagel = await menuText(page);
    s = await st(page);
    expect(s.buildingMenu.rows).toEqual(['auto', 'repair', 'demolish', 'close']);
    expect(texts.menuHagel).toContain(`${CH.energyPerBurst} E je Salve · ${CH.rangeMin}–${CH.rangeMax} m · ${H.hp} HP`);
    await page.screenshot({ path: `${SHOTS}/m4qa-menue-hagelturm.png` });
    await tap(page, 'Escape'); await adv(page, 10);
    log('QA4-9 Texte', texts);
    // Ausbau fertig: Toast mit abgeleitetem Wert
    await call(page, 'cancelKniff');
    await call(page, 'startKniff', 'reserve');
    const t = await collectToasts(page, 60 * 30); // Warteschlange: vorher noch „Kniff gelernt“-Toasts der Debug-Lernschritte
    log('QA4-9 Toasts Uhrfeder', t);
    expect(t).toContain(`Ausbau fertig: Uhrfeder – Zeitreserve ${TUNING.time.reserve.max + K.reserve.perLevel} s`);
    expect(errors).toEqual([]);
  });

  test('QA4-10 Randfälle: Gürtel + Truhe voll, Werkbank bei 0 E, Schnell 3× während Auftrag, Start in „verloren“, Zeitlupe-Budget 10 s', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    // Gürtel voll (5 Arten, je 3) + Truhe voll (8 Fächer, je 3) → Relikt auf dem Mooszahn bleibt liegen, Hinweis „Gürtel voll“
    await call(page, 'build', 5, 'vault', 'crystal', { instant: true, free: true });
    await giveKinds(page, 5, 3, 4);
    const vkeys = ['windmill:crystal', 'generator:crystal', 'pylon:crystal', 'turret:crystal', 'turret:glut', 'hailTower:glut', 'vault:crystal', 'vault:glut'];
    for (const k of vkeys) await call(page, 'vaultGive', k, 3);
    let s = await st(page);
    expect(s.vault.slots.filter(Boolean).length).toBe(8);
    const r1 = (await call(page, 'relics')).find((r: S) => r.island === 'neighbor' && !vkeys.includes(`${r.building}:${r.variant}`)) ?? (await call(page, 'relics')).find((r: S) => r.island === 'neighbor');
    await call(page, 'teleport', r1.x, r1.y + 0.2, r1.z);
    const t0 = await collectToasts(page, 30);
    s = await st(page);
    log('QA4-10 Gürtel+Truhe voll', { relic: `${r1.building}:${r1.variant}`, toasts: t0, hint: await page.locator('#hint').textContent(), flights: s.vault.flights, collected: (await call(page, 'relics')).find((r: S) => r.id === r1.id).collected });
    expect((await call(page, 'relics')).find((r: S) => r.id === r1.id).collected).toBe(false);
    expect(s.vault.flights).toBe(0);
    // F7c: der Hinweis nennt auch die volle Truhe
    expect(t0.some((x) => x.startsWith('Gürtel voll und Truhe voll'))).toBe(true);
    // Werkbank bei 0 E: Start geht, Fortschritt mit Grundstrom
    await call(page, 'teleport', 0, 4, 6);
    await adv(page, 60);
    await call(page, 'learnKniff', 'beltSlot');
    await call(page, 'setEnergy', 0);
    expect(await call(page, 'startKniff', 'beltSlot')).toBe(true);
    await advQ(page, 600);
    s = await st(page);
    log('QA4-10 0 E', { job: s.progress.job, income: s.energy.income });
    expect(s.progress.job.progress).toBeGreaterThan(0);
    await call(page, 'cancelKniff');
    // Schnell 3×: Auftrag braucht Simulationszeit (8 s) = 8/3 s Echtzeit, Energie wie bei 1× (20 E)
    await call(page, 'setEnergy', 100);
    await call(page, 'setWind', 0);
    const e0 = (await st(page)).energy;
    expect(await call(page, 'startKniff', 'beltSlot')).toBe(true);
    expect(await call(page, 'setTimeScale', 'fast', { instant: true })).toBe(true);
    const fr = await advUntil(page, 's.progress.job === null', 60 * 10);
    s = await st(page);
    const real = fr / 60;
    const used = e0.stored + e0.income * real * TUNING.time.fast - s.energy.stored;
    log('QA4-10 Schnell', { real, simSoll: PF.kniffe.beltSlot.time[0], factor: s.timeScale.actual, used, step: s.timeScale.step });
    expect(real * TUNING.time.fast).toBeGreaterThan(PF.kniffe.beltSlot.time[0] - 0.2);
    expect(real * TUNING.time.fast).toBeLessThan(PF.kniffe.beltSlot.time[0] + 0.5);
    expect(Math.abs(used - PF.kniffe.beltSlot.cost[0])).toBeLessThan(1.5);
    await call(page, 'setTimeScale', 'normal', { instant: true });
    // „verloren“: Werkbank startet nicht
    await call(page, 'learnKniff', 'reserve');
    await call(page, 'startWave', 1, { skipWarning: true });
    await call(page, 'setMissionPhase', 'lost');
    await adv(page, 10);
    expect(await call(page, 'startKniff', 'reserve')).toBe(false);
    expect(errors).toEqual([]);
  });

  test('QA4-11 Gamepad: Steuerkreuz überspringt gesperrte Plätze, X schaltet in der Bauansicht Gürtel ↔ Truhe, Y lagert ein', async ({ page }) => {
    test.setTimeout(120_000);
    await fakePad(page);
    const errors = await boot(page);
    await giveKinds(page, 5);
    await call(page, 'completeKniff', 'beltSlot', 1); // 6 Plätze, 6. leer
    await adv(page, 4);
    const seq: number[] = [];
    for (let i = 0; i < 8; i++) { await padTap(page, 15); seq.push((await st(page)).belt.selected); }
    for (let i = 0; i < 3; i++) { await padTap(page, 14); seq.push((await st(page)).belt.selected); }
    log('QA4-11 Steuerkreuz →×8, ←×3', seq);
    expect(Math.max(...seq)).toBeLessThanOrEqual(5);
    // Bauansicht mit Truhenhaus: X (Pad2) öffnet zu Fuß die Bauansicht, in der Bauansicht schaltet X die Leiste
    await call(page, 'build', 5, 'vault', 'crystal', { instant: true, free: true });
    await call(page, 'teleport', 4, 4, 4);
    await adv(page, 60);
    await padTap(page, 14);
    await padTap(page, 2);
    await adv(page, 40);
    let s = await st(page);
    expect(s.buildView.open).toBe(true);
    expect(s.vault.open).toBe(false);
    const beltBefore = s.inventory;
    await padTap(page, 3); // Y = Einlagern
    await adv(page, 4);
    s = await st(page);
    log('QA4-11 Einlagern', { vault: s.vault.slots.filter(Boolean), hint: await page.locator('#hint').textContent() });
    expect(s.vault.slots.filter(Boolean).length).toBe(1);
    await padTap(page, 2);
    await adv(page, 4);
    s = await st(page);
    expect(s.vault.open).toBe(true);
    await expect(page.locator('#belt .store-tab')).toContainText('Gürtel');
    void beltBefore;
    expect(errors).toEqual([]);
  });
});

test.describe('QA M4 – Bau mit Energie', () => {
  test('QA4-12 Truhenhaus und Hagelturm regulär bauen: Kosten/Bauzeit aus TUNING, zweites Truhenhaus verweigert, Hagelturm wirkt (Salve auf Gruppe)', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    const V = TUNING.build.buildings.vault, H = TUNING.build.buildings.hailTower;
    await call(page, 'setWind', 0);
    const run = async (type: string, socket: number, B: { cost: number; buildTime: number }) => {
      await call(page, 'giveRelic', type, 'crystal');
      await call(page, 'setEnergy', 100);
      const e0 = (await st(page)).energy;
      expect(await call(page, 'build', socket, type, 'crystal')).toBe(true);
      const f = await advUntil(page, `s.mission && (window.__driftholm.sockets()[${socket}].state === 'ready')`, 60 * (B.buildTime + 3));
      const e1 = (await st(page)).energy;
      const used = e0.stored + e0.income * (f / 60) - e1.stored;
      log(`QA4-12 ${type}`, { s: (f / 60).toFixed(2), used: used.toFixed(2) });
      expect(Math.abs(f / 60 - B.buildTime)).toBeLessThan(0.1);
      expect(Math.abs(used - B.cost)).toBeLessThan(0.6);
    };
    await call(page, 'teleport', 0, 4, 8);
    await adv(page, 30);
    await run('vault', 5, V);
    await run('hailTower', 7, H);
    // zweites Truhenhaus: kein Sockel passt
    await call(page, 'giveRelic', 'vault', 'glut');
    expect(await call(page, 'build', 6, 'vault', 'glut', { instant: true, free: true })).toBe(false);
    // Hagelturm wirkt: Gruppe aus 4 Schwärmern in 30 m → Salve
    const so = (await call(page, 'sockets'))[7];
    const l = Math.hypot(so.x, so.z);
    await call(page, 'setEnergy', 100);
    await call(page, 'startWave', 1, { skipWarning: true });
    await call(page, 'killAllEnemies');
    await call(page, 'setEnemyAI', false);
    for (let i = 0; i < 4; i++) await call(page, 'spawnEnemy', 'swarmer', { x: so.x + (so.x / l) * 30 + i * 3, y: so.y + 12, z: so.z + (so.z / l) * 30 });
    const f = await advUntil(page, 's.hail.length > 0 && s.hail[0].bursts > 0', 120);
    const s = await st(page);
    log('QA4-12 erste Salve', { frames: f, hail: s.hail });
    expect(f).toBeGreaterThanOrEqual(0);
    expect(f).toBeLessThanOrEqual(60);
    expect(errors).toEqual([]);
  });
});

/** echte Bildfolge mit laufender Schleife (rAF; SwiftShader = CPU-Rendering, nur relativ aussagekräftig) */
function rafSample(page: Page) {
  return page.evaluate(() => new Promise<{ avg: number; p95: number; frames: number }>((res) => {
    const d = (window as any).__driftholm; // eslint-disable-line @typescript-eslint/no-explicit-any
    d.startLoop();
    const ts: number[] = [];
    const step = (t: number) => {
      ts.push(t);
      if (ts.length < 120) { requestAnimationFrame(step); return; }
      d.stopLoop();
      const dd = ts.slice(1).map((x, i) => x - ts[i]).slice(20);
      const x = [...dd].sort((a, b) => a - b);
      res({ avg: dd.reduce((a, b) => a + b, 0) / dd.length, p95: x[Math.floor(0.95 * x.length)], frames: dd.length });
    };
    requestAnimationFrame(step);
  }));
}
/** Mission 2 Welle 6 aufbauen (3 Türme, 2 Hageltürme, Kuppel, 2 Generatoren) und Bild-/Tick-Zeiten messen (gemeinsam mit Touch) */
async function perfW6(page: Page, label: string) {
  for (const [id, t, v] of [[0, 'turret', 'crystal'], [1, 'turret', 'crystal'], [2, 'turret', 'glut'], [3, 'pylon', 'glut'], [4, 'generator', 'crystal'], [5, 'generator', 'glut'], [6, 'hailTower', 'crystal'], [7, 'hailTower', 'glut']] as const) {
    await call(page, 'build', id, t, v, { instant: true, free: true });
  }
  await call(page, 'completeKniff', 'generator');
  await call(page, 'completeKniff', 'windmill');
  await call(page, 'startMission', 'm2');
  await call(page, 'setEnergy', 400);
  await call(page, 'setPriority', 'shield');
  await call(page, 'startWave', 6, { skipWarning: true });
  for (const id of [0, 1, 2]) await call(page, 'setTurretAuto', id, false); // Automaten aus → Pool füllt sich (24), Hagel feuert weiter
  await advQ(page, 60 * 58); // alle vier Gruppen fällig, Pool voll
  return page.evaluate(() => {
    const d = (window as any).__driftholm; // eslint-disable-line @typescript-eslint/no-explicit-any
    const draw: number[] = [], quiet: number[] = [];
    let maxEnemies = 0, maxParticles = 0, maxShells = 0;
    for (let b = 0; b < 4; b++) {
      for (let i = 0; i < 60; i++) { const t0 = performance.now(); d.advance(1, 1 / 60); draw.push(performance.now() - t0); }
      for (let i = 0; i < 120; i++) { const t0 = performance.now(); d.advanceQuiet(1, 1 / 60); quiet.push(performance.now() - t0); }
      const s = d.state();
      maxEnemies = Math.max(maxEnemies, s.enemies.length); maxParticles = Math.max(maxParticles, s.combat.particles); maxShells = Math.max(maxShells, d.hailShells().length);
    }
    const q = (a: number[], p: number) => { const x = [...a].sort((m, n) => m - n); return x[Math.min(x.length - 1, Math.floor(p * x.length))]; };
    const avg = (a: number[]) => a.reduce((m, n) => m + n, 0) / a.length;
    const s = d.state();
    return { draw: { avg: avg(draw), p95: q(draw, 0.95), max: Math.max(...draw) }, quiet: { avg: avg(quiet), p95: q(quiet, 0.95), max: Math.max(...quiet) }, maxEnemies, maxParticles, maxShells, phase: s.mission.phase, wave: s.mission.wave, backend: d.backend, vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio, touch: document.body.classList.contains('touch-mode') };
  }).then(async (r) => {
    // echte Bildfolge mit laufender Schleife (rAF, SwiftShader = CPU-Rendering, nur relativ aussagekräftig)
    const raf = await rafSample(page);
    const out = { ...r, raf };
    log(`QA4-P ${label}`, out);
    return out;
  });
}

test.describe('QA M4 – Leistung', () => {
  test('QA4-13 Leistung Mission 2 Welle 6 (Desktop 1280×720, WebGL2): Bildzeit mit Zeichnen, Tick ohne Zeichnen, Partikel ≤ maxParticles', async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const errors = await boot(page);
    const base = await rafSample(page);
    log('QA4-13 Grundlinie Ruhe (rAF)', base);
    const r = await perfW6(page, 'desktop-1280x720');
    await page.screenshot({ path: `${SHOTS}/m4qa-w6-desktop.png` });
    expect(r.wave).toBe(6);
    expect(r.maxEnemies).toBeLessThanOrEqual(TUNING.combat.maxEnemies);
    expect(r.maxParticles).toBeLessThanOrEqual(TUNING.combat.maxParticles);
    expect(r.quiet.avg).toBeLessThan(1.5);
    expect(errors).toEqual([]);
  });
});
