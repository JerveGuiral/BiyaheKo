import type { LatLng } from '@biyaheko/router-lite';
import { forwardRef, useImperativeHandle, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { AppText, Icon } from '../ui';
import type { RouteMapHandle, RouteMapProps } from './types';

const MAX_SEGMENTS = 80;

/**
 * The route drawn to scale on a plain background, with no streets. Used where Google Maps cannot run:
 * the web preview, and an installed Android app built without a Google Maps key.
 */
export const SchematicMap = forwardRef<RouteMapHandle, RouteMapProps>(function SchematicMap(
  { lines = [], pins = [], follow, padding = { top: 40, right: 40, bottom: 40, left: 40 }, style, accessibilityLabel },
  ref,
) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [box, setBox] = useState({ w: 0, h: 0 });
  useImperativeHandle(ref, () => ({ fit: () => undefined, centerOn: () => undefined }));

  // One scale for both directions, so the shape of the trip is right.
  const pts = [...lines.flatMap((l) => l.points), ...pins.map((p) => p.point), ...(follow ? [follow.position] : [])];
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const midLng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
  const cos = Math.cos((midLat * Math.PI) / 180);
  // The note sits in the top corner, so the drawing starts below it.
  const w = Math.max(40, box.w - padding.left - padding.right);
  const h = Math.max(40, box.h - padding.top - padding.bottom - 24);
  const scale = Math.min(w / Math.max(1e-4, (Math.max(...lngs) - Math.min(...lngs)) * cos), h / Math.max(1e-4, Math.max(...lats) - Math.min(...lats)));
  const at = (p: LatLng) => ({
    x: padding.left + w / 2 + (p.lng - midLng) * cos * scale,
    y: padding.top + 24 + h / 2 - (p.lat - midLat) * scale,
  });

  return (
    <View
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={[{ flex: 1, backgroundColor: colors.mapBg, overflow: 'hidden' }, style]}
    >
      {box.w > 0 && pts.length > 0 && (
        <>
          {lines.flatMap((l) => {
            const step = Math.max(1, Math.ceil(l.points.length / MAX_SEGMENTS));
            const kept = l.points.filter((_, i) => i % step === 0 || i === l.points.length - 1).map(at);
            const color = l.dim ? colors.borderStrong : l.color;
            const width = l.dashed ? 3 : (l.width ?? 6);
            return kept.slice(1).map((b, i) => {
              const a = kept[i]!;
              const len = Math.hypot(b.x - a.x, b.y - a.y);
              return (
                <View
                  key={`${l.id}-${i}`}
                  style={{
                    position: 'absolute',
                    left: (a.x + b.x) / 2 - (len + width) / 2,
                    top: (a.y + b.y) / 2 - width / 2,
                    width: len + width,
                    height: width,
                    borderRadius: width / 2,
                    backgroundColor: color,
                    transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }],
                  }}
                />
              );
            });
          })}
          {pins.map((p) => {
            const c = at(p.point);
            const end = p.kind === 'destination';
            const size = end ? 34 : 18;
            return (
              <View key={p.id} style={{ position: 'absolute', left: c.x - size / 2, top: end ? c.y - size : c.y - size / 2 }}>
                {end ? (
                  <Icon name="map-marker" size={size} color={colors.alert} />
                ) : (
                  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#fff', borderWidth: 4, borderColor: p.color ?? colors.primary }} />
                )}
              </View>
            );
          })}
          {follow && (
            <View style={{ position: 'absolute', left: at(follow.position).x - 11, top: at(follow.position).y - 11, width: 22, height: 22, borderRadius: 11, backgroundColor: '#1A73E8', borderWidth: 3, borderColor: '#fff' }} />
          )}
        </>
      )}
      <View style={{ position: 'absolute', top: Math.max(8, padding.top - 24), left: 12, right: 12, flexDirection: 'row', gap: 4, alignItems: 'center' }}>
        <Icon name="map-outline" size={14} color={colors.textMuted} />
        <AppText variant="small" color={colors.textMuted} style={{ flexShrink: 1 }}>
          {t('map.schematic')}
        </AppText>
      </View>
    </View>
  );
});
