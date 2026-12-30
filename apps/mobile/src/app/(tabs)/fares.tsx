import { computeDistanceFare, formatPeso, tricycleDistanceFare, tricycleFare, type FareQuote, type FareRule, type TricycleMatrix } from '@biyaheko/fare-engine';
import { modeName } from '@biyaheko/router-lite';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { DUR } from '@/components/motion';
import { OptionGrid, SelectField } from '@/components/pickers';
import { DistanceInput, MAX_KM } from '@/components/DistanceInput';
import { EvidenceNote } from '@/components/trust';
import { AppText, Banner, BaryaBox, Button, Checkbox, EmptyState, Icon, Row, Screen, ScreenHeader, Segmented } from '@/components/ui';
import { getPack } from '@/lib/pack';
import { useSettings } from '@/lib/store';
import { makeStyles, radius, space, useTheme } from '@/lib/theme';

type Tab = 'calc' | 'trike';

export default function Fares() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'trike' ? 'trike' : 'calc');
  // Deep links from Home ("Tricycle fare") switch the tab even when the screen is already mounted.
  useEffect(() => {
    if (params.tab === 'trike' || params.tab === 'calc') setTab(params.tab);
  }, [params.tab]);

  return (
    // Typing a distance keeps the common distances and the top of the result in view.
    <Screen top inTabs keyboardRoom={230}>
      <ScreenHeader title={t('fares.title')} />
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { key: 'calc', label: t('ui.calcShort'), icon: 'calculator-variant-outline' },
          { key: 'trike', label: t('ui.trikeShort'), icon: 'rickshaw' },
        ]}
      />
      <Animated.View key={tab} entering={FadeIn.duration(DUR.fast)} style={{ gap: space(2) }}>
        {tab === 'calc' ? <Calculator /> : <TricycleChecker />}
      </Animated.View>
    </Screen>
  );
}

/** Big, unmistakable result. A short fade marks a change; the number itself is there at once. */
function FareResult({ label, quote, extra }: { label: string; quote: FareQuote; extra?: string }) {
  const { colors, shadow } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const discount = useSettings((s) => s.discount);
  return (
    <View style={[styles.result, shadow.md]} accessible accessibilityLabel={`${label}: ${formatPeso(quote.amount)}`} accessibilityLiveRegion="polite">
      <AppText color={colors.textMuted}>{label}</AppText>
      <Animated.View key={quote.amount} entering={FadeIn.duration(DUR.fast)}>
        <AppText variant="display" color={colors.primary}>
          {formatPeso(quote.amount)}
        </AppText>
      </Animated.View>
      {quote.discountApplied && (
        <Row gap={6}>
          <AppText color={colors.textMuted} style={{ textDecorationLine: 'line-through' }}>
            {formatPeso(quote.regular)}
          </AppText>
          <View style={styles.discount}>
            <Icon name="ticket-percent-outline" size={14} color={colors.success} />
            <AppText variant="small" bold color={colors.success}>
              −20% {t(`me.${discount}`)}
            </AppText>
          </View>
        </Row>
      )}
      {quote.discountApplied && (
        <AppText variant="small" color={colors.textMuted}>
          {t('me.discountNote')}
        </AppText>
      )}
      <View style={styles.source}>
        {extra ? (
          <AppText variant="small" bold color={colors.textMuted}>
            {extra}
          </AppText>
        ) : null}
        <EvidenceNote of={quote} source={quote.source} />
      </View>
    </View>
  );
}

/** F3: fare for one leg from the LTFRB rule stored in the pack. */
function Calculator() {
  const { modeStyle } = useTheme();
  const { t } = useTranslation();
  const { cityId, discount, lang } = useSettings();
  const pack = getPack(cityId);
  const [ruleId, setRuleId] = useState(pack.fareRules[0]?.id ?? '');
  const [kmText, setKmText] = useState('5');
  const rule = pack.fareRules.find((r) => r.id === ruleId);
  const km = Number(kmText.replace(',', '.'));
  const valid = kmText !== '' && Number.isFinite(km) && km >= 0 && km <= MAX_KM;
  const quote = rule && valid ? computeDistanceFare(rule, km, discount) : null;

  return (
    <>
      <AppText variant="label">{t('fares.mode')}</AppText>
      <OptionGrid
        columns={2}
        accessibilityLabel={t('fares.mode')}
        value={ruleId}
        onChange={setRuleId}
        options={pack.fareRules.map((r) => {
          const name = cap(modeName(r.mode, lang));
          // City and provincial buses have different fares: say which is which.
          const dup = pack.fareRules.filter((x) => x.mode === r.mode).length > 1;
          return { key: r.id, label: dup ? `${name} · ${t(isProvincial(r) ? 'trust.provincial' : 'trust.city')}` : name, icon: modeStyle[r.mode].icon };
        })}
      />

      <DistanceInput label={t('fares.distance')} value={kmText} onChange={setKmText} presets={rule && isProvincial(rule) ? [30, 60, 100, 150, 280] : [2, 4, 8, 12, 20]} />

      {quote && rule && (
        <FareResult label={t('fares.fare')} quote={quote} extra={t('trike.rule', { base: formatPeso(rule.baseFare), km: rule.baseKm, per: formatPeso(rule.perKm) })} />
      )}
      {quote && <BaryaBox rows={[{ label: t('fares.fare'), amount: quote.amount, icon: rule ? modeStyle[rule.mode].icon : undefined }]} />}
    </>
  );
}

