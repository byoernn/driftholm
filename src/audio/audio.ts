import { TUNING } from '../config/tuning';
import { Baker, R, makeNoise, type Baked, type Bus, type Kit } from './bake';
import { DROP, MERGE, VoicePool, dbToGain, duckTargets, pickVariant, type DuckIn, type DuckOut } from './mix';
import { BELL, BLOCK, CHIME, DRUM, FLUTE, GLASS, HEART, PAD, PLUCK, PULSE, REED, SHAKER, STEP, Sequencer, type MusicState } from './music';

/**
 * Prozeduraler Klang mit WebAudio (keine Audiodateien). M1–M5: Wind, Kampf, Bau, UI. M6 Stufe 1: Busse und Lautstärken.
 * M6 Stufe 3 (docs/specs/M6-klang-einstellungen.md 4–8): gebackene Varianten (bake.ts) über einen festen Stimmen-Pool mit
 * Prioritätsklassen (mix.ts), Echo in der Weite, Wind in drei Schichten mit Böen und Streuklängen, prozedurale Musik
 * (music.ts) mit Teppich, Ducking, Pause und Zeitlupe.
 *
 *   Quellen → fx ─ fxFilter (Zeitlupe) ─┐          ┌─ fxEcho → Echo → fx
 *            ui ────────────────────────┴ fxDuck ─ fxOut (Regler Effekte) ─┐
 *            musIn ─ musFilter ─ musDuck ─ music (Regler Musik) ──────────┼─ master ─ Limiter ─ Ausgang
 *            ambIn ─ ambDuck ─ ambience (Regler Ambiente) ─────────────────┘
 */
/** until (Review R3): Kontextzeit, ab der das Ausblenden sicher unter quietDb liegt (Zeitkonstante × ln(Pegel/Schwelle) + Vorlauf) */
interface Loop { g: GainNode; out: AudioNode; on: boolean; quiet: number; v: number; n: number; until: number }
type Vol = { master: number; fx: number; music: number; ambience: number };
const LP_OPEN = 22050;
/** Musik-Pegel je Instrument (Sequenzer-Index) */
const MG = TUNING.music.gain;
const NOTE_GAIN = [MG.pluck, MG.flute, MG.drum, MG.block, MG.shaker, MG.chime, MG.bell, 0, MG.drum, MG.glass, MG.pulse, MG.reed];
const NOTE_ID = ['pluck', 'flute', 'drum', 'block', 'shaker', 'chime', 'bell', '', 'drum', 'glassLead', 'drum', 'reedLead'];
const SCATTER = ['rope', 'flap', 'chirp', 'chime'];

export class Sfx {
  private ctx: BaseAudioContext | null = null;
  /** echter AudioContext (nicht beim Offline-Rendern) */
  private actx: AudioContext | null = null;
  private master!: GainNode;
  private fx!: GainNode;
  private fxFilter!: BiquadFilterNode;
  private ui!: GainNode;
  private fxOut!: GainNode;
  private fxDuck!: GainNode;
  private fxEcho!: GainNode;
  private echoIn!: GainNode;
  private music!: GainNode;
  private musIn!: GainNode;
  private musFilter!: BiquadFilterNode;
  private musDuck!: GainNode;
  private ambience!: GainNode;
  private ambIn!: GainNode;
  private ambDuck!: GainNode;
  private limiter!: DynamicsCompressorNode;
  /** Regler 0–100 % je Kanal (Einstellungen) */
  vol: Vol = { master: 100, fx: 100, music: 100, ambience: 100 };
  /** Ton im Hintergrund (Einstellungen): sonst beim Verstecken der Seite anhalten */
  bgAudio = false;
  private lastResume = -Infinity;
  private lastProbe = -Infinity;
  noise!: AudioBuffer;
  // ---- Schleifen ----
  private loops: Loop[] = [];
  private jet!: Loop;
  private hum!: Loop;
  /** M9 13.2: Steigschlot läuft (tiefes Fauchen) */
  private vent!: Loop;
  private edge!: Loop;
  private height!: Loop;
  private pad!: Loop;
  private sw: { l: Loop; pan: StereoPannerNode }[] = [];
  private bo: { l: Loop; pan: StereoPannerNode }[] = [];
  private prop!: Loop;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private gust!: GainNode;
  private padLp!: BiquadFilterNode;
  private padOsc: OscillatorNode[] = [];
  private propOsc: OscillatorNode | null = null;
  private propOsc2: OscillatorNode | null = null;
  private propFilter: BiquadFilterNode | null = null;
  /** Tonhöhenfaktor neu ausgelöster Effekt-Sounds (Zeitlupe 0,8) */
  private pitch = 1;
  private slow = false;
  private fast = false;
  private windLevel = 0.7;
  private windApplied = -1;
  private edgeDist = 99;
  private heightAbove = 0;
  private fallSpeed = 0;
  /** Zielwert des Effekt-Tiefpasses (Hz) – auch ohne AudioContext abfragbar (Tests) */
  fxLowpass = LP_OPEN;
  private lastBySource = new Map<string, number>();
  // ---- Stimmen ----
  readonly pool = new VoicePool();
  private sg: GainNode[] = [];
  private sp: StereoPannerNode[] = [];
  private ssrc: (AudioBufferSourceNode | null)[] = [];
  private sbus: (AudioNode | null)[] = [];
  private sLive: number[] = [];
  private lastV = new Map<string, number>();
  private kit: Kit = { c: null as unknown as BaseAudioContext, o: null as unknown as AudioNode, t: 0, z: null as unknown as AudioBuffer, r: Math.random, p: 1 };
  /** Klang-Bäckerei und gebackene Puffer (beim Offline-Rendern geteilt) */
  baker: Baker | null = null;
  bank = new Map<string, Baked>();
  /** letzte Auslösungen (Debug, K1): Ringpuffer */
  private log = Array.from({ length: TUNING.audio.voices.log }, () => ({ id: '', variant: -1, cls: 0, t: 0 }));
  private logN = 0;
  private fixed = 0;
  // ---- Musik ----
  readonly seq = new Sequencer(TUNING.audio.bake.seed);
  private mg: GainNode[] = [];
  private msrc: (AudioBufferSourceNode | null)[] = [];
  private mEnd: number[] = [];
  private padOn = false;
  // ---- Mischpult ----
  private dk: DuckIn = { attack: false, horn: false, impact: false, panel: false, pause: false, slow: false };
  private dOut = {} as DuckOut;
  private dLast = [0, 0, 0];
  private dRet = [1, 1, 0.3];
  private impactUntil = 0;
  private paused = false;
  private pauseT = 0;
  private gustT = 8;
  private gustOn = 0;
  private windPrev = 0.7;
  private scatT = 12;
  private scatLast = -1;
  // ---- Figur, Turm ----
  private jetOn = false;
  private jetLowAt = -Infinity;
  private jetEmptyAt = -Infinity;
  private starvedAt = -Infinity;
  // ---- M3: Kampf ----
  /** logischer Zustand (auch ohne AudioContext abfragbar): Trommel aktiv (Sturm), Horn klingt (Echtzeit-Ende) */
  drums = false;
  private drumFade = 0;
  private hornUntil = 0;
  private clock = 0;
  // ---- M3: Gleiter ----
  /** Fahrtwind-Anteil 0..1 (lauter Wind mit Gleiter-Tempo) */
  private flightWind = 0;
  /** M5 4.3: Fahrtwind-Zuschlag (Pegel, 0 = steht) */
  private travelWind = 0;
  /** Gleiter-Propeller hörbar (Tests) */
  propeller = false;
  /** M4: Kniff-Rolle in der Nähe (logisch zählbar, auch ohne AudioContext) */
  chimes = 0;

  /** QA M6 F2: kein (funktionierendes) Web-Audio – das Spiel läuft stumm weiter, start() versucht es nicht erneut */
  disabled = false;

