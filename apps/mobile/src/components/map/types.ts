import type { LatLng } from '@biyaheko/router-lite';
import type { StyleProp, ViewStyle } from 'react-native';
import type { IconName } from '@/lib/theme';

export interface MapLine {
  id: string;
  points: LatLng[];
  color: string;
  width?: number;
  /** Walking and estimated legs are dashed, rides are solid. */
  dashed?: boolean;
  /** Legs already travelled or not current are drawn lighter. */
  dim?: boolean;
}

export interface MapPin {
  id: string;
  point: LatLng;
  kind: 'origin' | 'destination' | 'stop' | 'transfer';
  color?: string;
  icon?: IconName;
  /** Accessible name and callout title. */
  title?: string;
  /** Step number shown inside the pin. */
  label?: string;
}

export interface RouteMapProps {
  lines?: MapLine[];
  pins?: MapPin[];
  /** Points the camera should fit when the map opens or `fitKey` changes. */
  fitPoints?: LatLng[];
  fitKey?: string;
  /** Navigation mode: keep the camera on this position, rotated to `heading`. */
  follow?: { position: LatLng; heading?: number | null } | null;
  /** Called when the user drags the map (navigation stops following, like Google Maps). */
  onUserPan?: () => void;
  /** Called with the map centre after the user moves the map (location picker). */
  onCenterChange?: (center: LatLng) => void;
  initialCenter?: LatLng;
  initialZoomKm?: number;
  showsUserLocation?: boolean;
  /** Space taken by overlays, so the camera centres the route in the visible part. */
  padding?: { top: number; right: number; bottom: number; left: number };
  style?: StyleProp<ViewStyle>;
  interactive?: boolean;
  accessibilityLabel?: string;
}

export interface RouteMapHandle {
  fit: () => void;
  centerOn: (p: LatLng, zoom?: number) => void;
}
