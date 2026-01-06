import { useTheme } from '@/contexts/ThemeContext';
import { useColorScheme as useRNColorScheme } from 'react-native';

export function useColorScheme(): 'light' | 'dark' {
  try {
    const { theme } = useTheme();
    return theme;
  } catch {
    // Fallback to system color scheme if ThemeContext is not available
    return useRNColorScheme() ?? 'light';
  }
}
