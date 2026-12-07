import type { PropsWithChildren } from 'react';
import { ScrollView, View } from 'react-native';
import { spacing } from './theme';
import { createThemedStyles } from './AppTheme';

export function Screen({ children, scroll = true }: PropsWithChildren<{ scroll?: boolean }>) {
  const styles = useStyles();
  if (!scroll) return <View style={styles.container}>{children}</View>;
  return <ScrollView contentContainerStyle={styles.content} style={styles.container}>{children}</ScrollView>;
}

const useStyles = createThemedStyles(({ colors }) => ({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
}));
