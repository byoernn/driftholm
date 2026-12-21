import { TUNING, type KniffId, type MissionId, type WaveDef, type WaveReward } from '../config/tuning';
import { DEG } from '../core/math';
import type { BaseSim, MissionPhase } from './base';
import { parseRelicKey, type RelicKey } from './types';
import type { CombatSim } from './combat';
import type { EnemyType } from './enemies';

/**
 * Mission „Erste Wacht“ (M3 4): Phasen calm → warning → attack → … → won bzw. lost, Wellen-Gruppen mit Zeitversatz,
 * Belohnungen, Checkpoint-Auslöser. Rein logisch; der gespeicherte Teil liegt in sim.mission, die Laufzeit der Welle hier.
 */
export type MissionEvent =
  | { kind: 'warning'; wave: number }
  | { kind: 'attack'; wave: number }
  | { kind: 'spawn'; wave: number; type: EnemyType; id: number; group: number }
  | { kind: 'waveEnd'; wave: number; rewards: readonly WaveReward[]; timeout: boolean; /** QA F7e: Kniffe dieser Welle, die wirklich eine Stufe gaben */ learned: readonly KniffId[] }
  | { kind: 'won' }
  | { kind: 'lost'; wave: number };

interface PendingSpawn { t: number; type: EnemyType; x: number; y: number; z: number; lateral: number; yaw: number; group: number }

/** Wellen von Mission 1 „Erste Wacht“ (M3 4.2) */
export const WAVES: readonly WaveDef[] = TUNING.waves.list;

export function isMissionId(v: unknown): v is MissionId {
  return typeof v === 'string' && (TUNING.missions.order as readonly string[]).includes(v);
}

/** M4 8: Wellenliste einer Mission */
export function missionWaves(id: string): readonly WaveDef[] {
  return id === 'm2' ? TUNING.missions.m2.list : WAVES;
}

/** Ruhezeit vor der ersten bzw. zwischen den Wellen einer Mission (s) */
export function missionCalm(id: string, wavesDone: number): number {
  const c = id === 'm2' ? TUNING.missions.m2 : TUNING.waves;
  return (wavesDone === 0 ? c.calmFirst : c.calmBetween) * TUNING.mission.difficulty.calmMul;
}

export function missionName(id: string): string {
  return id === 'm2' ? TUNING.missions.m2.name : TUNING.missions.m1.name;
}

/** Nächste Mission in der Folge oder null */
export function nextMission(id: string): MissionId | null {
  const o = TUNING.missions.order;
  const i = o.indexOf(id as MissionId);
  return i >= 0 && i + 1 < o.length ? o[i + 1] : null;
}

export class Mission {
  /** angehalten (Testmodus `?test`): Phasen-Timer laufen nicht */
  paused = false;
  /** Angriffszeit der laufenden Welle (s) */
  attackTime = 0;
  pending: PendingSpawn[] = [];
  events: MissionEvent[] = [];

  constructor(private sim: BaseSim, private combat: CombatSim) {}

  get data() { return this.sim.mission; }
  /** Wellenliste der laufenden Mission */
  get waves(): readonly WaveDef[] { return missionWaves(this.sim.mission.id); }
  get id(): string { return this.sim.mission.id; }
  get name(): string { return missionName(this.sim.mission.id); }
  get phase(): MissionPhase { return this.sim.mission.phase; }
  /** laufende bzw. nächste Welle (1-basiert); 0 vor Welle 1 nur in calm vor dem ersten Angriff */
  get wave(): number {
    const d = this.sim.mission;
    if (d.phase === 'warning' || d.phase === 'attack' || d.phase === 'lost') return d.wavesDone + 1;
    return d.wavesDone;
  }
  get wavesTotal() { return this.waves.length; }
  /** Gegner gelten als aktiv in warning/attack (Zeitsteuerung, autoSlow) */
  get enemiesActive() { const p = this.phase; return p === 'warning' || p === 'attack'; }
  /** verbleibende Räuber der laufenden Welle (existierend, nicht abgedreht, + noch nicht erschienene) */
  get enemiesLeft(): number {
    if (this.phase !== 'attack') return 0;
    return this.combat.count(this.wave, false) + this.pending.length;
  }

