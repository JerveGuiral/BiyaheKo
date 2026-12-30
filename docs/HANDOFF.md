# BiyaheKo: handoff for a new session

You are continuing work on **BiyaheKo**, a commute-helper app for the Philippines (jeepney, bus, van, tricycle). It currently covers **all of Mindanao**. The project is at `C:\Users\Admin\Desktop\commute helper\biyaheko` (Windows 11). The original product plan is `docs/PLAN.md` (a copy of `C:\Users\Admin\Desktop\commute helper\plans\Commute helper app plan.md`). Read `README.md`, `docs/GO-LIVE.md` and this file before changing anything.

## Ground rules
- The user is on Windows. **PowerShell 5.1 has no `&&`**, and its execution policy blocks `npm.ps1`. Tell the user to type `npm.cmd` / `npx.cmd`, one command per line. (Git Bash also works for you.)
- It is **not a git repo** and nothing has been committed. Commit only if the user asks. Never commit `.env` files or keys.
- No Android emulator is installed (SDK platform-tools only). The app has **never been run on a real phone**. It has been verified by typecheck, tests, `expo export`, `expo-doctor` and web screenshots only.
- Data that comes from OpenStreetMap is ODbL. Keep the credit "© OpenStreetMap contributors" visible in the app.
- All fares stay `sample: true` until a person checks them against the LTFRB circulars and city ordinances. Never present them as verified. Each has `evidence` (`official`, `reported`, `estimate`), `sourceUrl` and `checkedAt`; the app shows this next to every fare. No LTFRB circular number was found, so none is cited.
- Research with sources: `C:\Users\Admin\Desktop\commute helper\reports\BiyaheKo real world readiness.md` (28 Dec 2026).

## Stack (npm workspaces monorepo)
```
biyaheko/
├─ apps/mobile/     Expo SDK 58, Expo Router (src/app), React Native 0.88.2, React 19.3, TS ~6
├─ apps/api/        NestJS 12 REST API (ESM, /v1 prefix, unplugin-swc), TS 5.9.3; in-memory storage
├─ packages/fare-engine/   fares in integer centavos, 20% discounts (student/senior/PWD), tricycle matrix, barya
├─ packages/router-lite/   offline planner (RAPTOR-like rounds + spatial grid), place search, landmark
│                          directions (tl/en/ceb), trip progress, geometry, mergePacks/packForPoint
├─ packages/shared-types/  zod schemas + report state machine shared by app and API
├─ data/            city packs + OSM importer (workspace @biyaheko/data)
└─ docs/            PLAN.md, GO-LIVE.md, HANDOFF.md
```
- The root uses TypeScript 7 and Vitest 5. The root `package.json` **overrides** pin react 19.3.0, react-dom 19.3.0, react-native-reanimated 4.7.1, react-native-worklets 0.13.3 and react-native-gesture-handler ~3.3.0, so there is exactly one copy of each. Keep these.
- Mobile libraries: zustand (persisted settings), @tanstack/react-query, i18next, react-native-reanimated 4 + worklets, gesture-handler, @expo/vector-icons (MaterialCommunityIcons), expo-linear-gradient, expo-font, expo-splash-screen, @expo-google-fonts/plus-jakarta-sans, react-native-svg, react-native-keyboard-controller, expo-build-properties, expo-location/haptics/image-picker/image-manipulator/secure-store/crypto/network, **react-native-maps 1.29.11** (works in Expo Go; Google provider on Android), and react-native-web/react-dom (web preview only).
- The API reads the **built** `dist` of the packages. Run `npm.cmd run build:packages` after changing `packages/*`.

## Commands (from `biyaheko/`)
```
npm.cmd install
npm.cmd run build:packages
npm.cmd run api                 # API on http://localhost:3000/v1 (dev mode, in-memory)
npm.cmd run mobile              # Expo dev server; scan the QR code with Expo Go
npm.cmd test                    # 99 tests: fare-engine 24, router-lite 37, shared-types 7, api 31
npm.cmd run typecheck
npm.cmd run validate:data       # validates 33 city packs + the intercity pack
npm.cmd run import:osm -w @biyaheko/data            # rebuild Mindanao data (uses data/.osm-cache)
npm.cmd run import:osm -w @biyaheko/data -- --fresh # download again from Overpass
cd apps/mobile ; npx.cmd expo export --platform android   # bundle check (~6 MB)
cd apps/mobile ; npm.cmd run check:contrast              # WCAG AA in both themes
cd apps/mobile ; npx.cmd expo-doctor                     # last result: 20/20 passed
```
Status at handoff: all of the above pass.

