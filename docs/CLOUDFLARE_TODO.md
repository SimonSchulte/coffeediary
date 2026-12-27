# To-do: Coffeediary live auf Cloudflare bringen

Schritte, die nur mit deinen Zugängen (Cloudflare, Google, GitHub) gehen. Code, Workflows, D1-Datenbank und
Erstimport der Daten sind fertig. Hintergrund: [`MIGRATION_CLOUDFLARE.md`](MIGRATION_CLOUDFLARE.md).

## Bereits in Cloudflare eingerichtet (per API)

- [x] Account `0d1c2edb9b5982ba28c02a390f4d5ff2`, workers.dev-Subdomain `altrophie-aequitas`.
- [x] Worker **`coffeediary`** angelegt, erreichbar unter <https://coffeediary.altrophie-aequitas.workers.dev>
      – live seit 27.12.2026.
- [x] D1-Binding `DB` → Datenbank `coffeediary`.
- [x] Secret **`SESSION_SECRET`** zufällig erzeugt und direkt am Worker gespeichert – bleibt bei jedem Deploy
      erhalten, muss nirgends sonst hinterlegt werden.
- [x] Account-ID steht in `wrangler.jsonc` → kein GitHub-Secret dafür nötig.

## 1. Cloudflare: API-Token für GitHub Actions

- [x] [Token-Formular mit vorausgewählten Rechten öffnen](https://dash.cloudflare.com/?to=/:account/api-tokens&permissionGroupKeys=%5B%7B%22key%22%3A%22e086da7e2179491d91ee5f35b3ca210a%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%2209b2857d1c31407795e75e3fed8617a1%22%2C%22type%22%3A%22edit%22%7D%5D&name=coffeediary-github-deploy)
      (Account-Token „coffeediary-github-deploy“ mit **Workers Scripts · Edit** und **D1 · Edit**) →
      *Continue to summary* → *Create Token* → Token kopieren (wird nur einmal angezeigt).
- [x] Als Secret **`CLOUDFLARE_API_TOKEN`** eintragen:
      <https://github.com/SimonSchulte/coffeediary/settings/secrets/actions/new>

## 2. Google Cloud Console: Client-ID und Origin

- [x] <https://console.cloud.google.com/apis/credentials> → bestehenden **Web-OAuth-Client** öffnen (derselbe,
      der in Supabase unter *Authentication → Providers → Google* hinterlegt ist).
- [x] Unter *Authorized JavaScript origins* ergänzen:
  - `https://coffeediary.altrophie-aequitas.workers.dev`
  - `http://localhost:4200` (lokale Entwicklung)
- [x] **Client-ID** (`….apps.googleusercontent.com`) in `wrangler.jsonc` → `vars.GOOGLE_CLIENT_ID` eintragen
      (öffentlicher Wert, kein Secret).

## 3. Daten aktuell halten

- [x] Seit dem Erstimport (15.10.2026) keine neuen Daten in Supabase (Stand 31.10.2026). D1 ist aktuell:
      6 Espressi, 9 Pulls, 2 Handbrews, 1 Aufguss, 3 Nutzer, Migration `0001_init.sql` vermerkt.
- Nicht mehr in der alten App erfassen – sonst vor dem Merge Daten neu übernehmen.

## 4. Erst-Deploy & Test

- [x] PR mergen → der Workflow **Deploy to Cloudflare** startet automatisch (der Konfigurations-Check sagt
      genau, was ggf. noch fehlt; danach über *Actions → Deploy to Cloudflare → Run workflow* neu starten).
      Unkritisch: Die alte App auf GitHub Pages kommt aus dem Branch `gh-pages` und läuft unverändert weiter.
- [x] App auf dem Smartphone öffnen und durchklicken:
  - [x] Login mit Google (alle drei freigeschalteten Konten möglich)
  - [ ] Espresso-Liste, Archiv, neuer Bezug, Bearbeiten, Archivieren, Wiederherstellen
  - [ ] Handbrews: Liste, neuer Aufguss, Archiv
  - [ ] Espresso löschen (ging unter Supabase nicht, entfernt jetzt auch die Bezüge)
  - [ ] Login mit einem **nicht** freigeschalteten Google-Konto → muss abgelehnt werden
- [ ] Homescreen-Lesezeichen auf die neue URL umstellen.
- Ab jetzt deployt jeder Push auf `main` automatisch.

## 5. Rückbau (vorgezogen, 27.12.2026)

- [x] `.mcp.json` (Supabase-MCP), Supabase-Plugin in `.claude/settings.json` und Supabase-Hinweis im `README.md`
      entfernt.
- [ ] GitHub Pages abschalten: <https://github.com/SimonSchulte/coffeediary/settings/pages> → *Source* auf
      **None** bzw. Seite deaktivieren.
- [ ] Branch `gh-pages` löschen: <https://github.com/SimonSchulte/coffeediary/branches> → Mülleimer-Symbol
      bei `gh-pages` (letzter Stand `aa8b72b`).
- [ ] Supabase-Projekt `coffeediary` löschen:
      <https://supabase.com/dashboard/project/ntcysllbkxfigcceaacy/settings/general> → *Delete project*.
      Ein Export ist nicht nötig: D1 enthält denselben Datenstand (abgeglichen, seit dem Import keine neuen
      Daten); D1 selbst lässt sich per Time Travel auf frühere Zeitpunkte zurücksetzen (Free-Plan 7 Tage). Mit dem Löschen
      ist auch der alte anon key in der Git-Historie wertlos.
- [ ] Google-OAuth-Client <https://console.cloud.google.com/apis/credentials>: Redirect-URI
      `https://ntcysllbkxfigcceaacy.supabase.co/auth/v1/callback` und GitHub-Pages-Origin
      (`https://simonschulte.github.io`) entfernen.

## Neue Nutzer freischalten

```bash
npx wrangler d1 execute coffeediary --remote \
  --command "INSERT INTO users (email, name) VALUES ('name@gmail.com', 'Name')"
```

Entfernen mit `DELETE FROM users WHERE email = '…'` – der Zugang ist dann sofort weg.
