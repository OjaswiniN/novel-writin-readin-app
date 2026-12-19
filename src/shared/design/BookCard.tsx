import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Book } from '../types/domain';
import { displayFont, platformFont, spacing, typography } from './theme';
import { createThemedStyles } from './AppTheme';

export function BookCard({ book, action,onOpen }: { onOpen?:()=>void; book: Book; action?: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" onPress={onOpen} style={styles.summary} accessible accessibilityLabel={`${book.title} by ${book.author}`}>
        <View style={styles.cover}><Text style={styles.coverText}>{book.title.slice(0, 1)}</Text></View>
        <View style={styles.details}>
          <Text style={styles.title}>{book.title}</Text>
          <Text style={styles.author}>{book.author}</Text>
          <Text style={styles.category}>{book.category}</Text>
          {book.progress !== undefined && <View style={styles.progressTrack}><View style={[styles.progress, { width: `${book.progress}%` }]} /></View>}
        </View>
      </Pressable>
      {action}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  card: { flexDirection: 'row', padding: spacing.md, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.md },
  summary: { flex: 1, minWidth: 0, flexDirection: 'row' },
  cover: { width: 64, height: 88, borderRadius: 10, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  coverText: { fontFamily: platformFont, color: colors.accent, fontSize: 28, fontWeight: '700' },
  details: { flex: 1, justifyContent: 'center' },
  title: { ...typography.heading, fontFamily: displayFont, color: colors.ink },
  author: { ...typography.body, fontFamily: platformFont, color: colors.muted, marginTop: 2 },
  category: { ...typography.caption, fontFamily: platformFont, color: colors.accent, marginTop: spacing.sm },
  progressTrack: { height: 5, borderRadius: 5, backgroundColor: colors.border, marginTop: spacing.sm, overflow: 'hidden' },
  progress: { height: '100%', borderRadius: 5, backgroundColor: colors.accent },
}));
