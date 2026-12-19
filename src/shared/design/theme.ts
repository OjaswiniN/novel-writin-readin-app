const lightColors = {
  background: '#FAFAFD',
  surface: '#FFFFFF',
  ink: '#191829',
  muted: '#69677A',
  border: '#E8E7EF',
  accent: '#6743CE',
  accentSoft: '#EEE9FF',
  accentFill: '#6743CE',
  inkFill: '#191829',
  white: '#FFFFFF',
} as const;

const lightPalette = {
  paper: '#FFFFFF', panel: '#F9F8FE', line: '#EAE9F1', forest: '#1C1931', green: '#6743CE',
  sage: '#F1EEFF', gold: '#D7C7FF', cream: '#FFFFFF', muted: '#69677A',
  greenFill: '#6743CE', forestFill: '#1C1931', goldText: '#6242BF', goldLine: '#7954EB',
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
      background: '#13121D', surface: '#201E30', ink: '#F7F6FF', muted: '#BBB9D2', border: '#353347',
      accent: '#CAB9FF', accentSoft: '#332B50', accentFill: '#6341C7', inkFill: '#272339', white: '#FFFFFF',
    },
    palette: {
      paper: '#13121D', panel: '#201E30', line: '#353347', forest: '#F7F6FF', green: '#CAB9FF',
      sage: '#332B50', gold: '#D7C7FF', cream: '#FFFFFF', muted: '#BBB9D2',
      greenFill: '#6341C7', forestFill: '#1C1931', goldText: '#D7C7FF', goldLine: '#D2AD70',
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
