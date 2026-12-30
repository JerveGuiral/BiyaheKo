import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { baryaPrep, formatPeso, type BaryaItem, type Mode } from '@biyaheko/fare-engine';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTextScale } from '@/lib/store';
import { FONT, NO_OUTLINE, makeStyles, radius, space, TAB_BAR, tabBarBottom, TOUCH, TOUCH_LG, useTheme, type IconName, type Palette } from '@/lib/theme';
import { Backdrop } from './Backdrop';
import { Float, haptic, LiveDot, PressableScale, SPRING } from './motion';

/* ───────────────────────── Text & icons ───────────────────────── */

type Variant = 'small' | 'body' | 'label' | 'title' | 'h1' | 'big' | 'huge' | 'display';
const SIZES: Record<Variant, number> = { small: 13.5, body: 15.5, label: 15.5, title: 18.5, h1: 27, big: 20, huge: 30, display: 40 };
const FACES: Partial<Record<Variant, string>> = { label: FONT.semibold, title: FONT.bold, h1: FONT.heavy, huge: FONT.heavy, display: FONT.heavy };

/** All text goes through here so "Big text" scales everything, on top of the OS font size. */
export function AppText({
  children,
  variant = 'body',
  color: colorIn,
  bold,
  style,
  center,
  ...rest
}: {
  children: ReactNode;
  variant?: Variant;
  color?: string;
  bold?: boolean;
  center?: boolean;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  /** Phone only: shrink a one-line label to fit instead of cutting it. */
  adjustsFontSizeToFit?: boolean;
  minimumFontScale?: number;
  accessibilityRole?: 'header' | 'text';
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const color = colorIn ?? colors.text;
  const scale = useTextScale();
  const size = SIZES[variant] * scale;
  const tight = variant === 'h1' || variant === 'huge' || variant === 'display';
  return (
    <Text
      style={[
        { fontSize: size, lineHeight: size * (tight ? 1.22 : 1.45), color, fontFamily: bold && !tight ? FONT.bold : (FACES[variant] ?? FONT.regular) },
        tight && { letterSpacing: -0.6 },
        center && { textAlign: 'center' },
        style,
      ]}
      {...rest}
    >
      {children}
    </Text>
  );
}

export function Icon({ name, size = 22, color: colorIn }: { name: IconName; size?: number; color?: string }) {
  const { colors } = useTheme();
  const color = colorIn ?? colors.text;
  return <MaterialCommunityIcons name={name} size={size} color={color} importantForAccessibility="no" />;
}

/** Icon on a soft rounded tile; the tile colour is decoration, the icon carries meaning. */
export function IconTile({
  name,
  color: colorIn,
  bg: bgIn,
  size = 44,
  round,
}: {
  name: IconName;
  color?: string;
  bg?: string;
  size?: number;
  round?: boolean;
}) {
  const { colors } = useTheme();
  const color = colorIn ?? colors.primary;
  const bg = bgIn ?? colors.primarySoft;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: round ? size / 2 : size * 0.36,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={name} size={size * 0.52} color={color} />
    </View>
  );
}

/* ───────────────────────── Layout ───────────────────────── */

/**
 * Screen scaffold. `footer` stays pinned to the bottom, in the thumb zone (Fitts's law), so the
 * main action never scrolls away. `top` adds the status-bar inset for screens without a header.
 */
/**
 * Every form screen. While the keyboard is open, the box being typed in stays in view with
 * `keyboardRoom` points of whatever comes after it, and the footer button sits on top of the keyboard:
 * nobody has to close the keyboard to see what is next.
 */
