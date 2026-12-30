import { normalize } from '@biyaheko/router-lite';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, View } from 'react-native';
import { PressableScale } from '@/components/motion';
import { AppText, Banner, Icon, IconTile, Screen } from '@/components/ui';
import { CITY_LIST, getPack, REGIONS } from '@/lib/pack';
import { useSettings, useTextScale } from '@/lib/store';
import { FONT, NO_OUTLINE, makeStyles, radius, space, TOUCH_LG, useTheme } from '@/lib/theme';

/**
 * City picker: 33 Mindanao cities grouped by region, with search. The home city sets the
 * defaults (search bias, fares, live routes); trips can still cross city lines.
 */
export default function CityPicker() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const scale = useTextScale();
  const { cityId, set } = useSettings();
  const [q, setQ] = useState('');

  const groups = useMemo(() => {
    const nq = normalize(q);
    const list = nq ? CITY_LIST.filter((m) => normalize(`${m.cityName} ${m.province ?? ''} ${m.region ?? ''}`).includes(nq)) : CITY_LIST;
    return REGIONS.map((r) => ({ region: r, cities: list.filter((m) => m.region === r) })).filter((g) => g.cities.length > 0);
  }, [q]);

  const choose = (id: string) => {
    set({ cityId: id });
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <Screen>
      <View style={styles.search}>
        <Icon name="magnify" size={22} color={colors.textMuted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={t('city.search')}
          placeholderTextColor={colors.placeholder}
          accessibilityLabel={t('city.search')}
          autoCorrect={false}
          style={{ flex: 1, fontFamily: FONT.regular, ...NO_OUTLINE, fontSize: 16.5 * scale, color: colors.text, paddingVertical: space(1.5) }}
        />
      </View>
      <Banner tone="info" text={`${t('city.crossCity')} ${t('city.osmNote')}`} />

      {groups.length === 0 && (
        <AppText color={colors.textMuted} center>
          {t('search.noMatch')}
        </AppText>
      )}

      {groups.map((g) => (
        <View key={g.region} style={{ gap: space(0.5) }}>
          <AppText variant="small" bold color={colors.textMuted} style={{ letterSpacing: 0.6 }} accessibilityRole="header">
            {g.region.toUpperCase()}
          </AppText>
          <View style={styles.group}>
            {g.cities.map((m, i) => {
              const on = m.cityId === cityId;
              const pack = getPack(m.cityId);
              const counts = pack.routes.length
                ? `${t('city.routes', { n: pack.routes.length })} · ${t('city.landmarks', { n: pack.landmarks.length })}`
                : t('city.noRoutes');
              return (
                <PressableScale
                  key={m.cityId}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${m.cityName}, ${m.province ?? ''}. ${counts}`}
                  haptics="select"
                  scaleTo={0.985}
                  onPress={() => choose(m.cityId)}
                  style={[styles.row, i > 0 && styles.divider, on && { backgroundColor: colors.primarySoft }]}
                >
                  <IconTile name={on ? 'map-marker-check' : 'city-variant-outline'} size={40} color={on ? colors.onPrimary : colors.primary} bg={on ? colors.primary : colors.surfaceAlt} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="label">{m.cityName}</AppText>
                    <AppText variant="small" color={colors.textMuted} numberOfLines={1}>
                      {m.province ? `${m.province} · ` : ''}
                      {counts}
                    </AppText>
                  </View>
                  {on && <Icon name="check-circle" size={24} color={colors.primary} />}
                </PressableScale>
              );
            })}
          </View>
        </View>
      ))}
      <AppText variant="small" color={colors.textMuted} center>
        {t('map.attribution')}
      </AppText>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1),
    paddingHorizontal: space(1.5),
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  group: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), paddingHorizontal: space(2), paddingVertical: space(1.25), minHeight: TOUCH_LG + 8 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
}));
