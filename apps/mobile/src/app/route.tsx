import { formatPeso } from '@biyaheko/fare-engine';
import { modeName, stepText, type Leg } from '@biyaheko/router-lite';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { transfersLabel } from '@/components/ItineraryCard';
import { RouteMap } from '@/components/map/RouteMap';
import { JourneyBar } from '@/components/JourneyBar';
import { skyPhase } from '@/components/SkyScene';
import { Appear, DrawRail, PressableScale } from '@/components/motion';
import { EvidenceBadge, EvidenceNote, routeTrustKey, useDateLabel } from '@/components/trust';
import { AppText, Banner, BaryaBox, Button, Icon, IconButton, Row, Screen } from '@/components/ui';
import { clockIn, fmtDist, isNight } from '@/lib/format';
import { getRegionPack } from '@/lib/pack';
import { useSettings, useTrip } from '@/lib/store';
import { tripMapData } from '@/lib/tripMap';
import { makeStyles, radius, space, useTheme } from '@/lib/theme';

function legMode(l: Leg) {
  return l.kind === 'ride' ? l.mode : l.kind;
}

/**
 * Route details + barya prep (plan §10.3). Steps read as a timeline in the order you travel.
 * Fare sources are one tap away (progressive disclosure) instead of cluttering every step.
 */