export function Screen({
  children,
  scroll = true,
  padded = true,
  top = false,
  inTabs = false,
  footer,
  header,
  keyboardRoom = 24,
  dragClosesKeyboard = false,
}: {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  top?: boolean;
  inTabs?: boolean;
  footer?: ReactNode;
  header?: ReactNode;
  keyboardRoom?: number;
  /** For lists of results: scrolling them closes the keyboard, so more of the list shows. */
  dragClosesKeyboard?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [footerH, setFooterH] = useState(0);
  // Tab screens scroll under the floating bar, so they end above it.
  const bottomPad = inTabs ? tabBarBottom(insets.bottom) + TAB_BAR + space(3) : footer ? space(2) : insets.bottom + space(3);
  const content = (
    <View style={[padded && { paddingHorizontal: space(2.5) }, { gap: space(2), paddingTop: header ? 0 : top ? insets.top + space(1) : space(2), paddingBottom: bottomPad }]}>
      {children}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      {scroll ? (
        <KeyboardAwareScrollView
          bottomOffset={(footer ? footerH : 0) + keyboardRoom}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={dragClosesKeyboard ? 'on-drag' : 'none'}
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="never"
        >
          {header}
          {content}
        </KeyboardAwareScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          {header}
          {content}
        </View>
      )}
      {footer && (
        // On the keyboard there is no navigation bar below, so that padding slides out of sight.
        <KeyboardStickyView offset={{ closed: 0, opened: inTabs ? 0 : insets.bottom }}>
          <View onLayout={(e) => setFooterH(e.nativeEvent.layout.height)} style={[styles.footer, { paddingBottom: (inTabs ? 0 : insets.bottom) + space(1.5) }]}>
            {footer}
          </View>
        </KeyboardStickyView>
      )}
    </View>
  );
}

/** Large in-page title for tab screens (they hide the navigation header). */
export function ScreenHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space(1), paddingTop: space(1) }}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="h1" accessibilityRole="header">
          {title}
        </AppText>
        {subtitle ? <AppText color={colors.textMuted}>{subtitle}</AppText> : null}
      </View>
      {right}
    </View>
  );
}

export function Row({ children, style, gap = space(1) }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: { label: string; onPress: () => void } }) {
  const { colors } = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: space(1) }}>
      <AppText variant="title" accessibilityRole="header">
        {children}
      </AppText>
      {action && (
        <PressableScale accessibilityRole="button" onPress={action.onPress} hitSlop={12} haptics="select">
          <AppText variant="label" color={colors.primary}>
            {action.label}
          </AppText>
        </PressableScale>
      )}
    </Row>
  );
}

/* ───────────────────────── Controls ───────────────────────── */

type ButtonKind = 'primary' | 'accent' | 'secondary' | 'danger' | 'ghost' | 'dangerOutline';
const buttonLook = (colors: Palette): Record<ButtonKind, { bg: string; fg: string; border?: string }> => ({
  primary: { bg: colors.primary, fg: colors.onPrimary },
  accent: { bg: colors.accent, fg: colors.onAccent },
  secondary: { bg: colors.surface, fg: colors.primary, border: colors.border },
  danger: { bg: colors.alert, fg: colors.onAlert },
  dangerOutline: { bg: colors.surface, fg: colors.alert, border: colors.alertBorder },
  ghost: { bg: 'transparent', fg: colors.primary },
});

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  loading,
  icon,
  iconRight,
  style,
  accessibilityHint,
  size = 'lg',
}: {
  label: string;
  onPress: () => void;
  kind?: ButtonKind;
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  iconRight?: IconName;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
  size?: 'lg' | 'md';
}) {
  const { colors, shadow } = useTheme();
  const styles = useStyles();
  const c = buttonLook(colors)[kind];
  const off = disabled || loading;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      haptics={kind === 'ghost' ? 'select' : 'light'}
      style={[
        styles.button,
        { minHeight: size === 'lg' ? TOUCH_LG : TOUCH, backgroundColor: c.bg },
        c.border ? { borderWidth: 1.5, borderColor: c.border } : null,
        (kind === 'primary' || kind === 'accent' || kind === 'danger') && !off ? shadow.sm : null,
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={c.fg} />
      ) : (
        <Row gap={space(1)} style={{ justifyContent: 'center' }}>
          {icon && <Icon name={icon} size={20} color={c.fg} />}
          <AppText variant="label" color={c.fg} center style={{ flexShrink: 1 }}>
            {label}
          </AppText>
          {iconRight && <Icon name={iconRight} size={20} color={c.fg} />}
        </Row>
      )}
    </PressableScale>
  );
}

/** Round icon-only button. Always has an accessibility label. */
export function IconButton({
  icon,
  label,
  onPress,
  color: colorIn,
  bg: bgIn,
  size = TOUCH,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  bg?: string;
  size?: number;
}) {
  const { colors } = useTheme();
  const color = colorIn ?? colors.primary;
  const bg = bgIn ?? colors.surface;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      haptics="select"
      hitSlop={6}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon name={icon} size={22} color={color} />
    </PressableScale>
  );
}

