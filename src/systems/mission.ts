import { TUNING, type WaveDef, type WaveReward } from '../config/tuning';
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
  | { kind: 'waveEnd'; wave: number; reward: WaveReward; timeout: boolean }
  | { kind: 'won' }
  | { kind: 'lost'; wave: number };

interface PendingSpawn { t: number; type: EnemyType; x: number; y: number; z: number; lateral: number; yaw: number; group: number }

export const WAVES: readonly WaveDef[] = TUNING.waves.list;

export class Mission {
  /** angehalten (Testmodus `?test`): Phasen-Timer laufen nicht */
  paused = false;
  /** Angriffszeit der laufenden Welle (s) */
  attackTime = 0;
  pending: PendingSpawn[] = [];
  events: MissionEvent[] = [];

  constructor(private sim: BaseSim, private combat: CombatSim) {}

  get data() { return this.sim.mission; }
  get phase(): MissionPhase { return this.sim.mission.phase; }
  /** laufende bzw. nächste Welle (1-basiert); 0 vor Welle 1 nur in calm vor dem ersten Angriff */
  get wave(): number {
    const d = this.sim.mission;
    if (d.phase === 'warning' || d.phase === 'attack' || d.phase === 'lost') return d.wavesDone + 1;
    return d.wavesDone;
  }
  get wavesTotal() { return WAVES.length; }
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
      for (const g of WAVES[this.sim.mission.wavesDone]?.groups ?? []) all += (g.swarmers * E.swarmer.hp + g.bombers * E.bomber.hp) * mul;
    } else if (ph === 'attack') {
      for (const e of this.combat.enemies) if (e.alive && e.wave === this.wave && !e.countedOut) near += e.hp;
      all = near;
      for (const p of this.pending) all += E[p.type].hp * mul;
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

  calmTime(wavesDone: number): number {
    const W = TUNING.waves;
    return (wavesDone === 0 ? W.calmFirst : W.calmBetween) * TUNING.mission.difficulty.calmMul;
  }

  private clearRun() { this.attackTime = 0; this.pending = []; }

  /** Vorwarnung der Welle n (1-basiert) beginnen. */
  startWarning(n: number) {
    const d = this.sim.mission;
    d.wavesDone = Math.max(0, Math.min(WAVES.length - 1, n - 1));
    d.phase = 'warning';
    d.timer = TUNING.waves.warningTime;
    this.clearRun();
    this.events.push({ kind: 'warning', wave: d.wavesDone + 1 });
  }

  /** Angriff der Welle n beginnen (Gruppen nach Zeitplan). */
  startAttack(n: number) {
    const d = this.sim.mission;
    d.wavesDone = Math.max(0, Math.min(WAVES.length - 1, n - 1));
    d.phase = 'attack';
    d.timer = TUNING.waves.attackTimeout;
    this.clearRun();
    this.pending = this.buildSpawns(WAVES[d.wavesDone]);
    this.events.push({ kind: 'attack', wave: d.wavesDone + 1 });
  }

  /** Debug startWave(n, opts): springt zur Vorwarnung (bzw. direkt zum Angriff) der Welle n. */
  startWave(n: number, opts: { skipWarning?: boolean; skipCalm?: boolean } = {}) {
    this.paused = false;
    if (opts.skipCalm === false) {
      const d = this.sim.mission;
      d.wavesDone = Math.max(0, Math.min(WAVES.length - 1, n - 1));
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
    if (phase === 'won') d.wavesDone = WAVES.length;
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
    const wave = d.phase === 'warning' || d.phase === 'attack' ? d.wavesDone + 1 : Math.min(WAVES.length, d.wavesDone + 1);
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
        // fällige Gruppen erscheinen; ist kein Platz (maxEnemies), warten sie
        while (this.pending.length > 0 && this.pending[0].t <= this.attackTime + 1e-9) {
          const p = this.pending[0];
          const id = this.combat.spawn(p.type, p.x, p.y, p.z, { wave, lateral: p.lateral, yaw: p.yaw });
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
    const reward = WAVES[d.wavesDone].reward;
    applyReward(this.sim, reward, wave);
    d.wavesDone = wave;
    this.clearRun();
    this.events.push({ kind: 'waveEnd', wave, reward, timeout });
    if (d.wavesDone >= WAVES.length) {
      d.phase = 'won'; d.timer = 0;
      this.events.push({ kind: 'won' });
    } else {
      d.phase = 'calm'; d.timer = this.calmTime(d.wavesDone);
    }
  }
}

/**
 * Belohnung einer Welle (M3 4.2): Energie (gedeckelt), Relikt als abgelegtes Relikt neben dem Herzstein (je Welle eigener Winkel,
 * sofort aufsammelbar – nie Ärger mit vollem Gürtel), Zeitreserve-Kapazität (Fortschritt, gedeckelt).
 */
export function applyReward(sim: BaseSim, r: WaveReward, wave: number) {
  if (r.kind === 'energy') sim.credit(r.amount);
  else if (r.kind === 'reserve') sim.reserveMax = Math.min(TUNING.time.reserve.maxCap, sim.reserveMax + r.amount);
  else if (parseRelicKey(r.key)) {
    const M = TUNING.mission;
    const a = (wave * M.rewardAngleStepDeg + M.rewardAngleOffsetDeg) * DEG;
    const R = M.rewardDistance;
    const x = Math.cos(a) * R, z = Math.sin(a) * R;
    // Boden voll (save.maxDropped): das älteste normale abgelegte Relikt weicht, die Belohnung geht nie verloren
    if (sim.dropped.length >= TUNING.save.maxDropped) {
      let i = sim.dropped.findIndex((d) => !d.reward);
      if (i < 0) i = 0;
      sim.dropped.splice(i, 1);
    }
    sim.dropped.push({ key: r.key as RelicKey, x, y: sim.groundAt(x, z) + TUNING.relics.floatHeight, z, age: TUNING.belt.dropPickupDelay, left: true, reward: true });
  }
}
