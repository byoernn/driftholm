import type { Scenario } from './harness';

/** M3.1 Messplan-Szenarien (Spezifikation M3-1-energie.md 6.3) – geteilt von tests/sim/m31.test.ts und tests/unit/m3balance.test.ts */
type B = NonNullable<Scenario['builds']>;
/** W5 „Festung“ (M3 9.2): 4 Türme, 2 Kuppeln, 1 Windrad, 1 Generator, Turm 0 bemannt */
export const FESTUNG: B = [
  { socket: 2, type: 'turret', variant: 'crystal' }, { socket: 5, type: 'turret', variant: 'crystal' },
  { socket: 3, type: 'pylon', variant: 'crystal' }, { socket: 6, type: 'pylon', variant: 'crystal' },
  { socket: 4, type: 'windmill', variant: 'crystal' }, { socket: 7, type: 'generator', variant: 'crystal' },
];
/** W5 „ausgewogen“ (M3 9.2): 3 Türme, 2 Kuppeln, 2 Windräder (1 Glut), 1 Generator */
export const AUSGEWOGEN: B = [
  { socket: 2, type: 'turret', variant: 'crystal' },
  { socket: 3, type: 'pylon', variant: 'crystal' }, { socket: 6, type: 'pylon', variant: 'crystal' },
  { socket: 4, type: 'windmill', variant: 'crystal' }, { socket: 5, type: 'windmill', variant: 'glut' }, { socket: 7, type: 'generator', variant: 'crystal' },
];
export const M1 = (seed: number): Scenario => ({ wave: 5, seed, campaign: true });
export const M3 = (seed: number): Scenario => ({ wave: 5, seed, manned: 0, energy: 200, builds: FESTUNG });
export const M4 = (seed: number): Scenario => ({ ...M3(seed), priorityRule: 'shieldOnWarn' });
export const M5 = (seed: number): Scenario => ({ wave: 5, seed, campaign: true, manned: 0, repairHeartInCalm: true, builds: [{ socket: 3, type: 'pylon', variant: 'crystal' }], priorityRule: 'bomber60' });
export const M6 = (seed: number): Scenario => ({ ...M5(seed), priorityRule: undefined });
export const M7 = (seed: number, destroy: boolean): Scenario => ({ wave: 4, seed, manned: 0, energy: 100, builds: [{ socket: 3, type: 'pylon', variant: 'crystal' }], priorityRule: 'bomber60', gliderDestroyedAt: destroy ? 30 : undefined, tail: 5 });
export const M8 = (seed: number): Scenario => ({ wave: 5, seed, manned: 0, energy: 200, builds: AUSGEWOGEN, heartHp: 300, repairHeartAt: 20 });
/** Knappe Festung (Messung 6.3, Zusatz): 4 Türme, 2 Kuppeln, kein Erzeuger, Start 100 E */
export const KNAPP = (seed: number): Scenario => ({ wave: 5, seed, manned: 0, energy: 100, builds: FESTUNG.slice(0, 4) });


/**
 * Entscheidungs-Messung (6.4, Nachtrag): je Festung drei Spielweisen – statisch Abwehr vor, statisch Schild vor, situativ
 * (Schild vor, solange ein Bomber ≤ 60 m vom Herz ist, sonst Abwehr vor).
 */
export type Stance = 'abwehr' | 'schild' | 'situativ';
export const STANCES: readonly Stance[] = ['abwehr', 'schild', 'situativ'];
export const stance = (sc: Scenario, s: Stance): Scenario =>
  s === 'abwehr' ? { ...sc, priority: 'defense' } : s === 'schild' ? { ...sc, priority: 'shield' } : { ...sc, priorityRule: 'bomber60' };
