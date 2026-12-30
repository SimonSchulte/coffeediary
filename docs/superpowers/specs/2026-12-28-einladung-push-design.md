# Zum Verkosten einladen, Push-Nachrichten

Freigegeben am 28.12.2026.

## Ziel

Aus einem Bezug heraus andere zum Mittrinken und Bewerten einladen, auch Leute ohne Zugang.

## Verhalten

- **Einladen:** Im Menü jedes Bezugs (Espresso, Handbrew, AeroPress) steht „Zum Verkosten einladen“. Der Dialog teilt
  einen Link (Teilen-Menü des Handys, sonst Zwischenablage) und bietet Personen an, die Push eingeschaltet haben.
- **Link** (`/einladung/<token>`): führt nach dem Login zum Verlauf, der Bezug ist hervorgehoben und lässt sich bewerten.
- **Freischalten:** Links von Admins schalten neue Leute 24 Stunden lang als `member` frei, solange die einladende
  Person noch Admin mit Zugang ist. Danach, und bei Links von Mitgliedern, öffnet der Link nur für Personen mit Zugang.
  Wem der Zugang entzogen wurde, den schaltet kein Link wieder frei.
- **Push:** je Gerät im Benutzermenü einschalten. Es gibt genau zwei Nachrichten: „… lädt dich zum Verkosten ein“ und,
  an die einladende Person, „… hat bewertet“ (nur bei der ersten Bewertung, nicht bei Korrekturen).
- **Abmelden** schaltet Push auf dem Gerät aus.

Nicht dabei: Offline-Betrieb, Gäste mit eingeschränkter Sicht, weitere Nachrichten.

## Ansätze

1. **Link schaltet nach dem Google-Login frei (gewählt):** kaum Umbau, neue Leute sehen aber das ganze Tagebuch.
2. Link nur für Personen mit Zugang: am einfachsten, neue Leute müssten vorher eingetragen werden.
3. Gäste sehen nur diesen Bezug: am saubersten, braucht aber eine neue Rolle in jeder Abfrage.

## Technik

- `migrations/0005_invitations_push.sql`: `invitations` (je Zubereitung eine Spalte mit Fremdschlüssel, damit
  Einladungen mit dem Bezug verschwinden) und `push_subscriptions` (eine Zeile je Gerät).
- `worker/invitations.ts`: `POST /api/<resource>/<id>/pulls/<pullId>/invitation`, `GET /api/invitations/<token>`,
  `POST /api/invitations/<token>/notify`. Personen erscheinen dort ohne E-Mail-Adresse.
- `worker/push.ts`: `GET|PUT|DELETE /api/push`, Versand. Erlaubt sind nur die Adressen der bekannten Push-Dienste,
  sonst könnte man den Worker beliebige Server aufrufen lassen.
- `worker/webpush.ts`: Verschlüsselung (RFC 8291) und VAPID (RFC 8292) mit Web Crypto und `jose`, ohne neue Abhängigkeit.
  Der VAPID-Schlüssel wird aus `SESSION_SECRET` abgeleitet, es ist also nichts einzurichten. Wird `SESSION_SECRET`
  getauscht, müssen alle Push einmal aus- und wieder einschalten.
- `public/sw.js`: zeigt Nachrichten und öffnet den Link, kein Cache.

## Umsetzungsschritte

1. Migration und Worker, mit Tests gegen den echten Worker (`npm run test:worker`): Freischalten, Ablauf, gesperrte
   Personen, Links von Mitgliedern, Versand und Entschlüsselung.
2. Einladen-Dialog, Einladungsseite, Hervorhebung im Verlauf, Login-Text (mit Specs).
3. Service Worker und Schalter im Benutzermenü (mit Specs).
4. Durchklicken bei 320 px, 375 px und am Rechner; CLAUDE.md und Datenschutzerklärung anpassen.
