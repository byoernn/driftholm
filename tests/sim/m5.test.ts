import { it } from 'vitest';
import { M1_END_ISLAND, runScenario, runTrip, type Result, type TripResult } from './harness';
import { TUNING, type LegId } from '../../src/config/tuning';
import { planStats, planValid, voyagePlan } from '../../src/systems/voyage';
import { traderOffer } from '../../src/systems/travelEvents';
import { M1_KNIFFE, S3, STANDARD } from './m4scenarios';

/**
 * M5 Messplan (Spezifikation M5-reisen.md 13.2): Etappe 1 V2, V3; Etappe 2 V4–V7, V14 – `npm run balance -- tests/sim/m5.test.ts`.
 * V1 (Regression M1/M2) = tests/sim/m31.test.ts und m4.test.ts unverändert (Ausgabe vorher/nachher verglichen).
 * Kein Abnahmetest – misst und protokolliert; Regressionen stehen in tests/unit/m5balance.test.ts.
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEEDS = (env.SEEDS ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
const LEGS: LegId[] = ['A-B', 'A-C', 'B-C', 'B-D', 'C-D'];
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const f = (n: number, d = 0) => n.toFixed(d);

it('M5 V2/V3: Teilstücke bei „Fahrt“', () => {
  const rows: string[] = [];
  let v2ok = true, v3ok = true;
  for (const leg of LEGS) {
    const v2: TripResult[] = SEEDS.map((seed) => runTrip({ leg, seed, storedShare: 0.5 }));
    const v3: TripResult[] = SEEDS.map((seed) => runTrip({ leg, seed, storedShare: 0, noProducers: true }));
    const share = v2.map((r) => r.drawn / r.income);
    const ratio2 = v2.map((r) => r.time / r.nominal);
    const ratio3 = v3.map((r) => r.time / r.nominal);
    const ok2 = share.every((s) => s <= 0.35) && ratio2.every((x) => x <= 1.1) && v2.every((r) => r.minStored > 0 && r.arrived);
    const ok3 = ratio3.every((x) => x <= 2.2) && v3.every((r) => r.arrived);
    v2ok &&= ok2; v3ok &&= ok3;
    rows.push(`${leg} | ${TUNING.travel.legs.find((l) => l.id === leg)!.length} m | V2: Zeit ${f(mean(v2.map((r) => r.time)), 1)} s (× ${f(Math.max(...ratio2), 3)}), gezogen ${f(mean(v2.map((r) => r.drawn)), 1)} E, Einnahme ${f(mean(v2.map((r) => r.income)), 0)} E, Anteil max ${f(Math.max(...share) * 100, 1)} %, Speicher min ${f(Math.min(...v2.map((r) => r.minStored)), 0)} E ${ok2 ? '✓' : '✗'} | V3: Zeit ${f(mean(ratio3.map((x, i) => v3[i].time)), 1)} s (× ${f(Math.max(...ratio3), 2)} nominal), v min ${f(Math.min(...v3.map((r) => r.minSpeed)), 2)} m/s, Versorgung Ø ${f(mean(v3.map((r) => r.avgSupply)), 2)} ${ok3 ? '✓' : '✗'}`);
  }
  console.log(['[M5] Teilstück | Länge | V2 (M1-Ende-Insel, Speicher 50 %) | V3 (Speicher 0, nur Grundstrom)', ...rows, `[M5] V2 ${v2ok ? 'erfüllt' : 'VERFEHLT'} · V3 ${v3ok ? 'erfüllt' : 'VERFEHLT'}`].join('\n'));
});

// ---------------------------------------------------------------- Etappe 2 (13.2 V4–V7, V14) ----------------------------------------------------------------
const pct = (n: number) => `${f(n * 100, 1)} %`;
const HP = TUNING.heart.hp;

it('M5 V4/V5: Hinterhalt aktiv (Turm 0 bemannt, Regel active, Speicher 60 %) und passiv (nur Automatik, Vorrang fest Abwehr)', async () => {
  const cap0 = (await import('../../src/systems/base')).BaseSim;
  const base = new cap0();
  for (let i = 0; i < base.sockets.length; i++) base.demolish(i, { instant: true });
  for (const b of M1_END_ISLAND) base.build(b.socket, b.type, b.variant, { instant: true, free: true });
  const cap = base.capacity;
  const remove = [0, 1, 2, 3, 4, 5, 6, 7];
  const act = await Promise.all(SEEDS.map((seed) => runScenario({ wave: 1, seed, ambush: true, calmRules: true, remove, builds: M1_END_ISLAND, manned: 0, priorityRule: 'active', energy: cap * 0.6 })));
  const pas = await Promise.all(SEEDS.map((seed) => runScenario({ wave: 1, seed, ambush: true, calmRules: true, remove, builds: M1_END_ISLAND, priority: 'defense', energy: cap * 0.6 })));
  // QA F2: Plünder-Beute (Energie aus dem Speicher bei Angriffsbeginn, ersatzweise ein Relikt) je Seed
  const line = (r: Result) => `${r.ambush?.outcome ?? '?'} ${f(r.ambush?.time ?? 0)} s Herz −${pct(r.heartDmg / HP)} E-Ende ${f(r.energyEnd)}${r.ambush?.outcome === 'plundered' ? ` · geplündert ${f(r.ambush.plunderE)} E${r.ambush.plunderRelic ? ` + ${r.ambush.plunderRelic}` : ''}` : ''}`;
  const wins = act.filter((r) => r.ambush?.outcome === 'won').length;
  const loss = act.map((r) => r.heartDmg / HP);
  const dur = act.map((r) => r.ambush?.time ?? 0);
  const eEnd = act.map((r) => r.energyEnd / cap);
  const v4 = wins === act.length && mean(loss) >= 0.05 && mean(loss) <= 0.2 && mean(dur) <= 90 && Math.min(...eEnd) >= 0.25;
  const pl = pas.filter((r) => r.ambush?.outcome === 'plundered').length;
  const v5 = pl >= 2 && pl <= 6 && pas.every((r) => r.heartEnd >= HP * TUNING.travel.ambush.plunderAt - 1);
  console.log([
    `[M5] V4 aktiv: Sieg ${wins}/${act.length}, Herzverlust Ø ${pct(mean(loss))} (max ${pct(Math.max(...loss))}), Dauer Ø ${f(mean(dur), 1)} s, Speicher-Ende min ${pct(Math.min(...eEnd))} Ø ${pct(mean(eEnd))} → ${v4 ? 'erfüllt' : 'VERFEHLT'}`,
    ...act.map((r, i) => `  S${SEEDS[i]}: ${line(r)}`),
    `[M5] V5 passiv: Plünderung ${pl}/${pas.length}, Herz min ${pct(Math.min(...pas.map((r) => r.heartEnd)) / HP)} → ${v5 ? 'erfüllt' : 'VERFEHLT'}`,
    ...pas.map((r, i) => `  S${SEEDS[i]}: ${line(r)}`),
  ].join('\n'));
});

it('M5 V6: Händler – alle Angebots-Kombinationen', () => {
  const T = TUNING.travel.trader;
  const rows: string[] = [];
  let ok = true;
  for (const v of ['crystal', 'glut'] as const) {
    const sell = v === 'glut' ? T.sellGlut : T.sellCrystal;
    const buy = v === 'glut' ? T.buyGlut : Infinity;
    const r = buy / sell;
    if (v === 'glut' && r < T.noLoopFactor) ok = false;
    rows.push(`  ${v}: Verkauf ${sell} E, Kauf ${Number.isFinite(buy) ? `${buy} E (× ${f(r, 2)})` : '— (nur Glut im Angebot)'}`);
  }
  // Energiegewinn je Besuch: höchstens sellMax Verkäufe (teuerste Art), Kauf mindert; Bestand nie negativ (Verkauf nur aus Gürtel/Truhe)
  let maxGain = -Infinity;
  const offers = new Set<string>();
  for (let seed = 1; seed <= 1000; seed++) offers.add(traderOffer(seed));
  for (let g = 0; g <= T.sellMax; g++) for (let buyN = 0; buyN <= 1; buyN++) {
    const gain = g * T.sellGlut + (T.sellMax - g) * T.sellCrystal - buyN * T.buyGlut;
    maxGain = Math.max(maxGain, gain);
  }
  ok &&= maxGain <= 105;
  // Kreislauf: Kaufen und sofort Zurückverkaufen bringt nie Gewinn
  const loop = T.sellGlut - T.buyGlut;
  ok &&= loop < 0;
  console.log([`[M5] V6 Händler: Angebote ${[...offers].join(', ')}`, ...rows, `  Gewinn je Besuch max ${maxGain} E (≤ 105), Kauf→Verkauf ${loop} E → ${ok ? 'erfüllt' : 'VERFEHLT'}`].join('\n'));
});

it('M5 V7: Reisebeute gegen Mission 2 (M4 S3, Regel active) – a) keine Beute, b) maximale Beute', async () => {
  const a = await Promise.all(SEEDS.map((s) => runScenario(S3(s))));
  const b = await Promise.all(SEEDS.map((s) => runScenario({
    ...S3(s), remove: [0, 1],
    builds: [{ socket: 0, type: 'turret', variant: 'glut' }, { socket: 1, type: 'turret', variant: 'glut' }, ...STANDARD],
    kniffe: { ...M1_KNIFFE, sail: 1 }, energyAdd: 105,
  })));
  const won = (r: Result[]) => r.filter((q) => q.phase === 'won' || (q.lostWave === 0 && q.waves.length >= 6)).length;
  const heart = (r: Result[]) => mean(r.map((q) => q.heartEnd / HP));
  const ha = heart(a), hb = heart(b);
  const okA = won(a) === a.length && Math.abs(ha - 0.73) <= 0.02;
  const okB = won(b) === b.length && hb <= 0.82;
  console.log([
    `[M5] V7a keine Beute: gewonnen ${won(a)}/${a.length}, Herz Ø ${pct(ha)} → ${okA ? 'erfüllt' : 'VERFEHLT'}`,
    `[M5] V7b maximale Beute: gewonnen ${won(b)}/${b.length}, Herz Ø ${pct(hb)} (+${f((hb - ha) * 100, 1)} Pp) → ${okB ? 'erfüllt' : 'VERFEHLT'}`,
  ].join('\n'));
});

it('M5 V4/V5 (Review R1): Hinterhalt nach 3 befahrenen Teilstücken (Härte 1,35 wirkt jetzt auf die Räuber)', async () => {
  const cap0 = (await import('../../src/systems/base')).BaseSim;
  const base = new cap0();
  for (let i = 0; i < base.sockets.length; i++) base.demolish(i, { instant: true });
  for (const b of M1_END_ISLAND) base.build(b.socket, b.type, b.variant, { instant: true, free: true });
  const cap = base.capacity;
  const remove = [0, 1, 2, 3, 4, 5, 6, 7];
  const act = await Promise.all(SEEDS.map((seed) => runScenario({ wave: 1, seed, ambush: true, ambushLegs: 3, calmRules: true, remove, builds: M1_END_ISLAND, manned: 0, priorityRule: 'active', energy: cap * 0.6 })));
  const pas = await Promise.all(SEEDS.map((seed) => runScenario({ wave: 1, seed, ambush: true, ambushLegs: 3, calmRules: true, remove, builds: M1_END_ISLAND, priority: 'defense', energy: cap * 0.6 })));
  const wins = act.filter((r) => r.ambush?.outcome === 'won').length, actPl = act.filter((r) => r.ambush?.outcome === 'plundered').length;
  const loss = act.map((r) => r.heartDmg / HP);
  const pl = pas.filter((r) => r.ambush?.outcome === 'plundered').length;
  // Info (13.6): die Ziele V4/V5 gelten für den ersten Hinterhalt (0 Teilstücke); später darf passiv öfter geplündert werden
  const ok = wins >= act.length - 1 && actPl <= 1 && mean(loss) >= 0.05 && mean(loss) <= 0.2;
  console.log(`[M5] V4/V5 nach 3 Teilstücken (hpMul ${f(TUNING.travel.ambush.hpMul + 3 * TUNING.travel.ambush.hpPerLeg, 2)}): aktiv Sieg ${wins}/${act.length}, geplündert ${actPl}, Herzverlust Ø ${pct(mean(loss))}, Dauer Ø ${f(mean(act.map((r) => r.ambush?.time ?? 0)), 1)} s; passiv Plünderung ${pl}/${pas.length} (Info) → aktiv ${ok ? 'erfüllt' : 'VERFEHLT'}`);
});

it('M5 V14: Fahrplan, Seeds 1–1000', () => {
  const N = 1000;
  const cnt: Record<string, Record<string, number>> = {};
  let rulesOk = 0, everyKind = 0, fallback = 0;
  for (let s = 1; s <= N; s++) {
    const p = voyagePlan(s);
    if (planValid(p)) rulesOk++;
    if (planStats.fallback) fallback++;
    const kinds = new Set(Object.values(p).map((e) => e!.kind));
    if (['wreck', 'trader', 'ambush'].every((k) => kinds.has(k as never))) everyKind++;
    for (const [leg, e] of Object.entries(p)) { cnt[leg] ??= {}; cnt[leg][e!.kind] = (cnt[leg][e!.kind] ?? 0) + 1; }
  }
  const rows: string[] = [];
  let within = true;
  for (const leg of LEGS) {
    const pool = TUNING.travel.legs.find((l) => l.id === leg)!.pool ?? {};
    const tot = Object.values(pool).reduce((a, b) => a + (b ?? 0), 0);
    const parts = Object.keys({ ...pool, ...cnt[leg] }).map((k) => {
      const got = (cnt[leg][k] ?? 0) / N, want = ((pool as Record<string, number>)[k] ?? 0) / tot;
      const d = Math.abs(got - want);
      if (d > 0.08) within = false;
      return `${k} ${pct(got)} (Los ${pct(want)}${d > 0.08 ? ' ✗' : ''})`;
    });
    rows.push(`  ${leg}: ${parts.join(' · ')}`);
  }
  const ok = rulesOk === N && everyKind === N && fallback <= N * 0.01;
  console.log([`[M5] V14 Fahrplan: Regeln ${rulesOk}/${N}, jede Art ${everyKind}/${N}, Rückfall ${fallback}/${N} → ${ok ? 'erfüllt' : 'VERFEHLT'}; Verteilung ± 8 Pp ${within ? 'eingehalten' : 'teils außerhalb (Info)'}`, ...rows].join('\n'));
});

// ---------------------------------------------------------------- Etappe 3 (13.2 V8–V13) ----------------------------------------------------------------
/** „M3-Insel“ (13.1): Standard-Insel M2 + alle M4-Kniffe fertig + Zugsegel 1, voller Speicher; aktiver Bot (Turm 0, Regel active) */
const M3_KNIFFE = { beltSlot: 3, stack: 2, reserve: 2, regen: 1, windmill: 1, generator: 1, sail: 1 } as const;
type DriveRule = NonNullable<Parameters<typeof runScenario>[0]['driveRule']>;
const M3 = (seed: number, driveRule: DriveRule, extra: Partial<Parameters<typeof runScenario>[0]> = {}): Parameters<typeof runScenario>[0] => ({
  wave: 1, seed, passage: true, driveRule, builds: STANDARD, manned: 0, priorityRule: 'active', rebuildInCalm: true, kniffPolicy: 'afterHeart',
  kniffe: { ...M3_KNIFFE }, energy: 1e6, calmRules: true, ...extra,
});
const sumP = (rs: Result[], name: string) => {
  const won = rs.filter((r) => r.passage?.won).length;
  /** Herz am Ende = nach der Torwelle (vor der Reparatur auf den letzten Metern); verloren = 0 */
  const heart = rs.map((r) => (r.passage?.won ? r.passage.heartGate / HP : 0));
  const arr = rs.filter((r) => r.passage?.won).map((r) => r.passage!.arriveTime);
  const loot = rs.map((r) => r.passage?.lootE ?? 0);
  return { name, won, heart: mean(heart), heartWon: arr.length ? mean(rs.filter((r) => r.passage?.won).map((r) => r.passage!.heartGate / HP)) : 0, heartMin: mean(rs.map((r) => (r.passage?.heartMin ?? 0) / HP)), arrive: arr.length ? mean(arr) : -1, loot: mean(loot),
    faced: mean(rs.map((r) => r.passage?.wavesFaced ?? 0)), relics: mean(rs.map((r) => r.passage?.rewardsTaken ?? 0)), gate: mean(rs.map((r) => r.passage?.gateTime ?? -1)), storedGate: mean(rs.map((r) => r.passage?.storedAtGate ?? -1)),
    supC: mean(rs.map((r) => r.passage?.supplyCombat ?? 1)), lost: rs.map((r) => r.lostWave), grown: mean(rs.map((r) => r.passage?.gateGrown ?? -1)), size: mean(rs.map((r) => r.passage?.gateSize ?? -1)) };
};
const lineP = (q: ReturnType<typeof sumP>) => `${q.name}: Sieg ${q.won}/${SEEDS.length}, Herz nach Tor Ø ${pct(q.heart)} (Siege ${pct(q.heartWon)}, min Ø ${pct(q.heartMin)}), Ankunft Ø ${f(q.arrive)} s, Tor Ø ${f(q.gate)} s, Wellen Ø ${f(q.faced, 1)}, Beute Ø ${f(q.loot)} E, Relikte/Kniffe Ø ${f(q.relics, 1)}, Speicher am Tor Ø ${f(q.storedGate)} E, Torwache Ø ${f(q.size, 1)} (Stufe ${f(q.grown, 1)}), Versorgung Kampf Ø ${f(q.supC, 2)}, verloren in W ${q.lost.join(',')}`;

