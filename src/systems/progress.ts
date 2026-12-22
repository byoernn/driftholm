import { TUNING, type KniffId } from '../config/tuning';

/**
 * M4 2 – Kniffe (Wissen, kein Gegenstand) und der Werkbank-Auftrag. Rein logisch, DOM-frei.
 * Lernen gibt eine ausbaubare Stufe (learned ≤ levels), Ausbau setzt done += 1 (≤ learned). Daraus abgeleitet (einzige Quelle):
 * Gürtel-Plätze und Stapellimit, Zeitreserve-Kapazität und Aufladen, Erzeuger-Faktoren. Die Energie des Auftrags zieht BaseSim
 * im Kreis Wartung (wie ein Bau); im Kampf ruht er (held).
 */
export const KNIFF_IDS: readonly KniffId[] = ['beltSlot', 'stack', 'reserve', 'regen', 'windmill', 'generator', 'sail'];

export function isKniffId(v: unknown): v is KniffId {
  return typeof v === 'string' && (KNIFF_IDS as readonly string[]).includes(v);
}

export interface KniffJob { id: KniffId; level: number; progress: number; drawn: number; held: boolean }

const zero = (): Record<KniffId, number> => ({ beltSlot: 0, stack: 0, reserve: 0, regen: 0, windmill: 0, generator: 0, sail: 0 });

export type StartRefusal = 'none' | 'busy' | 'nothing' | 'combat';

export function kniffName(id: KniffId): string { return TUNING.progress.kniffe[id].name; }
export function kniffLevels(id: KniffId): number { return TUNING.progress.kniffe[id].levels; }
/** Kosten bzw. Dauer der Stufe `level` (1-basiert). */
export function kniffCost(id: KniffId, level: number): number {
  const c = TUNING.progress.kniffe[id].cost;
  return c[Math.max(0, Math.min(c.length - 1, level - 1))];
}
export function kniffTime(id: KniffId, level: number): number {
  const t = TUNING.progress.kniffe[id].time;
  return t[Math.max(0, Math.min(t.length - 1, level - 1))];
}

/** Zahl im deutschen Format, höchstens 3 Nachkommastellen (1.25 → „1,25“, 0.1 → „0,1“). */
export function deNum(n: number): string { return String(Math.round(n * 1000) / 1000).replace('.', ','); }

export class Progress {
  learned = zero();
  done = zero();
  job: KniffJob | null = null;
  /** gefundene Fund-Kniffe (IDs aus progress.finds) */
  found: string[] = [];

  reset() {
    this.learned = zero();
    this.done = zero();
    this.job = null;
    this.found = [];
  }

  /** Eine (bzw. n) Stufe(n) lernen, höchstens bis `levels`. Gibt die tatsächlich gelernten Stufen zurück. */
  learn(id: KniffId, n = 1): number {
    const before = this.learned[id];
    this.learned[id] = Math.min(kniffLevels(id), before + Math.max(0, Math.floor(n)));
    return this.learned[id] - before;
  }

  /** Debug completeKniff: n Stufen sofort ausbauen (lernt fehlende Stufen mit, ohne Energie). Bricht einen Auftrag desselben Kniffs ab. */
  complete(id: KniffId, n = 1): number {
    const target = Math.min(kniffLevels(id), this.done[id] + Math.max(0, Math.floor(n)));
    const got = target - this.done[id];
    if (this.learned[id] < target) this.learned[id] = target;
    this.done[id] = target;
    if (this.job && this.job.id === id && this.job.level <= this.done[id]) this.job = null;
    return got;
  }

  /** Noch ausbaubare Stufen eines Kniffs (learned − done). */
  open(id: KniffId): number { return this.learned[id] - this.done[id]; }

  /** Hat der Kniff eine ausbaubare Stufe, die nicht schon der laufende Auftrag ist? */
  private isReady(id: KniffId): boolean { return this.open(id) > 0 && !(this.job && this.job.id === id && this.open(id) <= 1); }

  /** Kniffe mit ausbaubarer Stufe (Zeilen der Werkbank), ohne den laufenden Auftrag. Legt ein Array an – nur beim Zeilenbau. */
  readyIds(): KniffId[] { return KNIFF_IDS.filter((id) => this.isReady(id)); }

