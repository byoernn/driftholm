/** Review R1 (M6 10.4): Bildratenbegrenzung auf Bildschirmen mit 60/90/120/144 Hz – Zeitpunkt aufsummiert statt eingerastet */
import { describe, it, expect } from 'vitest';
import { FrameCap } from '../../src/systems/graphics';

/** gezeichnete Bilder je Sekunde über secs s bei hz Bildwiederholrate (vsync-Zeitstempel, optional mit Zittern) */
function fps(hz: number, cap: number, secs = 10, jitter = 0): number {
  const c = new FrameCap();
  let n = 0, seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  const frames = Math.round(hz * secs);
  for (let i = 0; i < frames; i++) if (c.shouldDraw((i * 1000) / hz + rnd() * jitter, cap)) n++;
  return n / secs;
}

describe('FrameCap (Review R1)', () => {
  it.each([60, 90, 120, 144])('Begrenzung 60 bei %i Hz ⇒ ≈ 60 FPS (nicht 45)', (hz) => {
    expect(fps(hz, 60)).toBeGreaterThan(59);
    expect(fps(hz, 60)).toBeLessThanOrEqual(60.5);
  });
  it.each([60, 90, 120, 144])('Begrenzung 30 bei %i Hz ⇒ ≈ 30 FPS', (hz) => {
    expect(fps(hz, 30)).toBeGreaterThan(29.5);
    expect(fps(hz, 30)).toBeLessThanOrEqual(30.5);
  });
  it('mit Zittern der Zeitstempel (±1 ms) bleibt es bei ≈ 60 FPS (90 Hz und 60 Hz)', () => {
    expect(fps(90, 60, 10, 2)).toBeGreaterThan(58.5);
    expect(fps(60, 60, 10, 2)).toBeGreaterThan(58.5);
  });
  it('ohne Begrenzung jedes Bild; langsamer Bildschirm (50 Hz) ⇒ jedes Bild; nach einer Pause kein Nachholen', () => {
    expect(fps(144, 0)).toBeCloseTo(144, 0);
    expect(fps(50, 60)).toBeCloseTo(50, 0);
    const c = new FrameCap();
    expect(c.shouldDraw(0, 60)).toBe(true);
    // eine Sekunde ohne Bild (Ruckler): danach höchstens ein Bild Vorsprung, kein Nachholen der verpassten 60
    let n = 0;
    for (let i = 0; i < 90; i++) if (c.shouldDraw(1000 + (i * 1000) / 90, 60)) n++;
    expect(n).toBeLessThanOrEqual(61);
  });
});
