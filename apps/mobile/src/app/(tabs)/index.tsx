import * as Location from "expo-location";
import { useFocusEffect, useRouter } from "expo-router";
import { nearestStops, walkMeters, type LatLng } from "@biyaheko/router-lite";
import type { TFunction } from "i18next";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeOut, LinearTransition, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SkyScene } from "@/components/SkyScene";
import { Appear, DUR, PressableScale } from "@/components/motion";
import {
  AppText,
  Banner,
  Icon,
  IconButton,
  IconTile,
  Row,
  Screen,
  SectionTitle,
  StatusPill,
} from "@/components/ui";
import { useAdvisories } from "@/lib/live";
import { useOnline } from "@/lib/network";
import { detectCity, getPack } from "@/lib/pack";
import { useSettings, useTrip, type ActiveTrip, type SavedPlace } from "@/lib/store";
import { makeStyles, radius, space, useTheme, type IconName } from '@/lib/theme';

const PLACE_ICON: Record<SavedPlace["kind"], IconName> = {
  home: "home-variant",
  school: "school",
  work: "briefcase",
};

function greetingKey():
  "home.greetMorning" | "home.greetAfternoon" | "home.greetEvening" {
  const h = new Date().getHours();
  return h < 12
    ? "home.greetMorning"
    : h < 18
      ? "home.greetAfternoon"
      : "home.greetEvening";
}

const RESUME_FOR_MS = 12 * 3600_000;

function resumeText(t: TFunction, a: ActiveTrip): string {
  const last = a.itinerary.legs[a.itinerary.legs.length - 1];
  const place = a.to?.label ?? (last?.kind === "ride" ? last.alight.name : last?.to.label) ?? "";
  return t("home2.resumeTo", { place, n: a.legIndex + 1, total: a.itinerary.legs.length });
}

/** "e.g. SM Lanang" with the place changing every few seconds while Home is open. */
function HintTicker({ names }: { names: string[] }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useFocusEffect(
    useCallback(() => {
      if (reduce || names.length < 2) return;
      const id = setInterval(() => setI((n) => n + 1), 3200);
      return () => clearInterval(id);
    }, [reduce, names.length]),
  );
  const name = names[i % Math.max(1, names.length)];
  return (
    <Animated.View key={name ?? "hint"} entering={i ? FadeInDown.duration(DUR.base) : undefined}>
      <AppText variant="small" color={colors.textMuted} numberOfLines={1}>
        {name ? t("home2.eg", { place: name }) : t("home.whereHint")}
      </AppText>
    </Animated.View>
  );
}

/**
 * Home (plan §10.3). One dominant action (search) placed where the eye lands first; saved places
 * and recent trips let people pick instead of type (recognition over recall); advisories appear
 * only when there is one.
 */
