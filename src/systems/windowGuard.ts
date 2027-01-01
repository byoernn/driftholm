import type { KeyValueStore } from './save';

/**
 * Mehrere Fenster teilen sich einen Spielstand. Das zuletzt geöffnete Fenster speichert. Ein älteres schreibt nichts mehr und lädt
 * neu, sobald man zu ihm zurückkehrt. Ein sichtbares Fenster ohne Fokus wartet, sonst lösten sich zwei Fenster nebeneinander
 * endlos ab. DOM-frei, damit der Ablauf ohne Browser prüfbar ist.
 */
export class WindowGuard implements KeyValueStore {
  /** false: kein Schutz (Testmodus ohne Speichern oder Speicher nimmt nichts an) */
  private active = false;
  private before: string | null = null;
  private wrote = false;
  private gone = false;

  constructor(
    private store: KeyValueStore, private key: string, private id: string, on: boolean,
    private env: { focused(): boolean; reload(): void },
  ) {
    if (!on) return;
    try {
      this.before = store.getItem(key);
      store.setItem(key, id);
      this.active = store.getItem(key) === id;
    } catch { /* ohne Speicher kein Schutz */ }
  }

  /** Ein anderes Fenster hat übernommen. Bleibt bis zum Neuladen so. */
  get lost(): boolean {
    if (this.active && !this.gone) {
      try { const o = this.store.getItem(this.key); this.gone = o !== null && o !== this.id; } catch { /* unverändert */ }
    }
    return this.gone;
  }

  private reloading = false;
  /** Nur aufrufen, wenn jemand in das Fenster zurückkehrt, nie beim Speichern. Sonst könnten sich zwei Fenster gegenseitig neu laden. */
  back(): void {
    if (!this.lost || this.reloading || !this.env.focused()) return;
    this.reloading = true; this.env.reload();
  }

  /** Beim Verlassen: Wer nur geöffnet und nichts gespeichert hat, gibt an das vorige Fenster zurück. */
  release(): void {
    if (!this.active || this.wrote || this.lost) return;
    try { if (this.before === null) this.store.removeItem(this.key); else this.store.setItem(this.key, this.before); } catch { /* egal */ }
  }

  getItem(k: string) { return this.store.getItem(k); }
  /** Wirft wie localStorage, wenn der Stand nicht geschrieben wurde. */
  setItem(k: string, v: string) {
    if (this.lost) throw new Error('Ein anderes Fenster speichert.');
    this.store.setItem(k, v); this.wrote = true;
  }
  removeItem(k: string) { if (!this.lost) this.store.removeItem(k); }
}
