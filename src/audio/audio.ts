import { TUNING } from '../config/tuning';

/**
 * Prozeduraler Sound mit WebAudio (keine Audiodateien): Wind, Schüsse, Treffer, Jetpack (M1) und
 * Bau-/UI-Klänge (M2, hölzern und warm). Effekt-Bus mit Tiefpass und Tonhöhenfaktor für die Zeitlupe (Spezifikation 6.5),
 * UI-Bus unverändert. Wind-Ambiente separat (Zeitlupe −3 dB, keine Tonhöhenänderung).
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private fx!: GainNode;
  private fxFilter!: BiquadFilterNode;
  private ui!: GainNode;
  private noise!: AudioBuffer;
  private jetGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private humGain: GainNode | null = null;
  /** Tonhöhenfaktor neu ausgelöster Effekt-Sounds (Zeitlupe 0,8) */
  private pitch = 1;
  private slow = false;
  private fast = false;
  private windLevel = 0.7;
  /** Zielwert des Effekt-Tiefpasses (Hz) – auch ohne AudioContext abfragbar (Tests) */
  fxLowpass = 22050;
  private lastBySource = new Map<string, number>();

  /** Muss nach einer Nutzerinteraktion aufgerufen werden. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.6;
    this.master.connect(ctx.destination);
    this.fxFilter = ctx.createBiquadFilter();
    this.fxFilter.type = 'lowpass';
    this.fxFilter.frequency.value = this.fxLowpass;
    this.fxFilter.Q.value = 0.5;
    this.fx = ctx.createGain();
    this.fx.connect(this.fxFilter).connect(this.master);
    this.ui = ctx.createGain();
    this.ui.gain.value = 0.8;
    this.ui.connect(this.master);
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // Wind: gefiltertes Rauschen, langsam modulierter Filter (lebt, statt zu loopen)
    const src = this.loopNoise();
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.6;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 260;
    lfo.connect(lfoGain).connect(bp.frequency); lfo.start();
    this.windFilter = bp;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0.16;
    src.connect(bp).connect(this.windGain).connect(this.master);

    // Jetpack: tiefes Rauschen, per Gain an/aus
    const jsrc = this.loopNoise();
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
    this.jetGain = ctx.createGain(); this.jetGain.gain.value = 0;
    jsrc.connect(lp).connect(this.jetGain).connect(this.fx);

    // Generator-Summen: tiefer Sinus + Oberton, Lautstärke nach Nähe
    const hum = ctx.createOscillator(); hum.type = 'sine'; hum.frequency.value = 58;
    const hum2 = ctx.createOscillator(); hum2.type = 'triangle'; hum2.frequency.value = 116.5;
    const h2g = ctx.createGain(); h2g.gain.value = 0.25;
    this.humGain = ctx.createGain(); this.humGain.gain.value = 0;
    hum.connect(this.humGain); hum2.connect(h2g).connect(this.humGain);
    this.humGain.connect(this.fx);
    hum.start(); hum2.start();
    this.applyTime(0);
  }

  private loopNoise() {
    const s = this.ctx!.createBufferSource();
    s.buffer = this.noise; s.loop = true; s.start();
    return s;
  }

  /** Zeitstufe für den Klang: Zeitlupe → Tiefpass 2200 Hz (Rampe 0,12 s), Tonhöhe 0,8, Wind −3 dB. */
  setTimeStep(step: 'slow' | 'normal' | 'fast') {
    const slow = step === 'slow', fast = step === 'fast';
    if (slow === this.slow && fast === this.fast) return;
    this.slow = slow; this.fast = fast;
    this.pitch = slow ? TUNING.time.slowPitch : 1;
    this.fxLowpass = slow ? TUNING.time.slowLowpassHz : 22050;
    this.applyTime(TUNING.time.rampTime);
  }

  private applyTime(ramp: number) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    this.fxFilter.frequency.cancelScheduledValues(t);
    this.fxFilter.frequency.setTargetAtTime(this.fxLowpass, t, Math.max(0.001, ramp / 3));
    this.setWind(this.windLevel);
  }

  /** Schnell: gleichartige Effekt-Sounds je Quelle höchstens alle fastSoundMinInterval s (Echtzeit). */
  private gate(source: string): boolean {
    if (!this.fast) return true;
    const now = performance.now() / 1000;
    const last = this.lastBySource.get(source) ?? -Infinity;
    if (now - last < TUNING.time.fastSoundMinInterval) return false;
    this.lastBySource.set(source, now);
    return true;
  }

  setJetpack(on: boolean) {
    if (!this.ctx || !this.jetGain) return;
    this.jetGain.gain.setTargetAtTime(on ? 0.35 : 0, this.ctx.currentTime, 0.06);
  }

  /** Wind-Ambiente folgt wind(t) (0,4 … 1,0): lauter und heller. */
  setWind(wind: number) {
    this.windLevel = wind;
    if (!this.ctx || !this.windGain) return;
    const A = TUNING.audio, W = TUNING.wind;
    const k = Math.max(0, Math.min(1, (wind - W.min) / (W.max - W.min)));
    let g = A.windGainMin + (A.windGainMax - A.windGainMin) * k;
    if (this.slow) g *= Math.pow(10, A.slowWindDb / 20);
    this.windGain.gain.setTargetAtTime(g, this.ctx.currentTime, 0.5);
    this.windFilter?.frequency.setTargetAtTime(360 + 200 * k, this.ctx.currentTime, 0.8);
  }

  /** Generator-Summen 0..1 (Nähe). */
  setHum(level: number) {
    if (!this.ctx || !this.humGain) return;
    this.humGain.gain.setTargetAtTime(0.05 * level, this.ctx.currentTime, 0.3);
  }

  // ---------- Bausteine ----------

  private noiseBurst(bus: AudioNode, t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, q: number, gain: number) {
    const ctx = this.ctx!;
    const n = ctx.createBufferSource(); n.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    n.connect(f).connect(g).connect(bus); n.start(t, Math.random()); n.stop(t + dur + 0.02);
  }

  private tone(bus: AudioNode, t: number, type: OscillatorType, f0: number, f1: number, dur: number, gain: number, attack = 0.002) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.02);
  }

  /** Räumliche Lautstärke (linear bis 0 bei range) und Stereo-Position → Ziel-Knoten. */
  private spatial(dist: number, pan: number, range: number): AudioNode | null {
    if (dist > range) return null;
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const k = 1 - dist / range;
    g.gain.value = 0.15 + 0.85 * k * k;
    const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p).connect(this.fx);
    setTimeout(() => { g.disconnect(); p.disconnect(); }, 1500);
    return g;
  }

  // ---------- M1 ----------

  shot() {
    const ctx = this.ctx; if (!ctx || !this.gate('shot')) return;
    const t = ctx.currentTime;
    const pitch = (0.85 + Math.random() * 0.3) * this.pitch; // Variation gegen Monotonie
    const n = ctx.createBufferSource(); n.buffer = this.noise; n.playbackRate.value = pitch;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(3200 * pitch, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.15);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    n.connect(f).connect(g).connect(this.fx); n.start(t, Math.random()); n.stop(t + 0.2);
    this.tone(this.fx, t, 'sine', 140 * pitch, 45, 0.14, 0.6);
  }

  hit() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime, p = this.pitch;
    this.tone(this.fx, t, 'triangle', 520 * p, 880 * p, 0.35, 0.25);
    this.noiseBurst(this.fx, t, 0.5, 'lowpass', 900 * p, 400, 0.7, 0.5);
  }

  click() {
    const ctx = this.ctx; if (!ctx) return;
    this.tone(this.ui, ctx.currentTime, 'square', 220, 220, 0.06, 0.08);
  }

  // ---------- M2: Bau ----------

  /** Hammerschlag: Rausch-Burst Bandpass 900–1400 Hz + Sinus-„Tock“ 180 Hz, 60 ms, Tonhöhe ± 12 %. Räumlich. */
  hammer(source: number, dist: number, pan: number) {
    const ctx = this.ctx; if (!ctx || !this.gate('hammer' + source)) return;
    const bus = this.spatial(dist, pan, TUNING.audio.hammerRange); if (!bus) return;
    const t = ctx.currentTime;
    const v = (1 + (Math.random() * 2 - 1) * 0.12) * this.pitch;
    const bp = 900 + Math.random() * 500;
    this.noiseBurst(bus, t, 0.06, 'bandpass', bp * v, bp * v * 0.8, 3, 0.55);
    this.tone(bus, t, 'sine', 180 * v, 150 * v, 0.07, 0.5);
  }

  /** Bau fertig: kleine Glocke, 3 Sinus 1 : 2,76 : 5,4, leise, 1,2 s. */
  bell() {
    const ctx = this.ctx; if (!ctx || !this.gate('bell')) return;
    const t = ctx.currentTime, f = TUNING.audio.bellHz * this.pitch, d = TUNING.audio.bellDecay;
    this.tone(this.fx, t, 'sine', f, f, d, 0.16, 0.004);
    this.tone(this.fx, t, 'sine', f * 2.76, f * 2.76, d * 0.6, 0.06, 0.004);
    this.tone(this.fx, t, 'sine', f * 5.4, f * 5.4, d * 0.35, 0.03, 0.004);
  }

  /** Abriss: Holzknacken + 3–5 fallende Bretter-Tocks. */
  demolish(dist: number, pan: number) {
    const ctx = this.ctx; if (!ctx || !this.gate('demolish')) return;
    const bus = this.spatial(dist, pan, TUNING.audio.hammerRange * 1.5); if (!bus) return;
    const t = ctx.currentTime, p = this.pitch;
    this.noiseBurst(bus, t, 0.25, 'highpass', 4000 * p, 300, 0.9, 0.5);
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const tt = t + 0.18 + i * (0.12 + Math.random() * 0.1);
      this.tone(bus, tt, 'sine', (240 - i * 25) * p * (0.9 + Math.random() * 0.2), 120 * p, 0.09, 0.35);
      this.noiseBurst(bus, tt, 0.05, 'bandpass', 1100 * p, 800, 2, 0.25);
    }
  }

  /** Zerstörung: wie Abriss, lauter. */
  destroyed(dist: number, pan: number) { this.demolish(dist * 0.6, pan); }

  /** Reparatur läuft: leises Feilen. */
  file(source: number, dist: number, pan: number) {
    const ctx = this.ctx; if (!ctx || !this.gate('file' + source)) return;
    const bus = this.spatial(dist, pan, TUNING.audio.hammerRange); if (!bus) return;
    this.noiseBurst(bus, ctx.currentTime, 0.18, 'bandpass', 3500 * this.pitch, 2500 * this.pitch, 4, 0.18);
  }

  /** Windrad knarzt (Holz). */
  creak(dist: number, pan: number) {
    const ctx = this.ctx; if (!ctx || !this.gate('creak')) return;
    const bus = this.spatial(dist, pan, TUNING.audio.creakRange); if (!bus) return;
    const t = ctx.currentTime, p = this.pitch * (0.9 + Math.random() * 0.2);
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(95 * p, t); o.frequency.linearRampToValueAtTime(70 * p, t + 0.35);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 600 * p; f.Q.value = 6;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.4);
    o.connect(f).connect(g).connect(bus); o.start(t); o.stop(t + 0.42);
  }

  /** Relikt gefunden: Kristall = Glasglöckchen (zwei hohe, leicht verstimmte Sinus); Glut = Knistern + warmer Ton. */
  relic(glut: boolean) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime, p = this.pitch;
    if (!glut) {
      this.tone(this.fx, t, 'sine', 2093 * p, 2093 * p, 0.9, 0.12, 0.003);
      this.tone(this.fx, t + 0.01, 'sine', 2107 * p, 2107 * p, 0.8, 0.1, 0.003);
      this.tone(this.fx, t + 0.12, 'sine', 3136 * p, 3136 * p, 0.6, 0.06, 0.003);
    } else {
      for (let i = 0; i < 9; i++) this.noiseBurst(this.fx, t + Math.random() * 0.5, 0.015, 'highpass', 2500 * p, 2000, 1, 0.3);
      this.tone(this.fx, t, 'triangle', 196 * p, 180 * p, 0.8, 0.18, 0.05);
    }
  }

  // ---------- M2: UI (hölzern, warm, kurz; unverändert in Zeitlupe) ----------

  /** Bauansicht öffnen: Papierrascheln + leiser Aufwärts-Sweep. */
  paper() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    this.noiseBurst(this.ui, t, 0.3, 'bandpass', 2600, 5200, 1.2, 0.18);
    this.tone(this.ui, t, 'sine', 330, 660, 0.3, 0.05, 0.05);
  }

  /** Sockel-/Zeilenwechsel: sehr kurzer Tick (2 kHz, 10 ms). */
  tick() {
    const ctx = this.ctx; if (!ctx) return;
    this.tone(this.ui, ctx.currentTime, 'sine', 2000, 2000, 0.012, 0.08, 0.001);
  }

  /** Bestätigen: satter „Thunk“. */
  thunk() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(this.ui, t, 'sine', 150, 70, 0.18, 0.5);
    this.noiseBurst(this.ui, t, 0.07, 'lowpass', 1400, 300, 0.7, 0.3);
  }

  /** Verweigert: dumpfes Doppelklopfen. */
  deny() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    for (const dt of [0, 0.11]) {
      this.tone(this.ui, t + dt, 'sine', 120, 95, 0.08, 0.35);
      this.noiseBurst(this.ui, t + dt, 0.04, 'lowpass', 700, 300, 0.7, 0.2);
    }
  }

  /** Relikt ablegen: weiches „Plopp“. */
  plop() {
    const ctx = this.ctx; if (!ctx) return;
    this.tone(this.ui, ctx.currentTime, 'sine', 520, 180, 0.12, 0.25);
  }

  /** Gebäudemenü öffnen: weicher Holzklick. */
  woodClick() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    this.noiseBurst(this.ui, t, 0.04, 'bandpass', 1800, 1200, 4, 0.35);
    this.tone(this.ui, t, 'triangle', 420, 380, 0.05, 0.12);
  }

  /** Zeit: Zeitlupe = Ausatmen (abwärts gleitender Rauschfilter), Schnell = Aufziehen (Uhrwerk-Ticks), Normal = leiser Tick. */
  timeChange(step: 'slow' | 'normal' | 'fast') {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    if (step === 'slow') this.noiseBurst(this.ui, t, 0.5, 'lowpass', 3200, 260, 1.5, 0.25);
    else if (step === 'fast') for (let i = 0; i < 5; i++) this.tone(this.ui, t + i * 0.055, 'square', 1800 + i * 160, 1800 + i * 160, 0.015, 0.05, 0.001);
    else this.tick();
  }
}
