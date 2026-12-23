import { it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { CombatSim, type CombatWorld } from '../../src/systems/combat';
import { FlashLimiter, newStrikeTarget } from '../../src/systems/storm';
import { CargoState, cargoParts, traderOffer, wreckParts } from '../../src/systems/travelEvents';
import type { Variant } from '../../src/systems/types';
import { legSheet, mulberry32, voyagePlan } from '../../src/systems/voyage';
import { runScenario, type Result, type Scenario } from './harness';
import { FESTUNG, KNAPP, M3 } from './m31scenarios';

/**
 * M7 Messplan Stufe 1 (docs/specs/M7-sturmguertel.md 15.2): V2 Trefferquote in Böen, V3 Bomben in Böen –
 * `npm run balance -- tests/sim/m7.test.ts`. V1 (Regression M1–M6 bitgleich) = m31/m4/m5 unverändert (Ausgabe vorher/nachher
 * verglichen); V14 = tests/unit/m7save.test.ts. Kein Abnahmetest – misst und protokolliert.
 * Mission 4 gibt es erst in Stufe 3: Ersatz für „M4/W3“ ist die M3-Insel (Festung) in Welle 3 bzw. 5 (Bomber).
 */
const CI = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI;
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEEDS = (env.SEEDS ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
const f = (n: number, d = 1) => n.toFixed(d);
const sum = (rs: Result[], g: (r: Result) => number) => rs.reduce((a, r) => a + g(r), 0);
const rate = (rs: Result[], who: 'auto' | 'manned') => {
  const hits = sum(rs, (r) => r.hits[who].swarmer + r.hits[who].bomber), shots = sum(rs, (r) => r.shots[who]);
  return { hits, shots, rate: shots > 0 ? hits / shots : 0 };
};
const runAll = (mk: (seed: number) => Scenario) => Promise.all(SEEDS.map((s) => runScenario(mk(s))));

it('M7 V2: Trefferquote in Böen (Dauerböe Stärke 2) gegen ohne – Automatik und bemannter Bot mit/ohne Vorhalten', async (ctx) => {
  if (CI) ctx.skip();
  const base = (seed: number): Scenario => ({ ...M3(seed), wave: 3 });
  const calm = await runAll(base);
  const gust = await runAll((s) => ({ ...base(s), gustAlways: 2 }));
  const gustAim = await runAll((s) => ({ ...base(s), gustAlways: 2, aimGust: true }));
  const a0 = rate(calm, 'auto'), a1 = rate(gust, 'auto'), m0 = rate(calm, 'manned'), m1 = rate(gust, 'manned'), m2 = rate(gustAim, 'manned'), a2 = rate(gustAim, 'auto');
  const dA = a1.rate / a0.rate - 1, dM = m2.rate / m0.rate - 1, dMn = m1.rate / m0.rate - 1;
  console.log([
    '[M7 V2] Szenario | Automatik Treffer/Schüsse (Quote) | bemannt Treffer/Schüsse (Quote) | Herzschaden Ø',
    `ohne Böe | ${a0.hits}/${a0.shots} (${f(a0.rate * 100)} %) | ${m0.hits}/${m0.shots} (${f(m0.rate * 100)} %) | ${f(sum(calm, (r) => r.heartDmg) / SEEDS.length, 0)}`,
    `Dauerböe 2 | ${a1.hits}/${a1.shots} (${f(a1.rate * 100)} %) | ${m1.hits}/${m1.shots} (${f(m1.rate * 100)} %) | ${f(sum(gust, (r) => r.heartDmg) / SEEDS.length, 0)}`,
    `Dauerböe 2, Bot hält vor | ${a2.hits}/${a2.shots} (${f(a2.rate * 100)} %) | ${m2.hits}/${m2.shots} (${f(m2.rate * 100)} %) | ${f(sum(gustAim, (r) => r.heartDmg) / SEEDS.length, 0)}`,
    `[M7 V2] storm.gust.turretShotMul ${TUNING.storm.gust.turretShotMul} · Automatik ${f(dA * 100)} % (Ziel −20 … −40 %) ${dA <= -0.2 && dA >= -0.4 ? '✓' : '✗'} · bemannt mit Vorhalten ${f(dM * 100)} % (Ziel ≥ −10 %) ${dM >= -0.1 ? '✓' : '✗'} · bemannt ohne Vorhalten ${f(dMn * 100)} %`,
  ].join('\n'));
});

it('M7 V3: Bomben in Böen – Herz-Treffer je Bombe, Lee/Luv-Streutreffer an Gebäuden (Welle 5, knappe Insel – Bomben kommen durch)', async (ctx) => {
  if (CI) ctx.skip();
  const base = (seed: number): Scenario => ({ ...KNAPP(seed), heartHp: 5000 });
  const calm = await runAll(base);
  const gust = await runAll((s) => ({ ...base(s), gustAlways: 2 }));
  const sched = await runAll((s) => ({ ...base(s), storm: 2 }));
  const row = (rs: Result[]) => {
    const bombs = sum(rs, (r) => r.bombsDropped), heart = sum(rs, (r) => r.storm.heartBombHits), lee = sum(rs, (r) => r.storm.leeHits), luv = sum(rs, (r) => r.storm.luvHits);
    return { bombs, heart, perBomb: bombs > 0 ? heart / bombs : 0, lee, luv };
  };
  const c = row(calm), g = row(gust), z = row(sched);
  const ratio = c.perBomb > 0 ? g.perBomb / c.perBomb : 1;
  /** Stufe 3: Streutreffer = Bombensplitter und Funkenflug (Kap. 26); Luv 0 ⇒ Verhältnis als „Luv 0“ ausgewiesen */
  const ll = (lee: number, luv: number) => (luv > 0 ? `× ${f(lee / luv, 2)}` : lee > 0 ? 'Luv 0' : '–');
  const leeOk = (lee: number, luv: number) => lee > 0 && lee >= 1.5 * luv;
  console.log([
    '[M7 V3] Szenario | Bomben | Herz-Treffer (je Bombe) | Gebäude-Bombentreffer Lee / Luv',
    `ohne Böe | ${c.bombs} | ${c.heart} (${f(c.perBomb, 3)}) | ${c.lee} / ${c.luv} (${ll(c.lee, c.luv)})`,
    `Dauerböe 2 | ${g.bombs} | ${g.heart} (${f(g.perBomb, 3)}) | ${g.lee} / ${g.luv} (${ll(g.lee, g.luv)})`,
    `Stufe 2 (Böen-Zeitplan) | ${z.bombs} | ${z.heart} (${f(z.perBomb, 3)}) | ${z.lee} / ${z.luv} (${ll(z.lee, z.luv)})`,
    `[M7 V3] Herz je Bombe ${f(ratio * 100)} % des Werts ohne Böe (Ziel ≥ 60 %) ${ratio >= 0.6 ? '✓' : '✗'} · Lee/Luv Dauerböe ${g.lee} / ${g.luv} (Ziel Lee ≥ 1,5 × Luv) ${leeOk(g.lee, g.luv) ? '✓' : '✗'}, Zeitplan ${z.lee} / ${z.luv} ${leeOk(z.lee, z.luv) ? '✓' : '✗'}`,
  ].join('\n'));
});

// ---------- M7 Stufe 2: Blitze, Blitzfänger, Sturmgut (15.2 V4, V5, V13, V16, V17) ----------

const H = TUNING.physics.fixedStep;
const flatWorld = (): CombatWorld => ({ groundAt: (x, z) => (Math.hypot(x, z) <= 24 ? 0 : null), heartBase: 0, socketBase: () => 0 });
/** M3-Insel (Festung) – optional Blitzfänger statt Windrad (Sockel 4) und Generator (Sockel 7) */
const stormIsland = (rods: { socket: number; variant: Variant }[] = []) => {
  const sim = new BaseSim();
  const combat = new CombatSim(sim, flatWorld());
  for (const b of FESTUNG) sim.build(b.socket, b.type, b.variant, { instant: true, free: true });
  for (const r of rods) { sim.demolish(r.socket, { instant: true }); sim.build(r.socket, 'lightningRod', r.variant, { instant: true, free: true }); }
  sim.collected.add('E1');
  return { sim, combat };
};

it('M7 V5: Fang-Anteil – 1000 Gebäude-Einschläge je Aufstellung (ein Mast 45–65 %, zwei gegenüber 85–100 %)', () => {
  const rows: string[] = ['[M7 V5] Aufstellung | Gebäude-Blitze | gefangen | Anteil'];
  const cases: { name: string; rods: { socket: number; variant: Variant }[]; lo: number; hi: number }[] = [
    { name: 'ohne Mast', rods: [], lo: 0, hi: 0 },
    // 15.1: „M4-Insel“ = Mast auf Sockel 2, „Zwei Masten“ = Sockel 2 (Glut) und 5 (Kristall); dazu weitere Lagen zur Einordnung
    { name: 'M4-Insel: 1 Mast Kristall (Sockel 2)', rods: [{ socket: 2, variant: 'crystal' }], lo: 0.45, hi: 0.65 },
    { name: 'Zwei Masten: 2 Glut + 5 Kristall', rods: [{ socket: 2, variant: 'glut' }, { socket: 5, variant: 'crystal' }], lo: 0.85, hi: 1 },
    { name: '(Lage) 1 Mast Kristall Sockel 4', rods: [{ socket: 4, variant: 'crystal' }], lo: 0, hi: 0 },
    { name: '(Lage) 1 Mast Kristall Sockel 7', rods: [{ socket: 7, variant: 'crystal' }], lo: 0, hi: 0 },
    { name: '(Lage) 2 Masten Kristall 4 + 7', rods: [{ socket: 4, variant: 'crystal' }, { socket: 7, variant: 'crystal' }], lo: 0, hi: 0 },
  ];
  for (const c of cases) {
    const { combat } = stormIsland(c.rods);
    const t = newStrikeTarget(), r = mulberry32(4242);
    let n = 0, caught = 0;
    while (n < 1000) {
      combat.pickStrike(t, false, r);
      if (t.kind === 'ground') continue;
      n++;
      if (t.kind === 'rod') caught++;
    }
    const sh = caught / n;
    rows.push(`${c.name} | ${n} | ${caught} | ${f(sh * 100)} % ${c.hi === 0 ? '' : sh >= c.lo && sh <= c.hi ? '✓' : '✗'}`);
  }
  // Stufe 3 (Kap. 26): Robustheit – jedes Paar Kristall-Masten mit ≥ 130° Winkelabstand (Sockel 0–7, Festung), je 1000 Gebäude-Blitze
  const share = (rods: { socket: number; variant: Variant }[]) => {
    const { combat } = stormIsland(rods);
    const t = newStrikeTarget(), r = mulberry32(4242);
    let n = 0, caught = 0;
    while (n < 1000) { combat.pickStrike(t, false, r); if (t.kind === 'ground') continue; n++; if (t.kind === 'rod') caught++; }
    return caught / n;
  };
  const { sim: probe } = stormIsland();
  const ang = (i: number) => Math.atan2(probe.sockets[i].z, probe.sockets[i].x);
  let pairs = 0, pairsOk = 0, worst = 1, worstName = '';
  const singles: string[] = [];
  for (let i = 0; i < probe.sockets.length; i++) singles.push(`${i}: ${f(share([{ socket: i, variant: 'crystal' }]) * 100)} %`);
  for (let i = 0; i < probe.sockets.length; i++) for (let j = i + 1; j < probe.sockets.length; j++) {
    let d = Math.abs(ang(i) - ang(j)) * 180 / Math.PI; if (d > 180) d = 360 - d;
    if (d < 130) continue;
    const sh = share([{ socket: i, variant: 'crystal' }, { socket: j, variant: 'crystal' }]);
    pairs++; if (sh >= 0.85) pairsOk++;
    if (sh < worst) { worst = sh; worstName = `${i} + ${j} (${f(d)}°)`; }
  }
  rows.push(`[M7 V5] Einzelmast je Sockel: ${singles.join(', ')}`);
  rows.push(`[M7 V5] Paare ≥ 130°: ${pairsOk}/${pairs} ≥ 85 %, schwächstes ${worstName} ${f(worst * 100)} % ${pairsOk === pairs ? '✓' : '✗'}`);
  console.log(rows.join('\n'));
});

it('M7 V4: Gewitterzelle F–G bei „Fahrt“, M3-Insel ohne Mast, Kuppeln aus – Gebäudeschaden, Zerstörungen, Herz', () => {
  const rows: string[] = ['[M7 V4] Seed | Blitze (Boden/Gebäude) | Gebäudeschaden HP | zerstört | Herz'];
  let dmgSum = 0, worst = 0, okDmg = 0;
  for (const seed of SEEDS) {
    const { sim, combat } = stormIsland();
    for (const s of sim.sockets) if (s.type === 'pylon') s.on = false;
    sim.mission.phase = 'won';
    sim.voyage.won = () => ['m1', 'm2', 'm3'];
    sim.voyage.setSeed(seed * 7919);
    sim.voyage.node = 'F'; sim.voyage.visited = ['A', 'D', 'E', 'F'];
    sim.voyage.drive = 'cruise';
    sim.setEnergy(sim.capacity);
    const heart0 = sim.heartHp;
    sim.voyage.depart('G', 'calm');
    let destroyed = 0;
    for (let i = 0; i < 60 * 60 * 10 && sim.voyage.trip; i++) {
      sim.beginStep(H); combat.step(H); sim.endStep(H);
      for (const e of sim.events) if (e.kind === 'destroyed') destroyed++;
      sim.events.length = 0; combat.events = [];
    }
    const st = combat.strikeStats;
    dmgSum += st.damage; worst = Math.max(worst, destroyed);
    if (st.damage >= 120 && st.damage <= 260) okDmg++;
    rows.push(`${seed} | ${st.ground + st.building + st.rod} (${st.ground}/${st.building}) | ${f(st.damage, 0)} | ${destroyed} | ${f(sim.heartHp - heart0, 0)}`);
  }
  rows.push(`[M7 V4] Gebäudeschaden Ø ${f(dmgSum / SEEDS.length, 0)} HP (Ziel 120–260) ${dmgSum / SEEDS.length >= 120 && dmgSum / SEEDS.length <= 260 ? '✓' : '✗'} · im Bereich ${okDmg}/${SEEDS.length} · höchstens ${worst} zerstört (Ziel ≤ 1) ${worst <= 1 ? '✓' : '✗'}`);
  console.log(rows.join('\n'));
});

/**
 * V13 Gleiter-Bot (15.1): startet, sobald das Sturmgut angesagt ist (Weg zum Steg + Start), fliegt mit Reisegeschwindigkeit das
 * nächste erreichbare Bündel an (Abfangpunkt, Bündel ziehen mit −v vorbei), landet bei 2 am Haken bzw. wenn keins mehr erreichbar
 * ist; Landen + Abliefern landTime s, Neustart relaunch s. Inselfeste Koordinaten wie im Spiel (Steg fährt mit).
 */
function cargoBot(seed: number, stage: 'drift' | 'cruise' | 'full', first: boolean) {
  const GL = TUNING.glider, C = TUNING.travel.cargo;
  const L = TUNING.travel.legs.find((l) => l.id === 'E-F')!;
  const at = 0.42, v = TUNING.travel.drive[stage].speed;
  const parts = cargoParts(seed, first, at, L.length);
  const st = new CargoState();
  const taken: string[] = [], hooked: string[] = [], gone: string[] = [];
  st.setup(seed, parts, taken, hooked, gone);
  const pa = GL.padAngleDeg * Math.PI / 180, padX = Math.cos(pa) * 20, padZ = Math.sin(pa) * 20;
  const walk = 20 / TUNING.player.walkSpeed + GL.boardCamTime + GL.launchTime, landTime = 5, relaunch = GL.boardCamTime + GL.launchTime + 1;
  let gx = padX, gy = 0, gz = padZ, mode: 'wait' | 'fly' | 'land' = 'wait', wait = walk, flights = 0;
  let dist = at * L.length;
  const calm = { ux: 0, uz: 0, env: 0 };
  for (let t = 0; t < 400 && dist < L.length; t += H) {
    dist += v * H;
    st.step(H, dist, L.heading, 0, calm);
    if (mode === 'wait') { gx = padX; gy = 0; gz = padZ; wait -= H; if (wait <= 0) { mode = 'fly'; flights++; } continue; }
    if (mode === 'land') { wait -= H; if (wait <= 0) { st.deliver(); if (st.drifting() === 0) break; mode = 'wait'; wait = relaunch; } continue; }
    // Ziel: nächstes Bündel mit Abfangpunkt (Bündel bewegen sich mit −v entlang des Kurses)
    let best = -1, bt = Infinity;
    const hd = L.heading * Math.PI / 180, vx = -Math.cos(hd) * v, vz = -Math.sin(hd) * v;
    for (let i = 0; i < st.parts.length; i++) {
      if (!st.open(i)) continue;
      const q = st.pos[i];
      // Zeit bis zum Abfangen (eine Iteration) – nur, solange das Bündel dann noch nicht verweht ist
      let ti = Math.hypot(q.x - gx, q.y - gy, q.z - gz) / GL.speedCruise;
      ti = Math.hypot(q.x + vx * ti - gx, q.y - gy, q.z + vz * ti - gz) / GL.speedCruise;
      const rel = st.parts[i].s - dist - v * ti;
      if (rel < -C.despawnBehind + 10) continue;
      if (ti < bt) { bt = ti; best = i; }
    }
    if (st.hooked.length >= GL.snag.max || best < 0) {
      // zurück zum Steg
      const d = Math.hypot(padX - gx, -gy, padZ - gz);
      if (d < 3) { mode = 'land'; wait = landTime; continue; }
      const k = Math.min(1, GL.speedCruise * H / d);
      gx += (padX - gx) * k; gy += (0 - gy) * k; gz += (padZ - gz) * k;
      continue;
    }
    const q = st.pos[best];
    const px = q.x + vx * bt, pz = q.z + vz * bt;
    const d = Math.hypot(px - gx, q.y - gy, pz - gz);
    const k = Math.min(1, GL.speedCruise * H / Math.max(1e-6, d));
    gx += (px - gx) * k; gy += (q.y - gy) * k; gz += (pz - gz) * k;
    st.snag(gx, gy, gz);
  }
  return { caught: taken.length + hooked.length, missed: gone.length, flights };
}

it('M7 V13: Sturmgut – Gleiter-Bot birgt je Fahrthebel (Treiben 3/3, Fahrt ≥ 2/3, Volle Fahrt ≤ 2/3 in ≥ 7/10)', () => {
  const rows: string[] = ['[M7 V13] Stufe | geborgen je Seed | Ø | Flüge Ø'];
  const res: Record<string, number[]> = {};
  for (const stage of ['drift', 'cruise', 'full'] as const) {
    const c = SEEDS.map((s) => cargoBot(s * 131 + 7, stage, s === 1));
    res[stage] = c.map((x) => x.caught);
    rows.push(`${TUNING.travel.drive.names[stage]} | ${c.map((x) => x.caught).join(' ')} | ${f(sum0(c.map((x) => x.caught)) / c.length, 2)} | ${f(sum0(c.map((x) => x.flights)) / c.length, 1)}`);
  }
  const d3 = res.drift.filter((x) => x === 3).length, c2 = res.cruise.filter((x) => x >= 2).length, f2 = res.full.filter((x) => x <= 2).length;
  rows.push(`[M7 V13] Treiben 3/3 in ${d3}/${SEEDS.length} ${d3 === SEEDS.length ? '✓' : '✗'} · Fahrt ≥ 2/3 in ${c2}/${SEEDS.length} ${c2 === SEEDS.length ? '✓' : '✗'} · Volle Fahrt ≤ 2/3 in ${f2}/${SEEDS.length} (Ziel ≥ 7) ${f2 >= 7 ? '✓' : '✗'}`);
  console.log(rows.join('\n'));
});
const sum0 = (a: number[]) => a.reduce((x, y) => x + y, 0);

it('M7 V16: Relikt-Angebot bis H (Fundorte, Wellen-Belohnungen, Wracks, Händler, Sturmgut, Seeds 1–100)', () => {
  const fixed = new Set<string>();
  // M9: Fundorte im Glutriff (I–N) liegen hinter H – nicht „bis H“
  const glut = new Set<string>(TUNING.travel.nodes.filter((q) => (q as { glut?: boolean }).glut).map((q) => q.id));
  for (const r of TUNING.relics.spawns) if (!glut.has(r.island)) fixed.add(`${r.building}:${r.variant}`);
  for (const id of ['m1', 'm2', 'm3'] as const) {
    const m = TUNING.missions[id] as { waves?: readonly { rewards?: readonly { kind: string; key?: string }[] }[] };
    for (const w of m.waves ?? []) for (const rw of w.rewards ?? []) if (rw.kind === 'relic' && rw.key) fixed.add(rw.key);
  }
  const counts: number[] = [];
  for (let seed = 1; seed <= 100; seed++) {
    const keys = new Set(fixed);
    const plan = voyagePlan(seed);
    let cargoFirst = true;
    for (const l of TUNING.travel.legs) {
      const e = plan[l.id];
      if (!e) continue;
      if (e.kind === 'wreck') for (const p of wreckParts(e.seed, false)) if (!p.key.startsWith('kniff:')) keys.add(p.key);
      if (e.kind === 'trader') keys.add(traderOffer(e.seed, legSheet(l) === 'storm'));
      if (e.kind === 'cargo') { for (const p of cargoParts(e.seed, cargoFirst, e.at, l.length)) keys.add(p.key); cargoFirst = false; }
    }
    counts.push(keys.size);
  }
  const min = Math.min(...counts), over8 = counts.filter((n) => n > 8).length;
  console.log(`[M7 V16] verschiedene Arten bis H (alle Teilstücke befahren): min ${min}, Ø ${f(sum0(counts) / counts.length, 1)}, max ${Math.max(...counts)} · ≥ 11 in ${counts.filter((n) => n >= 11).length}/100 · > 8 in ${over8}/100 (Ziel ≥ 95) ${min >= 11 && over8 >= 95 ? '✓' : '✗'}`);
});

it('M7 V17: Lichtsicherheit – Stufe 3, 60 s, Blitze + Wetterleuchten + Kettenblitze: ≤ 3 Aufhellungen je 1-s-Fenster', () => {
  const S = TUNING.storm.strike;
  const L = new FlashLimiter();
  const r = mulberry32(17);
  const shown: number[] = [];
  let asked = 0, sheet = 6;
  // gedrängter als im Spiel: Einschlag alle 0,2–1 s (Blitzruf-ähnlich) und Wetterleuchten nach Plan
  for (let t = 0, next = 0; t < 60; t += 1 / 60) {
    sheet -= 1 / 60;
    if (t >= next) { next = t + 0.2 + 0.8 * r(); asked++; if (L.allow(t)) shown.push(t); }
    if (sheet <= 0) { sheet = S.sheetEvery[0] + (S.sheetEvery[1] - S.sheetEvery[0]) * r(); asked++; if (L.allow(t)) shown.push(t); }
  }
  let worst = 0;
  for (let i = 0; i < shown.length; i++) { let n = 0; for (let k = i; k < shown.length && shown[k] < shown[i] + 1 - 1e-9; k++) n++; worst = Math.max(worst, n); }
  console.log(`[M7 V17] angefragt ${asked}, gezeigt ${shown.length}, verworfen ${L.dropped}; höchstens ${worst} je 1-s-Fenster (Ziel ≤ ${S.maxFlashesPerSec}) ${worst <= S.maxFlashesPerSec ? '✓' : '✗'} · „Blitze dämpfen“: Einschlag +${f(S.flashDim * 100, 0)} %, Wetterleuchten +${f(S.sheetDim * 100, 0)} % (Ziel ≤ 12 %) ${S.flashDim <= 0.12 ? '✓' : '✗'}`);
});
