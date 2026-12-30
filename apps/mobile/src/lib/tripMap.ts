import { legPath, type CityPack, type Itinerary, type LatLng, type Leg } from '@biyaheko/router-lite';
import type { MapLine, MapPin } from '@/components/map/types';
import { themes } from './theme';

export function legColor(leg: Leg): string {
  return themes.light.modeStyle[leg.kind === 'ride' ? leg.mode : leg.kind === 'tricycle' ? 'tricycle' : 'walk'].solid;
}

/**
 * Lines and pins for a trip. In navigation, `current` highlights the leg in progress and dims
 * the others, the way turn-by-turn apps do.
 */
export function tripMapData(pack: CityPack, it: Itinerary, current?: number): { lines: MapLine[]; pins: MapPin[]; fitPoints: LatLng[]; paths: LatLng[][] } {
  const paths = it.legs.map((l) => legPath(pack, l));
  const lines: MapLine[] = it.legs.map((leg, i) => ({
    id: `leg-${i}`,
    points: paths[i]!,
    color: legColor(leg),
    width: leg.kind === 'walk' ? 5 : current === undefined || current === i ? 7 : 5,
    dashed: leg.kind === 'walk' || (leg.kind === 'tricycle' && !!leg.estimated),
    dim: current !== undefined && i !== current,
  }));
  const pins: MapPin[] = [];
  const first = it.legs[0]!;
  const last = it.legs[it.legs.length - 1]!;
  pins.push({ id: 'origin', kind: 'origin', point: first.kind === 'ride' ? first.board : first.from, title: first.kind === 'ride' ? first.board.name : first.from.label });
  let n = 0;
  it.legs.forEach((leg, i) => {
    if (leg.kind === 'walk') return;
    n += 1;
    const start = leg.kind === 'ride' ? leg.board : leg.from;
    pins.push({ id: `board-${i}`, kind: 'transfer', point: start, color: legColor(leg), label: String(n), title: leg.kind === 'ride' ? `${leg.signboard} – ${leg.board.name}` : leg.from.label });
  });
  pins.push({ id: 'destination', kind: 'destination', point: last.kind === 'ride' ? last.alight : last.to, title: last.kind === 'ride' ? last.alight.name : last.to.label });
  return { lines, pins, fitPoints: paths.flat(), paths };
}
