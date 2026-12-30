/**
 * Builds the Mindanao city packs from OpenStreetMap (© OpenStreetMap contributors, ODbL).
 *
 *   npm run import:osm -w @biyaheko/data            # uses cached downloads when present
 *   npm run import:osm -w @biyaheko/data -- --fresh # downloads again
 *
 * What it produces:
 *  - data/cities/<id>/pack.json for every city in data/mindanao/cities.json: landmarks (malls,
 *    markets, terminals, hospitals, schools, churches…), and the transit routes mapped inside it.
 *  - data/regions/mindanao-intercity.json: buses and vans between cities and towns.
 *  - data/index.js: the registry the app and API import.
 *
 * Davao City also keeps the hand-made sample jeepney network from cities/davao/sample.json.
 * Bus lines from Davao that OpenStreetMap does not have come from data/mindanao/reported-routes.json
 * (service reported by news and schedule sites, road traced between the real terminals).
 * OpenStreetMap is community data: routes are real but not field-verified. Fares follow the
 * September 2026 increase as reported in the news; every fare carries its evidence and source.
 */
import fs from 'node:fs';
import path from 'node:path';
import { emptyTricycleMatrix, haversineM, pathLengthM, simplifyPath, validatePack } from '../../packages/router-lite/src';
import type { CityPack, Landmark, LatLng, Route, Stop } from '../../packages/router-lite/src';
import type { FareRule, PublishedFare, RideMode, TricycleMatrix } from '../../packages/fare-engine/src';

const ROOT = path.resolve(__dirname, '..');
const CACHE = path.join(ROOT, '.osm-cache');
const FRESH = process.argv.includes('--fresh');
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const MINDANAO_BBOX = '5.0,121.8,10.5,126.8';
const ATTRIBUTION = '© OpenStreetMap contributors (ODbL)';
const MAX_LANDMARKS = 320;

interface CityConf {
  id: string;
  name: string;
  region: string;
  province: string;
  lat: number;
  lng: number;
  radiusKm: number;
}

interface OsmEl {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
  nodes?: number[];
  members?: Array<{ type: 'node' | 'way' | 'relation'; ref: number; role: string }>;
}

const cities: CityConf[] = JSON.parse(fs.readFileSync(path.join(ROOT, 'mindanao/cities.json'), 'utf8'));
const fareRules: FareRule[] = JSON.parse(fs.readFileSync(path.join(ROOT, 'mindanao/fare-rules.json'), 'utf8'));

const tricycleFares: Record<string, Partial<TricycleMatrix>> = JSON.parse(fs.readFileSync(path.join(ROOT, 'mindanao/tricycle-fares.json'), 'utf8'));
const publishedFares: PublishedFare[] = JSON.parse(fs.readFileSync(path.join(ROOT, 'mindanao/published-fares.json'), 'utf8'));

interface ReportedRoute {
  id: string;
  signboard: string;
  operator: string;
  mode: RideMode;
  from: string;
  to: string;
  fromStop: string;
  toStop: string;
  headwayMin: number;
  speedKmh?: number;
  sourceUrl: string;
  roadKm: number;
  shape: Array<[number, number]>;
}
const reportedRoutes: ReportedRoute[] = JSON.parse(fs.readFileSync(path.join(ROOT, 'mindanao/reported-routes.json'), 'utf8'));

/** The LGU's tricycle fares when we have them, otherwise an empty matrix. */
function tricycleFor(c: CityConf): TricycleMatrix {
  const base = emptyTricycleMatrix(`lgu-${c.id}`, c.name);
  const known = tricycleFares[c.id];
  return known ? { ...base, ...known, center: { lat: c.lat, lng: c.lng }, radiusKm: c.radiusKm } : base;
}

/* ───────────── Overpass with cache + retry ───────────── */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const failures: string[] = [];

