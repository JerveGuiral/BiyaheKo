import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Backdrop } from '@/components/Backdrop';
import { Appear, DUR, LiveDot, PressableScale, Skeleton } from '@/components/motion';
import { OptionGrid, SelectField } from '@/components/pickers';
import { AppText, Badge, Banner, Button, EmptyState, Field, Icon, IconTile, Row, ScreenHeader, SectionTitle } from '@/components/ui';
import { api, errorKey } from '@/lib/api';
import { minutesSince, useAdvisories } from '@/lib/live';
import { useOnline } from '@/lib/network';
import { getPack } from '@/lib/pack';
import { useSettings } from '@/lib/store';
import { makeStyles, radius, space, useTheme, type IconName, TAB_BAR, tabBarBottom } from '@/lib/theme';

type Kind = 'vehicle' | 'queue' | 'flood';
const FLOOD_LEVELS = ['gutter', 'knee', 'waist', 'not_passable'] as const;
const ADVISORY_ICON: Record<string, IconName> = { flood: 'waves', libreng_sakay: 'bus-clock', road_closure: 'road-variant', strike: 'account-group' };

/** Live tab: advisories (F12 preview), one-tap sightings (F11) and route corrections (F10). */
export default function Live() {
  const { colors, shadow, modeStyle } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ suggest?: string }>();
  const online = useOnline();
  const cityId = useSettings((s) => s.cityId);
  const pack = getPack(cityId);
  const advisories = useAdvisories(cityId);

  const [kind, setKind] = useState<Kind>('vehicle');
  const [routeKey, setRouteKey] = useState<string>();
  const [floodLevel, setFloodLevel] = useState<(typeof FLOOD_LEVELS)[number]>('knee');
  const [msg, setMsg] = useState<{ tone: 'success' | 'alert'; text: string; where: 'sighting' | 'correction' }>();
  const [busy, setBusy] = useState(false);
  const [correction, setCorrection] = useState('');

  // One option per route direction ("Toril – Bankerohan → Bankerohan"), in a searchable list.
  const stopName = (id: string | undefined) => pack.stops.find((s) => s.id === id)?.name ?? '';
  const routeChoices = pack.routes.flatMap((r) => {
    const first = stopName(r.stopIds[0]);
    const last = stopName(r.stopIds[r.stopIds.length - 1]);
    const m = modeStyle[r.mode];
    const base = { icon: m.icon, iconColor: m.color, sublabel: r.operator ?? r.code };
    const fwd = { ...base, key: `${r.id}|forward`, label: `${r.signboard} → ${last}` };
    return r.bidirectional ? [fwd, { ...base, key: `${r.id}|reverse`, label: `${r.signboard} → ${first}` }] : [fwd];
  });

  async function here(): Promise<{ lat: number; lng: number } | null> {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return null;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return { lat: pos.coords.latitude, lng: pos.coords.longitude };
  }

  async function sendSighting() {
    setBusy(true);
    setMsg(undefined);
    try {
      const location = await here();
      if (!location) return setMsg({ tone: 'alert', text: t('live.needLocation'), where: 'sighting' });
      const [routeId, direction] = routeKey?.split('|') ?? [];
      await api('/sightings', {
        method: 'POST',
        auth: true,
        body: {
          kind,
          cityId,
          location,
          ...(kind !== 'flood' ? { routeId, direction } : { floodLevel }),
          ...(kind === 'queue' ? { queueSize: 30 } : {}),
        },
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setMsg({ tone: 'success', text: t('live.thanks'), where: 'sighting' });
      void advisories.refetch();
    } catch (e) {
      setMsg({ tone: 'alert', text: t(errorKey(e)), where: 'sighting' });
    } finally {
      setBusy(false);
    }
  }

  async function sendCorrection() {
    setBusy(true);
    try {
      const [routeId] = routeKey?.split('|') ?? [];
      await api('/corrections', {
        method: 'POST',
        auth: true,
        body: { cityId, routeId, kind: routeId ? 'route_wrong' : 'route_missing', message: correction.trim() },
      });
      setCorrection('');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setMsg({ tone: 'success', text: t('live.thanks'), where: 'correction' });
    } catch (e) {
      setMsg({ tone: 'alert', text: t(errorKey(e)), where: 'correction' });
    } finally {
      setBusy(false);
    }
  }

  const data = advisories.data;
  const kinds: Array<[Kind, IconName, string]> = [
    ['vehicle', 'jeepney', t('live.vehiclePassed')],
    ['queue', 'account-multiple', t('live.queue')],
    ['flood', 'waves', t('live.flood')],
  ];

  return (
    <View style={{ flex: 1 }}>
    <Backdrop />
    <KeyboardAwareScrollView
      // Keeps the send button under the note in view while typing.
      bottomOffset={96}
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingTop: insets.top + space(1), paddingHorizontal: space(2.5), paddingBottom: tabBarBottom(insets.bottom) + TAB_BAR + space(3), gap: space(2) }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      // Pull to refresh: a familiar gesture for "check again".
      refreshControl={<RefreshControl refreshing={advisories.isRefetching} onRefresh={() => void advisories.refetch()} tintColor={colors.primary} colors={[colors.primary]} />}
    >
      <ScreenHeader
        title={t('live.title')}
        right={
          online ? (
            <Row gap={6} style={styles.livePill}>
              <LiveDot color={colors.alert} size={8} />
              <AppText variant="small" bold color={colors.alert}>
                LIVE
              </AppText>
            </Row>
          ) : undefined
        }
      />

      <SectionTitle>{t('live.advisories')}</SectionTitle>
      {!online && <Banner tone="info" text={t('live.offline')} />}
      {data?.fromCache && data.advisories.length > 0 && (
        <Row gap={6}>
          <Icon name="history" size={16} color={colors.textMuted} />
          <AppText variant="small" color={colors.textMuted}>
            {t('live.lastKnown', { min: minutesSince(data.fetchedAt) })}
          </AppText>
        </Row>
      )}
      {online && (data?.unreachable || (advisories.isError && !data)) && (
        <Banner tone="alert" text={t('ui.advError')} action={{ label: t('common.retry'), onPress: () => void advisories.refetch() }} />
      )}
      {online && advisories.isLoading && !data && (
        <View style={[styles.advisory, shadow.sm]} accessibilityLabel={t('common.loading')}>
          <Skeleton width={44} height={44} round={14} />
          <View style={{ flex: 1, gap: space(1) }}>
            <Skeleton width="70%" height={18} />
            <Skeleton height={14} />
          </View>
        </View>
      )}
      {data && !data.unreachable && data.advisories.length === 0 && <EmptyState icon="weather-sunny" title={t('live.none')} />}
      {data?.advisories.map((a, i) => (
        <Appear key={a.id} index={i}>
          <View style={[styles.advisory, shadow.sm]}>
            <IconTile name={ADVISORY_ICON[a.kind] ?? 'alert-outline'} color={colors.warnText} bg={colors.warnTile} />
            <View style={{ flex: 1, gap: 4 }}>
              <AppText variant="label">{a.title}</AppText>
              <Row gap={6} style={{ flexWrap: 'wrap' }}>
                {a.verified ? (
                  <Badge label="✓" color={colors.success} bg={colors.successSoft} icon="shield-check" />
                ) : (
                  <Badge label={t('live.unverified')} color={colors.textMuted} bg={colors.surfaceAlt} icon="help-circle-outline" />
                )}
                <AppText variant="small" color={colors.textMuted}>
                  {t('common.updatedAgo', { min: minutesSince(a.createdAt) })}
                </AppText>
              </Row>
              <AppText variant="small">{a.body}</AppText>
            </View>
          </View>
        </Appear>
      ))}

      {online && (
        <View style={{ gap: space(2) }}>
          <SectionTitle>{t('live.addSighting')}</SectionTitle>
          {/* Three big choices: one tap, no typing. */}
          <View style={{ flexDirection: 'row', gap: space(1) }}>
            {kinds.map(([k, icon, label]) => {
              const on = kind === k;
              return (
                <PressableScale
                  key={k}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={label}
                  haptics="select"
                  onPress={() => setKind(k)}
                  style={[styles.kind, on ? styles.kindOn : shadow.sm]}
                >
                  <View style={styles.kindIcon}>
                    <Icon name={icon} size={30} color={on ? colors.onPrimary : colors.primary} />
                  </View>
                  <AppText variant="small" bold center color={on ? colors.onPrimary : colors.text} numberOfLines={3}>
                    {label}
                  </AppText>
                </PressableScale>
              );
            })}
          </View>

          <Animated.View key={kind === 'flood' ? 'flood' : 'route'} entering={FadeInDown.duration(DUR.base)} style={{ gap: space(1) }}>
            {kind !== 'flood' ? (
              <>
                <SelectField
                  label={t('live.pickRoute')}
                  icon="routes"
                  placeholder={t('ui.selectRoute')}
                  value={routeKey}
                  onChange={setRouteKey}
                  options={routeChoices}
                />
              </>
            ) : (
              <>
                <AppText variant="label">{t('live.floodLevel')}</AppText>
                <OptionGrid
                  columns={2}
                  accessibilityLabel={t('live.floodLevel')}
                  value={floodLevel}
                  onChange={setFloodLevel}
                  options={FLOOD_LEVELS.map((l) => ({ key: l, label: t(`live.${l}`), icon: 'waves-arrow-up' as const }))}
                />
              </>
            )}
          </Animated.View>
          <Button
            label={t('report.submit')}
            icon="send"
            loading={busy}
            disabled={kind !== 'flood' && !routeKey}
            onPress={sendSighting}
          />
          {msg?.where === 'sighting' && <Banner tone={msg.tone} text={msg.text} />}

          <SectionTitle>{t('results.suggest')}</SectionTitle>
          {params.suggest === '1' && <Banner tone="info" text={t('results.none')} />}
          <SelectField
            label={t('ui.routeOptional')}
            icon="routes"
            placeholder={t('ui.selectRoute')}
            value={routeKey}
            onChange={setRouteKey}
            options={routeChoices}
          />
          <Field
            label={t('live2.noteLabel')}
            icon="message-draw"
            value={correction}
            onChangeText={setCorrection}
            multiline
            maxLength={1000}
            placeholder={t('live2.notePh')}
            style={{ minHeight: 96, textAlignVertical: 'top' }}
          />
          <Button kind="secondary" icon="send-outline" label={t('report.submit')} disabled={correction.trim().length < 5} loading={busy} onPress={sendCorrection} />
          {msg?.where === 'correction' && <Banner tone={msg.tone} text={msg.text} />}
        </View>
      )}
    </KeyboardAwareScrollView>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  livePill: { backgroundColor: colors.alertSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  advisory: { flexDirection: 'row', gap: space(1.5), padding: space(2), borderRadius: radius.lg, backgroundColor: colors.surface, alignItems: 'flex-start' },
  kind: {
    flex: 1,
    minHeight: 112,
    borderRadius: radius.lg,
    padding: space(1.25),
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: space(0.75),
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  // Fixed icon box: icons line up across the three tiles whatever the label length.
  kindIcon: { height: 40, justifyContent: 'center', alignItems: 'center' },
  kindOn: { backgroundColor: colors.primary, borderColor: colors.primary },
}));
