/**
 * Alle Spielwerte an einem Ort. Einheiten: Meter, Sekunden, Grad (wo angegeben).
 * Änderungen nach Playtests hier vornehmen – nie als Magic Numbers im Code.
 */
export const TUNING = {
  physics: {
    fixedStep: 1 / 60,
    gravity: -24,
  },
  player: {
    radius: 0.35,
    halfHeight: 0.55,
    walkSpeed: 5.2,
    sprintSpeed: 8.5,
    /** Zeit von 0 auf Zielgeschwindigkeit am Boden */
    accelTime: 0.12,
    /** Zeit von voller Geschwindigkeit auf 0 am Boden */
    decelTime: 0.08,
    /** Anteil der Bodenkontrolle in der Luft (0..1) */
    airControl: 0.6,
    jumpHeight: 1.6,
    coyoteTime: 0.1,
    jumpBuffer: 0.12,
    turnSpeedDeg: 720,
    respawnDelay: 3,
    killY: -80,
  },
  jetpack: {
    /** Beschleunigung nach oben (zusätzlich zur Schwerkraft wird diese kompensiert) */
    thrust: 34,
    maxRiseSpeed: 6,
    fuelMax: 1,
    burnPerSec: 0.45,
    regenPerSec: 0.35,
    /** Verzögerung, bevor sich Treibstoff am Boden wieder auflädt */
    regenDelay: 0.4,
    /** Halten von Sprung ab dieser Zeit in der Luft aktiviert das Jetpack */
    holdThreshold: 0.15,
  },
  camera: {
    fovFoot: 62,
    fovTurret: 55,
    fovTurretZoom: 30,
    distance: 5.2,
    height: 1.6,
    shoulder: 0.6,
    minPitchDeg: -60,
    maxPitchDeg: 70,
    /** Federhärte der Kameraverfolgung (höher = straffer) */
    followSharpness: 14,
    transitionTime: 0.35,
    mouseSensitivity: 0.0022,
    gamepadSensitivity: 2.8,
    invertY: false,
  },
  turret: {
    interactRange: 2.6,
    maxYawSpeedDeg: 110,
    maxPitchSpeedDeg: 80,
    /** Trägheit: Zeitkonstante, mit der der Turm seine Drehrate aufbaut */
    inertia: 0.09,
    minPitchDeg: -25,
    maxPitchDeg: 55,
    fireInterval: 0.11,
    projectileSpeed: 140,
    projectileLife: 2.2,
    heatPerShot: 0.055,
    coolPerSec: 0.45,
    /** Unter diesem Wert ist ein überhitzter Turm wieder feuerbereit */
    overheatRecover: 0.35,
    recoilKickDeg: 0.6,
    aimSensitivity: 0.0018,
  },
  targets: {
    count: 7,
    respawnTime: 4,
    radius: 1.1,
    orbitMin: 45,
    orbitMax: 110,
  },
} as const;

export type Tuning = typeof TUNING;
