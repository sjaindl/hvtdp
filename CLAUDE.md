# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> **Behavior**: See [SOUL.md](./SOUL.md) for guidelines on tone, autonomy, and trust.

## Project Overview

Angular website for the HV TDP Stainz football club. Covers news, team info, championship standings, photo galleries, tournaments, voting, membership, and more.

## Commands

```bash
# Development server (http://localhost:4200)
npm start

# Production build (output: dist/hvtdp/browser)
npm run build

# Run unit tests (Vitest in headless Chromium via Playwright; once per machine: npx playwright install chromium)
npm test

# Run unit tests once (no watch; both apps)
npm run test:ci

# Lint (both apps)
npm run lint

# Turnierplaner app (projects/turnier): dev server on http://localhost:4201, build to dist/turnier/browser, tests
npm run start:turnier
npm run build:turnier
npm run test:turnier

# Rechnungen app (projects/invoices): dev server on http://localhost:4202 (needs the invoices Strapi on :1338), build to dist/invoices/browser, tests
npm run start:invoices
npm run build:invoices
npm run test:invoices

# Turnierplaner UI flows (Maestro, web; needs start:turnier + local Strapi with a Turnier-Admin, TP_EMAIL/TP_PASSWORD).
# Flows select by `data-testid` (state in data-* attributes, e.g. data-step, data-matches), never by visible text.
maestro test --platform web projects/turnier/maestro
node projects/turnier/maestro/cleanup.mjs [--dry-run]   # deletes the "Maestro …" tournaments the flows created (local Strapi only)

# Rechnungen UI tests (need start:invoices + the invoices Strapi on :1338 with the local user rechnungen, INV_USER/INV_PASSWORD).
# Maestro (web) for Kunden, Zahlungsbedingungen, Einstellungen, new invoice; Playwright for the import page, the selects (payment term, counter reset) and the PDF download
# (Maestro can't upload files or pick <select> options on web). Test data is named "Maestro …"; issued/imported test
# invoices can't be deleted via the API, so cleanup runs the Strapi repo's scripts/cleanup-test-data.js (local SQLite only).
maestro test --platform web projects/invoices/maestro
npm run e2e:invoices                                  # INV_CLEANUP=1 cleans up afterwards
node projects/invoices/maestro/cleanup.mjs [--dry-run]

# Move PHP API data into Strapi (downloads the PHP JSON, runs the Strapi migration scripts; safe to re-run)
scripts/migrate-to-strapi.sh [area ...]      # --list shows the areas, --help the options

# Angular component/service generation
ng generate component src/app/<name>
ng generate service src/app/services/<name>
```

## Architecture

**Framework**: Angular 22 (esbuild `@angular/build:application` builder, TypeScript 6.0, Node >= 24.15, see `.nvmrc`) with Angular Material and Tailwind CSS 4. The app runs zoneless (no zone.js) and every component uses `ChangeDetectionStrategy.OnPush` (enforced by lint): state that changes asynchronously (HTTP results, router events, timers) must live in signals — a plain field set in a `subscribe` callback won't re-render. In templates, alias nullable signals with `@if (x(); as x)`.

**Routing**: Hash-based (`#`) routing defined in `src/app/app-routing/routes.ts` with 30+ routes.

