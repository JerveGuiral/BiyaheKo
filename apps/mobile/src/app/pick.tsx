import { haversineM, type LatLng } from '@biyaheko/router-lite';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteMap } from '@/components/map/RouteMap';
import type { RouteMapHandle } from '@/components/map/types';
import { SPRING } from '@/components/motion';
import { AppText, Button, Icon, IconButton } from '@/components/ui';
import { cityCenter, getRegionPack } from '@/lib/pack';
import { usePick, useSettings } from '@/lib/store';
import { makeStyles, radius, space, useTheme } from '@/lib/theme';

/** Nearest named place within 250 m, so a dropped pin still gets a readable label. */
function nearestName(p: LatLng): { name: string; m: number } | null {
  const pack = getRegionPack();
  let best: { name: string; m: number } | null = null;
  for (const l of pack.landmarks) {
    if (Math.abs(l.lat - p.lat) > 0.003 || Math.abs(l.lng - p.lng) > 0.003) continue;
    const m = haversineM(p, l);
    if (m < 250 && (!best || m < best.m)) best = { name: l.name, m };
  }
  for (const s of pack.stops) {
    if (Math.abs(s.lat - p.lat) > 0.003 || Math.abs(s.lng - p.lng) > 0.003) continue;
    const m = haversineM(p, s);
    if (m < 250 && (!best || m < best.m)) best = { name: s.name, m };
  }
  return best;
}

/**
 * Pick a place by moving the map under a fixed centre pin (the Grab / Google Maps pattern).
 * Useful when the place has no name in the data, e.g. a house in a subdivision.
 */
export default function PickOnMap() {
  const { colors, shadow } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ which?: string; lat?: string; lng?: string }>();
  const which = params.which === 'from' ? 'from' : 'to';
  const cityId = useSettings((s) => s.cityId);
  const setPicked = usePick((s) => s.setPicked);
  const map = useRef<RouteMapHandle>(null);
  const start = useMemo<LatLng>(
    () => (params.lat && params.lng ? { lat: Number(params.lat), lng: Number(params.lng) } : cityCenter(cityId)),
    [params.lat, params.lng, cityId],
  );
  const [center, setCenter] = useState<LatLng>(start);
  // The sheet's real height (it grows with long place names and big text), so nothing hides under it.
  const [sheetH, setSheetH] = useState(220);
  const near = useMemo(() => nearestName(center), [center]);

  // The pin lifts while the map moves and drops when it settles.
  const lift = useSharedValue(0);
  const pinStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -lift.value }] }));
  const onPan = () => {
    lift.value = withTiming(10, { duration: 120 });
  };
  const onSettle = (c: LatLng) => {
    setCenter(c);
    lift.value = withSequence(withTiming(0, { duration: 120 }), withSpring(0, SPRING.pop));
  };

  const toMe = async () => {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return;
    const pos = (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    map.current?.centerOn(p, 17);
    setCenter(p);
  };

  const label = near ? (near.m < 40 ? near.name : `${t('map.pinned')} · ${near.name}`) : t('map.pinned');

  const use = () => {
    setPicked({ which, place: { ...center, label } });
    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <RouteMap
        ref={map}
        initialCenter={start}
        initialZoomKm={1.2}
        onUserPan={onPan}
        onCenterChange={onSettle}
        accessibilityLabel={t('map.pickTitle')}
      />

      {/* Fixed centre pin; its tip marks the exact spot. */}
      <View pointerEvents="none" style={styles.pinWrap}>
        <Animated.View style={[{ alignItems: 'center', marginBottom: 44 }, pinStyle]}>
          <Icon name="map-marker" size={48} color={colors.alert} />
        </Animated.View>
        <View style={styles.pinShadow} />
      </View>

      <View style={[styles.top, { paddingTop: insets.top + space(1) }]}>
        <IconButton icon="arrow-left" label={t('common.back')} onPress={() => router.back()} color={colors.text} bg={colors.surface} />
        <View style={[styles.hint, shadow.sm]}>
          <AppText variant="small" bold>
            {t('map.pickHint')}
          </AppText>
        </View>
      </View>

      <View style={[styles.myLoc, { bottom: sheetH + space(1.5) }]}>
        <IconButton icon="crosshairs-gps" label={t('search.currentLocation')} onPress={toMe} color={colors.primary} bg={colors.surface} size={52} />
      </View>

      <Animated.View
        entering={FadeInDown}
        onLayout={(e) => setSheetH(e.nativeEvent.layout.height)}
        style={[styles.sheet, shadow.lg, { paddingBottom: insets.bottom + space(2) }]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(1.25) }}>
          <Icon name={which === 'from' ? 'circle-slice-8' : 'map-marker'} size={24} color={which === 'from' ? colors.primary : colors.alert} />
          <View style={{ flex: 1 }}>
            <AppText variant="small" color={colors.textMuted}>
              {which === 'from' ? t('search.from') : t('search.to')}
            </AppText>
            <AppText variant="label" numberOfLines={2}>
              {label}
            </AppText>
          </View>
        </View>
        <Button label={t('map.useThis')} kind="accent" icon="check" onPress={use} />
        <AppText variant="small" color={colors.textMuted} center>
          {t('map.attribution')}
        </AppText>
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  pinWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  pinShadow: { position: 'absolute', width: 10, height: 4, borderRadius: 5, backgroundColor: 'rgba(0,0,0,0.25)' },
  top: { position: 'absolute', left: space(2), right: space(2), flexDirection: 'row', alignItems: 'center', gap: space(1) },
  hint: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: space(2), paddingVertical: space(1.25) },
  myLoc: { position: 'absolute', right: space(2) },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: space(2.5),
    gap: space(1.5),
  },
}));
