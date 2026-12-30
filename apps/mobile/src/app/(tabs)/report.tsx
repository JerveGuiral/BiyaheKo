import { formatPeso } from '@biyaheko/fare-engine';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Appear, PressableScale } from '@/components/motion';
import { AppText, Badge, EmptyState, Icon, Row, Screen, ScreenHeader, SectionTitle } from '@/components/ui';
import { useOnline } from '@/lib/network';
import { flushReports, refreshMyReports, useReportQueue } from '@/lib/reportQueue';
import { makeStyles, radius, space, useTheme, type IconName, type Palette } from '@/lib/theme';

/** Where a report is on its way to the LGU: the tracker shows the path, not just a word. */
const TRACK = ['submitted', 'in_review', 'forwarded_to_lgu', 'action_taken'] as const;
const STAGE: Record<string, number> = {
  draft: -1,
  queued: -1,
  submitted: 0,
  auto_checked: 0,
  in_review: 1,
  forwarded_to_lgu: 2,
  action_taken: 3,
  no_action: 3,
};
const statusLook = (colors: Palette): Record<string, { color: string; bg: string; icon: IconName }> => ({
  queued: { color: colors.textMuted, bg: colors.surfaceAlt, icon: 'cloud-upload-outline' },
  action_taken: { color: colors.success, bg: colors.successSoft, icon: 'check-decagram' },
  forwarded_to_lgu: { color: colors.primary, bg: colors.primarySoft, icon: 'office-building-outline' },
  rejected: { color: colors.alert, bg: colors.alertSoft, icon: 'close-circle-outline' },
  failed: { color: colors.alert, bg: colors.alertSoft, icon: 'alert-circle-outline' },
  merged: { color: colors.textMuted, bg: colors.surfaceAlt, icon: 'call-merge' },
});

/** Reports tab: new report + "My reports" with live status (UC11). */
export default function ReportTab() {
  const { colors, shadow } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const online = useOnline();
  const items = useReportQueue((s) => s.items);

  useFocusEffect(
    useCallback(() => {
      if (online) void flushReports().then(refreshMyReports).catch(() => undefined);
    }, [online]),
  );

  return (
    <Screen top inTabs>
      <ScreenHeader title={t('report.title')} />

      <Appear>
        <PressableScale accessibilityRole="button" accessibilityLabel={`${t('report.overTitle')} ${t('report.newReport')}`} onPress={() => router.push('/report-new')}>
          <LinearGradient colors={[colors.alertSoft, colors.washWarm]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.cta, shadow.md]}>
            <View style={styles.ctaIcon}>
              <Icon name="bullhorn" size={28} color={colors.onAlert} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="title">
                {t('report.overTitle')}
              </AppText>
              <AppText variant="small" color={colors.textMuted}>
                {t('report.overBody')}
              </AppText>
            </View>
            <Icon name="arrow-right" size={24} color={colors.alert} />
          </LinearGradient>
        </PressableScale>
      </Appear>

      <SectionTitle>{t('report.mine')}</SectionTitle>
      {items.length === 0 && (
        <EmptyState
          icon="clipboard-text-outline"
          title={t('report.none')}
          body={t('me.noLogin')}
        />
      )}

      {items.map((r, i) => {
        const status = r.state === 'sent' ? (r.server?.status ?? 'submitted') : r.state;
        const st = statusLook(colors)[status] ?? { color: colors.primary, bg: colors.primarySoft, icon: 'progress-clock' as IconName };
        const stage = STAGE[status];
        return (
          <Appear key={r.clientUuid} index={i}>
            <View style={[styles.report, shadow.sm]} accessible accessibilityLabel={`${r.body.vehicleNo}, ${t('report.statusTitle')}: ${t(`status.${status}`)}`}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Row gap={6}>
                  <Icon name="rickshaw" size={20} color={colors.textMuted} />
                  <AppText variant="label">{r.server?.vehicleNoMasked ?? r.body.vehicleNo}</AppText>
                </Row>
                <AppText variant="small" color={colors.textMuted}>
                  #{(r.server?.id ?? r.clientUuid).slice(0, 4).toUpperCase()} · {new Date(r.createdAt).toLocaleDateString()}
                </AppText>
              </Row>
              {r.body.fareCharged !== undefined && r.body.fareOfficial !== undefined && (
                <Row gap={6}>
                  <AppText variant="small" color={colors.textMuted}>
                    {t('report.charged')}
                  </AppText>
                  <AppText variant="small" bold color={colors.alert}>
                    {formatPeso(r.body.fareCharged)}
                  </AppText>
                  <AppText variant="small" color={colors.textMuted}>
                    · {t('report.officialFare')}
                  </AppText>
                  <AppText variant="small" bold>
                    {formatPeso(r.body.fareOfficial)}
                  </AppText>
                </Row>
              )}
              <Badge label={t(`status.${status}`)} color={st.color} bg={st.bg} icon={st.icon} />
              {stage !== undefined && stage >= 0 && <Tracker stage={stage} />}
            </View>
          </Appear>
        );
      })}
    </Screen>
  );
}

function Tracker({ stage }: { stage: number }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 4 }} importantForAccessibility="no-hide-descendants">
      {TRACK.map((s, i) => {
        const done = i <= stage;
        return (
          <View key={s} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <Row gap={0} style={{ width: '100%' }}>
              <View style={[styles.bar, { backgroundColor: i === 0 ? 'transparent' : done ? colors.primary : colors.border }]} />
              <View style={[styles.stageDot, done && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                {done && <Icon name="check" size={12} color="#fff" />}
              </View>
              <View style={[styles.bar, { backgroundColor: i === TRACK.length - 1 ? 'transparent' : i < stage ? colors.primary : colors.border }]} />
            </Row>
            <AppText variant="small" center color={done ? colors.text : colors.textMuted} numberOfLines={2}>
              {t(`status.${s}`)}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  cta: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), padding: space(2.5), borderRadius: radius.xl },
  ctaIcon: { width: 56, height: 56, borderRadius: 20, backgroundColor: colors.alert, alignItems: 'center', justifyContent: 'center' },
  report: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space(2), gap: space(1) },
  bar: { flex: 1, height: 3, borderRadius: 2 },
  stageDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
