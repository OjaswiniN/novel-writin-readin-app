import { createContext, useContext, type PropsWithChildren } from 'react';
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import { appThemes, type AppTheme, type ThemeMode } from './theme';

const AppThemeContext = createContext(appThemes.light);

export function AppThemeProvider({ mode, children }: PropsWithChildren<{ mode: ThemeMode }>) {
  return <AppThemeContext.Provider value={appThemes[mode]}>{children}</AppThemeContext.Provider>;
}

export function useAppTheme() {
  return useContext(AppThemeContext);
}

type NamedStyles<T> = { [Name in keyof T]: ViewStyle | TextStyle | ImageStyle };

export function createThemedStyles<const T extends NamedStyles<T>>(createStyles: (theme: AppTheme) => T) {
  const styles = {
    light: StyleSheet.create(createStyles(appThemes.light)),
    dark: StyleSheet.create(createStyles(appThemes.dark)),
  };
  return function useStyles() {
    return styles[useAppTheme().mode];
  };
}
