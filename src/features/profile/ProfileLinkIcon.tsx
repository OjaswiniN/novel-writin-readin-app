import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';
import type { platformLabels } from './profileLinks';

export function ProfileLinkIcon({ platform }: { platform: keyof typeof platformLabels }) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  if (platform === 'wattpad') {
    return <View aria-hidden style={styles.wattpad}><Text style={styles.mark}>W</Text></View>;
  }
  const icon = platform === 'instagram' ? 'logo-instagram' : 'link-outline';
  return <Ionicons aria-hidden name={icon} size={18} color={palette.green} />;
}

const useStyles = createThemedStyles(({ palette }) => ({
  wattpad: { width: 18, height: 18, borderRadius: 5, backgroundColor: '#A53B18', alignItems: 'center', justifyContent: 'center' },
  mark: { fontFamily: 'Manrope_700Bold', fontSize: 12, lineHeight: 15, color: palette.cream },
}));
