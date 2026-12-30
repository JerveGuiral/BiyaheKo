import type { Itinerary } from '@biyaheko/router-lite';
import type { WaitEstimate } from '@biyaheko/shared-types';
import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { useOnline } from './network';

/**
 * Live wait for the first ride of an itinerary (F11). Polled every 30 s only while the
 * screen is open and online (plan §7.5: polling, not sockets, to save battery and data).
 */
export function useFirstRideWait(cityId: string, it: Itinerary | undefined) {
  const online = useOnline();
  const ride = it?.legs.find((l) => l.kind === 'ride');
  return useQuery<WaitEstimate | null>({
    queryKey: ['wait', cityId, ride?.kind === 'ride' ? `${ride.routeId}:${ride.board.id}:${ride.direction}` : 'none'],
    enabled: online && ride?.kind === 'ride',
    queryFn: async () => {
      if (ride?.kind !== 'ride') return null;
      try {
        return await api<WaitEstimate>(`/routes/${ride.routeId}/wait`, {
          query: { city: cityId, lat: ride.board.lat, lng: ride.board.lng, direction: ride.direction },
          timeoutMs: 8_000,
        });
      } catch {
        return null; // live info is optional; never block routing on it
      }
    },
    refetchInterval: 30_000,
  });
}
