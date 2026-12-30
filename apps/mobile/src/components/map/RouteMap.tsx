import type { LatLng } from '@biyaheko/router-lite';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { themes, useTheme } from '@/lib/theme';
import { HAS_MAP } from '@/lib/mapSupport';
import { AppText, Icon } from '../ui';
import { SchematicMap } from './SchematicMap';
import type { MapPin, RouteMapHandle, RouteMapProps } from './types';

const toCoord = (p: LatLng) => ({ latitude: p.lat, longitude: p.lng });

function regionAround(c: LatLng, km: number) {
  const d = km / 111;
  return { latitude: c.lat, longitude: c.lng, latitudeDelta: d, longitudeDelta: d };
}

/**
 * Pin drawn as a React view. Android snapshots marker views, so `tracksViewChanges` stays on
 * briefly until the icon font has rendered, then turns off to keep the map smooth.
 */
function Pin({ pin }: { pin: MapPin }) {
  // Pins sit on white discs over the map, so they use the light palette in both themes.
  const { colors } = themes.light;
  const [track, setTrack] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setTrack(false), 800);
    return () => clearTimeout(t);
  }, []);
  const color = pin.color ?? (pin.kind === 'destination' ? colors.alert : colors.primary);
  const big = pin.kind === 'destination' || pin.kind === 'origin';
  return (
    <Marker
      coordinate={toCoord(pin.point)}
      title={pin.title}
      tracksViewChanges={track}
      anchor={pin.kind === 'destination' ? { x: 0.5, y: 1 } : { x: 0.5, y: 0.5 }}
      zIndex={big ? 3 : 2}
    >
      {pin.kind === 'destination' ? (
        <Icon name="map-marker" size={44} color={color} />
      ) : pin.kind === 'origin' ? (
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', borderWidth: 6, borderColor: color }} />
      ) : (
        <View
          style={{
            minWidth: 30,
            height: 30,
            borderRadius: 15,
            paddingHorizontal: 4,
            backgroundColor: '#fff',
            borderWidth: 3,
            borderColor: color,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {pin.label ? (
            <AppText variant="small" bold color={color}>
              {pin.label}
            </AppText>
          ) : pin.icon ? (
            <Icon name={pin.icon} size={16} color={color} />
          ) : null}
        </View>
      )}
    </Marker>
  );
}

/** Dark Google map: roads stay readable, everything else steps back behind the route. */
const DARK_MAP = [
  { elementType: 'geometry', stylers: [{ color: '#1A2434' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#B0BACB' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0D131E' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#33415A' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#4A5C7D' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#18302A' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0B1626' }] },
];

/** Google Maps on Android (Apple Maps on iOS) with the trip drawn on top. */
const GoogleRouteMap = forwardRef<RouteMapHandle, RouteMapProps>(function GoogleRouteMap(
  {
    lines = [],
    pins = [],
    fitPoints,
    fitKey,
    follow,
    onUserPan,
    onCenterChange,
    initialCenter,
    initialZoomKm = 8,
    showsUserLocation = true,
    padding = { top: 40, right: 40, bottom: 40, left: 40 },
    style,
    interactive = true,
    accessibilityLabel,
  },
  ref,
) {
  const { colors, dark } = useTheme();
  const map = useRef<MapView>(null);
  const [ready, setReady] = useState(false);

  const fit = () => {
    if (!fitPoints?.length) return;
    if (fitPoints.length === 1) {
      map.current?.animateCamera({ center: toCoord(fitPoints[0]!), zoom: 16 }, { duration: 500 });
      return;
    }
    map.current?.fitToCoordinates(fitPoints.map(toCoord), { edgePadding: padding, animated: true });
  };

  useImperativeHandle(ref, () => ({
    fit,
    centerOn: (p, zoom = 16) => map.current?.animateCamera({ center: toCoord(p), zoom }, { duration: 500 }),
  }));

  // Fit the trip when the map is ready or the trip changes.
  useEffect(() => {
    if (ready && !follow) fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, fitKey]);

  // Navigation camera: centred on the rider, rotated to their heading, tilted like Google Maps.
  useEffect(() => {
    if (!ready || !follow) return;
    map.current?.animateCamera(
      {
        center: toCoord(follow.position),
        heading: follow.heading ?? undefined,
        pitch: 45,
        zoom: 17,
      },
      { duration: 700 },
    );
  }, [ready, follow?.position.lat, follow?.position.lng, follow?.heading]);

  const center = initialCenter ?? fitPoints?.[0] ?? { lat: 7.0731, lng: 125.6128 };

  return (
    <MapView
      ref={map}
      style={[{ flex: 1 }, style]}
      provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
      initialRegion={regionAround(center, initialZoomKm)}
      onMapReady={() => setReady(true)}
      showsUserLocation={showsUserLocation}
      showsMyLocationButton={false}
      showsCompass={!!follow}
      toolbarEnabled={false}
      showsPointsOfInterests
      loadingEnabled
      loadingBackgroundColor={colors.mapBg}
      userInterfaceStyle={dark ? 'dark' : 'light'}
      // Android ignores userInterfaceStyle, so it gets a dark map style.
      customMapStyle={dark ? DARK_MAP : undefined}
      loadingIndicatorColor={colors.primary}
      mapPadding={padding}
      scrollEnabled={interactive}
      zoomEnabled={interactive}
      rotateEnabled={interactive}
      pitchEnabled={interactive}
      onPanDrag={onUserPan}
      onRegionChangeComplete={(r, details) => {
        if (onCenterChange && (details?.isGesture ?? true)) onCenterChange({ lat: r.latitude, lng: r.longitude });
      }}
      accessibilityLabel={accessibilityLabel}
    >
      {lines.map((l) => (
        <Polyline
          key={`${l.id}-casing`}
          coordinates={l.points.map(toCoord)}
          strokeColor={l.dim ? 'rgba(255,255,255,0.6)' : '#FFFFFF'}
          strokeWidth={(l.width ?? 6) + 4}
          lineCap="round"
          lineJoin="round"
          zIndex={1}
        />
      ))}
      {lines.map((l) => (
        <Polyline
          key={l.id}
          coordinates={l.points.map(toCoord)}
          strokeColor={l.dim ? `${l.color}66` : l.color}
          strokeWidth={l.width ?? 6}
          lineDashPattern={l.dashed ? [2, 10] : undefined}
          lineCap="round"
          lineJoin="round"
          zIndex={l.dim ? 1 : 2}
        />
      ))}
      {pins.map((p) => (
        <Pin key={p.id} pin={p} />
      ))}
    </MapView>
  );
});

export const RouteMap = HAS_MAP ? GoogleRouteMap : SchematicMap;
