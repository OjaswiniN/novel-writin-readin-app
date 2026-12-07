import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { spacing, typography } from '../../shared/design/theme';
import { ReaderDialog } from '../reader/ReaderDialog';
import { ReaderAvatar } from './ReaderAvatar';
import type { PublicReader } from './readerSocial';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';

export type ConnectionList = 'followers' | 'following';

export function ReaderConnectionsDialog({ list, connections, onChangeList, onOpen, onClose }: {
  list: ConnectionList;
  connections: Record<ConnectionList, PublicReader[]>;
  onChangeList: (list: ConnectionList) => void;
  onOpen: (readerId: string) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  return (
    <ReaderDialog title="Connections" onClose={onClose}>
      <View accessibilityRole="tablist" accessibilityLabel="Connections" style={styles.tabs}>
        {(['followers', 'following'] as const).map((type) => (
          <Pressable key={type} accessibilityRole="tab" accessibilityState={{ selected: type === list }}
            onPress={() => onChangeList(type)} style={[styles.tab, type === list && styles.active]}>
            <Text style={styles.label}>{connections[type].length} {type === 'followers' ? 'Followers' : 'Following'}</Text>
          </Pressable>
        ))}
      </View>
      <ReaderList readers={connections[list]} onOpen={onOpen}
        emptyLabel={list === 'followers' ? 'No followers yet.' : 'No followed readers yet.'} />
    </ReaderDialog>
  );
}

export function ReaderList({ readers, emptyLabel, onOpen, readerStatus }: {
  readers: PublicReader[];
  emptyLabel: string;
  onOpen: (id: string) => void;
  readerStatus?: (id: string) => string;
}) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  if (!readers.length) return <Text style={styles.body}>{emptyLabel}</Text>;
  return (
    <ScrollView contentContainerStyle={styles.list}>
      {readers.map((reader) => (
        <Pressable key={reader.id} accessibilityRole="button" onPress={() => onOpen(reader.id)}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <ReaderAvatar photoUrl={reader.photoUrl} size={42} />
          <View style={styles.identity}>
            <Text style={styles.label}>{reader.name || reader.username || 'Reader'}</Text>
            {!!reader.username && <Text style={styles.body}>@{reader.username}</Text>}
          </View>
          {!!readerStatus && <Text style={styles.body}>{readerStatus(reader.id)}</Text>}
          <Ionicons name="chevron-forward" size={16} color={palette.green} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

const useStyles = createThemedStyles(({ palette }) => ({
  tabs: { flexDirection: 'row', marginBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: palette.line },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xs, minHeight: 44, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  active: { borderBottomColor: palette.green },
  list: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: palette.line },
  identity: { flex: 1, minWidth: 0 },
  label: { ...typography.caption, color: palette.forest },
  body: { ...typography.body, color: palette.muted, fontSize: 14, lineHeight: 21 },
  pressed: { opacity: 0.72 },
}));