export function Card({
  children,
  onPress,
  style,
  accessibilityLabel,
  flat,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  flat?: boolean;
}) {
  const { shadow } = useTheme();
  const styles = useStyles();
  const s = [styles.card, !flat && shadow.md, style];
  if (!onPress) return <View style={s}>{children}</View>;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} scaleTo={0.98} style={s}>
      {children}
    </PressableScale>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
  accessibilityLabel,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: IconName;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const fg = selected ? colors.onPrimary : colors.text;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      haptics="select"
      style={[styles.chip, selected && { backgroundColor: colors.primary, borderColor: colors.primary }]}
    >
      <Row gap={6}>
        {selected ? <Icon name="check" size={16} color={fg} /> : icon ? <Icon name={icon} size={17} color={colors.textMuted} /> : null}
        <AppText variant="small" bold color={fg}>
          {label}
        </AppText>
      </Row>
    </PressableScale>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.chipRow}>{children}</View>;
}

/** Segmented control with a sliding indicator: one choice of 2–3, always visible (recognition over recall). */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ key: K; label: string; icon?: IconName }>;
  value: K;
  onChange: (k: K) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.key === value));
  // The track has 4 px padding on each side; segments share the inner width equally.
  const segW = Math.max(0, width - 8) / options.length;
  const reduce = useReducedMotion();
  const x = useSharedValue(0);
  const lastW = useRef(0);
  useEffect(() => {
    // First layout, rotation and text-size changes place the indicator directly; only a choice slides it.
    if (reduce || lastW.current !== segW) x.value = index * segW;
    else x.value = withSpring(index * segW, SPRING.slide);
    lastW.current = segW;
  }, [index, segW, reduce, x]);
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View accessibilityRole="tablist" style={styles.segment} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && <Animated.View style={[styles.segmentIndicator, { width: segW }, indicator]} />}
      {options.map((o) => {
        const on = o.key === value;
        return (
          <PressableScale
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            haptics="select"
            scaleTo={0.96}
            onPress={() => onChange(o.key)}
            style={styles.segmentItem}
          >
            <Row gap={6} style={{ justifyContent: 'center' }}>
              {/* With three choices there is no room for icons beside longer (Tagalog) labels. */}
              {o.icon && options.length < 3 && <Icon name={o.icon} size={18} color={on ? colors.primary : colors.textMuted} />}
              <AppText variant="small" bold center color={on ? colors.primary : colors.textMuted} numberOfLines={2} style={{ flexShrink: 1 }}>
                {o.label}
              </AppText>
            </Row>
          </PressableScale>
        );
      })}
    </View>
  );
}

type Tone = 'warn' | 'info' | 'alert' | 'success';
const toneLook = (colors: Palette): Record<Tone, { bg: string; fg: string; icon: IconName }> => ({
  warn: { bg: colors.warnBg, fg: colors.warnText, icon: 'alert-outline' },
  info: { bg: colors.primarySoft, fg: colors.primaryDark, icon: 'information-outline' },
  alert: { bg: colors.alertSoft, fg: colors.alertText, icon: 'alert-octagon-outline' },
  success: { bg: colors.successSoft, fg: colors.successText, icon: 'check-circle-outline' },
});

