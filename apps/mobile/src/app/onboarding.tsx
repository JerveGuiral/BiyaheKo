import * as Location from 'expo-location';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useWindowDimensions, View } from 'react-native';
import Animated, {
  Extrapolation,
  FadeIn,
  interpolate,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  ZoomIn,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Backdrop } from '@/components/Backdrop';
import { SkyScene } from '@/components/SkyScene';
import { Float, PressableScale, SPRING } from '@/components/motion';
import { SelectField } from '@/components/pickers';
import { AppText, Banner, Button, Icon, IconTile, Row } from '@/components/ui';
import { LANG_LABELS, type Lang } from '@/lib/i18n';
import { CITY_LIST, detectCity, getPack, packSizeLabel } from '@/lib/pack';
import { useSettings } from '@/lib/store';
import { makeStyles, radius, space, useTheme, type IconName } from '@/lib/theme';

const PAGES = 4;

/**
 * First-run intro (plan §10.5): at most 4 screens, every one skippable, no account needed.
 * Language comes first so everything after it is readable. The location explanation is shown
 * BEFORE the system permission prompt, and saying "not now" never blocks the app.
 */
export default function Onboarding() {
  const { colors, gradients, shadow } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const settings = useSettings();
  const scrollX = useSharedValue(0);
  const ref = useAnimatedRef<Animated.ScrollView>();
  const [page, setPage] = useState(0);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });

  const goTo = (p: number) => {
    ref.current?.scrollTo({ x: p * width, animated: true });
    setPage(p);
  };
  const finish = () => {
    settings.set({ onboarded: true });
    // Replayed from "Ako" → just close it; first run → land on Home.
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  const last = page === PAGES - 1;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />

      {/* Top bar: brand + Skip (always available, never hidden: user control & freedom). */}
      <Row style={{ paddingTop: insets.top + space(1), paddingHorizontal: space(2.5), justifyContent: 'space-between', minHeight: 48 + insets.top }}>
        <Row gap={space(1)}>
          <LinearGradient colors={gradients.hero} style={styles.logoSmall}>
            <Icon name="jeepney" size={20} color="#fff" />
          </LinearGradient>
          <AppText variant="label" color={colors.primaryDark}>
            BiyaheKo
          </AppText>
        </Row>
        {!last && (
          <PressableScale accessibilityRole="button" onPress={() => goTo(PAGES - 1)} haptics="select" hitSlop={12} style={styles.skip}>
            <AppText variant="label" color={colors.primary}>
              {t('common.skip')}
            </AppText>
          </PressableScale>
        )}
      </Row>

      <Animated.ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        keyboardShouldPersistTaps="handled"
      >
        <Page index={0} scrollX={scrollX} width={width}
          art={
            <View style={[styles.scene, shadow.lg]}>
              <SkyScene phase="day" jeepAt={0.4} />
            </View>
          }
          title={t('intro.welcome')}
          body={t('intro.tagline')}
        >
          <AppText variant="label" center>
            {t('intro.pickLang')}
          </AppText>
          <View style={{ flexDirection: 'row', gap: space(1) }}>
            {(Object.keys(LANG_LABELS) as Lang[]).map((l) => {
              const on = settings.lang === l;
              return (
                <PressableScale
                  key={l}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={LANG_LABELS[l]}
                  haptics="select"
                  onPress={() => settings.set({ lang: l })}
                  style={[styles.lang, on && styles.langOn]}
                >
                  <AppText variant="label" color={on ? colors.onPrimary : colors.text} center>
                    {LANG_LABELS[l]}
                  </AppText>
                </PressableScale>
              );
            })}
          </View>
        </Page>

        <Page index={1} scrollX={scrollX} width={width}
          art={<HeroArt main="map-marker-path" bubbles={[['sign-direction', colors.accent], ['bus-stop', colors.warnText], ['account-voice', colors.success]]} speech='"Para po!"' />}
          title={t('intro.s2Title')}
          body={t('intro.s2Body')}
        />

        <Page index={2} scrollX={scrollX} width={width}
          art={<HeroArt main="hand-coin" bubbles={[['cash-multiple', colors.success], ['shield-check', colors.primaryLight], ['bullhorn', colors.alert]]} coins />}
          title={t('intro.s3Title')}
          body={t('intro.s3Body')}
        />

        <Page index={3} scrollX={scrollX} width={width} title={t('intro.setupTitle')} body={t('intro.setupBody')} compact>
          <SetupPanel />
        </Page>
      </Animated.ScrollView>

      {/* Bottom controls in the thumb zone. */}
      <View style={{ paddingHorizontal: space(2.5), paddingBottom: insets.bottom + space(2), gap: space(2) }}>
        <Dots scrollX={scrollX} width={width} page={page} />
        <Row gap={space(1.5)}>
          {page > 0 && (
            <Button kind="secondary" icon="arrow-left" label={t('common.back')} onPress={() => goTo(page - 1)} style={{ flex: 0.8 }} />
          )}
          {last ? (
            <Button kind="accent" iconRight="arrow-right" label={t('intro.getStarted')} onPress={finish} style={{ flex: 1.4 }} />
          ) : (
            <Button iconRight="arrow-right" label={t('common.next')} onPress={() => goTo(page + 1)} style={{ flex: 1.4 }} />
          )}
        </Row>
      </View>
    </View>
  );
}

