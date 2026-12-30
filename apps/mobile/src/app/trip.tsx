import { formatPeso } from '@biyaheko/fare-engine';
import {
  bearingDeg,
  distanceToPathM,
  gpsIntervalMs,
  haversineM,
  legProgress,
  modeName,
  pathLengthM,
  planTrips,
  stepText,
  type Itinerary,
  type LatLng,
  type Leg,
  type LegProgress,
} from '@biyaheko/router-lite';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { LinearGradient } from 'expo-linear-gradient';
import { useKeepAwake } from 'expo-keep-awake';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, Linking, Modal, Pressable, ScrollView, Share, Vibration, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInUp, FadeOut, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteMap } from '@/components/map/RouteMap';
import type { RouteMapHandle } from '@/components/map/types';
import { Celebrate, LiveDot, PressableScale, ProgressBar, Pulse, SPRING } from '@/components/motion';
import { AppText, Button, Icon, IconButton, IconTile, Row, Screen } from '@/components/ui';
import { clockIn, fmtDist, legMinutes } from '@/lib/format';
import { getRegionPack } from '@/lib/pack';
import { speak, stopSpeaking } from '@/lib/speech';
import { useSettings, useTrip } from '@/lib/store';
import { makeStyles, radius, space, useTheme } from '@/lib/theme';
import { tripMapData } from '@/lib/tripMap';

const ARRIVE_M = 50;
/** Heads-up before the real stop alert, on rides long enough to doze off. */
const SOON_M = 1200;
const SOON_MIN_KM = 4;
/** Fixes this imprecise can miss a stop. */
const WEAK_GPS_M = 80;

function legEnd(l: Leg): { point: LatLng; name: string } {
  return l.kind === 'ride' ? { point: l.alight, name: l.alight.name } : l.kind === 'tricycle' ? { point: l.to, name: l.toZoneName } : { point: l.to, name: l.to.label };
}

/**
 * Turn-by-turn trip mode (F8), Google-Maps style: the map follows you, tilted toward your heading;
 * the current leg is bold and the rest dimmed. It moves to the next step by itself when you reach
 * each stop, warns before your stop (vibration + banner, works on a noisy jeep), notices when you
 * leave the route and offers a new route from where you are. Each step and the alert are also
 * spoken, the screen stays on, and the trip is saved so it can be resumed. Foreground GPS only,
 * sampled more often only near the stop or while walking (battery rule): with the screen off or
 * another app open there is no alert, and the card says so.
 */
