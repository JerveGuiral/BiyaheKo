import { formatPeso, overchargeAmount, pesosToCentavos, tricycleDistanceFare, tricycleFare, type FareQuote } from '@biyaheko/fare-engine';
import { createReportSchema, type CreateReportInput } from '@biyaheko/shared-types';
import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Keyboard, StyleSheet, View } from 'react-native';
import Animated, { FadeInLeft, FadeInRight, FadeInUp, ZoomIn } from 'react-native-reanimated';
import { DistanceInput } from '@/components/DistanceInput';
import { EvidenceNote } from '@/components/trust';
import { PressableScale, SPRING } from '@/components/motion';
import { SelectField } from '@/components/pickers';
import { AppText, Banner, Button, Checkbox, Field, Icon, IconTile, Row, Screen } from '@/components/ui';
import { useOnline } from '@/lib/network';
import { getPack } from '@/lib/pack';
import { flushReports, useReportQueue } from '@/lib/reportQueue';
import { useSettings } from '@/lib/store';
import { makeStyles, radius, space, useTheme } from '@/lib/theme';

/**
 * Overcharge report in 3 steps (plan §10.3, UC9): photo + number → fare → review & consent.
 * The step bar names every step so users know how much is left. "Next" is disabled until the
 * step is valid, and the reason is shown inline (error prevention, not error messages).
 * The photo is re-encoded on the device, which drops EXIF/GPS before upload; the server strips it again.
 */
