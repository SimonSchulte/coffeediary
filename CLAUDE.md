# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Coffeediary is a personal Angular 20 web app for logging espresso, handbrew and AeroPress recipes and extractions ("pulls"). Data is persisted in Cloudflare D1 behind a Cloudflare Worker (`worker/`), which also serves the built Angular app (migration from Supabase/GitHub Pages in progress, see `docs/MIGRATION_CLOUDFLARE.md`).
The App is primarily designed for use via Smartphones, therefore responseable design is mandatory.

## Commands

- `npm start` — run dev server (`ng serve`)
- `npm run build` — production build (output in `dist/coffeediary`)
- `npm run watch` — development build in watch mode
- `npm test` — run Karma/Jasmine tests
- `npm test -- --include='**/foo.spec.ts'` — run a single spec file
- `npm run dev:api` — run the Worker locally (`wrangler dev`, port 8787, local D1); `npm start` proxies `/api` to it via `proxy.conf.json`. Needs `.dev.vars` with `SESSION_SECRET` (optional `DEV_USER_EMAIL` to skip login)
- `npm run deploy` — build Angular and `wrangler deploy`
- `npm run db:migrate` — apply `migrations/*.sql` to the remote D1 database
- `npm run typecheck:worker` — typecheck the Worker
- `npm run test:worker` — tests against the real Worker with a local D1, Google and push services are faked (needs a prior `npm run build`)

## Architecture

Standalone-component Angular app (no NgModules) using **zoneless change detection** (`provideZonelessChangeDetection` in `src/app/app.config.ts`). When writing components, prefer signals and `ChangeDetectionStrategy.OnPush`-friendly patterns; do not rely on Zone.js auto-detection.

Routing is in `src/app/app.routes.ts` and uses lazy `loadComponent` for feature routes. Default route redirects to `/espressos`.

### Layers

- `worker/` — Cloudflare Worker: `/api/*` REST API over D1 (`resources.ts` for the entries per brew method, `coffees.ts` for the shared coffee), Google login + sessions (`auth.ts`), everything else is served from `dist/coffeediary/browser` (SPA fallback in `serveApp()`; missing files are a 404). Config in `wrangler.jsonc`, schema in `migrations/`.
- `src/app/backend/` — the only data-access layer in the app: `CoffeesApi` / `EspressosApi` / `HandbrewsApi` / `AeropressesApi` (HttpClient → `/api`, Promise-based), base URL via the `API_BASE_URL` token in `api.config.ts`. Responses keep the nested shape (`espresso_pulls`, `handbrew_pulls`, `aeropress_pulls`).
- `src/app/services/` — cross-cutting Angular services (`snack-bar.service.ts`, `auth.service.ts` – Google Identity Services login against the Worker, `auth.interceptor.ts`).
- `src/app/coffees/` — the one create/edit dialog for all brew methods.
- `src/app/espressos/`, `src/app/handbrews/`, `src/app/aeropress/` — feature components, built in parallel: list page (also serves the archive via the `archived` route data), card, dialog for a new pull (also corrects an existing one from the history, `PATCH /api/<resource>/<id>/pulls/<pullId>`), pull history. Lists load through `resource()` and are patched locally after a save.
- `src/app/ui/` — shell (`app-toolbar`, bottom navigation `app-nav`) and shared building blocks: `cd-glass` (drawn glass whose fill level is the output), `cd-list-state` (loading/error with retry), `FormDialog` (base class: blocks double submits, stays open when saving fails), `RatingDialog` (tasting scores), `cdDecimal` (number input that accepts comma and dot; never use `type="number"`), `icons.ts`.

### Coffees and brew methods

A coffee (`coffees`: name, vendor) is shared by all brew methods. `espressos`, `handbrews` and `aeropresses` hold at most one entry per coffee (`coffee_id`), with its own recipe, archive flag, pulls and ratings. API entries carry `name`, `vendor`, `coffee_id` and `methods` from the join. Create and rename only via `/api/coffees`; the create dialog also offers existing coffees that are not archived everywhere (`GET /api/coffees`) that lack the current brew method. Creating links to an existing coffee with the same name and vendor unless it already has that brew method. AeroPress water is always 200 ml (`AEROPRESS_WATER_ML`) and not stored.

