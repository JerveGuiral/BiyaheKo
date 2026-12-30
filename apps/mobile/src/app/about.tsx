import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';
import { EvidenceNote } from '@/components/trust';
import { AppText, Button, Icon, Row, Screen } from '@/components/ui';
import { API_URL } from '@/lib/api';
import { getPack } from '@/lib/pack';
import { useSettings } from '@/lib/store';
import { makeStyles, radius, space, useTheme, type IconName } from '@/lib/theme';

const PRIVACY = [
  ['phone', 'cellphone-lock'],
  ['loc', 'crosshairs-gps'],
  ['sent', 'send-lock-outline'],
  ['who', 'account-eye-outline'],
  ['rights', 'scale-balance'],
] as const satisfies ReadonlyArray<readonly [string, IconName]>;

/** Privacy in plain words, and the source of every fare and route the app shows. */
export default function About() {
  const { colors, modeStyle } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const pack = getPack(useSettings((s) => s.cityId));
  const m = pack.tricycle;
  return (
    <Screen>
      <View style={styles.group}>
        {PRIVACY.map(([key, icon], i) => (
          <View key={key} style={[styles.item, i > 0 && styles.divider]}>
            <Icon name={icon} size={24} color={colors.primary} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="label" accessibilityRole="header">
                {t(`about.${key}Title`)}
              </AppText>
              <AppText color={colors.textMuted}>{t(`about.${key}Body`)}</AppText>
            </View>
          </View>
        ))}
        <Button size="md" kind="secondary" icon="open-in-new" label={t('about.full')} onPress={() => void Linking.openURL(`${API_URL}/privacy`)} />
      </View>

      <AppText variant="title" accessibilityRole="header">
        {t('about.srcTitle')}
      </AppText>
      <View style={styles.group}>
        <AppText color={colors.textMuted}>{t('about.srcRoutes')}</AppText>
        <AppText color={colors.textMuted}>{pack.meta.notice}</AppText>
      </View>

      <AppText variant="title" accessibilityRole="header">
        {t('about.srcFares')}
      </AppText>
      <View style={styles.group}>
        {m.distanceRule && (
          <View style={{ gap: 6 }}>
            <Row>
              <Icon name="rickshaw" size={20} color={modeStyle.tricycle.color} />
              <AppText variant="label">{t('steps.tricycle')}</AppText>
            </Row>
            <EvidenceNote of={m} source={`${m.lguName} ${m.ordinanceNo}`} />
          </View>
        )}
        {pack.fareRules.map((r, i) => (
          <View key={r.id} style={[{ gap: 6 }, (i > 0 || m.distanceRule) && styles.divider]}>
            <Icon name={modeStyle[r.mode].icon} size={20} color={modeStyle[r.mode].color} />
            <EvidenceNote of={r} source={r.legalBasis} />
          </View>
        ))}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  group: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space(2), gap: space(2) },
  item: { flexDirection: 'row', gap: space(1.5) },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: space(2) },
}));
