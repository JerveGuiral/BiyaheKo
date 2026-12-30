import { formatPeso } from '@biyaheko/fare-engine';
import { planTrips, type Itinerary, type SortBy } from '@biyaheko/router-lite';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { ItineraryCard } from '@/components/ItineraryCard';
import { Appear, DUR } from '@/components/motion';
import { AppText, Banner, Button, EmptyState, Icon, Row, Screen, Segmented } from '@/components/ui';
import { getRegionPack } from '@/lib/pack';
import { useSettings, useTrip } from '@/lib/store';
import { makeStyles, radius, space, useTheme } from '@/lib/theme';

/** Hick's law: 3 options first, "Show more" for the rest (plan §11). */
const FIRST_SHOWN = 3;

/** Why the first option is first, compared with the closest other one. Empty when the gap is too small to matter. */
function whyFirst(t: TFunction, sort: SortBy, [first, ...others]: Itinerary[]): string | undefined {
  if (!first || !others.length) return undefined;
  if (sort === 'fastest') {
    const n = Math.min(...others.map((o) => o.totalMinutes)) - first.totalMinutes;
    return n >= 3 ? t('plan.whyFast', { n }) : undefined;
  }
  if (sort === 'cheapest') {
    const diff = Math.min(...others.map((o) => o.totalFare)) - first.totalFare;
    return diff >= 100 ? t('plan.whyCheap', { amount: formatPeso(diff) }) : undefined;
  }
  return others.every((o) => o.transfers > first.transfers) ? t('plan.whyFew') : undefined;
}

export default function Results() {
  const { colors, shadow } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const { cityId, discount, lang } = useSettings();
  const { from, to, sort, setSort, select, setResults } = useTrip();
  const [showAll, setShowAll] = useState(false);
  // One merged Mindanao pack, so trips can cross city lines (e.g. Tagum → Davao).
  const pack = getRegionPack();

  // Routing runs on the device over the city pack: same answer online or offline.
  const results = useMemo(
    () => (from && to ? planTrips(pack, from, to, { sort, discount, limit: 6 }) : []),
    [pack, from, to, sort, discount],
  );
  useEffect(() => setResults(results), [results, setResults]);

  if (!from || !to) return <Redirect href="/search" />;

  const bestLabel = { cheapest: t('results.cheapest'), fastest: t('results.fastest'), fewest_transfers: t('results.fewest') }[sort];

  const longest = Math.max(1, ...results.map((r) => r.totalMinutes));

  return (
    <Screen>
      {/* Trip summary: confirms what was searched (visibility of system status). */}
      <View style={[styles.summary, shadow.sm]}>
        <View style={{ alignItems: 'center', gap: 3 }}>
          <View style={styles.dot} />
          <View style={styles.line} />
          <Icon name="map-marker" size={16} color={colors.alert} />
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <AppText variant="small" color={colors.textMuted} numberOfLines={1}>
            {from.label}
          </AppText>
          <AppText variant="label" numberOfLines={1}>
            {to.label}
          </AppText>
        </View>
        {results.length > 0 && (
          <AppText variant="small" bold color={colors.primary}>
            {results.length === 1 ? t('plan.countOne') : t('results.count', { n: results.length })}
          </AppText>
        )}
      </View>

      <Segmented<SortBy>
        value={sort}
        onChange={(k) => {
          setSort(k);
          setShowAll(false);
        }}
        options={[
          { key: 'fastest', label: t('results.fastest'), icon: 'lightning-bolt' },
          { key: 'cheapest', label: t('results.cheapest'), icon: 'piggy-bank-outline' },
          { key: 'fewest_transfers', label: t('results.fewest'), icon: 'swap-horizontal' },
        ]}
      />

      {results.length === 0 && (
        <EmptyState
          icon="map-search-outline"
          title={t('results.suggest')}
          body={t('results.none')}
          action={{ label: t('results.suggest'), icon: 'message-draw', onPress: () => router.push({ pathname: '/live', params: { suggest: '1' } }) }}
        />
      )}

      <View style={{ gap: space(1.5) }}>
        {(showAll ? results : results.slice(0, FIRST_SHOWN)).map((it, i) => (
          // Keyed by trip: sorting slides cards to their new place instead of replaying the entrance.
          <Animated.View key={it.id} layout={LinearTransition.duration(DUR.base)}>
          <Appear index={i}>
            <ItineraryCard
              it={it}
              cityId={cityId}
              lang={lang}
              best={i === 0 && results.length > 1 ? bestLabel : undefined}
              why={i === 0 ? whyFirst(t, sort, results) : undefined}
              scale={longest}
              index={i}
              onPress={() => {
                select(it);
                router.push('/route');
              }}
            />
          </Appear>
          </Animated.View>
        ))}
      </View>

      {!showAll && results.length > FIRST_SHOWN && (
        <Button label={`${t('results.showMore')} (${results.length - FIRST_SHOWN})`} kind="ghost" icon="chevron-down" onPress={() => setShowAll(true)} />
      )}
      {pack.meta.sample && (
        <Row style={{ justifyContent: 'center', paddingHorizontal: space(1) }}>
          <Icon name="information-outline" size={18} color={colors.textMuted} />
          <AppText variant="small" color={colors.textMuted} style={{ flexShrink: 1 }}>
            {t('app.sampleData')}
          </AppText>
        </Row>
      )}
      {results.length > 0 && discount !== 'none' && <Banner tone="info" text={t('route.discountNote', { type: t(`me.${discount}`) })} />}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1.5),
    padding: space(2),
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 3, borderColor: colors.primary },
  line: { width: 2, height: 12, backgroundColor: colors.border },
}));
