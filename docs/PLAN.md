# BiyaheKo: Commute Helper App Plan

*Working name: "BiyaheKo" ("my trip"). Check app stores and trademarks before you commit to it.*
*Stack: React Native (mobile) + Node.js (backend). Plan date: December 2026.*

---

## Contents

1. Problem and goals
2. Users and personas
3. Features (MVP and later)
4. Use case diagram
5. App flow (user flows)
6. System architecture
7. Data flow (DFD levels 0 and 1, plus sequence diagrams)
8. Data model (ERD)
9. API design
10. UI/UX design
11. HCI principles applied
12. Usability and accessibility
13. Security and privacy
14. Non-functional requirements
15. Testing strategy
16. Roadmap and team
17. Business model and KPIs
18. Risks and mitigations
19. Appendix: PlantUML use case diagram

---

## 1. Problem and goals

### 1.1 The problem (from the research)

| Pain point | Evidence | What the app does about it |
|---|---|---|
| Not knowing which jeep, bus or UV to take, or where exactly to get on and off | Sakay.ph reviews cite wrong pickup and drop-off points; coverage outside Metro Manila is weak | A multimodal route finder with **landmark-based** stop directions |
| Unclear fares, plus the "barya" (exact change) problem | Jeep drivers work out distance fares in their heads; "barya lang sa umaga" | A fare calculator for each leg and a "barya prep" helper |
| Tricycle overcharging | Each LGU sets its own fare matrix; complaints from General Santos to Dagupan; no national database | A tricycle fare matrix for each town, plus a 3-step overcharge report sent to the LGU |
| No live arrival info for jeepneys and buses | Live tracking exists only in a few pilot fleets | Crowdsourced "vehicle sightings" and terminal queue reports; cooperative GPS feeds later |
| Congestion and floods | The Philippines had the worst congestion in Asia in 2025 (Davao 66%, Manila 57%); flood strandings happen every year | A flood and advisory layer ("passable / not passable", Libreng Sakay posts) |
| Women's safety while commuting | Harassment is under-reported (Safe Spaces Act, RA 11313) | Trip sharing, a discreet SOS, and hotline information |
| Cities outside Manila are underserved | Cebu BRT and Davao buses are delayed (Davao possibly to 2028) | Launch **outside** Metro Manila first (Davao, GenSan, Dagupan or a partner LGU) |

### 1.2 Goals

- **G1:** A commuter finds a correct route, with total fare and landmarks, in under 30 seconds.
- **G2:** A commuter can work out the fair tricycle fare in their town before they ride.
- **G3:** A commuter can file an overcharge report in under 60 seconds, and the LGU actually receives it.
- **G4:** The app works on a budget Android phone (2 GB RAM, Android 8+) with weak or no data.
- **G5:** It fits Filipino habits: Taglish and Bisaya, landmarks, Facebook and Messenger sharing, GCash-era expectations.

### 1.3 Non-goals (for now)

- Ride-hailing or booking (Grab, Angkas and JoyRide already own this, and it is heavily regulated).
- Handling fare payments or holding money (that needs BSP licensing; the research says not to).
- Real-time GPS of every jeepney (needs operator deals; planned for Phase 3).

---

## 2. Users and personas

| Persona | Profile | Needs | Constraints |
|---|---|---|---|
| **Ana, 20, student (Davao)** | Rides jeep plus tricycle daily | Cheapest route, student discount, safety at night | P15 Facebook-only promo data, Infinix phone |
| **Mang Ben, 63, retiree (Dagupan)** | Goes to the hospital and the market | Big text, Tagalog, fair tricycle fare, senior discount | Low digital literacy, poor eyesight |
| **Carlo, 28, BPO agent (Cebu)** | Night-shift commute | Live "is there a jeep?", flood alerts, trip sharing | Leaves at 2 a.m., worries about battery |
| **Liza, 35, OFW visiting home** | Unfamiliar with new routes | Simple directions, "what to tell the driver" | Roaming or no SIM, so relies on offline maps |
| **LGU traffic officer** | Handles fare complaints | Organized, evidence-backed reports; statistics | Uses a desktop browser, not the app |
| **App moderator** | Our staff or volunteers | Verify routes, fares and reports quickly | Web admin panel |

---

## 3. Features

### 3.1 MVP (Phase 1)

| # | Feature | Description |
|---|---|---|
| F1 | **Route finder** | From A to B (search, map pin or "current location"). Results combine jeep, bus, UV, tricycle, train and walking, ranked by *cheapest*, *fastest* or *fewest transfers*. |
| F2 | **Landmark directions** | Each step reads like a local would say it: "Sumakay ng jeep na 'Toril–Bankerohan' sa tapat ng Jollibee," "Para po sa may Gaisano." |
| F3 | **Fare calculator** | Fare per leg and in total, using LTFRB formulas for jeeps and buses and the LGU matrix for tricycles. Student, senior and PWD 20% discount toggle (RA 11314, RA 9994, RA 10754). **All fare values are kept in the database and updated when regulators change them, never hard-coded.** |
| F4 | **Barya prep** | "Prepare: 1×P20, 1×P10, 2×P1 coins" for each leg, so you don't hand over a P500 bill. |
| F5 | **Tricycle fare checker** | Pick your town, then your origin and destination zones or barangays, to see the official fare, the source ordinance and the effective date. |
| F6 | **Overcharge report** | 3 steps: plate or body number (photo, read automatically by OCR), fare charged vs. official fare (auto-filled), then confirm. The report goes to the LGU's queue or email. You can track its status. |
| F7 | **Offline city pack** | One-time download (~10–25 MB) with routes, stops, landmarks, fare tables and map tiles. Route search works with no data. |
| F8 | **In-trip mode** | Big-text step view and a vibration and sound alert near your stop: "Malapit na ang babaan mo." |
| F9 | **Languages** | Tagalog, English, Cebuano/Bisaya at launch; Ilocano and Hiligaynon later. |
| F10 | **Suggest a correction** | "This route is wrong / this jeep no longer passes here," with moderator review. |

### 3.2 Phase 2

| # | Feature | Description |
|---|---|---|
| F11 | **Live sightings** | One tap: "Jeep 'Bankerohan' just passed here," or "Long line at the terminal (~30 people)." Others see an estimated wait. |
| F12 | **Advisories layer** | Flood-passable roads (crowd reports plus PAGASA rainfall warnings), class and work suspensions from verified sources, Libreng Sakay points, road closures. |
| F13 | **Trip sharing and SOS** | Share a live trip link through Messenger or SMS. A discreet SOS (press power 3× or hold a button) sends your location to saved contacts and shows the 911 and PNP hotlines. Includes Safe Spaces Act information. |
| F14 | **Saved places and commute reminders** | "Leave by 6:40 to reach school by 7:30," based on typical traffic. |
| F15 | **Gamified contribution** | Points and badges ("Suki Reporter") for verified reports and route fixes. |

### 3.3 Phase 3

| # | Feature | Description |
|---|---|---|
| F16 | **Cooperative GPS feed** | Modernized-jeep cooperatives (81% of units are now consolidated) share GPS, so ETAs come from real vehicle positions. |
| F17 | **LGU dashboard** | Web dashboard: overcharge hotspots, repeat offenders by body number, complaint trends. This is the paid B2G product. |
| F18 | **Ferry and provincial bus info** | Port queue status and links to the PPA ORAS system and to shipping lines' online ticketing. |
| F19 | **Messenger bot** | Route and fare lookup inside Messenger, for users on Facebook-only data. |

---

## 4. Use case diagram

