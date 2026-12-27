# Frontend-Review Coffeediary – Mobile First

Stand: 2026-12-27 · Commit `0dd3514` · Getestet lokal (`wrangler dev` + lokale D1 mit Seed-Daten, `DEV_USER_EMAIL`-Bypass) mit Playwright/Chromium als iPhone SE (375×667), Pixel 7 (412×915), Querformat (667×375) und Desktop (1280×800), dazu Lighthouse 12 (Mobile, simuliertes Slow-4G).

Screenshots und Skripte liegen in `/tmp/claude-0/s/243969478762/scratchpad/frontend-review/` (im Folgenden `SHOTS/` = `.../frontend-review/shots/`). Das Verzeichnis ist temporär: wer die Belege behalten will, muss sie vorher kopieren.

> **Umgesetzt (27.12.2026):** K1–K3, H1–H6, M1, M2, M4–M8 und N1–N7 sind mit der Überarbeitung „Flat White“ behoben. Die Befunde unten beschreiben den Stand *davor*, Datei- und Zeilenangaben passen deshalb nicht mehr zum aktuellen Code.
>
> Offen: **M3** nur teilweise (Manifest und Icons vorhanden, kein Offline-Betrieb/Service Worker) und **N8** (Eingaben gehen verloren, wenn die Session bei offenem Dialog abläuft).

## Zusammenfassung

Die Optik ist stimmig (warme Espresso-Palette, Fraunces + Manrope, Dark Mode funktioniert, Kontraste bestehen WCAG AA, kein horizontales Scrollen der Seite). Beim eigentlichen Job am Smartphone (schnell einen Bezug erfassen, einhändig, an der Maschine) gibt es aber echte Fehler:

1. **Zahlen mit Komma werden verfälscht**: „4,25“ im Mahlgrad wird als **425** gespeichert.
2. **Datenverlust und Datenmüll beim Anlegen**: Der Espresso-Dialog schließt bei „Speichern“ immer. Fehlt der Mahlgrad (versteckt im zugeklappten „Rezeptdetails“), geht die Eingabe ohne Meldung verloren. Leere Namen werden gespeichert.
3. **Mehrfachtipp legt Duplikate an**: Auf langsamem Netz entstanden durch dreimaliges Tippen drei Aufgüsse. Es gibt kein Lade-Feedback.
4. **Fehler sehen aus wie „keine Daten“**: Fällt die API aus, sieht man „Noch keine Espressi“. Offline erscheint der Login-Screen.
5. **Die Bezugs-Übersicht ist mobil kaum nutzbar**: Ratio, Output und „Übernehmen“ liegen rechts außerhalb des Bildschirms. Der Paginator ist nicht angebunden („0 of 0“, alle Zeilen werden gerendert). Die Spaltenköpfe sind nur Icons.
6. **Icons werden systemweit abgeschnitten** (Suffix-Icons in Formularen, Login-Schloss, Empty-State, FAB-„+“), weil das globale Material-Symbols-CSS keine Größe und Zeilenhöhe setzt.
7. **Performance**: Lighthouse Mobile 67, FCP 4,5 s, LCP 5,8 s. Größter Brocken ist der Material-Symbols-Font mit **368 KiB** (fast die Hälfte des Seitengewichts) bei `display=block`. Dazu kommen 106 KiB Google-Login-Script auf jeder Seite.

Lighthouse: Performance 67 · Accessibility 100 (automatisch prüfbare Regeln) · Best Practices 79 (nur HTTP lokal).

---

## Kritisch

