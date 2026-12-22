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
  // ---- M6 Stufe 1: Busse (Spezifikation M6 5.1) ----
  /** Effekte nach dem Zeitlupen-Filter: hier greift der Regler „Effekte“ (auch für UI und Horn) */
  private fxOut!: GainNode;
  private music!: GainNode;
  private ambience!: GainNode;
  private limiter!: DynamicsCompressorNode;
  /** Regler 0–100 % je Kanal (Einstellungen) */
  private vol = { master: 100, fx: 100, music: 100, ambience: 100 };
  /** Ton im Hintergrund (Einstellungen): sonst beim Verstecken der Seite anhalten */
  bgAudio = false;
  private lastResume = -Infinity;
  private lastProbe = -Infinity;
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
  // ---- M3: Kampf ----
  /** Effekt-Stimmen (Kampfklänge): Ende (AudioContext-Zeit) und Quellen; Grenze audio.maxVoices */
  private voices: { end: number; nodes: AudioScheduledSourceNode[] }[] = [];
  private collect: AudioScheduledSourceNode[] | null = null;
  /** logischer Zustand (auch ohne AudioContext abfragbar): Trommel aktiv, Horn klingt (Echtzeit-Ende) */
  drums = false;
  private drumFade = 0;
  private drumNext = 0;
  private drumBeat = 0;
  private hornUntil = 0;
  private clock = 0;
  private swarmGain: GainNode | null = null;
  private swarmPan: StereoPannerNode | null = null;
  private bomberGain: GainNode | null = null;
  private bomberPan: StereoPannerNode | null = null;
  // ---- M3: Gleiter ----
  private propOsc: OscillatorNode | null = null;
  private propOsc2: OscillatorNode | null = null;
  private propGain: GainNode | null = null;
  private propFilter: BiquadFilterNode | null = null;
  /** Fahrtwind-Anteil 0..1 (lauter Wind mit Gleiter-Tempo) */
  private flightWind = 0;
  /** M5 4.3: Fahrtwind-Zuschlag (Pegel, 0 = steht) */
  private travelWind = 0;
  private gunVariant = 0;
  /** Gleiter-Propeller hörbar (Tests) */
  propeller = false;

  /** Muss nach einer Nutzerinteraktion aufgerufen werden. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
    const ctx = new AudioContext({ latencyHint: touch ? 'balanced' : 'interactive' });
    this.ctx = ctx;
    const B = TUNING.audio.buses, L = TUNING.audio.limiter;
    // M6 5.1: Quellen → fx (Zeitlupen-Filter) / ui / music / ambience → master → Limiter → Ausgang
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = L.thresholdDb; this.limiter.ratio.value = L.ratio; this.limiter.knee.value = L.knee;
    this.limiter.attack.value = L.attack; this.limiter.release.value = L.release;
    this.limiter.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.busTarget('master');
    this.master.connect(this.limiter);
    this.fxOut = ctx.createGain();
    this.fxOut.gain.value = this.busTarget('fx');
    this.fxOut.connect(this.master);
    this.fxFilter = ctx.createBiquadFilter();
    this.fxFilter.type = 'lowpass';
    this.fxFilter.frequency.value = this.fxLowpass;
    this.fxFilter.Q.value = 0.5;
    this.fx = ctx.createGain();
    this.fx.connect(this.fxFilter).connect(this.fxOut);
    this.ui = ctx.createGain();
    this.ui.gain.value = B.ui;
    this.ui.connect(this.fxOut);
    this.music = ctx.createGain();
    this.music.gain.value = this.busTarget('music');
    this.music.connect(this.master);
    this.ambience = ctx.createGain();
    this.ambience.gain.value = this.busTarget('ambience');
    this.ambience.connect(this.master);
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
    src.connect(bp).connect(this.windGain).connect(this.ambience);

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
    this.humGain.connect(this.ambience);
    hum.start(); hum2.start();

    // M3: Schwärmer-Sirren (zwei Sinus 620/655 Hz, Vibrato 9 Hz) und Bomber-Pulsieren (48 Hz, AM 1,5 Hz) – je eine Schleife,
    // Lautstärke/Stereo nach dem nächsten Gegner des Typs
    const mkLoop = (freqs: number[], type: OscillatorType, mod: { hz: number; depth: number; target: 'freq' | 'amp' }, lp: number) => {
      const g = ctx.createGain(); g.gain.value = 0;
      const pan = ctx.createStereoPanner();
      const amp = ctx.createGain(); amp.gain.value = mod.target === 'amp' ? 0.6 : 1;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp;
      const lfo = ctx.createOscillator(); lfo.frequency.value = mod.hz;
      const lg = ctx.createGain(); lg.gain.value = mod.depth;
      lfo.connect(lg);
      if (mod.target === 'amp') lg.connect(amp.gain);
      for (const fr of freqs) {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = fr;
        if (mod.target === 'freq') lg.connect(o.frequency);
        o.connect(amp); o.start();
      }
      lfo.start();
      amp.connect(f).connect(g).connect(pan).connect(this.fx);
      return { g, pan };
    };
    const sw = mkLoop([620, 655], 'sine', { hz: 9, depth: 14, target: 'freq' }, 4000);
    this.swarmGain = sw.g; this.swarmPan = sw.pan;
    const bo = mkLoop([48, 96.5], 'triangle', { hz: 1.5, depth: 0.4, target: 'amp' }, 400);
    this.bomberGain = bo.g; this.bomberPan = bo.pan;

    // M3: Gleiter-Propeller – zwei leicht verstimmte Sägezähne durch Tiefpass, Tonhöhe ∝ Geschwindigkeit
    this.propOsc = ctx.createOscillator(); this.propOsc.type = 'sawtooth'; this.propOsc.frequency.value = 70;
    this.propOsc2 = ctx.createOscillator(); this.propOsc2.type = 'triangle'; this.propOsc2.frequency.value = 141;
    this.propFilter = ctx.createBiquadFilter(); this.propFilter.type = 'lowpass'; this.propFilter.frequency.value = 500; this.propFilter.Q.value = 2;
    const pam = ctx.createGain(); pam.gain.value = 0.7;
    const plfo = ctx.createOscillator(); plfo.frequency.value = 14;
    const plg = ctx.createGain(); plg.gain.value = 0.3;
    plfo.connect(plg).connect(pam.gain); plfo.start();
    this.propGain = ctx.createGain(); this.propGain.gain.value = 0;
    this.propOsc.connect(pam); this.propOsc2.connect(pam);
    pam.connect(this.propFilter).connect(this.propGain).connect(this.fx);
    this.propOsc.start(); this.propOsc2.start();
    this.applyTime(0);
  }

  // ---------- M6 Stufe 1: Lautstärken, Busse, Hintergrund ----------

  /** Ziel-Gain eines Busses: Grundpegel × (Regler/100)² (wahrgenommen linear; 0 % = stumm) */
  private busTarget(bus: 'master' | 'fx' | 'music' | 'ambience'): number {
    const p = this.vol[bus] / 100;
    return TUNING.audio.buses[bus] * p * p;
  }

  /** Regler 0–100 % (Gesamt, Effekte, Musik, Ambiente) – mit Rampe volumeRamp, ohne Knacken */
  setVolumes(master: number, fx: number, music: number, ambience: number) {
    const v = this.vol;
    v.master = master; v.fx = fx; v.music = music; v.ambience = ambience;
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime, r = TUNING.audio.volumeRamp;
    const ramp = (g: GainNode, target: number) => {
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(target, t + r);
    };
    ramp(this.master, this.busTarget('master'));
    ramp(this.fxOut, this.busTarget('fx'));
    ramp(this.music, this.busTarget('music'));
    ramp(this.ambience, this.busTarget('ambience'));
  }

  /** Debug/Tests (M6 17): Zustand des AudioContext und aktueller Gain je Bus (ohne Context: Zielwerte) */
  busState() {
    const ctx = this.ctx;
    const live = (g: GainNode | undefined, target: number) => (ctx && g ? g.gain.value : target);
    return {
      ctxState: ctx ? ctx.state : 'none',
      buses: {
        master: live(this.master, this.busTarget('master')), fx: live(this.fxOut, this.busTarget('fx')), ui: live(this.ui, TUNING.audio.buses.ui),
        music: live(this.music, this.busTarget('music')), ambience: live(this.ambience, this.busTarget('ambience')),
      },
      targets: { master: this.busTarget('master'), fx: this.busTarget('fx'), music: this.busTarget('music'), ambience: this.busTarget('ambience') },
    };
  }

  /** M6 8.2: Seite versteckt → anhalten (außer „Ton im Hintergrund“); sichtbar und Spiel läuft → fortsetzen */
  setHidden(hidden: boolean, running: boolean) {
    const ctx = this.ctx; if (!ctx) return;
    if (hidden) { if (!this.bgAudio && ctx.state === 'running') void ctx.suspend(); }
    else if (running && ctx.state !== 'running') void ctx.resume();
  }

  /** M6 8.1: nach einer Geste – gesperrter/unterbrochener Context versucht resume() (höchstens alle resumeRetry s) */
  unlock() {
    const ctx = this.ctx; if (!ctx || ctx.state === 'running') return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const now = performance.now() / 1000;
    if (now - this.lastResume < TUNING.audio.resumeRetry) return;
    this.lastResume = now;
    void ctx.resume();
  }

  /** M6 7.3: Probe-Klang auf genau diesem Bus beim Verschieben eines Reglers (höchstens alle previewInterval s) */
  probe(bus: 'master' | 'fx' | 'music' | 'ambience') {
    const ctx = this.ctx; if (!ctx) return;
    const now = performance.now() / 1000;
    if (now - this.lastProbe < TUNING.audio.previewInterval) return;
    this.lastProbe = now;
    const t = ctx.currentTime;
    if (bus === 'music') {
      // kurzer Zupfton (D)
      this.tone(this.music, t, 'triangle', 293.7, 293.7, 0.45, 0.25, 0.003);
      this.tone(this.music, t, 'sine', 587.3, 587.3, 0.25, 0.08, 0.003);
    } else if (bus === 'ambience') {
      this.noiseBurst(this.ambience, t, 0.6, 'bandpass', 380, 760, 0.8, 0.5);
    } else {
      // Holzklick
      this.noiseBurst(this.ui, t, 0.04, 'bandpass', 1800, 1200, 4, 0.35);
      this.tone(this.ui, t, 'triangle', 420, 380, 0.05, 0.12);
    }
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
    // Gleiter: Fahrtwind wird mit dem Tempo lauter und heller
    g += this.flightWind * A.gliderWindGain;
    g += this.travelWind;
    if (this.slow) g *= Math.pow(10, A.slowWindDb / 20);
    this.windGain.gain.setTargetAtTime(g, this.ctx.currentTime, 0.5);
    this.windFilter?.frequency.setTargetAtTime(360 + 200 * k + 700 * this.flightWind, this.ctx.currentTime, 0.8);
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
    this.collect?.push(n);
  }

  private tone(bus: AudioNode, t: number, type: OscillatorType, f0: number, f1: number, dur: number, gain: number, attack = 0.002) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.02);
    this.collect?.push(o);
  }

  /** Räumliche Lautstärke (linear bis 0 bei range) und Stereo-Position → Ziel-Knoten. */
  private spatial(dist: number, pan: number, range: number, out: AudioNode = this.fx): AudioNode | null {
    if (dist > range) return null;
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const k = 1 - dist / range;
    g.gain.value = 0.15 + 0.85 * k * k;
    const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p).connect(out);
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
    const bus = this.spatial(dist, pan, TUNING.audio.creakRange, this.ambience); if (!bus) return;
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

  /** M3.1: Vorrang umgeschaltet – Schalthebel-Klack (Holz + Metallzunge). */
  leverClack() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    this.noiseBurst(this.ui, t, 0.05, 'bandpass', 2600, 1800, 3, 0.35);
    this.tone(this.ui, t + 0.035, 'triangle', 420, 300, 0.08, 0.22);
  }

  /** M3.1: Vorwarnung – leises Holzklöppel-Ticken (ein Schlag). */
  warnTick() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(this.ui, t, 'sine', 1150, 900, 0.035, 0.07, 0.001);
    this.noiseBurst(this.ui, t, 0.02, 'bandpass', 1800, 1500, 4, 0.06);
  }

  /** M3.1: Kreis gedrosselt (fallend) bzw. erholt (steigend) – zwei Messingtöne, Tonhöhe je Kreis (0, 1, 2). */
  throttle(circle: number, down: boolean) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime, base = TUNING.audio.throttleHz[circle] ?? 440;
    const a = down ? base : base * 0.75, b = down ? base * 0.75 : base;
    for (const [i, f] of [[0, a], [1, b]] as const) {
      const ti = t + i * 0.16;
      this.tone(this.ui, ti, 'triangle', f, f, 0.22, 0.13, 0.004);
      this.tone(this.ui, ti, 'sine', f * 2.01, f * 2.01, 0.14, 0.04, 0.004);
    }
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

  // ---------- M3: Kampf (Spezifikation 8.2) ----------

  /** Kampfklang als Effekt-Stimme: höchstens audio.maxVoices gleichzeitig, die älteste wird verworfen. */
  private voice(dur: number, play: () => void) {
    const ctx = this.ctx; if (!ctx) return;
    this.pruneVoices();
    while (this.voices.length >= TUNING.audio.maxVoices) {
      const v = this.voices.shift()!;
      for (const n of v.nodes) { try { n.stop(); } catch { /* schon gestoppt */ } }
    }
    this.collect = [];
    play();
    this.voices.push({ end: ctx.currentTime + dur, nodes: this.collect });
    this.collect = null;
  }
  private pruneVoices() {
    const t = this.ctx ? this.ctx.currentTime : 0;
    let w = 0;
    for (const v of this.voices) if (v.end > t) this.voices[w++] = v;
    this.voices.length = w;
  }
  /** aktive Effekt-Stimmen (Kampf) */
  get voiceCount() { this.pruneVoices(); return this.voices.length; }
  /** Signalhorn klingt gerade (Echtzeit) */
  get horn() { return this.clock < this.hornUntil; }

  /** Echtzeit fortschreiben: Trommel-Planung (Vorlauf 0,2 s) und Ausklang. */
  update(realDt: number) {
    this.clock += realDt;
    const A = TUNING.audio;
    if (this.drumFade > 0) {
      this.drumFade -= realDt;
      if (this.drumFade <= 0) { this.drumFade = 0; this.drums = false; }
    }
    const ctx = this.ctx;
    if (!ctx || !this.drums) return;
    const beat = 60 / A.drumBpm;
    if (this.drumNext < ctx.currentTime) this.drumNext = ctx.currentTime + 0.05;
    while (this.drumNext < ctx.currentTime + 0.2) {
      const accent = this.drumBeat % A.drumAccentEvery === 0;
      const fade = this.drumFade > 0 ? this.drumFade / A.drumFadeOut : 1;
      this.drumHit(this.drumNext, A.drumGain * fade * (accent ? 1.4 : 1));
      this.drumNext += beat;
      this.drumBeat++;
    }
  }

  /** Kampftrommel ab Vorwarnung; aus = klingt in drumFadeOut s aus. */
  setDrums(on: boolean) {
    if (on) { if (!this.drums) this.drumBeat = 0; this.drums = true; this.drumFade = 0; }
    else if (this.drums && this.drumFade <= 0) this.drumFade = TUNING.audio.drumFadeOut;
  }
  /** Sofort aus (Niederlage, Laden). */
  stopDrums() { this.drums = false; this.drumFade = 0; }

  /** tiefe Rahmentrommel: Sinus-Sweep 120→55 Hz + Rauschen (M6: Musik-Bus) */
  private drumHit(t: number, gain: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.22);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain * 3, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.4);
    o.connect(g).connect(this.music); o.start(t); o.stop(t + 0.45);
    this.noiseBurst(this.music, t, 0.12, 'lowpass', 900, 200, 0.7, gain * 1.5);
  }

  /** Signalhorn: n Stöße à hornBlastTime (zwei leicht verstimmte Sägezähne, Tiefpass, Anschwellen). soft = 1 weicher Stoß. */
  hornBlast(n: number = TUNING.audio.hornBlasts, soft = false) {
    const A = TUNING.audio;
    this.hornUntil = this.clock + n * (A.hornBlastTime + A.hornGap);
    const ctx = this.ctx; if (!ctx) return;
    const t0 = ctx.currentTime;
    const peak = soft ? 0.09 : 0.16;
    for (let i = 0; i < n; i++) {
      const t = t0 + i * (A.hornBlastTime + A.hornGap);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = A.hornLowpass * (soft ? 0.7 : 1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + A.hornAttack);
      g.gain.setValueAtTime(peak, t + A.hornBlastTime - 0.25); g.gain.exponentialRampToValueAtTime(0.0008, t + A.hornBlastTime);
      // M6 5.1: Horn ist Spielinformation – unter „Effekte“, aber ohne Zeitlupen-Filter (wie bisher) und unabhängig von „Musik“
      f.connect(g).connect(this.fxOut);
      for (const hz of A.hornHz) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz;
        o.connect(f); o.start(t); o.stop(t + A.hornBlastTime + 0.05);
      }
    }
  }

  /** Schwärmer-/Bomber-Schleifen: Pegel 0..1 nach Nähe des nächsten Gegners, Stereo-Lage. */
  setEnemyLoops(swarm: number, swarmPan: number, bomber: number, bomberPan: number) {
    const ctx = this.ctx; if (!ctx || !this.swarmGain || !this.bomberGain) return;
    const t = ctx.currentTime;
    this.swarmGain.gain.setTargetAtTime(0.05 * swarm * swarm, t, 0.1);
    this.swarmPan!.pan.setTargetAtTime(swarmPan, t, 0.1);
    this.bomberGain.gain.setTargetAtTime(0.16 * bomber * bomber, t, 0.2);
    this.bomberPan!.pan.setTargetAtTime(bomberPan, t, 0.2);
  }

  /** Bolzen: kurzes Zischen um 2 kHz. */
  bolt(dist: number, pan: number) {
    if (!this.ctx || !this.gate('bolt')) return;
    this.voice(0.15, () => {
      const bus = this.spatial(dist, pan, TUNING.audio.boltRange); if (!bus) return;
      this.noiseBurst(bus, this.ctx!.currentTime, 0.12, 'bandpass', 2000 * this.pitch, 1600 * this.pitch, 3, 0.3);
    });
  }

  /** Bombe: fallender Pfeifton 1200→400 Hz über die Fallzeit. */
  bombWhistle(fall: number, dist: number, pan: number) {
    if (!this.ctx || !this.gate('bomb')) return;
    this.voice(fall, () => {
      const bus = this.spatial(dist, pan, TUNING.audio.bomberRange); if (!bus) return;
      this.tone(bus, this.ctx!.currentTime, 'sine', 1200 * this.pitch, 400 * this.pitch, Math.max(0.2, fall), 0.07, 0.05);
    });
  }

  /** Explosion: Rausch-Burst Tiefpass 600 Hz, 0,5 s; big (Bomber) zusätzlich Metallklang aus 3 unharmonischen Sinus; Tonhöhe ± 12 %. */
  explosion(dist: number, pan: number, big = false) {
    if (!this.ctx || !this.gate(big ? 'boom-big' : 'boom')) return;
    this.voice(big ? 1.4 : 0.6, () => {
      const bus = this.spatial(dist, pan, TUNING.audio.explosionRange); if (!bus) return;
      const t = this.ctx!.currentTime, v = (1 + (Math.random() * 2 - 1) * 0.12) * this.pitch;
      this.noiseBurst(bus, t, 0.5, 'lowpass', 600 * v, 120, 0.8, big ? 1.0 : 0.7);
      this.tone(bus, t, 'sine', 90 * v, 40, 0.35, big ? 0.7 : 0.45);
      if (big) for (const k of [1, 2.71, 4.13]) this.tone(bus, t + 0.02, 'sine', 330 * k * v, 300 * k * v, 1.2, 0.05, 0.003);
    });
  }

  /** Herzstein-Treffer: tiefer Gong 70 Hz + kurzes Knacken. */
  heartHit() {
    if (!this.ctx || !this.gate('heart')) return;
    this.voice(1.6, () => {
      const t = this.ctx!.currentTime, p = this.pitch;
      this.tone(this.fx, t, 'sine', 70 * p, 66 * p, 1.5, 0.45, 0.004);
      this.tone(this.fx, t, 'sine', 70 * 2.4 * p, 70 * 2.3 * p, 0.8, 0.12, 0.004);
      this.noiseBurst(this.fx, t, 0.06, 'highpass', 3000 * p, 1500, 0.8, 0.35);
    });
  }

  /** Herz < 25 %: dumpfer Doppelschlag (leise). */
  heartLow() {
    if (!this.ctx) return;
    this.voice(0.5, () => {
      const t = this.ctx!.currentTime;
      this.tone(this.fx, t, 'sine', 60, 45, 0.16, 0.22);
      this.tone(this.fx, t + 0.22, 'sine', 55, 42, 0.18, 0.16);
    });
  }

  /** M5 4.3: Windrauschen steigt mit der Fahrt (speed m/s). Nur bei spürbarer Änderung neu setzen. */
  setTravelWind(speed: number) {
    const W = TUNING.audio.travelWindGain;
    const g = W.min + (W.max - W.min) * Math.max(0, Math.min(1, speed / W.atSpeed));
    if (Math.abs(g - this.travelWind) > 0.01 || (g === 0 && this.travelWind !== 0)) { this.travelWind = g; this.setWind(this.windLevel); }
  }

  /** M5 4.3: Taue knarzen beim Ab-/Anlegen (eigener Klang: zwei gezogene, gefilterte Sägezahn-Töne). */
  ropeCreak() {
    if (!this.ctx || !this.gate('rope')) return;
    this.voice(0.6, () => {
      const ctx = this.ctx!, t = ctx.currentTime, p = this.pitch;
      for (const [d, f0, f1] of [[0, 140, 110], [0.35, 120, 95]] as const) {
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(f0 * p, t + d); o.frequency.linearRampToValueAtTime(f1 * p, t + d + 0.4);
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700 * p; f.Q.value = 6;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t + d); g.gain.linearRampToValueAtTime(0.07, t + d + 0.08); g.gain.exponentialRampToValueAtTime(0.0008, t + d + 0.45);
        o.connect(f).connect(g).connect(this.fx); o.start(t + d); o.stop(t + d + 0.5);
        this.collect?.push(o);
      }
    });
  }

  /** M5 6.2 Fanghaken: Seil-Klack (kurzer Holz-Tock + gespannter, hochgleitender Ton). */
  snagClack() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime, p = this.pitch;
    this.noiseBurst(this.fx, t, 0.05, 'bandpass', 2400 * p, 1600 * p, 5, 0.4);
    this.tone(this.fx, t + 0.02, 'triangle', 330 * p, 520 * p, 0.12, 0.12, 0.003);
  }

  /** M5 7.2 Handel: zwei helle Messing-Klicks (Münzwaage). */
  tradeClink() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime, p = this.pitch;
    for (const [d, f] of [[0, 1480], [0.07, 1980]] as const) this.tone(this.ui, t + d, 'sine', f * p, f * p, 0.16, 0.07, 0.002);
  }

  /** Knarzen der ganzen Insel (Herz unter lowWarn). */
  islandCreak() {
    if (!this.ctx || !this.gate('icreak')) return;
    this.voice(0.9, () => {
      const ctx = this.ctx!, t = ctx.currentTime, p = this.pitch;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(52 * p, t); o.frequency.linearRampToValueAtTime(38 * p, t + 0.8);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 300 * p; f.Q.value = 4;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.85);
      o.connect(f).connect(g).connect(this.fx); o.start(t); o.stop(t + 0.9);
      this.collect?.push(o);
    });
  }

  /** Abschuss: hellerer Doppelton. */
  kill() {
    if (!this.ctx) return;
    this.voice(0.4, () => {
      const t = this.ctx!.currentTime, p = this.pitch;
      this.tone(this.fx, t, 'triangle', 880 * p, 880 * p, 0.12, 0.18);
      this.tone(this.fx, t + 0.09, 'triangle', 1320 * p, 1320 * p, 0.22, 0.16);
    });
  }

  /** Schild-Absorption / Durchtritt: weiches Stoff-Plopp. */
  shieldPlop(dist = 0, pan = 0) {
    if (!this.ctx || !this.gate('shield')) return;
    this.voice(0.25, () => {
      const bus = this.spatial(dist, pan, TUNING.audio.explosionRange); if (!bus) return;
      const t = this.ctx!.currentTime, p = this.pitch;
      this.tone(bus, t, 'sine', 300 * p, 140 * p, 0.14, 0.2);
      this.noiseBurst(bus, t, 0.08, 'lowpass', 1200 * p, 400, 0.7, 0.12);
    });
  }

  // ---------- M3: Gleiter (Spezifikation 8.2) ----------

  /** Propeller-Surren (Tonhöhe ∝ Geschwindigkeit) und Fahrtwind; on = false blendet aus. speed01 = v / Boost-Geschwindigkeit. */
  setGlider(on: boolean, speed01: number) {
    this.propeller = on;
    const fw = on ? Math.max(0, Math.min(1, speed01)) : 0;
    if (Math.abs(fw - this.flightWind) > 0.02 || (!on && this.flightWind > 0)) { this.flightWind = fw; this.setWind(this.windLevel); }
    const ctx = this.ctx; if (!ctx || !this.propOsc || !this.propGain) return;
    const t = ctx.currentTime, A = TUNING.audio;
    const f = (A.propHzMin + (A.propHzMax - A.propHzMin) * fw) * this.pitch;
    this.propOsc.frequency.setTargetAtTime(f, t, 0.12);
    this.propOsc2!.frequency.setTargetAtTime(f * 2.02, t, 0.12);
    this.propFilter!.frequency.setTargetAtTime(400 + 900 * fw, t, 0.2);
    this.propGain.gain.setTargetAtTime(on ? A.propGain * (0.6 + 0.4 * fw) : 0, t, 0.15);
  }

  /** Bord-MG: hölzernes Rattern, 4 Varianten (Tonhöhe/Filter). */
  gliderGun() {
    if (!this.ctx || !this.gate('gmg')) return;
    const v = this.gunVariant = (this.gunVariant + 1) % 4;
    this.voice(0.12, () => {
      const t = this.ctx!.currentTime, p = this.pitch * (0.9 + v * 0.07);
      this.noiseBurst(this.fx, t, 0.07, 'bandpass', (1100 + v * 160) * p, 500 * p, 2.5, 0.32);
      this.tone(this.fx, t, 'square', (180 + v * 14) * p, 90 * p, 0.05, 0.08);
    });
  }

  /** Aufprall des Gleiters: dumpfes Holz-Krachen. */
  gliderBump() {
    if (!this.ctx) return;
    this.voice(0.5, () => {
      const t = this.ctx!.currentTime, p = this.pitch;
      this.noiseBurst(this.fx, t, 0.35, 'lowpass', 900 * p, 150, 0.9, 0.8);
      this.tone(this.fx, t, 'triangle', 110 * p, 55 * p, 0.3, 0.5);
    });
  }

  /** Boost-Zünden: kurzes Fauchen. */
  gliderBoost() {
    if (!this.ctx || !this.gate('gboost')) return;
    this.voice(0.6, () => {
      const t = this.ctx!.currentTime, p = this.pitch;
      this.noiseBurst(this.fx, t, 0.55, 'bandpass', 500 * p, 1800 * p, 1.2, 0.35);
    });
  }

  // ---------- M4 ----------
  /** Kniff-Rolle in der Nähe: zwei hohe Holzklangstäbe (logisch zählbar, auch ohne AudioContext) */
  chimes = 0;
  scrollChime(dist: number, pan: number) {
    this.chimes++;
    const ctx = this.ctx; if (!ctx) return;
    const bus = this.spatial(dist, pan, TUNING.progress.scroll.chimeRange); if (!bus) return;
    const t = ctx.currentTime;
    this.tone(bus, t, 'triangle', 1568, 1560, 0.35, 0.12, 0.002);
    this.tone(bus, t + 0.16, 'triangle', 2093, 2085, 0.4, 0.1, 0.002);
  }

  /** Kniff gefunden: Papierrascheln + kleine Glocke */
  kniffFound() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    this.noiseBurst(this.ui, t, 0.3, 'bandpass', 2600, 5200, 1.2, 0.18);
    this.tone(this.ui, t + 0.1, 'sine', 1320, 1320, 0.9, 0.1, 0.003);
    this.tone(this.ui, t + 0.1, 'sine', 1320 * 2.76, 1320 * 2.76, 0.5, 0.03, 0.003);
  }

  /** Hagelturm-Salve: dumpfes „Plopp-Wumm“ (Rauschen Tiefpass 300 Hz + Sinus 70 Hz). Räumlich. */
  hailFire(dist: number, pan: number) {
    if (!this.ctx || !this.gate('hail')) return;
    this.voice(0.5, () => {
      const bus = this.spatial(dist, pan, TUNING.audio.explosionRange); if (!bus) return;
      const t = this.ctx!.currentTime, p = this.pitch;
      this.noiseBurst(bus, t, 0.3, 'lowpass', 300 * p, 120, 0.8, 0.6);
      this.tone(bus, t, 'sine', 70 * p, 45 * p, 0.35, 0.55);
      this.tone(bus, t, 'triangle', 240 * p, 120 * p, 0.06, 0.2);
    });
  }

  /** Zerplatzen der Salve: hölzernes Prasseln wie Hagel auf Dach (Varianten über Zufall). */
  hailBurst(dist: number, pan: number) {
    if (!this.ctx || !this.gate('hailBurst')) return;
    this.voice(0.6, () => {
      const bus = this.spatial(dist, pan, TUNING.audio.explosionRange); if (!bus) return;
      const t = this.ctx!.currentTime, p = this.pitch;
      const n = 7 + Math.floor(Math.random() * 5);
      for (let i = 0; i < n; i++) this.noiseBurst(bus, t + Math.random() * 0.45, 0.03, 'bandpass', (1400 + Math.random() * 900) * p, 900, 3, 0.25);
      this.noiseBurst(bus, t, 0.18, 'lowpass', 500 * p, 200, 0.7, 0.35);
    });
  }

  /** Bombe abgefangen: kurzer heller Metallklang. */
  bombIntercept(dist: number, pan: number) {
    if (!this.ctx || !this.gate('intercept')) return;
    this.voice(0.8, () => {
      const bus = this.spatial(dist, pan, TUNING.audio.explosionRange); if (!bus) return;
      const t = this.ctx!.currentTime, p = this.pitch;
      for (const k of [1, 2.32, 3.71]) this.tone(bus, t, 'sine', 1180 * k * p, 1150 * k * p, 0.5, 0.06, 0.002);
      this.noiseBurst(bus, t, 0.12, 'highpass', 3000 * p, 2000, 0.8, 0.3);
    });
  }
}
