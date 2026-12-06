import { StyleSheet, Text } from 'react-native';
import { useApp } from '../../app/AppProvider';
import { BookCard } from '../../shared/design/BookCard';
import { Screen } from '../../shared/design/Screen';
import { colors, platformFont, spacing, typography } from '../../shared/design/theme';

export function LibraryScreen() { const { library } = useApp(); return <Screen><Text style={styles.title}>Your library</Text><Text style={styles.intro}>Keep the stories you want close.</Text>{library.length ? library.map((book) => <BookCard key={book.id} book={book} />) : <Text style={styles.empty}>Your library is empty for now.</Text>}</Screen>; }
const styles = StyleSheet.create({ title: { ...typography.title, fontFamily: platformFont, color: colors.ink }, intro: { ...typography.body, fontFamily: platformFont, color: colors.muted, marginTop: spacing.sm, marginBottom: spacing.xl }, empty: { ...typography.body, fontFamily: platformFont, color: colors.muted, textAlign: 'center', marginTop: spacing.xxl } });
