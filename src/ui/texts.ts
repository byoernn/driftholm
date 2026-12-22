/**
 * M6: neue Texte gesammelt an einer Stelle (spätere Übersetzung, Spezifikation M6 1.2).
 */
export const TEXT = {
  settings: {
    title: 'Einstellungen',
    tabs: { sound: 'Klang', controls: 'Steuerung', camera: 'Kamera', graphics: 'Grafik', comfort: 'Komfort', info: 'Info' },
    back: 'Zurück',
    resetTab: 'Reiter zurücksetzen',
    resetAll: 'Alle Einstellungen zurücksetzen',
    ask: 'Wirklich?',
    yes: 'Ja',
    no: 'Nein',
    on: 'An',
    off: 'Aus',
    rows: {
      'audio.master': 'Gesamt', 'audio.fx': 'Effekte', 'audio.music': 'Musik', 'audio.ambience': 'Ambiente', 'audio.bgAudio': 'Ton im Hintergrund',
      'controls.gliderInvert': 'Gleiter-Nicken', 'controls.autoLevel': 'Gleiter: Auto-Ausrichten',
      'camera.sensMouse': 'Empfindlichkeit Maus', 'camera.sensPad': 'Empfindlichkeit Gamepad', 'camera.sensTouch': 'Empfindlichkeit Touch',
      'camera.turretAim': 'Zielen im Turm', 'camera.invertMouse': 'Y umkehren (Maus)', 'camera.invertTouch': 'Y umkehren (Touch)', 'camera.fovFoot': 'Sichtfeld zu Fuß',
      'graphics.quality': 'Qualität', 'graphics.scale': 'Auflösung', 'graphics.shadow': 'Schatten', 'graphics.fx': 'Effektdichte', 'graphics.fpsCap': 'Bildrate begrenzen',
      'comfort.shake': 'Kamerawackeln', 'comfort.reduceMotion': 'Bewegung reduzieren', 'comfort.dimFlashes': 'Blitze dämpfen', 'comfort.hitStop': 'Treffer-Stopp',
      'comfort.showFps': 'FPS-Anzeige',
    } as Record<string, string>,
    sub: {
      'graphics.shadow': 'wirkt beim Schließen des Menüs',
      'comfort.reduceMotion': 'kein Wackeln, weniger Rückstoß, kein Kamerarollen',
    } as Record<string, string>,
    hintsReset: 'Hinweise zurücksetzen',
    hintsResetDone: 'Hinweise erscheinen wieder',
    values: {
      gliderInvert: { true: 'Flugzeug (hoch = runter)', false: 'Direkt (hoch = hoch)' },
      autoLevel: { normal: 'Normal', strong: 'Stark', off: 'Aus' },
      quality: { auto: 'Auto', low: 'Niedrig', mid: 'Mittel', high: 'Hoch', custom: 'Eigene' },
      shadow: { 0: 'Aus', 1024: 'Weich', 2048: 'Scharf' },
      fx: { 0.5: 'Gering', 0.75: 'Normal', 1: 'Voll' },
    } as Record<string, Record<string, string>>,
    savedApart: 'Einstellungen sind getrennt vom Spielstand gespeichert – „Spiel neu“ ändert sie nicht.',
    version: 'Version',
  },
  pause: { settings: 'Einstellungen' },
  /** M6 14.3: Inhaltshinweis (Startbildschirm kurz, Info-Reiter ausführlich) */
  content: {
    short: 'Fantasy-Kämpfe gegen Flugmaschinen · kein Blut · Altersempfehlung ab 6 Jahren',
    long: 'Driftholm enthält Kämpfe in einer Fantasy-Welt: Du verteidigst deine Insel gegen Flugmaschinen, die explodieren, wenn sie '
      + 'getroffen werden. Es gibt kein Blut und keine Verletzungen. Die Spielfigur kann nur von der Insel fallen und kehrt sofort '
      + 'zurück. Keine Käufe, kein Chat, keine Datenübertragung – Spielstand und Einstellungen bleiben auf diesem Gerät.',
    flashNote: 'Hinweis: Explosionen erzeugen kurze Lichtblitze; unter Komfort → „Blitze dämpfen“ lassen sie sich abschwächen.',
  },
} as const;