async function overpass(name: string, query: string, required = true): Promise<OsmEl[]> {
  fs.mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, `${name}.json`);
  if (!FRESH && fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')).elements;
  for (let attempt = 1; attempt <= 6; attempt++) {
    const endpoint = OVERPASS[(attempt - 1) % OVERPASS.length]!;
    let res: Response;
    try {
      res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'biyaheko-data-import/0.2' },
        body: 'data=' + encodeURIComponent(query),
        signal: AbortSignal.timeout(200_000),
      });
    } catch (e) {
      console.warn(`  … ${name}: ${(e as Error).name} at ${new URL(endpoint).host}, retry ${attempt}/6`);
      await sleep(attempt * 5000);
      continue;
    }
    const text = await res.text();
    if (res.ok && text.startsWith('{')) {
      fs.writeFileSync(file, text);
      console.log(`  ↓ ${name} (${(text.length / 1024).toFixed(0)} KB)`);
      await sleep(1500); // be polite to the public server
      return JSON.parse(text).elements;
    }
    console.warn(`  … ${name}: HTTP ${res.status} at ${new URL(endpoint).host}, retry ${attempt}/6`);
    await sleep(attempt * 6000);
  }
  if (required) throw new Error(`Overpass failed for ${name}`);
  console.warn(`  ✗ ${name}: skipped for now – run the import again later to fill it in`);
  failures.push(name);
  return [];
}

/* ───────────── Helpers ───────────── */

const round5 = (n: number) => Math.round(n * 1e5) / 1e5;
const pos = (e: OsmEl): LatLng | null =>
  e.lat !== undefined && e.lon !== undefined ? { lat: e.lat, lng: e.lon } : e.center ? { lat: e.center.lat, lng: e.center.lon } : null;
const osmId = (e: { type: string; id: number }) => `osm-${e.type[0]}${e.id}`;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Rough outline of Mindanao and its islands (excludes Cebu, Bohol, Negros, Siquijor, Leyte). */
function isMindanao(p: LatLng): boolean {
  return p.lat < 8.95 || (p.lng >= 124.55 && p.lat < 9.35) || (p.lng >= 125.35 && p.lat < 10.45);
}

const CHAINS = /jollibee|mcdonald|chowking|mang inasal|greenwich|kfc|max'?s|red ribbon|goldilocks|shakey|7-eleven|7 eleven/i;

/** Landmark category + priority (lower = more useful as a landmark). */
function classify(tags: Record<string, string>): { category: string; rank: number } | null {
  const a = tags.amenity;
  const shop = tags.shop;
  if (tags.aeroway === 'aerodrome') return { category: 'Airport', rank: 0 };
  if (a === 'ferry_terminal') return { category: 'Port', rank: 0 };
  if (a === 'bus_station' || tags.public_transport === 'station') return { category: 'Terminal', rank: 0 };
  if (shop === 'mall' || shop === 'department_store') return { category: 'Mall', rank: 1 };
  if (a === 'marketplace') return { category: 'Market', rank: 1 };
  if (a === 'hospital') return { category: 'Hospital', rank: 1 };
  if (a === 'university' || a === 'college') return { category: 'University', rank: 1 };
  if (a === 'townhall') return { category: 'City/Town hall', rank: 1 };
  if (shop === 'supermarket') return { category: 'Supermarket', rank: 2 };
  if (tags.tourism === 'attraction' || tags.tourism === 'museum') return { category: 'Attraction', rank: 2 };
  if (tags.leisure === 'stadium' || tags.leisure === 'park' || tags.leisure === 'sports_centre') return { category: 'Park', rank: 2 };
  if (a === 'place_of_worship') return { category: tags.religion === 'muslim' ? 'Mosque' : 'Church', rank: 3 };
  if (a === 'fast_food' && CHAINS.test(`${tags.name} ${tags.brand ?? ''}`)) return { category: 'Restaurant', rank: 3 };
  if (a === 'police' || a === 'fire_station') return { category: a === 'police' ? 'Police' : 'Fire station', rank: 3 };
  if (a === 'school') return { category: 'School', rank: 4 };
  if (a === 'clinic') return { category: 'Clinic', rank: 4 };
  if (a === 'bank') return { category: 'Bank', rank: 5 };
  if (tags.tourism === 'hotel') return { category: 'Hotel', rank: 5 };
  return null;
}

