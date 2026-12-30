import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';
import { useTextScale } from '@/lib/store';
import { FONT, NO_OUTLINE, makeStyles, radius, space, useTheme } from '@/lib/theme';
import { OptionGrid } from './pickers';
import { AppText, IconButton } from './ui';

export const MAX_KM = 500;

/** Distance with big − / + buttons and common values: no keyboard needed, one hand is enough. */
export function DistanceInput({ label, value, onChange, presets }: { label: string; value: string; onChange: (s: string) => void; presets: number[] }) {
  const { colors, shadow } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const scale = useTextScale();
  const km = Number(value.replace(',', '.')) || 0;
  const step = (d: number) => onChange(String(Math.max(0, Math.min(MAX_KM, Math.round((km + d) * 10) / 10))));
  return (
    <View style={{ gap: space(1.5) }}>
      <AppText variant="label">{label}</AppText>
      <View style={[styles.stepper, shadow.sm]}>
        <IconButton icon="minus" label={t('fares.less')} onPress={() => step(-1)} bg={colors.primarySoft} size={52} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <TextInput
            accessibilityLabel={label}
            value={value}
            onChangeText={(s) => onChange(s.replace(/[^0-9.,]/g, ''))}
            keyboardType="decimal-pad"
            returnKeyType="done"
            maxLength={5}
            selectTextOnFocus
            style={{ fontSize: 30 * scale, fontFamily: FONT.heavy, ...NO_OUTLINE, color: colors.text, textAlign: 'center', minWidth: 80, paddingVertical: 4 }}
          />
          <AppText variant="small" color={colors.textMuted}>
            km
          </AppText>
        </View>
        <IconButton icon="plus" label={t('fares.more')} onPress={() => step(1)} bg={colors.primarySoft} size={52} />
      </View>
      <OptionGrid columns={5} accessibilityLabel={label} value={km} onChange={(d) => onChange(String(d))} options={presets.map((d) => ({ key: d, label: `${d}\u00a0km` }))} />
    </View>
  );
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
}));