Never rebuild a parent table in a migration (`DROP TABLE` + recreate): D1 enforces foreign keys, so the cascade deletes pulls and ratings. Use `ALTER TABLE`.

### Ratings

Any number of people can rate the same pull after tasting (the pull, never the recipe): seven criteria from the SCA cupping forms, 0–5 each. One row per person and pull in `espresso_pull_ratings` / `handbrew_pull_ratings` / `aeropress_pull_ratings`, saved via `PUT /api/<resource>/<id>/pulls/<pullId>/rating`. Totals (per person, then averaged over people) are computed in the client (`src/app/models/rating.ts`), never stored. Cards show the latest rated pull. A new criterion needs a migration, `CRITERIA` in `worker/ratings.ts` and `RATING_CRITERIA`.

D1 has no row level security. `worker/ratings.ts` stands in for it and must stay the only code that touches the rating tables: every allowed user may read, everyone writes only their own row, and the user always comes from the verified session, never from the request. Responses carry the display name, not the email address.

### Access

`users` holds everyone who may sign in, with `role` (`admin` / `member`) and `active`. Admins manage it at `/personen` (`src/app/people/`) via `/api/users` (`worker/users.ts`). Access and role are enforced in the Worker. They are cached per Worker instance for an hour (`worker/auth.ts`); `/api/me`, `/api/users` and the login always read the database. So a revoked person can keep using an already open app for up to an hour if another instance serves it. Call `forgetAccess()` after changing `users`. `AuthService.isAdmin` only hides UI. Revoke access with `active = 0` instead of deleting the row, which would delete the person's ratings. Admins cannot change their own role or access.

### Invitations and push

`POST /api/<resource>/<id>/pulls/<pullId>/invitation` creates a link `/einladung/<token>` to one pull (`worker/invitations.ts`, `src/app/invitations/`). If its creator is an active admin, the link also lets new people in as `member` for 24 hours: the login sends the token along and `redeemInvitation()` inserts the user. It never changes an existing row, so revoked people stay out. Responses identify people by `rowid` and display name, never by email address.

Push is opt-in per device (`push.service.ts`, `public/sw.js`, `worker/push.ts`) and has exactly two messages: an invitation, and the first rating by someone else for those who invited to that pull. `worker/webpush.ts` encrypts and signs. The VAPID key is derived from `SESSION_SECRET`; if that secret changes, everyone must switch push off and on again. Endpoints come from the browser, so only the hosts in `PUSH_HOSTS` are called. `sw.js` does not cache anything.

### Legal pages

`public/datenschutz.html` and `public/nutzungsbedingungen.html` are static, because Google requires them to be readable without a login (URLs without `.html`). Update the privacy policy whenever the app stores new personal data or uses another external service.

### UI

Angular Material (`@angular/material` + `@angular/cdk`) is the component library. Styles use SCSS (`inlineStyleLanguage: scss` in `angular.json`).

- Theme and `--cd-*` tokens (light and dark) live in `src/styles.scss`, shared classes (`.cd-page`, `.cd-card`, `.cd-log`, `.cd-dialog`, …) in `src/styles/_components.scss`. Use tokens instead of hard-coded colors.
- Fonts are self-hosted via fontsource: Caprasimo for names and key numbers, Figtree for everything else.
- Icons are inline SVGs: add new ones to `src/app/ui/icons.ts` and use `<mat-icon svgIcon="name" />`. There is no icon font. Exception: `cd-aeropress-icon` is a PNG mask from Icons8; its free license requires the Icons8 link in the user menu, so keep it.
- Touch targets are at least 44 px; check changes at 320 px and 375 px width and in landscape.

## Code style

- Prettier config lives in `package.json`: `printWidth: 100`, `singleQuote: true`, Angular HTML parser for templates.
- Some existing comments/strings are in German — match the surrounding language when editing nearby code.