export default function NewReport() {
  const { colors, gradients, shadow } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const online = useOnline();
  const enqueue = useReportQueue((s) => s.enqueue);
  const { cityId, discount } = useSettings();
  const pack = getPack(cityId);
  const matrix = pack.tricycle;
  // No tricycle ordinance encoded for this city yet: the rider types the posted official fare.
  const byDistance = Boolean(matrix.distanceRule);
  const noMatrix = matrix.zones.length === 0 && !byDistance;
  const [officialText, setOfficialText] = useState('');
  const params = useLocalSearchParams<{ fromZone?: string; toZone?: string; special?: string; km?: string }>();
  const [kmText, setKmText] = useState(params.km ?? '');
  const km = Number(kmText.replace(',', '.'));

  const [step, setStep] = useState(1);
  const dir = useRef<1 | -1>(1);
  const [photoUri, setPhotoUri] = useState<string>();
  const [vehicleNo, setVehicleNo] = useState('');
  const [fromZone, setFromZone] = useState(params.fromZone);
  const [toZone, setToZone] = useState(params.toZone);
  const [chargedText, setChargedText] = useState('');
  const [note, setNote] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ offline: boolean; id: string } | null>(null);
  const [error, setError] = useState<string>();

  const official: (Pick<FareQuote, 'amount' | 'source'> & Partial<FareQuote>) | undefined = noMatrix
    ? officialText && Number(officialText) > 0
      ? { amount: pesosToCentavos(Number(officialText)), source: t('ui.enterOfficial') }
      : undefined
    : byDistance
      ? kmText !== '' && Number.isFinite(km) && km <= 50
        ? tricycleDistanceFare(matrix, km, discount)
        : undefined
      : fromZone && toZone
      ? tricycleFare(matrix, fromZone, toZone, discount, { specialTrip: params.special === '1' })
      : undefined;
  const zoneOptions = matrix.zones.map((z) => ({ key: z.id, label: z.name, icon: 'map-marker-radius-outline' as const }));
  const charged = chargedText ? pesosToCentavos(Number(chargedText)) : undefined;
  const over = official && charged !== undefined ? overchargeAmount(charged, official.amount) : 0;
  const vehicleOk = /^[A-Za-z0-9][A-Za-z0-9 -]{1,14}$/.test(vehicleNo.trim());

  const goStep = (n: number) => {
    Keyboard.dismiss();
    dir.current = n > step ? 1 : -1;
    setStep(n);
  };

  async function takePhoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: 'images', quality: 0.8, exif: false });
    if (res.canceled || !res.assets[0]) return;
    // Re-encode: smaller upload (saves load) and no EXIF/GPS metadata.
    const ctx = ImageManipulator.manipulate(res.assets[0].uri);
    ctx.resize({ width: 1280, height: null });
    const image = await ctx.renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7 });
    setPhotoUri(saved.uri);
  }

  async function submit() {
    setBusy(true);
    setError(undefined);
    try {
      let location: { lat: number; lng: number } | undefined;
      const perm = await Location.getForegroundPermissionsAsync();
      if (perm.granted) {
        const last = await Location.getLastKnownPositionAsync();
        if (last) location = { lat: last.coords.latitude, lng: last.coords.longitude };
      }
      const clientUuid = Crypto.randomUUID();
      const body: CreateReportInput = {
        clientUuid,
        type: 'overcharge',
        cityId,
        vehicleNo: vehicleNo.trim(),
        fareCharged: charged,
        fareOfficial: official?.amount,
        fromZoneId: fromZone,
        toZoneId: toZone,
        location,
        occurredAt: new Date().toISOString(),
        // The moderator checks the listed fare again, so the distance goes with the report.
        note: [byDistance ? `${km} km` : '', note.trim()].filter(Boolean).join(' · ') || undefined,
        consent: true,
      };
      // Validate with the same schema the server uses before queueing.
      const parsed = createReportSchema.safeParse(body);
      if (!parsed.success) {
        setError(t('errors.validation_failed'));
        return;
      }
      enqueue({ clientUuid, body, photoUri });
      if (online) await flushReports();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const sent = useReportQueue.getState().items.find((i) => i.clientUuid === clientUuid);
      setDone({ offline: sent?.state !== 'sent', id: (sent?.server?.id ?? clientUuid).slice(0, 4).toUpperCase() });
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Screen footer={<Button label={t('report.mine')} icon="clipboard-list-outline" onPress={() => router.replace('/report')} />}>
        <View style={{ alignItems: 'center', gap: space(2), paddingTop: space(8) }}>
          <Animated.View entering={ZoomIn.springify().damping(SPRING.pop.damping).stiffness(SPRING.pop.stiffness).mass(SPRING.pop.mass)}>
            <LinearGradient colors={done.offline ? gradients.hero : gradients.success} style={[styles.doneDisc, shadow.lg]}>
              <Icon name={done.offline ? 'cloud-clock-outline' : 'check-bold'} size={64} color="#fff" />
            </LinearGradient>
          </Animated.View>
          <Animated.View entering={FadeInUp.duration(240).delay(80)} style={{ gap: space(1) }}>
            <AppText variant="h1" center accessibilityRole="header">
              {done.offline ? t('report.savedOffline') : t('report.thanks', { id: done.id })}
            </AppText>
            <AppText center color={colors.textMuted}>
              {t('report.privacy')}
            </AppText>
          </Animated.View>
        </View>
      </Screen>
    );
  }

  const stepNames = [t('report.stepVehicle'), t('report.stepFare'), t('report.stepSend')];
  const entering = (dir.current === 1 ? FadeInRight : FadeInLeft).duration(260);

  const footer =
    step === 1 ? (
      <Button label={t('common.next')} iconRight="arrow-right" disabled={!vehicleOk} onPress={() => goStep(2)} />
    ) : step === 2 ? (
      <Row gap={space(1.5)}>
        <Button kind="secondary" icon="arrow-left" label={t('common.back')} onPress={() => goStep(1)} style={{ flex: 0.8 }} />
        <Button label={t('common.next')} iconRight="arrow-right" disabled={!official || !over} onPress={() => goStep(3)} style={{ flex: 1.2 }} />
      </Row>
    ) : (
      <Row gap={space(1.5)}>
        <Button kind="secondary" icon="arrow-left" label={t('common.back')} onPress={() => goStep(2)} style={{ flex: 0.8 }} />
        <Button
          kind="danger"
          icon="send"
          label={t('report.submit')}
          disabled={!consent}
          loading={busy}
          onPress={submit}
          style={{ flex: 1.2 }}
        />
      </Row>
    );

  return (
    // Room for the "you were charged too much" line under the amount.
    <Screen footer={footer} keyboardRoom={step === 2 ? 96 : 48}>
      {/* Named step bar */}
      <View style={{ flexDirection: 'row', gap: space(1) }} accessible accessibilityLabel={t('report.step', { n: step })}>
        {stepNames.map((name, i) => {
          const n = i + 1;
          const on = n <= step;
          return (
            <View key={name} style={{ flex: 1, gap: 6 }}>
              <View style={[styles.stepBar, { backgroundColor: on ? colors.primary : colors.border }]} />
              <Row gap={4}>
                {n < step ? (
                  <Icon name="check-circle" size={16} color={colors.primary} />
                ) : (
                  <AppText variant="small" bold color={on ? colors.primary : colors.textMuted}>
                    {n}
                  </AppText>
                )}
                <AppText variant="small" bold={n === step} color={on ? colors.text : colors.textMuted} numberOfLines={1}>
                  {name}
                </AppText>
              </Row>
            </View>
          );
        })}
      </View>

      <Animated.View key={step} entering={entering} style={{ gap: space(2) }}>
        {step === 1 && (
          <>
            <AppText variant="h1" accessibilityRole="header">
              {t('report.photoTitle')}
            </AppText>
            <PressableScale accessibilityRole="button" accessibilityLabel={photoUri ? t('report.retake') : t('report.takePhoto')} onPress={takePhoto} style={[styles.photo, !photoUri && styles.photoEmpty]}>
              {photoUri ? (
                <>
                  <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
                  <View style={styles.retake}>
                    <Icon name="camera-retake" size={18} color="#fff" />
                    <AppText variant="small" bold color="#fff">
                      {t('report.retake')}
                    </AppText>
                  </View>
                </>
              ) : (
                <>
                  <IconTile name="camera-outline" size={64} round />
                  <AppText variant="label" color={colors.primary}>
                    {t('report.addPhoto')}
                  </AppText>
                </>
              )}
            </PressableScale>
            <Field
              label={t('report.vehicleNo')}
              icon="card-text-outline"
              value={vehicleNo}
              onChangeText={(s) => setVehicleNo(s.toUpperCase())}
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="next"
              onSubmitEditing={() => vehicleOk && goStep(2)}
              maxLength={15}
              placeholder="TRC-1234"
              hint={t('report.ocrNote')}
            />
          </>
        )}

        {step === 2 && (
          <>
            <AppText variant="h1" accessibilityRole="header">
              {t('report.tripTitle')}
            </AppText>
            {noMatrix ? (
              <>
                <Banner tone="info" title={t('ui.noTrikeTitle', { city: pack.meta.cityName })} text={t('ui.noTrikeBody')} />
                <Field
                  label={`${t('ui.enterOfficial')} (₱)`}
                  icon="file-document-check-outline"
                  value={officialText}
                  onChangeText={(v) => setOfficialText(v.replace(/[^0-9.]/g, ''))}
                  keyboardType="decimal-pad"
                  maxLength={7}
                  placeholder="20"
                />
              </>
            ) : byDistance ? (
              <>
                <DistanceInput label={t('trike.km')} value={kmText} onChange={setKmText} presets={[1, 2, 4, 6, 8]} />
                <AppText variant="small" color={colors.textMuted}>
                  {t('trike.kmHint')}
                </AppText>
              </>
            ) : (
              <>
                <SelectField label={t('fares.from')} icon="circle-slice-8" iconColor={colors.primary} placeholder={t('ui.selectZone')} value={fromZone} onChange={setFromZone} options={zoneOptions} />
                <SelectField label={t('fares.to')} icon="map-marker" iconColor={colors.alert} placeholder={t('ui.selectZone')} value={toZone} onChange={setToZone} options={zoneOptions} />
              </>
            )}
            {!noMatrix && fromZone && toZone && !official && <Banner tone="info" text={t('fares.noFare')} />}
            {official && !noMatrix && (
              <View style={[styles.card, shadow.sm, { flexDirection: 'row', alignItems: 'center' }]}>
                <IconTile name="file-document-check-outline" color={colors.success} bg={colors.successSoft} />
                <View style={{ flex: 1 }}>
                  <AppText variant="small" color={colors.textMuted}>
                    {t('trike.listed')}
                  </AppText>
                  <AppText variant="big" bold>
                    {formatPeso(official.amount)}
                  </AppText>
                  <EvidenceNote of={official} source={official.source} />
                </View>
              </View>
            )}
            <Field
              label={`${t('report.charged')} (₱)`}
              icon="cash"
              value={chargedText}
              onChangeText={(s) => setChargedText(s.replace(/[^0-9.]/g, ''))}
              keyboardType="decimal-pad"
              returnKeyType="next"
              onSubmitEditing={() => over > 0 && goStep(3)}
              maxLength={7}
              placeholder="80"
            />
            {official && charged !== undefined && (
              <Banner tone={over > 0 ? 'alert' : 'info'} text={over > 0 ? t('report.over', { amount: formatPeso(over) }) : t('report.notOver')} />
            )}
          </>
        )}

        {step === 3 && official && charged !== undefined && (
          <>
            <AppText variant="h1" accessibilityRole="header">
              {t('report.reviewTitle')}
            </AppText>
            <View style={[styles.card, shadow.md, { gap: space(1.5) }]}>
              <Review icon="card-text-outline" label={t('report.vehicleNo')} value={vehicleNo} onEdit={() => goStep(1)} />
              <Review
                icon="map-marker-path"
                label={t('report.tripTitle')}
                value={noMatrix ? pack.meta.cityName : byDistance ? `${pack.meta.cityName} · ${kmText} km` : `${matrix.zones.find((z) => z.id === fromZone)?.name} → ${matrix.zones.find((z) => z.id === toZone)?.name}`}
                onEdit={() => goStep(2)}
              />
              <Review icon="cash" label={`${t('report.charged')} / ${t('report.officialFare')}`} value={`${formatPeso(charged)} / ${formatPeso(official.amount)}`} onEdit={() => goStep(2)} />
              <Review icon="camera-outline" label={t('report.photoTitle')} value={photoUri ? '✓' : '—'} onEdit={() => goStep(1)} />
              <View style={styles.overPill}>
                <Icon name="alert-octagon-outline" size={18} color={colors.alert} />
                <AppText variant="label" color={colors.alert}>
                  {t('report.over', { amount: formatPeso(over) })}
                </AppText>
              </View>
            </View>
            <Field label={t('report.note')} icon="note-text-outline" value={note} onChangeText={setNote} maxLength={480} multiline />
            <Banner tone="info" text={t('report.privacy')} />
            <Checkbox label={t('report.consent')} checked={consent} onChange={setConsent} />
            {error && <Banner tone="alert" text={error} />}
          </>
        )}
      </Animated.View>
    </Screen>
  );
}

