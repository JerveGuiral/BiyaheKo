# BiyaheKo — commute helper (MVP)

An offline-first commute app for Philippine cities outside Metro Manila. It finds jeep/bus/tricycle
routes with **landmark directions in Tagalog, English and Bisaya**, works out **fares and the exact
change (barya) to prepare**, shows the **official tricycle fare** per LGU, and lets commuters
**report overcharging** to the LGU in three steps.

The full product plan is in [docs/PLAN.md](docs/PLAN.md). This repository implements the Phase 1 MVP
(F1–F10) with data for 33 Mindanao cities, plus early versions of the Phase 2 live features. Davao City is
the suggested pilot.

> ⚠️ **No route has been checked on the ground yet.** Routes come from OpenStreetMap, bus company pages
> and a hand-made Davao sample. Jeepney, bus and UV fares are the 28 September 2026 rates as reported by
> the news; no LTFRB document has been opened. Only Davao City's tricycle fare was read on an official
> page. The app labels every fare *Official*, *From news or bus lines* or *Estimate*. Ride the routes and
> check the fares against the documents before anyone relies on them.

## What's in the box

```
biyaheko/
├─ apps/
│  ├─ mobile/        Expo SDK 58 + Expo Router app (React Native 0.88)
│  └─ api/           NestJS 12 REST API (/v1), ESM
├─ packages/
│  ├─ fare-engine/   fares, discounts, tricycle matrix, barya — pure TS, shared by app + API
│  ├─ router-lite/   offline multimodal router, place search, landmark directions, trip progress
│  └─ shared-types/  zod schemas + report state machine shared by app + API
├─ data/
│  ├─ cities/<id>/pack.json        33 Mindanao city packs (generated from OpenStreetMap)
│  ├─ cities/davao/sample.json     hand-made Davao sample (test fixture, merged into the Davao pack)
│  ├─ regions/mindanao-intercity.json   intercity bus / van network
│  ├─ mindanao/cities.json         city list: region, province, centre, radius
│  ├─ mindanao/fare-rules.json     jeepney, bus and UV fares, with source link and evidence label
│  ├─ mindanao/tricycle-fares.json tricycle fares by city
│  ├─ mindanao/published-fares.json   terminal-to-terminal bus fares
│  ├─ mindanao/reported-routes.json   bus lines from operators that OpenStreetMap lacks
│  └─ scripts/import-osm.ts        the OpenStreetMap importer
├─ docs/PLAN.md      the product plan
└─ .github/workflows/ci.yml
```

## Run it

Requirements: Node 22.13+ (tested on Node 24), npm 11.

Run each command on its own line. Windows PowerShell 5.1 does not support `&&`. `npm run api` and
`npm run mobile` keep running, so start each one in its own terminal. If PowerShell says *"running
scripts is disabled"*, type `npm.cmd`/`npx.cmd` instead of `npm`/`npx`, or run
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.

```bash
npm install
npm run build:packages      # compiles the shared packages for the API

# API on http://localhost:3000 (in-memory, development mode)
cp apps/api/.env.example apps/api/.env   # optional
npm run api

# Mobile app (Expo dev server; open in Expo Go or a dev build)
npm run mobile          # the app finds the API on your PC by itself (same Wi-Fi, port 3000)
```

Route search, fares, the tricycle checker and in-trip mode all work **without the API**. The API is
only needed for sending reports, sightings and corrections, and for advisories.

**There is no login in the app.** The first time someone sends something, the app makes a random key, keeps it
in the phone's secure storage and introduces itself with it (`POST /v1/auth/device`). That is how "My reports"
and "Delete what I sent" work without a phone number. These reports carry `verifiedReporter: false` for
moderators and the LGU, and are limited to 8 a day per phone.

**Staff** (moderators, LGU officers) still log in with a phone number and a code, through the API only:
`POST /v1/auth/otp/request` and `/otp/verify`. Outside production the code comes back in the response.
`MODERATOR_PHONES` and `LGU_OFFICER_PHONES` in `apps/api/.env` decide who gets which role.

### Checks

