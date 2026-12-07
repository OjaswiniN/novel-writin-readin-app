import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { spacing, typography } from '../../shared/design/theme';
import type { Book } from '../../shared/types/domain';
import { ReaderDialog } from '../reader/ReaderDialog';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';

export function PublicLibraryDialog({ books, selectedIds, onSave, onClose }: {
  books: Book[];
  selectedIds: string[];
  onSave: (bookIds: string[]) => Promise<void>;
  onClose: () => void;
}) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  const [selected, setSelected] = useState(() => new Set(selectedIds));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    setError(false);
    try {
      await onSave(books.filter((book) => selected.has(book.id)).map((book) => book.id));
      onClose();
    } catch {
      setError(true);
      setSaving(false);
    }
  }

  return (
    <ReaderDialog title="Public library" onClose={onClose} busy={saving}>
      {books.length > 0 ? (
        <>
          <Text style={styles.body}>Choose the saved books to show on your profile.</Text>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {books.map((book) => (
              <Pressable
                key={book.id}
                accessibilityRole="checkbox"
                accessibilityLabel={`${book.title} by ${book.author}`}
                aria-checked={selected.has(book.id)}
                disabled={saving}
                onPress={() => toggle(book.id)}
                style={({ pressed }) => [styles.row, selected.has(book.id) && styles.selectedRow, pressed && styles.pressed]}
              >
                <Ionicons name={selected.has(book.id) ? 'checkbox' : 'square-outline'} size={22} color={palette.green} />
                <View style={styles.bookCopy}>
                  <Text style={styles.bookTitle}>{book.title}</Text>
                  <Text style={styles.body}>{book.author}</Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
          {error && <Text accessibilityRole="alert" style={styles.body}>Couldn’t save your public library. Try again.</Text>}
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            onPress={() => void save()}
            style={({ pressed }) => [styles.save, (pressed || saving) && styles.pressed]}
          >
            <Text style={styles.saveLabel}>{saving ? 'Saving…' : 'Save selection'}</Text>
          </Pressable>
        </>
      ) : <Text style={styles.body}>Saved books will appear here for you to choose.</Text>}
    </ReaderDialog>
  );
}

const useStyles = createThemedStyles(({ palette, colors }) => ({
  body: { ...typography.body, color: palette.muted, fontSize: 14, lineHeight: 20 },
  list: { maxHeight: 320, marginVertical: spacing.md },
  listContent: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: 12, backgroundColor: palette.paper },
  selectedRow: { backgroundColor: palette.sage },
  bookCopy: { flex: 1, minWidth: 0 },
  bookTitle: { ...typography.caption, color: palette.forest },
  save: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: palette.greenFill },
  saveLabel: { ...typography.caption, color: colors.white },
  pressed: { opacity: 0.72 },
}));