### K1 – Dezimalkomma wird verschluckt, Werte werden um Faktor 10/100 verfälscht
**Wo:** alle Zahleneingaben, z. B. `src/app/espressos/new-extraction-dialog.component.ts:35-52`, `new-espresso-dialog.component.ts:51-69`, `handbrews/new-handbrew-pull-dialog.component.ts:55-67` (`type="number" inputmode="decimal"`).
**Beobachtet:** In Chromium (Locale de-DE) ergibt die Eingabe „4,25“ den Wert `"425"` und „36,5“ den Wert `"365"`. Die Felder bleiben gültig, Speichern ist aktiv. Auf iOS zeigt `inputmode="decimal"` bei deutscher Region nur ein Komma an. Safari macht daraus bei `type="number"` erfahrungsgemäß einen leeren Wert (dort nicht verifiziert).
**Warum mobil schlimm:** Auf deutschen Handys ist das Komma die Standardtaste. Der Mahlgrad (4,25) und der Output (36,5 g) sind genau die Werte mit Nachkommastellen. Der Fehler fällt nicht auf, die Historie ist danach falsch.
**Fix:** `type="text"` + `inputmode="decimal"` + eigenes Parsing, das `,` und `.` akzeptiert. Am besten als kleine Direktive oder ControlValueAccessor für alle Zahlenfelder:
```ts
// parse: '4,25' | '4.25' -> 4.25 ; '' -> null
const parseDe = (v: string) => {
  const n = Number(v.trim().replace(',', '.'));
  return v.trim() === '' || Number.isNaN(n) ? null : n;
};
```
```html
<input matInput type="text" inputmode="decimal" pattern="[0-9]+([.,][0-9]+)?" enterkeyhint="next" …>
```
Für ganze Zahlen (Sekunden, Aufgüsse) `inputmode="numeric" pattern="[0-9]*"`. Dazu `min`/Validierung, denn „-5“ wird aktuell als Bezugszeit akzeptiert.
**Beleg:** Skriptausgabe `after typing 4,25 value= "425"` (`frontend-review/icon.js`), `SHOTS/se-17-decimal-comma.png`.

### K2 – „Neuer Espresso“/„Neuer Handbrew“: Dialog schließt immer, Eingaben gehen still verloren, leere Datensätze möglich
**Wo:** `new-espresso-dialog.component.ts:78` (`mat-dialog-close` auf dem Speichern-Button) + `:112-131`. `handbrews/new-handbrew-dialog.component.ts:42` + `:71-76`.
**Beobachtet:**
- Name und Röster ausgefüllt, „Rezeptdetails“ nicht aufgeklappt, Speichern getippt: Der Dialog schließt, **es wird nichts gespeichert und es kommt keine Meldung** (`addEspresso()` bricht bei `grinder_setting == null` still ab). Espressi vorher/nachher: 4/4. `SHOTS/se-19-new-espresso-silent-drop.png`
- Leerer Name und leerer Röster mit Mahlgrad: Es wird ein Espresso mit `name:""` und `vendor:""` angelegt (`required` greift ohne `<form>` nicht). Dieser erscheint als leere Karte. `SHOTS/se-20-empty-name-espresso.png`, `SHOTS/se-29-dark.png` (unterste Karte)
- `create()` hat kein `catch`. Bei einem Fehler wird der Dialog trotzdem geschlossen, das Ergebnis ist eine unhandled rejection.
- Race-Condition: `afterClosed()` lädt die Liste sofort neu (`espressos.component.ts:161-163`), parallel zum noch laufenden POST. Lokal war der POST schneller, im Mobilfunknetz kann der neue Eintrag fehlen. (Strukturell, lokal nicht reproduziert.)
- Der Pflichtwert Mahlgrad steckt im **zugeklappten** Akkordeon „Rezeptdetails“. Niemand sieht, dass dort ein Pflichtfeld fehlt.
**Fix:** `mat-dialog-close` vom Speichern-Button entfernen. Ein echtes `<form>` mit Validierung bauen, Speichern deaktivieren, solange das Formular ungültig ist. Erst nach erfolgreichem `await create()` `dialogRef.close(true)` aufrufen und nur bei `true` neu laden. Mahlgrad nicht im Akkordeon verstecken: Er ist das wichtigste Feld. Die Defaults (18 g, 2,0, 25 s) können sichtbar bleiben, ohne dass man aufklappen muss.

### K3 – Doppelte Bezüge/Aufgüsse durch Mehrfachtippen, kein Lade-Feedback
**Wo:** `new-extraction-dialog.component.ts:67,166-193`, `new-handbrew-pull-dialog.component.ts:75-80,157-182`, die Edit-Dialoge.
**Beobachtet:** Mit 1,5 s Latenz auf POST (typisch im Keller-WLAN oder bei Edge-Verbindung) entstanden durch drei Tipps auf „Speichern“ **3 Aufgüsse** (vorher 0, nachher 3). Während des Speicherns ändert sich am Button nichts. `SHOTS/se-21-saving-no-feedback.png`
**Warum mobil schlimm:** Wenn nichts passiert, tippt man erneut. Duplikate verfälschen die Statistik und lassen sich in der App nicht löschen (es gibt kein Löschen für Bezüge).
**Fix:** Ein `saving = signal(false)`. Den Button währenddessen deaktivieren und Spinner oder Text („Speichert…“) zeigen. Früh abbrechen mit `if (this.saving()) return;`. Den Button innerhalb des `<form>` als `type="submit"` führen und **nicht zusätzlich** `(click)="onSubmit()"` binden (aktuell zwei Wege: `ngSubmit` per Enter und `click`).

