import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Screen } from '../../shared/design/Screen';
import { displayFont, platformFont, spacing } from '../../shared/design/theme';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';

export function BookReaderScreen() {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const navigation = useNavigation(); const route = useRoute<any>(); const { bookTitle, chapterTitle, kind } = route.params ?? {}; return <Screen><Pressable onPress={() => navigation.goBack()} style={styles.back}><Ionicons name="arrow-back" size={18} color={colors.ink} /><Text style={styles.backText}>Back</Text></Pressable><Text style={styles.eyebrow}>{kind === 'announcement' ? 'ANNOUNCEMENT' : 'CHAPTER 8'}</Text><Text style={styles.title}>{chapterTitle ?? 'A new chapter awaits'}</Text><Text style={styles.book}>{bookTitle ?? 'Letters After Rain'}</Text><Text style={styles.body}>This is the exact destination opened from your notification. The full chapter reader and discussion thread will continue from here.</Text></Screen>; }
const useStyles = createThemedStyles(({ colors }) => ({ back: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: spacing.xl }, backText: { fontFamily: platformFont, color: colors.ink }, eyebrow: { fontFamily: platformFont, color: colors.accent, letterSpacing: 1.2, fontSize: 11 }, title: { fontFamily: displayFont, color: colors.ink, fontSize: 30, marginTop: spacing.sm }, book: { fontFamily: platformFont, color: colors.muted, marginTop: spacing.sm }, body: { fontFamily: platformFont, color: colors.ink, lineHeight: 24, marginTop: spacing.xl } }));