export function Banner({
  text,
  tone = 'warn',
  title,
  action,
}: {
  text: string;
  tone?: Tone;
  title?: string;
  action?: { label: string; onPress: () => void };
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const c = toneLook(colors)[tone];
  return (
    <View style={[styles.banner, { backgroundColor: c.bg }]} accessibilityRole="alert">
      <Icon name={c.icon} size={22} color={c.fg} />
      <View style={{ flex: 1, gap: 2 }}>
        {title && (
          <AppText variant="label" color={c.fg}>
            {title}
          </AppText>
        )}
        {text ? (
          <AppText variant="small" color={c.fg}>
            {text}
          </AppText>
        ) : null}
        {action && (
          <PressableScale accessibilityRole="button" onPress={action.onPress} haptics="select" hitSlop={10} style={{ marginTop: 4 }}>
            <AppText variant="small" bold color={c.fg} style={{ textDecorationLine: 'underline' }}>
              {action.label}
            </AppText>
          </PressableScale>
        )}
      </View>
    </View>
  );
}

export function Field({
  label,
  icon,
  hint,
  error,
  ...props
}: TextInputProps & { label: string; icon?: IconName; hint?: string; error?: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const scale = useTextScale();
  const [focused, setFocused] = useState(false);
  const border = error ? colors.alert : focused ? colors.primary : colors.border;
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="label">{label}</AppText>
      <View style={[styles.input, { borderColor: border }, focused && { backgroundColor: colors.surface }]}>
        {icon && <Icon name={icon} size={20} color={focused ? colors.primary : colors.textMuted} />}
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={hint}
          placeholderTextColor={colors.placeholder}
          {...props}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={[{ flex: 1, fontFamily: FONT.regular, ...NO_OUTLINE, fontSize: 16.5 * scale, color: colors.text, paddingVertical: space(1.5) }, props.style]}
        />
      </View>
      {error ? (
        <AppText variant="small" color={colors.alert}>
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="small" color={colors.textMuted}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

/** Real checkbox semantics for consent (not a toggle chip). */
export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      haptics="select"
      scaleTo={0.99}
      onPress={() => onChange(!checked)}
      style={[styles.checkRow, checked && { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}
    >
      <View style={[styles.checkBox, checked && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
        {checked && <Icon name="check-bold" size={16} color={colors.onPrimary} />}
      </View>
      <AppText style={{ flex: 1 }}>{label}</AppText>
    </PressableScale>
  );
}

/** Settings / list row: icon tile, text, and a right-hand element (chevron by default when pressable). */
export function ListRow({
  icon,
  iconColor: iconColorIn,
  iconBg: iconBgIn,
  title,
  subtitle,
  right,
  onPress,
  danger,
}: {
  icon: IconName;
  iconColor?: string;
  iconBg?: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  danger?: boolean;
}) {
  const { colors } = useTheme();
  const iconColor = iconColorIn ?? colors.primary;
  const iconBg = iconBgIn ?? colors.primarySoft;
  const styles = useStyles();
  const body = (
    <>
      <IconTile name={icon} color={danger ? colors.alert : iconColor} bg={danger ? colors.alertSoft : iconBg} size={40} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="label" color={danger ? colors.alert : colors.text}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="small" color={colors.textMuted}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right ?? (onPress ? <Icon name="chevron-right" size={22} color={colors.textMuted} /> : null)}
    </>
  );
  if (!onPress) return <View style={styles.listRow}>{body}</View>;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title} onPress={onPress} scaleTo={0.985} haptics="select" style={styles.listRow}>
      {body}
    </PressableScale>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: IconName;
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void; icon?: IconName };
}) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: space(1), paddingVertical: space(3), paddingHorizontal: space(2) }}>
      <Float>
        <IconTile name={icon} size={76} round color={colors.primary} bg={colors.primarySoft} />
      </Float>
      <AppText variant="title" center style={{ marginTop: space(1) }}>
        {title}
      </AppText>
      {body ? (
        <AppText center color={colors.textMuted}>
          {body}
        </AppText>
      ) : null}
      {action && <Button kind="secondary" size="md" icon={action.icon} label={action.label} onPress={action.onPress} style={{ marginTop: space(1), alignSelf: 'stretch' }} />}
    </View>
  );
}

export function Badge({ label, color: colorIn, bg: bgIn, icon }: { label: string; color?: string; bg?: string; icon?: IconName }) {
  const { colors } = useTheme();
  const color = colorIn ?? colors.primary;
  const bg = bgIn ?? colors.primarySoft;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' }}>
      {icon && <Icon name={icon} size={14} color={color} />}
      <AppText variant="small" bold color={color}>
        {label}
      </AppText>
    </View>
  );
}

/** Online / offline status: system status is always visible (Nielsen #1). */
export function StatusPill({ online, label, onDark }: { online: boolean; label: string; onDark?: boolean }) {
  const { colors } = useTheme();
  const fg = onDark ? '#FFFFFF' : online ? colors.success : colors.textMuted;
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: radius.pill,
        backgroundColor: onDark ? 'rgba(255,255,255,0.16)' : online ? colors.successSoft : colors.surfaceAlt,
      }}
    >
      {online ? <LiveDot color={onDark ? colors.success : colors.success} size={8} /> : <Icon name="wifi-off" size={14} color={fg} />}
      <AppText variant="small" bold color={fg}>
        {label}
      </AppText>
    </View>
  );
}

/* ───────────────────────── Transport bits ───────────────────────── */

