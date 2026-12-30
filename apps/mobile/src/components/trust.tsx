import type { FareEvidence, FareProvenance } from '@biyaheko/fare-engine';
import type { Route } from '@biyaheko/router-lite';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';
import { space, useTheme, type IconName } from '@/lib/theme';
import { PressableScale } from './motion';
import { AppText, Badge, Icon, Row } from './ui';

/** Numbers without evidence are treated as an estimate, never as official. */
export function evidenceOf(p: FareProvenance): FareEvidence {
  return p.evidence ?? 'estimate';
}

const ICON: Record<FareEvidence, IconName> = { official: 'shield-check', reported: 'newspaper-variant-outline', estimate: 'approximately-equal' };

export function useDateLabel() {
  const { i18n } = useTranslation();
  return (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    if (!y || !m || !d) return iso;
    // Hermes has no Cebuano month names on every phone; Filipino ones are understood.
    return new Date(y, m - 1, d).toLocaleDateString(i18n.language === 'en' ? 'en-PH' : 'fil-PH', { day: 'numeric', month: 'short', year: 'numeric' });
  };
}

/** How far a fare can be trusted: icon, word and colour together. */
export function EvidenceBadge({ of: p }: { of: FareProvenance }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const kind = evidenceOf(p);
  const look = {
    official: { color: colors.successText, bg: colors.successSoft },
    reported: { color: colors.primaryDark, bg: colors.primarySoft },
    estimate: { color: colors.warnText, bg: colors.warnBg },
  }[kind];
  return <Badge label={t(`trust.${kind}`)} icon={ICON[kind]} color={look.color} bg={look.bg} />;
}

/** The badge with what it means, when it was checked, and a link to the page it came from. */
export function EvidenceNote({ of: p, source }: { of: FareProvenance; source: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const date = useDateLabel();
  const kind = evidenceOf(p);
  const url = p.sourceUrl;
  return (
    <View style={{ gap: 6 }}>
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        <EvidenceBadge of={p} />
        {p.checkedAt ? (
          <AppText variant="small" color={colors.textMuted}>
            {t('trust.checked', { date: date(p.checkedAt) })}
          </AppText>
        ) : null}
      </Row>
      <AppText variant="small" color={colors.textMuted}>
        {t(`trust.${kind}Body`)}
      </AppText>
      <AppText variant="small" color={colors.textMuted}>
        {source}
      </AppText>
      {url && kind !== 'estimate' ? (
        <PressableScale accessibilityRole="link" onPress={() => void Linking.openURL(url)} haptics="select" hitSlop={8} style={{ alignSelf: 'flex-start', paddingVertical: space(0.75) }}>
          <Row gap={6}>
            <Icon name="open-in-new" size={16} color={colors.primary} />
            <AppText variant="small" bold color={colors.primary}>
              {t('trust.openSource')}
            </AppText>
          </Row>
        </PressableScale>
      ) : null}
    </View>
  );
}

/** Translation key for how well a route is known. Survey-checked routes show their date instead. */
export function routeTrustKey(source: Route['source']): 'trust.routeSample' | 'trust.routeOsm' | 'trust.routeReported' {
  return source === 'osm' ? 'trust.routeOsm' : source === 'reported' ? 'trust.routeReported' : 'trust.routeSample';
}