```bash
npm test               # fare engine, router, geometry, schemas, API end-to-end
npm run typecheck      # all workspaces
npm run validate:data  # city pack structure checks
cd apps/mobile
npm run check:contrast # text contrast (WCAG AA) in the light and dark themes
npx expo export --platform android   # proves the app bundles
```

### Mindanao data (OpenStreetMap)

```bash
npm run import:osm -w @biyaheko/data            # uses the download cache in data/.osm-cache
npm run import:osm -w @biyaheko/data -- --fresh # download again
```

The importer downloads public-transport routes and places for Mindanao from the Overpass API, chains
the ways into route shapes, makes stops (from OSM stops, or from towns along intercity lines), picks
up to 320 landmarks per city, and writes one pack per city plus an intercity pack. Each city pack is
validated. If the Overpass server is busy, cities that failed are left with landmarks only and the
run says which ones; run it again later to fill them in.

OSM lacks several main bus lines from Davao (General Santos, Koronadal, Cotabato, Tacurong, Cagayan de Oro,
Butuan, Surigao, Mati). They are added from operator and news pages through `mindanao/reported-routes.json`
and labelled as reported: the road between the towns is traced, so stops in between are not confirmed.

**Know the limits:** OSM has many intercity bus lines and some jeepney routes (mostly Davao and
Cagayan de Oro), but most small cities have **no jeepney routes mapped yet**. There, the app still
finds places and plans walk and tricycle legs. Tricycle fares are marked *estimate* unless a city
ordinance is encoded. All fares are `sample: true` until checked against the LTFRB circulars and
ordinances. Data © OpenStreetMap contributors (ODbL). The credit is shown in the app.

### Map and navigation

- Route details show the trip on a map (Google Maps on Android, Apple Maps on iOS, via
  `react-native-maps`, which works in Expo Go). Rides follow the route shape, walks are dashed.
- Trip mode is turn-by-turn: the camera follows you, tilted toward your heading. It moves to the next
  step when you reach each stop and warns you before your stop. It detects when you leave the route
  (2 GPS fixes in a row beyond a margin) and offers a new route from where you are. It ends the trip
  when you reach the destination.
- Search has *Pick on map*, for places without a name in the data.
- A standalone Android build needs a Google Maps key; see GO-LIVE §3.

## Features vs. the plan

| Plan | Status |
|---|---|
| F1 Route finder (cheapest / fastest / fewest transfers) | ✅ on-device, round-based router (≤ 2 transfers), dominated options hidden |
| F2 Landmark directions | ✅ "Sumakay ng jeep na 'Toril – Bankerohan' sa harap ng…", "Para po sa…", Bisaya "Lugar lang sa…" |
| F3 Fare calculator + student/senior/PWD 20% | ✅ fares stored as data with legal basis and date, never hard-coded |
| F4 Barya prep | ✅ |
| F5 Tricycle fare checker | ✅ by distance (Davao, General Santos) or zone to zone, source shown |
| F6 Overcharge report (3 steps) | ✅ photo (EXIF stripped on device and server), offline queue, idempotent, status tracking. **OCR not yet**: typed number |
| F7 Offline city pack | ✅ bundled pack + manifest/ETag update check. Delta downloads and signing are not built |
| F8 In-trip mode + stop alert | ✅ foreground GPS, 5–30 s adaptive sampling, vibration, voice and banner at 300 m, early warning on long rides, trip can be resumed. **Only while the screen is on** |
| F9 Tagalog / English / Bisaya | ✅ (Bisaya copy needs native-speaker review) |
| F10 Suggest a correction | ✅ with moderator review |
| F11 Live sightings + wait estimate | ✅ API + app (route proximity check, TTL, 2-reporter confirmation) |
| F12 Advisories | ⚠️ crowd flood reports + one seeded sample advisory; no PAGASA/LGU ingest yet |
| F13 SOS / trip sharing | ⚠️ route and live-position sharing (one time) via the share sheet and a 911 button only; no SOS flow |
| Moderator + LGU flows | ✅ as API endpoints (LGU-scoped, audit-logged); **no web admin UI yet** |

