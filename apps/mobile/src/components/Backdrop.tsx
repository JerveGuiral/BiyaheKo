import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { useTheme } from '@/lib/theme';

/**
 * The background of every screen: a pale wash that fades into the page, with one cool and one warm glow
 * drifting slowly behind the cards. It sits behind the content, so it is drawn once and only moved.
 */
export function Backdrop() {
  const { colors, dark } = useTheme();
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: colors.bg }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <LinearGradient colors={[colors.wash, colors.bg]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 380 }} />
      <Glow id="warm" color={colors.washWarm} size={420} top={60} right={-200} dx={-26} dy={30} seconds={16} opacity={dark ? 0.7 : 0.95} />
      <Glow id="cool" color={colors.wash} size={460} top={420} left={-230} dx={30} dy={-26} seconds={20} opacity={0.9} />
    </View>
  );
}

function Glow({ id, color, size, dx, dy, seconds, opacity, ...pos }: { id: string; color: string; size: number; dx: number; dy: number; seconds: number; opacity: number; top: number; left?: number; right?: number }) {
  const reduce = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!reduce) v.value = withRepeat(withTiming(1, { duration: seconds * 1000, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [reduce, seconds, v]);
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: v.value * dx }, { translateY: v.value * dy }] }));
  // Gradient ids are shared by the whole page on web, so the colour is part of the id.
  const gid = `${id}${color.slice(1)}`;
  return (
    <Animated.View style={[{ position: 'absolute', width: size, height: size }, pos, move]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={gid} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={color} stopOpacity={opacity} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={50} cy={50} r={50} fill={`url(#${gid})`} />
      </Svg>
    </Animated.View>
  );
}
