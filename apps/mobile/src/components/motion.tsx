import * as Haptics from 'expo-haptics';
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type DimensionValue, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { radius, useTheme } from '@/lib/theme';

/**
 * Motion rules: animation only explains a change (something appeared, moved, was pressed or needs
 * attention); it never blocks input; and it is off when the phone's "Remove animations / Reduce
 * motion" setting is on. Only transform and opacity are animated in lists, so budget phones keep up.
 * Every screen uses these durations and springs, so the whole app moves the same way.
 */
export const DUR = { press: 90, fast: 150, base: 240, slow: 360 } as const;
export const EASE = {
  /** Entering or changing place: fast start, soft landing (Material "emphasized decelerate"). */
  out: Easing.bezier(0.05, 0.7, 0.1, 1),
  /** Leaving: gets out of the way. */
  in: Easing.bezier(0.3, 0, 0.8, 0.15),
  inOut: Easing.inOut(Easing.quad),
} as const;
export const SPRING = {
  /** Sliding indicators and pills: quick, no visible wobble. */
  slide: { damping: 24, stiffness: 260, mass: 0.9 },
  /** Release of a pressed control. `mass` is always set: Reanimated 4 defaults to 4, which wobbles. */
  press: { damping: 28, stiffness: 340, mass: 1 },
  /** Something arriving that deserves attention (stop alert, trip finished): one small overshoot. */
  pop: { damping: 18, stiffness: 240, mass: 1 },
} as const;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type HapticKind = 'light' | 'select' | 'none';

export function haptic(kind: HapticKind) {
  if (kind === 'light') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  else if (kind === 'select') void Haptics.selectionAsync();
}

/** A Pressable that gently shrinks while pressed: immediate, physical feedback. */
export function PressableScale({
  children,
  style,
  scaleTo = 0.97,
  haptics = 'light',
  onPress,
  disabled,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  haptics?: HapticKind;
}) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        if (!reduce) scale.value = withTiming(scaleTo, { duration: DUR.press });
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (!reduce) scale.value = withSpring(1, SPRING.press);
        rest.onPressOut?.(e);
      }}
      onPress={(e) => {
        haptic(haptics);
        onPress?.(e);
      }}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}

/** Content that slides up into place; `index` staggers lists so the eye can follow the order. */
export function Appear({
  children,
  index = 0,
  style,
  delay = 0,
}: {
  children: ReactNode;
  index?: number;
  style?: StyleProp<ViewStyle>;
  delay?: number;
}) {
  return (
    <Animated.View
      entering={FadeInDown.duration(DUR.base)
        // The whole list is in place within about 400 ms, however long it is.
        .delay(delay + Math.min(index, 4) * 30)
        .easing(EASE.out)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

/** A soft "breathing" loop for the stop alert. Static when motion is reduced. */
export function Pulse({
  children,
  style,
  active = true,
  min = 0.92,
  max = 1.06,
  duration = 700,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  active?: boolean;
  min?: number;
  max?: number;
  duration?: number;
}) {
  const reduce = useReducedMotion();
  const v = useSharedValue(1);
  useEffect(() => {
    if (!active || reduce) {
      v.value = withTiming(1, { duration: DUR.fast });
      return;
    }
    v.value = withRepeat(
      withSequence(withTiming(max, { duration, easing: EASE.inOut }), withTiming(min, { duration, easing: EASE.inOut })),
      -1,
      true,
    );
  }, [active, reduce, min, max, duration, v]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: v.value }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** An expanding, fading ring behind a dot: "this is live". */
export function LiveDot({ color, size = 10 }: { color: string; size?: number }) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    p.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1, false);
  }, [reduce, p]);
  const ring = useAnimatedStyle(() => ({
    opacity: 0.55 * (1 - p.value),
    transform: [{ scale: 1 + p.value * 1.6 }],
  }));
  const dot = { width: size, height: size, borderRadius: size / 2, backgroundColor: color };
  return (
    <View style={{ width: size, height: size }}>
      {!reduce && <Animated.View style={[dot, { position: 'absolute' }, ring]} />}
      <View style={dot} />
    </View>
  );
}

