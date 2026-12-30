import { normalize } from '@biyaheko/router-lite';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTextScale } from '@/lib/store';
import { FONT, NO_OUTLINE, makeStyles, radius, space, TOUCH, TOUCH_LG, useTheme, type IconName } from '@/lib/theme';
import Animated, { type CSSTransitionProperties } from 'react-native-reanimated';
import { PressableScale } from './motion';
import { AppText, Icon, IconButton, IconTile } from './ui';

/** The chosen tile fills with colour instead of flashing. */
const FADE: CSSTransitionProperties = { transitionProperty: ['backgroundColor', 'borderColor'], transitionDuration: 160 };

/* ───────────── OptionGrid: equal-width choices, never ragged ───────────── */

/**
 * A fixed grid of equally sized options. Unlike wrapping chips, every row lines up and every
 * target has the same size (Fitts's law, Gestalt alignment).
 */
export function OptionGrid<K extends string | number>({
  options,
  value,
  onChange,
  columns = 2,
  accessibilityLabel,
}: {
  options: Array<{ key: K; label: string; icon?: IconName; hint?: string }>;
  value: K | undefined;
  onChange: (k: K) => void;
  columns?: number;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={styles.grid}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <PressableScale
            key={String(o.key)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.hint ? `${o.label}, ${o.hint}` : o.label}
            haptics="select"
            scaleTo={0.97}
            onPress={() => onChange(o.key)}
            style={[styles.option, { width: `${100 / columns}%` }]}
          >
            <Animated.View style={[styles.optionInner, columns > 3 && { paddingHorizontal: 2 }, on && styles.optionOn, FADE]}>
              {o.icon && <Icon name={o.icon} size={20} color={on ? colors.onPrimary : colors.primary} />}
              <AppText variant="small" bold center color={on ? colors.onPrimary : colors.text} numberOfLines={2}>
                {o.label}
              </AppText>
            </Animated.View>
          </PressableScale>
        );
      })}
    </View>
  );
}

/* ───────────── SelectField + PickerSheet ───────────── */

export interface PickOption {
  key: string;
  label: string;
  sublabel?: string;
  icon?: IconName;
  iconColor?: string;
  group?: string;
}

