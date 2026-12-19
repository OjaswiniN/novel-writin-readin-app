import { Text, View } from 'react-native';
import { Button, Field, row } from '../../shared/design/Controls';
import { useAppTheme } from '../../shared/design/AppTheme';
import type { Chapter } from '../../shared/types/domain';
export type PaperProps = { chapter: Chapter; edit: (change: Partial<Chapter>) => void };
export function Paper({ chapter, edit }: PaperProps) {
  const { colors } = useAppTheme();
  const size = chapter.size ?? 18;
  const fonts = ['Playfair', 'Manrope', 'Serif', 'Mono'] as const;
  const font = chapter.font ?? 'Playfair';
  return (
    <View style={{ gap: 12 }}>
      <View style={row}>
        <Button
          secondary
          label={font}
          onPress={() => edit({ font: fonts[(fonts.indexOf(font) + 1) % fonts.length] })}
        />
        <Button secondary label="A−" onPress={() => edit({ size: Math.max(14, size - 2) })} />
        <Text style={{ color: colors.ink }}>{size}</Text>
        <Button secondary label="A+" onPress={() => edit({ size: Math.min(30, size + 2) })} />
      </View>
      <Field label="Chapter title" value={chapter.title} onChangeText={(title) => edit({ title })} />
      <Field
        multiline
        label="Manuscript"
        value={chapter.body}
        placeholder="Start with a moment you can’t forget…"
        style={{
          minHeight: 340,
          fontFamily: {
            Playfair: 'PlayfairDisplay_500Medium',
            Manrope: 'Manrope_400Regular',
            Serif: 'serif',
            Mono: 'monospace',
          }[font],
          fontSize: size,
          lineHeight: size * (chapter.spacing ?? 1.7),
        }}
        onChangeText={(body) => {
          const before = chapter.body;
          let start = 0,
            end = 0;
          while (start < before.length && before[start] === body[start]) start++;
          while (
            end < Math.min(before.length, body.length) - start &&
            before[before.length - end - 1] === body[body.length - end - 1]
          )
            end++;
          const shift = body.length - before.length;
          const marks = chapter.marks
            ?.map((mark) => ({
              ...mark,
              start:
                mark.start < start
                  ? mark.start
                  : mark.start >= before.length - end
                    ? mark.start + shift
                    : start,
              end:
                mark.end <= start
                  ? mark.end
                  : mark.end >= before.length - end
                    ? mark.end + shift
                    : body.length - end,
            }))
            .filter((mark) => mark.start < mark.end);
          edit({ body, marks });
        }}
      />
    </View>
  );
}
