import type { Scenario } from './harness';

/** M4 Messplan-Szenarien (Spezifikation M4-ausbau.md 11.2) – geteilt von tests/sim/m4.test.ts und tests/unit/m4balance.test.ts */
type B = NonNullable<Scenario['builds']>;
/**
 * „Standard-Insel M2“: Sockel 0/1/2 Turm (Kristall; 0/1 stehen schon), 3 Glut-Pylon, 4 Kristall-Generator, 5 Glut-Generator,
 * 6 Kristall-Windrad, 7 Hagelturm (Kristall).
 */
export const STANDARD: B = [
  { socket: 2, type: 'turret', variant: 'crystal' },
  { socket: 3, type: 'pylon', variant: 'glut' },
  { socket: 4, type: 'generator', variant: 'crystal' }, { socket: 5, type: 'generator', variant: 'glut' },
  { socket: 6, type: 'windmill', variant: 'crystal' },
  { socket: 7, type: 'hailTower', variant: 'crystal' },
];
/** Kniffe aus Mission 1 (Wellen 1, 3, 4) beim Start der Sturmkante ausgebaut */
export const M1_KNIFFE = { beltSlot: 1, reserve: 1, stack: 1 } as const;

/** S2: Mission 2 passiv – nur Start-Türme, keine Reparatur */
export const S2 = (seed: number): Scenario => ({ mission: 'm2', wave: 6, seed, campaign: true, realCalm: true });
/**
 * S3: Mission 2 aktiv, Standard-Insel, Kampagne W1–6. Aktiver Spieler (Nachmessung 11.3): Vorrang-Regel 'active' (Schild vor bei
 * Bomber ≤ 60 m oder Speicher ≥ 40 %, sonst Abwehr vor), Herz-Reparatur und Wiederaufbau zerstörter Kristall-Gebäude in jeder
 * Ruhe, Kniffe nach der Herz-Reparatur (Erzeuger-Kniffe eingeschlossen).
 */
export const S3 = (seed: number): Scenario => ({
  mission: 'm2', wave: 6, seed, campaign: true, realCalm: true, builds: STANDARD, manned: 0, priorityRule: 'active',
  repairHeartInCalm: true, rebuildInCalm: true, kniffPolicy: 'afterHeart', kniffe: { ...M1_KNIFFE },
});
/** S3-Varianten ohne situatives Umschalten: Vorrang fest „Abwehr“ (Standard) bzw. fest „Schild“ */
export const S3_ABWEHR = (seed: number): Scenario => ({ ...S3(seed), priorityRule: undefined });
export const S3_SCHILD = (seed: number): Scenario => ({ ...S3(seed), priorityRule: undefined, priority: 'shield' });
/** S3 mit der M3.1-Regel bomber60 und ohne Wiederaufbau (Messung vor der Nachmessung) */
export const S3_ALT = (seed: number): Scenario => ({ ...S3(seed), priorityRule: 'bomber60', rebuildInCalm: false });
/** S4: wie S3, Sockel 7 = 4. Turm statt Hagelturm */
export const S4 = (seed: number): Scenario => ({ ...S3(seed), builds: STANDARD.map((b) => (b.socket === 7 ? { socket: 7, type: 'turret', variant: 'crystal' } : b)) });
/**
 * S4b (Nachmessung): Schwärmer isoliert – Mission 2 Welle 1 (nur Schwärmer) als Einzelwelle, Start-Türme 0/1 auf Automatik,
 * Sockel 7 Hagelturm bzw. Turm, 300 E
 */
export const S4B = (seed: number, type: 'hailTower' | 'turret'): Scenario => ({ mission: 'm2', wave: 1, seed, energy: 300, builds: [{ socket: 7, type, variant: 'crystal' }] });
/** S5: wie S3, Erzeuger-Kniffe nie ausgebaut */
export const S5 = (seed: number): Scenario => ({ ...S3(seed), kniffNever: ['windmill', 'generator'] });
/** S6: Hagel isoliert – M1 Welle 3 (2 Bomber), Türme Automatik aus, Hagelturm auf Sockel 2 bzw. 7 (oder keiner), volle Energie */
export const S6 = (seed: number, socket: 2 | 7 | null): Scenario => ({
  wave: 3, seed, autoOff: [0, 1], infiniteEnergy: true, maxTime: 200,
  builds: socket === null ? [] : [{ socket, type: 'hailTower', variant: 'crystal' }],
});
/** S7: M1 Welle 5 passiv (Automatik) + Kuppel über dem Herz, mit/ohne Hagelturm, volle Energie */
export const S7 = (seed: number, hail: boolean): Scenario => ({
  wave: 5, seed, infiniteEnergy: true,
  builds: [{ socket: 3, type: 'pylon', variant: 'crystal' }, { socket: 4, type: 'generator', variant: 'crystal' }, ...(hail ? [{ socket: 7, type: 'hailTower' as const, variant: 'crystal' as const }] : [])],
});
/** S8: Zeitlupe – S3 mit Reserve-Modell und slowGreedy, a) ohne Reserve-Kniffe, b) reserve 2 + regen 1 */
export const S8 = (seed: number, b: boolean): Scenario => ({
  ...S3(seed), reserveModel: true, slowGreedy: true, kniffPolicy: 'none',
  kniffe: b ? { ...M1_KNIFFE, reserve: 2, regen: 1 } : { beltSlot: 1, stack: 1 },
});