  /**
   * M3.1 Vorwarnung Stufe 2 (Spezifikation 6.4.2): verbleibende Trefferpunkte der laufenden Welle – alle (lebende Gegner, nicht
   * abgedreht, plus noch nicht erschienene; in der Vorwarnung die ganze kommende Welle) und davon schon erschienene – an die
   * Basis melden (je Schritt vor endStep).
   */
  reportThreat() {
    const ph = this.phase, E = TUNING.enemies, mul = TUNING.mission.difficulty.enemyHp;
    let all = 0, near = 0;
    if (ph === 'warning') {
      const w = this.waves[this.sim.mission.wavesDone];
      const hm = w?.hpMul ?? 1;
      for (const g of w?.groups ?? []) all += (g.swarmers * E.swarmer.hp + g.bombers * E.bomber.hp) * mul * hm;
    } else if (ph === 'attack') {
      for (const e of this.combat.enemies) if (e.alive && e.wave === this.wave && !e.countedOut) near += e.hp;
      all = near;
      const hm = this.waves[this.sim.mission.wavesDone]?.hpMul ?? 1;
      for (const p of this.pending) all += E[p.type].hp * mul * hm;
    }
    this.sim.reportThreat(all, near);
  }

  /** Frische Mission (Welle 0, calm 150 s). */
  reset() {
    const d = this.sim.mission;
    d.wavesDone = 0; d.phase = 'calm'; d.timer = this.calmTime(0);
    d.stats = { kills: 0, escaped: 0, lost: 0, time: 0 };
    this.clearRun();
  }

  calmTime(wavesDone: number): number { return missionCalm(this.sim.mission.id, wavesDone); }

  /** M4 8.3: Mission `id` mit Ruhe beginnen (Insel, Gürtel, Truhe, Kniffe, Energie bleiben). */
  begin(id: MissionId) {
    this.sim.mission.id = id;
    this.reset();
    this.paused = false;
  }

  private clearRun() { this.attackTime = 0; this.pending = []; }

  /** Vorwarnung der Welle n (1-basiert) beginnen. */
  startWarning(n: number) {
    const d = this.sim.mission;
    d.wavesDone = Math.max(0, Math.min(this.waves.length - 1, n - 1));
    d.phase = 'warning';
    d.timer = TUNING.waves.warningTime;
    this.clearRun();
    this.events.push({ kind: 'warning', wave: d.wavesDone + 1 });
  }

  /** Angriff der Welle n beginnen (Gruppen nach Zeitplan). */
  startAttack(n: number) {
    const d = this.sim.mission;
    d.wavesDone = Math.max(0, Math.min(this.waves.length - 1, n - 1));
    d.phase = 'attack';
    d.timer = TUNING.waves.attackTimeout;
    this.clearRun();
    this.pending = this.buildSpawns(this.waves[d.wavesDone]);
    this.events.push({ kind: 'attack', wave: d.wavesDone + 1 });
  }

  /** Debug startWave(n, opts): springt zur Vorwarnung (bzw. direkt zum Angriff) der Welle n. */
  startWave(n: number, opts: { skipWarning?: boolean; skipCalm?: boolean } = {}) {
    this.paused = false;
    if (opts.skipCalm === false) {
      const d = this.sim.mission;
      d.wavesDone = Math.max(0, Math.min(this.waves.length - 1, n - 1));
      d.phase = 'calm'; d.timer = this.calmTime(d.wavesDone);
      this.clearRun();
      return;
    }
    if (opts.skipWarning) this.startAttack(n); else this.startWarning(n);
  }

