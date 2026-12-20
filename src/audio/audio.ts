/** Prozeduraler Sound mit WebAudio: Wind, Schüsse (mit Variation), Treffer, Jetpack. Keine Audiodateien nötig. */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private jetGain: GainNode | null = null;
  private windGain: GainNode | null = null;

  /** Muss nach einer Nutzerinteraktion aufgerufen werden. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.6;
    this.master.connect(ctx.destination);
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
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0.16;
    src.connect(bp).connect(this.windGain).connect(this.master);

    // Jetpack: tiefes Rauschen, per Gain an/aus
    const jsrc = this.loopNoise();
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
    this.jetGain = ctx.createGain(); this.jetGain.gain.value = 0;
    jsrc.connect(lp).connect(this.jetGain).connect(this.master);
  }

  private loopNoise() {
    const s = this.ctx!.createBufferSource();
    s.buffer = this.noise; s.loop = true; s.start();
    return s;
  }

  setJetpack(on: boolean) {
    if (!this.ctx || !this.jetGain) return;
    this.jetGain.gain.setTargetAtTime(on ? 0.35 : 0, this.ctx.currentTime, 0.06);
  }

  setWind(intensity: number) {
    if (!this.ctx || !this.windGain) return;
    this.windGain.gain.setTargetAtTime(0.1 + intensity * 0.25, this.ctx.currentTime, 0.5);
  }

  shot() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    const pitch = 0.85 + Math.random() * 0.3; // Variation gegen Monotonie
    const n = ctx.createBufferSource(); n.buffer = this.noise; n.playbackRate.value = pitch;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(3200 * pitch, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.15);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    n.connect(f).connect(g).connect(this.master); n.start(t, Math.random()); n.stop(t + 0.2);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(140 * pitch, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.6, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(og).connect(this.master); o.start(t); o.stop(t + 0.15);
  }

  hit() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(880, t + 0.08);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.36);
    const n = ctx.createBufferSource(); n.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0.5, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    n.connect(f).connect(ng).connect(this.master); n.start(t, Math.random()); n.stop(t + 0.5);
  }

  click() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 220;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.07);
  }
}
