import { Ionicons } from '@expo/vector-icons';
import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { spacing, typography } from '../../shared/design/theme';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';

export function ReaderDialog({ title, onClose, busy = false, wide = false, children }: PropsWithChildren<{
  title: string;
  onClose: () => void;
  busy?: boolean;
  wide?: boolean;
}>) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  function dismiss() {
    if (!busy) onClose();
  }

  return (
    <Modal animationType="fade" transparent onRequestClose={dismiss}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <Pressable accessible={false} disabled={busy} onPress={dismiss} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[styles.dialog,wide&&styles.wideDialog]}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close dialog"
              disabled={busy}
              onPress={dismiss}
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}
            >
              <Ionicons name="close" size={22} color={palette.green} />
            </Pressable>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ palette }) => ({
  backdrop: { flex: 1, backgroundColor: '#101F19AA', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  dialog: { width: '100%', maxWidth: 480, maxHeight: '90%', borderRadius: 22, padding: spacing.lg, backgroundColor: palette.panel },
  wideDialog: {maxWidth:760},
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.md },
  title: { ...typography.title, color: palette.forest, flexShrink: 1 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.sage },
  pressed: { opacity: 0.72 },
}));
