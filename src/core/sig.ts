/**
 * Änderungsprüfung ohne Allokation (Review R4): statt `${a}|${b}|…`-Zeichenketten je Bild werden die Werte einzeln mit dem
 * letzten Stand verglichen. Gebrauch: `if (sig.begin().add(a).add(b).end()) neu bauen`.
 */
export type SigValue = number | string | boolean | undefined | null;

export class Sig {
  private vals: SigValue[] = [];
  private i = 0;
  private changed = false;

  begin(): this { this.i = 0; this.changed = false; return this; }

  add(v: SigValue): this {
    if (this.i >= this.vals.length || this.vals[this.i] !== v) { this.vals[this.i] = v; this.changed = true; }
    this.i++;
    return this;
  }

  /** true, wenn sich seit dem letzten Durchlauf etwas geändert hat (erster Durchlauf: immer). */
  end(): boolean {
    if (this.vals.length !== this.i) { this.vals.length = this.i; this.changed = true; }
    return this.changed;
  }
}
