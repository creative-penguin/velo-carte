import {
  createContext,
  useContext,
  useMemo,
  type PropsWithChildren,
  type ReactElement,
} from 'react';
import { useColorScheme } from 'react-native';

import { darkColors, lightColors, type ColorTokens } from './colors';
import { spacing } from './spacing';
import { typeScale } from './typography';

export interface Theme {
  colorScheme: 'light' | 'dark';
  colors: ColorTokens;
  spacing: typeof spacing;
  typeScale: typeof typeScale;
}

const ThemeContext = createContext<Theme | undefined>(undefined);

export function ThemeProvider({ children }: PropsWithChildren): ReactElement {
  const systemScheme = useColorScheme();
  const colorScheme = systemScheme === 'dark' ? 'dark' : 'light';

  const theme = useMemo<Theme>(
    () => ({
      colorScheme,
      colors: colorScheme === 'dark' ? darkColors : lightColors,
      spacing,
      typeScale,
    }),
    [colorScheme],
  );

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return theme;
}
