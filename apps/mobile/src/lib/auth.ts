import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import type { AuthTokens } from '@biyaheko/shared-types';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** Secrets live in the Android Keystore / iOS Keychain, never in AsyncStorage (plan §13.3). */
const secureStorage = Platform.OS === 'web'
  // The browser preview has no Keystore: kept until the tab closes.
  ? {
      getItem: (k: string) => globalThis.sessionStorage?.getItem(k) ?? null,
      setItem: (k: string, v: string) => globalThis.sessionStorage?.setItem(k, v),
      removeItem: (k: string) => globalThis.sessionStorage?.removeItem(k),
    }
  : {
      getItem: (k: string) => SecureStore.getItemAsync(k),
      setItem: (k: string, v: string) => SecureStore.setItemAsync(k, v),
      removeItem: (k: string) => SecureStore.deleteItemAsync(k),
    };

interface AuthState {
  tokens: AuthTokens | null;
  /** Random secret that stands for this phone. Made the first time something is sent, not before. */
  deviceKey: string | null;
  setTokens: (t: AuthTokens | null) => void;
  /** This phone becomes a stranger to the server again. */
  forget: () => void;
}

/** There is no login: the phone introduces itself with its own random key (see `connect` in api.ts). */
export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      tokens: null,
      deviceKey: null,
      setTokens: (tokens) => set({ tokens }),
      forget: () => set({ tokens: null, deviceKey: null }),
    }),
    { name: 'biyaheko.auth', storage: createJSONStorage(() => secureStorage) },
  ),
);

/** Waits for the saved key, so a phone never gets a second one by accident. Gives up if storage is broken. */
function loaded(): Promise<void> {
  if (useAuth.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      stop();
      clearTimeout(timer);
      resolve();
    };
    const stop = useAuth.persist.onFinishHydration(done);
    const timer = setTimeout(done, 3000);
  });
}

export async function deviceKey(): Promise<string> {
  await loaded();
  const saved = useAuth.getState().deviceKey;
  if (saved) return saved;
  const fresh = [...Crypto.getRandomBytes(32)].map((b) => b.toString(16).padStart(2, '0')).join('');
  useAuth.setState({ deviceKey: fresh });
  return fresh;
}

/** Has this phone ever sent something? */
export const isKnown = () => Boolean(useAuth.getState().deviceKey);