---

## Hoch

### H1 – Ladefehler werden als leerer Zustand angezeigt, offline erscheint der Login
**Wo:** `espressos.component.ts:175-178`, `handbrews.component.ts:176-179`, beide Archive (`catch { list = [] }`). `backend/espressos.api.ts:53-60` / `handbrews.api.ts:46-53` (Fehler werden zu `[]`). `services/auth.service.ts:52-56` (jeder Fehler bei `/api/me` führt zu „nicht eingeloggt“).
**Beobachtet:** Bei einer 503 von `/api/espressos` sieht man „Noch keine Espressi. Tippe auf + Neu“ (`SHOTS/se-23-load-error-looks-empty.png`). Die Bezugs-Übersicht zeigt nur Kopfzeile und „0 of 0“ (`SHOTS/se-24-overview-error.png`). Bei abgebrochener Verbindung zu `/api/me` kommt „Login erforderlich“ (`SHOTS/se-32-offline-shows-login.png`).
**Warum mobil schlimm:** Schlechtes Netz ist auf dem Handy normal. Man glaubt, die Daten seien weg, oder legt Espressi doppelt an.
**Fix:** Drei Zustände unterscheiden: `loading | error | data`. Ein Fehlerblock mit „Keine Verbindung zum Server“ und einem „Erneut versuchen“-Button. Im `AuthService` nur bei HTTP 401 auf ausgeloggt setzen, bei `status === 0` oder 5xx einen Offline-Hinweis mit Retry zeigen. Die API-Methoden sollen Fehler nicht zu `[]` umbiegen.

### H2 – Bezugs-/Aufguss-Übersicht: wichtigste Spalten außerhalb des Bildschirms, Paginator tot, Spalten unbeschriftet
**Wo:** `espressos/extraction-overview.component.ts:26-88,168-176`, `handbrews/handbrew-pulls-overview.component.ts:34-83,166-174`.
**Beobachtet:**
- Auf 375 px und 412 px ist die Tabelle 535 px breit. **Ratio, Output und „Übernehmen“ sind nur per horizontalem Wischen erreichbar** (`SHOTS/se-10-extractions.png`, `SHOTS/p7-10-extractions.png`, `SHOTS/se-27-extractions-scrolled-right.png`). Ausgerechnet die Ratio ist die Kennzahl, um die es beim Einstellen geht.
- `<mat-paginator>` ist nie mit `dataSource.paginator` verbunden: Alle 18 Zeilen werden gerendert, darunter steht „0 of 0“ (englisch).
- Spaltenköpfe sind reine Icons. Screenreader lesen „calendar_today, settings, scale, timer, double_arrow …“ vor (Ligatur-Text). Sehende müssen die Bedeutung von „»“ oder Waage erraten.
- Der Name des Espressos fehlt: Die Seite heißt nur „Bezüge“.
- Kein Lade- und kein Leerzustand. Die `queryParams`-Subscription wird nie beendet (`ngOnInit` ohne `takeUntilDestroyed`).
**Fix (mobile first):** Statt einer Tabelle eine kompakte Liste, eine Zeile pro Bezug, ohne Horizontal-Scroll:
```
18.12.  Mahlgrad 4,5 · 18 g → 33 g · 25 s        1:1,83  [⋮]
```
Datum und Ratio groß, Rest als Sekundärzeile, „Als Rezept übernehmen“ im ⋮-Menü. Wenn es bei `mat-table` bleibt: auf < 600 px nur Datum, Mahlgrad, Zeit, Ratio zeigen, Text-Header („Mahlgrad“ statt Icon), `@ViewChild(MatPaginator)` → `dataSource.paginator`, `MatPaginatorIntl` auf Deutsch. Den Espresso-Namen in den Titel aufnehmen.

### H3 – Systematisch abgeschnittene Icons (Material Symbols ohne Größe und Zeilenhöhe)
**Wo:** `src/styles.scss:90-101`. Der globale Override setzt nur `font-family`, aber weder `font-size: 24px` noch `line-height: 1`. In Form-Field-Suffixen erben die Icons `font-size: 16px; line-height: 0` und `overflow: hidden`.
**Beobachtet:** Suffix-Icons in allen Dialogen sind halb abgeschnitten (Timer, Waage, Output, Zahnrad sind unkenntlich), siehe `SHOTS/se-zoom-suffix-icon.png`, `SHOTS/se-06-extraction-dialog.png`, `SHOTS/se-14-pull-dialog.png`. Beim Login-Schloss fehlt der Bügel (`SHOTS/se-31-login.png`). Das `coffee_maker`-Icon im Empty State ist verstümmelt (`SHOTS/se-23-…`). Das „+“ im FAB ist zu klein und sitzt zu hoch (`SHOTS/se-03-espressos.png`).
**Fix:**
```scss
mat-icon, .mat-icon {
  font-family: 'Material Symbols Rounded';
  font-size: 24px;
  line-height: 1;
  overflow: visible;
}
```
Besser noch per `MatIconRegistry.setDefaultFontSetClass('material-symbols-rounded')` in `app.config.ts`. Dann kann das `!important` weg, und Material setzt die Maße selbst.