**Actors**
- **Commuter (Guest):** can search, calculate fares and view advisories without an account.
- **Registered Commuter:** everything a Guest can do, plus reporting, sightings, saved places and SOS.
- **Moderator / Admin:** verifies data and reports.
- **LGU Officer:** receives and resolves overcharge reports.
- **Transport Cooperative:** shares fleet GPS (Phase 3).
- **External systems:** Routing Engine, SMS/OTP Gateway, Push Service (FCM), Advisory sources (PAGASA, DepEd, LGU pages).

```mermaid
flowchart LR
    Guest["Actor: Commuter (Guest)"]
    Reg["Actor: Registered Commuter"]
    Mod["Actor: Moderator / Admin"]
    LGU["Actor: LGU Officer"]
    Coop["Actor: Transport Cooperative"]
    SMS["System: SMS / OTP Gateway"]
    Push["System: Push Service (FCM)"]
    Adv["System: Advisory Sources"]

    subgraph APP["BiyaheKo System"]
        UC1(["Search route"])
        UC2(["View landmark directions"])
        UC3(["Calculate fare"])
        UC4(["Prepare barya"])
        UC5(["Check tricycle fare"])
        UC6(["Download offline city pack"])
        UC7(["View advisories"])
        UC8(["Register / log in with OTP"])
        UC9(["Report overcharging"])
        UC10(["Capture plate photo + OCR"])
        UC11(["Track report status"])
        UC12(["Report vehicle sighting / queue"])
        UC13(["View live wait estimate"])
        UC14(["Start in-trip mode + stop alert"])
        UC15(["Share trip / trigger SOS"])
        UC16(["Suggest route correction"])
        UC17(["Moderate reports & corrections"])
        UC18(["Manage routes & fare matrices"])
        UC19(["Review & resolve reports"])
        UC20(["View LGU dashboard"])
        UC21(["Publish fleet GPS feed"])
        UC22(["Apply fare discount"])
    end

    Reg -. "is a" .-> Guest

    Guest --> UC1
    Guest --> UC3
    Guest --> UC5
    Guest --> UC6
    Guest --> UC7
    Guest --> UC14
    Guest --> UC8

    Reg --> UC9
    Reg --> UC11
    Reg --> UC12
    Reg --> UC15
    Reg --> UC16

    UC1 -. "include" .-> UC2
    UC1 -. "include" .-> UC3
    UC3 -. "extend" .-> UC4
    UC3 -. "extend" .-> UC22
    UC9 -. "include" .-> UC10
    UC9 -. "include" .-> UC5
    UC13 -. "extend" .-> UC1
    UC12 -. "extend" .-> UC13

    Mod --> UC17
    Mod --> UC18
    LGU --> UC19
    LGU --> UC20
    Coop --> UC21

    UC8 --- SMS
    UC11 --- Push
    UC7 --- Adv
```

> For formal UML (ellipses, stick figures), see the PlantUML version in **Appendix 19**. Paste it into planttext.com or draw.io.

### 4.1 Use case descriptions (key ones)

**UC1: Search route**
- **Actor:** Commuter
- **Precondition:** A city pack is downloaded, or the phone is online.
- **Main flow:**
  1. The user taps "Saan ka pupunta?"
  2. The user enters a destination (search, landmark or map pin).
  3. The app gets the origin (GPS or typed).
  4. The system returns up to 5 options with modes, time, fare and transfers.
  5. The user picks one, and the step-by-step directions are shown.
- **Alternate flows:**
  - 3a: GPS is denied. The user types the origin.
  - 4a: The phone is offline. The app routes on the device using the city pack.
  - 4b: No route is found. The app suggests the nearest reachable point plus a tricycle or walking leg, and offers "Suggest a route."
- **Postcondition:** The route is saved in recent searches (on the device only).

**UC9: Report overcharging**
- **Actor:** Registered Commuter
- **Precondition:** The user is logged in (verified by OTP) and location permission is granted, or the location is entered manually.
- **Main flow:**
  1. The user taps "I-report" on the tricycle fare screen or the home screen.
  2. The user takes a photo of the plate or body number; OCR fills in the number and the user confirms it.
  3. The app fills in the route and the official fare from UC5; the user enters the fare actually charged.
  4. The user can add a short note.
  5. The user confirms the consent text.
  6. The system saves the report, strips photo metadata (EXIF), and runs duplicate and spam checks.
  7. A moderator verifies the report and it is forwarded to the LGU.
  8. The user is notified of each status change.
- **Alternate flows:**
  - 2a: OCR fails. The user types the number manually.
  - 6a: The phone is offline. The report is queued and sent when a connection returns.
  - 7a: The report is a duplicate. It is merged with the existing one.
- **Business rule:** Reports are **never shown publicly with a plate or body number** (libel and privacy risk). The public sees only aggregate counts per area.

**UC14: In-trip mode with stop alert**
- **Main flow:**
  1. The user taps "Simulan ang biyahe" (start trip).
  2. The app sets a geofence around each alighting point.
  3. When the user is within about 300 m, the phone vibrates, plays a sound and shows "Para na po!"
- **Battery rule:** GPS samples only every 15–30 seconds, and more often only near a stop.

---

## 5. App flow (user flows)

### 5.1 Overall app flow

```mermaid
flowchart TD
    A([Launch app]) --> B{First time?}
    B -- Yes --> C[Pick language: Tagalog / English / Bisaya]
    C --> D[Pick city / town]
    D --> E[Explain location permission, then ask]
    E --> F[Offer offline city pack download - Wi-Fi recommended]
    F --> H
    B -- No --> H[Home: 'Saan ka pupunta?']

    H --> R1[Search route]
    H --> T1[Tricycle fare checker]
    H --> P1[Report]
    H --> L1[Live / Advisories]
    H --> S1[Profile & settings]

    R1 --> R2[Route options list]
    R2 --> R3[Route details: steps + landmarks + fare + barya prep]
    R3 --> R4{Start trip?}
    R4 -- Yes --> R5[In-trip mode]
    R5 --> R6[Stop alert: 'Malapit na ang babaan mo']
    R6 --> R7{Last leg done?}
    R7 -- No --> R5
    R7 -- Yes --> R8[Arrived: rate route accuracy / report problem]
    R4 -- No --> R9[Save / share route via Messenger]

    T1 --> T2[Official fare + ordinance source]
    T2 --> T3{Overcharged?}
    T3 -- Yes --> P1

    P1 --> P0{Logged in?}
    P0 -- No --> OTP[Enter mobile no. then OTP]
    OTP --> P2
    P0 -- Yes --> P2[Step 1: photo of plate / body no.]
    P2 --> P3[Step 2: fare charged vs official]
    P3 --> P4[Step 3: review + consent + submit]
    P4 --> P5[Report status tracker]
```

### 5.2 Overcharge report status (state machine)

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Queued: submitted offline
    Queued --> Submitted: connection restored
    Draft --> Submitted: submitted online
    Submitted --> AutoChecked: duplicate / spam / geo checks
    AutoChecked --> Rejected: spam or invalid
    AutoChecked --> Merged: duplicate
    AutoChecked --> InReview
    InReview --> Rejected: insufficient evidence
    InReview --> ForwardedToLGU: verified
    ForwardedToLGU --> ActionTaken: LGU marks resolved
    ForwardedToLGU --> NoAction: LGU closes without action
    ActionTaken --> [*]
    NoAction --> [*]
    Rejected --> [*]
    Merged --> [*]
