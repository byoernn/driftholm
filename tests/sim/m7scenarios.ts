import type { Scenario } from './harness';
import { STANDARD } from './m4scenarios';

/**
 * M7 15.1 Inseln für Mission 4 (Stufe 3): „M4-Insel“ = M3-Insel (Standard-Insel M2 + M3-Kniffe, voller Speicher, aktiver Bot an
 * Turm 0) mit Kristall-Blitzfänger statt Kristall-Windrad (Sockel 6 – in STANDARD steht das Windrad dort, Spec nennt Sockel 2);
 * „ohne Mast“ = STANDARD.
 * Kap. 26.1 Nachtrag (Lead, V6): „Zwei Masten“ = dazu Glut-Blitzfänger (Belohnung W2) auf Sockel 7 statt des Hagelturms – kein
 * Erzeuger und keine Kuppel weichen (alle 8 Sockel sind belegt). Vergleich: TWO_RODS_TURRET (Sockel 2 statt des dritten Turms).
 * ROD_FOR_GENERATOR = Abriss-Szenario (Glut-Mast statt Kristall-Generator, Sockel 4; vor dem Nachtrag „Zwei Masten“).
 */
type B = NonNullable<Scenario['builds']>;
const M3_KNIFFE = { beltSlot: 3, stack: 2, reserve: 2, regen: 1, windmill: 1, generator: 1, sail: 1 } as const;
export const M4_ISLAND: B = STANDARD.map((b) => (b.socket === 6 ? { socket: 6, type: 'lightningRod', variant: 'crystal' } : b));
const withRod = (socket: number): B => M4_ISLAND.map((b) => (b.socket === socket ? { socket, type: 'lightningRod', variant: 'glut' } : b));
export const TWO_RODS: B = withRod(7);
export const TWO_RODS_TURRET: B = withRod(2);
export const ROD_FOR_GENERATOR: B = withRod(4);
/** Reaktion auf den Energie-Hinweis im Abriss-Szenario: den Kristall-Generator auf Sockel 4 zurückbauen */
export const GENERATOR_BACK = { socket: 4, type: 'generator', variant: 'crystal' } as const;
export const M4 = (seed: number, rule: NonNullable<Scenario['lantern']>, builds: B = M4_ISLAND, extra: Partial<Scenario> = {}): Scenario => ({
  wave: 1, seed, lantern: rule, builds, manned: 0, priorityRule: 'active', rebuildInCalm: true, repairHeartInCalm: true, kniffPolicy: 'afterHeart',
  kniffe: { ...M3_KNIFFE }, energy: 1e6, calmRules: true, ...extra,
});

/**
 * M7 15.1 (Stufe 4): „M4-Insel + Belohnungen aus M4“ für Mission 5 – Glut-Kuppel (W4) statt der Kristall-Kuppel auf Sockel 3,
 * Glut-Turm (Schlusswelle) statt des Kristall-Turms auf Sockel 2; Glut-Blitzfänger (W2) bleibt im Gürtel (alle Sockel belegt).
 */
export const M5_ISLAND: B = M4_ISLAND.map((b) => (b.socket === 3 && b.type === 'pylon' ? { ...b, variant: 'glut' } : b.socket === 2 && b.type === 'turret' ? { ...b, variant: 'glut' } : b));
export const M5 = (seed: number, rule: NonNullable<Scenario['carrierRule']>, extra: Partial<Scenario> = {}): Scenario => ({
  wave: 1, seed, carrierRule: rule, builds: M5_ISLAND, manned: rule === 'passive' ? undefined : 0, aimGust: true, priorityRule: 'active', rebuildInCalm: true,
  repairHeartInCalm: true, kniffPolicy: 'afterHeart', kniffe: { ...M3_KNIFFE }, energy: 1e6, calmRules: true, ...extra,
});

/**
 * M9 17.1 (Stufe 2): Inseln für Mission 6 „Schlotfeuer“. „M6-Insel“ = M5_ISLAND mit Kristall-Windrad auf Sockel 6 statt des
 * Blitzfängers (im Glutriff fallen keine Blitze; die Spezifikation nennt „Windrad auf Sockel 6 bleibt“ – in M5_ISLAND steht dort
 * seit M7 der Mast). „+ Schlot“ = Kristall-Schlot statt des Windrads auf 6; „Zwei Schlote“ = zusätzlich Glut-Schlot (Belohnung W2)
 * statt des Hagelturms auf 7.
 */