### H4 – Dialoge auf dem Handy: Titel ohne Abstand, schiefe Buttons, Speichern unter der Tastatur
**Wo:** `new-extraction-dialog.component.ts:27` (`MatDialogTitle` fehlt in `imports`, deshalb ist `h2 mat-dialog-title` ohne Padding). `src/styles.scss:116-139`.
**Beobachtet:**
- „Bezug erfassen“ klebt am linken Rand (x = 0), `SHOTS/se-06-extraction-dialog.png`.
- Im Vollbild-Dialog ist „Speichern“ 8 px nach rechts versetzt und ragt bis an den Rand. Ursache ist MDCs `button + button { margin-left: 8px }`, das `margin: 0` nicht überschreibt (gemessen: Abbrechen x = 16, Speichern x = 24, je 343 px breit).
- Die Aktionen liegen in der Mitte des Vollbilds (y ≈ 470–590 px), darunter ist leerer Raum. Bei geöffneter Tastatur (iPhone SE ca. 260–300 px hoch) liegt **Speichern verdeckt unter der Tastatur**. Man muss erst die Tastatur schließen und dann tippen. Simulation: `SHOTS/se-28-keyboard-open-sim.png` (dort passt es nur, weil die Simulation den Layout-Viewport verkleinert. Chrome Android verkleinert per Default nur den visuellen Viewport).
- Querformat (667 × 375, breiter als 600 px): kein Vollbild, Titel abgeschnitten bzw. ragt über den oberen Rand, Inhalt scrollt in einem 250 px hohen Fenster (`SHOTS/land-06-…`, `SHOTS/land-09-…`).
- `height: 100vh` statt `100dvh`: Auf iOS liegt der untere Teil hinter der Browserleiste.
**Fix:**
```scss
@media (max-width: 600px), (max-height: 500px) {
  .cd-dialog { width: 100vw !important; max-width: 100vw !important; height: 100dvh; }
  .cd-dialog .mat-mdc-dialog-surface { border-radius: 0; display: flex; flex-direction: column; }
  .cd-dialog .mat-mdc-dialog-content { flex: 1; max-height: none; }
  .cd-dialog .mat-mdc-dialog-actions {
    position: sticky; bottom: 0; background: var(--mat-sys-surface);
    padding-bottom: max(16px, env(safe-area-inset-bottom));
    .mat-mdc-button-base + .mat-mdc-button-base { margin-left: 0; }
  }
}
```
Dazu in `index.html` `interactive-widget=resizes-content` im Viewport-Meta, damit Android den Layout-Viewport bei offener Tastatur verkleinert und die sticky Aktionsleiste über der Tastatur bleibt. `MatDialogTitle` importieren. Zusätzlich `enterkeyhint="next"`/`"done"` setzen, damit die Enter-Taste der Tastatur zum nächsten Feld springt bzw. speichert.

### H5 – Bezug erfassen: Platzhalter sieht aus wie ein Wert, keine sinnvollen Vorbelegungen
**Wo:** `new-extraction-dialog.component.ts:35,40` (`placeholder="28"`/`"36"`). `new-handbrew-pull-dialog.component.ts:37-67`.
**Beobachtet:** Nach dem Öffnen steht in „Bezug (s)“ eine „28“ in fast derselben Farbe wie echte Werte (`SHOTS/se-06-extraction-dialog.png`). Speichern ist trotzdem deaktiviert, und es gibt keinen Hinweis auf den Grund. Beim Aufguss-Dialog ist nichts vorbelegt, obwohl die Karte den letzten Aufguss kennt (`lastPull`).
**Warum mobil schlimm:** Jedes Feld, das man nicht tippen muss, spart an der Maschine Zeit. Ein Platzhalter, der wie ein Wert aussieht, führt zu „Warum geht Speichern nicht?“.
**Fix:** Echte Vorbelegung aus dem letzten Bezug (Zeit, Output, Mahlgrad, Bohnen) bzw. aus dem letzten Aufguss (Rezept, Mahlgrad, Aufgüsse, Menge). Dann reicht oft ein einziges geändertes Feld. Platzhalter weglassen oder als `mat-hint` („zuletzt: 28 s“). Fehlende Pflichtfelder nach dem ersten Speicherversuch per `mat-error` markieren, statt den Button kommentarlos zu deaktivieren.