```

### 5.3 SOS flow

```mermaid
flowchart TD
    A[User holds SOS button for 2 s / presses power 3x] --> B[5-second cancel countdown - prevents accidents]
    B -->|cancelled| Z([Back to trip])
    B -->|not cancelled| C[Get GPS location]
    C --> D{Has data?}
    D -- Yes --> E[Send push/SMS with live link to trusted contacts]
    D -- No --> F[Open native SMS app pre-filled with location + plate no. if in trip]
    E --> G[Show quick-dial: 911, PNP, LGU hotline]
    F --> G
    G --> H[Keep sharing location every 30 s until user taps 'Safe na ako']
```

### 5.4 Navigation map (screens)

```mermaid
flowchart LR
    Tab1["Tab: Biyahe (Home)"] --> S1[Search]
    S1 --> S2[Results]
    S2 --> S3[Route details]
    S3 --> S4[In-trip mode]
    Tab2["Tab: Pamasahe (Fares)"] --> F1[Fare calculator]
    Tab2 --> F2[Tricycle fare checker]
    Tab3["Tab: Live"] --> L1[Map: sightings, queues, floods]
    L1 --> L2[Add sighting / queue / flood report]
    Tab4["Tab: Report"] --> P1[New report wizard]
    Tab4 --> P2[My reports + status]
    Tab5["Tab: Ako (Me)"] --> M1[Saved places]
    Tab5 --> M2[Trusted contacts - stored on device]
    Tab5 --> M3[Offline packs]
    Tab5 --> M4[Language, text size, discounts]
```

---

## 6. System architecture

### 6.1 High-level architecture

```mermaid
flowchart TB
    subgraph Client["Mobile client - React Native (Expo dev build)"]
        UI[Screens + components]
        State["State: TanStack Query + Zustand"]
        LocalDB[("On-device DB: SQLite (op-sqlite / expo-sqlite) - city pack, queued reports")]
        Map["MapLibre RN + offline vector tiles"]
        OfflineRouter["Offline router (JS/WASM) on city pack graph"]
        Sync[Sync & offline queue]
    end

    subgraph Edge["Edge"]
        CDN["CDN: city packs, map tiles, images"]
        WAF["WAF + rate limiting"]
    end

    subgraph Backend["Backend - Node.js 22 LTS + NestJS (TypeScript)"]
        GW[API gateway / REST + JSON]
        Auth[Auth module - OTP, JWT]
        Route[Routing module]
        Fare[Fare module]
        Report[Reports module]
        Sight[Sightings module]
        Advis[Advisories module]
        Notif[Notifications module]
        Admin[Admin & LGU API]
        Jobs["Workers - BullMQ: OCR, EXIF strip, pack builder, ingest"]
    end

    subgraph Data["Data layer"]
        PG[("PostgreSQL 16 + PostGIS")]
        Redis[("Redis: cache, geo sightings, rate limits, queues")]
        S3[("Object storage S3-compatible: report photos - private")]
    end

    subgraph Ext["External services"]
        OTP2["OpenTripPlanner 2 - multimodal routing (GTFS + OSM)"]
        SMSGW["SMS gateway - PH provider / Twilio"]
        FCM[Firebase Cloud Messaging]
        PAG[PAGASA / official advisory feeds]
        Geo["Geocoder: Photon/Nominatim + own landmark index"]
    end

    subgraph Web["Web apps - React + Vite"]
        AdminUI[Admin / moderator panel]
        LGUUI[LGU dashboard]
    end

    UI --> State --> Sync
    Sync <--> LocalDB
    UI --> Map
    UI --> OfflineRouter --> LocalDB
    Map --> CDN
    Sync --> WAF --> GW
    GW --> Auth & Route & Fare & Report & Sight & Advis & Admin
    Route --> OTP2
    Route --> Geo
    Auth --> SMSGW
    Notif --> FCM
    Report --> Jobs
    Advis --> PAG
    Jobs --> S3
    Jobs --> CDN
    Auth & Fare & Report & Advis & Admin --> PG
    Sight --> Redis
    Route --> Redis
    AdminUI --> WAF
    LGUUI --> WAF
```

### 6.2 Technology choices and reasons

| Layer | Choice | Why |
|---|---|---|
| Mobile | **React Native + Expo (dev build) + TypeScript** | One codebase for Android and iOS. Expo's over-the-air updates (EAS Update) push small fixes without a full Play Store download, which saves users' data. |
| Navigation | React Navigation (bottom tabs + stack) | Standard and well supported |
| Maps | **MapLibre React Native + OpenStreetMap vector tiles** | Free and works offline. Google Maps SDK costs money and has no real offline mode. |
| Local DB | SQLite (op-sqlite or expo-sqlite) | Fast on low-end phones; holds the city pack and the offline queue |
| Offline routing | A light RAPTOR / Dijkstra router over the city pack graph, written in TypeScript | Route search works with zero data |
| i18n | i18next + ICU messages | Tagalog, English and Cebuano, with room for more |
| Backend | **Node.js 22 LTS + NestJS** | Modular, TypeScript end to end, built-in validation and guards |
| ORM | Drizzle ORM (PostGIS types) + raw SQL for spatial queries | Type-safe, light, supports geometry |
| Database | **PostgreSQL 16 + PostGIS** | Spatial queries (nearest stop, which LGU a point is in, flood polygons) |
| Cache / realtime | Redis (GEOADD/GEOSEARCH for sightings, with a TTL) | Sightings expire after 15–30 minutes, so Redis suits them better than SQL |
| Queue | BullMQ on Redis | OCR, photo processing, notifications, pack building |
| Routing engine | **OpenTripPlanner 2** with GTFS (jeepneys modeled with `frequencies.txt`) + OSM | Proven multimodal router. Unscheduled jeeps fit GTFS frequencies; tricycles are modeled as zone-based legs. |
| OCR | Google ML Kit text recognition **on the device** | Free, works offline, and the photo doesn't have to be uploaded just to read the number |
| Push | Firebase Cloud Messaging | Free, standard on Android |
| SMS / OTP | A Philippine SMS gateway or Twilio Verify | OTP login; Philippine numbers are SIM-registered |
| Web panels | React + Vite + a component library (e.g., shadcn/ui) | Admin and LGU dashboards |
| Hosting | Docker on AWS ap-southeast-1 (Singapore) or similar, managed Postgres | Lowest latency to the Philippines |
| CI/CD | GitHub Actions + EAS Build | Automated tests, builds and deploys |
| Monitoring | Sentry (app + API), Prometheus/Grafana or a managed APM, uptime checks | Crash and latency visibility |

### 6.3 Backend modules (NestJS)

```
src/
 ├─ auth/           OTP request/verify, JWT access + refresh, guards, roles
 ├─ users/          profile, discount type, settings (no contacts stored server-side)
 ├─ geo/            cities, LGUs (boundary polygons), stops, landmarks, geocoding
 ├─ routing/        proxy to OpenTripPlanner, result shaping, landmark text generation
 ├─ fares/          fare rules (LTFRB), tricycle matrices (LGU), discount engine, barya calc
 ├─ reports/        overcharge reports, evidence, status workflow, LGU forwarding
 ├─ sightings/      vehicle sightings & queue reports (Redis geo), wait-time estimator
 ├─ advisories/     ingest jobs (PAGASA, verified LGU/DepEd posts), crowd flood reports
 ├─ corrections/    route/fare correction suggestions + moderation
 ├─ notifications/  FCM push, in-app inbox
 ├─ packs/          offline city-pack builder (SQLite file + tiles) → CDN, versioning
 ├─ admin/          moderation queues, data editing, audit log
 ├─ lgu/            LGU officer endpoints, dashboard stats
 └─ common/         validation, rate limiting, logging, error handling, i18n