function landmarksFor(city: CityConf, els: OsmEl[]): Landmark[] {
  const found: Array<Landmark & { rank: number }> = [];
  const seen = new Set<string>();
  for (const e of els) {
    const tags = e.tags ?? {};
    const name = tags.name?.trim();
    const p = pos(e);
    if (!name || !p || name.length > 70) continue;
    const c = classify(tags);
    if (!c) continue;
    const key = norm(name);
    if (seen.has(key)) continue; // same name twice (building + node): keep the first
    seen.add(key);
    const aliases = [tags.alt_name, tags.short_name, tags.official_name, tags['name:en']]
      .flatMap((s) => (s ? s.split(';') : []))
      .map((s) => s.trim())
      .filter((s) => s && norm(s) !== key);
    found.push({
      id: osmId(e),
      name,
      category: c.category,
      lat: round5(p.lat),
      lng: round5(p.lng),
      ...(aliases.length ? { aliases: [...new Set(aliases)].slice(0, 3) } : {}),
      area: city.name,
      rank: c.rank,
    });
  }
  found.sort((a, b) => a.rank - b.rank || haversineM(a, city) - haversineM(b, city));
  return found.slice(0, MAX_LANDMARKS).map(({ rank: _rank, ...l }) => l);
}

/* ───────────── Routes ───────────── */

interface RawRoute {
  rel: OsmEl;
  shape: LatLng[];
  stops: Array<{ node: OsmEl; p: LatLng }>;
  reported?: ReportedRoute;
}

/** Chain a relation's ways into one line, flipping ways so their ends meet. */
function chainWays(rel: OsmEl, ways: Map<number, OsmEl>, nodes: Map<number, OsmEl>): LatLng[] {
  const segs: number[][] = [];
  for (const m of rel.members ?? []) {
    if (m.type !== 'way' || /platform/.test(m.role)) continue;
    const w = ways.get(m.ref);
    if (w?.nodes?.length) segs.push([...w.nodes]);
  }
  const out: number[] = [];
  for (const seg of segs) {
    if (!out.length) {
      out.push(...seg);
      continue;
    }
    const last = out[out.length - 1]!;
    if (seg[0] === last) out.push(...seg.slice(1));
    else if (seg[seg.length - 1] === last) out.push(...seg.reverse().slice(1));
    else if (out.length === segs[0]!.length && (seg[0] === out[0] || seg[seg.length - 1] === out[0])) {
      // The first way was stored backwards: flip what we have so far.
      out.reverse();
      if (seg[0] === out[out.length - 1]) out.push(...seg.slice(1));
      else out.push(...seg.reverse().slice(1));
    } else out.push(...seg); // a gap in the data: jump
  }
  return out.map((id) => nodes.get(id)).filter((n): n is OsmEl => !!n).map((n) => ({ lat: n.lat!, lng: n.lon! }));
}

function rideMode(tags: Record<string, string>, intercity: boolean): RideMode {
  const text = `${tags.name ?? ''} ${tags.share_taxi ?? ''} ${tags.bus ?? ''}`.toLowerCase();
  if (tags.route === 'share_taxi' || tags.route === 'minibus') {
    // Public utility jeepneys are tagged share_taxi with the network "… PUJ".
    if (/jeep/.test(text) || /PUJ/.test(tags.network ?? '')) return /modern/.test(text) ? 'modern_jeep' : 'jeep';
    return 'uv';
  }
  if (tags['air_conditioning'] === 'yes' || /air ?con|deluxe|express/.test(text)) return 'bus_aircon';
  // OpenStreetMap files city jeepney lines under route=bus. In Mindanao's cities the lines without a
  // bus company (Davao's numbered routes, CDO's R1/R5, Butuan's R1/R2) are jeepneys.
  if (!intercity && !tags.operator) return 'jeep';
  return 'bus';
}

function fareRuleFor(mode: RideMode, intercity: boolean): string {
  if (mode === 'jeep') return 'ltfrb-puj-traditional';
  if (mode === 'modern_jeep') return 'ltfrb-puj-modern';
  if (mode === 'uv') return 'ltfrb-uv-express';
  if (intercity) return mode === 'bus_aircon' ? 'ltfrb-pub-provincial-aircon' : 'ltfrb-pub-provincial-ordinary';
  return mode === 'bus_aircon' ? 'ltfrb-pub-city-aircon' : 'ltfrb-pub-city-ordinary';
}