### H6 – Bezugszähler bleibt nach dem Speichern veraltet
**Wo:** `espressos.component.ts:184-197`. `openExtractionDialog` wertet `afterClosed()` nicht aus.
**Beobachtet:** Nach dem Speichern eines Bezugs für „Brazil Santos“ zeigt die Karte weiter „1“ statt „2“ (`frontend-review/func.js`, Ausgabe `A badge after save: "local_cafe\n1"`, `SHOTS/se-18-after-pull-save.png`).
**Fix:** `afterClosed().subscribe(r => r && this.extractEspressos())`, besser noch nur den einen Espresso lokal aktualisieren (Signal-Update), damit Liste, Scrollposition und aufgeklapptes Panel erhalten bleiben. Aktuell ersetzt jedes `loading = true` die ganze Liste durch einen Spinner. Das bedeutet Sprung nach oben und zugeklappte Karte.

---

## Mittel

### M1 – Lange Espresso-Namen werden im Karten-Header abgeschnitten
**Wo:** `src/styles.scss:160-164` (`header-collapsed/expanded-state-height: 64px`), `espresso-card.component.ts:16`.
**Beobachtet:** „Ethiopia Yirgacheffe Natural Kochere“ bricht auf 375 px in drei Zeilen um und wird oben und unten vom 64-px-Header beschnitten (`SHOTS/se-03-espressos.png`). Der Röster wird mit „Bonanza C…“ abgeschnitten, auf dem Handy ist er nie vollständig lesbar.
**Fix:** Header-Höhe auf `auto` mit `min-height: 64px` und `padding-block: 12px`. Titel auf 2 Zeilen begrenzen (`-webkit-line-clamp: 2`). Auf < 600 px den Röster **unter** den Namen setzen (Header als Spalte) statt daneben. Den vollen Röster im aufgeklappten Bereich zeigen.

### M2 – Navigation: Hamburger oben links, Toolbar scrollt weg, Footer kostet Platz
**Wo:** `ui/app-toolbar.component.ts:23-51`, `ui/app-footer.component.ts`, `app.ts:14-34`.
**Beobachtet:** Die einzige Navigation ist ein Menü oben links, also der am schwersten erreichbare Punkt für den rechten Daumen. Die Toolbar ist nicht sticky und verschwindet beim Scrollen (`SHOTS/se-26-scrolled-toolbar-gone.png`). Ein Footer mit Copyright und E-Mail belegt dauerhaft 56 px. Auf dem Login-Screen öffnet der Hamburger eine Navigation, die ohne Login nicht funktioniert.
**Fix:** Mit nur zwei Bereichen (Espresso, Handbrew) eine **Bottom-Navigation** (2 bis 3 Tabs inkl. Archiv) mit `padding-bottom: env(safe-area-inset-bottom)` verwenden und den Hamburger entfernen. Toolbar `position: sticky; top: 0; z-index: 10`. Den Footer auf Mobil ausblenden oder ins Benutzermenü verlegen. Die Archive können als Filter/Toggle in die Listen wandern.

### M3 – Keine PWA: kein Manifest, keine Icons, kein Offline
**Wo:** `src/index.html`, `public/` (nur `favicon.ico`).
**Beobachtet:** `link[rel=manifest]` und `apple-touch-icon` fehlen, ebenso ein Service Worker. „Zum Startbildschirm hinzufügen“ ergibt nur ein Lesezeichen mit Browserleiste und Favicon-Screenshot.
**Warum mobil wichtig:** Die App wird täglich vom Homescreen aus genutzt. Standalone-Modus spart rund 100 px Browserleiste, und eine Offline-Shell macht den Start in schlechtem WLAN schnell.
**Fix:** `public/manifest.webmanifest` (`name`, `short_name: "Coffee Diary"`, `display: "standalone"`, `start_url: "/espressos"`, `theme_color`, `background_color`, 192/512er Icons inkl. `maskable`) und `apple-touch-icon` 180 px. Optional `ng add @angular/pwa` für eine Service-Worker-App-Shell, die API-Requests nicht cacht. Mit `viewport-fit=cover` (bereits gesetzt) müssen dann Toolbar, FAB und Bottom-Nav `env(safe-area-inset-*)` berücksichtigen. Aktuell nutzt **keine** Regel `env(safe-area-inset-*)`.

