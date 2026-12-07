import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { spacing, typography } from '../../shared/design/theme';
import { ReaderDialog } from '../reader/ReaderDialog';
import type { SocialAction } from './readerSocial';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';

export function ReaderOptionsDialog({ blocked, muted, onChange, onClose }: {
  blocked: boolean;
  muted: boolean;
  onChange: (action: SocialAction) => Promise<void>;
  onClose: () => void;
}) {
  const styles = useStyles();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function apply(action: SocialAction) {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await onChange(action);
      onClose();
    } catch {
      setBusy(false);
      setError(true);
    }
  }

  return (
    <ReaderDialog title={confirming ? 'Block reader?' : 'Profile options'} onClose={onClose} busy={busy}>
      <View style={styles.content}>
        {confirming ? (
          <>
            <Text style={styles.description}>Blocking removes your follow connection and hides this reader from your connection lists.</Text>
            <Option label="Block reader" icon="ban-outline" disabled={busy} onPress={() => void apply('block')} />
            <Option label="Cancel" icon="arrow-back" disabled={busy} onPress={() => setConfirming(false)} />
          </>
        ) : (
          <>
            <Option label={muted ? 'Unmute' : 'Mute'} icon="volume-mute-outline" disabled={busy}
              onPress={() => void apply(muted ? 'unmute' : 'mute')} />
            <Option label={blocked ? 'Unblock' : 'Block'} icon="ban-outline" disabled={busy}
              onPress={() => blocked ? void apply('unblock') : setConfirming(true)} />
          </>
        )}
        {error && <Text accessibilityRole="alert" style={styles.error}>Couldn’t update this reader. Try again.</Text>}
      </View>
    </ReaderDialog>
  );
}

function Option({ label, icon, onPress, disabled }: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled: boolean;
}) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.option, (disabled || pressed) && styles.dimmed]}>
      <Ionicons name={icon} size={21} color={palette.green} />
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const useStyles = createThemedStyles(({ palette }) => ({
  content: { gap: spacing.sm },
  option: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, gap: spacing.sm, minHeight: 48, borderRadius: 12, backgroundColor: palette.sage },
  dimmed: { opacity: 0.6 },
  label: { ...typography.caption, color: palette.forest },
  description: { ...typography.body, color: palette.muted, fontSize: 14 },
  error: { ...typography.caption, color: palette.danger },
}));
