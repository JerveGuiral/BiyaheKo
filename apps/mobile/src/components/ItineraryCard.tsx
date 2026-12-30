import { formatPeso } from '@biyaheko/fare-engine';
import { modeName, type Itinerary, type Lang } from '@biyaheko/router-lite';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useFirstRideWait } from '@/lib/waits';
import { space, useTheme } from '@/lib/theme';
import { clockIn, fmtDist } from '@/lib/format';
import { JourneyBar } from './JourneyBar';
import { LiveDot } from './motion';
import { EvidenceBadge, evidenceOf } from './trust';
import { AppText, Badge, Card, Icon, Row } from './ui';

export function transfersLabel(t: TFunction, n: number): string {
  if (n === 0) return t('common.noTransfer');
  return t(n === 1 ? 'common.transfersOne' : 'common.transfersMany', { n });
}

/**
 * One route option. Visual hierarchy: time and fare first (what people compare), then the chain
 * of rides as icons, then the signboards to look for. The whole card is one large touch target.
 */
export function ItineraryCard({
  it,
  cityId,
  lang,
  onPress,
  best,
  why,
  scale,
  index,
}: {
  it: Itinerary;
  cityId: string;
  lang: Lang;
  onPress: () => void;
  best?: string;
  /** Plain reason this option is on top, e.g. "12 min faster than the others". */
  why?: string;
  /** Minutes of the longest option on the page, so all bars can be compared. */
  scale?: number;
  index?: number;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const wait = useFirstRideWait(cityId, it).data;

  const signs = it.legs
    .map((l) => (l.kind === 'ride' ? l.signboard : l.kind === 'tricycle' ? modeName('tricycle', lang) : null))
    .filter(Boolean)
    .join('  →  ');

  // The card is only as sure as its least certain fare.
  const fares = it.legs.flatMap((l) => (l.kind === 'walk' ? [] : [l.fare]));
  const weakest = (['estimate', 'reported', 'official'] as const).map((k) => fares.find((f) => evidenceOf(f) === k)).find(Boolean);
  const arrive = t('plan.arrive', { time: clockIn(it.totalMinutes) });

  const summary = `${it.totalMinutes} ${t('common.min')}, ${formatPeso(it.totalFare)}, ${transfersLabel(t, it.transfers)}. ${arrive}. ${signs}. ${weakest ? t(`trust.${evidenceOf(weakest)}`) : ''}`;
  return (
    <Card onPress={onPress} accessibilityLabel={summary} style={best ? { borderColor: colors.primaryLight, borderWidth: 1.5 } : undefined}>
      {best && (
        <Row gap={space(1)} style={{ flexWrap: 'wrap' }}>
          <Badge label={best} icon="star-four-points" />
          {why ? (
            <AppText variant="small" color={colors.textMuted}>
              {why}
            </AppText>
          ) : null}
        </Row>
      )}
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Row gap={4} style={{ alignItems: 'flex-end' }}>
          <AppText variant="huge">{it.totalMinutes}</AppText>
          <AppText variant="label" color={colors.textMuted} style={{ marginBottom: 4 }}>
            {t('common.min')}
          </AppText>
        </Row>
        <AppText variant="huge" color={colors.primary}>
          {formatPeso(it.totalFare)}
        </AppText>
      </Row>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <AppText variant="small" color={colors.textMuted}>
          {arrive}
        </AppText>
        {weakest && <EvidenceBadge of={weakest} />}
      </Row>

      <JourneyBar legs={it.legs} scale={scale} index={index} />

      <AppText variant="small" bold numberOfLines={2}>
        {signs}
      </AppText>
      <Row gap={space(1.5)} style={{ flexWrap: 'wrap' }}>
        {it.walkMeters > 30 && (
          <Row gap={4}>
            <Icon name="walk" size={16} color={colors.textMuted} />
            <AppText variant="small" color={colors.textMuted}>
              {t('plan.walk', { dist: fmtDist(it.walkMeters) })}
            </AppText>
          </Row>
        )}
        <Row gap={4}>
          <Icon name="swap-horizontal" size={16} color={colors.textMuted} />
          <AppText variant="small" color={colors.textMuted}>
            {transfersLabel(t, it.transfers)}
          </AppText>
        </Row>
        {wait && wait.reports > 0 && (
          <Row gap={6} style={{ flexShrink: 1 }}>
            {wait.confirmed ? <LiveDot color={colors.success} size={8} /> : <Icon name="circle-outline" size={10} color={colors.textMuted} />}
            <AppText variant="small" color={wait.confirmed ? colors.success : colors.textMuted} numberOfLines={1} style={{ flexShrink: 1 }}>
              {t('results.eta', { a: wait.etaMinMin, b: wait.etaMaxMin })}
              {wait.confirmed ? '' : ` · ${t('results.unconfirmed')}`}
            </AppText>
          </Row>
        )}
      </Row>
    </Card>
  );
}