## Connecting to the server (no login in the app)
- The app finds the API on its own: `apps/mobile/src/lib/api.ts` uses `EXPO_PUBLIC_API_URL`, otherwise the Expo dev host (`Constants.expoConfig.hostUri`) on port 3000, otherwise `10.0.2.2:3000`. It strips any trailing `/` or `/v1`.
- The app has no login screen. On the first send, `connect()` in `lib/api.ts` posts a random device key (`lib/auth.ts`, Keystore; `sessionStorage` on the web preview) to `/auth/device` and gets a commuter account. Same key, same account. Reports from it are `verifiedReporter: false` and limited to 8 a day (`reports.service.ts`).
- OTP login remains in the API for staff only; there is no screen for it. In non-production the API returns the code. Set `SMS_PROVIDER` in `apps/api/.env` (`semaphore`, or `phone` for an Android gateway phone) to text the code instead; it is then never returned. Code: `apps/api/src/auth/sms.service.ts`. Not yet tried with a real provider. `MODERATOR_PHONES` and `LGU_OFFICER_PHONES` in `apps/api/.env` assign roles.
- If the server is unreachable, reports wait in the queue on the phone and are sent later.

## Mobile app map (apps/mobile/src)
- **Routes (`app/`):**
  - `(tabs)/` uses a custom animated tab bar; the tabs are `index` (Home), `fares`, `live`, `report` and `me`.
  - Other screens: `onboarding` (4-page parallax intro; the last page has a city SelectField with auto-detect), `search`, `results`, `route` (timeline plus a map card that opens a full-screen map Modal), `trip`, `city` (city picker modal grouped by region), `pick` (pick on map with a fixed centre pin, returned through the `usePick` store), `report-new` (3-step overcharge report) and `about` (privacy and data sources). `search?save=home|school|work` saves a place; `trip?resume=1` continues the saved trip.
- **`app/trip.tsx`:** full-screen GPS navigation.
  - The map follows the user with heading and a 45° tilt. A drag stops following; "Re-center" and overview buttons bring it back.
  - Top: an instruction banner in the leg's colour. Bottom: a card with the get-off stop, arrival time, stops left, fare and progress.
  - The screen stays on, steps and the stop alert are spoken (`voice` setting, `lib/speech.ts`), and `activeTrip` in the settings store lets Home offer to continue. The alert works **only while the screen is on**.
  - Leg changes: auto-advance within 50 m of each leg end; a stop alert by vibration plus banner; "arrived" when the last leg ends.
  - Off-route: more than the limit from the leg path for 2 fixes in a row (walk max(150, 0.4×length) m; ride 200 m with a shape, 400 m without; tricycle max(250, km×400) m) shows a Reroute button, which runs `planTrips` from the current position.
  - GPS polls every 3 s while walking, otherwise min(10 s, `gpsIntervalMs`). Overlay heights are measured with `onLayout` for map padding.