export default function Trip() {
  const { colors, gradients, shadow, modeStyle } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { lang, discount, voice, activeTrip, set: setSettings } = useSettings();
  const { selected, to: plannedTo, sort, select } = useTrip();
  const params = useLocalSearchParams<{ resume?: string }>();
  // Resumed from Home, or the app was restarted by the system in the middle of a trip.
  const [resumed] = useState(() => (params.resume === '1' || !selected ? activeTrip : undefined));
  const to = resumed ? resumed.to : plannedTo;
  useKeepAwake();
  const pack = getRegionPack();
  const map = useRef<RouteMapHandle>(null);

  const [it, setIt] = useState<Itinerary | undefined>(resumed?.itinerary ?? selected);
  const [legIndex, setLegIndex] = useState(resumed?.legIndex ?? 0);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [position, setPosition] = useState<LatLng | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [gpsDenied, setGpsDenied] = useState(false);
  const [following, setFollowing] = useState(true);
  const [alertOn, setAlertOn] = useState(true);
  const [finished, setFinished] = useState(false);
  const [offCount, setOffCount] = useState(0);
  const [reroute, setReroute] = useState<'idle' | 'busy' | 'none' | 'done'>('idle');
  const alerted = useRef<Set<string>>(new Set());
  // Overlay sizes, measured: the map keeps the route clear of them and the buttons sit just above the card.
  const [bannerH, setBannerH] = useState(150);
  const [cardH, setCardH] = useState(260);
  const lastFix = useRef<LatLng | null>(null);

  const mapData = useMemo(() => (it ? tripMapData(pack, it, legIndex) : null), [pack, it, legIndex]);
  const leg = it?.legs[legIndex];
  const legPathPts = mapData?.paths[legIndex] ?? [];
  const progress: LegProgress | null = leg && position ? legProgress(leg, position) : null;

  // How far off the drawn route you are. Routes without a mapped shape are drawn stop-to-stop,
  // so they get a wider margin; walks are straight lines, so the margin grows with their length.
  const offRouteLimit = useMemo(() => {
    if (!leg) return 200;
    if (leg.kind === 'walk') return Math.max(150, leg.meters * 0.4);
    if (leg.kind === 'tricycle') return Math.max(250, leg.km * 400);
    return pack.routes.find((r) => r.id === leg.routeId)?.shape ? 200 : 400;
  }, [leg, pack]);
  const offRoute = offCount >= 2 && reroute !== 'busy';

  const interval = leg?.kind === 'walk' ? 3_000 : Math.min(10_000, gpsIntervalMs(progress?.distanceToEndM ?? 5000));

  useEffect(() => {
    if (finished) return;
    let sub: Location.LocationSubscription | undefined;
    let cancelled = false;
    (async () => {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        setGpsDenied(true);
        return;
      }
      const s = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: interval, distanceInterval: 5 },
        (loc) => {
          const p = { lat: loc.coords.latitude, lng: loc.coords.longitude };
          // GPS heading is only meaningful while moving; otherwise derive it from the last fix.
          const prev = lastFix.current;
          if (loc.coords.heading != null && loc.coords.heading >= 0 && (loc.coords.speed ?? 0) > 1) setHeading(loc.coords.heading);
          else if (prev && haversineM(prev, p) > 8) setHeading(bearingDeg(prev, p));
          lastFix.current = p;
          setAccuracy(loc.coords.accuracy);
          setPosition(p);
        },
      );
      if (cancelled) s.remove();
      else sub = s;
    })();
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [interval, finished]);

  // Off-route check on every fix; two fixes in a row avoid false alarms from GPS jumps.
  useEffect(() => {
    if (!position || legPathPts.length < 2) return;
    const off = distanceToPathM(position, legPathPts) > offRouteLimit;
    setOffCount((c) => (off ? c + 1 : 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position]);

  // Stop alert, once per leg.
  useEffect(() => {
    if (!progress || !alertOn || !leg || leg.kind === 'walk' || !it) return;
    const key = `${it.id}:${legIndex}`;
    if (progress.alert && !alerted.current.has(key)) {
      alerted.current.add(key);
      Vibration.vibrate([0, 600, 300, 600, 300, 600]);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      if (voice) speak(t('trip.near'), lang);
    } else if (!progress.alert && leg.kind === 'ride' && leg.km >= SOON_MIN_KM && progress.distanceToEndM < SOON_M && !alerted.current.has(`${key}:soon`)) {
      alerted.current.add(`${key}:soon`);
      Vibration.vibrate(300);
      if (voice) speak(t('go.soon', { place: leg.alight.name }), lang);
    }
  }, [progress, alertOn, leg, legIndex, it, voice, lang, t]);

  // Say each step once when it starts.
  useEffect(() => {
    if (!it || finished || !voice) return;
    const l = it.legs[legIndex];
    if (!l) return;
    const s = stepText(l, lang);
    speak(s.title, lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [it?.id, legIndex, finished]);
  useEffect(() => stopSpeaking, []);

  // Remember where we are, so a call, a crash or a full memory does not lose the trip.
  useEffect(() => {
    setSettings({ activeTrip: it && !finished ? { itinerary: it, to, legIndex, at: Date.now() } : undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [it?.id, legIndex, finished]);

  // Reaching the end of a leg moves on by itself; reaching the end of the last leg ends the trip.
  useEffect(() => {
    if (!position || !leg || !it) return;
    if (haversineM(position, legEnd(leg).point) <= ARRIVE_M) next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position]);

  if (!it || !mapData || !leg) return <Redirect href="/" />;

  function next() {
    if (!it) return;
    setOffCount(0);
    if (legIndex + 1 >= it.legs.length) {
      setFinished(true);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setLegIndex((i) => i + 1);
    }
  }

  function doReroute() {
    if (!position || !to) return;
    setReroute('busy');
    // Let the spinner paint before the (synchronous) planner runs.
    setTimeout(() => {
      const found = planTrips(pack, { ...position, label: t('search.currentLocation') }, to, { sort, discount, limit: 1 })[0];
      if (found) {
        setIt(found);
        select(found);
        setLegIndex(0);
        setOffCount(0);
        setFollowing(true);
        setReroute('done');
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setTimeout(() => setReroute('idle'), 3000);
      } else setReroute('none');
    }, 50);
  }

  const endTrip = () =>
    Alert.alert(t('trip.finish'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('trip.finish'),
        style: 'destructive',
        onPress: () => {
          setSettings({ activeTrip: undefined });
          router.dismissAll();
        },
      },
    ]);

  const emergency = () =>
    Alert.alert(t('trip.emergency'), t('trip.emergencyConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: '911', style: 'destructive', onPress: () => void Linking.openURL('tel:911') },
    ]);

  // ETA: what is left of this leg (by distance) plus every later leg.
  const legLen = Math.max(1, pathLengthM(legPathPts));
  const leftHere = progress ? Math.min(1, progress.distanceToEndM / legLen) : 1;
  const minutesLeft = Math.round(legMinutes(leg) * leftHere + it.legs.slice(legIndex + 1).reduce((s, l) => s + legMinutes(l), 0));

  const shareTrip = () => {
    const last = legEnd(it.legs[it.legs.length - 1]!);
    const ride = it.legs.flatMap((l) => (l.kind === 'ride' ? [l.signboard] : l.kind === 'tricycle' ? [t('steps.tricycle')] : [])).join(' → ');
    const text = t('go.shareText', { place: to?.label ?? last.name, ride: ride || t('steps.walk'), time: clockIn(minutesLeft) });
    // The position is added only here, when the rider chooses to share it.
    const where = position ? `\n${t('go.shareWhere')}: https://maps.google.com/?q=${position.lat.toFixed(5)},${position.lng.toFixed(5)}` : '';
    void Share.share({ message: text + where });
  };

  if (finished) {
    const dest = legEnd(it.legs[it.legs.length - 1]!).name;
    return (
      <Screen top>
        <View style={{ alignItems: 'center', gap: space(2), paddingTop: space(6) }}>
          <View style={styles.burst}>
            <Celebrate />
          </View>
          <Animated.View entering={ZoomIn.springify().damping(SPRING.pop.damping).stiffness(SPRING.pop.stiffness).mass(SPRING.pop.mass)}>
            <LinearGradient colors={gradients.success} style={[styles.doneDisc, shadow.lg]}>
              <Icon name="flag-checkered" size={64} color="#fff" />
            </LinearGradient>
          </Animated.View>
          <Animated.View entering={FadeInUp.duration(240).delay(80)} style={{ gap: space(1), alignItems: 'center' }}>
            <AppText variant="huge" center accessibilityRole="header">
              {t('trip.arrived')}
            </AppText>
            <AppText variant="label" center color={colors.textMuted}>
              {t('nav.arrivedAt', { place: dest })}
            </AppText>
            <AppText variant="title" center color={colors.textMuted} style={{ marginTop: space(1) }}>
              {t('trip.rateQ')}
            </AppText>
          </Animated.View>
        </View>
        <Animated.View entering={FadeInUp.duration(240).delay(140)} style={{ gap: space(1.5), marginTop: space(2) }}>
          <Button icon="thumb-up-outline" label={t('trip.yes')} onPress={() => router.dismissAll()} />
          <Button
            icon="thumb-down-outline"
            label={t('trip.no')}
            kind="secondary"
            onPress={() => {
              router.dismissAll();
              router.push({ pathname: '/live', params: { suggest: '1' } });
            }}
          />
        </Animated.View>
      </Screen>
    );
  }

  const m = modeStyle[leg.kind === 'ride' ? leg.mode : leg.kind === 'tricycle' ? 'tricycle' : 'walk'];
  const end = legEnd(leg);
  const text = stepText(leg, lang);
  const near = !!progress?.alert && leg.kind !== 'walk';
  const instruction =
    leg.kind === 'walk' ? t('nav.walkTo', { place: end.name }) : leg.kind === 'tricycle' ? t('nav.trikeTo', { place: end.name }) : t('nav.rideTo', { place: end.name });

  const eta = clockIn(minutesLeft);
  const weakGps = !!position && accuracy !== null && accuracy > WEAK_GPS_M;

  // Room beyond the banner and the card, so neither end of the route touches them.
  const topH = insets.top + space(1) + bannerH + 28;
  const bottomH = cardH + 24;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <RouteMap
        ref={map}
        lines={mapData.lines}
        pins={mapData.pins}
        fitPoints={mapData.fitPoints}
        fitKey={it.id}
        follow={following && position ? { position, heading } : null}
        onUserPan={() => setFollowing(false)}
        padding={{ top: topH, right: 24, bottom: bottomH, left: 24 }}
        accessibilityLabel={t('map.mapOf')}
      />

      {/* Instruction banner: what to do now, readable at arm's length. */}
      <Animated.View
        key={`${it.id}-${legIndex}`}
        entering={FadeInDown.duration(280)}
        onLayout={(e) => setBannerH(e.nativeEvent.layout.height)}
        style={[styles.banner, shadow.lg, { top: insets.top + space(1), backgroundColor: m.solid }]}>
        <Row gap={space(1.5)} style={{ alignItems: 'flex-start' }}>
          <View style={styles.bannerIcon}>
            <Icon name={m.icon} size={30} color={m.solid} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="big" bold color="#fff" numberOfLines={2}>
              {instruction}
            </AppText>
            {leg.kind === 'ride' ? (
              <AppText variant="label" color="#fff" numberOfLines={2}>
                {modeName(leg.mode, lang)} “{leg.signboard}”
              </AppText>
            ) : (
              <AppText variant="small" color="#fff" numberOfLines={2}>
                {text.title}
              </AppText>
            )}
          </View>
          <IconButton icon="close" label={t('trip.finish')} onPress={endTrip} color="#fff" bg="rgba(0,0,0,0.22)" />
        </Row>
        {text.detail ? (
          <View style={styles.say}>
            <Icon name="account-voice" size={18} color={colors.onAccent} />
            <AppText variant="label" color={colors.onAccent} style={{ flex: 1 }} numberOfLines={3}>
              {text.detail}
            </AppText>
          </View>
        ) : null}
      </Animated.View>

      {/* Floating map controls, right side above the card. */}
      <View style={[styles.fabs, { bottom: bottomH + space(1.5) }]}>
        {!following && (
          <Animated.View entering={ZoomIn} exiting={FadeOut}>
            <IconButton icon="map-search-outline" label={t('map.overview')} onPress={() => map.current?.fit()} color={colors.text} bg={colors.surface} size={52} />
          </Animated.View>
        )}
        {(!following || !position) && (
          <Animated.View entering={ZoomIn} exiting={FadeOut}>
            <Button size="md" kind="primary" icon="navigation-variant" label={t('map.recenter')} onPress={() => setFollowing(true)} />
          </Animated.View>
        )}
      </View>

      {/* Bottom card */}
      <View onLayout={(e) => setCardH(e.nativeEvent.layout.height)} style={[styles.card, shadow.lg, { paddingBottom: insets.bottom + space(1.5) }]}>
        {near && (
          <Animated.View entering={ZoomIn.springify().damping(SPRING.pop.damping).stiffness(SPRING.pop.stiffness).mass(SPRING.pop.mass)} exiting={FadeOut} accessibilityRole="alert" accessibilityLiveRegion="assertive">
            <Pulse min={0.98} max={1.03} duration={550}>
              <LinearGradient colors={gradients.alert} style={styles.alert}>
                <Icon name="bell-ring" size={28} color="#fff" />
                <AppText variant="label" bold color="#fff" style={{ flex: 1 }}>
                  {t('trip.near')}
                </AppText>
              </LinearGradient>
            </Pulse>
          </Animated.View>
        )}

        {offRoute && !near && (
          <Animated.View entering={FadeIn} exiting={FadeOut} style={styles.offRoute} accessibilityLiveRegion="polite">
            <Icon name="map-marker-alert-outline" size={24} color={colors.warnText} />
            <AppText variant="label" color={colors.warnText} style={{ flex: 1 }}>
              {t('nav.offRoute')}
            </AppText>
            <Button size="md" kind="primary" icon="routes" label={t('nav.reroute')} onPress={doReroute} disabled={!to} />
          </Animated.View>
        )}
        {reroute === 'busy' && (
          <Row style={styles.offRoute}>
            <ActivityIndicator color={colors.primary} />
            <AppText variant="label">{t('nav.rerouting')}</AppText>
          </Row>
        )}
        {reroute === 'done' && (
          <Animated.View entering={FadeIn} exiting={FadeOut} style={[styles.offRoute, { backgroundColor: colors.successSoft }]}>
            <Icon name="check-circle" size={22} color={colors.success} />
            <AppText variant="label" color={colors.success}>
              {t('nav.rerouted')}
            </AppText>
          </Animated.View>
        )}
        {reroute === 'none' && (
          <Animated.View entering={FadeIn} style={styles.offRoute}>
            <AppText variant="small" color={colors.warnText} style={{ flex: 1 }}>
              {t('nav.noReroute')}
            </AppText>
            <IconButton icon="close" label={t('common.done')} onPress={() => setReroute('idle')} color={colors.text} bg="transparent" size={40} />
          </Animated.View>
        )}

        <Row gap={space(1.5)}>
          <IconTile name={leg.kind === 'walk' ? 'flag-outline' : 'map-marker-down'} color={m.color} bg={m.soft} size={48} />
          <View style={{ flex: 1 }}>
            <AppText variant="small" color={colors.textMuted}>
              {leg.kind === 'walk' ? t('nav.left', { dist: progress ? fmtDist(progress.distanceToEndM) : '…' }) : t('trip.getOffAt')}
            </AppText>
            <AppText variant="title" numberOfLines={2} accessibilityRole="header">
              {end.name}
            </AppText>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <AppText variant="title" color={colors.success}>
              {eta}
            </AppText>
            <AppText variant="small" color={colors.textMuted}>
              {minutesLeft} {t('common.min')}
            </AppText>
          </View>
        </Row>

        <Row gap={space(1)} style={{ flexWrap: 'wrap' }}>
          <View style={styles.stat}>
            {position ? <LiveDot color={colors.success} size={8} /> : gpsDenied ? <Icon name="crosshairs-off" size={16} color={colors.textMuted} /> : <ActivityIndicator size="small" color={colors.textMuted} />}
            <AppText variant="small" bold>
              {position ? t('nav.stepOf', { n: legIndex + 1, total: it.legs.length }) : gpsDenied ? t('go.gpsOff') : t('nav.gpsSearching')}
            </AppText>
          </View>
          {progress && leg.kind !== 'walk' && <Stat icon="map-marker-distance" text={fmtDist(progress.distanceToEndM)} />}
          {progress && progress.stopsRemaining !== null && (
            <Stat icon="bus-stop" text={t(progress.stopsRemaining === 1 ? 'trip.stopsLeftOne' : 'trip.stopsLeftMany', { n: progress.stopsRemaining })} />
          )}
          {leg.kind !== 'walk' && <Stat icon="cash" text={formatPeso(leg.fare.amount)} />}
        </Row>
        <ProgressBar value={(legIndex + (1 - leftHere)) / it.legs.length} color={m.color} track={colors.surfaceAlt} />

        <AppText variant="small" color={weakGps ? colors.warnText : colors.textMuted}>
          {gpsDenied ? t('trip.noGps') : weakGps ? t('go.gpsWeak') : t('go.keepOpen')}
        </AppText>

        <Row gap={space(1)}>
          <Button size="md" kind="secondary" label={t('trip.nextStep')} iconRight="arrow-right" onPress={next} style={{ flex: 1 }} />
          <IconButton
            icon={alertOn ? 'bell-ring-outline' : 'bell-off-outline'}
            label={alertOn ? t('trip.alertOn') : t('trip.alertOff')}
            onPress={() => setAlertOn((v) => !v)}
            color={alertOn ? colors.primary : colors.textMuted}
            bg={alertOn ? colors.primarySoft : colors.surfaceAlt}
            size={52}
          />
          <IconButton icon="phone-alert" label={t('trip.emergency')} onPress={emergency} color={colors.alert} bg={colors.alertSoft} size={52} />
        </Row>
        <Row gap={space(1)} style={{ alignItems: 'stretch' }}>
          <Tool icon="format-list-numbered" label={t('nav.steps')} onPress={() => setStepsOpen(true)} />
          <Tool icon="share-variant" label={t('go.share')} onPress={shareTrip} />
          <Tool
            icon={voice ? 'volume-high' : 'volume-off'}
            label={voice ? t('go.voiceOn') : t('go.voiceOff')}
            onPress={() => {
              if (voice) stopSpeaking();
              setSettings({ voice: !voice });
            }}
          />
        </Row>
      </View>

      <Modal visible={stepsOpen} transparent animationType="slide" onRequestClose={() => setStepsOpen(false)} statusBarTranslucent>
        <Pressable style={styles.scrim} accessibilityLabel={t('common.done')} onPress={() => setStepsOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + space(2) }]}>
          <Row style={{ justifyContent: 'space-between' }}>
            <AppText variant="title" accessibilityRole="header">
              {t('nav.steps')}
            </AppText>
            <IconButton icon="close" label={t('common.done')} onPress={() => setStepsOpen(false)} color={colors.text} bg={colors.surfaceAlt} />
          </Row>
          <ScrollView contentContainerStyle={{ gap: space(1) }}>
            {it.legs.map((l, i) => {
              const state = i < legIndex ? 'done' : i === legIndex ? 'now' : 'next';
              const look = modeStyle[l.kind === 'ride' ? l.mode : l.kind];
              const s = stepText(l, lang);
              const status = state === 'done' ? t('go.doneStep') : state === 'now' ? t('go.now') : t('go.nextUp');
              return (
                <PressableScale
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={`${status}. ${s.title}`}
                  accessibilityHint={t('go.jump')}
                  accessibilityState={{ selected: state === 'now' }}
                  haptics="select"
                  scaleTo={0.985}
                  onPress={() => {
                    setLegIndex(i);
                    setOffCount(0);
                    setStepsOpen(false);
                  }}
                  style={[styles.stepRow, state === 'now' && { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}
                >
                  <IconTile name={state === 'done' ? 'check' : look.icon} size={40} color={state === 'done' ? colors.success : look.color} bg={state === 'done' ? colors.successSoft : look.soft} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="small" bold color={state === 'now' ? colors.primaryDark : colors.textMuted}>
                      {status}
                    </AppText>
                    <AppText color={state === 'done' ? colors.textMuted : colors.text}>{s.title}</AppText>
                  </View>
                </PressableScale>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

/** Icon over label, so long words fit at every text size, for the secondary actions under the main row. */
function Tool({ icon, label, onPress }: { icon: Parameters<typeof Icon>[0]['name']; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} haptics="select" onPress={onPress} style={styles.tool}>
      <Icon name={icon} size={20} color={colors.primary} />
      <AppText variant="small" bold center color={colors.primary} numberOfLines={3} style={{ flexShrink: 1 }}>
        {label}
      </AppText>
    </PressableScale>
  );
}

function Stat({ icon, text }: { icon: Parameters<typeof Icon>[0]['name']; text: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.stat}>
      <Icon name={icon} size={16} color={colors.primary} />
      <AppText variant="small" bold>
        {text}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  banner: { position: 'absolute', left: space(1.5), right: space(1.5), borderRadius: radius.xl, padding: space(1.75), gap: space(1.25) },
  bannerIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  say: { flexDirection: 'row', gap: space(1), alignItems: 'center', backgroundColor: colors.accent, borderRadius: radius.md, paddingHorizontal: space(1.25), paddingVertical: space(1) },
  fabs: { position: 'absolute', right: space(1.5), alignItems: 'flex-end', gap: space(1) },
  card: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: space(2),
    paddingTop: space(2),
    gap: space(1.5),
  },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  alert: { flexDirection: 'row', alignItems: 'center', gap: space(1.25), borderRadius: radius.lg, padding: space(1.75) },
  offRoute: { flexDirection: 'row', alignItems: 'center', gap: space(1), backgroundColor: colors.warnBg, borderRadius: radius.lg, padding: space(1.25) },
  tool: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 56, paddingVertical: 6, paddingHorizontal: 4, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  scrim: { flex: 1, backgroundColor: colors.overlay },
  sheet: { maxHeight: '75%', backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space(2), gap: space(1.5) },
  stepRow: { flexDirection: 'row', gap: space(1.5), alignItems: 'center', padding: space(1.25), borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, minHeight: 64 },
  burst: { position: 'absolute', top: space(6), width: 132, height: 132 },
  doneDisc: { width: 132, height: 132, borderRadius: 66, alignItems: 'center', justifyContent: 'center' },
}));
