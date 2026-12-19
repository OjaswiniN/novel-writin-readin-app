import { Pressable, Text, View, TextInput, type TextInputProps } from 'react-native';
import { useAppTheme } from './AppTheme';
import { typography } from './theme';
export function Button({
  label,
  onPress,
  secondary = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  const { colors: c } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        paddingHorizontal: 17,
        justifyContent: 'center',
        borderRadius: 24,
        backgroundColor: secondary ? c.accentSoft : c.accentFill,
        opacity: disabled || pressed ? 0.55 : 1,
      })}
    >
      <Text style={[typography.caption, { color: secondary ? c.accent : '#fff', textAlign: 'center' }]}>
        {label}
      </Text>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { colors: c } = useAppTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[typography.caption, { color: c.muted }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        {...props}
        style={[
          typography.body,
          {
            color: c.ink,
            borderColor: c.border,
            borderWidth: 1,
            borderRadius: 13,
            padding: 14,
            backgroundColor: c.surface,
          },
          props.style,
        ]}
      />
    </View>
  );
}
export const row = { flexDirection: 'row', flexWrap: 'wrap', gap: 9, alignItems: 'center' } as const;
