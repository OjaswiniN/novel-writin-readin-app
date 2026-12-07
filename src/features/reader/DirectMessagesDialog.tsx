import { Text } from 'react-native';
import { typography } from '../../shared/design/theme';
import { ReaderDialog } from './ReaderDialog';
import { useAppTheme } from '../../shared/design/AppTheme';

export function DirectMessagesDialog({ onClose }: { onClose: () => void }) {
  const { palette } = useAppTheme();
  return (
    <ReaderDialog title="Direct messages" onClose={onClose}>
      <Text style={{ ...typography.body, color: palette.muted }}>Not available</Text>
    </ReaderDialog>
  );
}
