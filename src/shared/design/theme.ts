export const colors = {
  background: '#F8F7F3',
  surface: '#FFFFFF',
  ink: '#20231F',
  muted: '#73766F',
  border: '#E5E4DE',
  accent: '#496A5A',
  accentSoft: '#E1ECE4',
  white: '#FFFFFF',
} as const;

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