/** Review line with an Edit shortcut back to the step that owns it (user control). */
function Review({ icon, label, value, onEdit }: { icon: Parameters<typeof Icon>[0]['name']; label: string; value: string; onEdit: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <Row gap={space(1.5)}>
      <Icon name={icon} size={20} color={colors.textMuted} />
      <View style={{ flex: 1 }}>
        <AppText variant="small" color={colors.textMuted}>
          {label}
        </AppText>
        <AppText variant="label">{value}</AppText>
      </View>
      <PressableScale accessibilityRole="button" accessibilityLabel={`${t('common.edit')}: ${label}`} onPress={onEdit} haptics="select" hitSlop={10} style={{ padding: 6 }}>
        <Icon name="pencil-outline" size={20} color={colors.primary} />
      </PressableScale>
    </Row>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  stepBar: { height: 5, borderRadius: 3 },
  photo: {
    height: 200,
    borderRadius: radius.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(1),
    backgroundColor: colors.surface,
  },
  photoEmpty: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.borderStrong, backgroundColor: colors.primarySoft },
  retake: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.overlay,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space(2), gap: space(1.5) },
  overPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.alertSoft, borderRadius: radius.md, padding: space(1.25) },
  doneDisc: { width: 132, height: 132, borderRadius: 66, alignItems: 'center', justifyContent: 'center' },
}));