**API**: Almost all data comes from a self-hosted **Strapi 5 CMS** (`environment.cmsUrl`: `http://localhost:1337` in dev, `https://cms.hvtdpstainz.at` in production; admin at `/admin`). `src/app/services/cms.service.ts` loads collections page by page (100 per request) and caches them with `shareReplay`; feature services map the Strapi data to the models in `src/app/shared/`:
- `championship.service.ts`: seasons, standings, season scorers, matches (with goal scorers; `toMatchInfo` is shared)
- `video.service.ts`: goal videos, attached to matches (events like the Entenrennen are matches of competition `Event`)
- `poll.service.ts`: Tor des Jahres / Spieler der Saison / Torschuss Challenge votings; votes via `POST /api/poll-options/:documentId/vote` (vote counts are private in Strapi)
- `gallery.service.ts`: photo albums (photos in the media library, `small`/`medium`/`large` formats via `shared/utils/media.util.ts`)
- `team.service.ts`: opponents' logos (`team` collection: name, aliases, logo), matched to the free-text team names via `MatchUtil.teamKey` and shown by `TeamLogoComponent` (`ui/team-logo/`); logos are imported with the Strapi repo's `scripts/import-team-logos.js`
- `club.service.ts`: players by status (`Kader` on `/team`, `Aktiv` below it, `Ehemalig` on `/halloffame`, most games first, without years (`/club100` still shows them); all statuses with ≥100 games on `/club100`), board, members, Papp-Fans, match ball donations
- `shop.service.ts`, `document.service.ts` (protected documents are downloaded with the members' password via `POST /api/documents/:documentId/download`)
- `page.service.ts`: Hallenturnier, Torschuss Challenge, Advent calendar and event pages (`club-event`: Bocciaturnier, Kleinfeldturnier, Big Darts, Entenrennen — one `ClubEventComponent`, the route passes the slug), plus their registrations (`POST /api/hallenturnier-registrations/register`, `/api/golden-shot-registrations/register`, `/api/club-event-registrations/register` — Strapi stores them and mails the club and the registrant)
- `calendar.service.ts`: the "Termine" calendar on the home page (`ui/calendar-widget/`: month grid + next dates, detail dialog; design "Widget/Calendar", "Dialog/Termin"). `GET /api/calendar` (Strapi `src/api/calendar`, merge rules in `src/utils/calendar.js`) merges matches, active club events, the Hallenturnier, public tournaments, the hand-maintained `termin` type (category `Ausflug`/`Sonstiges`) and the birthdays of all players (any status; private player field `birthday`, yearly, name without the year) from three months back on; the service builds the link per type and the icon (`calendarIcon` in `shared/calendar.ts`: ball, trophy, cake, party popper; shown in the list and the dialog) (club events only when the site has a route for their slug); the Strapi single type "Kalender" (`active`) switches it off: the route then returns `[]` and the widget hides itself. The home page's announcement bar (`ui/announcement-bar/`) shows the next of these dates, birthdays excepted (`nextDateAnnouncement` in `shared/announcement.ts`) unless the Strapi single type `announcement` is active with a text, which takes precedence
- `tournament-link.service.ts`: the button from the Hallenturnier and event pages to their tournament in the Turnierplaner (`ui/tournament-link/`, `environment.turnierUrl`; event pages via the tournament's club event, the Hallenturnier by slug prefix `hallenturnier-`; it picks the tournament with `currentTournament` from `shared/tournament.ts`, which the Turnierplaner's start page uses too). Nav items with `external: true` (`shared/navigation.ts`, e.g. "Turnierplaner") are plain links to another site

Only surveys (`src/app/services/mysql.service.ts`) and the visit statistics (`statistics.service.ts`) still use the legacy PHP endpoints at `https://www.hvtdpstainz.at/api/` (sources in `serverscripts/api/`).

Season/year lists (chips, newest-first) are derived from the Strapi data; routes like `/championship`, `/gallery`, `/social`, `/advent` without a parameter show the newest season.

**News content**: `News.content` is Markdown, rendered in `NewsComponent` with `marked` (`breaks: true`, `gfm: true`) and bound via `[innerHTML]` so Angular's sanitizer applies — don't bypass it. Image URLs are absolute CMS URLs; relative `/uploads/...` paths are resolved with `CmsService.resolveUrl()`. Deep links `/news/:newsId` use the numeric `newsId` field, which Strapi assigns automatically for new items.

**Strapi project**: lives in the sibling repo `../strapi-cloud-template-blog-49970f95ac` (content types in `src/api/`, readable admin titles for relations in `src/admin-titles.js`, VPS runbook `DEPLOY-VPS.md`). The legacy PHP data was moved there area by area with `scripts/migrate-to-strapi.sh [area ...]` (this repo; it downloads the PHP JSON and runs the Strapi repo's `scripts/migrate-<area>.js`, safe to re-run; `--list` shows the areas). Media (photos, videos, documents) live in the Strapi media library, not in `src/assets`.

**Postman**: `postman/` holds a collection of all public CMS requests (with tests) plus `local` and `production` environments — add a request for every new CMS endpoint. Requests marked "local only" (votes, registrations) create data and send mails.

**Data models**: Shared TypeScript interfaces live in `src/app/shared/` (MatchInfo, Standing, Scorer, Season, News with category, Album, Poll, Player, Member, page models, etc.).

**Components**: standalone components, bootstrapped with `bootstrapApplication` (`src/main.ts`); app-wide providers (router, HTTP) live in `src/app/app.config.ts`, services are `providedIn: 'root'`. Each feature (e.g. gallery, tournament, team) has its own directory under `src/app/`.

**Deployment**: Production is served as static files by nginx (CloudPanel) on the VPS. Run `npm run build` and upload the *contents* of `dist/hvtdp/browser/` (`index.html`, hashed `*.js`/`*.css`, `assets/`, `media/`) directly into the site's document root, keeping the existing `api/` folder (remaining PHP endpoints). Strapi changes (content types, migrations, SMTP/password settings) are deployed separately, see `DEPLOY-VPS.md` in the Strapi repo — its checklist in section 5b comes before the website deploy. Verify with `curl -I https://www.hvtdpstainz.at/<main-[hash].js>` — a 404 means the files went to the wrong folder.

**Third-party integrations and privacy**:
- Flowise AI chatbot (`src/assets/js/chatbot.js`, loaded in `src/index.html`; the embed script is served from this site via the npm package `flowise-embed`, see `angular.json` assets). Flowise, its Qdrant vector store and Ollama (local `bge-m3` embeddings, no third party) run in Docker on the VPS (`/opt/chatbot`); the widget talks to `https://www.hvtdpstainz.at/flowise/api/...`, the Flowise UI is at `https://flowise.hvtdpstainz.at` (`/flowise/` itself stays blank: the UI loads its assets from absolute paths). The retriever reads through the Document Store "HV TDP Store" (collection `hvtdp-chatbot`, with a record manager); its loader "News (Strapi)" pulls all `news-items` from the CMS, so new news reach the bot only after *Process* + *Upsert* of that store. The tools read `GET /api/chatbot/:topic` (Strapi `src/api/chatbot`: compact plain text per topic, `?saison=` for table/scorers/matches — keep tool answers small, every token is paid); the LLM is Claude Haiku 5.5 via OpenRouter, with a rate limit in the chatflow and a credit limit on the OpenRouter key. Changes to chatflows and document stores go through the Flowise REST API (`/api/v1/chatflows`, `/api/v1/document-store`) with a Flowise API key kept in `~/.flowise-hvtdp` — only `source` it, never print it. Compose file and runbook in the Strapi repo (`deploy/chatbot/`, `DEPLOY-VPS.md` section 5d)
- Google Analytics 4 is loaded by `src/app/services/analytics.service.ts` **only after consent** in the cookie banner (`cookieconsent_status` cookie); never add tracking snippets to `index.html`
- SurveyHero surveys: the embed script is loaded only on `/surveys` (`SurveysComponent`)
- Google Maps on the contact page loads only after "Karte laden"; YouTube videos use youtube-nocookie and load on play
- Fonts (Inter, Material Icons) are self-hosted via npm (`@fontsource/inter` in `angular.json` styles, `material-icons` imported in `src/styles.css` and `projects/turnier/src/styles.css`) — no Google Fonts
- Impressum and Datenschutzerklärung are Strapi `legal-page` entries (`/impressum`, `/datenschutz`); update the privacy text when adding a new third-party service

**Turnierplaner** (`projects/turnier`, second app of this workspace; spielplan.hvtdpstainz.at, admin on spielplan-admin.hvtdpstainz.at): standalone, zoneless, OnPush and hash routing like the club site. It reuses club-site code in place through the path alias `@hvtdp/*` → `src/app/*` (e.g. `@hvtdp/ui/theme/theme.service`, `@hvtdp/ui/page-intro/…`), plus `@hvtdp/environment` and `@hvtdp/testing`; shared code must not depend on club-site-only services. Its `styles.css` adds `@source` for `src/app/ui` — import other shared folders only after adding them there. Data comes from the Strapi tournament API (see `DEPLOY-VPS.md` 5e in the Strapi repo); formats: Gruppen, KO, Gruppen → KO, and two group stages (the second filled by a fixed cross-over of the first stage's places, `tournament-group.sources`, shown as placeholders until stage 1 is decided) optionally followed by KO. A KO stage plays the places in `placements` (e.g. `[3, 5, 7]`, the final always); with `placementMode` `bracket` the losers of a round play a placement round of their own ("Platzierung 5–8"), with `ranked` they are ranked by their defeat (source `rankedLoser`, `rankLosers` in the Strapi repo's `standings.js`) and play 1. against 2. … A new tournament has no stages: the format step starts with an empty state offering Gruppenphase or KO-Phase, and "Weiter" past it needs one (up to 16 groups, up to 8 best of the next rank). The format step computes its options for "Geplante Teams" (`tournament.plannedTeams`; empty: the entered teams, or an assumption saved as the plan while there are none — so the chosen system stays while registrations are missing, with a "fehlen noch N" hint there and on the draw page; the draw itself uses the entered teams). It offers KO templates (`KO_TEMPLATES`, Sechzehntelfinale to Halbfinale), the start round (it sets "Weiter je Gruppe"/"Beste weiter" of the group stage before), single placement games and the mode — the admin preview mirrors the Strapi plan in `format-preview.ts`; design: "Turnierplaner / …" frames in `design/hvtdp-current.pen` (themed `tp-*` variables).
Routes: `/` opens the current tournament (running, else the next unfinished one; `current-tournament.guard.ts`), otherwise `/turniere` (list); `/:slug` is `TournamentShellComponent` with the tabs `''` (Übersicht), `teams`, `auslosung`, `spielplan`, `tabelle`, `statistiken`, `kantine` (only with a Kantinenwertung), `livestream`. `TournamentLiveService` holds the snapshot of `GET /api/tournaments/:slug/live` (tables, KO teams and statistics are computed by Strapi) and reloads it when `/stream` (SSE) announces a new version; without a working stream it polls every 30 s, it reloads when the page becomes visible, finished tournaments get no stream. The loading, stream and polling logic is `SnapshotLoader` (`tournament/snapshot-loader.ts`), which the admin's `AdminTournamentService` uses as well. Texts and lookups for a snapshot live in `tournament-view.ts` (`TournamentView`), sport-specific columns and labels come from `scoring` (`scoreUnit`, `drawsAllowed`, `setsMode`) and `eventTypes`. QR codes (`ui/qr-code`, npm `uqr`) and the share sheet use the current page URL.
Admin (`admin/`, lazy `/admin/…`; only on spielplan-admin.… and localhost, `admin-host.ts`, which also builds links to the public host): Strapi users with the role Turnier-Admin log in via `AdminAuthService` (`POST /api/auth/local`, JWT in localStorage, role check with `GET /api/tournaments/presets`); `authInterceptor` adds the token to CMS requests and logs out on 401. `/admin` lists the tournaments (`GET /api/tournaments/overview`), `/admin/:id/…` (documentId) has `einstellungen` (also the wizard of `/admin/neu`: Basisdaten, Format, Wertung), `teams`, `auslosung`, `spielplan` (two scheduled matches swap time and field by drag & drop on the row's handle — deliberately no tap swap, against accidental swaps; keyboard/screen-reader activation of both handles (click with `detail` 0) swaps too, and `SwapDrag` scrolls the page near the window's edges — `POST /api/tournaments/:documentId/schedule/swap`; Strapi's `checkSwap` in `schedule.js` rejects team, field and order conflicts), `live[/:match]` and `ergebnisse` (the public standings/stats components). `AdminTournamentService` holds the admin snapshot (`GET /api/tournaments/:documentId/admin`), every change goes through `run()` (toast on errors, reload afterwards), changes from other devices arrive via the public stream. HTTP calls live in `admin-api.service.ts`; forms that edit nested lists use a plain draft object with ngModel. After the draw is confirmed, the Auslosung page shows `KnockoutEditorComponent` (`admin/pages/draw/knockout-editor/`) per KO stage (also the only stage of a KO tournament): swap two slots of a round (drag & drop or tap, `admin/ui/swap-drag.ts`, shared with the draw; the placement games of a round count as one, e.g. Platz 5 ↔ 7), put another team into a slot, give it a Freilos or reset it (`POST /api/tournaments/:documentId/knockout/swap|slot|reset`, only scheduled matches). Strapi changes the slot's source and keeps the planned one in `replaces` (`src/utils/tournament/knockout.js`); a Freilos (`{ type: 'bye' }`) lets the opponent through without playing — the snapshot marks such sides `bye`/`manual` and the match `walkover`, `withoutPlay()` in `tournament-view.ts` keeps them out of the upcoming matches. Before the second group stage starts, `GroupPlacesEditorComponent` (`admin/pages/draw/group-places-editor/`) changes its places the same way (`POST …/groups/swap|place|reset`, Strapi `group-places.js`: the place in `group.sources` and in the group's matches; the admin snapshot lists `places` per group); a place with a Freilos drops out of the group, its matches show "entfällt". Both editors build on `SlotEditor` (`admin/ui/slot-editor.ts`: swap, sheet actions, closes the sheet when the slot's match starts elsewhere), `SlotRowComponent` (`admin/ui/slot-row/`) and `SlotSheetComponent` (`admin/ui/slot-sheet/`, teams already in the round are listed but disabled). The tournament description is edited with `RichTextEditorComponent` (`admin/ui/rich-text-editor/`, TipTap, ngModel): the value stays Markdown (`html-to-markdown.ts`; underline as inline `<u>`), so the public side keeps rendering it with `marked`; TipTap only lands in the admin's lazy settings chunk.
Kantinenwertung (optional per tournament, Basisdaten: on/off, currency as ISO code, public display `amounts`/`ranking`/`bars`): Strapi types `tournament-drink` and `tournament-canteen-booking` (price copied at booking time), endpoints `GET /api/tournaments/canteen`, `GET /api/tournaments/:documentId/canteen`, `POST …/canteen/bookings`, `DELETE …/canteen/bookings/:booking`; the public snapshot only carries what the display allows (`publicCanteen` in the Strapi repo's `src/utils/tournament/canteen.js`). Strapi role **Kantine** (set up by `migrate-tournament.js`): the login stores `role: 'canteen'` (presets → 403, canteen list → 200), `adminGuard` sends those accounts from the tournament pages to `/admin/kantine[/:id]` (`admin/pages/canteen/`, `CanteenService` with `SnapshotLoader`); Turnier-Admins reach it via the sidebar item "Kantine". Amounts are formatted with `formatMoney()` (`tournament-view.ts`).

**Rechnungen** (`projects/invoices`, third app; invoices.hvtdpstainz.at — local only so far): writes the club's invoices. Its data lives in a **separate Strapi instance** in the sibling repo `../hvtdp-strapi-invoices` (`environment.invoicesCmsUrl`: `http://localhost:1338` / `https://cms-invoices.hvtdpstainz.at`; README there: setup, template placeholders, API). Standalone, zoneless, OnPush, hash routing like the others; reuses `@hvtdp/ui/…` (theme toggle — shared in `src/app/ui/theme-toggle/` —, toast, empty state). Everything needs a login: `AuthService` (`POST /api/auth/local`, role check `GET /api/invoice-setting`, 403 = not role Rechnungen, JWT in localStorage `hvtdp-invoices-session`), `authInterceptor` adds the token to every `invoicesCmsUrl` request and logs out on 401. Pages: list (year chips, sums, customer filter `?kunde=`, „Überfällig“ past `dueDate`), editor `/neu` (`?von=<documentId>` copies an invoice, `?kunde=<documentId>` starts one for a customer) and `/:documentId` (plain draft object with ngModel; the name searches the customers — picking one copies name, address and payment term, a new name becomes a customer on save (Strapi), the address only changes the customer via „Beim Kunden speichern“; payment term select with due date/Skonto preview from `shared/payment.ts`, mirroring the Strapi repo's `src/utils/invoice/payment.js`; „Vorschau“ = `GET …/preview` in a new tab; „Ausstellen“ = `POST …/issue`; issued invoices read-only: PDF, bezahlt / wieder offen, stornieren) and `/import` (earlier invoices from PDF/Word, one or a batch: each file is read by Strapi's club-agnostic parser — `src/utils/invoice/parse.js` + `vocabulary.js`, README "Import" there —, reviewed and corrected here, then imported with its original document; PDF and Word twins of the same name are paired in `import/import-files.ts`, which also makes numbers unique within a batch; imported invoices are preset to paid; „Alle entfernen“ discards the list). `/kunden[/:documentId|/neu]` (customers with their invoices and sums; delete only without invoices), `/zahlungsbedingungen` (due days, Skonto %/days, optional own text, active; example text for € 100) and `/einstellungen` (the single type `invoice-setting`, `PUT /api/invoice-setting`: defaults for new invoices; Nummernkreis = `numberPattern` with `{JJJJ}`/`{JJ}`/`{MM}`/`{TT}` and one counter `{N…}`, `numberReset` daily/monthly/yearly/never — only resets whose date parts the pattern has; it follows the finest one unless another was picked —, optional `fileNamePattern` for the PDF, preview via `shared/numbering.ts`, mirroring the Strapi repo's `src/utils/invoice/numbering.js`; Import-Vokabular = the parser's word lists, seeded from `DEFAULT_VOCABULARY` by its `scripts/setup.js`; Strapi's `guard.js` refuses a scheme that can't number invoices and a vocabulary without number/date/total/currency/table-header words; sticky save bar). Data model: an invoice refers to its `customer` and `paymentTerm` and keeps a copy of name/address as billed (`recipient`); issuing writes the term onto it as text, `dueDate`, `discountPercent`/`discountUntil`, so issued invoices don't change with the customer or term (README "Customers and payment terms" there). Amounts in cents and formatted like the club's invoices (`€ 500.-`, `€ 125,50`) in `shared/money.ts`, mirroring the Strapi repo's `src/utils/invoice/totals.js`/`format.js`. Numbers follow the settings' scheme (the club's: `{JJJJ}{MM}{TT}{NN}` daily = `YYYYMMDDNN`, PDF `2026_11_06_01.pdf`), assigned by Strapi; a changed scheme applies to invoices issued afterwards; an invoice booked to the previous year (`fiscalYear`, "Buchungsjahr" in the editor; `invoiceYear()` in `shared/invoice.model.ts`) carries that year in its number's year placeholder and counts to it in the list; the PDF comes from the club's Word template (docxtemplater) converted by Gotenberg (Docker, `127.0.0.1:3300`).

## NotebookLM Skill

The `/notebooklm` skill is installed project-locally (`.claude/commands/notebooklm.md`). It uses `notebooklm-py` to automate Google NotebookLM for content generation (podcasts, videos, quizzes, etc.).

```bash
# One-time authentication (interactive browser login)
notebooklm login

# Typical workflow
notebooklm create "Notebook Title"
notebooklm source add /path/to/file.md -n <notebook-id>
notebooklm generate video -n <notebook-id>
notebooklm artifact list -n <notebook-id>          # check status
notebooklm download video ./output.mp4 -a <artifact-id> -n <notebook-id>
```

Video generation takes 15–45 minutes. Auth state is stored in `~/.notebooklm/`.

## Key Conventions

- New routes go into `src/app/app-routing/routes.ts` (components are standalone, no module registration).
- Photo album import tooling lives in `scripts/` — shell scripts produce CSV data consumed by the backend.
- Angular Material is the primary component library; Tailwind is used for layout/spacing utilities.
- Tailwind 4 is configured in CSS (no `tailwind.config.js`): the design system (`@theme`, `@utility` blocks, keyframes, dark-mode mappings) lives in `src/styles/design-system.css`, shared by `src/styles.css` (club site: Material theme, legacy CSS, Flowise/dialog rules, `@source`) and `projects/turnier/src/styles.css`. `@theme` holds the navy/dark colors (the gray/pink palettes are Tailwind 4's own); hex copies of them live in `src/assets/js/chatbot.js`, `theme.service.ts` and the `theme-color` meta tag; PostCSS via `.postcssrc.json` (the Angular builder reads only JSON configs). Global third-party CSS (Material theme, Material Icons) is imported into `layer(base)` in the apps' `styles.css` — unlayered CSS would override every utility. Component classes are `@utility` blocks; the dark-mode color mappings sit in `@layer utilities`.
- Dark mode: `ThemeService` (`src/app/ui/theme/`) sets `dark` on `<html>` (header toggle, saved as `hvtdp-theme` in localStorage, otherwise the system setting; `src/assets/js/theme-init.js`, loaded blocking in `index.html`, applies it before the first paint). Component classes in `design-system.css` carry their own `dark:` colors; gray/white/pink color utilities in templates are mapped centrally at its end. Add an explicit `dark:` class only where an element should keep a different color (e.g. `dark:bg-white` for partner logos).
- Effects (`src/styles/design-system.css` utilities): `navy-glow` (hero/footer bands), `card-highlight` (gradient border, next match), `card-tilt` + `TiltDirective` (3D tilt; parent needs `perspective-*`), `scroll-fade` (chip rows), `reveal` and `header-scroll` (scroll-driven animations). Motion is wrapped in `motion-safe`, hover-only effects in `pointer-fine`, scroll-driven ones in `@supports (animation-timeline: …)`. Don't combine `reveal` with another `animate-*` class on the same element (both set `animation`) — put it on an inner element.
- Mobile: the viewport uses `viewport-fit=cover`, so horizontal padding of full-width bars and containers uses `px-safe-*`/`pl-safe-*`/`pr-safe-*` (spacing or safe-area inset, whichever is larger) and fixed bottom bars `pb-[max(…,env(safe-area-inset-bottom))]`; use `dvh` instead of `vh`; scrolling overlays get `overscroll-contain`. Tap targets are ≥48px: give smaller controls `tap-area` (invisible 48px hit box on touch screens) and touch press feedback with `press` (both built into `chip`, `btn`, `icon-btn`, `card-interactive`).
- Cookie consent is handled by `CookieBannerComponent` (`src/app/ui/cookie-banner/`), which switches Analytics on or off.