/** One intro page with parallax: the art moves faster than the text, and both fade with distance. */
function Page({
  index,
  scrollX,
  width,
  art,
  title,
  body,
  children,
  compact,
}: {
  index: number;
  scrollX: SharedValue<number>;
  width: number;
  art?: ReactNode;
  title: string;
  body: string;
  children?: ReactNode;
  compact?: boolean;
}) {
  const { colors } = useTheme();
  const range = [(index - 1) * width, index * width, (index + 1) * width];
  const artStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollX.value, range, [0, 1, 0], Extrapolation.CLAMP),
    transform: [
      { translateX: interpolate(scrollX.value, range, [width * 0.45, 0, -width * 0.45], Extrapolation.CLAMP) },
      { scale: interpolate(scrollX.value, range, [0.6, 1, 0.6], Extrapolation.CLAMP) },
    ],
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollX.value, range, [0, 1, 0], Extrapolation.CLAMP),
    transform: [{ translateX: interpolate(scrollX.value, range, [width * 0.18, 0, -width * 0.18], Extrapolation.CLAMP) }],
  }));
  return (
    <Animated.ScrollView
      style={{ width }}
      contentContainerStyle={{ paddingHorizontal: space(3), paddingBottom: space(2), flexGrow: 1, justifyContent: compact ? 'flex-start' : 'center', gap: space(2.5) }}
      showsVerticalScrollIndicator={false}
    >
      {art && <Animated.View style={[{ alignItems: 'center' }, artStyle]}>{art}</Animated.View>}
      <Animated.View style={[{ gap: space(1.5) }, textStyle]}>
        <AppText variant="h1" center accessibilityRole="header">
          {title}
        </AppText>
        <AppText center color={colors.textMuted} style={{ paddingHorizontal: space(1) }}>
          {body}
        </AppText>
        {children && <View style={{ gap: space(1.5), marginTop: space(1) }}>{children}</View>}
      </Animated.View>
    </Animated.ScrollView>
  );
}

/** Illustration built from icons: a gradient disc with a floating main icon and three orbiting bubbles. */
function HeroArt({
  main,
  bubbles,
  speech,
  coins,
}: {
  main: IconName;
  bubbles: Array<[IconName, string]>;
  speech?: string;
  coins?: boolean;
}) {
  const { colors, gradients, shadow } = useTheme();
  const styles = useStyles();
  const spots = [
    { top: 6, left: 0 },
    { top: 28, right: -4 },
    { bottom: 4, left: 18 },
  ];
  return (
    <View style={{ width: 250, height: 230, alignItems: 'center', justifyContent: 'center' }} importantForAccessibility="no-hide-descendants">
      <View style={[styles.halo, { width: 230, height: 230, borderRadius: 115 }]} />
      <Float distance={8}>
        <LinearGradient colors={gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.disc, shadow.lg]}>
          <Icon name={main} size={78} color="#fff" />
        </LinearGradient>
      </Float>
      {bubbles.map(([icon, color], i) => (
        <Float key={icon} distance={4 + i * 2} style={[{ position: 'absolute' }, spots[i]]}>
          <View style={[styles.bubble, shadow.md]}>
            <Icon name={icon} size={26} color={color} />
          </View>
        </Float>
      ))}
      {speech && (
        <Float distance={5} style={{ position: 'absolute', bottom: 18, right: 0 }}>
          <View style={[styles.speech, shadow.md]}>
            <AppText variant="label" color={colors.onAccent}>
              {speech}
            </AppText>
          </View>
        </Float>
      )}
      {coins && (
        <Float distance={5} style={{ position: 'absolute', bottom: 16, right: 4 }}>
          <Row gap={4}>
            {['₱20', '₱5', '₱1'].map((c, i) => (
              <View key={c} style={[i === 0 ? styles.bill : styles.coin, shadow.sm]}>
                <AppText variant="small" bold color={i === 0 ? colors.billText : colors.coinText}>
                  {c}
                </AppText>
              </View>
            ))}
          </Row>
        </Float>
      )}
    </View>
  );
}

function Dots({ scrollX, width, page }: { scrollX: SharedValue<number>; width: number; page: number }) {
  const { t } = useTranslation();
  return (
    <View
      style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('trip.progress', { n: page + 1, total: PAGES })}
    >
      {Array.from({ length: PAGES }, (_, i) => (
        <Dot key={i} i={i} scrollX={scrollX} width={width} />
      ))}
    </View>
  );
}