it('M5 V8–V12: Mission 3 „Schleierpass“ – Fahrthebel-Regeln', { timeout: 1_200_000 }, async () => {
  const run = (rule: DriveRule, extra: Partial<Parameters<typeof runScenario>[0]> = {}) => Promise.all(SEEDS.map((s) => runScenario(M3(s, rule, extra))));
  const rhythm = sumP(await run('rhythm'), 'rhythm');
  const drift = sumP(await run('fixed:drift'), 'fixed:drift');
  const cruise = sumP(await run('fixed:cruise'), 'fixed:cruise');
  const full = sumP(await run('fixed:full'), 'fixed:full');
  const dash = sumP(await run('dash'), 'dash');
  const passive = sumP(await run('fixed:cruise', { manned: undefined, priorityRule: undefined, repairHeart: false, rebuildInCalm: false, kniffPolicy: 'none' }), 'passiv');
  // Info: Rhythmus wie 13.1 ursprünglich (Volle Fahrt in Ruhe, ab Vorwarnung bis Wellenende Treiben) – zum Vergleich
  const lead = sumP(await run('rhythm', { rhythm: { fullMin: 0, calmLow: 'cruise', waveDrive: 'drift', lowMin: 0 } }), 'rhythm (Treiben in Wellen, Info)');
  const v8 = rhythm.won === SEEDS.length && rhythm.heart >= 0.45 && rhythm.heart <= 0.75 && rhythm.arrive >= 200 && rhythm.arrive <= 320;
  const fixed = [drift, cruise, full];
  const v9 = fixed.every((q) => q.heart <= rhythm.heart - 0.1 || q.won <= rhythm.won - 2);
  const v9lead = fixed.every((q) => q.heart <= rhythm.heart - 0.1);
  const V10_ARRIVE = 200; // Lead-Entscheidung (Spezifikation 26, Tabelle V10): Ankunft ≤ 200 s statt 180 s
  const v10 = dash.won <= 7 && dash.arrive <= V10_ARRIVE;
  const v11 = drift.won >= 8 && drift.loot >= 1.5 * dash.loot;
  const v9full = full.won <= 7, v11drift = drift.won >= 8, v8drift = drift.arrive <= 420;
  const v12 = SEEDS.length - passive.won >= 7;
  console.log([
    ...[rhythm, drift, cruise, full, dash, passive, lead].map((q) => `[M5] ${lineP(q)}`),
    `[M5] V8 ${v8 ? 'erfüllt' : 'VERFEHLT'} (Sieg ${rhythm.won === SEEDS.length ? '✓' : '✗'}, Herz ${rhythm.heart >= 0.45 && rhythm.heart <= 0.75 ? '✓' : '✗'}, Ankunft ${rhythm.arrive >= 200 && rhythm.arrive <= 320 ? '✓' : '✗'}) · V9 ${v9 ? 'erfüllt' : 'VERFEHLT'} (Lead: ≥ 10 Pp gegen jede feste Stufe ${v9lead ? 'erfüllt' : 'VERFEHLT'})`,
    `[M5] V10 ${v10 ? 'erfüllt' : 'VERFEHLT'} (dash Sieg ${dash.won}/10 ${dash.won <= 7 ? '✓' : '✗'}, Ankunft ${f(dash.arrive)} s ≤ ${V10_ARRIVE} ${dash.arrive <= V10_ARRIVE ? '✓' : '✗'}) · Lead „immer Volle Fahrt“ ${full.won}/10 ${v9full ? '✓' : '✗'} · Treiben ${drift.won}/10 ${v11drift ? '✓' : '✗'}, Ankunft ${f(drift.arrive)} s ${v8drift ? '≤ 420 ✓' : '> 420 ✗'} · V11 ${v11 ? 'erfüllt' : 'VERFEHLT'} · V12 ${v12 ? 'erfüllt' : 'VERFEHLT'}`,
  ].join('\n'));
});