### M4 – Ladeperformance auf Mobil (Lighthouse 67, LCP 5,8 s)
**Gemessen** (Lighthouse 12, Moto G Power, simuliertes Slow-4G, lokaler Worker):

| Metrik | Wert | Bewertung |
|---|---|---|
| FCP | 4,5 s | schlecht |
| LCP | 5,8 s | schlecht |
| TBT | 0 ms | gut |
| CLS | 0,00 | gut |
| Speed Index | 4,5 s | mittel |
| Seitengewicht | 796 KiB | |

Größte Posten (Transfer):
1. **Material Symbols Rounded: 368 KiB** (`index.html:16-18`) für rund 25 genutzte Icons. Mit `display=block` sind Icon-Buttons (Menü, ⋮, Zurück) bis zu 3 s unsichtbar. **Fix:** Subset über den Parameter `&icon_names=add,add_circle,archive,arrow_back,…` (alphabetisch) laden, das sind typischerweise wenige KiB. Alternativ die Icons als SVG über `MatIconRegistry` einbinden.
2. **Google Identity Services: 106 KiB** (`index.html:20`) wird auf jeder Seite geladen, auch wenn man eingeloggt ist. **Fix:** Das Script erst in `AuthService.initGoogle()` dynamisch einfügen, also nur auf dem Login-Screen.
3. Fraunces 66 KiB + Manrope 25 KiB. Akzeptabel. Mit `<link rel="preload">` bzw. Self-Hosting auf derselben Origin entfallen zwei zusätzliche Verbindungen (fonts.googleapis.com → fonts.gstatic.com).
4. Wasserfall: HTML → main.js → `/api/me` → Route-Chunk → `/api/espressos` → Render. `/api/me` und die Liste laufen nacheinander. **Fix:** `/api/espressos` direkt mit anstoßen bzw. die Session serverseitig ins HTML schreiben (z. B. per Inline-JSON vom Worker).
5. `provideAnimations()` (`app.config.ts:11`) ist seit Angular 20.2 deprecated. Material 21 braucht es nicht mehr. Entfernen spart das Animations-Paket im Initial-Bundle (Initial gesamt 604 kB roh / 151 kB Transfer).
6. **Caching:** Gehashte Bundles kommen mit `Cache-Control: public, max-age=0, must-revalidate` (per `curl -I` geprüft). Jeder Start revalidiert alle rund 15 JS-Dateien, auf Mobilfunk sind das 15 Roundtrips. **Fix:** `public/_headers` (Workers Static Assets):
   ```
   /*.js
     Cache-Control: public, max-age=31536000, immutable
   /*.css
     Cache-Control: public, max-age=31536000, immutable
   ```
   (`index.html` bleibt bei `max-age=0`).

### M5 – Seite ist als Englisch deklariert, Zahlen im englischen Format
**Wo:** `src/index.html:2` (`<html lang="en">`), kein `LOCALE_ID`/`registerLocaleData(de)`, `MatPaginatorIntl` nicht übersetzt.
**Folgen:** Chrome auf Android bietet „Seite übersetzen?“ an. Screenreader lesen deutschen Text mit englischer Stimme. Dezimalpunkte statt Komma („1:2.2“, „4.5“, Ratio-Vorschau „1:2.28“), der Paginator zeigt „0 of 0“.
**Fix:** `lang="de"`. In `app.config.ts` `{provide: LOCALE_ID, useValue: 'de'}` + `registerLocaleData(localeDe)`. Zahlen über `DecimalPipe` (`number:'1.1-2'`) statt `toFixed()` ausgeben (`espresso-card.component.ts:250-251`, `new-extraction-dialog.component.ts:141`).

### M6 – „Als Standardrezept übernehmen“ ohne Bestätigung und Undo, Archivieren ohne Undo
**Wo:** `extraction-overview.component.ts:77,178-190`, `espressos.component.ts:219-227`, `handbrews.component.ts:221-229`.
**Problem:** Ein Tipp auf das kryptische „publish“-Icon (zwischen den Zeilen, beim Scrollen leicht zu treffen) überschreibt sofort das Rezept des Espressos. Gespeichert wird die ungerundete Ratio (z. B. 2,0555…). Archivieren zeigt nur „… archiviert.“ mit „OK“.
**Fix:** Snackbar mit Aktion „Rückgängig“ (`snackBar.open(msg, 'Rückgängig').onAction()` → Gegenoperation). Ratio auf 2 Nachkommastellen runden. Die Aktion klar benennen („Als Rezept übernehmen“) und ins ⋮-Menü der Zeile legen.