function cleanSignboard(tags: Record<string, string>): { signboard: string; operator?: string } {
  let name = tags.name ?? tags.ref ?? 'Route';
  let operator = tags.operator;
  const colon = name.match(/^([^:]{2,40}):\s*(.+)$/);
  if (colon) {
    operator ??= colon[1]!.trim();
    name = colon[2]!;
  }
  name = name.replace(/\s*(->|→|=>)\s*/g, ' – ').replace(/\s+-\s+/g, ' – ');
  if (tags.from && tags.to && /^route\s*\d+/i.test(name)) name = `${name}: ${tags.from} – ${tags.to}`;
  return { signboard: name.length > 60 ? name.slice(0, 57) + '…' : name, ...(operator ? { operator } : {}) };
}

/**
 * Road kilometres from the first stop to each stop, along the full geometry. Undefined when the
 * mapped line does not really follow its stops (gaps, loops), so the planner falls back to its estimate.
 */
function measureStops(shape: LatLng[], stops: Stop[], totalKm?: number): number[] | undefined {
  const cum = [0];
  for (let k = 1; k < shape.length; k++) cum.push(cum[k - 1]! + haversineM(shape[k - 1]!, shape[k]!));
  // Simplified shapes cut corners: scale to the measured road length when it is known.
  const scale = totalKm ? (totalKm * 1000) / cum[cum.length - 1]! : 1;
  const out: number[] = [];
  let from = 0;
  for (const s of stops) {
    let bi = -1;
    let bd = 300;
    for (let k = from; k < shape.length; k++) {
      const d = haversineM(shape[k]!, s);
      if (d < bd) {
        bd = d;
        bi = k;
      } else if (bi >= 0 && cum[k]! - cum[bi]! > 1500) break; // passed it: don't jump to a later loop
    }
    if (bi < 0) return undefined;
    out.push(Math.round(((cum[bi]! * scale) / 1000) * 100) / 100);
    from = bi;
  }
  // A break in the mapped line shows up as a leap much longer than the straight distance.
  for (let i = 1; i < stops.length; i++) {
    const straight = haversineM(stops[i - 1]!, stops[i]!) / 1000;
    if (out[i]! - out[i - 1]! > straight * 3 + 2) return undefined;
  }
  return out;
}

/* ───────────── Main ───────────── */

