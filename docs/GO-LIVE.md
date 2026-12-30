# Taking BiyaheKo from prototype to the real world

> The sourced research behind these steps (fares, Play Store rules, privacy law, costs) is in
> `reports/BiyaheKo real world readiness.md`, one folder above this project.

The app works end to end today, but on **routes nobody has ridden to check**, a **single-file server** and **your PC only**.
These are the steps to make it something real commuters can rely on, in priority order. Steps 1–3 are
required before anyone outside your team uses it.

---

## 0. Try it on your phone today (30 minutes)

1. Install **Expo Go** from the Play Store or App Store.
2. In PowerShell, from the `biyaheko` folder:
   ```powershell
   npm.cmd install
   npm.cmd run build:packages
   npm.cmd run api          # terminal 1
   npm.cmd run mobile       # terminal 2: scan the QR code with Expo Go
   ```
3. For reports and advisories to work from the phone, the phone must reach the API on your PC:
   - Keep `npm.cmd run api` running. Phone and PC must be on the same Wi-Fi.
   - The app finds your PC by itself: it uses the same address Expo Go used to load the app, on port
     3000. You do **not** need an `.env` file for this.
   - Allow Node.js through Windows Firewall when asked (tick **Private networks**). If you missed the
     prompt: Windows Security → Firewall → Allow an app → Node.js → Private.
   - Nobody has to log in. The app recognises each phone by a random key it makes itself.
   - Only for staff logins (moderators, city office): to text real codes while testing, install *SMS Gateway for Android* (sms-gate.app) on an Android
     phone with a SIM on the same Wi-Fi, start its *Local Server*, and put its address and login in
     `apps/api/.env`: `SMS_PROVIDER=phone`, `SMS_PHONE_URL=http://<phone address>:8080`,
     `SMS_PHONE_USER`, `SMS_PHONE_PASSWORD`. Restart the API. Use it on your own Wi-Fi only.
   - If a report stays "waiting", open `http://<your PC's address>:3000/health` in the phone's browser; if it does not load, it is the firewall or
     the Wi-Fi (some public/office Wi-Fi blocks phone-to-PC traffic; use your phone's hotspot instead).
   - Only if your setup is unusual, set the address yourself in `apps/mobile/.env`:
     `EXPO_PUBLIC_API_URL=http://192.168.1.23:3000` (no `/v1` at the end; the app adds it).

Everything in the app (animations, icons, gradients, location, camera) runs inside Expo Go.

---

## 1. Real data: the most important step

A commute app is only as good as its routes and fares. Wrong data is worse than no app.

**Routes and stops**
- Get the official route descriptions for your pilot city from the **LTFRB regional office** (franchise
  route descriptions) and the **city transport / traffic office**.
- **Ride every route** and record it with a GPS logger app (e.g. OsmAnd or "GPS Logger"): the path,
  where people actually board and alight, and the exact **signboard text** on the vehicle.
- At each stop, note the **landmark** people use ("sa tapat ng Gaisano", "sa may Jollibee"), because the
  app gives directions by landmark.
- Routes already mapped in **OpenStreetMap** are imported for all of Mindanao by
  `npm.cmd run import:osm -w @biyaheko/data` (see the README). Treat them as a starting point: OSM has
  few jeepney routes outside Davao and Cagayan de Oro, and most stop names are generic. Fix what you
  find in OSM itself too (credit: "© OpenStreetMap contributors", ODbL licence).
- Encode everything into `data/cities/<city>/pack.json` (same format as the Davao sample), then run
  `npm.cmd run validate:data`.

**Fares**
- Jeep and bus: get the **current LTFRB Memorandum Circular** and fare matrix for each vehicle type
  (traditional PUJ, modern PUJ, ordinary and aircon bus). Encode the base fare, base km and per-km rate,
  the circular number and its effective date.
- The app already carries the 28 September 2026 rates **as reported by the news**. The temporary guides run
  out on 31 December 2026, so check again in the first week of January.
- Tricycle: get a **certified copy of the city's tricycle fare ordinance** from the Sangguniang
  Panlungsod (city council) or the Tricycle Franchising and Regulatory Board. Encode it in
  `data/mindanao/tricycle-fares.json` exactly as written. Davao City (official page) and General Santos
  (news) are in; ask Davao for the signed resolution.
- Set `"sample": false` and `"evidence": "official"` only after a second person has checked each number against the document.
- Plan for changes: fares change by circular or ordinance. Assign someone to watch for new ones and
  publish a new pack version (the app already checks `/packs/:city/manifest`).

**Partnership**
- Before launch, meet the **city transport office / LGU**. Overcharge reports are only useful if
  someone at the LGU receives and acts on them. Agree who receives the reports, how quickly they are
  handled, and what the app may say about outcomes. A written MOA helps.

---

## 2. A real server (backend)

The API in `apps/api` already has the endpoints, validation and security logic. What it lacks is
persistent storage and real infrastructure.

| Now | Change to | Why |
|---|---|---|
| In-memory store, optionally saved to one file (`DATA_FILE`) | **PostgreSQL + PostGIS** (managed: Supabase, Neon, AWS RDS, or Google Cloud SQL) | Data survives restarts; spatial queries for sightings |
| In-memory OTP, rate limits, sightings TTL | **Redis** (Upstash or managed Redis) | Works across several server instances |
| Staff login code returned by the API (dev mode) | **SMS gateway**: Semaphore is built in; set `SMS_PROVIDER=semaphore`, `SEMAPHORE_API_KEY` and `SEMAPHORE_SENDER_NAME` in `apps/api/.env` | Needed only for staff logins. Register a sender name with the provider. `SMS_DAILY_LIMIT` caps the cost |
| Photos on local disk | **Private object storage** (S3, Cloudflare R2, or GCS) with short-lived signed URLs | Durable and private |
| Runs on your PC | **Container hosting** in a nearby region (Singapore): Render, Railway, Fly.io, Google Cloud Run, or AWS | Reachable 24/7 over HTTPS |

### Should we use Supabase? Yes — for the database, file storage and (optionally) login

Supabase is managed **PostgreSQL with PostGIS**, plus **Storage** and **Auth**, with a free tier and a
Singapore region. It fits this app well:

- **Database:** create a project (region: Southeast Asia/Singapore), enable the `postgis` extension, and
  point the API at it with `DATABASE_URL` (use the *connection pooler* URL). Keep the NestJS API as the
  only thing that writes reports, sightings and corrections, so the validation, rate limits,
  encryption of phone numbers and the LGU workflow stay in one place.
- **Storage:** a *private* bucket for report photos; the API hands out short-lived signed URLs.
- **Login (staff only; commuters have none):** keep the current OTP flow (the API sends the SMS through Semaphore/M360 and issues its
  own tokens), **or** switch to Supabase phone Auth with an SMS provider (Twilio, MessageBird, Vonage or
  a custom SMS hook for a local gateway) and have the API verify Supabase JWTs. Either way, SMS costs
  money per message and needs a registered sender name.
- **Do not** let the app read or write report tables directly with the anon key. If you ever do, turn
  on Row Level Security first. City packs stay as static files on a CDN (Supabase Storage works).
- Keys: the `service_role` key and the database password belong only on the server (secret manager),
  never in the app or in git. The app needs at most the public URL and the anon key.

Steps:
1. Write repository classes for Postgres with the same methods as `memory-store.ts`, so the services
   don't change. Use migrations (Prisma, Drizzle or TypeORM).
2. Add a `Dockerfile` for `apps/api` and deploy it.
3. Set the production environment variables (see `apps/api/.env.example`). The server refuses to start in
   production without real `JWT_SECRET`, `PII_KEY` and `HASH_SECRET`. Generate them randomly and keep
   them in the host's secret manager, never in git.
4. Put it behind a domain with HTTPS, e.g. `https://api.biyaheko.ph`.
5. Turn on daily database backups, error monitoring (Sentry) and uptime alerts.

---

## 3. A real app release

1. **Point the app to the real server.** Set `EXPO_PUBLIC_API_URL=https://api.your-domain` (no `/v1`)
   in the EAS build profile.
   **Maps:** Expo Go already shows Google Maps. A standalone Android build needs its own key: create a
   *Maps SDK for Android* key in Google Cloud (restrict it to your app's package name and SHA-1) and add
   it under `android.config.googleMaps.apiKey` in the app config (read it from an EAS secret, not git).
2. **Brand assets.** The jeepney icon, adaptive Android icon and start-up screen are in
   `apps/mobile/assets/`. Check them on a real phone; replace the files to change them.
3. **Build with EAS** (free tier works):
   ```powershell
   npx.cmd eas-cli@latest login
   npx.cmd eas-cli@latest build:configure
   npx.cmd eas-cli@latest build --platform android --profile preview   # APK to share with testers
   npx.cmd eas-cli@latest build --platform android --profile production # AAB for Play Store
   ```
4. **Google Play Console** (one-time US$25): create the app, fill in the **Data safety** form
   (location, photos, a random device key), add a **privacy policy URL**, and use **Internal testing** and then
   **Closed testing** (new personal accounts need at least 12 testers for 14 days in a row) before going
   public. The API serves the privacy policy at `/privacy` and the account-deletion page at `/delete-account`;
   set `OPERATOR_NAME` and `CONTACT_EMAIL`, and have a lawyer read both. Explain why the app needs location.
5. Ship fixes with `eas update`, so you don't need a full store release for JavaScript changes.

---

## 4. Law and privacy (Philippines)

- **Data Privacy Act of 2012 (RA 10173).** You collect location, photos, a random key per phone, and phone numbers of staff. Write a
  plain-language privacy notice (Tagalog, English, Bisaya), name a Data Protection Officer, keep a
  record of processing, and check whether you must register with the **National Privacy Commission**.
  The app already minimises data: no location history, photos have their location data removed, and
  personal data is encrypted.
- **Fares disclaimer.** Show that fares are based on the cited circular or ordinance and may change.
  The app already shows the source of every fare.
- **Reports about drivers.** Reports must stay unverified allegations. Never publish plate numbers.
  The LGU sees reports without the reporter's identity. Keep it that way.

---

## 5. Features to finish for real-world use

In priority order:
1. **Download city packs** from the server (`/packs/:city`) into phone storage, instead of only the pack
   bundled with the app, so data updates reach users without an app update.
2. **Push notifications** (`expo-notifications`) for report status changes and major advisories.
3. **Background stop alert** that still works with the screen off. This needs `expo-location` background
   mode, a foreground-service notification, and a Play Store justification.
4. **Plate number reading** from the photo (on-device OCR).
5. **Moderator and LGU web dashboard.** The API endpoints exist (`/admin/*`, `/lgu/*`); they need screens.

---

## 6. Test with real people before launch

- **Devices:** test on at least one cheap Android phone (2–3 GB RAM). Most of your users will have one.
- **Usability rounds:** 5–8 real commuters per round (students, seniors, PWD, first-time visitors). Give
  them tasks ("go from Toril to SM Lanang", "check the tricycle fare to Matina") and watch silently.
  Fix the problems, then run another round.
- **Field test:** ride the routes with the app in trip mode and confirm the "Para po!" alert fires early
  enough.
- **Accessibility:** go through every screen with **TalkBack** on, with the largest system font, and with
  the app's "Malaking text" switched on.
- **Languages:** have native speakers review the Tagalog and especially the Bisaya text.

---

## 7. Pilot, then grow

1. Launch in **one city** with a small closed beta (50–200 commuters).
2. Use the in-app route corrections and "Was the route correct?" answers to fix the data every week.
3. Recruit 2–3 **community moderators** for reports and sightings.
4. Expand to the next city only when the first one's data stays accurate.
