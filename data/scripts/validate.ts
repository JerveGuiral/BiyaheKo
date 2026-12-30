import { validatePack, type CityPack } from '../../packages/router-lite/src';
import { intercity, packs } from '../index';

let failed = false;
const all: Array<[string, CityPack]> = Object.entries(packs as Record<string, CityPack>);
if (intercity) all.push(['intercity', intercity as CityPack]);
for (const [id, pack] of all) {
  const errors = validatePack(pack);
  if (errors.length) {
    failed = true;
    console.error(`✗ ${id}: ${errors.length} problem(s)`);
    for (const e of errors) console.error(`  - ${e}`);
  } else {
    console.log(
      `✓ ${id} v${pack.meta.version}: ${pack.stops.length} stops, ${pack.routes.length} routes, ` +
        `${pack.landmarks.length} landmarks, ${pack.tricycle.fares.length} tricycle fares` +
        (pack.meta.sample ? ' (SAMPLE DATA)' : ''),
    );
  }
}
process.exit(failed ? 1 : 0);
