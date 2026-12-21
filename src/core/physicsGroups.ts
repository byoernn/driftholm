/**
 * Rapier-Kollisionsgruppen (Bitmaske: obere 16 Bit Mitgliedschaft, untere 16 Bit Filter).
 * Der Felskegel unter den Inseln ist nur für den Gleiter fest (M3 6.4); die Figur und ihre Kamera ignorieren ihn,
 * damit das Laufen und Herunterfallen wie in M1/M2 bleibt.
 */
const groups = (member: number, filter: number) => ((member & 0xffff) << 16) | (filter & 0xffff);
/** Felskegel: Mitglied von Bit 1, reagiert nur auf Bit 1 */
export const ROCK_GROUPS = groups(0x0002, 0x0002);
/** Abfragen der Figur (Charakter-Controller, Kamera zu Fuß): alles außer dem Felskegel */
export const FOOT_QUERY_GROUPS = groups(0x0001, 0xfffd);