### Design, motion and accessibility

- **Look:** a pale sea-mist background, muted teal, mango for the main action, and rounded cards. Home
  shows the sky at the current hour, Mount Apo and a jeepney (`components/SkyScene.tsx`). Every tab has a
  soft colour wash behind it (`components/Backdrop.tsx`). Design tokens are in
  `apps/mobile/src/lib/theme.ts` and the component kit in `apps/mobile/src/components/ui.tsx`.
- **Font:** Plus Jakarta Sans, bundled with the app. Pick a weight with `FONT.regular/semibold/bold/heavy`,
  not `fontWeight`, which Android ignores for custom fonts.
- **Trip bar:** each route is drawn to scale in minutes (`components/JourneyBar.tsx`), so options can be
  compared at a glance.
- **Themes:** light and dark, following the phone or chosen under *Ako*.
- **Motion** (Reanimated, `components/motion.tsx`): short press feedback, list entrances under a third of a
  second, a sliding segmented control and tab pill, drifting clouds, a jeepney that drives in once, a route line that draws itself and the pulsing stop alert. Always set
  `mass` on springs (use `SPRING`): Reanimated's default makes them slow and bouncy. All
  motion is off when the phone's "Remove animations / Reduce motion" setting is on.
- **First-run intro:** 4 skippable screens. Language comes first, then what the app does, then setup
  (city, offline pack, and location explained before it is requested). It can be replayed from *Ako*.
- **HCI rules applied:**
  - Main actions sit at the bottom, in reach of the thumb, with large touch targets (48–56 dp).
  - At most 3 route options are shown first.
  - Saved places, recent trips and chips mean less typing.
  - Online/offline status is always visible, and Next buttons stay disabled until their step is valid.
  - Every report step shows its name and has an Edit shortcut.
  - Colour is never the only signal.
  - Text passes AA contrast, and "Big text" scales the whole UI.

**Making it work in the real world** (real data, server, SMS, Play Store, privacy law, user testing):
see [docs/GO-LIVE.md](docs/GO-LIVE.md).

### Deliberate gaps (next steps)

- **Persistence**: the API keeps everything in memory. Set `DATA_FILE` to save it to one file through
  restarts, which is enough for a small closed test on one server. For a public launch: PostgreSQL 16 + PostGIS and Redis (no Docker was
  available while building this).
- **Routing engine**: the API uses `router-lite` (the same code as the app). OpenTripPlanner 2 + GTFS is
  planned for scale.
- **Map data**: maps use Google/Apple base maps; the routes drawn on them come from the packs. Offline
  base-map tiles are not bundled, so the map background needs data (routes, fares and directions work
  offline).
- **OCR**, background-location stop alerts, push notifications (FCM), a real SMS gateway, the
  web-admin/LGU dashboard are not built yet.
- The app has been typechecked and bundled but **not yet run on a device**. Do a pass on a budget
  Android phone before testing it with users.

## Security and privacy notes

- Tokens are kept in the Keychain/Keystore (expo-secure-store). Access JWTs last 15 minutes; refresh tokens rotate, and reusing an old one revokes the whole family.
- Phone and vehicle numbers are AES-256-GCM encrypted at rest, with HMAC lookups. Logs mask phone numbers.
- Reports without a phone number: random 256-bit device key, stored only as an HMAC; marked not verified, 8 a day per phone. A reinstall gives a new key, so the limit slows abuse but cannot stop it.
- OTP (staff): per-number cooldown, an hourly cap and an attempt limit, plus per-IP throttling.
- Reports are never public. LGU officers see only their own LGU's reports and never the reporter's identity. Public stats are aggregates only.
- Errors use RFC 7807 problem+json with message keys, plus helmet headers and a strict CORS allow-list.
- Search history, saved places and recent trips stay on the device. "Delete my data on this phone" clears them.
- *Ako → Delete my account* (`DELETE /v1/me`) and the web page `/delete-account` remove the account. Reports the LGU already has are kept without the reporter's identity, note or location. `/privacy` serves the privacy notice; set `OPERATOR_NAME` and `CONTACT_EMAIL`.
