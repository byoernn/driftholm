import { describe, expect, it } from 'vitest';
import { WindowGuard } from '../../src/systems/windowGuard';

const mem = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; };
const open = (s: ReturnType<typeof mem>, id: string, on = true) => {
  const e = { focus: true, reloads: 0 };
  return { e, g: new WindowGuard(s, 'w', id, on, { focused: () => e.focus, reload: () => { e.reloads++; } }) };
};

describe('Zwei Fenster, ein Spielstand', () => {
  it('das ältere Fenster überschreibt nichts und lädt einmal neu', () => {
    const s = mem(), a = open(s, 'a'); a.g.setItem('k', 'alt');
    const b = open(s, 'b'); b.g.setItem('k', 'neu');
    expect(() => a.g.setItem('k', 'alt2')).toThrow(); expect(a.e.reloads).toBe(0); a.g.back(); a.g.back(); b.g.back();
    expect(s.m.get('k')).toBe('neu'); expect([a.e.reloads, b.e.reloads]).toEqual([1, 0]);
  });
  it('nebeneinander: ohne Fokus wartet das ältere Fenster, mit Fokus lädt es', () => {
    const s = mem(), a = open(s, 'a'); a.e.focus = false; const b = open(s, 'b');
    for (let i = 0; i < 5; i++) { expect(() => a.g.setItem('k', 'a')).toThrow(); a.g.back(); b.g.setItem('k', 'b'); }
    expect([a.e.reloads, b.e.reloads]).toEqual([0, 0]); a.e.focus = true; a.g.back(); expect(a.e.reloads).toBe(1);
  });
  it('wer nur öffnet und schließt, gibt das Speichern zurück', () => {
    const s = mem(), a = open(s, 'a'), b = open(s, 'b'); b.g.release(); expect(a.g.lost).toBe(false); a.g.setItem('k', '1');
    const c = open(s, 'c'); c.g.setItem('k', '2'); c.g.release(); expect(a.g.lost).toBe(true);
  });
  it('nimmt der Speicher nichts an, lädt das Fenster nicht endlos neu', () => {
    const s = mem(); s.m.set('w', 'x'); const set = s.setItem; s.setItem = () => { throw new Error('voll'); };
    const a = open(s, 'a'); a.g.back(); expect(a.e.reloads).toBe(0); s.setItem = set; a.g.setItem('k', '1'); expect(s.m.get('k')).toBe('1');
  });
  it('ausgeschaltet reicht er alles durch und meldet sich nicht an', () => {
    const s = mem(), a = open(s, 'a', false); a.g.setItem('k', '1'); expect(s.m.has('w')).toBe(false); expect(a.g.getItem('k')).toBe('1');
  });
});