  /** Muss nach einer Nutzerinteraktion aufgerufen werden. Wirft nie (Ton ist Beigabe, QA M6 F2). */
  start() {
    if (this.actx) { this.resumeSafe(this.actx); return; }
    if (this.disabled) return;
    const g = globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const AC = g.AudioContext ?? g.webkitAudioContext;
    if (typeof AC !== 'function') { this.disable('kein AudioContext'); return; }
    const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
    let ctx: AudioContext;
    try {
      ctx = new AC({ latencyHint: touch ? 'balanced' : 'interactive' });
      this.actx = ctx;
      this.build(ctx);
    } catch (e) {
      try { void this.actx?.close().catch(() => undefined); } catch { /* */ }
      this.actx = null; this.ctx = null;
      this.disable(String(e));
      return;
    }
    // erster Start einer Sitzung: Heimkehr-Motiv
    this.seq.motif();
    // M6 5.2/8.1: Bäckerei erst, wenn der Kontext läuft; Häppchen über requestIdleCallback (Ersatz setTimeout).
    // Ohne OfflineAudioContext bleibt alles live (Rückfall wie vor dem Backen).
    const OAC = (globalThis as { OfflineAudioContext?: typeof OfflineAudioContext }).OfflineAudioContext;
    if (typeof OAC !== 'function') return;
    const ric = (globalThis as { requestIdleCallback?: (f: () => void, o: { timeout: number }) => number }).requestIdleCallback;
    this.baker = new Baker((frames, rate) => new OAC(1, frames, rate), (f) => { if (ric) ric(f, { timeout: 40 }); else setTimeout(f, 0); });
    this.bank = this.baker.bank;
    const go = () => { if (ctx.state === 'running') { try { this.baker!.start(); } catch (e) { console.warn('[audio] Backen nicht möglich', e); } } };
    ctx.addEventListener('statechange', go);
    go();
  }
  private disable(why: string) {
    this.disabled = true;
    console.warn('[audio] Ton aus:', why);
  }
  /** resume()/suspend() ohne unbehandelte Ablehnung */
  private resumeSafe(ctx: AudioContext) { try { void ctx.resume().catch(() => undefined); } catch { /* */ } }
  private suspendSafe(ctx: AudioContext) { try { void ctx.suspend().catch(() => undefined); } catch { /* */ } }

