const lightColors = {
  background: '#F8F7F3',
  surface: '#FFFFFF',
  ink: '#20231F',
  muted: '#73766F',
  border: '#E5E4DE',
  accent: '#496A5A',
  accentSoft: '#E1ECE4',
  accentFill: '#496A5A',
  inkFill: '#20231F',
  white: '#FFFFFF',
} as const;

const lightPalette = {
  paper: '#FAF8F3', panel: '#FFFDFA', line: '#E4DED3', forest: '#142820', green: '#315644',
  sage: '#EDF1E9', gold: '#E4CA9B', cream: '#FFF8EA', muted: '#64685F',
  greenFill: '#315644', forestFill: '#142820', goldText: '#765629', goldLine: '#92703C',
  danger: '#923F35', dangerFill: '#923F35',
} as const;

export type ThemeMode = 'light' | 'dark';
export type AppTheme = {
  mode: ThemeMode;
  colors: Record<keyof typeof lightColors, string>;
  palette: Record<keyof typeof lightPalette, string>;
};

export const appThemes: Record<ThemeMode, AppTheme> = {
  light: { mode: 'light', colors: lightColors, palette: lightPalette },
  dark: {
    mode: 'dark',
    colors: {
      background: '#141B17', surface: '#1D2821', ink: '#F4F0E7', muted: '#B7BFB3', border: '#36443B',
      accent: '#B0D2BA', accentSoft: '#283E32', accentFill: '#38664F', inkFill: '#263D31', white: '#FFFFFF',
    },
    palette: {
      paper: '#141B17', panel: '#1D2821', line: '#36443B', forest: '#F4F0E7', green: '#B0D2BA',
      sage: '#283E32', gold: '#E4CA9B', cream: '#FFF8EA', muted: '#B7BFB3',
      greenFill: '#38664F', forestFill: '#142820', goldText: '#E4CA9B', goldLine: '#D2AD70',
      danger: '#FFB4A9', dangerFill: '#923F35',
    },
  },
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

export const typography = {
  display: { fontSize: 32, lineHeight: 38, fontFamily: 'PlayfairDisplay_700Bold' },
  title: { fontSize: 24, lineHeight: 30, fontFamily: 'PlayfairDisplay_700Bold' },
  heading: { fontSize: 18, lineHeight: 24, fontFamily: 'Manrope_700Bold' },
  body: { fontSize: 16, lineHeight: 25, fontFamily: 'Manrope_400Regular' },
  caption: { fontSize: 13, lineHeight: 18, fontFamily: 'Manrope_600SemiBold' },
};
export const platformFont = 'Manrope_400Regular';
export const displayFont = 'PlayfairDisplay_700Bold';
