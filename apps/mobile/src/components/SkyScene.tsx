import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { useTheme, type Sky, type SkyPhase } from '@/lib/theme';
import { Jeepney } from './Jeepney';

export function skyPhase(d = new Date()): SkyPhase {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 5 && h < 8) return 'dawn';
  if (h >= 8 && h < 16.5) return 'day';
  if (h >= 16.5 && h < 18.5) return 'dusk';
  return 'night';
}

const LAND_H = 120;

/**
 * The header picture: the sky at this hour, Mount Apo, and a jeepney that drives in and stops.
 * Decoration only, so screen readers skip it. The jeep moves once; after that only two clouds drift,
 * slowly, and nothing moves when the phone asks for less motion.
 */
export function SkyScene({ phase = skyPhase(), jeepAt = 0.56, lift = 0, style }: { phase?: SkyPhase; jeepAt?: number; /** Raises the ground, so a card may overlap the road without hiding the jeepney. */ lift?: number; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const sky = theme.sky[phase];
  const [w, setW] = useState(0);
  return (
    <View
      style={[StyleSheet.absoluteFill, { overflow: 'hidden' }, style]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
    >
      <LinearGradient colors={sky.stops} style={StyleSheet.absoluteFill} />
      {w > 0 && (
        <>
          <Cloud sky={sky} size={92} bottom={LAND_H - 8 + lift} from={w * 0.06} travel={26} seconds={13} />
          <Cloud sky={sky} size={64} bottom={LAND_H + 22 + lift} from={w * 0.62} travel={-20} seconds={17} />
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: lift + 1, backgroundColor: sky.road }} />
          <Land w={w} sky={sky} phase={phase} lift={lift} />
          <DrivingJeep w={w} at={jeepAt} lift={lift} />
        </>
      )}
    </View>
  );
}

function Land({ w, sky, phase, lift }: { w: number; sky: Sky; phase: SkyPhase; lift: number }) {
  return (
    <Svg width={w} height={LAND_H} viewBox="0 0 390 120" preserveAspectRatio="xMidYMax slice" style={{ position: 'absolute', bottom: lift }}>
      <Circle cx={312} cy={phase === 'day' ? 22 : 40} r={19} fill={sky.sun} />
      {phase === 'night' && <Circle cx={304} cy={35} r={16} fill={sky.stops[1]} />}
      {/* Mount Apo, then the hills in front of it */}
      <Path d="M58 104 L142 44 Q152 35 160 41 L170 47 Q177 40 186 47 L272 104 Z" fill={sky.far} />
      <Path d="M0 88 Q48 62 104 80 T214 78 T318 72 T390 80 V120 H0 Z" fill={sky.mid} />
      <Path d="M0 98 Q70 84 150 95 T300 91 T390 96 V120 H0 Z" fill={sky.near} />
      <Palm x={34} y={96} h={34} color={sky.near} />
      <Palm x={52} y={97} h={24} color={sky.near} />
      <Palm x={364} y={95} h={30} color={sky.near} />
      <Rect x={0} y={106} width={390} height={14} fill={sky.road} />
      {[12, 72, 132, 192, 252, 312, 372].map((x) => (
        <Rect key={x} x={x} y={112} width={24} height={2} rx={1} fill={sky.cloud} opacity={0.65} />
      ))}
    </Svg>
  );
}

function Palm({ x, y, h, color }: { x: number; y: number; h: number; color: string }) {
  const s = h / 34;
  const top = -h;
  return (
    <G x={x} y={y}>
      <Path d={`M0 0 Q${3 * s} ${top / 2} ${1 * s} ${top}`} stroke={color} strokeWidth={2.6 * s} fill="none" strokeLinecap="round" />
      {[[-15, 4], [-11, -7], [1, -11], [13, -6], [16, 5]].map(([dx, dy]) => (
        <Path key={dx} d={`M${s} ${top} Q${(dx! * s) / 2} ${top + (dy! - 7) * s} ${dx! * s} ${top + dy! * s}`} stroke={color} strokeWidth={3.4 * s} fill="none" strokeLinecap="round" />
      ))}
    </G>
  );
}

function Cloud({ sky, size, bottom, from, travel, seconds }: { sky: Sky; size: number; bottom: number; from: number; travel: number; seconds: number }) {
  const reduce = useReducedMotion();
  const x = useSharedValue(0);
  useEffect(() => {
    if (!reduce) x.value = withRepeat(withTiming(travel, { duration: seconds * 1000, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [reduce, travel, seconds, x]);
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: from, bottom }, move]}>
      <Svg width={size} height={size * 0.36} viewBox="0 0 100 36">
        <Path d="M16 36a14 14 0 0 1 1-28 20 20 0 0 1 37-1 15 15 0 0 1 24 8 11 11 0 0 1 6 21z" fill={sky.cloud} opacity={0.85} />
      </Svg>
    </Animated.View>
  );
}

const JEEP_W = 84;

function DrivingJeep({ w, at, lift }: { w: number; at: number; lift: number }) {
  const reduce = useReducedMotion();
  const stop = w * at;
  const x = useSharedValue(reduce ? stop : -JEEP_W);
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      x.value = stop;
      return;
    }
    x.value = withDelay(150, withTiming(stop, { duration: 1900, easing: Easing.bezier(0.16, 0.8, 0.3, 1) }));
    // A few bumps on the road while it rolls in, then it rests.
    y.value = withDelay(150, withSequence(withRepeat(withSequence(withTiming(-1.6, { duration: 110 }), withTiming(0, { duration: 130 })), 6), withTiming(0, { duration: 80 })));
  }, [reduce, stop, x, y]);
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, bottom: 7 + lift }, move]}>
      <Jeepney width={JEEP_W} />
    </Animated.View>
  );
}
