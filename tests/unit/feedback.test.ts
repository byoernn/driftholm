/** M6 12.2 (Stufe 2): Vibration/Rumble – Abstand (R2), Stärken, Aus, Protokoll */
import { describe, it, expect } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { Haptics } from '../../src/systems/feedback';

const V = TUNING.feedback.vibrate;
function make() {
  const vib: number[][] = [], rum: number[][] = [];
  const h = new Haptics((p) => vib.push([...p]), (w, s, ms) => rum.push([w, s, ms]));
  h.touchOn = true;
  return { h, vib, rum };
}

describe('Haptik (R2)', () => {
  it('Bomber-Abschuss ⇒ Protokoll enthält bomberKill; zwei Ereignisse in 0,1 s ⇒ nur eines', () => {
    const { h, vib } = make();
    h.emit('bomberKill', 10);
    h.emit('heartHit', 10.1);
    expect(h.log('vibrate').map((e) => e.pattern)).toEqual(['bomberKill']);
    expect(vib).toEqual([[...V.patterns.bomberKill]]);
    h.emit('heartHit', 10 + V.touchGap);
    expect(h.log('vibrate').length).toBe(2);
  });
  it('Aus ⇒ nichts; Stark verlängert nur die Vibrationsabschnitte', () => {
    const { h, vib } = make();
    h.touchMode = 'off';
    h.emit('buildingLost', 1);
    expect(vib.length).toBe(0);
    h.touchMode = 'strong';
    h.emit('buildingLost', 2);
    const p = V.patterns.buildingLost;
    expect(vib[0]).toEqual([Math.round(p[0] * V.strongMul), p[1], Math.round(p[2] * V.strongMul)]);
  });
  it('ohne Touch-Gerät keine Vibration; Schüsse vibrieren am Handy nie', () => {
    const { h, vib } = make();
    h.emit('shot', 1);
    expect(vib.length).toBe(0);
    h.touchOn = false;
    h.emit('heartHit', 5);
    expect(vib.length).toBe(0);
  });
  it('Rumble: nur bei aktivem Gamepad, skaliert mit der Stärke, Abstand 0,1 s, 0 % ⇒ nichts', () => {
    const { h, rum } = make();
    h.emit('shot', 1);
    expect(rum.length).toBe(0);
    h.padOn = true; h.padScale = 0.5;
    h.emit('heartHit', 1);
    const R = TUNING.feedback.rumble.heartHit;
    expect(rum[0][0]).toBeCloseTo(R[0] * 0.5, 9);
    expect(rum[0][1]).toBeCloseTo(R[1] * 0.5, 9);
    h.emit('shot', 1.05);
    expect(rum.length).toBe(1);
    // Review R5: ein Schuss ersetzt nie ein laufendes wichtigeres Rumble (Herzstein-Treffer R[2] ms)
    h.emit('shot', 1 + V.padGap);
    expect(rum.length).toBe(1);
    h.emit('shot', 1 + R[2] / 1000);
    expect(rum.length).toBe(2);
    h.padScale = 0;
    h.emit('shot', 5);
    expect(rum.length).toBe(2);
  });
  it('Review R5: Schuss-Rumble hat einen eigenen Abstand und verdrängt keine Ereignisse; nie über ein laufendes wichtigeres', () => {
    const { h } = make();
    h.padOn = true; h.padScale = 1;
    h.emit('shot', 1);
    h.emit('bomberKill', 1.05);
    expect(h.log('rumble').map((e) => e.pattern)).toEqual(['shot', 'bomberKill']);
    // Dauerfeuer alle 0,11 s: Schüsse während des Abschuss-Rumbles entfallen, der Herzstein-Treffer kommt durch
    const R = TUNING.feedback.rumble.bomberKill;
    h.emit('shot', 1.1); h.emit('heartHit', 1.05 + V.padGap);
    expect(h.log('rumble').map((e) => e.pattern)).toEqual(['shot', 'bomberKill', 'heartHit']);
    // Ereignisse untereinander: weiterhin höchstens eins je padGap (12.2)
    h.emit('built', 1.05 + V.padGap + 0.02);
    expect(h.log('rumble').length).toBe(3);
    expect(R[2]).toBeGreaterThan(0);
  });
  it('Ringpuffer begrenzt das Protokoll', () => {
    const { h } = make();
    for (let i = 0; i < V.logSize + 10; i++) h.emit('built', i);
    expect(h.log('vibrate').length).toBe(V.logSize);
    expect(h.vibrateCount).toBe(V.logSize + 10);
  });
});