/** Mode icon + label: never colour alone (plan §10.2). */
export function ModeTag({ mode, label }: { mode: Mode; label: string }) {
  const { modeStyle } = useTheme();
  const styles = useStyles();
  const m = modeStyle[mode];
  return (
    <View style={[styles.modeTag, { backgroundColor: m.soft }]}>
      <Icon name={m.icon} size={16} color={m.color} />
      <AppText variant="small" bold color={m.color} numberOfLines={1} style={{ flexShrink: 1 }}>
        {label}
      </AppText>
    </View>
  );
}

export function baryaText(items: BaryaItem[]): string {
  return items.map((i) => `${i.count}×${formatPeso(i.denomination)}`).join(' + ');
}

/** Coins are round and gold, bills are rectangular and green: matches what is in the user's hand. */
function Money({ item }: { item: BaryaItem }) {
  const { colors } = useTheme();
  const bill = item.denomination >= 2000;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <View
        style={
          bill
            ? { minWidth: 52, height: 28, borderRadius: 6, backgroundColor: colors.bill, borderWidth: 1, borderColor: colors.billEdge, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }
            : { minWidth: 34, height: 34, borderRadius: 17, backgroundColor: colors.coin, borderWidth: 1.5, borderColor: colors.coinEdge, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }
        }
      >
        <AppText variant="small" bold color={bill ? colors.billText : colors.coinText}>
          {formatPeso(item.denomination).replace('.00', '')}
        </AppText>
      </View>
      <AppText variant="small" bold color={colors.textMuted}>
        ×{item.count}
      </AppText>
    </View>
  );
}

export function BaryaBox({ rows }: { rows: Array<{ label: string; amount: number; icon?: IconName }> }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  if (!rows.length) return null;
  return (
    <View style={styles.barya}>
      <Row>
        <IconTile name="hand-coin-outline" color={colors.warnText} bg={colors.warnTile} size={36} />
        <AppText variant="label" color={colors.warnText}>
          {t('route.barya')}
        </AppText>
      </Row>
      {rows.map((r, i) => {
        const items = baryaPrep(r.amount);
        return (
          <View key={i} style={{ gap: 6 }} accessible accessibilityLabel={`${r.label}: ${formatPeso(r.amount)}. ${baryaText(items)}`}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row gap={6} style={{ flex: 1 }}>
                {r.icon && <Icon name={r.icon} size={16} color={colors.warnText} />}
                <AppText variant="small" color={colors.warnText} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {r.label}
                </AppText>
              </Row>
              <AppText variant="label" color={colors.warnText}>
                {formatPeso(r.amount)}
              </AppText>
            </Row>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {items.map((it) => (
                <Money key={it.denomination} item={it} />
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

export { haptic };

const useStyles = makeStyles(({ colors, dark }) => ({
  footer: {
    paddingHorizontal: space(2.5),
    paddingTop: space(1.5),
    gap: space(1),
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    boxShadow: '0px -8px 24px rgba(34, 74, 78, 0.07)',
  },
  button: {
    borderRadius: radius.pill,
    paddingHorizontal: space(2.5),
    paddingVertical: space(1.25),
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space(2),
    gap: space(1),
    // Dark surfaces need the hairline; light ones are lifted by their shadow alone.
    borderWidth: dark ? 1 : 0,
    borderColor: colors.border,
  },
  chip: {
    minHeight: TOUCH,
    paddingHorizontal: space(2),
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1) },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.pill,
    padding: 4,
    minHeight: TOUCH + 4,
  },
  segmentIndicator: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    boxShadow: '0px 2px 8px rgba(34, 74, 78, 0.14)',
  },
  segmentItem: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: TOUCH - 4, paddingHorizontal: 4 },
  banner: { flexDirection: 'row', gap: space(1.25), padding: space(1.5), borderRadius: radius.md, alignItems: 'flex-start' },
  input: {
    minHeight: TOUCH_LG,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1),
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingHorizontal: space(1.5),
    backgroundColor: colors.surfaceAlt,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1.5),
    padding: space(1.5),
    minHeight: TOUCH_LG,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  checkBox: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), minHeight: TOUCH_LG + 8, paddingVertical: space(1) },
  modeTag: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, maxWidth: '100%' },
  barya: { backgroundColor: colors.accentSoft, borderRadius: radius.lg, padding: space(2), gap: space(1.5), borderWidth: 1, borderColor: colors.accentBorder },
}));
