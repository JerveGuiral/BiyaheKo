import type { ConfigContext, ExpoConfig } from 'expo/config';
import { AndroidConfig, withAndroidManifest } from 'expo/config-plugins';

/**
 * Extends app.json. Expo Go has its own Google Maps key, so nothing is needed in development.
 * A standalone Android build needs a "Maps SDK for Android" key: set GOOGLE_MAPS_API_KEY as an EAS
 * secret (never commit it). Restrict the key to package app.biyaheko and your signing SHA-1.
 * Without a key the app draws the route on a plain background instead (Google Maps would crash).
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  const result: ExpoConfig = {
    ...(config as ExpoConfig),
    extra: { ...config.extra, googleMaps: Boolean(key) },
    android: {
      ...config.android,
      ...(key ? { config: { ...config.android?.config, googleMaps: { apiKey: key } } } : {}),
    },
  };
  // Android blocks plain http in installed apps. Allow it only in a test build that talks to a PC on
  // the local network; a build for a real https server keeps the protection.
  if (!process.env.EXPO_PUBLIC_API_URL?.startsWith('http://')) return result;
  return withAndroidManifest(result, (c) => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults).$['android:usesCleartextTraffic'] = 'true';
    return c;
  });
};
