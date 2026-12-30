import { formatPeso } from '@biyaheko/fare-engine';
import type { Mode } from '@biyaheko/fare-engine';
import type { LandmarkRelation, Leg, Stop } from './types';

export type Lang = 'tl' | 'en' | 'ceb';

const MODE_NAMES: Record<Lang, Record<Mode, string>> = {
  tl: {
    jeep: 'jeep', modern_jeep: 'modern jeep', bus: 'bus', bus_aircon: 'aircon bus',
    uv: 'UV Express', train: 'tren', ferry: 'barko', tricycle: 'tricycle', walk: 'lakad',
  },
  en: {
    jeep: 'jeepney', modern_jeep: 'modern jeepney', bus: 'bus', bus_aircon: 'air-con bus',
    uv: 'UV Express', train: 'train', ferry: 'ferry', tricycle: 'tricycle', walk: 'walk',
  },
  ceb: {
    jeep: 'jeep', modern_jeep: 'modern jeep', bus: 'bus', bus_aircon: 'aircon nga bus',
    uv: 'UV Express', train: 'tren', ferry: 'barko', tricycle: 'tricycle', walk: 'lakaw',
  },
};

const RELATION: Record<Lang, Record<LandmarkRelation, string>> = {
  tl: { front: 'sa harap ng', across: 'sa tapat ng', beside: 'sa tabi ng', near: 'malapit sa', inside: 'sa loob ng' },
  en: { front: 'in front of', across: 'across from', beside: 'beside', near: 'near', inside: 'inside' },
  ceb: { front: 'atubangan sa', across: 'atbang sa', beside: 'tupad sa', near: 'duol sa', inside: 'sulod sa' },
};

export function modeName(mode: Mode, lang: Lang): string {
  return MODE_NAMES[lang][mode];
}

/** "sa tapat ng Jollibee Bankerohan" */
export function whereToStand(stop: Stop, lang: Lang): string {
  return `${RELATION[lang][stop.landmarkRelation]} ${stop.landmark}`;
}

export interface StepText {
  /** Main instruction. */
  title: string;
  /** What to say to the driver, or extra detail. */
  detail?: string;
}

const mins = (m: number) => Math.max(1, Math.round(m));

/**
 * F2: directions written the way a local gives them: landmark first,
 * the signboard to look for, and the exact words to say when getting off.
 */
export function stepText(leg: Leg, lang: Lang): StepText {
  switch (leg.kind) {
    case 'walk': {
      const m = mins(leg.minutes);
      const to = leg.to.label;
      if (lang === 'tl') return { title: `Maglakad nang mga ${m} min (${leg.meters} m) papunta sa ${to}` };
      if (lang === 'ceb') return { title: `Lakaw og mga ${m} ka minuto (${leg.meters} m) paingon sa ${to}` };
      return { title: `Walk about ${m} min (${leg.meters} m) to ${to}` };
    }
    case 'ride': {
      const mode = modeName(leg.mode, lang);
      const where = whereToStand(leg.board, lang);
      const alight = leg.alight.name;
      if (lang === 'tl') {
        return {
          title: `Sumakay ng ${mode} na "${leg.signboard}" (papuntang ${leg.headsign}) ${where}.`,
          detail: `Sabihin: "Para po sa ${alight}."`,
        };
      }
      if (lang === 'ceb') {
        return {
          title: `Sakay sa ${mode} nga "${leg.signboard}" (padulong ${leg.headsign}) ${where}.`,
          detail: `Ingna ang drayber: "Lugar lang sa ${alight}."`,
        };
      }
      return {
        title: `Ride the ${mode} marked "${leg.signboard}" (towards ${leg.headsign}) ${where}.`,
        detail: `Tell the driver: "Para po sa ${alight}." (stop at ${alight})`,
      };
    }
    case 'tricycle': {
      const fare = formatPeso(leg.fare.amount);
      const est = leg.estimated;
      if (lang === 'tl') {
        return {
          title: `Sumakay ng tricycle mula ${leg.fromZoneName} papuntang ${leg.toZoneName}.`,
          detail: est
            ? `Tantyang pamasahe: ${fare}. Walang opisyal na taripa dito – pag-usapan ang pamasahe bago sumakay.`
            : `Opisyal na pamasahe: ${fare}`,
        };
      }
      if (lang === 'ceb') {
        return {
          title: `Sakay og tricycle gikan ${leg.fromZoneName} paingon ${leg.toZoneName}.`,
          detail: est
            ? `Banabana nga plete: ${fare}. Walay opisyal nga taripa diri – pakigsabot sa plete una mosakay.`
            : `Opisyal nga plete: ${fare}`,
        };
      }
      return {
        title: `Take a tricycle from ${leg.fromZoneName} to ${leg.toZoneName}.`,
        detail: est
          ? `Estimated fare: ${fare}. No official fare table here – agree on the fare before you ride.`
          : `Official fare: ${fare}`,
      };
    }
  }
}
