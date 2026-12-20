import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { useEffect, useMemo } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { PlayfairDisplay_500Medium, PlayfairDisplay_600SemiBold, PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display';
import { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold } from '@expo-google-fonts/manrope';
import { AppNavigator } from './src/app/AppNavigator';
import { AppProvider, useApp } from './src/app/AppProvider';
import { AppThemeProvider, useAppTheme } from './src/shared/design/AppTheme';

export default function App() {
  const [fontsLoaded,fontError] = useFonts({ PlayfairDisplay_500Medium, PlayfairDisplay_600SemiBold, PlayfairDisplay_700Bold, Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold });
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <AppProvider>
        <ThemedApp />
      </AppProvider>
    </SafeAreaProvider>
  );
}

function ThemedApp() {
  const { readerSettings } = useApp();
  return (
    <AppThemeProvider mode={readerSettings.theme}>
      <AppNavigation />
    </AppThemeProvider>
  );
}

function AppNavigation() {
  const { mode, colors } = useAppTheme();
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const root = document.documentElement;
    const previous = root.style.colorScheme;
    root.style.colorScheme = mode;
    return () => { root.style.colorScheme = previous; };
  }, [mode]);
  const navigationTheme = useMemo(() => {
    const base = mode === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base, colors: {
        ...base.colors, primary: colors.accent, text: colors.ink, card: colors.surface,
        border: colors.border, background: colors.background, notification: colors.accent,
      },
    };
  }, [colors, mode]);
  return (
    <NavigationContainer theme={navigationTheme}>
      <AppNavigator />
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
    </NavigationContainer>
  );
}
