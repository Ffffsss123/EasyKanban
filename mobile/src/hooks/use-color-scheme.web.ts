import type { ColorSchemeName } from 'react-native';

export function useColorScheme(): ColorSchemeName {
  // Web styling is currently light-only; system dark mode would mismatch static Tailwind colors.
  return 'light';
}