- **`components/ui.tsx`:** the UI kit (AppText, Icon, IconTile, Screen, ScreenHeader, Row, SectionTitle, Button, IconButton, Card, Chip, ChipRow, Segmented, Banner, Field, Checkbox, ListRow, EmptyState, Badge, StatusPill, ModeTag, BaryaBox).
- **`components/SkyScene.tsx`** (sky by hour, `skyPhase()`; `lift` raises the ground where a card overlaps), **`Jeepney.tsx`** (SVG), **`Backdrop.tsx`** (colour wash with two drifting glows), **`JourneyBar.tsx`** (trip drawn to scale in minutes). These need `react-native-svg`.
- **`components/pickers.tsx`:** `OptionGrid` (equal-width choice grid, replaces ragged chip rows), `SelectField` + `PickerSheet` (bottom-sheet Modal with search and group headers).
- **`components/motion.tsx`:** PressableScale, Appear, Pulse, LiveDot, Float, ProgressBar, DrawRail, Skeleton, Celebrate, haptic. Reanimated 4.7.1's default spring mass is 4, so always use `SPRING.*`.
- **`components/trust.tsx`:** EvidenceBadge, EvidenceNote. **`components/DistanceInput.tsx`:** km stepper used by Fares and the report wizard.
- **`components/map/`:** `RouteMap.tsx` (react-native-maps: casing polylines, dashed walks and estimates, pins, `fitKey`, `follow`, `onUserPan`, `onCenterChange`, ref `fit()` / `centerOn()`), `RouteMap.web.tsx` (schematic web preview only) and `types.ts`.
- **`lib/`:**
  - `theme.ts`: `useTheme()` / `makeStyles()`, light and dark; `modeStyle[mode].solid` is the only one for white text; colors, gradients, spacing, radius, TOUCH 48 / TOUCH_LG 56, `modeStyle` icons and colours; `sky` colours per time of day; `FONT` (Plus Jakarta Sans: choose the weight by family, Android ignores `fontWeight`); `NO_OUTLINE` for text boxes; `TAB_BAR` / `tabBarBottom()` for the floating tab bar. After changing a colour run `check:contrast`.
  - App icon and start-up screen: `assets/*.png` and `expo-splash-screen` in `app.json`. `_layout.tsx` keeps the start-up screen until the settings and font are ready.
  - `pack.ts`: CITY_PACKS, REGIONS, CITY_LIST, getPack, `getRegionPack()` (lazy merge of all cities plus intercity, id `mindanao`), detectCity, cityCenter.
  - `tripMap.ts`: `tripMapData(pack, itinerary, currentLeg)` returns lines, pins and paths.
  - `store.ts`: `useSettings` (persisted: lang, cityId, discount, bigText, theme, voice, activeTrip, savedPlaces, recents), `useTrip`, `usePick`.
  - `api.ts`, `auth.ts`, `live.ts` (advisories with cache plus an `unreachable` flag), `reportQueue.ts` (offline queue), `waits.ts`, `network.ts`.
  - `i18n.ts` (tl default, en, ceb) plus `i18n-extra.ts` (namespaces city, map, nav, ui), merged into the resources. **Every new string needs tl, en and ceb.** The Cebuano strings need native-speaker review.
- **Routing and search** in the app use `getRegionPack()`, so trips can cross city lines. Fares, Live routes and report zones use the home city pack (`getPack(cityId)`).
- **Keyboard:** Android apps are edge-to-edge, so the window does not shrink for the keyboard. Put every form in `Screen`: it scrolls the focused box into view with `keyboardRoom` points below it and lifts the footer button onto the keyboard (`react-native-keyboard-controller`). Modals with a text box need its `KeyboardAvoidingView`.
- **Release build:** `enableMinifyInReleaseBuilds` is off (`expo-build-properties` in `app.json`). With R8 on, the installed app did not open on an Android 13 phone; with it off, it did. The exact class was not found.
- **Design rules followed:** HCI/WCAG AA contrast, 48 dp touch targets, colour is never the only signal, reduced motion respected, "Big text" scaling, equal grids instead of wrapping chips, searchable sheets for long lists.
- **Config:** `app.json` plus `app.config.ts`. The latter adds `android.config.googleMaps.apiKey` from env `GOOGLE_MAPS_API_KEY`, which a standalone build needs; Expo Go doesn't.

## API (apps/api)
- **Controllers:** health, auth (device, otp/request, otp/verify, refresh, logout), cities (`/cities`, `/packs/:city`, `/packs/:city/manifest`, `/geocode`), fares (calc, tricycle, tricycle/zones), routes (plan, `:id/wait`, live), account (`DELETE /me`, pages `/privacy` and `/delete-account`), reports (create, mine, `:id`, `:id/evidence`), sightings, corrections, advisories, admin/moderation, lgu.
- **`cities/packs.service.ts`:** loads every city pack plus a merged region pack `mindanao` (cities + intercity, via `mergePacks`). It tolerates a missing intercity file.
- **Storage:** `store/memory-store.ts` is in-memory. With `DATA_FILE` set, `store/snapshot.ts` saves it every 5 s and at shutdown (one server only).
- **Security:** production refuses to start without `JWT_SECRET`, `PII_KEY` and `HASH_SECRET`. Phone numbers are encrypted, EXIF is stripped from photos, and requests are rate limited.

## Data (data/)
- `mindanao/cities.json` lists 33 cities with region, province, centre and radiusKm:
  - **Davao Region:** davao, tagum, panabo, samal, digos, mati
  - **Northern Mindanao:** cagayan-de-oro, iligan, malaybalay, valencia, gingoog, el-salvador, ozamiz, oroquieta, tangub
  - **SOCCSKSARGEN:** general-santos, koronadal, kidapawan, tacurong
  - **Zamboanga Peninsula:** zamboanga, dipolog, dapitan, pagadian, isabela-basilan
  - **Caraga:** butuan, cabadbaran, bayugan, surigao, tandag, bislig
  - **BARMM:** cotabato, marawi, lamitan