function Dot({ i, scrollX, width }: { i: number; scrollX: SharedValue<number>; width: number }) {
  const { colors } = useTheme();
  const style = useAnimatedStyle(() => {
    const range = [(i - 1) * width, i * width, (i + 1) * width];
    return {
      width: interpolate(scrollX.value, range, [8, 28, 8], Extrapolation.CLAMP),
      opacity: interpolate(scrollX.value, range, [0.3, 1, 0.3], Extrapolation.CLAMP),
    };
  });
  return <Animated.View style={[{ height: 8, borderRadius: 4, backgroundColor: colors.primary }, style]} />;
}

/** Last page: city + offline pack + location (explained first, asked second). */
function SetupPanel() {
  const { colors, shadow } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const settings = useSettings();
  const [granted, setGranted] = useState(false);
  const pack = getPack(settings.cityId);

  useEffect(() => {
    void Location.getForegroundPermissionsAsync().then((p) => setGranted(p.granted));
  }, []);

  return (
    <View style={{ gap: space(1.5) }}>
      <SelectField
        label={t('onboarding.cityTitle')}
        icon="city-variant-outline"
        placeholder={t('city.title')}
        sheetTitle={t('city.title')}
        value={settings.cityId}
        onChange={(id) => settings.set({ cityId: id })}
        options={CITY_LIST.map((m) => ({ key: m.cityId, label: m.cityName, sublabel: m.province, group: m.region, icon: 'city-variant-outline' as const }))}
      />
      <AppText variant="small" color={colors.textMuted}>
        {t('city.coverage', { n: CITY_LIST.length })}. {t('city.crossCity')}
      </AppText>

      <View style={[styles.setupCard, shadow.md]}>
        <Row style={{ alignItems: 'flex-start' }} gap={space(1.5)}>
          <IconTile name="package-variant-closed-check" color={colors.success} bg={colors.successSoft} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="label">{t('onboarding.packTitle')}</AppText>
            <AppText variant="small" color={colors.textMuted}>
              {t('onboarding.packBody', { city: pack.meta.cityName, size: packSizeLabel(pack) })}
            </AppText>
          </View>
        </Row>
      </View>

      <View style={[styles.setupCard, shadow.md]}>
        <Row style={{ alignItems: 'flex-start' }} gap={space(1.5)}>
          <IconTile name="crosshairs-gps" />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="label">{t('onboarding.locTitle')}</AppText>
            <AppText variant="small" color={colors.textMuted}>
              {t('onboarding.locBody')}
            </AppText>
          </View>
        </Row>
        {granted ? (
          <Animated.View entering={ZoomIn.springify().damping(SPRING.pop.damping).stiffness(SPRING.pop.stiffness).mass(SPRING.pop.mass)}>
            <Row style={styles.granted}>
              <Icon name="check-circle" size={22} color={colors.success} />
              <AppText variant="label" color={colors.success}>
                {t('intro.locGranted')}
              </AppText>
            </Row>
          </Animated.View>
        ) : (
          <Animated.View entering={FadeIn}>
            <Button
              size="md"
              icon="map-marker-check-outline"
              label={t('onboarding.locAllow')}
              onPress={async () => {
                const ok = (await Location.requestForegroundPermissionsAsync()).granted;
                setGranted(ok);
                if (!ok) return;
                // Pre-select the city the user is in (they can still change it above).
                const pos = await Location.getLastKnownPositionAsync().catch(() => null);
                const hit = pos ? detectCity({ lat: pos.coords.latitude, lng: pos.coords.longitude }) : null;
                if (hit?.inside) settings.set({ cityId: hit.meta.cityId });
              }}
            />
          </Animated.View>
        )}
      </View>

      {pack.meta.sample && <Banner text={pack.meta.notice} />}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  logoSmall: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  skip: { minHeight: 44, paddingHorizontal: space(1.5), justifyContent: 'center', borderRadius: radius.pill },
  scene: { width: '100%', maxWidth: 340, height: 240, borderRadius: radius.xl, overflow: 'hidden' },
  halo: { position: 'absolute', backgroundColor: colors.primarySoft, opacity: 0.8 },
  disc: { width: 150, height: 150, borderRadius: 75, alignItems: 'center', justifyContent: 'center' },
  bubble: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  speech: { backgroundColor: colors.accent, borderRadius: radius.md, borderBottomRightRadius: 4, paddingHorizontal: 12, paddingVertical: 8 },
  coin: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.coin, borderWidth: 1.5, borderColor: colors.coinEdge, alignItems: 'center', justifyContent: 'center' },
  bill: { height: 32, paddingHorizontal: 10, borderRadius: 6, backgroundColor: colors.bill, borderWidth: 1, borderColor: colors.billEdge, alignItems: 'center', justifyContent: 'center' },
  lang: {
    flex: 1,
    minHeight: 56,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  langOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  setupCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space(2), gap: space(1.5) },
  granted: { backgroundColor: colors.successSoft, borderRadius: radius.md, padding: space(1.5), justifyContent: 'center' },
}));