  /** Bitmaske der lernbaren Kniffe (Bit i = KNIFF_IDS[i]) – ohne Allokation, für Änderungsprüfungen je Bild (Review R4). */
  readyMask(): number {
    let m = 0;
    for (let i = 0; i < KNIFF_IDS.length; i++) if (this.isReady(KNIFF_IDS[i])) m |= 1 << i;
    return m;
  }

  /** Anzahl lernbarer Kniffe (für Hinweis/Debug) – ohne Allokation. */
  get ready(): number {
    let n = 0;
    for (let i = 0; i < KNIFF_IDS.length; i++) if (this.isReady(KNIFF_IDS[i])) n++;
    return n;
  }

  /** Ausgebaute bzw. insgesamt mögliche Stufen (Infokopf „ausgebaut 4/10“). */
  get doneTotal(): number { return KNIFF_IDS.reduce((a, id) => a + this.done[id], 0); }
  get levelsTotal(): number { return KNIFF_IDS.reduce((a, id) => a + kniffLevels(id), 0); }

  /** `combat` = Kampf oder verloren (BaseSim.startKniff) – dann ruht die Werkbank. */
  startRefusal(id: KniffId, combat: boolean): StartRefusal {
    if (combat && TUNING.progress.holdInCombat) return 'combat';
    if (this.job) return 'busy';
    if (this.open(id) <= 0) return 'nothing';
    return 'none';
  }

  /** Auftrag beginnen (Energie sperrt nie – Start geht auch bei 0 E). */
  start(id: KniffId, combat = false): boolean {
    if (this.startRefusal(id, combat) !== 'none') return false;
    this.job = { id, level: this.done[id] + 1, progress: 0, drawn: 0, held: false };
    return true;
  }

  /** Auftrag abbrechen: Rückgabe = Anteil der gezogenen Energie (cancelRefund); Kniff bleibt gelernt. */
  cancel(): number {
    const j = this.job;
    if (!j) return 0;
    this.job = null;
    return j.drawn * TUNING.progress.cancelRefund;
  }

  /** Auftrag fertig: Stufe ausgebaut. */
  finishJob(): KniffJob | null {
    const j = this.job;
    if (!j) return null;
    this.job = null;
    this.done[j.id] = Math.min(this.learned[j.id], Math.max(this.done[j.id], j.level));
    return j;
  }

  // ---------- abgeleitete Werte (2.2) ----------
  get beltSlots(): number { return TUNING.belt.slotsStart + this.done.beltSlot; }
  get stackLimit(): number { const s = TUNING.belt.stackSteps; return s[Math.min(s.length - 1, this.done.stack)]; }
  get reserveMax(): number {
    const R = TUNING.time.reserve;
    return Math.min(R.maxCap, R.max + TUNING.progress.kniffe.reserve.perLevel * this.done.reserve);
  }
  get reserveRegen(): number {
    const R = TUNING.time.reserve;
    // auf 1/1000 gerundet (0,2 + 0,1 ergibt sonst 0,30000000000000004)
    return Math.min(R.regenCap, Math.round((R.regenPerSec + TUNING.progress.kniffe.regen.perLevel * this.done.regen) * 1000) / 1000);
  }
  /** Windrad-Faktor (exakt 1 ohne Ausbau – Regression bitgleich) */
  get windmillMul(): number { return this.done.windmill > 0 ? 1 + (TUNING.progress.kniffe.windmill.mul - 1) * this.done.windmill : 1; }
  get generatorIncome(): number { return TUNING.progress.kniffe.generator.income * this.done.generator; }
  /** M5 5.4: Antriebs-Bedarf × (1 − rateCut · Stufen); exakt 1 ohne Ausbau */
  get sailMul(): number { return this.done.sail > 0 ? 1 - TUNING.progress.kniffe.sail.rateCut * this.done.sail : 1; }
  get generatorCapacity(): number { return TUNING.progress.kniffe.generator.capacity * this.done.generator; }

  /** Wirkung einer Stufe als kurzer Text (Werkbank-Zeile) – Werte aus TUNING (Review R3). */
  effectText(id: KniffId, level = this.done[id] + 1): string {
    const K = TUNING.progress.kniffe;
    switch (id) {
      case 'beltSlot': return '+1 Gürtelplatz';
      // QA F7b: Wirkung der Stufe `level` (bei laufendem Auftrag Stufe 1 zeigt die Zeile Stufe 2: „Stapel bis 9“)
      case 'stack': return `Stapel bis ${TUNING.belt.stackSteps[Math.min(TUNING.belt.stackSteps.length - 1, level)]}`;
      case 'reserve': return `Zeitreserve +${deNum(K.reserve.perLevel)} s`;
      case 'regen': return `Aufladen +${deNum(K.regen.perLevel)} s/s`;
      case 'windmill': return `Windräder × ${deNum(K.windmill.mul)}`;
      case 'generator': return `Generatoren +${deNum(K.generator.income)} E/s`;
      case 'sail': return `Antrieb × ${deNum(1 - K.sail.rateCut * level)}`;
    }
  }

