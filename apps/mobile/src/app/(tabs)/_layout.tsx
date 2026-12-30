import { Redirect, Tabs } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressableScale, SPRING } from '@/components/motion';
import { Icon } from '@/components/ui';
import { useSettings } from '@/lib/store';
import { FONT, makeStyles, TAB_BAR, tabBarBottom, useTheme, type IconName } from '@/lib/theme';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const ICONS: Record<string, [IconName, IconName]> = {
  index: ['map-marker-path', 'map-marker-path'],
  fares: ['cash-multiple', 'cash-multiple'],
  live: ['broadcast', 'broadcast'],
  report: ['bullhorn-outline', 'bullhorn'],
  me: ['account-circle-outline', 'account-circle'],
};

/**
 * One tab. The icon fills and hops once when chosen, and the label turns bold, so state never relies on
 * colour alone. Sizes are fixed here (not inherited), so icons and labels can never overlap.
 */
function TabItem({ label, icon, iconActive, focused, onPress, onLongPress }: { label: string; icon: IconName; iconActive: IconName; focused: boolean; onPress: () => void; onLongPress: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const reduce = useReducedMotion();
  const y = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (focused && !first.current && !reduce) y.value = withSequence(withTiming(-4, { duration: 110 }), withSpring(0, SPRING.pop));
    first.current = false;
  }, [focused, reduce, y]);
  const hop = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <PressableScale
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      haptics="select"
      scaleTo={0.94}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.item}
    >
      <Animated.View style={[styles.iconBox, hop]}>
        <Icon name={focused ? iconActive : icon} size={23} color={focused ? colors.primary : colors.textMuted} />
      </Animated.View>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.label, { color: focused ? colors.primary : colors.textMuted, fontFamily: focused ? FONT.bold : FONT.semibold }]}>
        {label}
      </Text>
    </PressableScale>
  );
}

const PILL_W = 54;

/** A floating bar: content scrolls under it, and one pill slides to the chosen tab. */
function TabBar({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  const lastW = useRef(0);
  const tabW = w / state.routes.length;
  useEffect(() => {
    if (!w) return;
    const to = state.index * tabW + (tabW - PILL_W) / 2;
    x.value = reduce || lastW.current !== w ? to : withSpring(to, SPRING.slide);
    lastW.current = w;
  }, [state.index, tabW, w, reduce, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const bottom = tabBarBottom(insets.bottom);
  return (
    <>
      {/* Content fades out behind the bar, so nothing half-readable sits next to it. */}
      <LinearGradient colors={[`${colors.bg}00`, colors.bg, colors.bg]} locations={[0, 0.62, 1]} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: bottom + TAB_BAR + 20 }} />
      <View style={[styles.bar, { bottom }]} accessibilityRole="tablist">
        <View style={styles.inner} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          {w > 0 && <Animated.View style={[styles.pill, pill]} />}
          {state.routes.map((route, i) => {
            const focused = state.index === i;
            const { options } = descriptors[route.key]!;
            const [icon, iconActive] = ICONS[route.name] ?? ['circle-outline', 'circle'];
            return (
              <TabItem
                key={route.key}
                label={String(options.title ?? route.name)}
                icon={icon}
                iconActive={iconActive}
                focused={focused}
                onPress={() => {
                  const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (!focused && !e.defaultPrevented) navigateToTab(route.key);
                }}
                onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              />
            );
          })}
        </View>
      </View>
    </>
  );
}

/** Five bottom tabs in the thumb zone (plan §5.4, §10.3). */
export default function TabsLayout() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const onboarded = useSettings((s) => s.onboarded);
  if (!onboarded) return <Redirect href="/onboarding" />;

  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}>
      <Tabs.Screen name="index" options={{ title: t('tabs.trip') }} />
      <Tabs.Screen name="fares" options={{ title: t('tabs.fares') }} />
      <Tabs.Screen name="live" options={{ title: t('tabs.live') }} />
      <Tabs.Screen name="report" options={{ title: t('tabs.report') }} />
      <Tabs.Screen name="me" options={{ title: t('tabs.me') }} />
    </Tabs>
  );
}

const useStyles = makeStyles(({ colors, dark }) => ({
  bar: {
    position: 'absolute',
    left: 16,
    right: 16,
    height: TAB_BAR,
    borderRadius: 26,
    backgroundColor: colors.surface,
    borderWidth: dark ? 1 : 0,
    borderColor: colors.border,
    boxShadow: dark ? '0px 8px 24px rgba(0, 0, 0, 0.4)' : '0px 8px 28px rgba(34, 74, 78, 0.16)',
  },
  inner: { flex: 1, flexDirection: 'row', marginHorizontal: 6 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  iconBox: { width: PILL_W, height: 30, alignItems: 'center', justifyContent: 'center' },
  pill: { position: 'absolute', top: 9, left: 0, width: PILL_W, height: 30, borderRadius: 15, backgroundColor: colors.primarySoft },
  label: { fontSize: 11.5, lineHeight: 16, textAlign: 'center' },
}));
