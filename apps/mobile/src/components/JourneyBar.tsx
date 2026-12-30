import type { Leg } from '@biyaheko/router-lite';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { legMinutes } from '@/lib/format';
import { useTheme } from '@/lib/theme';
import { DUR, EASE } from './motion';
import { AppText, Icon } from './ui';

const MIN_SEGMENT = 34;

/**
 * A trip drawn to scale in minutes: walks are pale, rides carry their vehicle's colour and icon. Every
 * option on the results page shares `scale` (the longest trip), so a shorter bar is a shorter trip.
 * The numbers are also in the card's spoken summary.
 */
export function JourneyBar({ legs, scale, index = 0 }: { legs: Leg[]; scale?: number; index?: number }) {
  const { colors, modeStyle } = useTheme();
  const reduce = useReducedMotion();
  const total = legs.reduce((s, l) => s + legMinutes(l), 0);
  const p = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    p.value = reduce ? 1 : withDelay(100 + Math.min(index, 4) * 60, withTiming(1, { duration: DUR.slow + 120, easing: EASE.out }));
  }, [reduce, index, p]);
  const grow = useAnimatedStyle(() => ({ opacity: Math.min(1, p.value * 2), transform: [{ scaleX: 0.25 + p.value * 0.75 }] }));
  const share = scale ? Math.min(1, total / scale) : 1;
  return (
    <View style={{ height: 36, borderRadius: 18, backgroundColor: scale ? colors.surfaceAlt : 'transparent' }} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[{ flexDirection: 'row', gap: 3, height: 36, width: `${share * 100}%`, minWidth: legs.length * (MIN_SEGMENT + 3), transformOrigin: 'left' }, grow]}>
        {legs.map((l, i) => {
          const look = modeStyle[l.kind === 'ride' ? l.mode : l.kind];
          const walk = l.kind === 'walk';
          const minutes = Math.max(1, Math.round(legMinutes(l)));
          return (
            <View
              key={i}
              style={{
                flexGrow: Math.max(1, legMinutes(l)),
                flexBasis: 0,
                minWidth: MIN_SEGMENT,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 3,
                borderTopLeftRadius: i === 0 ? 18 : 7,
                borderBottomLeftRadius: i === 0 ? 18 : 7,
                borderTopRightRadius: i === legs.length - 1 ? 18 : 7,
                borderBottomRightRadius: i === legs.length - 1 ? 18 : 7,
                backgroundColor: walk ? colors.primarySoft : look.solid,
              }}
            >
              <Icon name={look.icon} size={walk ? 16 : 19} color={walk ? colors.textMuted : '#fff'} />
              {legMinutes(l) / total > 0.24 && (
                <AppText variant="small" bold color={walk ? colors.textMuted : '#fff'} numberOfLines={1}>
                  {minutes}
                </AppText>
              )}
            </View>
          );
        })}
      </Animated.View>
    </View>
  );
}
