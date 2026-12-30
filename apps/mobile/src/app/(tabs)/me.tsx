import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DiscountType } from '@biyaheko/fare-engine';
import type { PackManifest } from '@biyaheko/shared-types';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, Switch, View } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';
import { skyPhase } from '@/components/SkyScene';
import { Appear } from '@/components/motion';
import { OptionGrid } from '@/components/pickers';
import { AppText, Banner, Button, Icon, IconButton, ListRow, Row, Screen, ScreenHeader, Segmented } from '@/components/ui';
import { api, errorKey } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { LANG_LABELS, type Lang } from '@/lib/i18n';
import { CITY_LIST, getPack, packSizeLabel } from '@/lib/pack';
import { useReportQueue } from '@/lib/reportQueue';
import { useSettings, type ThemePref } from '@/lib/store';
import { makeStyles, radius, space, themes, useTheme, type IconName } from '@/lib/theme';

const DISCOUNTS: Array<[DiscountType, IconName]> = [
  ['none', 'account-outline'],
  ['student', 'school-outline'],
  ['senior', 'human-cane'],
  ['pwd', 'wheelchair-accessibility'],
];

/** "Ako" tab: language, discounts, big text, saved places, offline pack, privacy. */
export default function Me() {
  const { colors, sky, shadow } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const settings = useSettings();
  // Only a phone that sent something has anything to delete on the server.
  const known = useAuth((s) => Boolean(s.deviceKey));
  const forget = useAuth((s) => s.forget);
  const pack = getPack(settings.cityId);
  const [packStatus, setPackStatus] = useState<string>();
  const [checking, setChecking] = useState(false);

  async function checkUpdate() {
    setChecking(true);
    try {
      const m = await api<PackManifest>(`/packs/${settings.cityId}/manifest`);
      setPackStatus(m.version > pack.meta.version ? t('me.updateAvailable', { v: m.version }) : t('me.upToDate'));
    } catch {
      setPackStatus(t('errors.network'));
    } finally {
      setChecking(false);
    }
  }

  function deleteSent() {
    Alert.alert(t('more.deleteAccount'), t('more.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('more.confirmDelete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await api('/me', { method: 'DELETE', auth: true });
            forget();
            useReportQueue.getState().clear();
            Alert.alert(t('more.deleteDone'));
          } catch (e) {
            Alert.alert(t(errorKey(e)));
          }
        },
      },
    ]);
  }

  function clearData() {
    Alert.alert(t('me.clearData'), t('me.clearConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('me.clearData'),
        style: 'destructive',
        onPress: async () => {
          forget();
          useReportQueue.getState().clear();
          settings.reset();
          await AsyncStorage.multiRemove(await AsyncStorage.getAllKeys());
        },
      },
    ]);
  }

  return (
    <Screen top inTabs>
      <ScreenHeader title={t('me.title')} />

      {/* Reassurance first: nothing to sign up for. */}
      <Appear>
        <LinearGradient colors={sky[skyPhase()].stops} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.profile, shadow.md]}>
          <Row gap={space(1.5)}>
          <View style={styles.avatar}>
            <Icon name="account-check-outline" size={30} color={colors.primary} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="title">
              {t('me.noLogin')}
            </AppText>
            <AppText variant="small" color={colors.textMuted}>
              {t('me.noLoginHint')}
            </AppText>
          </View>
          </Row>
        </LinearGradient>
      </Appear>

      <Group title={t('me.settings')} index={1}>
        <ListRow
          icon="city-variant-outline"
          title={t('city.label')}
          subtitle={`${pack.meta.cityName}${pack.meta.province ? ` · ${pack.meta.province}` : ''}`}
          onPress={() => router.push('/city')}
          right={<Icon name="chevron-right" size={22} color={colors.textMuted} />}
        />
        <View style={styles.sep} />
        <View style={{ gap: space(1) }}>
          <Row>
            <Icon name="translate" size={20} color={colors.primary} />
            <AppText variant="label">{t('me.language')}</AppText>
          </Row>
          <Segmented<Lang>
            value={settings.lang}
            onChange={(l) => settings.set({ lang: l })}
            options={(Object.keys(LANG_LABELS) as Lang[]).map((l) => ({ key: l, label: LANG_LABELS[l] }))}
          />
        </View>
        <View style={styles.sep} />
        <View style={{ gap: space(1) }}>
          <Row>
            <Icon name="ticket-percent-outline" size={20} color={colors.primary} />
            <AppText variant="label">{t('me.discount')}</AppText>
          </Row>
          <OptionGrid
            columns={2}
            accessibilityLabel={t('me.discount')}
            value={settings.discount}
            onChange={(d) => settings.set({ discount: d })}
            options={DISCOUNTS.map(([d, icon]) => ({ key: d, label: t(`me.${d}`), icon }))}
          />
          <AppText variant="small" color={colors.textMuted}>
            {t('me.discountNote')}
          </AppText>
        </View>
        <View style={styles.sep} />
        <View style={{ gap: space(1) }}>
          <Row>
            <Icon name="theme-light-dark" size={20} color={colors.primary} />
            <AppText variant="label">{t('more.theme')}</AppText>
          </Row>
          <Segmented<ThemePref>
            value={settings.theme}
            onChange={(theme) => settings.set({ theme })}
            options={(['system', 'light', 'dark'] as const).map((k) => ({ key: k, label: t(`more.${k}`) }))}
          />
        </View>
        <View style={styles.sep} />
        <ListRow
          icon="volume-high"
          title={t('more.voice')}
          subtitle={t('more.voiceHint')}
          right={
            <Switch
              accessibilityLabel={t('more.voice')}
              value={settings.voice}
              onValueChange={(v) => settings.set({ voice: v })}
              trackColor={{ true: themes.light.colors.primary, false: colors.borderStrong }}
              thumbColor="#fff"
            />
          }
        />
        <View style={styles.sep} />
        <ListRow
          icon="format-size"
          title={t('me.bigText')}
          right={
            <Switch
              accessibilityLabel={t('me.bigText')}
              value={settings.bigText}
              onValueChange={(v) => settings.set({ bigText: v })}
              trackColor={{ true: themes.light.colors.primary, false: colors.borderStrong }}
              thumbColor="#fff"
            />
          }
        />
      </Group>

      <Group title={t('me.savedPlaces')} index={2}>
        {settings.savedPlaces.length === 0 && (
          <Row>
            <Icon name="bookmark-outline" size={20} color={colors.textMuted} />
            <AppText color={colors.textMuted} style={{ flex: 1 }}>
              {t('me.noSaved')}
            </AppText>
          </Row>
        )}
        {settings.savedPlaces.map((p) => (
          <Animated.View key={p.id} exiting={FadeOut.duration(180)} layout={LinearTransition}>
            <ListRow
              icon={p.kind === 'home' ? 'home-variant' : p.kind === 'school' ? 'school' : 'briefcase'}
              title={t(`search.${p.kind}`)}
              subtitle={p.label}
              right={
                <IconButton
                  icon="trash-can-outline"
                  label={`${t('me.removePlace')}: ${p.label}`}
                  onPress={() => settings.removePlace(p.id)}
                  color={colors.alert}
                  bg={colors.alertSoft}
                  size={48}
                />
              }
            />
          </Animated.View>
        ))}
      </Group>

      <Group title={t('me.pack')} index={3}>
        <ListRow
          icon="package-variant-closed-check"
          iconColor={colors.success}
          iconBg={colors.successSoft}
          title={pack.meta.cityName}
          subtitle={t('me.packInfo', { city: pack.meta.cityName, version: pack.meta.version, size: packSizeLabel(pack) })}
        />
        {packStatus && (
          <Row>
            <Icon name="information-outline" size={18} color={colors.textMuted} />
            <AppText variant="small" color={colors.textMuted}>
              {packStatus}
            </AppText>
          </Row>
        )}
        <Button size="md" kind="secondary" icon="refresh" label={t('me.checkUpdate')} onPress={checkUpdate} loading={checking} />
        <Row>
          <Icon name="map-outline" size={18} color={colors.textMuted} />
          <AppText variant="small" color={colors.textMuted} style={{ flex: 1 }}>
            {t('city.coverage', { n: CITY_LIST.length })} · {t('map.attribution')}
          </AppText>
        </Row>
        {pack.meta.sample && <Banner text={t('app.sampleData')} />}
      </Group>

      <Group title={t('me.privacy')} index={4}>
        <ListRow icon="shield-lock-outline" title={t('more.about')} onPress={() => router.push('/about')} />
        <View style={styles.sep} />
        <ListRow icon="play-circle-outline" title={t('intro.replay')} onPress={() => router.push('/onboarding')} />
        <View style={styles.sep} />
        {known && (
          <>
            <ListRow icon="cloud-remove-outline" title={t('more.deleteAccount')} onPress={deleteSent} danger />
            <View style={styles.sep} />
          </>
        )}
        <ListRow icon="delete-outline" title={t('me.clearData')} onPress={clearData} danger />
      </Group>

      <AppText variant="small" center color={colors.textMuted}>
        BiyaheKo v0.1.0
      </AppText>
    </Screen>
  );
}

function Group({ title, children, index }: { title: string; children: ReactNode; index: number }) {
  const { colors, shadow } = useTheme();
  const styles = useStyles();
  return (
    <Appear index={index} style={{ gap: space(1) }}>
      <AppText variant="small" bold color={colors.textMuted} accessibilityRole="header" style={{ textTransform: 'uppercase', letterSpacing: 0.6, marginLeft: 4 }}>
        {title}
      </AppText>
      <View style={[styles.group, shadow.sm]}>{children}</View>
    </Appear>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  profile: { gap: space(2), padding: space(2), borderRadius: radius.xl },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  group: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space(2), gap: space(1.5) },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
}));