it('M5 V13: Mission 3 – Speicher 0 und keine Erzeuger ab Torwelle', { timeout: 600_000 }, async () => {
  const rs = await Promise.all(SEEDS.map((s) => runScenario(M3(s, 'rhythm', { starveAtGate: true }))));
  const arrived = rs.filter((r) => r.passage && r.passage.arriveTime >= 0).length;
  const lost = rs.filter((r) => r.lostWave > 0).length;
  // 13.6: Sackgassen-Prüfung mit gehaltenem Herzstein (≥ 1 HP) – Torwelle endet ohne Energie, Grundfahrt trägt die letzten Meter
  const held = await Promise.all(SEEDS.map((s) => runScenario(M3(s, 'rhythm', { starveAtGate: true, holdHeart: true }))));
  const arrivedH = held.filter((r) => r.passage && r.passage.arriveTime >= 0).length;
  console.log([
    `[M5] V13 Torwelle ohne Energie: angekommen ${arrived}/${SEEDS.length}, verloren ${lost} (Niederlage ist Ausgang, keine Sackgasse), Ankunft Ø ${f(mean(rs.filter((r) => r.passage!.arriveTime >= 0).map((r) => r.passage!.arriveTime)))} s → ${arrived + lost === SEEDS.length ? 'erfüllt' : 'VERFEHLT'}`,
    `[M5] V13 Herz gehalten (≥ 1 HP): angekommen ${arrivedH}/${SEEDS.length}, Ankunft Ø ${f(mean(held.filter((r) => r.passage!.arriveTime >= 0).map((r) => r.passage!.arriveTime)))} s → ${arrivedH === SEEDS.length ? 'erfüllt' : 'VERFEHLT'}`,
  ].join('\n'));
});