### M7 – Edit-Dialoge: Fehler ohne Rückmeldung
**Wo:** `edit-espresso-dialog.component.ts:70-74`, `edit-handbrew-dialog.component.ts:76-80`.
**Beobachtet:** Bei einer 500 auf PATCH bleibt der Dialog offen, es erscheint keine Snackbar, und in der Konsole steht eine unhandled rejection (`SHOTS/se-22-edit-error-no-feedback.png`).
**Fix:** `try/catch` + Snackbar „Speichern fehlgeschlagen – bitte erneut versuchen“, zusammen mit dem `saving`-Signal aus K3.

### M8 – Wichtige Aktion „Bezug“ liegt im Akkordeon, FAB verdeckt Inhalte
**Wo:** `espresso-card.component.ts:59-62`, `espressos.component.ts:61-69,119-138`.
**Beobachtet:** Der häufigste Vorgang (neuer Bezug für den aktuellen Espresso) braucht zwei Tipps: Karte aufklappen, dann „Bezug“. Der FAB „Neu“ (für einen neuen *Espresso*, also selten) sitzt am besten Daumenplatz und verdeckt Chevron und Röster der unteren Karte (`SHOTS/se-04-card-open.png`). Die Filled-Button-Farb-Overrides `--mdc-filled-button-*` (`espresso-card.component.ts:210-211`) wirken in Material 21 nicht mehr (Token heißen `--mat-button-filled-*`), deshalb ist der CTA braun statt Crema.
**Fix:** Auf jeder Karte im Header einen direkten „+ Bezug“-Icon-Button (48 px) anbieten oder einen Tipp auf die Karte direkt den Bezug-Dialog öffnen lassen. „Neuer Espresso“ als normalen Button ans Listenende bzw. in die Toolbar verlegen. Overrides über `@include mat.button-overrides(...)` im Komponenten-Scope setzen.

---

## Niedrig

- **N1 – Winzige Labels:** Metrik-Labels mit `0.6rem` = **9,6 px** in Versalien (`espresso-card.component.ts:191-197`, `handbrew-card.component.ts:195-201`). Mindestens 11–12 px, besser ohne Versalien. `SHOTS/se-04-card-open.png`
- **N2 – Touch-Ziele knapp:** Dialog-Buttons und „18 Bezüge“ sind 40 px hoch (`styles.scss` Dialog-Actions, `espresso-card.component.ts:226`). Ziel ist ≥ 48 px. Der Sortier-Header „Datum“ ist nur 18–24 px hoch. (Alle übrigen Ziele ≥ 44 px, siehe `frontend-review/tour.log`.)
- **N3 – Fokus kaum sichtbar:** Home-Kacheln setzen `outline: none` und ändern bei `:focus-visible` nur minimal den Hintergrund (`home.component.ts:65-69`). Lösung: `outline: 3px solid var(--mat-sys-primary); outline-offset: 2px`. `SHOTS/se-33-focus-home-card.png`
- **N4 – Sprache uneinheitlich:** „Röster“ (Espresso) vs. „Rösterei“ (Handbrew). „Neuer Yummi ☕“ als Dialogtitel (`new-espresso-dialog.component.ts:31`), sonst „Neuer Handbrew“. „Espresso · Archiv“ im Menü vs. „Archiv“ als Seitentitel. „Extracting Espressi…“ (Englisch, `espressos.component.ts:38`). „Umbenennen“ ändert auch den Röster. Das Rezept lässt sich nur über die Bezugs-Tabelle ändern und ist schwer zu finden.
- **N5 – `theme-color`** `#3E2723` (dunkelbraun) passt nicht zur hellen Toolbar (`surface-container`). Die Browserleiste wirkt dadurch wie ein Fremdkörper. `index.html:7`, auf `#f5ece8` (hell) setzen bzw. Toolbar-Farbe angleichen.
- **N6 – Reduced Motion:** Es gibt keine `prefers-reduced-motion`-Regel. Bei Material-Animationen ist der Effekt gering, mit `provideAnimations()`-Entfernung bzw. `MATERIAL_ANIMATIONS` (`animationsDisabled`) lässt sich das zentral steuern.
- **N7 – Angular-Codequalität (zoneless):** Listen und Dialoge verwenden einfache Felder + `cdr.detectChanges()` statt Signals. Das funktioniert hier, ist aber fehleranfällig: In den Dialogen (nicht OnPush) hängt alles an Event-getriggerter CD. Die Übersichten sind nicht OnPush. `queryParams.subscribe` ohne Cleanup. `app.html` wird nicht verwendet (toter Code). CLAUDE.md beschreibt einen Redirect auf `/espressos`, tatsächlich gibt es eine Home-Seite. Empfehlung: `resource()`/`httpResource()` für Listen (bringt `isLoading`/`error` gratis und löst damit auch H1), Signal-Formulare oder Reactive Forms für die Dialoge.
- **N8 – Session-Ablauf mit offenem Dialog:** Bei 401 schaltet `App` auf den Login-Screen, der Dialog-Overlay bleibt aber offen, und die Eingaben sind nach dem Re-Login weg (aus dem Code abgeleitet, nicht getestet).

