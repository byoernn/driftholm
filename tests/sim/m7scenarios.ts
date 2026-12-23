import type { Scenario } from './harness';
import { STANDARD } from './m4scenarios';

/**
 * M7 15.1 Inseln für Mission 4 (Stufe 3): „M4-Insel“ = M3-Insel (Standard-Insel M2 + M3-Kniffe, voller Speicher, aktiver Bot an
 * Turm 0) mit Kristall-Blitzfänger statt Kristall-Windrad (Sockel 6 – in STANDARD steht das Windrad dort, Spec nennt Sockel 2);
 * „Zwei Masten“ = dazu Glut-Blitzfänger statt Kristall-Generator (Sockel 4); „ohne Mast“ = STANDARD.
 */
type B = NonNullable<Scenario['builds']>;
const M3_KNIFFE = { beltSlot: 3, stack: 2, reserve: 2, regen: 1, windmill: 1, generator: 1, sail: 1 } as const;
export const M4_ISLAND: B = STANDARD.map((b) => (b.socket === 6 ? { socket: 6, type: 'lightningRod', variant: 'crystal' } : b));
export const TWO_RODS: B = M4_ISLAND.map((b) => (b.socket === 4 ? { socket: 4, type: 'lightningRod', variant: 'glut' } : b));
export const M4 = (seed: number, rule: NonNullable<Scenario['lantern']>, builds: B = M4_ISLAND, extra: Partial<Scenario> = {}): Scenario => ({
  wave: 1, seed, lantern: rule, builds, manned: 0, priorityRule: 'active', rebuildInCalm: true, repairHeartInCalm: true, kniffPolicy: 'afterHeart',
  kniffe: { ...M3_KNIFFE }, energy: 1e6, calmRules: true, ...extra,
});
