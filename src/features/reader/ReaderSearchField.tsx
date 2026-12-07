import { Ionicons } from '@expo/vector-icons';
import { Pressable, TextInput, View } from 'react-native';
import { platformFont } from '../../shared/design/theme';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';

export function ReaderSearchField({ value, onChangeText, placeholder = 'Search stories, authors, genres, or tags' }: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
}) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  return (
    <View style={styles.search}>
      <Ionicons name="search-outline" size={20} color={palette.green} />
      <TextInput
        accessibilityLabel={placeholder}
        autoCapitalize="none"
        autoCorrect={false}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={palette.muted}
        returnKeyType="search"
        style={styles.input}
        value={value}
      />
      {value.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={() => onChangeText('')}
          style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
        >
          <Ionicons name="close-circle" size={18} color={palette.muted} />
        </Pressable>
      )}
    </View>
  );
}

const useStyles = createThemedStyles(({ palette, colors }) => ({
  search: {
    flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 4, gap: 9,
    minHeight: 48, backgroundColor: palette.panel, borderRadius: 24, borderWidth: 1, borderColor: palette.line,
  },
  input: { flex: 1, minWidth: 0, paddingVertical: 12, paddingRight: 8, fontFamily: platformFont, fontSize: 14, color: colors.ink },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.72 },
}));