---

## Positiv

- Kein horizontales Scrollen der Seite auf allen getesteten Breiten (Tabellen scrollen nur in ihrem Container).
- Dark Mode via `prefers-color-scheme` ist sauber umgesetzt (`SHOTS/se-29-dark.png`, `SHOTS/se-30-dark-dialog.png`).
- Kontraste bestehen WCAG AA (z. B. Sekundärtext `#50453e` auf `#f5ece8` ≈ 8:1, Lighthouse Kontrast 100). Icon-Buttons haben `aria-label`.
- Lazy Loading pro Route funktioniert. TBT 0 ms, CLS 0.
- Vollbild-Dialoge auf < 600 px und `autoFocus: 'first-tabbable'` sind die richtige Richtung.
- Login-Screen ist klar und deutsch (`SHOTS/se-31-login.png`).

---

## Quick Wins (priorisiert)

1. **Zahlenfelder auf `type="text" inputmode="decimal"` + Komma-Parsing** (K1): eine Direktive, alle Dialoge.
2. **`mat-dialog-close` vom Speichern-Button der Neu-Dialoge entfernen**, `<form>` + Validierung, erst nach erfolgreichem Speichern schließen (K2).
3. **`saving`-Signal + deaktivierter Button** in allen Speichern-Dialogen (K3).
4. **Icon-CSS reparieren** (`font-size: 24px; line-height: 1`) (H3): eine Regel in `styles.scss`.
5. **Fehlerzustand mit „Erneut versuchen“** in den Listen, `AuthService` nur bei 401 ausloggen (H1).
6. **`MatDialogTitle` importieren, Button-Margin fixen, sticky Aktionsleiste + `interactive-widget=resizes-content`** (H4).
7. **Material-Symbols-Subset (`icon_names=`)** und **GSI-Script lazy laden**: rund 470 KiB weniger pro Kaltstart (M4).
8. **`public/_headers` mit `immutable`** für gehashte Assets (M4).
9. **`lang="de"` + `LOCALE_ID 'de'`** (M5).
10. **Vorbelegung des Bezug-/Aufguss-Dialogs mit dem letzten Wert** (H5), **Liste nach neuem Bezug aktualisieren** (H6).
11. Paginator anbinden oder Tabelle durch mobile Liste ersetzen (H2).

## Nicht verifiziert

- **Echte Geräte**: kein iOS Safari, kein Android Chrome mit echter Tastatur. Das Komma-Verhalten in Safari, die Tastaturhöhe und die Überdeckung der Aktionsleiste sind abgeleitet bzw. simuliert (Chromium-Emulation).
- **Notch/Safe Areas, Standalone-PWA-Modus**: ohne Gerät nicht prüfbar. Aus dem Code folgt, dass keine `env(safe-area-inset-*)`-Behandlung existiert.
- **Echter Google-Login-Flow**: Der Button rendert (`SHOTS/se-31-login.png`, `/api/me` per Route auf 401 gemockt), der Login selbst wurde nicht ausgeführt (lokal `DEV_USER_EMAIL`-Bypass, keine Produktion angefasst).
- **Screenreader** (VoiceOver/TalkBack): nicht getestet. Nur der Accessibility-Tree und Lighthouse-a11y (100, automatische Regeln) wurden geprüft.
- **Performance-Zahlen** stammen vom lokalen `wrangler dev` mit Lighthouse-Simulation, nicht vom Cloudflare-Edge. TTFB in Produktion kann abweichen. Die Font- und Script-Größen sind unabhängig davon.
- **Race beim Anlegen** (K2) und **Session-Ablauf mit offenem Dialog** (N8): aus dem Code abgeleitet, lokal nicht reproduziert.