  /** Phase setzen (Debug setMissionPhase). */
  setPhase(phase: MissionPhase, timer?: number) {
    const d = this.sim.mission;
    if (phase === 'warning') { this.startWarning(d.wavesDone + 1); if (timer !== undefined) d.timer = timer; return; }
    if (phase === 'attack') { this.startAttack(d.wavesDone + 1); if (timer !== undefined) d.timer = timer; return; }
    d.phase = phase;
    this.clearRun();
    if (phase === 'calm') d.timer = timer ?? this.calmTime(d.wavesDone);
    else d.timer = timer ?? 0;
    if (phase === 'won') d.wavesDone = this.waves.length;
  }

  /** Spawn-Liste einer Welle: Gruppen in 220 m aus ihrer Richtung, Höhe 18–45 m, Formation quer zur Anflugrichtung. */
  buildSpawns(w: WaveDef): PendingSpawn[] {
    const W = TUNING.waves, S = TUNING.enemies.swarmer;
    const rng = this.combat.rng;
    const out: PendingSpawn[] = [];
    w.groups.forEach((g, gi) => {
      const a = g.dir * DEG;
      const ux = Math.cos(a), uz = Math.sin(a);
      const px = -uz, pz = ux;
      const hc = rng.range(W.spawnMinHeight + W.spawnHeightJitter, W.spawnMaxHeight - W.spawnHeightJitter);
      const yaw = Math.atan2(-uz, -ux);
      const half = (g.swarmers - 1) / 2;
      for (let i = 0; i < g.swarmers; i++) {
        const lat = (i - half) * S.formation;
        out.push({
          t: g.t, type: 'swarmer', x: ux * W.spawnDistance + px * lat, y: hc + rng.range(-W.spawnHeightJitter, W.spawnHeightJitter),
          z: uz * W.spawnDistance + pz * lat, lateral: lat, yaw, group: gi,
        });
      }
      // Bomber neben der Schwärmer-Reihe (abwechselnd links/rechts)
      const edge = half * S.formation + S.formation * 2;
      for (let i = 0; i < g.bombers; i++) {
        const lat = g.swarmers > 0
          ? (i % 2 === 0 ? 1 : -1) * (edge + Math.floor(i / 2) * S.formation * 2)
          : (i - (g.bombers - 1) / 2) * S.formation * 2;
        out.push({ t: g.t, type: 'bomber', x: ux * W.spawnDistance + px * lat, y: hc, z: uz * W.spawnDistance + pz * lat, lateral: lat, yaw, group: gi });
      }
    });
    out.sort((p, q) => p.t - q.t);
    return out;
  }

  /**
   * Herzstein auf 0 → Niederlage (auch bei angehaltener Mission) – nur in warning/attack; in calm/won kann er nicht
   * zerbrechen (Schaden dort auf minHpOutsideWave begrenzt). force (Debug): in jeder Phase.
   */
  checkLoss(force = false): boolean {
    const d = this.sim.mission;
    if (this.sim.heartHp > 0 || d.phase === 'lost') return false;
    if (!force && d.phase !== 'warning' && d.phase !== 'attack') return false;
    const wave = d.phase === 'warning' || d.phase === 'attack' ? d.wavesDone + 1 : Math.min(this.waves.length, d.wavesDone + 1);
    d.phase = 'lost';
    d.timer = 0;
    this.clearRun();
    this.events.push({ kind: 'lost', wave });
    return true;
  }

  /** Abschuss/Entkommen zählen (vom Aufrufer aus den Kampf-Ereignissen); ab der Niederlage eingefroren. */
  countKill() { if (this.phase !== 'lost') this.sim.mission.stats.kills++; }
  countEscaped(n = 1) { if (this.phase !== 'lost') this.sim.mission.stats.escaped += n; }

