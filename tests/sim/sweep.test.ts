import { it } from 'vitest';
import { runScenario, type Scenario } from './harness';
import { TUNING } from '../../src/config/tuning';

/**
 * Balance-Messung (kein Abnahmetest): `npm run balance` – Tabelle je Szenario und Welle über Seeds.
 * Umgebungsvariablen: SEEDS="1,2,3", WAVES="1,5", MODES="p2,p4k,m2", OV="enemies.bomber.hp=400;combat.autoTurret.spreadDeg=2".
 * Szenarien: p2 = nur 2 Start-Türme (Automatik), p2k = + Kristall-Kuppel auf Sockel 3 (Energie voll), p4 = 4 Türme,
 * p4k = 4 Türme + Kuppel + Windrad + Generator (Start 100 E), m2 = Turm 0 bemannt (Bot) + Turm 1 Automatik, m2k = m2 + Kuppel,
 * p1 = nur Turm 0.
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

// Überschreibungen: OV="enemies.swarmer.weaveDeg=0;combat.autoTurret.spreadDeg=2"
for (const kv of (env.OV ?? '').split(';').filter(Boolean)) {
  const [path, v] = kv.split('=');
  const keys = path.split('.');
  let o: Record<string, unknown> = TUNING as unknown as Record<string, unknown>;
  for (const k of keys.slice(0, -1)) o = o[k] as Record<string, unknown>;
  o[keys[keys.length - 1]] = Number(v);
}

const SEEDS = (env.SEEDS ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
const WAVES = (env.WAVES ?? '1,2,3,4,5').split(',').map(Number);
const MODES = (env.MODES ?? 'p2,p4k,m2').split(',');
const mk = (mode: string, wave: number, seed: number): Scenario => {
  if (mode === 'p2') return { wave, seed };
  if (mode === 'p4k') return { wave, seed, energy: 100, builds: [
    { socket: 2, type: 'turret', variant: 'crystal' }, { socket: 5, type: 'turret', variant: 'crystal' },
    { socket: 3, type: 'pylon', variant: 'crystal' }, { socket: 4, type: 'windmill', variant: 'crystal' }, { socket: 6, type: 'generator', variant: 'crystal' }] };
  if (mode === 'm2') return { wave, seed, manned: 0 };
  if (mode === 'p2k') return { wave, seed, infiniteEnergy: true, builds: [{ socket: 3, type: 'pylon', variant: 'crystal' }] };
  if (mode === 'p4') return { wave, seed, builds: [{ socket: 2, type: 'turret', variant: 'crystal' }, { socket: 5, type: 'turret', variant: 'crystal' }] };
  if (mode === 'm2k') return { wave, seed, manned: 0, infiniteEnergy: true, builds: [{ socket: 3, type: 'pylon', variant: 'crystal' }] };
  if (mode === 'p1') return { wave, seed, remove: [1] };
  if (mode === 'p2e') return { wave, seed, infiniteEnergy: true };
  throw new Error(mode);
};
it('Balance-Tabelle', async () => {
  for (const mode of MODES) for (const wave of WAVES) {
    const rows: Awaited<ReturnType<typeof runScenario>>[] = [];
    for (const seed of SEEDS) rows.push(await runScenario(mk(mode, wave, seed)));
    const n = rows.length;
    const dmg = rows.map((r) => r.heartDmg);
    const lost = rows.filter((r) => r.phase === 'lost').length;
    const hitA = rows.reduce((a, r) => a + r.hits.auto.swarmer + r.hits.auto.bomber, 0), shA = rows.reduce((a, r) => a + r.shots.auto, 0);
    const hitM = rows.reduce((a, r) => a + r.hits.manned.swarmer + r.hits.manned.bomber, 0), shM = rows.reduce((a, r) => a + r.shots.manned, 0);
    const pct = (src: 'auto' | 'manned', ty: 'swarmer' | 'bomber') => { const sh = rows.reduce((a, r) => a + r.shotsAt[src][ty], 0); return sh ? `${(100 * rows.reduce((a, r) => a + r.hits[src][ty], 0) / sh).toFixed(0)}%` : '-'; };
    const avg = (f: (r: typeof rows[0]) => number) => (rows.reduce((a, r) => a + f(r), 0) / n).toFixed(0);
    console.log(`${mode} W${wave}: dmg>0 ${dmg.filter((d) => d > 0).length}/${n} lost ${lost}/${n} dmg[${dmg.join(',')}] avgT ${avg((r) => r.time)} turretsLost ${avg((r) => r.turretsLost * 100)}% bldDmg ${avg((r) => r.buildingDmg)} auto S/B ${pct('auto', 'swarmer')}/${pct('auto', 'bomber')} (${shA}) manned S/B ${pct('manned', 'swarmer')}/${pct('manned', 'bomber')} (${shM}) S-appr ${(100*rows.reduce((a,r)=>a+r.bySt.approach.hits,0)/Math.max(1,rows.reduce((a,r)=>a+r.bySt.approach.shots,0))).toFixed(0)}% (${rows.reduce((a,r)=>a+r.bySt.approach.shots,0)}) S-circ ${(100*rows.reduce((a,r)=>a+r.bySt.circle.hits,0)/Math.max(1,rows.reduce((a,r)=>a+r.bySt.circle.shots,0))).toFixed(0)}% (${rows.reduce((a,r)=>a+r.bySt.circle.shots,0)}) minE ${avg((r) => r.minEnergy)} esc ${avg((r) => r.escaped)}`);
  }
});
