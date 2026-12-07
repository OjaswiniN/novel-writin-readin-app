import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';
import { useApp } from '../../app/AppProvider';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';
import { Screen } from '../../shared/design/Screen';
import { spacing, typography } from '../../shared/design/theme';

export function NotificationScreen() {
  const { readerSettings } = useApp();
  const { colors } = useAppTheme();
  const styles = useStyles();
  const enabled = readerSettings.inAppNotifications;

  return (
    <Screen>
      <Text accessibilityRole="header" style={styles.title}>Notifications</Text>
      <View style={styles.empty}>
        <View style={styles.icon}>
          <Ionicons name={enabled ? 'notifications-outline' : 'notifications-off-outline'} size={22} color={colors.accent} />
        </View>
        <Text style={styles.message}>{enabled ? 'No notifications yet' : 'In-app notifications are off'}</Text>
        {!enabled && <Text style={styles.detail}>Turn them on in Profile → Settings → Notifications.</Text>}
      </View>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  title: { ...typography.display, color: colors.ink, marginBottom: spacing.lg },
  empty: {
    minHeight: 140, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.lg,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16,
  },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  message: { ...typography.heading, color: colors.ink, textAlign: 'center' },
  detail: { ...typography.body, color: colors.muted, textAlign: 'center' },
}));