/** A gentle up-and-down float, used for intro illustrations only. */
export function Float({ children, style, distance = 6 }: { children: ReactNode; style?: StyleProp<ViewStyle>; distance?: number }) {
  const reduce = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    y.value = withRepeat(
      withSequence(
        withTiming(-distance, { duration: 1600, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1600, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
  }, [reduce, distance, y]);
  const animated = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** Animated horizontal progress bar (0–1). */
export function ProgressBar({ value, color, track, height = 6 }: { value: number; color: string; track: string; height?: number }) {
  const w = useSharedValue(value);
  useEffect(() => {
    w.value = withTiming(Math.max(0, Math.min(1, value)), { duration: DUR.slow, easing: EASE.out });
  }, [value, w]);
  // scaleX instead of width: no layout work on every frame.
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(0.001, w.value) }] }));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      style={{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }}
    >
      <Animated.View style={[{ height, width: '100%', borderRadius: height, backgroundColor: color, transformOrigin: 'left' }, fill]} />
    </View>
  );
}

/** The timeline line between two steps: it draws downward in travel order. */
export function DrawRail({ color, index, dashed }: { color: string; index: number; dashed?: boolean }) {
  const reduce = useReducedMotion();
  const p = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    p.value = reduce ? 1 : withDelay(80 + Math.min(index, 4) * 40, withTiming(1, { duration: DUR.base, easing: EASE.out }));
  }, [reduce, index, p]);
  const style = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ scaleY: p.value }] }));
  return (
    <Animated.View
      style={[
        { flex: 1, minHeight: 16, marginVertical: 4, alignSelf: 'center', transformOrigin: 'top' },
        dashed ? { width: 0, borderLeftWidth: 3, borderStyle: 'dotted', borderColor: color } : { width: 4, borderRadius: 2, backgroundColor: color },
        style,
      ]}
    />
  );
}

/** Placeholder with the shape of the content that is loading, so nothing jumps when it arrives. */
export function Skeleton({ width = '100%', height = 16, round = radius.sm }: { width?: DimensionValue; height?: number; round?: number }) {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!reduce) v.value = withRepeat(withTiming(1, { duration: 800, easing: EASE.inOut }), -1, true);
  }, [reduce, v]);
  const shine = useAnimatedStyle(() => ({ opacity: v.value }));
  return (
    <View style={{ width, height, borderRadius: round, backgroundColor: colors.skeleton, overflow: 'hidden' }} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.skeletonShine }, shine]} />
    </View>
  );
}

const CONFETTI = ['#F6C762', '#5FA3A5', '#6FB08A', '#D9705C', '#F0A871'];

/** One short burst when you arrive. Plays once, ignores touches, and is skipped with reduced motion. */
export function Celebrate({ count = 18 }: { count?: number }) {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]} importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, i) => (
        <Confetto key={i} i={i} count={count} />
      ))}
    </View>
  );
}

function Confetto({ i, count }: { i: number; count: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(180, withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }));
  }, [p]);
  const angle = (i / count) * Math.PI * 2;
  const reach = 90 + (i % 4) * 24;
  const style = useAnimatedStyle(() => ({
    opacity: p.value === 0 ? 0 : 1 - Math.max(0, p.value - 0.6) / 0.4,
    transform: [
      { translateX: Math.cos(angle) * reach * p.value },
      { translateY: Math.sin(angle) * reach * p.value + 70 * p.value * p.value },
      { rotate: `${(i % 2 ? 1 : -1) * 260 * p.value}deg` },
    ],
  }));
  return (
    <Animated.View
      style={[{ position: 'absolute', width: i % 3 === 0 ? 8 : 10, height: i % 3 === 0 ? 8 : 5, borderRadius: i % 3 === 0 ? 4 : 1.5, backgroundColor: CONFETTI[i % CONFETTI.length] }, style]}
    />
  );
}