async function main() {
  console.log('Downloading OpenStreetMap data (cached in data/.osm-cache)…');
  const routeEls = await overpass(
    'mindanao-routes',
    `[out:json][timeout:240];relation["type"="route"]["route"~"^(bus|share_taxi|minibus)$"](${MINDANAO_BBOX})->.r;.r out body;way(r.r);out body;node(w);out skel qt;node(r.r);out body;`,
  );
  const places = (await overpass('mindanao-places', `[out:json][timeout:120];node["place"~"^(city|town)$"](${MINDANAO_BBOX});out body;`)).filter(
    (p) => p.tags?.name && isMindanao(pos(p)!),
  );
  const cityEls = new Map<string, OsmEl[]>();
  for (const c of cities) {
    // A bounding box is much cheaper for the server than a radius search.
    const dLat = c.radiusKm / 111;
    const dLng = c.radiusKm / (111 * Math.cos((c.lat * Math.PI) / 180));
    const around = `(${(c.lat - dLat).toFixed(4)},${(c.lng - dLng).toFixed(4)},${(c.lat + dLat).toFixed(4)},${(c.lng + dLng).toFixed(4)})`;
    cityEls.set(
      c.id,
      await overpass(
        `city-${c.id}`,
        `[out:json][timeout:180];(` +
          `nwr["amenity"~"^(marketplace|hospital|university|college|townhall|bus_station|school|place_of_worship|fast_food|police|fire_station|clinic|bank|ferry_terminal)$"]["name"]${around};` +
          `nwr["shop"~"^(mall|supermarket|department_store)$"]["name"]${around};` +
          `nwr["tourism"~"^(attraction|museum|hotel)$"]["name"]${around};` +
          `nwr["leisure"~"^(park|stadium|sports_centre)$"]["name"]${around};` +
          `nwr["aeroway"="aerodrome"]["name"]${around};` +
          `nwr["public_transport"="station"]["name"]${around};` +
          `);out center tags;`,
        false,
      ),
    );
  }

  const nodes = new Map<number, OsmEl>();
  const ways = new Map<number, OsmEl>();
  const rels: OsmEl[] = [];
  for (const e of routeEls) {
    if (e.type === 'node') nodes.set(e.id, { ...nodes.get(e.id), ...e, tags: e.tags ?? nodes.get(e.id)?.tags });
    else if (e.type === 'way') ways.set(e.id, e);
    else rels.push(e);
  }

  const landmarksByCity = new Map(cities.map((c) => [c.id, landmarksFor(c, cityEls.get(c.id) ?? [])]));
  const allLandmarks = [...landmarksByCity.values()].flat();
  const nearestLandmark = (p: LatLng, maxM: number) => {
    let best: Landmark | undefined;
    let bestD = maxM;
    for (const l of allLandmarks) {
      const d = haversineM(p, l);
      if (d < bestD) {
        bestD = d;
        best = l;
      }
    }
    return best;
  };
  const cityOf = (p: LatLng) => cities.find((c) => haversineM(p, c) <= c.radiusKm * 1000);
  /**
   * Name for where a route really ends. A route's from/to tags describe the whole service, but OSM
   * often maps only part of it (e.g. "Koronadal – Davao" drawn only as far as GenSan), so the
   * tag is used only when no city or town is found at the end point itself.
   */
  const placeName = (p: LatLng, tag?: string) => cityOf(p)?.name ?? (nearestPlace(p).d < 5000 ? nearestPlace(p).el?.tags?.name : undefined) ?? tag;
  const nearestPlace = (p: LatLng) =>
    places.reduce<{ el?: OsmEl; d: number }>((b, el) => {
      const d = haversineM(p, pos(el)!);
      return d < b.d ? { el, d } : b;
    }, { d: Infinity });

  // 1. Raw routes: geometry + stops, Mindanao only.
  const raws: RawRoute[] = [];
  for (const rel of rels) {
    const shape = chainWays(rel, ways, nodes);
    if (shape.length < 2) continue;
    if (!isMindanao(shape[0]!) || !isMindanao(shape[shape.length - 1]!)) continue;
    const stops: RawRoute['stops'] = [];
    for (const m of rel.members ?? []) {
      if (m.type !== 'node' || !/^(stop|platform)/.test(m.role)) continue;
      const n = nodes.get(m.ref);
      if (!n || n.lat === undefined) continue;
      const p = { lat: n.lat, lng: n.lon! };
      // stop_position + platform pairs: keep one per 40 m.
      if (stops.length && haversineM(stops[stops.length - 1]!.p, p) < 40) continue;
      stops.push({ node: n, p });
    }
    raws.push({ rel, shape, stops });
  }

  // Bus lines that are reported but not mapped: same treatment, with the traced road as geometry.
  for (const r of reportedRoutes) {
    raws.push({
      rel: { type: 'relation', id: 0, tags: { name: r.signboard, operator: r.operator, from: r.fromStop, to: r.toStop } },
      shape: r.shape.map(([lat, lng]) => ({ lat, lng })),
      stops: [],
      reported: r,
    });
  }

  // 2. Turn them into pack routes and stops.
  const stopsById = new Map<string, Stop>();
  const cityRoutes = new Map<string, Route[]>();
  const intercityRoutes: Route[] = [];

  const makeStop = (id: string, p: LatLng, name: string | undefined, onShape: boolean): Stop => {
    const existing = stopsById.get(id);
    if (existing) return existing;
    const lm = nearestLandmark(p, onShape ? 1500 : 250);
    const city = cityOf(p);
    const area = city?.name ?? nearestPlace(p).el?.tags?.name;
    const stop: Stop = {
      id,
      name: name ?? lm?.name ?? area ?? 'Stop',
      lat: round5(p.lat),
      lng: round5(p.lng),
      landmark: lm?.name ?? name ?? area ?? 'the highway',
      landmarkRelation: 'near',
      ...(area ? { area } : {}),
    };
    stopsById.set(id, stop);
    return stop;
  };

  for (const raw of raws) {
    const tags = raw.rel.tags ?? {};
    const reported = raw.reported;
    const rid = reported?.id ?? raw.rel.id;
    let stops: Stop[];
    const proj = (p: LatLng) => {
      let bi = 0;
      let bd = Infinity;
      raw.shape.forEach((s, i) => {
        const d = haversineM(s, p);
        if (d < bd) {
          bd = d;
          bi = i;
        }
      });
      return { i: bi, d: bd };
    };
    if (raw.stops.length >= 2) {
      stops = raw.stops.map(({ node, p }) => makeStop(osmId(node), p, node.tags?.name, false));
    } else {
      // No stops mapped (common for provincial buses): stop where the route passes each town,
      // placed on the road itself, plus both ends.
      const along = places
        .map((pl) => ({ pl, ...proj(pos(pl)!) }))
        .filter((x) => x.d < 2500)
        .sort((a, b) => a.i - b.i);
      const picks: Array<{ id: string; p: LatLng; name?: string }> = [];
      const first = raw.shape[0]!;
      const last = raw.shape[raw.shape.length - 1]!;
      picks.push({ id: `osm-end-${rid}-a`, p: first, name: reported ? reported.fromStop : placeName(first, tags.from) });
      for (const a of along) {
        const p = raw.shape[a.i]!;
        if (haversineM(p, first) < 1500 || haversineM(p, last) < 1500) continue;
        picks.push({ id: `osm-town-${a.pl.id}-${rid}`, p, name: a.pl.tags!.name });
      }
      picks.push({ id: `osm-end-${rid}-b`, p: last, name: reported ? reported.toStop : placeName(last, tags.to) });
      stops = picks.map((x) => makeStop(x.id, x.p, x.name, true));
    }
    // Make sure every city the route passes through has a stop. OSM often maps only a few stops on
    // long bus lines (e.g. no Butuan stop on CDO – Surigao), and without one the bus can't be
    // boarded there at all. The stop goes where the road passes closest to the city centre.
    // Long-distance routes only (city jeep loops keep their mapped stops untouched), and the mapped
    // stops keep their order: a new stop is slotted in before the first stop further along the road.
    if (pathLengthM(raw.shape) > 20_000) {
      const indexed = stops.map((s) => ({ s, i: proj(s).i }));
      for (const c of cities) {
        const pass = proj(c);
        if (pass.d > Math.min(c.radiusKm * 600, 6000)) continue;
        const p = raw.shape[pass.i]!;
        if (indexed.some(({ s }) => haversineM(s, p) < 2500)) continue;
        const at = indexed.findIndex((x) => x.i > pass.i);
        const entry = { s: makeStop(`osm-city-${c.id}-${rid}`, p, c.name, true), i: pass.i };
        if (at === -1) indexed.push(entry);
        else indexed.splice(at, 0, entry);
      }
      // Provincial buses pick up anywhere along the highway on request. Inside cities, add a pickup
      // point every ~3 km of road, so riders can board near where they are, not only at terminals.
      const cum = [0];
      for (let k = 1; k < raw.shape.length; k++) cum.push(cum[k - 1]! + haversineM(raw.shape[k - 1]!, raw.shape[k]!));
      const out: Stop[] = [];
      for (let g = 0; g < indexed.length; g++) {
        out.push(indexed[g]!.s);
        if (g + 1 === indexed.length) break;
        const a = indexed[g]!.i;
        const b = indexed[g + 1]!.i;
        let last = cum[a]!;
        for (let k = a + 1; k < b; k++) {
          if (cum[k]! - last < 3000 || cum[b]! - cum[k]! < 1500) continue;
          const p = raw.shape[k]!;
          if (!cityOf(p)) continue;
          // Named after the landmark or barangay nearby, e.g. "Panacan", not just the city.
          const near = nearestPlace(p);
          out.push(makeStop(`osm-pick-${rid}-${k}`, p, near.d < 2500 ? near.el?.tags?.name : undefined, true));
          last = cum[k]!;
        }
      }
      stops = out;
    }
    stops = stops.filter((s, i) => i === 0 || s.id !== stops[i - 1]!.id);
    if (stops.length < 2) continue;

    const homeCities = new Set(stops.map((s) => cityOf(s)?.id ?? 'none'));
    const intercity = homeCities.size !== 1 || homeCities.has('none');
    const mode = reported?.mode ?? rideMode(tags, intercity);
    const tolerance = intercity ? 40 : 12;
    const stopKm = measureStops(raw.shape, stops, reported?.roadKm);
    const shape = simplifyPath(raw.shape, tolerance).map((p) => [round5(p.lat), round5(p.lng)] as [number, number]);
    const { signboard, operator } = cleanSignboard(tags);
    const route: Route = {
      id: reported ? `rep-${reported.id}` : `osm-r${raw.rel.id}`,
      code: tags.ref ?? operator ?? `R${raw.rel.id}`,
      signboard,
      mode,
      stopIds: stops.map((s) => s.id),
      bidirectional: false,
      headwayPeakMin: reported ? reported.headwayMin : Number(tags.interval) > 0 ? Number(tags.interval) : intercity ? 30 : mode === 'jeep' ? 8 : 15,
      fareRuleId: fareRuleFor(mode, intercity),
      verifiedAt: null,
      shape,
      ...(stopKm ? { stopKm } : {}),
      source: reported ? 'reported' : 'osm',
      ...(reported ? { sourceUrl: reported.sourceUrl } : {}),
      ...(operator ? { operator } : {}),
      ...(intercity ? { intercity: true, speedKmh: reported?.speedKmh ?? (mode === 'uv' ? 50 : 42) } : {}),
    };
    if (intercity) intercityRoutes.push(route);
    else {
      const id = [...homeCities][0]!;
      cityRoutes.set(id, [...(cityRoutes.get(id) ?? []), route]);
    }
  }

  // 3. Routes mapped in one direction only are assumed to run both ways along the same road.
  const allRoutes = [...intercityRoutes, ...[...cityRoutes.values()].flat()];
  for (const r of allRoutes) {
    const a = stopsById.get(r.stopIds[0]!)!;
    const b = stopsById.get(r.stopIds[r.stopIds.length - 1]!)!;
    const hasReverse = allRoutes.some((o) => {
      if (o === r) return false;
      // A reported line runs both ways by itself; it doesn't stand in for another line's return trip.
      if (o.source === 'reported' || r.source === 'reported') return false;
      const oa = stopsById.get(o.stopIds[0]!)!;
      const ob = stopsById.get(o.stopIds[o.stopIds.length - 1]!)!;
      return haversineM(oa, b) < 3000 && haversineM(ob, a) < 3000;
    });
    r.bidirectional = !hasReverse;
  }

  // 4. Write packs.
  const generatedAt = new Date().toISOString();
  const outCities: Array<{ id: string; file: string }> = [];
  for (const c of cities) {
    const routes = cityRoutes.get(c.id) ?? [];
    const usedStops = [...new Set(routes.flatMap((r) => r.stopIds))].map((id) => stopsById.get(id)!);
    let pack: CityPack = {
      meta: {
        cityId: c.id,
        cityName: c.name,
        version: 1,
        generatedAt,
        sample: true,
        notice:
          `Routes and landmarks for ${c.name} come from OpenStreetMap (community data, not yet field-verified). ` +
          'Fares follow the September 2026 increase as reported in the news; check them against the LTFRB fare guide. ' +
          (routes.length ? '' : 'No jeepney or bus routes are mapped here yet; help by suggesting routes. ') +
          (tricycleFares[c.id] ? `Tricycle fares: ${tricycleFares[c.id]!.ordinanceNo}.` : 'Tricycle fares for this LGU are not yet encoded.'),
        kind: 'city',
        region: c.region,
        province: c.province,
        center: { lat: c.lat, lng: c.lng },
        radiusKm: c.radiusKm,
        attribution: ATTRIBUTION,
      },
      stops: usedStops,
      routes,
      landmarks: landmarksByCity.get(c.id) ?? [],
      fareRules,
      tricycle: tricycleFor(c),
    };
    if (c.id === 'davao') pack = mergeDavaoSample(pack);
    const errors = validatePack(pack);
    if (errors.length) throw new Error(`${c.id}: ${errors.slice(0, 5).join('; ')}`);
    const dir = path.join(ROOT, 'cities', c.id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'pack.json'), JSON.stringify(pack));
    outCities.push({ id: c.id, file: `./cities/${c.id}/pack.json` });
    console.log(
      `✓ ${c.name.padEnd(28)} ${String(pack.landmarks.length).padStart(4)} landmarks ${String(pack.routes.length).padStart(3)} routes ${String(pack.stops.length).padStart(4)} stops`,
    );
  }

  const interStops = [...new Set(intercityRoutes.flatMap((r) => r.stopIds))].map((id) => stopsById.get(id)!);
  const intercity: CityPack = {
    meta: {
      cityId: 'mindanao-intercity',
      cityName: 'Mindanao (intercity)',
      version: 1,
      generatedAt,
      sample: true,
      notice:
        'Intercity bus and van routes from OpenStreetMap (community data, not yet field-verified) and from schedules reported online. ' +
        'Stops between terminals are placed where the road passes towns; ask the conductor. Fares are as published by bus lines or estimated per kilometre.',
      kind: 'intercity',
      region: 'Mindanao',
      attribution: ATTRIBUTION,
    },
    stops: interStops,
    routes: intercityRoutes,
    landmarks: [],
    fareRules,
    tricycle: emptyTricycleMatrix('mindanao-intercity', 'Mindanao'),
    publishedFares,
  };
  const errors = validatePack(intercity);
  if (errors.length) throw new Error(`intercity: ${errors.slice(0, 5).join('; ')}`);
  fs.mkdirSync(path.join(ROOT, 'regions'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'regions/mindanao-intercity.json'), JSON.stringify(intercity));
  console.log(`✓ Intercity: ${intercityRoutes.length} routes, ${interStops.length} stops`);

  // 5. Registry (static requires, so Metro can bundle them).
  const lines = [
    '// GENERATED by scripts/import-osm.ts – do not edit by hand.',
    '// City packs: © OpenStreetMap contributors (ODbL) + hand-made Davao sample network.',
    ...outCities.map((c) => `const ${js(c.id)} = require('${c.file}');`),
    "const intercity = require('./regions/mindanao-intercity.json');",
    '',
    `const packs = { ${outCities.map((c) => `${JSON.stringify(c.id)}: ${js(c.id)}`).join(', ')} };`,
    '',
    'module.exports = { packs, intercity, davao: packs.davao };',
    '',
  ];
  fs.writeFileSync(path.join(ROOT, 'index.js'), lines.join('\n'));
  const total = outCities.reduce((n, c) => n + fs.statSync(path.join(ROOT, c.file)).size, 0) + fs.statSync(path.join(ROOT, 'regions/mindanao-intercity.json')).size;
  console.log(`Total data: ${(total / 1024 / 1024).toFixed(2)} MB`);
  if (failures.length) console.warn(`Incomplete (run again to retry): ${failures.join(', ')}`);
}

