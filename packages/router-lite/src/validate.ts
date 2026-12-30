import type { CityPack } from './types';

/**
 * Structural checks for a city pack. Returns a list of problems (empty = OK).
 * Run in CI before a pack is published, and on-device before a downloaded pack is used.
 */
export function validatePack(pack: CityPack): string[] {
  const errors: string[] = [];
  const stopIds = new Set<string>();
  for (const s of pack.stops) {
    if (stopIds.has(s.id)) errors.push(`Duplicate stop id ${s.id}`);
    stopIds.add(s.id);
    if (!(s.lat >= 4 && s.lat <= 22 && s.lng >= 116 && s.lng <= 127)) {
      errors.push(`Stop ${s.id} is outside the Philippines (${s.lat}, ${s.lng})`);
    }
    if (!s.landmark) errors.push(`Stop ${s.id} has no landmark`);
  }
  const ruleIds = new Set(pack.fareRules.map((r) => r.id));
  const routeIds = new Set<string>();
  for (const r of pack.routes) {
    if (routeIds.has(r.id)) errors.push(`Duplicate route id ${r.id}`);
    routeIds.add(r.id);
    if (r.stopIds.length < 2) errors.push(`Route ${r.id} needs at least 2 stops`);
    for (const id of r.stopIds) if (!stopIds.has(id)) errors.push(`Route ${r.id} references unknown stop ${id}`);
    if (!ruleIds.has(r.fareRuleId)) errors.push(`Route ${r.id} references unknown fare rule ${r.fareRuleId}`);
    if (r.stopKm && (r.stopKm.length !== r.stopIds.length || r.stopKm.some((k, i) => i > 0 && k < r.stopKm![i - 1]!))) {
      errors.push(`Route ${r.id} has invalid stop distances`);
    }
    if (r.headwayPeakMin <= 0) errors.push(`Route ${r.id} has invalid headway`);
    for (const pt of r.shape ?? []) {
      if (!(pt[0] >= 4 && pt[0] <= 22 && pt[1] >= 116 && pt[1] <= 127)) {
        errors.push(`Route ${r.id} shape point outside the Philippines`);
        break;
      }
    }
  }
  for (const f of pack.fareRules) {
    if (f.baseFare <= 0 || f.perKm < 0 || f.baseKm < 0) errors.push(`Fare rule ${f.id} has invalid values`);
    if (!f.legalBasis) errors.push(`Fare rule ${f.id} has no legal basis`);
  }
  const zoneIds = new Set(pack.tricycle.zones.map((z) => z.id));
  for (const row of pack.tricycle.fares) {
    if (!zoneIds.has(row.fromZone) || !zoneIds.has(row.toZone)) {
      errors.push(`Tricycle fare ${row.fromZone}->${row.toZone} references an unknown zone`);
    }
    if (row.regularFare <= 0) errors.push(`Tricycle fare ${row.fromZone}->${row.toZone} must be positive`);
  }
  const t = pack.tricycle.distanceRule;
  if (t && (t.baseFare <= 0 || t.perKm < 0 || t.baseKm < 0 || !pack.tricycle.center)) errors.push('Tricycle distance rule has invalid values or no area');
  for (const f of pack.publishedFares ?? []) {
    if (f.regular <= 0 || (f.discounted ?? 1) > f.regular || !f.sourceUrl) errors.push(`Published fare ${f.from}–${f.to} is invalid or has no source`);
  }
  const lmIds = new Set<string>();
  for (const l of pack.landmarks) {
    if (lmIds.has(l.id)) errors.push(`Duplicate landmark id ${l.id}`);
    lmIds.add(l.id);
  }
  return errors;
}
