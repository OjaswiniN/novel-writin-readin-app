import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { spacing, typography } from '../../shared/design/theme';
import type { Book, LibraryBookAction } from '../../shared/types/domain';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';

export function LibraryBookActions({ book, onChange, onClose }: {
  book: Book;
  onChange: (action: LibraryBookAction) => Promise<void>;
  onClose: () => void;
}) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const archived = book.archivedAt !== undefined;

  function dismiss() {
    if (!busy) onClose();
  }

  async function change(action: LibraryBookAction) {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await onChange(action);
      onClose();
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  return (
    <Modal animationType="fade" transparent onRequestClose={dismiss}>
      <View style={styles.backdrop}>
        <Pressable accessible={false} disabled={busy} onPress={dismiss} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={styles.dialog}>
          <View style={styles.heading}>
            <Text accessibilityRole="header" numberOfLines={2} style={styles.title}>
              {confirmRemoval ? 'Remove from library?' : book.title}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close book actions" disabled={busy} onPress={dismiss} style={styles.close}>
              <Ionicons name="close" size={21} color={palette.green} />
            </Pressable>
          </View>

          {confirmRemoval ? (
            <>
              <Text style={styles.description}>{`“${book.title}” will be removed from your saved books.`}</Text>
              <View style={styles.confirmActions}>
                <Pressable accessibilityRole="button" disabled={busy} onPress={dismiss} style={styles.cancel}>
                  <Text style={styles.actionLabel}>Cancel</Text>
                </Pressable>
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => void change('remove')} style={[styles.removeButton, busy && styles.inactive]}>
                  <Text style={styles.removeLabel}>{busy ? 'Removing…' : 'Remove book'}</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void change(archived ? 'restore' : 'archive')}
                style={({ pressed }) => [styles.action, (pressed || busy) && styles.inactive]}
              >
                <Ionicons name={archived ? 'arrow-undo-outline' : 'archive-outline'} size={19} color={palette.green} />
                <Text style={styles.actionLabel}>{archived ? 'Restore to library' : 'Archive'}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => { setConfirmRemoval(true); setError(false); }}
                style={({ pressed }) => [styles.action, (pressed || busy) && styles.inactive]}
              >
                <Ionicons name="remove-circle-outline" size={19} color={styles.dangerText.color} />
                <Text style={[styles.actionLabel, styles.dangerText]}>Remove from library</Text>
              </Pressable>
            </>
          )}
          {error && <Text accessibilityRole="alert" style={styles.dangerText}>Couldn’t update your library. Try again.</Text>}
        </View>
      </View>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ palette, colors }) => ({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, backgroundColor: '#101F19AA' },
  dialog: { width: '100%', maxWidth: 400, padding: spacing.md, gap: spacing.sm, borderRadius: 18, backgroundColor: palette.panel },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.xs },
  title: { ...typography.title, color: palette.forest, flexShrink: 1 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.sage },
  action: { minHeight: 44, paddingHorizontal: spacing.sm, gap: spacing.sm, flexDirection: 'row', alignItems: 'center', borderRadius: 12, backgroundColor: palette.paper },
  actionLabel: { ...typography.caption, color: palette.forest },
  dangerText: { ...typography.caption, color: palette.danger },
  description: { ...typography.body, color: palette.muted, fontSize: 14 },
  confirmActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.sm },
  cancel: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: 12, backgroundColor: palette.sage },
  removeButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: 12, backgroundColor: palette.dangerFill },
  removeLabel: { ...typography.caption, color: colors.white },
  inactive: { opacity: 0.65 },
}));
