import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../../shared/design/Controls';
import { useAppTheme } from '../../shared/design/AppTheme';
import type { Work } from '../../data/cloud';
import { paragraphs } from './paragraphs';

async function exportWord(book: Work) {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import('docx');
  const children = [
    new Paragraph({ text: book.title, heading: HeadingLevel.TITLE }),
    new Paragraph({ text: book.author }),
  ];
  for (const [i, ch] of book.chapters.entries()) {
    children.push(new Paragraph({ text: ch.title, heading: HeadingLevel.HEADING_1, pageBreakBefore: i > 0 }));
    const font = { Serif: 'Georgia', Playfair: 'Playfair Display', Manrope: 'Manrope', Mono: 'Courier New' }[
      ch.font ?? 'Serif'
    ];
    for (const { runs, style } of paragraphs(ch)) {
      children.push(
        new Paragraph({
          heading: style.header ? HeadingLevel.HEADING_2 : undefined,
          alignment: style.align === 'center' ? 'center' : style.align === 'right' ? 'right' : 'left',
          indent: style.blockquote ? { left: 500 } : undefined,
          spacing: { line: Math.round(240 * (ch.spacing ?? 1.7)) },
          children: runs.map(
            (run) =>
              new TextRun({
                text: run.text,
                font,
                size: Math.round((ch.size ?? 18) * (style.header ? 2 : 1.5)),
                bold: !!run.style.bold || !!style.header,
                italics: !!run.style.italic || !!style.blockquote,
                strike: !!run.style.strike,
                underline: run.style.underline ? {} : undefined,
                highlight: run.style.background ? 'yellow' : undefined,
              }),
          ),
        }),
      );
    }
  }
  const blob = await Packer.toBlob(new Document({ sections: [{ children }] }));
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = (book.title || 'Manuscript') + '.docx';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function ExportWord({ book }: { book: Work }) {
  const [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false);
  const { colors } = useAppTheme();
  return (
    <View>
      <Button
        secondary
        disabled={busy}
        label={busy ? 'Preparing…' : 'Export Word'}
        onPress={() => {
          setBusy(true);
          setFailed(false);
          void exportWord(book)
            .catch(() => setFailed(true))
            .finally(() => setBusy(false));
        }}
      />
      {failed && <Text style={{ color: colors.ink }}>Export failed. Try again.</Text>}
    </View>
  );
}