  step(h: number) {
    if (this.checkLoss()) return;
    const d = this.sim.mission;
    if (d.phase !== 'lost' && d.phase !== 'won') d.stats.time += h;
    if (this.paused) return;
    switch (d.phase) {
      case 'calm':
        d.timer -= h;
        if (d.timer <= 1e-9) this.startWarning(d.wavesDone + 1);
        break;
      case 'warning':
        d.timer -= h;
        if (d.timer <= 1e-9) this.startAttack(d.wavesDone + 1);
        break;
      case 'attack': {
        this.attackTime += h;
        d.timer = Math.max(0, TUNING.waves.attackTimeout - this.attackTime);
        const wave = d.wavesDone + 1;
        const hpMul = this.waves[d.wavesDone]?.hpMul;
        // fällige Gruppen erscheinen; ist kein Platz (maxEnemies), warten sie
        while (this.pending.length > 0 && this.pending[0].t <= this.attackTime + 1e-9) {
          const p = this.pending[0];
          const id = this.combat.spawn(p.type, p.x, p.y, p.z, { wave, lateral: p.lateral, yaw: p.yaw, hpMul });
          if (id < 0) break;
          this.pending.shift();
          this.events.push({ kind: 'spawn', wave, type: p.type, id, group: p.group });
        }
        if (this.attackTime >= TUNING.waves.attackTimeout - 1e-9) {
          // Timeout: Übrige drehen ab und gelten als entkommen; ausstehende Gruppen entfallen
          const n = this.combat.allLeave();
          this.countEscaped(n);
          this.pending = [];
          this.endWave(true);
        } else if (this.pending.length === 0 && this.combat.count(wave, false) === 0 && this.combat.projectiles(wave) === 0) {
          // Ende erst, wenn auch Bomben und Bolzen der Welle eingeschlagen bzw. verfallen sind (sonst Niederlage in calm möglich)
          this.endWave(false);
        }
        break;
      }
      default: break;
    }
  }

  private endWave(timeout: boolean) {
    const d = this.sim.mission;
    const wave = d.wavesDone + 1;
    const rewards = this.waves[d.wavesDone].rewards;
    const learned: KniffId[] = [];
    for (const r of rewards) if (applyReward(this.sim, r, wave) > 0 && r.kind === 'kniff') learned.push(r.id);
    d.wavesDone = wave;
    this.clearRun();
    this.events.push({ kind: 'waveEnd', wave, rewards, timeout, learned });
    if (d.wavesDone >= this.waves.length) {
      d.phase = 'won'; d.timer = 0;
      if (!this.sim.missionsWon.includes(d.id)) this.sim.missionsWon.push(d.id);
      this.events.push({ kind: 'won' });
    } else {
      d.phase = 'calm'; d.timer = this.calmTime(d.wavesDone);
    }
  }
}

/**
 * Belohnung einer Welle (M3 4.2, M4 8.1): Energie (gedeckelt), Relikt als abgelegtes Relikt neben dem Herzstein (je Welle eigener
 * Winkel, mehrere Relikte einer Welle versetzt, sofort aufsammelbar), Kniff (sofort gelernt). `reserve` (M3) gibt es nur noch für
 * alte Daten: lernt den Kniff Uhrfeder.
 */
export function applyReward(sim: BaseSim, r: WaveReward, wave: number): number {
  if (r.kind === 'energy') sim.credit(r.amount);
  else if (r.kind === 'reserve') return sim.learnKniff('reserve', 1, 'wave');
  else if (r.kind === 'kniff') return sim.learnKniff(r.id, 1, 'wave');
  else if (parseRelicKey(r.key)) {
    const M = TUNING.mission;
    // zweites Relikt derselben Welle (W5: Pylon + Truhenhaus) um einen halben Winkelschritt versetzt
    let k = 0;
    for (const d of sim.dropped) if (d.reward && d.rewardWave === wave) k++;
    const a = (wave * M.rewardAngleStepDeg + M.rewardAngleOffsetDeg + k * M.rewardAngleStepDeg * 0.5) * DEG;
    const R = M.rewardDistance;
    const x = Math.cos(a) * R, z = Math.sin(a) * R;
    // Boden voll (save.maxDropped): das älteste normale abgelegte Relikt weicht, die Belohnung geht nie verloren
    sim.pushDropped({ key: r.key as RelicKey, x, y: sim.groundAt(x, z) + TUNING.relics.floatHeight, z, age: TUNING.belt.dropPickupDelay, left: true, reward: true, rewardWave: wave });
  }
  return 0;
}
