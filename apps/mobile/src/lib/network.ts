import { useNetworkState } from 'expo-network';

/** True when we believe the internet is reachable. Unknown counts as online. */
export function useOnline(): boolean {
  const state = useNetworkState();
  if (state.isConnected === false) return false;
  if (state.isInternetReachable === false) return false;
  return true;
}