```

### 6.4 Offline-first design

1. **City pack** (versioned, e.g. `davao-v14.sqlite.gz`): stops, routes (geometry + landmark sequence), the transfer graph, fare rules, tricycle matrices, a landmark search index and vector tiles for the city's area.
2. **Updates:** the app checks a small manifest (about 1 KB) at launch. If there is a new version, it downloads a **delta**, only on Wi-Fi unless the user allows mobile data.
3. **Offline queue:** reports, sightings and corrections are saved locally with a client UUID and sent when a connection returns. The server ignores duplicates by that UUID.
4. **Graceful degradation:** with no data, the app shows routes and fares from the pack, labels live features "Offline – live info unavailable" and keeps the last-known advisories with timestamps.

---

## 7. Data flow

### 7.1 DFD level 0 (context diagram)

```mermaid
flowchart LR
    C[Commuter] -- "origin/destination, reports, sightings, OTP" --> SYS((0. BiyaheKo System))
    SYS -- "routes, fares, directions, alerts, report status" --> C
    LGU[LGU Officer] -- "report decisions, fare matrix updates" --> SYS
    SYS -- "verified reports, statistics" --> LGU
    MOD[Moderator] -- "approvals, data edits" --> SYS
    SYS -- "moderation queue" --> MOD
    COOP[Cooperative] -- "fleet GPS feed" --> SYS
    ADV[Advisory Sources] -- "weather, suspensions, closures" --> SYS
    SYS -- "OTP request" --> SMSG[SMS Gateway]
    SYS -- "push messages" --> FCM[Push Service]
```

### 7.2 DFD level 1

```mermaid
flowchart TB
    C[Commuter]
    LGU[LGU Officer]
    MOD[Moderator]
    ADV[Advisory Sources]

    P1((1.0 Manage identity))
    P2((2.0 Plan route))
    P3((3.0 Compute fare))
    P4((4.0 Handle reports))
    P5((5.0 Process sightings))
    P6((6.0 Manage advisories))
    P7((7.0 Build offline packs))

    D1[(D1 Users)]
    D2[(D2 Routes, stops, landmarks)]
    D3[(D3 Fare rules & matrices)]
    D4[(D4 Reports & evidence)]
    D5[(D5 Sightings - Redis, TTL)]
    D6[(D6 Advisories)]
    D7[(D7 City pack files - CDN)]

    C -- mobile no., OTP --> P1
    P1 <--> D1
    P1 -- token --> C

    C -- origin, destination, preferences --> P2
    P2 -- read --> D2
    P2 -- legs --> P3
    P3 -- read --> D3
    P3 -- fare + barya --> P2
    P2 -- read live waits --> D5
    P2 -- route options --> C

    C -- report + photo --> P4
    P4 -- official fare lookup --> D3
    P4 <--> D4
    MOD -- verify --> P4
    P4 -- verified reports --> LGU
    LGU -- decision --> P4
    P4 -- status update --> C

    C -- sighting / queue / flood --> P5
    P5 --> D5
    P5 -- flood reports --> P6

    ADV -- feeds --> P6
    P6 <--> D6
    P6 -- alerts --> C

    MOD -- route/fare edits --> D2
    LGU -- new fare matrix --> D3
    D2 --> P7
    D3 --> P7
    P7 --> D7
    D7 -- pack download --> C
```

### 7.3 Sequence: route search (online)

```mermaid
sequenceDiagram
    actor U as Commuter
    participant App as RN App
    participant API as NestJS API
    participant Cache as Redis
    participant OTP as OpenTripPlanner
    participant DB as Postgres/PostGIS

    U->>App: Enter destination
    App->>API: GET /v1/routes?from=lat,lng&to=lat,lng&sort=cheapest
    API->>Cache: lookup cached result (rounded coords, 10 min)
    alt cache hit
        Cache-->>API: itineraries
    else cache miss
        API->>OTP: plan trip (GTFS + OSM)
        OTP-->>API: raw itineraries
        API->>DB: landmarks near boarding/alighting points, fare rules, tricycle zones
        DB-->>API: landmarks + fares
        API->>API: compute fare per leg, discount, barya; build Taglish step text
        API->>Cache: store result
    end
    API->>Cache: live wait estimates for routes (sightings)
    API-->>App: 200 {options[], fares, steps, waits}
    App-->>U: Route cards (time, fare, transfers)
```

### 7.4 Sequence: overcharge report

```mermaid
sequenceDiagram
    actor U as Commuter
    participant App as RN App
    participant ML as On-device OCR
    participant API as NestJS API
    participant Q as BullMQ worker
    participant S3 as Object storage
    participant DB as Postgres
    actor M as Moderator
    actor L as LGU Officer

    U->>App: Take photo of body/plate no.
    App->>ML: recognize text
    ML-->>App: "TRC-1234"
    U->>App: Confirm number, enter fare charged (P80)
    App->>App: lookup official fare offline (P40)
    App->>API: POST /v1/reports (JSON + clientUuid)
    API->>DB: insert report (status=Submitted)
    API-->>App: 201 {reportId, uploadUrl (signed, 5 min)}
    App->>S3: PUT photo (signed URL)
    API->>Q: job: strip EXIF, resize, duplicate/spam check
    Q->>DB: status=InReview or Merged/Rejected
    M->>API: approve
    API->>DB: status=ForwardedToLGU
    API->>L: appears in LGU queue + email digest
    L->>API: mark ActionTaken
    API->>App: push "Na-aksyunan na ang report mo"
```

### 7.5 Sequence: live sighting

```mermaid
sequenceDiagram
    actor A as Commuter A (at stop)
    actor B as Commuter B (waiting downstream)
    participant API as NestJS API
    participant R as Redis

    A->>API: POST /v1/sightings {routeId, lat, lng, direction}
    API->>API: validate: rate limit, user within 100 m of route, reputation
    API->>R: GEOADD sightings:{routeId} + TTL 20 min
    B->>API: GET /v1/routes/{id}/wait?lat&lng (polled every 30 s when screen open)
    API->>R: GEOSEARCH upstream sightings
    API->>API: estimate ETA = distance / typical speed for time of day
    API-->>B: "Jeep spotted ~1.2 km away, ~6-9 min (3 reports)"