  /** Ergebnis nach dem Ausbau (Toast „Ausbau fertig: Gürtelöse – 6 Plätze“) – Werte aus TUNING bzw. abgeleitet (Review R3). */
  resultText(id: KniffId): string {
    switch (id) {
      case 'beltSlot': return `${this.beltSlots} Plätze`;
      case 'stack': return `Stapel bis ${this.stackLimit}`;
      case 'reserve': return `Zeitreserve ${deNum(this.reserveMax)} s`;
      case 'regen': return `Aufladen ${deNum(this.reserveRegen)} s/s`;
      case 'windmill': return `Windräder × ${deNum(this.windmillMul)}`;
      case 'generator': return `Generatoren +${deNum(this.generatorIncome)} E/s, +${deNum(this.generatorCapacity)} Speicher`;
      case 'sail': return `Antrieb × ${deNum(this.sailMul)}`;
    }
  }

  snapshot() {
    const j = this.job;
    return {
      learned: { ...this.learned }, done: { ...this.done },
      job: j ? { id: j.id, level: j.level, progress: j.progress, drawn: j.drawn, held: j.held } : null,
      found: [...this.found], ready: this.ready,
    };
  }

  /** Gespeicherten Stand übernehmen (gehärtet, Spezifikation 12). */
  load(raw: unknown) {
    this.reset();
    if (!raw || typeof raw !== 'object') return;
    const r = raw as { learned?: unknown; done?: unknown; job?: unknown; found?: unknown };
    const num = (o: unknown, id: KniffId) => {
      const v = o && typeof o === 'object' ? (o as Record<string, unknown>)[id] : undefined;
      return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
    };
    for (const id of KNIFF_IDS) {
      this.learned[id] = Math.min(kniffLevels(id), num(r.learned, id));
      this.done[id] = Math.min(this.learned[id], num(r.done, id));
    }
    const j = r.job as { id?: unknown; level?: unknown; progress?: unknown; drawn?: unknown; held?: unknown } | null;
    if (j && typeof j === 'object' && isKniffId(j.id) && this.open(j.id) > 0 && j.level === this.done[j.id] + 1) {
      const cost = kniffCost(j.id, j.level);
      const drawn = typeof j.drawn === 'number' && Number.isFinite(j.drawn) ? Math.max(0, Math.min(cost, j.drawn)) : 0;
      this.job = { id: j.id, level: j.level, progress: Math.min(1, drawn / cost), drawn, held: j.held === true };
    }
    if (Array.isArray(r.found)) {
      const ids = TUNING.progress.finds.map((f) => f.id);
      for (const f of r.found) if (typeof f === 'string' && ids.includes(f) && !this.found.includes(f)) this.found.push(f);
    }
  }
}

/**
 * QA F6: Ein Fund ist ein dauerhafter Erkundungsfund. In einem gespeicherten Teilstand (Kampf-Checkpoint, Missions-Startstand)
 * den Fund `findId` nachtragen: `found` + eine gelernte Stufe von `kniff` (höchstens `levels`). Alles andere (Insel, Energie,
 * Welle, Auftrag) bleibt unverändert. Ohne Wirkung, wenn der Stand fehlt, keinen Fortschritt trägt oder den Fund schon hat.
 */
export function recordFindIn(raw: Record<string, unknown> | null, findId: string, kniff: KniffId): void {
  const p = raw?.progress as { learned?: Record<string, unknown>; found?: unknown } | undefined;
  if (!p || typeof p !== 'object') return;
  const found = Array.isArray(p.found) ? p.found : (p.found = []) as unknown[];
  if (found.includes(findId)) return;
  found.push(findId);
  const learned = p.learned && typeof p.learned === 'object' ? p.learned : (p.learned = {});
  const v = learned[kniff];
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
  learned[kniff] = Math.min(kniffLevels(kniff), n + 1);
}
