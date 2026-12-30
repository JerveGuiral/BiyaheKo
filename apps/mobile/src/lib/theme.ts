import type { Mode } from '@biyaheko/fare-engine';
import type MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';
import { Platform, StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import { useSettings } from './store';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

/**
 * Design tokens: a calm Mindanao morning. Misty sea-green surfaces, one teal for actions, mango for the
 * main button. Nothing is pure white or pure black and saturation is low, to be easy on the eyes on a
 * long ride. Screens never import a colour directly: they read the current palette with `useTheme()` /
 * `makeStyles()`, so switching themes needs no restart. `npm run check:contrast -w @biyaheko/mobile`
 * checks the pairs in use against WCAG AA.
 */
const light = {
  primary: '#22696F',
  primaryDark: '#184F55',
  primaryLight: '#5FA3A5',
  primarySoft: '#DDEEEC',
  accent: '#F6C762', // always with dark text
  accentSoft: '#FFF6E2',
  accentBorder: '#F0DDB0',
  alert: '#B23A3F', // emergency and overcharge only
  alertSoft: '#FBEAE7',
  alertText: '#832A2F',
  alertBorder: '#EBC5C2',
  success: '#2D6C4B',
  successSoft: '#E1F1E7',
  successText: '#22573C',
  bg: '#F3F6F4',
  /** Top of every screen; fades into `bg`. Navigation headers use it too, so there is no seam. */
  wash: '#E2EFEE',
  washWarm: '#FBEBD3',
  surface: '#FDFEFD',
  surfaceAlt: '#EBF1EF',
  border: '#DEE8E5',
  borderStrong: '#7B8D8B', // 3:1 on a card: outlines of controls
  text: '#22313A',
  textMuted: '#4E6068',
  placeholder: '#586A71',
  onPrimary: '#FFFFFF',
  onAccent: '#2B2412',
  onAlert: '#FFFFFF',
  warnBg: '#FFF4DC',
  warnText: '#674A10',
  warnTile: '#FBE3AE',
  /** Coins and bills keep the colours of real money. */
  coin: '#FCE5AC',
  coinEdge: '#DDB458',
  coinText: '#674A10',
  bill: '#DCEEDD',
  billEdge: '#A0CBA3',
  billText: '#22573C',
  live: '#6B4A8E',
  liveSoft: '#EFE8F6',
  skeleton: '#E0E9E7',
  skeletonShine: '#F1F6F4',
  mapBg: '#E4ECEA',
  overlay: 'rgba(24,42,48,0.42)',
};

export type Palette = typeof light;

/** Dark: deep sea-ink surfaces (not pure black, which smears on cheap AMOLED panels), lighter hues. */
const dark: Palette = {
  primary: '#8CCFCD',
  primaryDark: '#B7E4E1',
  primaryLight: '#5FA3A5',
  primarySoft: '#1D3B3F',
  accent: '#F1CB7C',
  accentSoft: '#2B2617',
  accentBorder: '#544825',
  alert: '#F2A09B',
  alertSoft: '#3A2123',
  alertText: '#F8C9C4',
  alertBorder: '#66393B',
  success: '#93D0A8',
  successSoft: '#1B3427',
  successText: '#BBE4C7',
  bg: '#10191D',
  wash: '#17282D',
  washWarm: '#2A2A24',
  surface: '#1A262B',
  surfaceAlt: '#233238',
  border: '#2D3E44',
  borderStrong: '#75898F',
  text: '#E7EEEE',
  textMuted: '#AABBBE',
  placeholder: '#97A9AD',
  onPrimary: '#0C2A2D',
  onAccent: '#2B2412',
  onAlert: '#3B1013',
  warnBg: '#2E2816',
  warnText: '#F5D999',
  warnTile: '#483D1E',
  coin: '#EFD28A',
  coinEdge: '#C39B46',
  coinText: '#4A3600',
  bill: '#C2DFC4',
  billEdge: '#82B187',
  billText: '#1A4227',
  live: '#D3BBEC',
  liveSoft: '#33283F',
  skeleton: '#24333A',
  skeletonShine: '#30424A',
  mapBg: '#1B282D',
  overlay: 'rgba(4,10,12,0.6)',
};

/** Text on these gradients is always white, in both themes. */
type Stops = readonly [string, string, ...string[]];
const gradients: Record<'hero' | 'sun' | 'alert' | 'success', Stops> = {
  hero: ['#2C757B', '#1D5B62'],
  sun: ['#FAD98C', '#F6C762'],
  alert: ['#B8454A', '#97313A'],
  success: ['#3A7D5A', '#2A6547'],
};
const gradientsDark: typeof gradients = {
  ...gradients,
  hero: ['#24636A', '#184A50'],
};

export type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night';
export interface Sky {
  /** Top to bottom. Dark text (light theme) or light text (dark theme) is readable on every stop. */
  stops: Stops;
  sun: string;
  cloud: string;
  far: string;
  mid: string;
  near: string;
  road: string;
}
/** The Home header follows the real sky, kept pale so the greeting stays easy to read. */
const skyLight: Record<SkyPhase, Sky> = {
  dawn: { stops: ['#DCE9F0', '#F8E8DE', '#FCE3CB'], sun: '#FBC98A', cloud: '#FFF8F1', far: '#CFD7DC', mid: '#A9C8BF', near: '#83B3A7', road: '#6E8F8C' },
  day: { stops: ['#C9E4EA', '#DDEFEF', '#EEF6EE'], sun: '#FBDD92', cloud: '#FBFEFE', far: '#B9D5D8', mid: '#9CCBBB', near: '#79B3A2', road: '#6B908D' },
  dusk: { stops: ['#DAD8EA', '#F3DADA', '#FBDCBD'], sun: '#F7AE7F', cloud: '#FDEDE6', far: '#C4BDD0', mid: '#A9A9BB', near: '#839DA2', road: '#6C8089' },
  night: { stops: ['#D5DDEB', '#DDE4EE', '#E5EBF0'], sun: '#FBF3D8', cloud: '#EAF0F7', far: '#B1BED2', mid: '#8FA6B8', near: '#738E9E', road: '#5F7887' },
};
const skyDark: Record<SkyPhase, Sky> = {
  dawn: { stops: ['#1B2C3A', '#2E3440', '#443A3C'], sun: '#E2AC78', cloud: '#3A4550', far: '#2B3B46', mid: '#24413F', near: '#1D3533', road: '#33474A' },
  day: { stops: ['#18343D', '#1C3B42', '#20413F'], sun: '#E3C27B', cloud: '#2D4C54', far: '#25464F', mid: '#234A46', near: '#1C3B38', road: '#33494B' },
  dusk: { stops: ['#232740', '#382C40', '#4A3439'], sun: '#DB9670', cloud: '#44384B', far: '#333149', mid: '#2A3844', near: '#213138', road: '#364248' },
  night: { stops: ['#111C2B', '#152433', '#192C37'], sun: '#E9E3C9', cloud: '#22344A', far: '#1C2F40', mid: '#1B3540', near: '#162B33', road: '#2B3D45' },
};

/** Soft elevation. Dark surfaces are separated by lightness, so their shadows can be cheaper. */
const shadowLight = {
  sm: { boxShadow: '0px 1px 3px rgba(34, 74, 78, 0.07)' },
  md: { boxShadow: '0px 8px 24px rgba(34, 74, 78, 0.08)' },
  lg: { boxShadow: '0px 14px 36px rgba(34, 74, 78, 0.14)' },
};
const shadowDark: typeof shadowLight = {
  sm: { boxShadow: '0px 1px 2px rgba(0, 0, 0, 0.35)' },
  md: { boxShadow: '0px 4px 12px rgba(0, 0, 0, 0.35)' },
  lg: { boxShadow: '0px 8px 24px rgba(0, 0, 0, 0.45)' },
};

interface ModeLook {
  /** Icon and text colour on `soft` or on a surface. */
  color: string;
  soft: string;
  /** Filled backgrounds and map lines; text and icons on it are white, in both themes. */
  solid: string;
  icon: IconName;
}

/** Mode colours are always paired with an icon and a label, never colour alone. */
const modeLight: Record<Mode, ModeLook> = {
  jeep: { color: '#9A4B1D', soft: '#FBECE0', solid: '#A65522', icon: 'jeepney' },
  modern_jeep: { color: '#85491F', soft: '#F8ECE2', solid: '#85491F', icon: 'van-passenger' },
  bus: { color: '#2F6299', soft: '#E3EDF7', solid: '#35689F', icon: 'bus' },
  bus_aircon: { color: '#2B4F87', soft: '#E4EBF7', solid: '#2B4F87', icon: 'bus-side' },
  uv: { color: '#6B4A8E', soft: '#EFE8F6', solid: '#6B4A8E', icon: 'van-utility' },
  train: { color: '#B23A3F', soft: '#FBEAE7', solid: '#B23A3F', icon: 'train' },
  ferry: { color: '#1F6B60', soft: '#DFF0EC', solid: '#1F6B60', icon: 'ferry' },
  tricycle: { color: '#3A6B3C', soft: '#E6F2E4', solid: '#437546', icon: 'rickshaw' },
  walk: { color: '#4E6068', soft: '#EBF1EF', solid: '#566870', icon: 'walk' },
};
const modeDark: Record<Mode, ModeLook> = {
  jeep: { ...modeLight.jeep, color: '#F2B58C', soft: '#392A20' },
  modern_jeep: { ...modeLight.modern_jeep, color: '#EFC3A3', soft: '#392A20' },
  bus: { ...modeLight.bus, color: '#A3C8EC', soft: '#1F3145' },
  bus_aircon: { ...modeLight.bus_aircon, color: '#B4CBF0', soft: '#222F48' },
  uv: { ...modeLight.uv, color: '#D3BBEC', soft: '#33283F' },
  train: { ...modeLight.train, color: '#F2A09B', soft: '#3A2123' },
  ferry: { ...modeLight.ferry, color: '#92D3C7', soft: '#1B3632' },
  tricycle: { ...modeLight.tricycle, color: '#A3D1A2', soft: '#213424' },
  walk: { ...modeLight.walk, color: '#AABBBE', soft: '#233238' },
};

export interface Theme {
  dark: boolean;
  colors: Palette;
  gradients: typeof gradients;
  sky: Record<SkyPhase, Sky>;
  shadow: typeof shadowLight;
  modeStyle: Record<Mode, ModeLook>;
}

export const themes: { light: Theme; dark: Theme } = {
  light: { dark: false, colors: light, gradients, sky: skyLight, shadow: shadowLight, modeStyle: modeLight },
  dark: { dark: true, colors: dark, gradients: gradientsDark, sky: skyDark, shadow: shadowDark, modeStyle: modeDark },
};

/** The theme in use: the user's choice in "Ako", or the phone's setting. */
export function useTheme(): Theme {
  const pref = useSettings((s) => s.theme);
  const system = useColorScheme();
  const isDark = pref === 'system' ? system === 'dark' : pref === 'dark';
  return isDark ? themes.dark : themes.light;
}

type Named<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

/** Theme-aware StyleSheet: each sheet is built at most once per theme. */
export function makeStyles<T extends Named<T>>(build: (theme: Theme) => T & Named<unknown>): () => T {
  const cache = new Map<Theme, T>();
  return function useStyles() {
    const theme = useTheme();
    let sheet = cache.get(theme);
    if (!sheet) {
      sheet = StyleSheet.create(build(theme) as T);
      cache.set(theme, sheet);
    }
    return sheet;
  };
}

/** 8-pt grid. */
export const space = (n: number) => n * 8;
export const radius = { sm: 10, md: 16, lg: 24, xl: 32, pill: 999 };
/** Minimum touch target (Material: 48 dp). Primary actions use 56. */
export const TOUCH = 48;
export const TOUCH_LG = 56;

/**
 * Plus Jakarta Sans, one file per weight. Android ignores `fontWeight` on custom fonts, so the weight is
 * chosen by family name. (It has the ₱ sign, which many popular fonts lack.) Loaded in app/_layout.tsx.
 */
/** Text boxes show focus with their border, so the browser's own black outline is removed (web only). */
export const NO_OUTLINE = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;

export const FONT = {
  regular: 'PlusJakartaSans_400Regular',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  heavy: 'PlusJakartaSans_800ExtraBold',
} as const;

/** Height of the floating tab bar, without the phone's own bottom inset. */
export const TAB_BAR = 68;
export const tabBarBottom = (inset: number) => Math.max(inset, 8) + 4;
