import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

/** Google Maps crashes on Android without a key. Expo Go brings its own; an installed app needs one at build time. */
export const HAS_MAP =
  Platform.OS === 'ios' ||
  (Platform.OS === 'android' &&
    (Constants.executionEnvironment === ExecutionEnvironment.StoreClient || Constants.expoConfig?.extra?.googleMaps === true));