  /** Graph auf einem (Offline-)Kontext aufbauen */
  build(ctx: BaseAudioContext) {
    this.ctx = ctx;
    const A = TUNING.audio, B = A.buses, L = A.limiter, E = A.echo;
    const G = (v: number, to?: AudioNode | AudioParam) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to as AudioNode); this.fixed++; return g; };
    const F = (type: BiquadFilterType, f: number, q: number, to?: AudioNode) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (to) n.connect(to); this.fixed++; return n; };
    const O = (type: OscillatorType, f: number, to?: AudioNode) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; if (to) o.connect(to); o.start(); this.fixed++; return o; };
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = L.thresholdDb; this.limiter.ratio.value = L.ratio; this.limiter.knee.value = L.knee;
    this.limiter.attack.value = L.attack; this.limiter.release.value = L.release;
    this.limiter.connect(ctx.destination);
    // Gleichanteil und Tiefstbass (unter dem, was Lautsprecher wiedergeben) vor dem Limiter entfernen
    this.master = G(this.busTarget('master'), F('highpass', A.dcCut, 0.7, this.limiter));
    this.fxOut = G(this.busTarget('fx'), this.master);
    this.fxDuck = G(1, this.fxOut);
    this.fxFilter = F('lowpass', this.fxLowpass, 0.5, this.fxDuck);
    this.fx = G(1, this.fxFilter);
    this.ui = G(B.ui, this.fxDuck);
    // Echo in der Weite (4.2): Verzögerung mit gefilterter Rückkopplung, zurück in den Effekt-Weg
    this.echoIn = G(E.send);
    const dl = ctx.createDelay(1); dl.delayTime.value = E.delay; this.fixed++;
    const elp = F('lowpass', E.lowpass, 0.5, this.fx);
    this.echoIn.connect(dl); dl.connect(elp); elp.connect(G(E.feedback, dl));
    this.fxEcho = G(1, this.fx); this.fxEcho.connect(this.echoIn);
    this.music = G(this.busTarget('music'), this.master);
    this.musDuck = G(1, this.music);
    this.musFilter = F('lowpass', LP_OPEN, 0.5, this.musDuck);
    this.musIn = G(1, this.musFilter);
    this.ambience = G(this.busTarget('ambience'), this.master);
    this.ambDuck = G(1, this.ambience);
    this.ambIn = G(1, this.ambDuck);
    this.noise = makeNoise(ctx, (Math.random() * 1e9) | 0);
    this.kit.c = ctx; this.kit.z = this.noise;
    const loop = (g: GainNode, out: AudioNode, n: number): Loop => { const l = { g, out, on: true, quiet: 0, v: g.gain.value, n, until: 0 }; g.connect(out); this.loops.push(l); return l; };
    const src = () => { const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(); this.fixed++; return s; };

    // Wind (6.4): eine Rauschquelle, drei Schichten Lee / Kante / Höhe, gemeinsame Böen-Verstärkung
    const wn = src();
    this.gust = G(1, this.ambIn);
    const bp = F('bandpass', 420, 0.6);
    const lfo = O('sine', 0.07); lfo.connect(G(260, bp.frequency));
    this.windFilter = bp;
    this.windGain = G(A.wind.leeStart);
    wn.connect(bp).connect(this.windGain).connect(this.gust);
    const W = A.wind;
    const ebp = F('bandpass', (W.edgeBand[0] + W.edgeBand[1]) / 2, W.edgeQ);
    O('sine', 0.05).connect(G((W.edgeBand[1] - W.edgeBand[0]) / 2, ebp.frequency));
    this.edge = loop(G(0), this.gust, 4);
    wn.connect(ebp).connect(this.edge.g);
    const hp = F('highpass', A.wind.heightHp, 0.5);
    this.height = loop(G(0), this.gust, 2);
    wn.connect(hp).connect(this.height.g);

    // Jetpack: Düse (tiefes Rauschen) + Blasebalg-Puls
    const J = A.jetpack;
    const pulse = G(1 - J.pulseDepth);
    O('sine', J.pulseHz).connect(G(J.pulseDepth, pulse.gain));
    src().connect(F('lowpass', 700, 0.7)).connect(pulse);
    this.jet = loop(G(0), this.fx, 6);
    pulse.connect(this.jet.g);

    // Generator-Summen
    this.hum = loop(G(0), this.ambIn, 4);
    O('sine', 58, this.hum.g); O('triangle', 116.5).connect(G(0.25, this.hum.g));
    // M9 13.2: Steigschlot – tiefes Fauchen (Rauschen durch Tiefpass, langsames Wogen)
    this.vent = loop(G(0), this.ambIn, 3);
    const vlp = F('lowpass', 240, 0.9);
    O('sine', 0.3).connect(G(70, vlp.frequency));
    src().connect(vlp).connect(this.vent.g);

    // Gegner (Feind = kalt): je Typ zwei Schleifen für die zwei nächsten, zweite leicht verstimmt
    const mk = (freqs: number[], type: OscillatorType, hz: number, depth: number, amp: boolean, lp: number) => {
      const a = G(amp ? 0.6 : 1), lg = G(depth), pan = ctx.createStereoPanner(), g = G(0);
      this.fixed++;
      O('sine', hz).connect(lg);
      if (amp) lg.connect(a.gain);
      for (const fr of freqs) { const o = O(type, fr, a); if (!amp) lg.connect(o.frequency); }
      a.connect(F('lowpass', lp, 0.7)).connect(g);
      pan.connect(this.fx);
      return { l: loop(g, pan, 7), pan };
    };
    this.sw = [mk([620, 655], 'sine', 9, 14, false, 4000), mk([603, 641], 'sine', 7.5, 12, false, 3600)];
    this.bo = [mk([48, 96.5], 'triangle', 1.5, 0.4, true, 400), mk([51, 102], 'triangle', 1.2, 0.4, true, 380)];

    // Gleiter-Propeller
    this.propFilter = F('lowpass', 500, 2);
    const pam = G(0.7);
    O('sine', 14).connect(G(0.3, pam.gain));
    this.propOsc = O('sawtooth', 70, pam); this.propOsc2 = O('triangle', 141, pam);
    this.prop = loop(G(0), this.fx, 6);
    pam.connect(this.propFilter).connect(this.prop.g);

    // Musik-Teppich (live, langlebig): drei Töne × zwei verstimmte Dreiecke, Tiefpass
    const P = TUNING.music.pad;
    this.padLp = F('lowpass', P.calmLp, 0.7);
    this.pad = loop(G(0), this.musIn, 8);
    this.padLp.connect(this.pad.g);
    this.padOsc = [];
    for (let i = 0; i < 6; i++) { const o = O('triangle', 146.8, this.padLp); o.detune.value = i & 1 ? P.detune : -P.detune; this.padOsc.push(o); }

    // Stimmen-Pool: je Platz Gain → Panorama → Bus (fest, keine Knoten je Auslösung außer der Quelle)
    for (let i = 0; i < this.pool.slots.length; i++) {
      const g = ctx.createGain(), p = ctx.createStereoPanner();
      g.connect(p); p.connect(this.fx);
      this.sg.push(g); this.sp.push(p); this.ssrc.push(null); this.sbus.push(this.fx); this.sLive.push(0);
    }
    for (let i = 0; i < TUNING.music.maxVoices; i++) { this.mg.push(G(0, this.musIn)); this.msrc.push(null); this.mEnd.push(0); }
    this.fixed -= TUNING.music.maxVoices;
    this.seq.resync();
    this.windApplied = -1;
    this.applyTime(0);
  }

  // ---------- Lautstärken, Busse, Hintergrund ----------

  /** Ziel-Gain eines Busses: Grundpegel × (Regler/100)² (wahrgenommen linear; 0 % = stumm) */
  private busTarget(bus: keyof Vol): number {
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
    const db = (g: GainNode | undefined) => (ctx && g ? Math.round(200 * Math.log10(Math.max(1e-6, g.gain.value))) / 10 : 0);
    const now = ctx ? ctx.currentTime : this.clock;
    let mv = this.padOn ? 3 : 0;
    for (const e of this.mEnd) if (e > now) mv++;
    let nodes = this.fixed;
    for (const l of this.loops) if (!l.on) nodes -= l.n;
    for (let i = 0; i < this.pool.slots.length; i++) if (this.pool.slots[i].end > now) nodes += this.ssrc[i] ? 3 : 8;
    for (const e of this.mEnd) if (e > now) nodes += 2;
    return {
      ctxState: this.actx ? this.actx.state : ctx ? 'offline' : this.disabled ? 'unavailable' : 'none',
      buses: {
        master: live(this.master, this.busTarget('master')), fx: live(this.fxOut, this.busTarget('fx')), ui: live(this.ui, TUNING.audio.buses.ui),
        music: live(this.music, this.busTarget('music')), ambience: live(this.ambience, this.busTarget('ambience')),
      },
      targets: { master: this.busTarget('master'), fx: this.busTarget('fx'), music: this.busTarget('music'), ambience: this.busTarget('ambience') },
      duck: { music: db(this.musDuck), ambience: db(this.ambDuck), fx: db(this.fxDuck) },
      filters: { fx: this.fxLowpass, music: this.slow ? TUNING.audio.slowMusic.lowpass : LP_OPEN },
      music: { state: this.seq.state as MusicState, voices: mv, bar: this.seq.bar, mode: this.seq.mode },
      nodes,
      voicesByClass: this.pool.byClass(now, [0, 0, 0, 0]),
      bake: this.baker ? { done: this.baker.done, seconds: this.baker.seconds, ms: this.baker.ms, maxMs: this.baker.maxMs, wall: this.baker.wall, n: this.baker.bank.size } : { done: false, seconds: 0, ms: 0, maxMs: 0, wall: 0, n: 0 },
      lastSounds: this.lastSounds(),
      loops: this.loops.filter((l) => l.on).length,
    };
  }

  /** letzte Auslösungen, älteste zuerst */
  lastSounds() {
    const n = Math.min(this.logN, this.log.length), out = [];
    for (let i = this.logN - n; i < this.logN; i++) out.push({ ...this.log[i % this.log.length] });
    return out;
  }

  /** M6 8.2: Seite versteckt → anhalten (außer „Ton im Hintergrund“); sichtbar und Spiel läuft → fortsetzen */
  setHidden(hidden: boolean, running: boolean) {
    const ctx = this.actx; if (!ctx) return;
    if (hidden) { if (!this.bgAudio && ctx.state === 'running') this.suspendSafe(ctx); }
    else if (running && ctx.state !== 'running') this.resumeSafe(ctx);
  }

  /** M6 8.1: nach einer Geste – gesperrter/unterbrochener Context versucht resume() (höchstens alle resumeRetry s) */
  unlock() {
    this.pauseT = 0;
    const ctx = this.actx; if (!ctx || ctx.state === 'running') return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const now = performance.now() / 1000;
    if (now - this.lastResume < TUNING.audio.resumeRetry) return;
    this.lastResume = now;
    this.resumeSafe(ctx);
  }

  /** M6 7.3: Probe-Klang auf genau diesem Bus beim Verschieben eines Reglers (höchstens alle previewInterval s) */
  probe(bus: keyof Vol) {
    if (!this.ctx) return;
    const now = performance.now() / 1000;
    if (now - this.lastProbe < TUNING.audio.previewInterval) return;
    this.lastProbe = now;
    if (bus === 'music') this.play('probe');
    else if (bus === 'ambience') this.play('gust');
    else this.play('click', 1, 0, 0, 1, -1, 0);
  }

  /** Pause (7.3: Musik/Ambiente −6 dB, nach 30 s Ton anhalten) und Tafeln/Einstellungen (Effekte −10 dB) */
  setPaused(paused: boolean, panel: boolean) {
    if (!paused && this.paused) this.pauseT = 0;
    this.paused = paused; this.dk.pause = paused; this.dk.panel = panel;
  }

  // ---------- Zeit ----------

  /** Zeitstufe für den Klang: Zeitlupe → Tiefpass 2200 Hz (Rampe 0,12 s), Tonhöhe 0,8, Wind −3 dB, Musik 1400 Hz −3 dB. */
  setTimeStep(step: 'slow' | 'normal' | 'fast') {
    const slow = step === 'slow', fast = step === 'fast';
    if (slow === this.slow && fast === this.fast) return;
    this.slow = slow; this.fast = fast;
    this.pitch = slow ? TUNING.time.slowPitch : 1;
    this.fxLowpass = slow ? TUNING.time.slowLowpassHz : LP_OPEN;
    this.dk.slow = slow; this.seq.slow = slow;
    this.applyTime(TUNING.time.rampTime);
  }

  private applyTime(ramp: number) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime, tc = Math.max(0.001, ramp / 3);
    this.fxFilter.frequency.cancelScheduledValues(t);
    this.fxFilter.frequency.setTargetAtTime(this.fxLowpass, t, tc);
    this.musFilter.frequency.cancelScheduledValues(t);
    this.musFilter.frequency.setTargetAtTime(this.slow ? TUNING.audio.slowMusic.lowpass : LP_OPEN, t, tc);
    this.windApplied = -1;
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

  // ---------- Stimmen ----------

  private record(id: string, variant: number, cls: number) {
    const e = this.log[this.logN++ % this.log.length];
    e.id = id; e.variant = variant; e.cls = cls; e.t = Math.round(this.clock * 1000) / 1000;
  }

  private busNode(b: Bus, echo: boolean): AudioNode {
    return b === 'fx' ? (echo ? this.fxEcho : this.fx) : b === 'ui' ? this.ui : b === 'amb' ? this.ambIn : b === 'mus' ? this.musIn : this.fxOut;
  }

  /**
   * Klang auslösen (5.3): gebacken (Variante ohne Wiederholung, Zufall auf Tonhöhe/Pegel) oder live (Rezept). Stimme aus dem
   * Pool nach Klasse; gleiche Art innerhalb mergeWindow wird zusammengefasst. v ≥ 0 erzwingt die Variante bzw. ist der
   * Parameter eines Live-Rezepts. Rückgabe: Platz oder −1.
   */
  play(id: string, gain = 1, pan = 0, delay = 0, rate = 1, cls = -1, v = -1, bus?: Bus): number {
    const rc = R[id]; if (!rc) return -1;
    const c = cls < 0 ? rc.c : cls, b = bus ?? rc.b, bk = this.bank.get(id);
    if (bk && v < 0) { v = pickVariant(bk.n, this.lastV.get(id) ?? -1, Math.random()); this.lastV.set(id, v); }
    else if (bk) v = Math.min(v, bk.n - 1);
    this.record(id, v, c);
    const ctx = this.ctx; if (!ctx) return -1;
    const now = ctx.currentTime, V = TUNING.audio.variation;
    let p = (b === 'fx' ? this.pitch : 1) * rate;
    if (bk && bk.n > 1 && b !== 'mus') { p *= 1 + (Math.random() * 2 - 1) * V.pitch; gain *= dbToGain((Math.random() * 2 - 1) * V.gainDb); }
    const dur = (bk ? bk.len : rc.l) / p + delay;
    const k = this.pool.alloc(now, c, id, gain, dur, this.clock);
    if (k === MERGE) {
      const m = this.pool.merged, s = this.pool.slots[m];
      s.boost += TUNING.audio.voices.mergeDbStep;
      this.sg[m].gain.setValueAtTime(s.level * dbToGain(s.boost), now);
      return m;
    }
    if (k === DROP) return -1;
    if (this.pool.victim >= 0) this.cull(this.pool.victim, now);
    const g = this.sg[k], out = this.busNode(b, !!rc.e);
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(gain, now);
    this.sp[k].pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
    if (this.sbus[k] !== out) { this.sp[k].disconnect(); this.sp[k].connect(out); this.sbus[k] = out; }
    const t = now + delay;
    if (bk) {
      const s = ctx.createBufferSource();
      s.buffer = bk.buf; s.playbackRate.value = p; s.connect(g); s.start(t, v * bk.len, bk.len);
      this.ssrc[k] = s;
    } else {
      const kit = this.kit;
      kit.o = g; kit.t = t; kit.p = p;
      rc.f(kit, v < 0 ? 0 : v);
      this.ssrc[k] = null; this.sLive[k] = now + dur;
    }
    return k;
  }

  /** verdrängte Stimme in cullFade ausblenden (Live-Stimmen bleiben bis zu ihrem Ende belegt) */
  private cull(i: number, now: number) {
    const f = TUNING.audio.voices.cullFade, g = this.sg[i].gain, s = this.ssrc[i];
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + f - 0.002);
    if (s) { try { s.stop(now + f); } catch { /* schon beendet */ } this.ssrc[i] = null; }
    else this.pool.slots[i].end = Math.max(this.pool.slots[i].end, this.sLive[i]);
  }

  /** aktive Effekt-Stimmen */
  get voiceCount() { return this.ctx ? this.pool.count(this.ctx.currentTime) : 0; }
  /** Signalhorn klingt gerade (Echtzeit) */
  get horn() { return this.clock < this.hornUntil; }

  /** Lautstärke nach Entfernung (linear-quadratisch bis 0 bei range); −1 = außer Hörweite */
  private att(dist: number, range: number): number {
    if (dist > range) return -1;
    const k = 1 - dist / range;
    return 0.15 + 0.85 * k * k;
  }
  private at(id: string, dist: number, pan: number, range: number, gain = 1, cls = -1) {
    const a = this.att(dist, range);
    if (a >= 0) this.play(id, a * gain, pan, 0, 1, cls);
  }

  // ---------- Schleifen ----------

  private lv(l: Loop, v: number, tc: number) {
    const ctx = this.ctx; if (!ctx) return;
    if (Math.abs(v - l.v) < 1e-4) return;
    l.v = v;
    if (v > 1e-4 && !l.on) { l.g.connect(l.out); l.on = true; }
    l.g.gain.setTargetAtTime(v, ctx.currentTime, tc);
    this.fadeUntil(l, ctx.currentTime, tc);
  }
  /** Review R3: frühester Zeitpunkt zum Abtrennen nach einem Ausblenden ab t mit Zeitkonstante tc */
  private fadeUntil(l: Loop, t: number, tc: number) {
    const q = dbToGain(TUNING.audio.quietDb);
    l.until = t + tc * Math.log(Math.max(1, Math.max(l.g.gain.value, l.v) / q));
  }

  setJetpack(on: boolean, fuel = 1) {
    if (on !== this.jetOn) { this.jetOn = on; this.play(on ? 'jetOn' : 'jetOff'); }
    const J = TUNING.audio.jetpack;
    if (on && fuel < J.lowFuel && this.clock - this.jetLowAt >= J.lowEvery) { this.jetLowAt = this.clock; this.play('jetLow'); }
    if (this.jet) this.lv(this.jet, on ? TUNING.audio.jetGain : 0, 0.06);
  }
  /** Sprung gehalten, aber leer: Stottern */
  jetEmpty() {
    if (this.clock - this.jetEmptyAt < TUNING.audio.jetpack.emptyEvery) return;
    this.jetEmptyAt = this.clock;
    this.play('jetEmpty');
  }

  /** Wind-Ambiente folgt wind(t) (0,4 … 1,0): lauter und heller; Fahrtwind teils in die Höhen-Schicht. */
  setWind(wind: number) {
    this.windLevel = wind;
    const ctx = this.ctx; if (!ctx || !this.windGain) return;
    const A = TUNING.audio, W = TUNING.wind, H = A.wind;
    const k = Math.max(0, Math.min(1, (wind - W.min) / (W.max - W.min)));
    const fw = this.flightWind * A.gliderWindGain + this.travelWind;
    const sl = this.slow ? dbToGain(A.slowWindDb) : 1;
    const lee = (A.windGainMin + (A.windGainMax - A.windGainMin) * k + fw * (1 - H.flightShare)) * sl;
    const key = lee + this.edgeDist * 1e-3 + this.heightAbove * 1e-4 + this.fallSpeed * 1e-5 + this.gustOn;
    if (Math.abs(key - this.windApplied) < 2e-4) return;
    this.windApplied = key;
    const t = ctx.currentTime;
    this.windGain.gain.setTargetAtTime(lee, t, 0.5);
    this.windFilter!.frequency.setTargetAtTime(H.leeHz + H.leeHzWind * k + H.leeHzFlight * this.flightWind + (this.gustOn ? H.gustBright : 0), t, 0.8);
    const e = Math.max(0, Math.min(1, 1 - this.edgeDist / H.edgeDist)) * (0.4 + 0.6 * k) * H.edgeGain * sl;
    const h = Math.max(0, Math.min(1, Math.max(this.heightAbove / H.heightFull, this.fallSpeed / H.fallFull))) * H.heightGain;
    this.lv(this.edge, e, 0.6);
    this.lv(this.height, (h + fw * H.flightShare) * sl, 0.5);
  }

  /** Lage der Hörposition: Abstand zum Inselrand (m), Höhe über dem Boden (m), Fallgeschwindigkeit (m/s, ≥ 0) */
  setWindPos(edgeDist: number, height: number, fall: number) {
    const q = (x: number, s: number) => Math.round(x * s) / s;
    this.edgeDist = q(Math.max(0, edgeDist), 4); this.heightAbove = q(Math.max(0, height), 2); this.fallSpeed = q(Math.max(0, fall), 1);
    this.setWind(this.windLevel);
  }

  /** Generator-Summen 0..1 (Nähe). */
  setHum(level: number) { if (this.hum) this.lv(this.hum, TUNING.audio.humGain * level, 0.3); }
  /** M9 13.2: Steigschlot läuft – Pegel 0..1 (Nähe × Erzeugungs-Anteil) */
  setVent(level: number) { if (this.vent) this.lv(this.vent, TUNING.audio.ventGain * level, 0.4); }
  /** M9 6.3: Klappe auf/zu */
  ventFlap(open: boolean, dist: number, pan: number) { const a = this.att(dist, TUNING.audio.hammerRange * 2); if (a >= 0) this.play('ventFlap', a, pan, 0, 1, -1, open ? 1 : 0); }
  /** M9 4.3: Steigstoß – Vorwarnung (Fauchen) bzw. Stoß (Wummern) an der nächsten Säule */
  emberPulse(blow: boolean, dist: number, pan: number) { this.at(blow ? 'pulseBlow' : 'pulseWarn', dist, pan, TUNING.audio.pulseRange); }
  /** M9 7.2: Aschesegler kippt in den Sturz (Pfeifen) */
  soarerDive(dist: number, pan: number) { if (this.gate('soarerDive')) this.at('soarerDive', dist, pan, TUNING.audio.bomberRange); }
  /** M9 7.2: Segelflattern eines kreisenden Seglers in der Nähe */
  soarerSail(dist: number, pan: number) { if (this.gate('soarerSail')) this.at('soarerSail', dist, pan, TUNING.audio.boltRange); }
  /** M9 7.2: Glutpfeil schlägt ein */
  dartImpact(dist: number, pan: number) { if (this.gate('dart')) this.at('dartImpact', dist, pan, TUNING.audio.explosionRange); }
  /** M9 8.2: Krampe krallt sich fest (Klack + Sirren) bzw. löst sich (Ratsche, fallend); zwei Varianten je Klang */
  clampLand(dist: number, pan: number) { if (!this.gate('clampLand')) return; const a = this.att(dist, TUNING.audio.explosionRange); if (a >= 0) this.play('clampLand', a, pan, 0, 1, -1, Math.random() < 0.5 ? 0 : 1); }
  clampFree(dist: number, pan: number) { const a = this.att(dist, TUNING.audio.explosionRange); if (a >= 0) this.play('clampFree', a, pan, 0, 1, -1, Math.random() < 0.5 ? 0 : 1); }
  /** M9 8.2: blockiertes Gebäude in der Nähe – stotterndes Brummen */
  clampStutter(dist: number, pan: number) { const a = this.att(dist, TUNING.audio.hammerRange * 2); if (a >= 0) this.play('clampStutter', a * 0.8, pan); }
  /** M9 7.3: Glutkern geborgen (true) bzw. geraubt (false) */
  coreChime(got: boolean) { this.play('coreChime', 1, 0, 0, 1, -1, got ? 1 : 0); }

  // ---------- M1/M2 ----------

  shot() { if (this.gate('shot')) this.play('shot'); }
  /** Automatik-Schuss: eigene, leisere Stimme (Klasse 3) */
  autoShot(dist: number, pan: number) { if (this.gate('autoShot')) this.at('autoShot', dist, pan, TUNING.audio.hammerRange * 2); }
  hit() { this.play('hit'); }
  click() { this.play('click', 0.8); }
  woodClick() { this.play('click'); }
  hammer(source: number, dist: number, pan: number) { if (this.gate('hammer' + source)) this.at('hammer', dist, pan, TUNING.audio.hammerRange); }
  bell() { if (this.gate('bell')) this.play('bell'); }
  demolish(dist: number, pan: number) { if (this.gate('demolish')) this.at('demolish', dist, pan, TUNING.audio.hammerRange * 1.5); }
  /** Zerstörung: wie Abriss, lauter. */
  destroyed(dist: number, pan: number) { this.demolish(dist * 0.6, pan); }
  file(source: number, dist: number, pan: number) { if (this.gate('file' + source)) this.at('file', dist, pan, TUNING.audio.hammerRange); }
  creak(dist: number, pan: number) { if (this.gate('creak')) this.at('creak', dist, pan, TUNING.audio.creakRange); }
  relic(glut: boolean) { this.play('relic', 1, 0, 0, 1, -1, glut ? 1 : 0); }
  paper() { this.play('paper'); }
  tick() { this.play('tick'); }
  leverClack() { this.play('lever'); }
  warnTick() { this.play('warnTick'); }
  throttle(circle: number, down: boolean) { this.play('throttle', 1, 0, 0, 1, -1, circle * 2 + (down ? 1 : 0)); }
  thunk() { this.play('thunk'); }
  deny() { this.play('deny'); }
  plop() { this.play('plop'); }
  timeChange(step: 'slow' | 'normal' | 'fast') { this.play('time', 1, 0, 0, 1, -1, step === 'slow' ? 0 : step === 'fast' ? 2 : 1); }
  /** Baubeginn: Holz setzt auf */
  buildStart(dist: number, pan: number) { this.at('buildStart', dist, pan, TUNING.audio.hammerRange); }

  // ---------- Figur ----------
  /** Schritt: 0 Gras, 1 Holz, 2 Fels */
  step(mat: number) { if (this.gate('step')) this.play(mat === 1 ? 'stepW' : mat === 2 ? 'stepR' : 'stepG', TUNING.audio.footsteps.gain); }
  land(hard: boolean) { this.play('land', hard ? 1 : 0.5, 0, 0, hard ? 0.85 : 1.1); }
  jump() { this.play('jump'); }
  fall() { this.play('fall'); }
  reentry() { this.play('reentry'); }

  // ---------- Energie, Turm ----------
  /** Speicher leer (lull = false) bzw. Flaute (true) */
  energyEmpty(lull: boolean) { this.play('empty', 1, 0, 0, 1, -1, lull ? 1 : 0); }
  domeFall() { this.play('domeFall'); }
  starved() {
    if (this.clock - this.starvedAt < 1 / TUNING.audio.starvedClickRate) return;
    this.starvedAt = this.clock;
    this.play('starved');
  }
  overheat() { this.play('overheat'); }
  turretReady() { this.play('ready'); }
  mount() { this.play('mount'); }

  // ---------- M3: Kampf, Musik ----------

  /**
   * M7 4.2: Sturm-Böe – die Böen-Schicht (6.4) steigt schon in der Vorwarnung an und hält bis zum Ende der Böe (len s), stärker als
   * die Ambiente-Böe (stormGustDb). Die zufällige Ambiente-Böe wartet so lange.
   */
  stormGust(len: number) {
    this.record('stormGust', -1, 3);
    const ctx = this.ctx;
    if (!ctx) return;
    const W = TUNING.audio.wind, now = ctx.currentTime;
    this.gustT = Math.max(this.gustT, len + W.gustEvery[0]);
    this.gustOn = len;
    const g = this.gust.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(dbToGain(W.stormGustDb), now, len * 0.3);
    g.setTargetAtTime(1, now + len, 0.6);
    this.windApplied = -1; this.setWind(this.windLevel);
  }

  /** Echtzeit fortschreiben: Trommel-Ausklang, Musik-Planung, Ducking, Böen, Streuklänge, stille Schleifen abtrennen. */
  update(realDt: number) {
    this.clock += realDt;
    const A = TUNING.audio;
    if (this.drumFade > 0) {
      this.drumFade -= realDt;
      if (this.drumFade <= 0) { this.drumFade = 0; this.drums = false; }
    }
    const ctx = this.ctx, act = this.actx;
    // Pause: nach suspendAfterPause s ohne Eingabe Ton anhalten (Akku); Fortsetzen über start()/unlock()
    if (this.paused) {
      this.pauseT += realDt;
      if (act && this.pauseT > A.suspendAfterPause && act.state === 'running') this.suspendSafe(act);
    }
    if (!ctx) { this.seq.advance(this.clock, TUNING.music.lookahead, NOOP); return; }
    const now = ctx.currentTime;
    if (act && act.state !== 'running') return;
    this.seq.advance(now, TUNING.music.lookahead, this.onNote);
    this.ducks(now);
    // Böen (6.4): alle 6–14 s; steigt wind(t) spürbar, kommt die nächste sofort
    const W = A.wind;
    if (realDt > 0 && (this.windLevel - this.windPrev) / realDt > W.gustRise && this.gustT > 0.5 && !this.gustOn) this.gustT = 0.5;
    this.windPrev = this.windLevel;
    this.gustT -= realDt;
    if (this.gustT <= 0 && !this.paused) {
      const len = W.gustLen[0] + Math.random() * (W.gustLen[1] - W.gustLen[0]);
      this.gustT = len + W.gustEvery[0] + Math.random() * (W.gustEvery[1] - W.gustEvery[0]);
      this.gustOn = len;
      const g = this.gust.gain;
      g.setTargetAtTime(dbToGain(W.gustDb), now, len * 0.25);
      g.setTargetAtTime(1, now + len, 0.6);
      this.record('gust', -1, 3);
      this.windApplied = -1; this.setWind(this.windLevel);
    }
    if (this.gustOn > 0) { this.gustOn -= realDt; if (this.gustOn <= 0) { this.gustOn = 0; this.windApplied = -1; this.setWind(this.windLevel); } }
    // Streuklänge (nie zweimal derselbe, im Kampf und in der Pause aus)
    this.scatT -= realDt;
    if (this.scatT <= 0) {
      const S = A.scatter;
      this.scatT = S.every[0] + Math.random() * (S.every[1] - S.every[0]);
      if (!this.drums && !this.paused) {
        const i = pickVariant(SCATTER.length, this.scatLast, Math.random());
        this.scatLast = i;
        this.play(SCATTER[i], S.gain, Math.random() * 1.6 - 0.8, 0, i === 3 ? 1.5 : 1, 3, -1, 'amb');
      }
    }
    // M6 8.3: Schleifen unter quietDb nach quietAfter s abtrennen
    const q = dbToGain(A.quietDb);
    for (const l of this.loops) {
      // Review R3: erst trennen, wenn auch der tatsächliche Pegel (Ausklang über setTargetAtTime) unter quietDb liegt
      if (l.on && l.v < q && now >= l.until && l.g.gain.value < q) { l.quiet += realDt; if (l.quiet > A.quietAfter) { l.g.disconnect(); l.on = false; l.quiet = 0; } }
      else l.quiet = 0;
    }
  }

  private duck(i: number, node: GainNode, db: number, tin: number, tout: number, now: number) {
    const last = this.dLast[i];
    if (Math.abs(db - last) < 0.05) return;
    const down = db < last;
    if (db < 0) this.dRet[i] = tout;
    node.gain.setTargetAtTime(dbToGain(db), now, (down ? tin : this.dRet[i]) / 3);
    this.dLast[i] = db;
  }

  /** Musik-Ereignis aus dem Sequenzer (ohne Allokation außer der Pufferquelle) */
  private onNote = (t: number, inst: number, a: number, b: number, c: number) => {
    const M = TUNING.music, ctx = this.ctx!;
    if (inst === PAD) {
      const P = M.pad, l = this.pad;
      if (b > 0) {
        for (let i = 0; i < 3; i++) {
          const s = this.seq.semis(a + 2 * i), w = ((s % 12) + 12) % 12 - 14, f = M.rootHz * Math.pow(2, w / 12);
          this.padOsc[2 * i].frequency.setTargetAtTime(f, t, 0.04);
          this.padOsc[2 * i + 1].frequency.setTargetAtTime(f, t, 0.04);
        }
        this.padLp.frequency.setTargetAtTime(c ? P.stormLp : P.calmLp, t, 0.6);
        if (!l.on) { l.g.connect(l.out); l.on = true; }
        l.v = MG.pad;
        l.g.gain.setTargetAtTime(MG.pad, t, P.swell / 3);
        this.padOn = true;
      } else {
        l.v = 0;
        l.g.gain.setTargetAtTime(0, t, P.release / 3);
        // Ausklang beginnt erst bei t (Vorlauf); bis dahin und bis er leise ist, bleibt der Teppich verbunden (Review R3)
        l.until = t + (P.release / 3) * Math.log(MG.pad / dbToGain(TUNING.audio.quietDb));
        this.padOn = false;
      }
      return;
    }
    if (inst === BELL) { this.play('bell', b, 0, Math.max(0, t - ctx.currentTime), M.rootHz * Math.pow(2, a / 12) / TUNING.audio.bellHz, 0, 0); return; }
    const id = NOTE_ID[inst];
    let v = 0, rate = 1;
    if (inst === PLUCK) { v = a > 1 ? 1 : 0; rate = Math.pow(2, (a - (v ? 7 : -5)) / 12); }
    else if (inst === FLUTE || inst === GLASS || inst === REED) rate = Math.pow(2, (a - 7) / 12);
    else if (inst === PULSE) rate = 0.7;
    else if (inst === CHIME) rate = Math.pow(2, (a - 31) / 12);
    else if (inst === HEART) rate = 0.6;
    else if (inst === DRUM || inst === BLOCK || inst === SHAKER) v = a;
    this.note(id, v, t, rate, b * NOTE_GAIN[inst], c * STEP);
  };

  /** Musikstimme: höchstens maxVoices − (Teppich ? 3 : 0) gleichzeitig; sonst verworfen */
  private note(id: string, v: number, t: number, rate: number, gain: number, len: number) {
    const ctx = this.ctx!, bk = this.bank.get(id), rc = R[id];
    let k = -1, act = this.padOn ? 3 : 0;
    for (let i = 0; i < this.mEnd.length; i++) { if (this.mEnd[i] > t) act++; else if (k < 0) k = i; }
    if (k < 0 || act >= TUNING.music.maxVoices) return;
    const g = this.mg[k].gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(gain, t);
    let end: number;
    if (bk) {
      const s = ctx.createBufferSource();
      s.buffer = bk.buf; s.playbackRate.value = rate; s.connect(this.mg[k]);
      s.start(t, v * bk.len, bk.len);
      end = t + bk.len / rate;
      if (len > 0) { g.setTargetAtTime(0, t + len, 0.06); end = Math.min(end, t + len + 0.35); s.stop(end); }
      this.msrc[k] = s;
    } else {
      const kit = this.kit;
      kit.o = this.mg[k]; kit.t = t; kit.p = rate;
      rc.f(kit, v);
      end = t + rc.l / rate;
      if (len > 0) { g.setTargetAtTime(0, t + len, 0.06); end = Math.min(end, t + len + 0.35); }
      this.msrc[k] = null;
    }
    this.mEnd[k] = end;
  }

  /** Kampftrommel/Sturm ab Vorwarnung; aus = klingt in drumFadeOut s aus. */
  setDrums(on: boolean) {
    if (on) { this.drums = true; this.drumFade = 0; }
    else if (this.drums && this.drumFade <= 0) this.drumFade = TUNING.audio.drumFadeOut;
    this.seq.storm(on, this.ctx ? this.ctx.currentTime : this.clock);
  }
  /** Sofort aus (Laden, Neubeginn): Musik beginnt wieder mit Drift. */
  stopDrums() { this.drums = false; this.drumFade = 0; this.seq.reset(); }
  /** Angriff läuft (Gegner unterwegs): Ambiente −4 dB, Musik −3 dB */
  setAttack(on: boolean) { this.dk.attack = on; }
  /** Herzstein schwach: Herzschlag im Sturm */
  setHeartLow(on: boolean) { this.seq.heartLow = on; }
  /** Fahrt (M5): längere Drift-Phrasen */
  setTravel(on: boolean) { this.seq.travel = on; }

  /** Sieg: Kernmotiv als Zupf + Glocke, danach Drift */
  victory() { this.drums = false; this.drumFade = 0; this.seq.victory(); this.record('victory', -1, 0); }
  /** Niederlage: Musik bricht nach einer Viertel ab, tiefer Glockenschlag, Wind bleibt; Stille bis zum Neubeginn */
  defeat() {
    this.drums = false; this.drumFade = 0;
    this.seq.defeat();
    this.record('defeat', -1, 0);
    const ctx = this.ctx; if (!ctx) return;
    const cut = ctx.currentTime + 2 * STEP;
    for (let i = 0; i < this.mEnd.length; i++) {
      if (this.mEnd[i] <= cut) continue;
      const g = this.mg[i].gain;
      g.cancelScheduledValues(cut); g.setTargetAtTime(0, cut, 0.015);
      const s = this.msrc[i]; if (s) { try { s.stop(cut + 0.1); } catch { /* schon beendet */ } }
      this.mEnd[i] = cut + 0.1;
    }
    this.pad.g.gain.cancelScheduledValues(cut); this.pad.g.gain.setTargetAtTime(0, cut, 0.05); this.pad.v = 0; this.padOn = false;
    this.play('bell', 1.4, 0, 2 * STEP, TUNING.music.defeatBellHz / TUNING.audio.bellHz, 0, 0, 'raw');
  }
  /** Heimkehr-Motiv (Ankunft an einem Wegpunkt) mit Glocke */
  homecoming() { this.seq.motif(); this.bell(); this.record('motif', -1, 1); }
  /**
   * M7 7.2: Funke in der Sturmlaterne – Glockenton n von 6 aus dem Heimkehr-Motiv (Motiv-Stufen nacheinander, danach eine Oktave
   * höher); Tonhöhe über die Tonleiter des Sequenzers
   */
  lanternBell(n: number) {
    const M = TUNING.music, k = Math.max(0, n - 1), step = M.motif[k % M.motif.length] + 7 * Math.floor(k / M.motif.length);
    const s = this.seq.semis(step + 7);
    this.play('bell', 0.9, 0, 0, M.rootHz * Math.pow(2, s / 12) / TUNING.audio.bellHz, 0, 0, 'ui');
  }
  /** Kniff gelernt: zwei Töne über dem Heimkehr-Motiv */
  kniffLearned() {
    const M = TUNING.music, top = M.motif[M.motif.length - 1] + 7;
    for (let i = 0; i < 2; i++) {
      const s = this.seq.semis(top + 1 + 2 * i);
      this.play('pluck', 0.7, 0, i * 0.18, Math.pow(2, (s - 7) / 12), 1, 1, 'ui');
    }
  }

  /** Ducking (7.2–7.4): Ziele aus dem Zustand; das Horn ruft es sofort auf (nicht erst im nächsten Bild) */
  private ducks(now: number) {
    const dk = this.dk;
    dk.horn = this.horn; dk.impact = this.clock < this.impactUntil;
    const d = duckTargets(dk, this.dOut);
    this.duck(0, this.musDuck, d.music, d.musicIn, d.musicOut, now);
    this.duck(1, this.ambDuck, d.amb, d.ambIn, d.ambOut, now);
    this.duck(2, this.fxDuck, d.fx, d.fxIn, d.fxOut, now);
  }

  /** Signalhorn: n Stöße à hornBlastTime (zwei leicht verstimmte Sägezähne, Tiefpass, Anschwellen). soft = 1 weicher Stoß, pitch = Tonhöhe. */
  hornBlast(n: number = TUNING.audio.hornBlasts, soft = false, pitch = 1) {
    const A = TUNING.audio;
    this.hornUntil = this.clock + n * (A.hornBlastTime + A.hornGap);
    this.record(pitch < 1 ? 'gateHorn' : 'horn', -1, 0);
    const ctx = this.ctx; if (!ctx) return;
    const t0 = ctx.currentTime;
    this.ducks(t0);
    const peak = soft ? 0.09 : 0.16;
    for (let i = 0; i < n; i++) {
      const t = t0 + i * (A.hornBlastTime + A.hornGap);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = A.hornLowpass * (soft ? 0.7 : 1) * pitch;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + A.hornAttack);
      g.gain.setValueAtTime(peak, t + A.hornBlastTime - 0.25); g.gain.exponentialRampToValueAtTime(0.0008, t + A.hornBlastTime);
      // Horn ist Spielinformation – unter „Effekte“, ohne Zeitlupen-Filter, unabhängig von „Musik“; etwas Echo in die Weite
      f.connect(g); g.connect(this.fxOut); g.connect(this.echoIn);
      for (const hz of A.hornHz) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz * pitch;
        o.connect(f); o.start(t); o.stop(t + A.hornBlastTime + 0.05);
      }
    }
  }
  /** M5: Torwache wächst – ein tiefer Horn-Stoß */
  gateHorn() { this.hornBlast(1, false, 0.75); }

  /**
   * Gegner-Schleifen: je Typ die zwei nächsten (Pegel 0..1 nach Nähe, Stereo-Lage); weitere Gegner heben die zweite Schleife als
   * Schwarm-Teppich an. Setzt außerdem „Angriff läuft“ (Ducking), sobald Gegner unterwegs sind.
   */
  setEnemyLoops(swarm: number, swarmPan: number, bomber: number, bomberPan: number, swarm2 = 0, swarm2Pan = 0, bomber2 = 0, bomber2Pan = 0, extra = 0) {
    const ctx = this.ctx; if (!ctx || !this.sw.length) return;
    const t = ctx.currentTime, E = TUNING.audio.enemyLoops;
    const carpet = Math.min(E.carpetMax, extra * E.carpetPer);
    this.lv(this.sw[0].l, E.swarmGain * swarm * swarm, 0.1);
    this.lv(this.sw[1].l, E.swarmGain * Math.max(E.second * swarm2 * swarm2, carpet * swarm), 0.15);
    this.lv(this.bo[0].l, E.bomberGain * bomber * bomber, 0.2);
    this.lv(this.bo[1].l, E.bomberGain * E.second * bomber2 * bomber2, 0.25);
    this.sw[0].pan.pan.setTargetAtTime(swarmPan, t, 0.1);
    this.sw[1].pan.pan.setTargetAtTime(swarm2Pan, t, 0.15);
    this.bo[0].pan.pan.setTargetAtTime(bomberPan, t, 0.2);
    this.bo[1].pan.pan.setTargetAtTime(bomber2Pan, t, 0.2);
  }

  bolt(dist: number, pan: number) { if (this.gate('bolt')) this.at('bolt', dist, pan, TUNING.audio.boltRange); }
  bombWhistle(fall: number, dist: number, pan: number) {
    if (!this.gate('bomb')) return;
    const a = this.att(dist, TUNING.audio.bomberRange);
    if (a >= 0) this.play('whistle', a, pan, 0, 1, -1, Math.round(fall * 10));
  }

  /**
   * Explosion: nah (< nearDist, Klasse 2) mit Druck; fern (Klasse 3) verzögert nach Schallgeschwindigkeit (höchstens maxDelay s),
   * dumpfer und leiser. big (Bomber) mit Metallklang. Nahe Explosionen (< duck.impact.dist) ducken die Musik kurz.
   */
  explosion(dist: number, pan: number, big = false) {
    if (!this.gate(big ? 'boom-big' : 'boom')) return;
    const A = TUNING.audio, a = this.att(dist, A.explosionRange);
    if (a < 0) return;
    const far = dist >= A.voices.nearDist, F = A.farExplosion;
    const delay = far ? Math.min(F.maxDelay, dist / F.soundSpeed) : 0;
    const g = a * (big ? 1.25 : 1) * (far ? dbToGain(F.db) : 1);
    this.play('boom', g, pan, delay, (far ? F.rate : 1) * (big ? 0.85 : 1), far ? 3 : 2);
    if (big) this.play('boomRing', a, pan, delay, 1, far ? 3 : 2);
    if (dist < A.duck.impact.dist) this.impactUntil = this.clock + A.duck.impact.hold;
  }

  /** Herzstein-Treffer mit Richtung (Panorama): tiefer Gong, duckt die Musik */
  heartHit(pan = 0) {
    if (!this.gate('heart')) return;
    this.play('heartHit', 1, pan);
    this.impactUntil = this.clock + TUNING.audio.duck.impact.hold;
  }
  heartLow() { this.play('heartLow'); }

  /** M5 4.3: Windrauschen steigt mit der Fahrt (speed m/s). Nur bei spürbarer Änderung neu setzen. */
  setTravelWind(speed: number) {
    const W = TUNING.audio.travelWindGain;
    const g = W.min + (W.max - W.min) * Math.max(0, Math.min(1, speed / W.atSpeed));
    if (Math.abs(g - this.travelWind) > 0.01 || (g === 0 && this.travelWind !== 0)) { this.travelWind = g; this.setWind(this.windLevel); }
  }

  ropeCreak() { if (this.gate('rope')) this.play('rope'); }
  snagClack() { this.play('snag'); }
  tradeClink() { this.play('trade'); }
  islandCreak() { if (this.gate('icreak')) this.play('islandCreak'); }
  kill() { this.play('kill'); }
  shieldPlop(dist = 0, pan = 0) { if (this.gate('shield')) this.at('shield', dist, pan, TUNING.audio.explosionRange); }
  /** M5 8.2: Plünderung – Funkenstrom */
  plunder() { this.play('plunder'); }

  // ---------- M3: Gleiter ----------

  /** Propeller-Surren (Tonhöhe ∝ Geschwindigkeit) und Fahrtwind; on = false blendet aus. speed01 = v / Boost-Geschwindigkeit. */
  setGlider(on: boolean, speed01: number) {
    this.propeller = on;
    const fw = on ? Math.max(0, Math.min(1, speed01)) : 0;
    if (Math.abs(fw - this.flightWind) > 0.02 || (!on && this.flightWind > 0)) { this.flightWind = fw; this.setWind(this.windLevel); }
    const ctx = this.ctx; if (!ctx || !this.propOsc) return;
    const t = ctx.currentTime, A = TUNING.audio;
    const f = (A.propHzMin + (A.propHzMax - A.propHzMin) * fw) * this.pitch;
    if (on) {
      this.propOsc.frequency.setTargetAtTime(f, t, 0.12);
      this.propOsc2!.frequency.setTargetAtTime(f * 2.02, t, 0.12);
      this.propFilter!.frequency.setTargetAtTime(400 + 900 * fw, t, 0.2);
    }
    this.lv(this.prop, on ? A.propGain * (0.6 + 0.4 * fw) : 0, 0.15);
  }

  gliderGun() { if (this.gate('gmg')) this.play('gmg'); }
  gliderBump() { this.play('gliderBump'); }
  gliderBoost() { if (this.gate('gboost')) this.play('gliderBoost'); }
  launch() { this.play('launch'); }
  gliderLand() { this.play('gliderLand'); }

  // ---------- M4 ----------
  scrollChime(dist: number, pan: number) { this.chimes++; this.at('scrollChime', dist, pan, TUNING.progress.scroll.chimeRange); }
  kniffFound() { this.play('kniff'); }
  hailFire(dist: number, pan: number) { if (this.gate('hail')) this.at('hailFire', dist, pan, TUNING.audio.explosionRange); }
  hailBurst(dist: number, pan: number) { if (this.gate('hailBurst')) this.at('hailBurst', dist, pan, TUNING.audio.explosionRange); }
  bombIntercept(dist: number, pan: number) { if (this.gate('intercept')) this.at('intercept', dist, pan, TUNING.audio.explosionRange); }

  // ---------- M7 Gewitter ----------
  /** Blitzmal: steigendes Knistern am Ziel */
  strikeWarn(dist: number, pan: number) { this.at('strikeWarn', dist, pan, TUNING.audio.explosionRange * 1.5); }
  /** Einschlag sofort; Donner nach Abstand / Schallgeschwindigkeit (nah sofort), ferner dumpfer */
  strike(dist: number, pan: number) {
    const S = TUNING.storm.strike;
    this.at('strike', dist, pan, TUNING.audio.explosionRange * 2);
    const far = Math.min(3, Math.floor(dist / 60));
    const delay = dist <= S.nearSound ? 0 : dist / S.sound;
    this.play('thunder', 0.9 * Math.max(0.35, 1 - dist / 400), pan * 0.5, delay, 1, -1, far);
  }
  rodCatch(dist: number, pan: number) { this.at('rodCatch', dist, pan, TUNING.audio.explosionRange * 1.5); }
  /** Kettenblitz: Sprung k höher */
  chain(dist: number, pan: number, hop = 0) {
    const a = this.att(dist, TUNING.audio.explosionRange * 1.5);
    if (a >= 0) this.play('chain', a, pan, hop * 0.07, 1 + hop * 0.12);
  }
  sparkDome() { this.play('sparkDome'); }
  // ---------- M7 Stufe 4: Sturmträger, Region, Epilog ----------
  /** Region (Lead-Stimme und Sturm-Puls) und Endkampf-Flag (Phase 3) für den Sequenzer */
  setMusicRegion(region: string, boss: boolean) { this.seq.region = region; this.seq.boss = boss; }
  /** M9 13.1: aktuelle Lead-Stimme (flute | glass | reed) */
  get musicLead(): string { return this.seq.leadName; }
  carrierHum(dist: number, pan: number) { this.at('carrierHum', dist, pan, TUNING.audio.carrierRange); }
  carrierCall() { this.play('carrierCall'); }
  /** M9 10: Glutesse – Ruf (erstes Atmen), Atemzug, Schlackenbogen und -mal, Erkalten */
  forgeCall() { this.play('forgeCall'); }
  forgeBreath(dist: number, pan: number) { const a = this.att(dist, TUNING.audio.carrierRange * 1.5); if (a >= 0) this.play('forgeBreath', Math.max(0.35, a), pan, 0, 1, 3); }
  slagThrow(dist: number, pan: number) { this.at('slagThrow', dist, pan, TUNING.audio.carrierRange); }
  slagTick(dist: number, pan: number) { this.at('slagTick', dist, pan, TUNING.audio.explosionRange); }
  forgeCool(dist: number, pan: number) { const a = this.att(dist, TUNING.audio.carrierRange * 2); if (a >= 0) this.play('forgeCool', Math.max(0.6, a), pan); }
  /** M9 10.3: Trommeln wegen des Atems aus (Debug) */
  get musicBreath(): boolean { return this.seq.breath; }
  /** M9 10.3 (V23): Atem der Esse – Trommeln aus bzw. an; align = Takt-Raster auf jetzt (Zyklusbeginn, nur bei Zeit 1×) */
  forgeRhythm(breath: boolean, align: boolean) {
    this.seq.breath = breath;
    if (align) this.seq.align(this.ctx ? this.ctx.currentTime + 0.02 : this.clock);
    this.record(breath ? 'forgeBreath' : 'forgeGlow', -1, align ? 1 : 0);
  }
  hatchOpen(dist: number, pan: number) { this.at('hatchOpen', dist, pan, TUNING.audio.carrierRange); }
  podDown(dist: number, pan: number, crash = false) { const a = this.att(dist, TUNING.audio.carrierRange * 1.5); if (a >= 0) this.play('podDown', Math.max(0.5, a), pan, 0, 1, -1, crash ? 1 : 0); }
  /** Epilog: Heimkehr-Motiv voll mit Glocke und Glas-Lead, danach 20 s Stille */
  epilog(reed = false) { this.drums = false; this.drumFade = 0; this.seq.breath = false; this.seq.epilog(reed); this.record('epilog', -1, reed ? 1 : 0); }
  /** Wetterleuchten: fernes, leises Grollen (Stufe ≥ 1) */
  sheetThunder(pan: number, delay: number) { this.play('thunder', 0.35, pan, delay, 1, 3, 3); }

}

const NOOP = () => {};
