/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

const tintColorLight = '#0a7ea4';
const tintColorDark = '#fff';

export interface ColorScheme {
  text: string;
  background: string;
  tint: string;
  icon: string;
  tabIconDefault: string;
  tabIconSelected: string;
  cardBackground: string;
  cardBorder: string;
  inputBackground: string;
  inputBorder: string;
  primary: string;
  secondary: string;
  success: string;
  error: string;
  warning: string;
  surface: string;
  surfaceVariant: string;
  overlay: string;
  shadow: string;
}

export const Colors: { light: ColorScheme; dark: ColorScheme } = {
  light: {
    text: '#11181C',
    background: '#fff',
    tint: tintColorLight,
    icon: '#687076',
    tabIconDefault: '#687076',
    tabIconSelected: tintColorLight,
    // Extended colors
    cardBackground: '#FFFFFF',
    cardBorder: '#E2E8F0',
    inputBackground: '#F1F5F9',
    inputBorder: '#E2E8F0',
    primary: '#3B82F6',
    secondary: '#64748B',
    success: '#10B981',
    error: '#EF4444',
    warning: '#F59E0B',
    surface: '#F8FAFC',
    surfaceVariant: '#F1F5F9',
    overlay: 'rgba(0, 0, 0, 0.5)',
    shadow: 'rgba(0, 0, 0, 0.1)',
  },
  dark: {
    text: '#ECEDEE',
    background: '#0F172A',
    tint: tintColorDark,
    icon: '#9BA1A6',
    tabIconDefault: '#9BA1A6',
    tabIconSelected: tintColorDark,
    // Extended colors
    cardBackground: '#1E293B',
    cardBorder: '#334155',
    inputBackground: '#1E293B',
    inputBorder: '#334155',
    primary: '#60A5FA',
    secondary: '#94A3B8',
    success: '#34D399',
    error: '#F87171',
    warning: '#FBBF24',
    surface: '#1E293B',
    surfaceVariant: '#334155',
    overlay: 'rgba(0, 0, 0, 0.7)',
    shadow: 'rgba(0, 0, 0, 0.3)',
  },
};

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
    /** Arabic fonts - iOS supports Arabic well with system fonts */
    arabic: 'system',
    arabicBold: 'system',
    arabicSemiBold: 'system',
    arabicMedium: 'system',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
    /** Arabic fonts - Android supports Arabic well with system fonts */
    arabic: 'sans-serif',
    arabicBold: 'sans-serif',
    arabicSemiBold: 'sans-serif',
    arabicMedium: 'sans-serif',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
    /** Arabic fonts - Web with good Arabic support */
    arabic: "'Cairo', 'Noto Sans Arabic', 'Segoe UI', 'Tahoma', 'Arial', sans-serif",
    arabicBold: "'Cairo', 'Noto Sans Arabic', 'Segoe UI', 'Tahoma', 'Arial', sans-serif",
    arabicSemiBold: "'Cairo', 'Noto Sans Arabic', 'Segoe UI', 'Tahoma', 'Arial', sans-serif",
    arabicMedium: "'Cairo', 'Noto Sans Arabic', 'Segoe UI', 'Tahoma', 'Arial', sans-serif",
  },
});