export default function Home() {
  const { colors, shadow } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const online = useOnline();
  const { cityId, savedPlaces, recents, activeTrip } = useSettings();
  const addRecent = useSettings((s) => s.addRecent);
  const [here, setHere] = useState<LatLng | null>(null);
  const setPlaces = useTrip((s) => s.setPlaces);
  const pack = getPack(cityId);
  const advisories = useAdvisories(cityId);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const advisory = advisories.data?.advisories.find(
    (a) => !dismissed.includes(a.id),
  );
  const setSettings = useSettings((s) => s.set);
  const [nearCity, setNearCity] = useState<{ id: string; name: string } | null>(
    null,
  );

  // If you are standing in another Mindanao city, offer to switch (never switch silently).
  useEffect(() => {
    let alive = true;
    (async () => {
      const perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted) return;
      // An old fix would start a one-tap trip from the wrong place, so only a recent one counts.
      const pos =
        (await Location.getLastKnownPositionAsync({ maxAge: 120_000 }).catch(() => null)) ??
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null));
      if (!pos || !alive) return;
      setHere({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      const hit = detectCity({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      });
      if (hit?.inside && hit.meta.cityId !== cityId)
        setNearCity({ id: hit.meta.cityId, name: hit.meta.cityName });
      else setNearCity(null);
    })();
    return () => {
      alive = false;
    };
  }, [cityId]);

  // Stops you can walk to and what passes there: often the whole answer, with no search at all.
  const nearby = useMemo(() => {
    if (!here) return [];
    return nearestStops(pack, here, 8)
      .map((stop) => ({
        stop,
        meters: walkMeters(here, stop),
        routes: [...new Set(pack.routes.filter((r) => r.stopIds.includes(stop.id)).map((r) => r.signboard))].slice(0, 4),
      }))
      .filter((s) => s.meters <= 600 && s.routes.length > 0)
      .slice(0, 2);
  }, [here, pack]);

  // Real places in this city, shown one after another as examples of what to type.
  const hints = useMemo(() => ["Terminal", "Mall", "Hospital", "University"].flatMap((c) => pack.landmarks.filter((l) => l.category === c && l.name.length < 26).slice(0, 1)).map((l) => l.name), [pack]);

  // Offer a trip only while it can still be going on.
  const resume = activeTrip && Date.now() - activeTrip.at < RESUME_FOR_MS ? activeTrip : undefined;

  /** One tap on "Home": from where you are, straight to the routes. */
  const goTo = (p: SavedPlace) => {
    if (here) {
      const from = { ...here, label: t("search.currentLocation") };
      setPlaces(from, p);
      addRecent(from, p);
      router.push("/results");
    } else router.push({ pathname: "/search", params: { toLat: p.lat, toLng: p.lng, toLabel: p.label } });
  };

  const hero = (
    <View style={{ height: insets.top + 280 }}>
      <SkyScene lift={26} />
      <View style={{ paddingTop: insets.top + space(1), paddingHorizontal: space(2.5), gap: space(1.5) }}>
        <Row style={{ justifyContent: "space-between" }}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`${t("city.label")}: ${pack.meta.cityName}. ${t("city.change")}`}
            onPress={() => router.push("/city")}
            haptics="select"
            style={styles.cityBtn}
          >
            <Icon name="map-marker" size={17} color={colors.primary} />
            <AppText variant="small" bold numberOfLines={1} style={{ maxWidth: 170 }}>
              {pack.meta.cityName}
            </AppText>
            <Icon name="chevron-down" size={18} color={colors.textMuted} />
          </PressableScale>
          <StatusPill online={online} label={online ? t("common.online") : t("common.offline")} />
        </Row>
        <Appear>
          <AppText variant="h1">{t(greetingKey())}!</AppText>
        </Appear>
      </View>
    </View>
  );

  return (
    <Screen inTabs header={hero}>
      {/* Search card overlaps the header: the single most important action. */}
      <Appear style={{ marginTop: -space(4) }}>
        <PressableScale
          accessibilityRole="search"
          accessibilityLabel={t("home.where")}
          accessibilityHint={t("home.whereHint")}
          onPress={() => router.push("/search")}
          style={[styles.search, shadow.lg]}
        >
          <IconTile name="magnify" size={50} color={colors.onAccent} bg={colors.accent} />
          <View style={{ flex: 1 }}>
            <AppText variant="big" bold>
              {t("home.where")}
            </AppText>
            <HintTicker names={hints} />
          </View>
        </PressableScale>
      </Appear>

      {resume && (
        <Appear>
          <View style={[styles.resume, shadow.sm]}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`${t("home2.resume")}. ${resumeText(t, resume)}`}
              onPress={() => router.push({ pathname: "/trip", params: { resume: "1" } })}
              style={styles.resumeMain}
            >
              <IconTile name="navigation-variant" color={colors.onAccent} bg={colors.accent} />
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="label">{t("home2.resume")}</AppText>
                <AppText variant="small" color={colors.textMuted} numberOfLines={2}>
                  {resumeText(t, resume)}
                </AppText>
              </View>
            </PressableScale>
            <IconButton icon="close" label={t("home2.discard")} color={colors.textMuted} bg="transparent" onPress={() => setSettings({ activeTrip: undefined })} />
          </View>
        </Appear>
      )}
      {!online && <Banner tone="info" text={t("app.offline")} />}
      {nearCity && (
        <Appear>
          <Banner
            tone="info"
            title={t("city.detected", { city: nearCity.name })}
            text={t("city.crossCity")}
            action={{
              label: t("city.switchTo", { city: nearCity.name }),
              onPress: () => setSettings({ cityId: nearCity.id }),
            }}
          />
        </Appear>
      )}

      {/* Saved places: always three slots so their position never moves (consistency). */}
      <Appear index={1} style={{ flexDirection: "row", gap: space(1) }}>
        {(["home", "school", "work"] as const).map((kind) => {
          const p = savedPlaces.find((x) => x.kind === kind);
          return (
            <PressableScale
              key={kind}
              accessibilityRole="button"
              accessibilityLabel={p ? `${t(`search.${kind}`)}: ${p.label}` : t("save.title", { kind: t(`search.${kind}`) })}
              onPress={() => (p ? goTo(p) : router.push({ pathname: "/search", params: { save: kind } }))}
              style={[styles.place, p ? shadow.sm : styles.placeEmpty]}
            >
              <Icon name={p ? PLACE_ICON[kind] : "plus"} size={18} color={colors.primary} />
              <AppText variant="small" bold numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} color={p ? colors.text : colors.textMuted} style={{ flexShrink: 1 }}>
                {t(`search.${kind}`)}
              </AppText>
            </PressableScale>
          );
        })}
      </Appear>

      {advisory && (
        <Animated.View
          key={advisory.id}
          exiting={FadeOut.duration(200)}
          layout={LinearTransition}
        >
          <Appear>
            <View style={styles.advisory} accessibilityRole="alert">
              <IconTile
                name={advisory.kind === "flood" ? "waves" : "alert"}
                color={colors.warnText}
                bg={colors.warnTile}
                size={40}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="label">{advisory.title}</AppText>
                <AppText
                  variant="small"
                  color={colors.textMuted}
                  numberOfLines={3}
                >
                  {advisory.verified ? "" : `${t("live.unverified")} · `}
                  {advisory.body}
                </AppText>
              </View>
              <IconButton
                icon="close"
                label={t("common.done")}
                color={colors.textMuted}
                bg="transparent"
                size={40}
                onPress={() => setDismissed([...dismissed, advisory.id])}
              />
            </View>
          </Appear>
        </Animated.View>
      )}

      <Animated.View layout={LinearTransition} style={{ gap: space(1.5) }}>
        {/* The four tools in one row, in the same place every time. */}
        <View style={{ flexDirection: "row", gap: space(1) }}>
          {([
            ["rickshaw", colors.success, colors.successSoft, t("home.trikeFare"), t("home.trikeFareHint"), () => router.push({ pathname: "/fares", params: { tab: "trike" } })],
            ["calculator-variant-outline", colors.primary, colors.primarySoft, t("home.fareCalc"), t("home.fareCalcHint"), () => router.push("/fares")],
            ["bullhorn-outline", colors.alert, colors.alertSoft, t("home.reportBtn"), t("home.reportBtnHint"), () => router.push("/report-new")],
            ["broadcast", colors.live, colors.liveSoft, t("home.live"), t("home.liveHint"), () => router.push("/live")],
          ] as const).map(([icon, fg, bg, label, hint, go], i) => (
            <Appear key={icon} index={i + 1} style={{ flex: 1 }}>
              <PressableScale accessibilityRole="button" accessibilityLabel={`${label}, ${hint}`} onPress={go} scaleTo={0.94} style={styles.tool}>
                <IconTile name={icon} color={fg} bg={bg} size={58} />
                <AppText variant="small" bold center numberOfLines={2}>
                  {label}
                </AppText>
              </PressableScale>
            </Appear>
          ))}
        </View>

        {nearby.length > 0 && (
          <>
            <SectionTitle>{t("home2.near")}</SectionTitle>
            <View style={[styles.nearCard, shadow.sm]}>
              {nearby.map(({ stop, meters, routes }, i) => (
                <View key={stop.id} style={[styles.nearRow, i > 0 && styles.nearDivider]}>
                  <IconTile name="bus-stop" size={40} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Row style={{ justifyContent: "space-between" }}>
                      <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
                        {stop.name}
                      </AppText>
                      <AppText variant="small" bold color={colors.textMuted}>
                        {t("home2.walkAway", { m: Math.max(10, Math.round(meters / 10) * 10) })}
                      </AppText>
                    </Row>
                    <AppText variant="small" color={colors.textMuted} numberOfLines={2}>
                      {routes.join(" · ")}
                    </AppText>
                  </View>
                </View>
              ))}
            </View>
          </>
        )}

        {recents.length > 0 && (
          <>
            <SectionTitle>{t("home.recent")}</SectionTitle>
            {recents.slice(0, 3).map((r, i) => (
              <Appear key={r.at} index={i}>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={`${r.from.label} → ${r.to.label}`}
                  onPress={() => {
                    setPlaces(r.from, r.to);
                    router.push("/results");
                  }}
                  style={[styles.recent, shadow.sm]}
                >
                  <View style={{ alignItems: "center", gap: 3 }}>
                    <View
                      style={[styles.node, { borderColor: colors.primary }]}
                    />
                    <View style={styles.connector} />
                    <Icon name="map-marker" size={16} color={colors.alert} />
                  </View>
                  <View style={{ flex: 1, gap: space(1) }}>
                    <AppText
                      variant="small"
                      color={colors.textMuted}
                      numberOfLines={1}
                    >
                      {r.from.label}
                    </AppText>
                    <AppText variant="label" numberOfLines={1}>
                      {r.to.label}
                    </AppText>
                  </View>
                  <Icon name="history" size={22} color={colors.textMuted} />
                </PressableScale>
              </Appear>
            ))}
          </>
        )}

        {pack.meta.sample && <Banner text={t("app.sampleData")} />}
      </Animated.View>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(1.5),
    minHeight: 84,
    padding: space(1.5),
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  place: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    minHeight: 48,
    paddingHorizontal: space(0.75),
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  placeEmpty: { backgroundColor: "transparent", borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.borderStrong },
  advisory: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space(1.5),
    padding: space(1.5),
    borderRadius: radius.lg,
    backgroundColor: colors.warnBg,
    borderWidth: 1,
    borderColor: colors.accentBorder,
  },
  cityBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  resume: { flexDirection: "row", alignItems: "center", borderRadius: radius.lg, backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accentBorder, paddingRight: space(0.5) },
  resumeMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: space(1.5), padding: space(1.5) },
  nearCard: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: space(2) },
  nearRow: { flexDirection: "row", alignItems: "center", gap: space(1.5), paddingVertical: space(1.5) },
  nearDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  tool: { alignItems: "center", gap: space(0.75), paddingVertical: space(0.5) },
  recent: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(1.5),
    padding: space(2),
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  node: { width: 12, height: 12, borderRadius: 6, borderWidth: 3 },
  connector: { width: 2, height: 10, backgroundColor: colors.border },
}));