export const M6_ISLAND: B = M5_ISLAND.map((b) => (b.socket === 6 ? { socket: 6, type: 'windmill', variant: 'crystal' } : b));
export const M6_VENT: B = M6_ISLAND.map((b) => (b.socket === 6 ? { socket: 6, type: 'vent', variant: 'crystal' } : b));
export const M6_TWO_VENTS: B = M6_VENT.map((b) => (b.socket === 7 ? { socket: 7, type: 'vent', variant: 'glut' } : b));
export const M6 = (seed: number, builds: B = M6_VENT, extra: Partial<Scenario> = {}): Scenario => ({
  wave: 1, seed, m6: true, builds, manned: 0, aimGust: true, priorityRule: 'active', rebuildInCalm: true,
  repairHeartInCalm: true, kniffPolicy: 'afterHeart', kniffe: { ...M3_KNIFFE }, energy: 1e6, calmRules: true, reserveModel: true, slowGreedy: true, ...extra,
});

/**
 * M9 17.1 (Stufe 3): „M7-Insel“ = M6-Insel + Schlot + Belohnungen M6 (Glut-Schlot und Glut-Kuppel bleiben im Gürtel: alle Sockel
 * belegt, die Kuppel auf 3 ist seit M5 schon Glut) = M6_VENT.
 */
export const M7_ISLAND: B = M6_VENT;
export const M7 = (seed: number, bot: NonNullable<Scenario['m7']> = 'mixed', extra: Partial<Scenario> = {}): Scenario => ({
  wave: 1, seed, m7: bot, builds: M7_ISLAND, manned: 0, aimGust: true, priorityRule: 'active', rebuildInCalm: true,
  repairHeartInCalm: true, kniffPolicy: 'afterHeart', kniffe: { ...M3_KNIFFE }, energy: 1e6, calmRules: true, reserveModel: true, slowGreedy: true, ...extra,
});

/**
 * M9 17.1 (Stufe 4a): „M8-Insel“ = M7-Insel (Belohnungen aus M7 bleiben im Gürtel: alle Sockel belegt). Mission 8 „Aschestrom“ mit
 * Lösen-Bot (free/ignore) und Fahrthebel (driveRule, Standard Fahrt).
 */
export const M8_ISLAND: B = M7_ISLAND;
export const M8 = (seed: number, bot: NonNullable<Scenario['m8']> = 'free', extra: Partial<Scenario> = {}): Scenario => ({
  wave: 1, seed, m8: bot, driveRule: 'fixed:cruise', builds: M8_ISLAND, manned: 0, aimGust: true, priorityRule: 'active', rebuildInCalm: true,
  repairHeart: true, kniffPolicy: 'afterHeart', kniffe: { ...M3_KNIFFE }, energy: 1e6, calmRules: true, reserveModel: true, slowGreedy: true, ...extra,
});

/**
 * M9 17.1 (Stufe 4b): „M9-Insel“ = M8-Insel; „mit Halle“ = Kristall-Schwingenhalle statt des Kristall-Turms auf Sockel 2 (alle Sockel
 * belegt – die Halle kostet einen Turm), „ohne Halle“ = M8-Insel (Turm auf 2). Mission 9 „Kalte Siegel“ mit Siegel-Bot.
 */
export const M9_TOWER: B = M8_ISLAND;
export const M9_HANGAR: B = M8_ISLAND.map((b) => (b.socket === 2 ? { socket: 2, type: 'hangar', variant: 'crystal' } : b));
export const M9 = (seed: number, builds: B = M9_HANGAR, extra: Partial<Scenario> = {}): Scenario => ({
  wave: 1, seed, m9: 'bot', builds, manned: 0, aimGust: true, priorityRule: 'active', rebuildInCalm: true,
  repairHeartInCalm: true, kniffPolicy: 'afterHeart', kniffe: { ...M3_KNIFFE }, energy: 1e6, calmRules: true, reserveModel: true, slowGreedy: true, ...extra,
});

/**
 * M9 17.1 (Stufe 5): „M10-Insel“ = M9-Insel mit Halle und Schlot (Belohnungen aus M9 im Gürtel: alle Sockel belegt). Mission 10
 * „Die kalte Esse“ mit Esse-Bot (gliderPhase2 / turretsOnly).
 */
export const M10_ISLAND: B = M9_HANGAR;
export const M10 = (seed: number, bot: NonNullable<Scenario['m10']> = 'gliderPhase2', extra: Partial<Scenario> = {}): Scenario => ({
  wave: 1, seed, m10: bot, builds: M10_ISLAND, manned: 0, aimGust: true, priorityRule: 'active', rebuildInCalm: true,
  repairHeartInCalm: true, kniffPolicy: 'afterHeart', kniffe: { ...M3_KNIFFE }, energy: 1e6, calmRules: true, reserveModel: true, slowGreedy: true, ...extra,
});
