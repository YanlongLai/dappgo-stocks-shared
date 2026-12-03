/**
 * iOS 26 Liquid Glass material tiers.
 *
 * HIG: glass only on navigation chrome (tab bar, nav bar, sheet handle, modal).
 * Never on content cards — opacity + blur over data hurts contrast and a11y.
 *
 * Pair with expo-blur `<BlurView intensity={...} tint={...} />`. Always provide
 * a solid fallback when `AccessibilityInfo.isReduceTransparencyEnabled()` is
 * true; use `colors.tabBar` (dark) or `colors.surface` (light) as fallback.
 */
import type { ColorSchemeName } from 'react-native';

export type MaterialTier = 'ultraThin' | 'thin' | 'regular' | 'thick';

export type BlurTint =
  | 'systemUltraThinMaterialLight'
  | 'systemThinMaterialLight'
  | 'systemMaterialLight'
  | 'systemThickMaterialLight'
  | 'systemUltraThinMaterialDark'
  | 'systemThinMaterialDark'
  | 'systemMaterialDark'
  | 'systemThickMaterialDark';

interface MaterialSpec {
  intensity: number;
  tintLight: BlurTint;
  tintDark: BlurTint;
}

export const materials: Record<MaterialTier, MaterialSpec> = {
  ultraThin: {
    intensity: 25,
    tintLight: 'systemUltraThinMaterialLight',
    tintDark: 'systemUltraThinMaterialDark',
  },
  thin: {
    intensity: 40,
    tintLight: 'systemThinMaterialLight',
    tintDark: 'systemThinMaterialDark',
  },
  regular: {
    intensity: 60,
    tintLight: 'systemMaterialLight',
    tintDark: 'systemMaterialDark',
  },
  thick: {
    intensity: 80,
    tintLight: 'systemThickMaterialLight',
    tintDark: 'systemThickMaterialDark',
  },
};

export function materialTint(tier: MaterialTier, scheme: ColorSchemeName | 'dark' | 'light'): BlurTint {
  const spec = materials[tier];
  return scheme === 'dark' ? spec.tintDark : spec.tintLight;
}
