# Kaffee teilen, AeroPress, freie Handbrew-Mengen

Freigegeben am 27.12.2026.

## Ziel

Dieselbe Bohne einmal anlegen und über Espresso, Handbrew und AeroPress hinweg nutzen, statt sie mehrfach zu pflegen.

## Verhalten

- **Kaffee:** Name und Rösterei gelten überall. Im Dialog wählt man die Zubereitungen; die des aktuellen Tabs ist
  vorausgewählt. Das Espresso-Rezept erscheint nur, wenn Espresso gewählt ist. Weitere Zubereitungen kommen später über
  „Bearbeiten“ dazu. Vorhandene lassen sich nicht abwählen, dafür gibt es das Archiv.
- **Getrennt je Zubereitung:** Rezept, Bezüge, Bewertungen, Archiv.
- **Handbrew-Aufguss:** Bohnen (g) und Wasser (ml) sind freie Felder, vorbelegt mit dem letzten Aufguss, sonst 18 g und
  300 ml. Die festen Rezepte entfallen.
- **AeroPress:** dritter Tab mit Karten, Verlauf, Archiv und Bewertung. Wasser fest 200 ml; erfasst werden Bohnen (g),
  Mahlgrad und Blooming (min, Kommawerte erlaubt, 0 = ohne).
- **Bestand:** bleibt erhalten. Einträge mit gleichem Namen und gleicher Rösterei (ohne Groß-/Kleinschreibung) werden
  verbunden. Dieselbe Regel gilt beim Anlegen, damit „+“ im zweiten Tab keine Dublette erzeugt. Gibt es die Zubereitung
  für diese Bohne schon, entsteht wie bisher ein eigener Eintrag.

## Ansätze

1. **Zentrale Tabelle `coffees`, je Zubereitung ein Eintrag mit `coffee_id` (gewählt):** eine Quelle für Name und
   Rösterei, bestehende Bezüge und Noten bleiben unangetastet.
2. Eine gemeinsame Tabelle für alle Zubereitungen: weniger Tabellen, aber viele leere Spalten und Umbau aller Daten.
3. Kopieren in die andere Liste: am einfachsten, aber die Kopien laufen auseinander.

## Technik

- `migrations/0004_coffees.sql`: `coffees`, `aeropresses`, `aeropress_pulls`, `aeropress_pull_ratings`; `name`/`vendor`
  wandern nach `coffees`, `handbrew_pulls.recipe_key` entfällt. Elterntabellen nie per DROP/Neuanlage umbauen, das würde
  Bezüge und Noten per `ON DELETE CASCADE` löschen.
- `worker/coffees.ts`: `POST /api/coffees`, `PATCH /api/coffees/<id>`. Die Listen liefern weiter `name` und `vendor`,
  dazu `coffee_id` und `methods`.
- `src/app/coffees/coffee-dialog.component.ts` ersetzt die beiden bisherigen Anlegen-/Bearbeiten-Dialoge.

## Umsetzungsschritte

1. Migration, gegen eine lokale D1 mit Altdaten geprüft (Anzahl Bezüge und Noten unverändert, Verknüpfung, Dubletten).
2. Worker, per HTTP geprüft.
3. Models, APIs, gemeinsamer Dialog, Handbrew-Aufguss (mit Specs).
4. AeroPress-Tab, Navigation mit drei Einträgen (mit Specs).
5. Durchklicken bei 320 px, 375 px und Querformat; CLAUDE.md und Datenschutzerklärung anpassen.
