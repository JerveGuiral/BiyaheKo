import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Advisory } from '@biyaheko/shared-types';
import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { useOnline } from './network';

const CACHE_KEY = (city: string) => `biyaheko.advisories.${city}`;

interface AdvisoriesResult {
  advisories: Advisory[];
  fetchedAt: string;
  fromCache: boolean;
  /** Online, but the server did not answer (so an empty list means "unknown", not "none"). */
  unreachable: boolean;
}

/**
 * Advisories with graceful degradation: online → fetch and cache; offline → the last
 * known list, shown with its age (plan §6.4).
 */
export function useAdvisories(cityId: string) {
  const online = useOnline();
  return useQuery<AdvisoriesResult>({
    queryKey: ['advisories', cityId, online],
    queryFn: async () => {
      if (online) {
        try {
          const res = await api<{ advisories: Advisory[]; fetchedAt: string }>('/advisories', { query: { city: cityId } });
          await AsyncStorage.setItem(CACHE_KEY(cityId), JSON.stringify(res));
          return { ...res, fromCache: false, unreachable: false };
        } catch {
          /* fall through to cache */
        }
      }
      const unreachable = online;
      const cached = await AsyncStorage.getItem(CACHE_KEY(cityId));
      if (cached) return { ...(JSON.parse(cached) as { advisories: Advisory[]; fetchedAt: string }), fromCache: true, unreachable };
      return { advisories: [], fetchedAt: new Date(0).toISOString(), fromCache: true, unreachable };
    },
    refetchInterval: online ? 5 * 60_000 : false,
  });
}

export function minutesSince(iso: string): number {
  return Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
}