const isProvincial = (r: FareRule) => r.id.includes('provincial');

/** Tricycle fare by distance, for cities whose ordinance sets a base fare plus an amount per km. */
function TricycleByDistance({ matrix }: { matrix: TricycleMatrix }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const discount = useSettings((s) => s.discount);
  const [kmText, setKmText] = useState('3');
  const km = Number(kmText.replace(',', '.'));
  const rule = matrix.distanceRule!;
  const quote = kmText !== '' && Number.isFinite(km) && km >= 0 && km <= 50 ? tricycleDistanceFare(matrix, km, discount) : undefined;
  return (
    <>
      <DistanceInput label={t('trike.km')} value={kmText} onChange={setKmText} presets={[1, 2, 4, 6, 8]} />
      <AppText variant="small" color={colors.textMuted}>
        {t('trike.kmHint')}
      </AppText>
      {quote && (
        <>
          <FareResult label={t('trike.listed')} quote={quote} extra={t('trike.rule', { base: formatPeso(rule.baseFare), km: rule.baseKm, per: formatPeso(rule.perKm) })} />
          <Banner tone="info" text={t('trike.perPerson')} />
          <BaryaBox rows={[{ label: t('steps.tricycle'), amount: quote.amount, icon: 'rickshaw' }]} />
          <Button kind="dangerOutline" icon="bullhorn-outline" label={t('fares.overcharged')} onPress={() => router.push({ pathname: '/report-new', params: { km: String(km) } })} />
        </>
      )}
    </>
  );
}

/** F5: tricycle fare from the city's own list, by distance or between two zones. */
function TricycleChecker() {
  const { colors, shadow } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const { cityId, discount } = useSettings();
  const pack = getPack(cityId);
  const matrix = pack.tricycle;
  const [fromZone, setFromZone] = useState<string>();
  const [toZone, setToZone] = useState<string>();
  const [special, setSpecial] = useState(false);
  const quote = fromZone && toZone ? tricycleFare(matrix, fromZone, toZone, discount, { specialTrip: special }) : undefined;

  if (matrix.distanceRule) return <TricycleByDistance matrix={matrix} />;
  if (matrix.zones.length === 0) {
    return (
      <View style={[styles.zoneCard, shadow.sm]}>
        <EmptyState icon="rickshaw" title={t('ui.noTrikeTitle', { city: pack.meta.cityName })} body={t('ui.noTrikeBody')} />
      </View>
    );
  }

  return (
    <>
      <AppText color={colors.textMuted}>{t('fares.pickZones')}</AppText>

      <ZonePicker
        icon="circle-slice-8"
        iconColor={colors.primary}
        label={t('fares.from')}
        zones={matrix.zones}
        value={fromZone}
        onChange={setFromZone}
      />
      <ZonePicker icon="map-marker" iconColor={colors.alert} label={t('fares.to')} zones={matrix.zones} value={toZone} onChange={setToZone} />

      <Checkbox label={t('fares.special')} checked={special} onChange={setSpecial} />

      <Animated.View layout={LinearTransition} style={{ gap: space(2) }}>
        {fromZone && toZone && !quote && <Banner tone="info" text={t('fares.noFare')} />}
        {quote && (
          <Animated.View entering={FadeInDown.duration(DUR.base)} style={{ gap: space(2) }}>
            <FareResult label={t('fares.official')} quote={quote} />
            <BaryaBox rows={[{ label: t('steps.tricycle'), amount: quote.amount, icon: 'rickshaw' }]} />
            <Button
              kind="dangerOutline"
              icon="bullhorn-outline"
              label={t('fares.overcharged')}
              onPress={() => router.push({ pathname: '/report-new', params: { fromZone, toZone, special: special ? '1' : '0' } })}
            />
          </Animated.View>
        )}
      </Animated.View>
    </>
  );
}

function ZonePicker({
  icon,
  iconColor,
  label,
  zones,
  value,
  onChange,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  iconColor: string;
  label: string;
  zones: Array<{ id: string; name: string }>;
  value?: string;
  onChange: (id: string) => void;
}) {
  const { t } = useTranslation();
  // A searchable list instead of a wall of chips: works for 5 zones or 50.
  return (
    <SelectField
      label={label}
      icon={icon}
      iconColor={iconColor}
      placeholder={t('ui.selectZone')}
      value={value}
      onChange={onChange}
      options={zones.map((z) => ({ key: z.id, label: z.name, icon: 'map-marker-radius-outline' }))}
    />
  );
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const useStyles = makeStyles(({ colors }) => ({
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1),
    padding: space(1.5),
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  result: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: space(2.5), gap: space(1) },
  discount: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.successSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  source: { gap: space(1), marginTop: space(1), paddingTop: space(1), borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  zoneCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space(2), gap: space(1.5) },
}));