```

> **Why polling instead of WebSockets in the MVP?** Polling every 30 s with an ETag, and only while the screen is open, is cheaper on battery and data, simpler to scale and easier to cache. Move to WebSockets or server-sent events in Phase 3, when cooperative GPS feeds arrive.

---

## 8. Data model (ERD)

```mermaid
erDiagram
    USERS ||--o{ REPORTS : files
    USERS ||--o{ SIGHTINGS_LOG : submits
    USERS ||--o{ CORRECTIONS : suggests
    USERS ||--o{ SAVED_PLACES : has
    CITIES ||--o{ LGUS : contains
    LGUS ||--o{ TRICYCLE_ZONES : defines
    LGUS ||--o{ TRICYCLE_FARES : sets
    TRICYCLE_ZONES ||--o{ TRICYCLE_FARES : from_to
    CITIES ||--o{ ROUTES : has
    ROUTES ||--o{ ROUTE_STOPS : sequence
    STOPS ||--o{ ROUTE_STOPS : on
    STOPS }o--o{ LANDMARKS : near
    FARE_RULES ||--o{ ROUTES : priced_by
    LGUS ||--o{ REPORTS : receives
    REPORTS ||--o{ REPORT_EVENTS : history
    REPORTS ||--o{ REPORT_EVIDENCE : has
    LGUS ||--o{ LGU_OFFICERS : employs
    CITIES ||--o{ ADVISORIES : has
    CITIES ||--o{ CITY_PACKS : versions

    USERS {
        uuid id PK
        string phone_hash "salted hash, phone stored encrypted"
        string display_name
        enum discount_type "none|student|senior|pwd"
        enum role "commuter|moderator|admin"
        int reputation
        string locale
        timestamptz created_at
    }
    ROUTES {
        uuid id PK
        uuid city_id FK
        string code
        string signboard "e.g. Toril-Bankerohan"
        enum mode "jeep|modern_jeep|bus|uv|train|ferry"
        geometry path "LineString 4326"
        int headway_peak_min
        uuid fare_rule_id FK
        bool active
        timestamptz verified_at
    }
    STOPS {
        uuid id PK
        string name
        geometry location "Point 4326"
        bool is_terminal
    }
    LANDMARKS {
        uuid id PK
        string name "e.g. Jollibee Bankerohan"
        string category
        geometry location
    }
    FARE_RULES {
        uuid id PK
        enum mode
        decimal base_fare
        decimal base_km
        decimal per_km
        decimal discount_pct
        string legal_basis "LTFRB MC no."
        date effective_from
    }
    TRICYCLE_FARES {
        uuid id PK
        uuid lgu_id FK
        uuid from_zone FK
        uuid to_zone FK
        decimal regular_fare
        decimal special_trip_fare
        string ordinance_no
        date effective_from
    }
    REPORTS {
        uuid id PK
        uuid client_uuid "idempotency"
        uuid user_id FK
        uuid lgu_id FK
        enum type "overcharge|refusal|reckless|harassment|other"
        string vehicle_no_encrypted
        decimal fare_charged
        decimal fare_official
        geometry location
        timestamptz occurred_at
        enum status
        text note
    }
    REPORT_EVENTS {
        uuid id PK
        uuid report_id FK
        enum from_status
        enum to_status
        uuid actor_id
        text remark
        timestamptz at
    }
    ADVISORIES {
        uuid id PK
        uuid city_id FK
        enum kind "flood|suspension|closure|libreng_sakay|weather"
        geometry area
        string source_url
        bool verified
        timestamptz valid_until
    }
```

**Data deliberately NOT stored on the server:** trusted SOS contacts, full location history and search history. They stay on the device. Sightings are kept only as anonymous points in Redis with a TTL; the long-term `SIGHTINGS_LOG` holds only aggregated counts for reputation scoring.

---

## 9. API design (REST, versioned `/v1`)

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/v1/auth/otp/request` | – | Send OTP (rate-limited per number, device and IP) |
| POST | `/v1/auth/otp/verify` | – | Returns access JWT (15 min) + refresh token (30 days, rotated) |
| POST | `/v1/auth/refresh` | refresh | Rotate tokens |
| GET | `/v1/cities` | – | Supported cities + pack versions |
| GET | `/v1/packs/{city}/manifest` | – | Latest pack version + delta URLs |
| GET | `/v1/geocode?q=` | – | Landmark-aware place search |
| GET | `/v1/routes?from&to&sort&discount` | – | Route options with fares and steps |
| GET | `/v1/routes/{id}` | – | Route detail + geometry |
| GET | `/v1/routes/{id}/wait?lat&lng` | – | Live wait estimate |
| GET | `/v1/fares/calc?mode&km&discount` | – | Fare for one leg |
| GET | `/v1/fares/tricycle?lgu&from&to` | – | Official tricycle fare + ordinance |
| POST | `/v1/reports` | user | Create report (idempotent by `clientUuid`) |
| GET | `/v1/reports/mine` | user | My reports + status |
| POST | `/v1/sightings` | user | Vehicle sighting / queue / flood point |
| GET | `/v1/advisories?city&bbox` | – | Active advisories |
| POST | `/v1/corrections` | user | Suggest route or fare fix |
| GET/PATCH | `/v1/admin/moderation/*` | moderator | Review queue |
| PUT | `/v1/admin/fares/*` | admin | Edit fare rules / matrices (audit-logged) |
| GET/PATCH | `/v1/lgu/reports` | lgu_officer | LGU queue, scoped to own LGU |
| GET | `/v1/lgu/stats` | lgu_officer | Hotspots, trends |

**Conventions:**
- JSON with gzip/brotli compression, and cursor pagination.
- Validation with zod or class-validator.
- Errors use RFC 7807 (`application/problem+json`).
- Errors carry an error code plus a localized message key, so the app shows Tagalog or Bisaya text.
- An OpenAPI spec is generated from NestJS decorators, and a typed client is generated for the app.

---

## 10. UI/UX design

### 10.1 Design principles

1. **"Glanceable while standing in a jeep":** one-hand use, the main actions in the bottom thumb zone, large text in in-trip mode.
2. **Talk like a local:** landmarks before street names, Taglish copy, "Para po!" instead of "Alight here."
3. **Cheap and light:** no auto-playing media, text before images, data use shown in settings.
4. **Trust through transparency:** every fare shows its source (the LTFRB circular or LGU ordinance and its date), and every live estimate shows how many reports it is based on and how old they are.
5. **Forgiving:** offline-safe, with undo and drafts autosaved.

### 10.2 Visual design system

| Token | Value | Note |
|---|---|---|
| Primary | Deep jeepney blue `#1F4FA3` | Contrast ≥ 4.5:1 on white |
| Accent | Sun yellow `#F5B700` | Highlights and CTA backgrounds, with dark text |
| Alert | `#C62828` | SOS and overcharge only |
| Success | `#2E7D32` | Verified, safe |
| Background | `#FFFFFF` / dark mode `#121212` | Dark mode saves battery on AMOLED phones |
| Font | **Noto Sans** (covers Filipino diacritics) | Body 16 sp minimum, in-trip 22–28 sp |
| Icons | Outline set + **mode icons** (jeep, bus, tricycle, train, walk, boat) | Every icon has a text label |
| Spacing | 8-pt grid; touch targets ≥ 48×48 dp | Material guidance |
| Mode colors | Jeep orange, bus blue, UV purple, tricycle green, train red, walk gray | Always paired with an icon and a label, never color alone |

### 10.3 Key screen wireframes (low-fidelity)

**Home**
```
┌──────────────────────────────┐
│ BiyaheKo        Davao ▾  ☁ ✓ │  ← city switch + offline-pack status
│ ┌──────────────────────────┐ │
│ │ 🔍 Saan ka pupunta?       │ │  ← primary action, large
│ └──────────────────────────┘ │
│  📍 Bahay   🏫 School   ➕    │  ← saved places (1 tap)
│ ──────────────────────────── │
│ ⚠ Baha sa Bangkal – iwasan   │  ← active advisory card (dismissable)
│ ──────────────────────────── │
│ [🛺 Tricycle fare] [💰 Fare]  │  ← quick tools
│ [📢 I-report]     [🚌 Live]   │
│ ──────────────────────────── │
│ Recent: SM Lanang → Toril    │
│                              │
├──────────────────────────────┤
│ Biyahe Pamasahe Live Report Ako│ ← bottom tabs (thumb zone)
└──────────────────────────────┘
```

**Route options**
```
┌──────────────────────────────┐
│ ← Bahay → Ateneo de Davao    │
│ [Pinakamura] [Pinakamabilis] [Kaunting lipat] │
│ ┌──────────────────────────┐ │
│ │ 🚶3m › 🚙 Jeep › 🛺 Trike │ │
│ │ 42 min · ₱ 33 · 1 lipat   │ │
│ │ 🟢 Jeep seen 5 min ago (2)│ │
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ 🚶6m › 🚌 Bus             │ │
│ │ 50 min · ₱ 25 · 0 lipat   │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

**Route details + barya prep**
```
┌──────────────────────────────┐
│ ← 42 min · ₱33 (student −20%)│
│ ① 🚶 Maglakad 3 min papuntang │
│    tapat ng 7-Eleven Matina  │
│ ② 🚙 Sumakay: "Matina–Roxas" │
│    Sabihin: "Para po sa      │
│    Ateneo, Roxas gate."      │
│    ₱13 · 📏 4.2 km           │
│ ③ 🛺 Tricycle papuntang gate │
│    Opisyal na pamasahe: ₱20  │
│    (Ord. 2025-xx, Lungsod)   │
│ ┌ Ihanda ang barya ────────┐ │
│ │ Jeep: ₱10 + ₱1 + ₱1 + ₱1 │ │
│ │ Trike: ₱20               │ │
│ └──────────────────────────┘ │
│ [ ▶ Simulan ang biyahe ]     │  ← big CTA
│ [Share sa Messenger] [Save]  │
└──────────────────────────────┘
```

**In-trip mode**
```
┌──────────────────────────────┐
│  NASA JEEP KA                │
│  "Matina–Roxas"              │
│                              │
│  Bababa sa:                  │
│  ROXAS GATE (Ateneo)         │  ← 28 sp
│  ~1.1 km · 2 stops pa        │
│                              │
│  [🔔 Alert: ON]  [📍 Share]   │
│                              │
│  [   🆘 HOLD FOR SOS   ]     │  ← hold 2 s, red
└──────────────────────────────┘
```

**Overcharge report wizard (3 steps)**
```
Step 1/3  📷 Kunan ng litrato ang body no./plate
          [ camera viewfinder with guide box ]
          Detected: TRC-1234  [✓ Tama] [✎ I-edit]
Step 2/3  Biyahe: Poblacion → Brgy. San Jose (auto)
          Opisyal: ₱40   Siningil: [ ₱ 80 ]
Step 3/3  Review · ☐ "Totoo ang report na ito" (consent)
          [ I-submit ]   → "Salamat! Report #A12F"
```

### 10.4 UX writing (microcopy samples)

| Situation | Copy (Taglish) |
|---|---|
| Empty search | "Saan ka pupunta? Pwede landmark, e.g. 'SM Lanang'" |
| Offline | "Offline ka. Gumagana pa rin ang ruta at pamasahe 👍" |
| No route found | "Wala pang ruta dito. Tulungan mo kami—i-suggest ang ruta mo." |
| Location denied | "Para malaman kung nasaan ka, kailangan ng location. Pwede ring i-type." |
| Report sent offline | "Naka-save. Ise-send namin pag may signal na." |
| Fare source | "Batay sa LGU Ordinance no. __, epektibo mula __." |

### 10.5 Onboarding (≤ 4 screens, all skippable)

1. Language choice (with flags and the words themselves: "Tagalog," "English," "Bisaya").
2. City or town.
3. Why location is needed (shown *before* the system permission prompt, which raises acceptance).
4. Offline pack download (shows size; "Wi-Fi lang" toggle on by default).

No account is required to start. Login is asked for only when the user reports something (progressive disclosure).

---

## 11. HCI principles applied

| HCI principle | How BiyaheKo applies it |
|---|---|
| **Norman: visibility and affordance** | The main search bar looks like a text field and sits at the top; buttons look tappable; SOS looks dangerous (red, and needs a hold). |
| **Norman: feedback** | Every action confirms: haptic + toast when a report is sent, a progress bar on pack download, "last updated 2 min ago" on live data. |
| **Norman: mapping** | Step list order matches the real trip order; the map highlights the current leg. |
| **Norman: constraints** | Fare input accepts numbers only; SOS needs a 2-second hold + a 5-second cancel window to prevent accidental triggers. |
| **Mental models** | Filipinos give directions by landmark and signboard ("sakay ka ng Bankerohan, baba ka sa Gaisano"), so the app does the same instead of using street names and stop IDs. |
| **Fitts's law** | Main targets are large and in the lower half of the screen; the in-trip CTA is full-width. |
| **Hick's law** | At most 3 route options are shown first ("Show more" for the rest); 5 bottom tabs; the report wizard has 3 steps. |
| **Miller / cognitive load** | One task per screen; only the current step is shown during in-trip mode. |
| **Recognition over recall** | Recent searches, saved places and mode icons; the OCR'd plate number is shown for confirmation instead of being typed. |
| **Nielsen's 10 heuristics** | Status visibility (offline badge), user control (undo and cancel), consistency (the same mode icons everywhere), error prevention (route sanity checks), help (an inline "?" explaining fare sources). |
| **Situational impairments** | Sunlight-readable contrast, vibration plus sound for stop alerts on a noisy jeep, one-hand reach. |
| **Cultural fit (localization)** | Taglish and Bisaya; peso formatting "₱13"; polite forms ("po"); sharing through Messenger, which most users already have. |
| **Trust and transparency** | Sources and timestamps on fares; number of reporters on live estimates; clear statements on what data is collected. |

---

## 12. Usability and accessibility

### 12.1 Accessibility (WCAG 2.2 AA target)

- Text contrast ≥ 4.5:1 (≥ 3:1 for large text); never rely on color alone (icon + label).
- Supports Android font scaling up to 200% without broken layouts; a "Malaking text" option for seniors.
- Screen reader labels on all controls (`accessibilityLabel`) in each language; logical focus order.
- Touch targets ≥ 48 dp; no gestures that are required without a button alternative.
- Haptic and sound stop alerts for users with low vision; a visual flash for users who are hard of hearing.
- Plain-language copy (target grade-6 reading level); icons support low-literacy users.

### 12.2 Usability evaluation plan

| Stage | Method | Participants | Output |
|---|---|---|---|
| Discovery | Interviews + contextual observation at terminals; reading commuter Facebook groups | 12–15 commuters across 2 cities (students, seniors, night workers) + 2–3 LGU officers | Validated pain points, personas |
| Concept | Paper / Figma prototype, card sorting for navigation labels | 8–10 | Information architecture |
| Prototype | **Moderated think-aloud usability tests** with task scenarios | 5–8 per round, 3 rounds | Issues ranked by severity (Nielsen 0–4) |
| Beta | Field test on real commutes; in-app feedback; analytics | 50–200 beta users in the pilot city | Task success, route accuracy |
| Measurement | **System Usability Scale (SUS)** + task success rate + time on task + error rate (ISO 9241-11: effectiveness, efficiency, satisfaction) | All test rounds | Target SUS ≥ 75 |

**Sample usability tasks**
1. "Find the cheapest way from your house to [school/hospital]. How much is the fare?" (Target: ≥ 90% success, < 45 s.)
2. "How much should a tricycle from the market to Brgy. X cost?" (≥ 90%, < 30 s.)
3. "You were charged ₱80. Report it." (≥ 85%, < 90 s.)
4. "Turn on the alert so you don't miss your stop." (≥ 90%.)
5. "Use the app with mobile data turned off." (≥ 80% understand that it still works.)

Test on **real budget devices** (e.g., a 2–3 GB RAM Android) and outdoors, not only on developer phones.

---

## 13. Security and privacy

### 13.1 Legal and regulatory compliance

| Law / rule | What it means for BiyaheKo |
|---|---|
| **Data Privacy Act (RA 10173) + NPC rules** | Have a lawful basis (consent) for location and photos; a privacy notice in Filipino and English; appoint a **Data Protection Officer**; register with the NPC if you cross its thresholds (NPC Circular 2022-04); a breach-notification procedure (report to the NPC within 72 hours of discovery). |
| **Safe Spaces Act (RA 11313)** | The SOS and harassment reporting copy points users to official channels; the app must not promise to "handle" crimes. |
| **Local Government Code (tricycle regulation is devolved to LGUs)** | Tricycle fares come from LGU ordinances; reports go to the LGU, and the app does not act as an enforcer. |
| **Cybercrime Prevention Act (cyber libel)** | **Never publish named or plate-identified accusations.** Reports are private between the reporter, moderators and the LGU; public views show aggregates only. |
| **Discount laws (RA 11314, RA 9994, RA 10754)** | The discount is shown for estimation only; the app does not verify IDs. |
| **App store policies** | Prominent disclosure before background location (Google Play policy); a data safety form. |

### 13.2 Threat model (STRIDE)

| Threat | Example | Mitigation |
|---|---|---|
| **Spoofing** | Fake accounts mass-reporting a rival driver | OTP-verified phone; one account per number; device attestation (Play Integrity API); reputation scores |
| **Tampering** | Altered fare matrix in the DB; modified app | Admin edits require role + MFA + audit log; city packs are **signed** (the app checks the signature); TLS 1.2+ everywhere |
| **Repudiation** | A moderator denies changing a report | Immutable `REPORT_EVENTS` + admin audit log (who, what, when) |
| **Information disclosure** | Leaking reporters' phone numbers or locations; photo EXIF exposing a home location | Encrypt PII at rest (pgcrypto / KMS); phone stored encrypted + hashed for lookup; **strip EXIF** on device and server; private bucket + short-lived signed URLs; LGU officers see only their own LGU's data, without reporter identity unless needed |
| **Denial of service** | OTP SMS bombing; sighting floods | WAF; per-IP, per-device and per-number rate limits; CAPTCHA-free alternatives (Play Integrity, exponential backoff); OTP cooldowns; Redis-based throttling |
| **Elevation of privilege** | A commuter calls admin APIs | Role-based access control (RBAC) via NestJS guards; deny by default; separate admin domain; scoped JWT claims |

### 13.3 Security controls checklist

**Mobile app (OWASP MASVS)**
- Tokens kept in Android Keystore / iOS Keychain (`expo-secure-store`), never in AsyncStorage.
- Certificate pinning on API calls (optional; plan for pin rotation).
- No secrets in the app bundle; Hermes bytecode + code minification.
- Root/jailbreak detection used only as a risk signal (not to block users).
- Local SQLite holds no sensitive PII; trusted contacts are encrypted locally.
- Permissions requested just in time, with an explanation; background location only during in-trip mode.

**Backend (OWASP ASVS / API Top 10)**
- Access JWT valid for 15 minutes; refresh tokens rotated with reuse detection; logout revokes them.
- Input validation on every endpoint (zod/class-validator); parameterized queries via the ORM.
- Object-level authorization checks (a user can only read their own reports), which blocks BOLA/IDOR.
- Helmet security headers, strict CORS for the web panels, MFA for admin and LGU accounts.
- Secrets in a managed secret store; least-privilege IAM; private subnets for DB and Redis.
- Dependency scanning (npm audit, Dependabot/Snyk), SAST in CI, container image scanning.
- Encrypted backups, tested restores, point-in-time recovery for Postgres.
- Logging without PII (mask phone numbers), centralized logs, alerting on anomalies.
- Annual penetration test before scaling to more LGUs.

**Crowdsourcing integrity (anti-abuse)**
- Sightings accepted only if the user is within about 100 m of the route line and moving plausibly.
- Wait estimates need ≥ 2 independent reports, or a high-reputation reporter, to show as "confirmed."
- Reports against the same vehicle number are deduplicated and checked for bursts from new accounts.
- Moderators can shadow-ban abusive accounts.

### 13.4 Privacy by design

- **Data minimization:** guests have no account; search history stays on the device; sightings are anonymous and expire.
- **Purpose limitation:** location is used only for routing, alerts and report geotags, and never sold.
- **User rights:** in-app "Download my data" and "Delete my account" (DPA rights of access and erasure).
- **Retention:** reports are kept 2 years and then anonymized; photos are deleted 180 days after a report closes; logs are kept 90 days.
- **Anonymized analytics** (e.g., self-hosted PostHog) with consent; no ad SDKs that track location.

---

## 14. Non-functional requirements

| Category | Requirement |
|---|---|
| Performance | Cold start < 3 s on a 2 GB RAM Android; online route search p95 < 1.5 s; offline route search < 2 s |
| App size | APK/AAB download < 30 MB (city pack separate) |
| Data usage | < 50 KB per online route search; live polling ≤ 2 KB per poll; pack deltas < 2 MB |
| Battery | In-trip mode uses ≤ 5% battery per hour |
| Compatibility | Android 8.0+ (API 26), iOS 15+ |
| Availability | API 99.5% monthly; the core features work offline even if the API is down |
| Scalability | Stateless API containers that scale horizontally; Redis for hot data; CDN for packs |
| Localization | All strings externalized; Tagalog, English, Cebuano at launch |
| Maintainability | TypeScript strict mode; ≥ 70% unit test coverage on fare and routing logic; OpenAPI contract |
| Observability | Crash-free sessions ≥ 99.5%; dashboards for latency, errors and OTP delivery rate |

---

## 15. Testing strategy

| Level | Tools | Focus |
|---|---|---|
| Unit | Jest (app + API) | Fare engine (formulas, rounding, discounts), barya algorithm, tricycle zone lookup, report state machine |
| Integration | Jest + Testcontainers (Postgres/PostGIS, Redis) | Spatial queries, OTP flow, idempotent report creation |
| API contract | OpenAPI + Schemathesis or Dredd | The API matches the spec |
| E2E mobile | Maestro or Detox | Onboarding, search, report wizard, offline mode |
| Routing accuracy | Golden test set: 100+ real trips verified by local commuters | % of routes rated "correct" (target ≥ 90% in the pilot city) |
| Performance | k6 (API load), Android Profiler on budget devices | p95 latency, memory, battery |
| Security | OWASP ZAP, MobSF, dependency scans, pen test | MASVS/ASVS checks |
| Usability | See Section 12.2 | SUS, task success |
| Field | Beta via Google Play internal/closed testing | Real commutes, real networks |

---

## 16. Roadmap and team

### 16.1 Phases

| Phase | Duration | Deliverables | Exit criteria |
|---|---|---|---|
| **0. Validate** | 3–4 weeks | Interviews, Facebook group review, LGU conversations, Figma prototype, pick pilot city | ≥ 1 LGU willing to receive reports; top 3 pains confirmed |
| **1. Data** | 4–6 weeks (overlaps Phase 2) | Route mapping for the pilot city (field survey + OSM + volunteers), GTFS build, LTFRB fare rules, tricycle ordinance encoding | ≥ 80% of the city's jeep routes mapped; fare tables verified |
| **2. MVP build** | 10–12 weeks | F1–F10, admin panel, offline packs, OTP login | Usability round 3 SUS ≥ 70; crash-free ≥ 99% |
| **3. Pilot beta** | 6–8 weeks | Closed beta with 200 users, iterate | Route accuracy ≥ 90%; ≥ 30% weekly retention |
| **4. Public launch (Phase 2 features)** | +3 months | Live sightings, advisories, trip share/SOS, reminders | 10k MAU in the pilot city |
| **5. Scale (Phase 3 features)** | +6 months | Cooperative GPS, LGU dashboard (paid), Messenger bot, 2–3 more cities | First paying LGU or cooperative |

### 16.2 Suggested team (MVP)

| Role | Count | Notes |
|---|---|---|
| Product / UX designer | 1 | Research, Figma, usability tests |
| React Native developer | 1–2 | App, offline, maps |
| Node.js backend developer | 1 | API, PostGIS, OTP integration |
| Data / GIS person | 1 (part-time) | Route mapping, GTFS, fare data |
| QA (can be shared) | 0.5 | Device lab of budget phones |
| Community / LGU partnerships | 0.5 | Volunteers, LGU MoUs |

*A student capstone team of 4–5 can build a slimmed MVP (F1, F3, F5, F6, F7 for one town) in about one semester.*

### 16.3 Suggested repository layout (monorepo)

```
biyaheko/
 ├─ apps/
 │   ├─ mobile/        React Native (Expo) app
 │   ├─ api/           NestJS backend
 │   └─ web-admin/     React admin + LGU dashboard
 ├─ packages/
 │   ├─ shared-types/  zod schemas + generated API client
 │   ├─ fare-engine/   pure TS fare + barya logic (shared by app offline & API)
 │   └─ router-lite/   offline router used in the app
 ├─ data/
 │   ├─ gtfs/          per-city GTFS sources
 │   └─ fares/         fare rules + tricycle matrices (with ordinance refs)
 ├─ infra/             Docker, IaC (Terraform), CI workflows
 └─ docs/              this plan, ADRs, privacy notice
```

The **fare engine is a shared package**, so the offline app and the API always compute the same fare.

---

## 17. Business model and KPIs

### 17.1 Revenue (free for commuters)

1. **LGU dashboard subscription (B2G):** overcharge analytics, hotspot maps, complaint handling workflow.
2. **Cooperative / operator tools:** fleet tracking display and passenger-demand insights for PTMP cooperatives.
3. **Anonymized mobility insights:** aggregated demand between areas, for planners. Opt-in and DPA-compliant.
4. **Light, non-tracking ads** (local businesses near terminals), clearly labeled. Optional.
5. **Grants and civic-tech funds:** DOST, DICT, development agencies.

### 17.2 KPIs

| KPI | Target (pilot, 6 months) |
|---|---|
| Monthly active users | 10,000 |
| Route accuracy rating ("Tama ang ruta") | ≥ 90% |
| Search-to-trip-start conversion | ≥ 35% |
| Week-4 retention | ≥ 25% |
| Reports filed / verified / acted on by the LGU | Track all three; target ≥ 50% acted on |
| Median report filing time | < 60 s |
| SUS score | ≥ 75 |
| Crash-free sessions | ≥ 99.5% |

---

## 18. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| **Route data is incomplete or outdated** (routes change under PUV modernization) | Wrong directions destroy trust | Start with one city; field-verify; "Suggest correction" flow; partner with cooperatives and LGUs; show a "last verified" date |
| **LGUs ignore reports** | Reporting feels pointless | Sign an MoU with the pilot LGU first; show the user what happened; publish aggregate response rates |
| **Fare rules change** (LTFRB circulars, new ordinances) | Wrong fares | Fares stored as data with effective dates; admin alert when news of a fare change appears; cite the source in the UI |
| **Abuse of reports against drivers** | Harm to drivers, legal risk | OTP + reputation + moderation; never public; drivers can respond through the LGU process |
| **Defamation / privacy complaints** | Legal | Private reports, DPA compliance, legal review of terms |
| **Competition (Sakay.ph, Google Maps)** | Low adoption | Differentiate: tricycle fares, overcharge reporting, landmark Taglish/Bisaya directions, cities outside Manila, full offline |
| **Low data / old phones** | Poor experience | Offline packs, small APK, testing on budget devices |
| **Crowdsourcing cold start** (no sightings at first) | Live features look empty | Launch with static features first; seed with volunteers and student groups; badges |
| **SMS/OTP cost** | Budget | Rate limits; login only for reporting; consider Messenger login later |
| **Funding climate** (PH startup funding hit a 6-year low in 2025) | Runway | Lean build; B2G revenue early; grants |

---

## 19. Appendix: PlantUML use case diagram

Paste this into a PlantUML renderer (planttext.com, the draw.io PlantUML import, or the VS Code PlantUML extension) for a standard UML use case diagram:

```plantuml
@startuml BiyaheKo_UseCases
left to right direction
skinparam packageStyle rectangle
skinparam actorStyle awesome

actor "Commuter\n(Guest)" as Guest
actor "Registered\nCommuter" as Reg
actor "Moderator /\nAdmin" as Mod
actor "LGU Officer" as LGU
actor "Transport\nCooperative" as Coop
actor "SMS Gateway" as SMS <<system>>
actor "Push Service\n(FCM)" as FCM <<system>>
actor "Advisory\nSources" as ADV <<system>>

Reg --|> Guest

rectangle "BiyaheKo System" {
  usecase "Search route" as UC1
  usecase "View landmark\ndirections" as UC2
  usecase "Calculate fare" as UC3
  usecase "Prepare barya" as UC4
  usecase "Apply discount" as UC22
  usecase "Check tricycle fare" as UC5
  usecase "Download offline\ncity pack" as UC6
  usecase "View advisories" as UC7
  usecase "Register / log in\n(OTP)" as UC8
  usecase "Report overcharging" as UC9
  usecase "Capture plate\nphoto + OCR" as UC10
  usecase "Track report status" as UC11
  usecase "Report sighting /\nqueue / flood" as UC12
  usecase "View live wait\nestimate" as UC13
  usecase "In-trip mode +\nstop alert" as UC14
  usecase "Share trip / SOS" as UC15
  usecase "Suggest route\ncorrection" as UC16
  usecase "Moderate reports\n& corrections" as UC17
  usecase "Manage routes &\nfare matrices" as UC18
  usecase "Review & resolve\nreports" as UC19
  usecase "View LGU dashboard" as UC20
  usecase "Publish fleet\nGPS feed" as UC21
}

Guest --> UC1
Guest --> UC3
Guest --> UC5
Guest --> UC6
Guest --> UC7
Guest --> UC14
Guest --> UC8

Reg --> UC9
Reg --> UC11
Reg --> UC12
Reg --> UC15
Reg --> UC16

UC1 ..> UC2 : <<include>>
UC1 ..> UC3 : <<include>>
UC4 ..> UC3 : <<extend>>
UC22 ..> UC3 : <<extend>>
UC9 ..> UC10 : <<include>>
UC9 ..> UC5 : <<include>>
UC13 ..> UC1 : <<extend>>

Mod --> UC17
Mod --> UC18
LGU --> UC19
LGU --> UC20
Coop --> UC21

UC8 --> SMS
UC11 --> FCM
UC7 --> ADV
@enduml
```

---

### Next steps checklist

- [ ] Choose the pilot city / LGU (Davao, General Santos or Dagupan were all named in the research as having commuter pain points).
- [ ] Do 12–15 commuter interviews + 2 LGU interviews (Phase 0).
- [ ] Build a clickable Figma prototype of the 6 key screens in Section 10.3.
- [ ] Collect the pilot LGU's tricycle fare ordinance and the current LTFRB jeep/bus fare circulars.
- [ ] Set up the monorepo (Section 16.3) and CI.
- [ ] Map routes for the pilot city and build the first GTFS + city pack.
- [ ] Draft the privacy notice and terms; appoint a DPO.