- `mindanao/fare-rules.json` holds the seven national rules at the 28 Sep 2026 rates (from news). `tricycle-fares.json`, `published-fares.json` (21 terminal pairs) and `reported-routes.json` (8 bus lines from Davao, traced with OSRM) feed the importer too. **Recheck the fares in the first week of January 2027.**
- `scripts/import-osm.ts` is the Overpass importer.
  - It rotates across 3 Overpass mirrors with retries and timeouts, and caches downloads in `data/.osm-cache` (git-ignored).
  - It chains ways into shapes and builds stops from OSM stops, or at towns if none are mapped.
  - On routes over 20 km it adds a stop for each city the line passes and **highway pickup points every ~3 km inside cities**. Long routes keep their mapped stop order.
  - End stops are named after the place where the line really ends, not the route's to/from tag.
  - It classifies city vs intercity routes and writes `cities/<id>/pack.json`, `regions/mindanao-intercity.json` and the generated `index.js` (exports `packs`, `intercity`, `davao`).
  - The Davao pack is merged with the hand-made `cities/davao/sample.json`, which is also the test fixture.
- **Current data:**
  - About 1.2 MB in total, with 40 intercity routes and 817 intercity stops.
  - City jeep/bus routes exist only for Davao (18), CDO (4), Butuan (4) and Surigao (2). The other cities have landmarks only (up to 320 each).
  - Tricycle fares are by distance (`distanceRule`): Davao (official page) and General Santos (reported). Elsewhere tricycle legs are **estimated** (₱15 for 4 km + ₱1/km) and labelled so.
  - Unmapped-operator city lines in Davao, CDO and Butuan are treated as jeepneys, not buses.
- **Planner behaviour:**
  - Access/egress: walk up to 800 m, or a tricycle (up to 6 km) to the nearest local stops.
  - It always also considers a tricycle (up to 12 km) to the 3 nearest intercity stops.
  - A tricycle trip never hides a jeepney/bus-only one, and a direct tricycle over 3 km shows only when nothing else goes there (or the LGU lists that pair).
  - Local and intercity stop candidates are chosen separately, so highway pickups don't crowd out city stops.
- **Verified trips:** SM Lanang → Ateneo (jeep), Limketkai → Gaisano in CDO (bus + tricycle), Davao → Tagum (bus), Butuan → Surigao (2 buses).
- Davao → General Santos now works, from a reported bus line. Stops along reported lines are not confirmed.

## Open items / next steps
1. **Test on a real Android phone in Expo Go:** sending a report, the map, trip navigation (follow, auto-advance, off-route, reroute, arrival), pick-on-map, the city picker and the tab bar.
2. **Supabase (the user agreed it's a good fit, not wired yet):**
   - Postgres + PostGIS and a private Storage bucket for photos, with optional phone Auth.
   - Keep NestJS as the only writer. Write Postgres repositories with the same methods as `memory-store.ts`. Use the `service_role` key on the server only.
   - This needs the user's Supabase project URL and keys. **Ask for them; never hardcode them.**
3. **Real data:**
   - Add/verify jeep routes outside Davao/CDO, a Davao–GenSan line, and tricycle ordinances per city.
   - Verify the fares against the LTFRB circulars, then set `sample: false`.
4. **Production:** real SMS gateway (Semaphore/M360/Twilio), Redis, hosting, an EAS build with a Google Maps key, privacy notice under RA 10173 (the Data Privacy Act). See `docs/GO-LIVE.md`.
5. **Not built yet:**
   - OCR of plate numbers, background-location alerts, push notifications, offline map tiles, the web admin/LGU dashboard.
   - The locked-screen stop alert is the most valuable next feature. It needs a development build, not Expo Go.
6. **`npm audit`:** 11 high-severity findings come from `plist` <5.0.1, a build-time dependency of the Expo config plugins (the fix is ESM-only). They don't ship in the app, but CI's `npm audit --audit-level=high` will fail.

## How the previous session verified UI (optional)
It built a web export (`npx expo export --platform web --output-dir <temp>`) and screenshotted it at 390×844 with playwright-core driving Edge (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`). That tool lived in a temporary scratch folder and may be gone; recreate it if needed. The web build shows a schematic map, not the real one.