export default function RouteDetails() {
  const { colors, sky, shadow, modeStyle } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const { lang, discount } = useSettings();
  const { selected: it, from, to } = useTrip();
  const date = useDateLabel();
  const [openStops, setOpenStops] = useState<number>();
  const [showSources, setShowSources] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const mapData = useMemo(() => (it ? tripMapData(getRegionPack(), it) : null), [it]);
  if (!it || !mapData) return <Redirect href="/results" />;

  const paidLegs = it.legs.filter((l): l is Exclude<Leg, { kind: 'walk' }> => l.kind !== 'walk');
  const share = () =>
    Share.share({
      message:
        t('route.shareText', { from: from?.label, to: to?.label, min: it.totalMinutes, fare: formatPeso(it.totalFare) }) +
        '\n' +
        it.legs.map((l, i) => `${i + 1}. ${stepText(l, lang).title}`).join('\n'),
    });

  return (
    <Screen
      footer={
        <Row gap={space(1.5)}>
          <IconButton icon="share-variant" label={t('route.share')} onPress={share} bg={colors.primarySoft} size={56} />
          <Button label={t('route.start')} kind="accent" icon="navigation-variant" onPress={() => router.push('/trip')} style={{ flex: 1 }} />
        </Row>
      }
    >
      <Appear>
        <LinearGradient colors={sky[skyPhase()].stops} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, shadow.lg]}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <View>
              <AppText variant="small" color={colors.textMuted}>
                {t('route.total')}
              </AppText>
              <Row gap={4} style={{ alignItems: 'flex-end' }}>
                <AppText variant="display">
                  {it.totalMinutes}
                </AppText>
                <AppText variant="label" style={{ marginBottom: 6 }}>
                  {t('common.min')}
                </AppText>
              </Row>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <AppText variant="small" color={colors.textMuted}>
                {t('route.fare')}
              </AppText>
              <AppText variant="huge" color={colors.primary}>
                {formatPeso(it.totalFare)}
              </AppText>
            </View>
          </Row>
          <Row gap={space(1)} style={{ flexWrap: 'wrap' }}>
            <View style={styles.heroPill}>
              <Icon name="flag-checkered" size={14} />
              <AppText variant="small" bold>
                {t('plan.arrive', { time: clockIn(it.totalMinutes) })}
              </AppText>
            </View>
            {it.walkMeters > 30 && (
              <View style={styles.heroPill}>
                <Icon name="walk" size={14} />
                <AppText variant="small" bold>
                  {t('plan.walk', { dist: fmtDist(it.walkMeters) })}
                </AppText>
              </View>
            )}
            <View style={styles.heroPill}>
              <Icon name="swap-horizontal" size={14} />
              <AppText variant="small" bold>
                {transfersLabel(t, it.transfers)}
              </AppText>
            </View>
            {discount !== 'none' && it.totalFare < it.regularFare && (
              <View style={styles.heroPill}>
                <Icon name="ticket-percent-outline" size={14} />
                <AppText variant="small" bold>
                  {t('route.discountNote', { type: t(`me.${discount}`) })}
                </AppText>
              </View>
            )}
          </Row>
          <JourneyBar legs={it.legs} />
        </LinearGradient>
      </Appear>

      {/* Route map: a still preview in the page (no scroll conflicts); tap to open the full map. */}
      <Appear index={1}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`${t('map.mapOf')}. ${t('map.expand')}`}
          onPress={() => setMapOpen(true)}
          scaleTo={0.985}
          style={[styles.mapCard, shadow.md]}
        >
          <View pointerEvents="none" style={{ flex: 1 }}>
            <RouteMap lines={mapData.lines} pins={mapData.pins} fitPoints={mapData.fitPoints} fitKey={it.id} interactive={false} showsUserLocation={false} padding={{ top: 36, right: 36, bottom: 36, left: 36 }} />
          </View>
          <View style={styles.mapExpand}>
            <Icon name="arrow-expand" size={16} color={colors.primary} />
            <AppText variant="small" bold color={colors.primary}>
              {t('map.expand')}
            </AppText>
          </View>
        </PressableScale>
      </Appear>

      <AppText variant="title" accessibilityRole="header">
        {t('route.steps')}
      </AppText>

      <View>
        {it.legs.map((leg, i) => {
          const text = stepText(leg, lang);
          const m = modeStyle[legMode(leg)];
          const lastStep = i === it.legs.length - 1;
          return (
            <Appear key={i} index={i}>
              <View style={styles.step}>
                {/* Timeline rail */}
                <View style={{ alignItems: 'center', width: 40 }}>
                  <View style={[styles.node, { backgroundColor: m.soft, borderColor: m.color }]}>
                    <Icon name={m.icon} size={20} color={m.color} />
                  </View>
                  {!lastStep && <DrawRail index={i} color={leg.kind === 'walk' ? colors.borderStrong : m.color} dashed={leg.kind === 'walk'} />}
                </View>
                <View style={[styles.stepBody, lastStep && { paddingBottom: 0 }]}>
                  <AppText variant="label">{text.title}</AppText>
                  {text.detail && (
                    <View style={styles.say}>
                      <Icon name="account-voice" size={18} color={colors.primaryDark} />
                      <AppText color={colors.primaryDark} style={{ flex: 1 }}>
                        {text.detail}
                      </AppText>
                    </View>
                  )}
                  {leg.kind === 'ride' && (
                    <Row gap={space(1.5)} style={{ flexWrap: 'wrap' }}>
                      <Meta icon="cash" text={formatPeso(leg.fare.amount)} strong />
                      <Meta icon="map-marker-distance" text={`${leg.km.toFixed(1)} km`} />
                      <Meta icon="clock-outline" text={`~${Math.round(leg.rideMinutes)} ${t('common.min')}`} />
                      <Meta icon="timer-sand" text={t('plan.wait', { n: Math.round(leg.waitMinutes * 2) })} />
                      {leg.operator ? <Meta icon={m.icon} text={leg.operator} /> : <Meta icon={m.icon} text={modeName(leg.mode, lang)} />}
                    </Row>
                  )}
                  {leg.kind !== 'walk' && <EvidenceBadge of={leg.fare} />}
                  {leg.kind === 'ride' && leg.airconFare && (
                    <Meta icon="snowflake" text={t('trust.aircon', { fare: formatPeso(leg.airconFare.amount), op: t(`trust.${leg.airconFare.evidence ?? 'estimate'}`) })} />
                  )}
                  {leg.kind === 'ride' && leg.intermediateStops.length > 0 && (
                    <View>
                      <PressableScale
                        accessibilityRole="button"
                        accessibilityState={{ expanded: openStops === i }}
                        haptics="select"
                        onPress={() => setOpenStops(openStops === i ? undefined : i)}
                        style={styles.stopsBtn}
                      >
                        <AppText variant="small" bold color={colors.primary}>
                          {leg.intermediateStops.length === 1 ? t('plan.stopsOne') : t('plan.stops', { n: leg.intermediateStops.length })}
                        </AppText>
                        <Icon name={openStops === i ? 'chevron-up' : 'chevron-down'} size={20} color={colors.primary} />
                      </PressableScale>
                      {openStops === i && (
                        <Animated.View entering={FadeIn.duration(150)} style={{ gap: 6 }}>
                          {leg.intermediateStops.map((s) => (
                            <Row key={s.id} gap={8}>
                              <View style={[styles.stopDot, { borderColor: m.color }]} />
                              <AppText variant="small" color={colors.textMuted} style={{ flex: 1 }}>
                                {s.area && s.area !== s.name ? `${s.name} · ${s.area}` : s.name}
                              </AppText>
                            </Row>
                          ))}
                        </Animated.View>
                      )}
                    </View>
                  )}
                  {leg.kind === 'tricycle' && (
                    <Row gap={space(1.5)}>
                      <Meta icon="cash" text={formatPeso(leg.fare.amount)} strong />
                    </Row>
                  )}
                  {leg.kind === 'walk' && (
                    <Meta icon="clock-outline" text={`~${Math.max(1, Math.round(leg.minutes))} ${t('common.min')}`} />
                  )}
                  {showSources && leg.kind !== 'walk' && (
                    <Animated.View entering={FadeIn} exiting={FadeOut} style={styles.source}>
                      <EvidenceNote of={leg.fare} source={leg.fare.source} />
                      {leg.kind === 'ride' && (
                        <AppText variant="small" color={colors.textMuted}>
                          {leg.verifiedAt ? t('route.verified', { date: date(leg.verifiedAt.slice(0, 10)) }) : t(routeTrustKey(leg.source))}
                        </AppText>
                      )}
                    </Animated.View>
                  )}
                </View>
              </View>
            </Appear>
          );
        })}
      </View>

      <Animated.View layout={LinearTransition} style={{ gap: space(2) }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityState={{ expanded: showSources }}
          onPress={() => setShowSources((v) => !v)}
          haptics="select"
          style={styles.disclosure}
        >
          <Icon name="file-document-outline" size={20} color={colors.primary} />
          <AppText variant="label" color={colors.primary} style={{ flex: 1 }}>
            {showSources ? t('route.sourceHide') : t('route.sourceShow')}
          </AppText>
          <Icon name={showSources ? 'chevron-up' : 'chevron-down'} size={22} color={colors.primary} />
        </PressableScale>

        <BaryaBox
          rows={paidLegs.map((l) => ({
            label: l.kind === 'ride' ? l.signboard : t('steps.tricycle'),
            icon: modeStyle[l.kind === 'ride' ? l.mode : 'tricycle'].icon,
            amount: l.fare.amount,
          }))}
        />

        {isNight() && <Banner tone="info" text={t('plan.hail')} action={{ label: t('route.share'), onPress: () => void share() }} />}
        <Banner text={t('app.sampleData')} />
        <AppText variant="small" color={colors.textMuted} center>
          {t('map.attribution')}
        </AppText>
      </Animated.View>

      <Modal visible={mapOpen} animationType="slide" onRequestClose={() => setMapOpen(false)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <RouteMap lines={mapData.lines} pins={mapData.pins} fitPoints={mapData.fitPoints} fitKey={`${it.id}-full`} padding={{ top: insets.top + 72, right: 40, bottom: 120, left: 40 }} accessibilityLabel={t('map.mapOf')} />
          <View style={[styles.mapTop, { top: insets.top + space(1) }]}>
            <IconButton icon="close" label={t('common.back')} onPress={() => setMapOpen(false)} color={colors.text} bg={colors.surface} />
          </View>
          <View style={[styles.mapBottom, shadow.lg, { bottom: insets.bottom + space(2) }]}>
            <Button label={t('route.start')} kind="accent" icon="navigation-variant" onPress={() => { setMapOpen(false); router.push('/trip'); }} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function Meta({ icon, text, strong }: { icon: Parameters<typeof Icon>[0]['name']; text: string; strong?: boolean }) {
  const { colors } = useTheme();
  return (
    <Row gap={4}>
      <Icon name={icon} size={15} color={strong ? colors.text : colors.textMuted} />
      <AppText variant="small" bold={strong} color={strong ? colors.text : colors.textMuted}>
        {text}
      </AppText>
    </Row>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  hero: { borderRadius: radius.xl, padding: space(2.5), gap: space(1.5) },
  mapCard: { height: 220, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  mapExpand: {
    position: 'absolute',
    right: space(1.5),
    bottom: space(1.5),
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  mapTop: { position: 'absolute', left: space(2) },
  mapBottom: { position: 'absolute', left: space(2), right: space(2), borderRadius: radius.lg },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  step: { flexDirection: 'row', gap: space(1.5) },
  node: { width: 40, height: 40, borderRadius: 20, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  stopsBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, alignSelf: 'flex-start' },
  stopDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, marginLeft: 2 },
  source: { gap: 6, paddingTop: space(1), borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  stepBody: { flex: 1, gap: 6, paddingBottom: space(2.5), paddingTop: 8 },
  say: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    borderTopLeftRadius: 4,
    padding: space(1.25),
  },
  disclosure: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1),
    minHeight: 52,
    paddingHorizontal: space(1.5),
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
}));