/** Looks like a form field; opens a searchable sheet. For long lists (zones, routes, cities). */
export function SelectField({
  label,
  icon,
  iconColor: iconColorIn,
  placeholder,
  value,
  options,
  onChange,
  sheetTitle,
}: {
  label: string;
  icon?: IconName;
  iconColor?: string;
  placeholder: string;
  value?: string;
  options: PickOption[];
  onChange: (key: string) => void;
  sheetTitle?: string;
}) {
  const { colors } = useTheme();
  const iconColor = iconColorIn ?? colors.primary;
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.key === value);
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="label">{label}</AppText>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? placeholder}`}
        haptics="select"
        scaleTo={0.985}
        onPress={() => setOpen(true)}
        style={[styles.select, current && { borderColor: colors.primary, backgroundColor: colors.surface }]}
      >
        {icon && <Icon name={icon} size={20} color={iconColor} />}
        <View style={{ flex: 1 }}>
          <AppText variant="label" color={current ? colors.text : colors.placeholder} numberOfLines={1}>
            {current?.label ?? placeholder}
          </AppText>
          {current?.sublabel ? (
            <AppText variant="small" color={colors.textMuted} numberOfLines={1}>
              {current.sublabel}
            </AppText>
          ) : null}
        </View>
        <Icon name="chevron-down" size={22} color={colors.textMuted} />
      </PressableScale>
      <PickerSheet
        visible={open}
        title={sheetTitle ?? label}
        options={options}
        selected={value}
        onClose={() => setOpen(false)}
        onPick={(k) => {
          onChange(k);
          setOpen(false);
        }}
      />
    </View>
  );
}

export function PickerSheet({
  visible,
  title,
  options,
  selected,
  onPick,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: PickOption[];
  selected?: string;
  onPick: (key: string) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const scale = useTextScale();
  const [q, setQ] = useState('');
  const searchable = options.length > 8;
  const rows = useMemo(() => {
    const nq = normalize(q);
    const list = nq ? options.filter((o) => normalize(`${o.label} ${o.sublabel ?? ''} ${o.group ?? ''}`).includes(nq)) : options;
    // Interleave group headers.
    const out: Array<{ header: string } | PickOption> = [];
    let group: string | undefined;
    for (const o of list) {
      if (o.group && o.group !== group) {
        group = o.group;
        out.push({ header: o.group });
      }
      out.push(o);
    }
    return out;
  }, [options, q]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.cancel')} onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + space(1) }]}>
          <View style={styles.handle} />
          <View style={styles.sheetHeader}>
            <AppText variant="title" style={{ flex: 1 }} accessibilityRole="header">
              {title}
            </AppText>
            <IconButton icon="close" label={t('common.cancel')} onPress={onClose} color={colors.text} bg={colors.surfaceAlt} size={40} />
          </View>
          {searchable && (
            <View style={styles.search}>
              <Icon name="magnify" size={20} color={colors.textMuted} />
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder={t('ui.search')}
                placeholderTextColor={colors.placeholder}
                accessibilityLabel={t('ui.search')}
                style={{ flex: 1, fontFamily: FONT.regular, ...NO_OUTLINE, fontSize: 16 * scale, color: colors.text, paddingVertical: space(1.25) }}
              />
            </View>
          )}
          <FlatList
            data={rows}
            keyExtractor={(r, i) => ('header' in r ? `h-${r.header}-${i}` : r.key)}
            keyboardShouldPersistTaps="handled"
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ paddingHorizontal: space(2), paddingBottom: space(2) }}
            ListEmptyComponent={
              <AppText color={colors.textMuted} center style={{ padding: space(3) }}>
                {t('search.noMatch')}
              </AppText>
            }
            renderItem={({ item }) =>
              'header' in item ? (
                <AppText variant="small" bold color={colors.textMuted} style={styles.groupHeader}>
                  {item.header.toUpperCase()}
                </AppText>
              ) : (
                <PressableScale
                  accessibilityRole="radio"
                  accessibilityState={{ selected: item.key === selected }}
                  accessibilityLabel={item.sublabel ? `${item.label}, ${item.sublabel}` : item.label}
                  haptics="select"
                  scaleTo={0.985}
                  onPress={() => onPick(item.key)}
                  style={[styles.row, item.key === selected && { backgroundColor: colors.primarySoft }]}
                >
                  {item.icon && <IconTile name={item.icon} size={36} color={item.iconColor ?? colors.primary} bg={colors.surfaceAlt} />}
                  <View style={{ flex: 1 }}>
                    <AppText variant="label" numberOfLines={2}>
                      {item.label}
                    </AppText>
                    {item.sublabel ? (
                      <AppText variant="small" color={colors.textMuted} numberOfLines={2}>
                        {item.sublabel}
                      </AppText>
                    ) : null}
                  </View>
                  {item.key === selected && <Icon name="check-circle" size={22} color={colors.primary} />}
                </PressableScale>
              )
            }
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  option: { padding: 4 },
  optionInner: {
    minHeight: TOUCH + 4,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 8,
    gap: 4,
  },
  optionOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  select: {
    minHeight: TOUCH_LG,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1.25),
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: space(1.5),
    paddingVertical: space(1),
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    maxHeight: '85%',
    // With the keyboard open the sheet gets shorter instead of going behind it.
    flexShrink: 1,
    boxShadow: '0px -8px 30px rgba(24, 42, 48, 0.18)',
  },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, marginTop: 10 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(2), paddingTop: space(1), paddingBottom: space(1) },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1),
    marginHorizontal: space(2),
    marginBottom: space(1),
    paddingHorizontal: space(1.5),
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
  },
  groupHeader: { marginTop: space(2), marginBottom: space(0.5), letterSpacing: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), minHeight: TOUCH_LG, paddingVertical: space(1), paddingHorizontal: space(1), borderRadius: radius.md },
}));
