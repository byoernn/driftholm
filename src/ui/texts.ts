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
      'graphics.quality': 'Qualität', 'graphics.scale': 'Auflösung', 'graphics.shadow': 'Schatten', 'graphics.fx': 'Effektdichte', 'graphics.fpsCap': 'Bildrate begrenzen', 'graphics.style': 'Grafikstil',
      'comfort.shake': 'Kamerawackeln', 'comfort.reduceMotion': 'Bewegung reduzieren', 'comfort.dimFlashes': 'Blitze dämpfen', 'comfort.hitStop': 'Treffer-Stopp',
      'comfort.showFps': 'FPS-Anzeige',
      'controls.swapSticks': 'Sticks tauschen', 'controls.invertPad': 'Kamera-Y umkehren (Gamepad)', 'controls.padDeadInner': 'Totzone',
      'controls.padCurve': 'Blick-Kurve', 'controls.padVibrate': 'Vibration (Gamepad)', 'controls.padGlyphs': 'Tasten-Zeichen',
      'touch.scale': 'Knopfgröße', 'touch.opacity': 'Deckkraft', 'touch.leftHanded': 'Linkshänder', 'touch.stickZone': 'Stick-Bereich', 'touch.vibrate': 'Vibration',
    } as Record<string, string>,
    sub: {
      'graphics.shadow': 'wirkt beim Schließen des Menüs',
      'graphics.fx': 'Funken, Rauch, Trümmer, Windlinien',
      'graphics.style': 'Neu: gebackene Texturen, detaillierte Modelle · Einfach: leichter, schneller Start',
      'comfort.reduceMotion': 'kein Wackeln, weniger Rückstoß, kein Kamerarollen',
      'controls.padDeadInner': 'beide Sticks, rund gemessen',
      'controls.padGlyphs': 'Auto erkennt die Controller-Familie',
      'touch.leftHanded': 'Stick rechts, Knöpfe links',
      'touch.stickZone': 'Anteil der Bildbreite für den Stick',
    } as Record<string, string>,
    // M6 Stufe 2: Steuerung (Belegen, Gamepad, Touch)
    heads: { kb: 'Tastatur & Maus', pad: 'Gamepad', padOpts: 'Gamepad: Sticks, Vibration, Glyphen', touch: 'Touch', glider: 'Gleiter' } as Record<string, string>,
    ctx: { all: 'Überall', foot: 'Zu Fuß', turret: 'Turm', glider: 'Gleiter', view: 'Bauansicht', menu: 'Menüs' } as Record<string, string>,
    actions: {
      moveForward: 'Vorwärts (Gleiter: Schub +)', moveBack: 'Rückwärts (Gleiter: Schub −)', moveLeft: 'Links (Gleiter: Kurve)', moveRight: 'Rechts (Gleiter: Kurve)',
      jump: 'Springen / Jetpack', sprint: 'Sprinten', interact: 'Benutzen', buildView: 'Bauansicht',
      beltSlot1: 'Gürtel 1', beltSlot2: 'Gürtel 2', beltSlot3: 'Gürtel 3', beltSlot4: 'Gürtel 4', beltSlot5: 'Gürtel 5', beltSlot6: 'Gürtel 6',
      beltSlot7: 'Gürtel 7', beltSlot8: 'Gürtel 8', beltPrev: 'Gürtel zurück', beltNext: 'Gürtel weiter',
      fire: 'Feuer', aim: 'Zoom', nextTurret: 'Nächster Turm', glideBoost: 'Boost', glideHome: 'Heimflug',
      viewPrev: 'Sockel zurück', viewNext: 'Sockel weiter', viewRelicPrev: 'Relikt zurück', viewRelicNext: 'Relikt weiter',
      drop: 'Ablegen', viewStoreToggle: 'Gürtel/Truhe', timeSlow: 'Zeitlupe', timeFast: 'Schnell', priorityNext: 'Vorrang wechseln', driveNext: 'Fahrthebel',
      pause: 'Pause', confirm: 'Bestätigen', cancel: 'Zurück', menuUp: 'Menü hoch', menuDown: 'Menü runter', menuLeft: 'Menü links', menuRight: 'Menü rechts',
      tabPrev: 'Reiter zurück', tabNext: 'Reiter weiter',
    } as Record<string, string>,
    /** Gamepad: Bewegungsfelder wirken nur im Gleiter (zu Fuß ist der Stick die Achse) */
    padActions: { moveForward: 'Schub +', moveBack: 'Schub −', moveLeft: 'Kurve links', moveRight: 'Kurve rechts' } as Record<string, string | undefined>,
    listen: 'Taste …',
    listenPad: 'Knopf …',
    listenHint: 'Taste drücken … (Esc bricht ab)',
    listenHintPad: 'Knopf drücken … (B bricht ab)',
    partner: (action: string, ctx: string) => `„${action}“ (${ctx})`,
    conflict: (key: string, partners: string[]) =>
      `${key} ist schon ${partners.length > 1 ? partners.slice(0, -1).join(', ') + ' und ' + partners[partners.length - 1] : partners[0]}. Tauschen?`,
    fixedConflict: (key: string, action: string) => `${key} ist fest „${action}“ – nicht belegbar.`,
    reserved: (key: string) => `${key} ist gesperrt.`,
    swap: 'Tauschen',
    abort: 'Abbrechen',
    ok: 'OK',
    slotMain: 'Haupt', slotAlt: 'Zweit',
    touchPreview: 'Layout ansehen',
    previewClose: 'Vorschau · Tippen schließt',
    previewInteract: 'Benutzen',
    padNonStandard: 'Controller ohne Standard-Belegung – Tasten bitte im Menü prüfen',
    hintsReset: 'Hinweise zurücksetzen',
    hintsResetDone: 'Hinweise erscheinen wieder',
    /** M8 Runde 10: Grafikstil */
    styleDefault: 'Standard',
    styleReload: 'Jetzt neu laden',
    styleReloadNote: 'Der Grafikstil wechselt nach dem Neuladen. Der Spielstand wird vorher gespeichert.',
    styleUrlNote: (s: string) => `Diese Sitzung ist per Adresse auf „${s}“ festgelegt (?art=…).`,
    styleFallbackToast: 'Grafikstil auf „Einfach“ gestellt – der neue Stil startet auf diesem Gerät zu langsam. Ändern unter Einstellungen › Grafik.',
    values: {
      gliderInvert: { true: 'Flugzeug (hoch = runter)', false: 'Direkt (hoch = hoch)' },
      autoLevel: { normal: 'Normal', strong: 'Stark', off: 'Aus' },
      quality: { auto: 'Auto', low: 'Niedrig', mid: 'Mittel', high: 'Hoch', custom: 'Eigene' },
      shadow: { 0: 'Aus', 1024: 'Weich', 2048: 'Scharf' },
      fx: { 0.5: 'Gering', 0.75: 'Normal', 1: 'Voll' },
      padCurve: { linear: 'Linear', standard: 'Standard', fine: 'Fein' },
      padGlyphs: { auto: 'Auto', xbox: 'A/B/X/Y', ps: 'L1/R1 · Punkte', neutral: 'Neutral (Punkte)' },
      touchVibrate: { off: 'Aus', light: 'Leicht', strong: 'Stark' },
      style: { neu: 'Neu', einfach: 'Einfach' },
    } as Record<string, Record<string, string>>,
    savedApart: 'Einstellungen sind getrennt vom Spielstand gespeichert – „Spiel neu“ ändert sie nicht.',
    version: 'Version',
  },
  /** Diagnosemodus (docs/specs/diagnose.md, TrueGames-Standard docs/diagnose.md Kap. 5.2, 10) */
  diag: {
    row: 'Diagnose',
    sub: 'technische Einträge für die Fehlersuche',
    askSub: 'Über die Adresse angefragt – zum Einschalten auf „An“ stellen',
    save: 'Diagnose-Datei speichern',
    band: (run: string) => `Diagnose aktiv · ${run}`,
    /** Marke im laufenden Touch-Spiel (ohne Knöpfe, tippdurchlässig) */
    bandMini: 'Diagnose',
    bandSave: 'Datei speichern',
    bandStop: 'Beenden',
    saved: { download: 'Datei gespeichert', saved: 'Datei gespeichert', app: 'An die App übergeben', sent: 'An die App übergeben',
      cancelled: 'Abgebrochen', too_large: 'Zu groß für die App', busy: 'App beschäftigt', error: 'Speichern fehlgeschlagen' } as Record<string, string>,
    /**
     * Datenschutztext nach Kap. 10 (Versand an den Diagnosedienst bei Cloudflare, höchstens 7 Tage). Angepasst nur: „keine
     * Spielstände“ statt „keine Partie-Codes“ (Driftholm hat keine), dazu Datei/App und Auto-Aus nach 24 h.
     */
    privacy: 'Diagnose (freiwillig, standardmäßig aus): Wenn du sie einschaltest, speichert das Spiel technische Einträge in diesem '
      + 'Browser, zum Beispiel Fehlermeldungen und Ladezeiten. Solange sie läuft, sendet es diese Einträge an den Diagnosedienst '
      + 'von TrueGames bei Cloudflare. Gespeichert sind nur eine zufällige Lauf-ID, die Version, der Browsertyp und die technischen '
      + 'Einträge. Keine IP-Adresse, keine Namen, keine Spielstände, keine Eingaben. Cloudflare löscht die Einträge nach höchstens '
      + '7 Tagen. Mit „Datei speichern“ sicherst du sie zusätzlich als Datei; in der TrueGames-App gehen sie an das '
      + 'Diagnoseprotokoll der App. Nach 24 Stunden schaltet sich die Diagnose selbst aus. „Beenden“ schaltet die Diagnose aus '
      + 'und löscht die Einträge in diesem Browser.',
  },
  pause: { settings: 'Einstellungen' },
  /** M6 14.3: Inhaltshinweis (Startbildschirm kurz, Info-Reiter ausführlich) */
  content: {
    short: 'Fantasy-Kämpfe gegen Flugmaschinen · kein Blut · Altersempfehlung ab 6 Jahren',
    long: 'Driftholm enthält Kämpfe in einer Fantasy-Welt: Du verteidigst deine Insel gegen Flugmaschinen, die explodieren, wenn sie '
      + 'getroffen werden. Es gibt kein Blut und keine Verletzungen. Die Spielfigur kann nur von der Insel fallen und kehrt sofort '
      + 'zurück. Keine Käufe, kein Chat, keine Datenübertragung – Spielstand und Einstellungen bleiben auf diesem Gerät (Ausnahme: die freiwillige Diagnose, siehe unten).',
    flashNote: 'Hinweis: Explosionen erzeugen kurze Lichtblitze; unter Komfort → „Blitze dämpfen“ lassen sie sich abschwächen.',
  },
} as const;
