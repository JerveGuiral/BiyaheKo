import '@/lib/i18n';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import { useFonts } from 'expo-font';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRouter, type ErrorBoundaryProps } from 'expo-router';
import * as SystemUI from 'expo-system-ui';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import i18n from '@/lib/i18n';
import { useOnline } from '@/lib/network';
import { flushReports } from '@/lib/reportQueue';
import { useSettings } from '@/lib/store';
import { FONT, space, useTheme } from '@/lib/theme';
import { AppText, Button, IconTile } from '@/components/ui';

// The jeepney stays on screen until the settings and the font are ready, so there is no blank flash.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const queryClient = new QueryClient({
  defaultOptions: {
    // Cheap on data: no refetch storms, short retries (plan §10.1 "cheap and light").
    queries: { retry: 1, staleTime: 60_000, refetchOnWindowFocus: false },
  },
});

// Outside React: the language is right before the first screen draws, and follows every change.
// Called once by hand too, because on web the settings are loaded before we can subscribe.
function syncLanguage({ lang }: { lang: string }) {
  if (i18n.language !== lang) void i18n.changeLanguage(lang);
}
syncLanguage(useSettings.getState());
useSettings.subscribe(syncLanguage);

function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(useSettings.persist.hasHydrated());
  useEffect(() => {
    const unsub = useSettings.persist.onFinishHydration(() => setHydrated(true));
    setHydrated(useSettings.persist.hasHydrated());
    return unsub;
  }, []);
  return hydrated;
}

/** Shown instead of a white screen when a screen crashes. */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: space(3), gap: space(2) }}>
      <View style={{ alignItems: 'center', gap: space(1.5) }}>
        <IconTile name="alert-circle-outline" size={72} round />
        <AppText variant="h1" center accessibilityRole="header">
          {t('oops.title')}
        </AppText>
        <AppText center color={colors.textMuted}>
          {t('oops.body')}
        </AppText>
      </View>
      <Button icon="refresh" label={t('common.retry')} onPress={() => void retry()} />
      <Button
        kind="secondary"
        icon="home-outline"
        label={t('oops.home')}
        onPress={() => {
          router.replace('/');
          void retry();
        }}
      />
    </View>
  );
}

export default function RootLayout() {
  const { colors, dark } = useTheme();
  const { t } = useTranslation();
  const hydrated = useHydrated();
  const online = useOnline();
  // Bundled with the app, so this never needs a connection. If it fails, the phone's own font is used.
  const [fontsReady, fontError] = useFonts({ PlusJakartaSans_400Regular, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold });

  // The window behind the app, seen while the keyboard or a transition uncovers it.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.bg).catch(() => undefined);
  }, [colors.bg]);

  // Send queued reports as soon as a connection comes back.
  useEffect(() => {
    if (online && hydrated) void flushReports();
  }, [online, hydrated]);

  const ready = hydrated && (fontsReady || !!fontError);
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);
  if (!ready) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <KeyboardProvider>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.wash },
            headerTintColor: colors.text,
            headerTitleStyle: { fontFamily: FONT.bold, fontSize: 17 },
            headerShadowVisible: false,
            headerBackButtonDisplayMode: 'minimal',
            contentStyle: { backgroundColor: colors.bg },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="search" options={{ title: t('home.where') }} />
          <Stack.Screen name="results" options={{ title: t('results.title') }} />
          <Stack.Screen name="route" options={{ title: t('route.title') }} />
          <Stack.Screen name="trip" options={{ headerShown: false, gestureEnabled: false, animation: 'fade_from_bottom' }} />
          <Stack.Screen name="report-new" options={{ title: t('report.newReport') }} />
          <Stack.Screen name="city" options={{ title: t('city.title'), presentation: 'modal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="pick" options={{ headerShown: false, animation: 'fade_from_bottom' }} />
          <Stack.Screen name="about" options={{ title: t('more.about') }} />
        </Stack>
        </KeyboardProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}
