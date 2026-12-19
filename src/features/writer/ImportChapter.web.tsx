import { useRef, useState } from 'react';
import { unzipSync, strFromU8 } from 'fflate';
import { Text, View } from 'react-native';
import { Button } from '../../shared/design/Controls';
import { useAppTheme } from '../../shared/design/AppTheme';
async function read(file: File) {
  if (file.size > 8000000) throw Error('Choose a document under 8 MB.');
  if (/\.(txt|md)$/i.test(file.name)) return file.text();
  const bytes = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (item) => item.name === 'word/document.xml' && item.originalSize < 4000000,
  })['word/document.xml'];
  if (!bytes) throw Error('Choose an unencrypted DOCX with under 4 MB of document XML.');
  const xml = new DOMParser().parseFromString(strFromU8(bytes), 'application/xml');
  return Array.from(xml.getElementsByTagNameNS('*', 'p'), (p) =>
    Array.from(p.getElementsByTagNameNS('*', 't'), (node) => node.textContent).join(''),
  ).join('\n\n');
}
export function ImportChapter({ onImport }: { onImport: (text: string) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(''),
    [error, setError] = useState('');
  const { colors } = useAppTheme();
  return (
    <View style={{ gap: 8 }}>
      <input
        hidden
        type="file"
        ref={picker}
        accept=".docx,.txt,.md"
        onChange={async (e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (!file) return;
          setError('');
          setText('');
          try {
            const value = await read(file);
            if (!value.trim() || value.length > 200000) throw Error();
            setText(value);
          } catch {
            setError('Choose a readable TXT, Markdown or DOCX under 200,000 characters.');
          }
        }}
      />
      <Button label="Import Word or text" secondary onPress={() => picker.current?.click()} />
      {!!error && <Text style={{ color: colors.ink }}>{error}</Text>}
      {!!text && (
        <>
          <Text numberOfLines={3} style={{ color: colors.ink }}>
            {text}
          </Text>
          <Text style={{ color: colors.muted }}>
            Append plain text to this chapter and save it to your private cloud draft?
          </Text>
          <Button
            label="Append to draft"
            onPress={() => {
              onImport(text);
              setText('');
            }}
          />
          <Button secondary label="Cancel import" onPress={() => setText('')} />
        </>
      )}
    </View>
  );
}
