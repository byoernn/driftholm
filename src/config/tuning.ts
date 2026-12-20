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
    /** Kleine Abwärtsgeschwindigkeit am Boden, damit der Charakter-Controller Bodenkontakt/Rutschen erkennt (m/s) */
    groundStick: 0.6,
    /** Rapier-Charakter-Controller */
    controller: {
      /** Hautabstand zur Geometrie */
      offset: 0.02,
      autostepMaxHeight: 0.45,
      autostepMinWidth: 0.25,
      snapToGround: 0.35,
      maxSlopeClimbDeg: 50,
      minSlopeSlideDeg: 55,
      /** Bewegt sich der Spieler nach oben weniger als dieser Anteil der gewünschten Strecke, gilt die Decke als getroffen */
      ceilingHitRatio: 0.5,
    },
    /** Optik: Lauf-Wippen und Vorlage */
    walkBobFreq: 2.2,
    walkBobHeight: 0.06,
    walkBobFullSpeed: 3,
    leanPerSpeed: 0.015,
    leanMax: 0.15,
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
    /** Abstand zu Hindernissen beim Kamera-Raycast und Mindestabstand zur Figur */
    collisionPadding: 0.3,
    minDistance: 0.6,
    /** Kamera-Neigung nach dem Aussteigen aus einem Turm (rad) */
    exitPitch: -0.15,
    /** Kamera hinter/über dem Turm-Drehpunkt (m), normal und mit Zoom */
    turretOffsetUp: 2.0,
    turretOffsetBack: 6.0,
    turretZoomOffsetUp: 1.2,
    turretZoomOffsetBack: 2.6,
    /** Glättung der FOV-Annäherung außerhalb von Übergängen */
    fovSharpness: 10,
    /** Rückstoß-Kick (Abklingrate 1/s) und Screen Shake */
    kickDecay: 14,
    shakeDecay: 6,
    /** maximaler Zitterwinkel bei voller Shake-Stärke (rad) */
    shakeAngle: 0.03,
    shakePerShot: 0.12,
    shakePerHit: 0.2,
  },
  turret: {
    /** Horizontale Reichweite zum Besetzen, gemessen vom Sockelrand (baseRadius) */
    interactRange: 2.6,
    /** Bezugsradius des Sockels für die Reichweite */
    baseRadius: 1.4,
    /** Maximale Höhendifferenz Füße ↔ Sockelfuß zum Besetzen */
    interactMaxHeight: 2.5,
    /** Höhe des Dreh-/Kamerapunkts über dem Sockelfuß */
    pivotHeight: 2.2,
    /** Aussteigen: Abstand hinter dem Turm und Luft über dem Gelände */
    exitDistance: 2.4,
    exitClearance: 0.15,
    maxYawSpeedDeg: 110,
    maxPitchSpeedDeg: 80,
    /** Trägheit: Zeitkonstante, mit der der Turm seine Drehrate aufbaut */
    inertia: 0.06,
    /**
     * Verstärkung Winkel­fehler → Wunsch-Drehrate (1/s). Ausgelegt auf Dämpfung ζ ≈ 0,8:
     * ζ = 1 / (2·√(aimGain·inertia)) → aimGain = 1 / (4·0,8²·0,06) ≈ 6,5
     */
    aimGain: 6.5,
    minPitchDeg: -25,
    maxPitchDeg: 55,
    /** Mittlerer Schussabstand (≈ 9,1 Schuss/s); wird nicht auf 60-Hz-Schritte gerundet */
    fireInterval: 0.11,
    projectileSpeed: 140,
    projectileLife: 2.2,
    /** Sinkrate der Geschosse (m/s²) */
    projectileGravity: 2,
    /** 38 Schüsse bis Überhitzung → 37 · 0,11 s ≈ 4,07 s Dauerfeuer (A13: 4,0 ± 0,5 s) */
    heatPerShot: 0.027,
    /** Abkühlung erst, wenn so lange nicht gefeuert wurde */
    coolDelay: 0.35,
    /** 0,35 s + (1 − 0,35) / 0,65 = 1,35 s bis feuerbereit nach Überhitzung (A13: ≤ 1,5 s) */
    coolPerSec: 0.65,
    /** Unter diesem Wert ist ein überhitzter Turm wieder feuerbereit */
    overheatRecover: 0.35,
    recoilKickDeg: 0.6,
    /** Rohr-Rücklauf: Weg (m) und Rückstellrate (1/s) */
    recoilDistance: 0.25,
    recoilReturn: 6,
    aimSensitivity: 0.0018,
  },
  targets: {
    count: 7,
    respawnTime: 4,
    radius: 1.1,
    orbitMin: 45,
    orbitMax: 110,
    /** Trefferradius = radius · hitRadiusFactor (etwas großzügiger als das Modell) */
    hitRadiusFactor: 1.25,
  },
  touch: {
    /** Radius des virtuellen Sticks in px; Auslenkung darüber hinaus wird gekappt */
    stickRadius: 62,
    /** Tote Zone des Sticks (Anteil 0..1) */
    stickDeadzone: 0.12,
    /** Ab dieser Auslenkung (0..1) wird automatisch gesprintet */
    sprintThreshold: 0.92,
    /** Blickdrehung pro Pixel Wischen (Radiant) – zu Fuß */
    lookSensitivity: 0.0058,
    /** Zielen pro Pixel Wischen (Radiant) – im Turm, feiner */
    aimSensitivity: 0.0034,
    /** Anteil der Bildschirmbreite links, der den Stick startet */
    stickZone: 0.45,
  },
  render: {
    maxPixelRatio: 2,
    /** Smartphones: niedrigere Auflösung und Schattenkarte für flüssige Bildrate */
    maxPixelRatioTouch: 1.5,
    shadowMapSize: 2048,
    shadowMapSizeTouch: 1024,
  },
  debug: {
    /** Glättung der FPS-Anzeige (Anteil pro Frame) */
    fpsSmoothing: 0.05,
  },
} as const;

export type Tuning = typeof TUNING;
