import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DiscountType } from '@biyaheko/fare-engine';
import type { Itinerary, Place, SortBy } from '@biyaheko/router-lite';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Lang } from './i18n';

export type ThemePref = 'system' | 'light' | 'dark';

export interface SavedPlace extends Place {
  id: string;
  kind: 'home' | 'school' | 'work';
}

/** The trip in progress, kept so a call, a crash or a full memory does not lose it. */
export interface ActiveTrip {
  itinerary: Itinerary;
  to?: Place;
  legIndex: number;
  at: number;
}

export interface RecentTrip {
  from: Place;
  to: Place;
  at: number;
}

interface SettingsState {
  onboarded: boolean;
  lang: Lang;
  cityId: string;
  discount: DiscountType;
  bigText: boolean;
  theme: ThemePref;
  /** Speak the next step and the stop alert out loud during a trip. */
  voice: boolean;
  /** Saved places and recent searches stay on the device only (plan §13.4). */
  savedPlaces: SavedPlace[];
  recents: RecentTrip[];
  activeTrip?: ActiveTrip;
  set: (patch: Partial<Omit<SettingsState, 'set' | 'savePlace' | 'removePlace' | 'addRecent' | 'reset'>>) => void;
  savePlace: (p: SavedPlace) => void;
  removePlace: (id: string) => void;
  addRecent: (from: Place, to: Place) => void;
  reset: () => void;
}

const DEFAULTS = {
  onboarded: false,
  lang: 'tl' as Lang,
  cityId: 'davao',
  discount: 'none' as DiscountType,
  bigText: false,
  theme: 'system' as ThemePref,
  voice: true,
  savedPlaces: [] as SavedPlace[],
  recents: [] as RecentTrip[],
  activeTrip: undefined as ActiveTrip | undefined,
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      set: (patch) => set(patch),
      savePlace: (p) =>
        set((s) => ({ savedPlaces: [...s.savedPlaces.filter((x) => x.kind !== p.kind), p] })),
      removePlace: (id) => set((s) => ({ savedPlaces: s.savedPlaces.filter((x) => x.id !== id) })),
      addRecent: (from, to) =>
        set((s) => ({
          recents: [
            { from, to, at: Date.now() },
            ...s.recents.filter((r) => !(r.from.label === from.label && r.to.label === to.label)),
          ].slice(0, 5),
        })),
      reset: () => set({ ...DEFAULTS, onboarded: true }),
    }),
    { name: 'biyaheko.settings', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** Text scale for "Malaking text" (seniors) on top of the OS font scale. */
export const useTextScale = () => useSettings((s) => (s.bigText ? 1.25 : 1));

/** The trip being planned or travelled. Not persisted. */
interface TripState {
  from?: Place;
  to?: Place;
  sort: SortBy;
  results: Itinerary[];
  selected?: Itinerary;
  setPlaces: (from: Place, to: Place) => void;
  setSort: (sort: SortBy) => void;
  setResults: (r: Itinerary[]) => void;
  select: (it: Itinerary) => void;
}

export const useTrip = create<TripState>()((set) => ({
  sort: 'fastest',
  results: [],
  setPlaces: (from, to) => set({ from, to }),
  setSort: (sort) => set({ sort }),
  setResults: (results) => set({ results }),
  select: (selected) => set({ selected }),
}));

/** Hand-off from the map location picker (/pick) back to search. Not persisted. */
interface PickState {
  picked?: { which: 'from' | 'to'; place: Place };
  setPicked: (p: { which: 'from' | 'to'; place: Place } | undefined) => void;
}

export const usePick = create<PickState>()((set) => ({
  setPicked: (picked) => set({ picked }),
}));
