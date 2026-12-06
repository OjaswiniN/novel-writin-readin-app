import { Platform } from 'react-native';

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
  display: { fontSize: 32, lineHeight: 38, fontWeight: '700' as const },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700' as const },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '700' as const },
  body: { fontSize: 16, lineHeight: 25, fontWeight: '400' as const },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '500' as const },
};

export const platformFont = Platform.select({ ios: 'System', android: 'sans-serif' }) ?? 'System';