const js = (id: string) => id.replace(/[^a-z0-9]+/gi, '_');

/** Davao: keep the hand-made sample jeepney network and its landmarks on top of OpenStreetMap. */
function mergeDavaoSample(osm: CityPack): CityPack {
  const sample: CityPack = JSON.parse(fs.readFileSync(path.join(ROOT, 'cities/davao/sample.json'), 'utf8'));
  const sampleNames = sample.landmarks.map((l) => ({ l, n: norm(l.name) }));
  const landmarks = [
    ...sample.landmarks.map((l) => ({ ...l, area: 'Davao City' })),
    // Drop OpenStreetMap duplicates of hand-made landmarks (same name within 400 m).
    ...osm.landmarks.filter((o) => !sampleNames.some(({ l, n }) => n === norm(o.name) && haversineM(l, o) < 400)),
  ];
  return {
    ...osm,
    meta: {
      ...osm.meta,
      version: 2,
      notice:
        'Jeepney routes J01–J06, M01 and B01 are SAMPLE DATA (illustrative). Bus routes and landmarks come from OpenStreetMap ' +
        '(community data, not yet field-verified). Jeepney and bus fares follow the September 2026 increase as reported in the news. ' +
        'Tricycle fares are from the Davao City traffic office (MTH Board Resolution No. 01-2020).',
    },
    stops: [...sample.stops.map((s) => ({ ...s, area: 'Davao City' })), ...osm.stops],
    routes: [...sample.routes.map((r) => ({ ...r, source: 'sample' as const })), ...osm.routes],
    landmarks,
    fareRules: [...new Map([...sample.fareRules, ...osm.fareRules].map((r) => [r.id, r])).values()],
  };
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
