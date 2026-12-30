import { searchPlaces, type Place } from '@biyaheko/router-lite';
import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Keyboard, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { Appear, PressableScale } from '@/components/motion';
import { OptionGrid } from '@/components/pickers';
import { AppText, Banner, Button, Chip, ChipRow, Icon, IconButton, IconTile, Row, Screen } from '@/components/ui';
import { HAS_MAP } from '@/lib/mapSupport';
import { cityCenter, getPack, getRegionPack } from '@/lib/pack';
import { usePick, useSettings, useTextScale, useTrip } from '@/lib/store';
import { FONT, NO_OUTLINE, makeStyles, radius, space, TOUCH_LG, useTheme } from '@/lib/theme';

type Which = 'from' | 'to';
const SAVE_KINDS = ['home', 'school', 'work'] as const;
const KIND_ICON = { home: 'home-variant', school: 'school', work: 'briefcase' } as const;
/** What people travel to most, for the "popular" list. */
const POPULAR = ['Terminal', 'Mall', 'Market', 'Hospital', 'University', 'Airport'];

/**
 * Search. Origin defaults to the current location (no typing needed); suggestions appear after
 * two letters; the main action stays pinned at the bottom and explains itself when disabled.
 */
export default function Search() {
  const { colors, shadow } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const scale = useTextScale();
  const params = useLocalSearchParams<{ toLat?: string; toLng?: string; toLabel?: string; save?: string }>();
  // Opened from an empty "Home / School / Work" slot: only ask for that one place, then save it.
  const saveKind = SAVE_KINDS.find((k) => k === params.save);
  const { cityId, savedPlaces, savePlace, addRecent, recents } = useSettings();
  const setPlaces = useTrip((s) => s.setPlaces);
  // Search covers all of Mindanao, ranked by distance from you (or your home city).
  const pack = getRegionPack();
  const picked = usePick((s) => s.picked);
  const setPicked = usePick((s) => s.setPicked);
  const fromRef = useRef<ComponentRef<typeof TextInput>>(null);
  const toRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [from, setFrom] = useState<Place | undefined>();
  const [to, setTo] = useState<Place | undefined>(
    params.toLat && params.toLng ? { lat: Number(params.toLat), lng: Number(params.toLng), label: params.toLabel ?? '' } : undefined,
  );
  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState(params.toLabel ?? '');
  const [focus, setFocus] = useState<Which>(to ? 'from' : 'to');
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState(false);

  // Default origin: current location, if the user allowed it during the intro.
  useEffect(() => {
    if (!saveKind) void locate(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A place chosen on the map comes back through the pick store.
  useEffect(() => {
    if (!picked) return;
    if (picked.which === 'from') {
      setFrom(picked.place);
      setFromText(picked.place.label);
    } else {
      setTo(picked.place);
      setToText(picked.place.label);
    }
    setPicked(undefined);
  }, [picked, setPicked]);

  async function locate(silent = false) {
    setLocError(false);
    const perm = silent ? await Location.getForegroundPermissionsAsync() : await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) {
      if (!silent) setLocError(true);
      return;
    }
    setLocating(true);
    try {
      const last = await Location.getLastKnownPositionAsync();
      const pos = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      const here = { lat: pos.coords.latitude, lng: pos.coords.longitude, label: t('search.currentLocation') };
      if (saveKind) {
        setTo(here);
        setToText(here.label);
      } else {
        setFrom(here);
        setFromText(here.label);
      }
    } catch {
      if (!silent) setLocError(true);
    } finally {
      setLocating(false);
    }
  }

  const query = focus === 'from' ? fromText : toText;
  const chosen = focus === 'from' ? from : to;
  const near = from ?? cityCenter(cityId);
  const suggestions = useMemo(() => searchPlaces(pack, query, { limit: 6, near }), [pack, query, near]);

  // Before anything is typed: places you went to, then well-known ones in your city.
  const cityPack = getPack(cityId);
  const recentPlaces = useMemo(() => {
    const here = t('search.currentLocation');
    const seen = new Set<string>();
    return recents
      .flatMap((r) => [r.to, r.from])
      .filter((p) => p.label !== here && !seen.has(p.label) && seen.add(p.label))
      .slice(0, 4);
  }, [recents, t]);
  const popular = useMemo(
    () =>
      POPULAR.flatMap((c) => cityPack.landmarks.filter((l) => l.category === c).slice(0, 2))
        .slice(0, 8)
        .map((l) => ({ lat: l.lat, lng: l.lng, label: l.name })),
    [cityPack],
  );

  const pick = (p: Place) => {
    if (focus === 'from') {
      setFrom(p);
      setFromText(p.label);
    } else {
      setTo(p);
      setToText(p.label);
    }
    // Go to the box that is still empty. When nothing is missing, close the keyboard and show the button.
    if (focus === 'from' && !to) toRef.current?.focus();
    else if (focus === 'to' && !from && !saveKind) fromRef.current?.focus();
    else Keyboard.dismiss();
  };

  /** The keyboard's own button takes the first match, so the thumb never has to leave the keyboard. */
  const pickFirst = () => {
    const first = suggestions[0];
    if (query.trim().length >= 2 && !chosen && first) pick(first);
  };

  const swap = () => {
    setFrom(to);
    setTo(from);
    setFromText(toText);
    setToText(fromText);
  };

  const go = () => {
    if (saveKind) {
      if (!to) return;
      savePlace({ ...to, id: Crypto.randomUUID(), kind: saveKind });
      router.back();
      return;
    }
    if (!from || !to) return;
    setPlaces(from, to);
    addRecent(from, to);
    router.push('/results');
  };

  // A real place in this city, short enough to fit the box.
  const example = pack.landmarks.find((l) => l.category === 'Mall' && l.name.length < 20)?.name ?? pack.meta.cityName;
  // While typing, only the matches matter: the shortcuts and the button (nothing to press yet) step aside.
  const typing = query.trim().length >= 2 && !chosen;
  const inputStyle = [styles.input, { fontFamily: FONT.regular, ...NO_OUTLINE, fontSize: 16.5 * scale }];

  return (
    <Screen
      dragClosesKeyboard
      footer={typing ? undefined : (
        <Button
          // The button names what is still missing, instead of only looking disabled.
          label={saveKind ? t('save.button', { kind: t(`search.${saveKind}`) }) : !to ? t('save.dest') : !from ? t('save.start') : t('search.findRoutes')}
          kind="accent"
          icon={saveKind ? KIND_ICON[saveKind] : 'magnify'}
          disabled={!to || (!from && !saveKind)}
          onPress={go}
          accessibilityHint={!from ? t('search.from') : !to ? t('search.to') : undefined}
        />
      )}
    >
      {saveKind && (
        <View style={{ gap: 4 }}>
          <AppText variant="h1" accessibilityRole="header">
            {t('save.title', { kind: t(`search.${saveKind}`) })}
          </AppText>
          <AppText color={colors.textMuted}>{t('save.hint')}</AppText>
        </View>
      )}
      {/* Origin → destination card with a visual route line and a swap button. */}
      <View style={[styles.card, shadow.md]}>
        <View style={{ alignItems: 'center', paddingTop: saveKind ? 38 : 22, gap: 4 }}>
          {!saveKind && (
            <>
              <View style={styles.originDot} />
              <View style={styles.dash} />
            </>
          )}
          <Icon name="map-marker" size={20} color={colors.alert} />
        </View>
        <View style={{ flex: 1, gap: space(1) }}>
          {!saveKind && (
          <View style={{ gap: 2 }}>
            <AppText variant="small" bold color={colors.textMuted}>
              {t('search.from')}
            </AppText>
            <TextInput
              ref={fromRef}
              accessibilityLabel={t('search.from')}
              value={fromText}
              onChangeText={(s) => {
                setFromText(s);
                setFrom(undefined);
              }}
              onFocus={() => setFocus('from')}
              placeholder={t('search.currentLocation')}
              placeholderTextColor={colors.placeholder}
              returnKeyType="next"
              autoCorrect={false}
              submitBehavior="submit"
              onSubmitEditing={pickFirst}
              selectTextOnFocus
              style={[inputStyle, focus === 'from' && styles.inputFocused]}
            />
          </View>
          )}
          <View style={{ gap: 2 }}>
            <AppText variant="small" bold color={colors.textMuted}>
              {saveKind ? t(`search.${saveKind}`) : t('search.to')}
            </AppText>
            <TextInput
              ref={toRef}
              accessibilityLabel={t('search.to')}
              accessibilityHint={t('home.whereHint')}
              value={toText}
              onChangeText={(s) => {
                setToText(s);
                setTo(undefined);
              }}
              onFocus={() => setFocus('to')}
              placeholder={t('home2.eg', { place: example })}
              placeholderTextColor={colors.placeholder}
              autoFocus={!to}
              returnKeyType="search"
              autoCorrect={false}
              submitBehavior="submit"
              onSubmitEditing={() => (to && (from || saveKind) ? go() : pickFirst())}
              selectTextOnFocus
              style={[inputStyle, focus === 'to' && styles.inputFocused]}
            />
          </View>
        </View>
        {!saveKind && (
          <View style={{ justifyContent: 'center' }}>
            <IconButton icon="swap-vertical" label={t('search.swap')} onPress={swap} bg={colors.primarySoft} />
          </View>
        )}
      </View>

      {/* Two equal shortcuts side by side. */}
      {!typing && <Row gap={space(1)}>
        <Button size="md" kind="secondary" icon="crosshairs-gps" label={t('search.currentLocation')} onPress={() => locate(false)} style={styles.shortcut} />
        {HAS_MAP && (
        <Button
          size="md"
          kind="secondary"
          icon="map-marker-radius-outline"
          label={t('map.pickOnMap')}
          onPress={() => {
            const c = (focus === 'from' ? from : to) ?? from ?? cityCenter(cityId);
            router.push({ pathname: '/pick', params: { which: focus, lat: String(c.lat), lng: String(c.lng) } });
          }}
          style={styles.shortcut}
        />
        )}
      </Row>}
      {locating && (
        <Row>
          <ActivityIndicator color={colors.primary} />
          <AppText color={colors.textMuted}>{t('search.locating')}</AppText>
        </Row>
      )}
      {locError && <Banner tone="info" text={t('search.locDenied')} />}

      {/* Suggestions */}
      {typing && (
        <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(100)} style={[styles.list, shadow.sm]}>
          {suggestions.length === 0 && (
            <Row style={{ padding: space(2) }}>
              <Icon name="map-search-outline" size={22} color={colors.textMuted} />
              <AppText color={colors.textMuted} style={{ flex: 1 }}>
                {t('search.noMatch')}
              </AppText>
            </Row>
          )}
          {suggestions.map((s, i) => (
              <PressableScale
                key={s.id}
                accessibilityRole="button"
                accessibilityLabel={`${s.label}, ${s.sublabel}`}
                onPress={() => pick(s)}
                haptics="select"
                scaleTo={0.985}
                style={[styles.suggestion, i > 0 && styles.divider]}
              >
                <IconTile
                  name={s.kind === 'landmark' ? 'map-marker-star-outline' : 'bus-stop'}
                  size={40}
                  color={s.kind === 'landmark' ? colors.alert : colors.primary}
                  bg={s.kind === 'landmark' ? colors.alertSoft : colors.primarySoft}
                />
                <View style={{ flex: 1 }}>
                  <AppText variant="label" numberOfLines={1}>
                    {s.label}
                  </AppText>
                  <AppText variant="small" color={colors.textMuted} numberOfLines={1}>
                    {s.kind === 'landmark' ? t('search.landmark') : t('search.stop')} · {s.sublabel}
                  </AppText>
                </View>
                <Icon name="arrow-top-left" size={20} color={colors.textMuted} />
              </PressableScale>
          ))}
        </Animated.View>
      )}

      {!query.trim() && (
        <>
          <PlaceList title={t('save.recent')} icon="history" places={recentPlaces} onPick={pick} />
          <PlaceList title={t('save.popular', { city: cityPack.meta.cityName })} icon="map-marker-star-outline" places={popular} onPick={pick} />
        </>
      )}

      {focus === 'to' && !toText && !saveKind && savedPlaces.length > 0 && (
        <ChipRow>
          {savedPlaces.map((p) => (
            <Chip
              key={p.id}
              icon={p.kind === 'home' ? 'home-variant' : p.kind === 'school' ? 'school' : 'briefcase'}
              label={`${t(`search.${p.kind}`)}: ${p.label}`}
              onPress={() => pick(p)}
            />
          ))}
        </ChipRow>
      )}

      {to && !saveKind && (
        <Appear style={{ gap: space(1) }}>
          <AppText variant="small" bold color={colors.textMuted}>
            {t('search.saveAs')}
          </AppText>
          <OptionGrid
            columns={3}
            accessibilityLabel={t('search.saveAs')}
            value={savedPlaces.find((p) => p.label === to.label)?.kind}
            onChange={(kind) => savePlace({ ...to, id: Crypto.randomUUID(), kind })}
            options={[
              { key: 'home' as const, label: t('search.home'), icon: 'home-variant-outline' },
              { key: 'school' as const, label: t('search.school'), icon: 'school-outline' },
              { key: 'work' as const, label: t('search.work'), icon: 'briefcase-outline' },
            ]}
          />
        </Appear>
      )}
    </Screen>
  );
}

/** One-tap places, so nobody has to type to get started. */
function PlaceList({ title, icon, places, onPick }: { title: string; icon: 'history' | 'map-marker-star-outline'; places: Place[]; onPick: (p: Place) => void }) {
  const { colors, shadow } = useTheme();
  const styles = useStyles();
  if (!places.length) return null;
  return (
    <View style={{ gap: space(1) }}>
      <AppText variant="small" bold color={colors.textMuted} accessibilityRole="header">
        {title}
      </AppText>
      <View style={[styles.list, shadow.sm]}>
        {places.map((p, i) => (
          <PressableScale key={`${p.label}${p.lat}`} accessibilityRole="button" accessibilityLabel={p.label} haptics="select" scaleTo={0.985} onPress={() => onPick(p)} style={[styles.quick, i > 0 && styles.divider]}>
            <Icon name={icon} size={20} color={colors.textMuted} />
            <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
              {p.label}
            </AppText>
          </PressableScale>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    flexDirection: 'row',
    gap: space(1.5),
    padding: space(2),
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  originDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 4, borderColor: colors.primary, backgroundColor: colors.surface },
  dash: { width: 2, flex: 1, minHeight: 40, backgroundColor: colors.border, borderRadius: 1 },
  input: {
    minHeight: TOUCH_LG - 4,
    borderRadius: radius.md,
    paddingHorizontal: space(1.5),
    backgroundColor: colors.surfaceAlt,
    color: colors.text,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  inputFocused: { borderColor: colors.primary, backgroundColor: colors.surface },
  list: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden' },
  shortcut: { flex: 1, paddingHorizontal: space(1), minHeight: 60 },
  quick: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), paddingHorizontal: space(2), minHeight: 52 },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), paddingHorizontal: space(2), paddingVertical: space(1.25), minHeight: 64 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
}));
