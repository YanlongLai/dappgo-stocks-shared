/**
 * DappGo UI kit theme — the single theme entry point for shared components.
 *
 * Each app keeps its own palette and passes it in once at the root:
 *
 *   <DappGoUIProvider app="options" colors={colors} isDark={isDark}>
 *
 * Kit components read the theme with `useUITheme()` and never import an
 * app's theme module. Styles are built once per theme with
 * `createThemedStyles`, so a re-render never allocates new style objects.
 */
import React, { createContext, useContext, useMemo, type ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { LIGHT_FALLBACK_COLORS, UI_STRINGS_EN, type UIStringKey } from './styles';

export { LIGHT_FALLBACK_COLORS, UI_STRINGS_EN, fillTemplate, scaleSize, type UIStringKey } from './styles';

export type DappGoApp = 'options' | 'us' | 'tw';

/** The palette keys kit components read. Every app's ColorScheme satisfies it. */
export interface UIColors {
  background: string;
  backgroundAlt: string;
  card: string;
  cardElevated: string;
  surfaceCard: string;
  text: string;
  textMuted: string;
  textHeading: string;
  accent: string;
  gold: string;
  positive: string;
  negative: string;
  border: string;
}

/** Icon slot: the app renders its own icon set (Ionicons today). */
export type UIIconRenderer = (props: { name: string; size: number; color: string }) => ReactNode;

/**
 * Glass slot: an app that ships `expo-glass-effect` renders its GlassView here
 * (iOS 26+ Liquid Glass). The kit never imports it, so it stays optional.
 */
export type UIGlassRenderer = (props: { children: ReactNode; style: StyleProp<ViewStyle>; isDark: boolean }) => ReactNode;

/** Text slot: kit strings go through the app's translator; English fallback. */
export type UITranslate = (key: UIStringKey) => string;


export interface UITheme {
  app: DappGoApp;
  isDark: boolean;
  colors: UIColors;
  /** Multiplier on base type sizes: Options 1, US / TW 1.1. */
  readingScale: number;
  t: UITranslate;
  icon: UIIconRenderer;
  /** Null when the app or device has no Liquid Glass. */
  glass: UIGlassRenderer | null;
}

const englishT: UITranslate = (key) => UI_STRINGS_EN[key];
const noIcon: UIIconRenderer = () => null;

/** Neutral fallback so a kit component never crashes outside a provider. */
export const FALLBACK_THEME: UITheme = {
  app: 'options',
  isDark: false,
  colors: LIGHT_FALLBACK_COLORS,
  readingScale: 1,
  t: englishT,
  icon: noIcon,
  glass: null,
};

const UIThemeContext = createContext<UITheme>(FALLBACK_THEME);

export interface DappGoUIProviderProps {
  app: DappGoApp;
  isDark: boolean;
  colors: UIColors;
  readingScale?: number;
  t?: UITranslate;
  icon?: UIIconRenderer;
  glass?: UIGlassRenderer | null;
  children: ReactNode;
}

export function DappGoUIProvider({
  app,
  isDark,
  colors,
  readingScale = 1,
  t = englishT,
  icon = noIcon,
  glass = null,
  children,
}: DappGoUIProviderProps) {
  // One object per real theme change: consumers re-render only when it changes.
  const value = useMemo<UITheme>(
    () => ({ app, isDark, colors, readingScale, t, icon, glass }),
    [app, isDark, colors, readingScale, t, icon, glass],
  );
  return <UIThemeContext.Provider value={value}>{children}</UIThemeContext.Provider>;
}

/** Gives a subtree a whole theme, e.g. the inverted palette on the back of a FlipCard. */
export function UIThemeScope({ theme, children }: { theme: UITheme; children: ReactNode }) {
  return <UIThemeContext.Provider value={theme}>{children}</UIThemeContext.Provider>;
}

export function useUITheme(): UITheme {
  return useContext(UIThemeContext);
}

/**
 * Build a style sheet once per theme. The factory runs the first time a given
 * theme is seen and the result is cached on that theme object, so components
 * that call the returned hook on every render get the same styles back.
 */
export function createThemedStyles<T extends StyleSheet.NamedStyles<T>>(
  factory: (theme: UITheme) => T,
): (theme: UITheme) => T {
  const cache = new WeakMap<UITheme, T>();
  return (theme) => {
    let styles = cache.get(theme);
    if (styles == null) {
      styles = StyleSheet.create(factory(theme));
      cache.set(theme, styles);
    }
    return styles;
  };
}
