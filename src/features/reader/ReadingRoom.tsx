import { useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../../app/AppProvider';
import type { Book } from '../../shared/types/domain';
import { Button, row } from '../../shared/design/Controls';
import { useAppTheme } from '../../shared/design/AppTheme';
import { typography } from '../../shared/design/theme';

export function ReadingRoom({ book, close }: { book: Book; close: () => void }) {
  const { cloud } = useApp();
  const { colors: c } = useAppTheme();
  const pages = (
    book.chapters?.length ? book.chapters : [{ title: book.title, body: book.description }]
  ).flatMap((chapter, i) => {
    const parts = chapter.body.match(/[\s\S]{1,1350}(?:\s+|$)|[\s\S]{1,1350}/gu) ?? [''];
    return parts.map((body) => ({ title: chapter.title, body, chapter: i + 1 }));
  });
  const [position, setPosition] = useState(Math.min(book.position ?? 0, pages.length - 1));
  const [size, setSize] = useState(19);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const page = pages[position] ?? pages[0]!;
  const track = cloud.session && /^(sample|public|story)-/.test(book.id);
  async function go(next: number, exit = false, finish = false) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (track)
        await cloud.record(book, {
          position: next,
          lastReadAt: Date.now(),
          progress: finish ? 100 : Math.max(1, Math.floor((100 * next) / pages.length)),
        });
      if (exit) close();
      else setPosition(next);
    } catch {
      setError('Progress could not sync. You can still read on this device.');
      if (!exit) setPosition(next);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal onRequestClose={() => void go(position, true)}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.surface }}>
        <View style={{ flex: 1, maxWidth: 760, alignSelf: 'center', width: '100%', padding: 18, gap: 15 }}>
          <View style={[row, { justifyContent: 'space-between' }]}>
            <Button secondary label="Close" onPress={() => (error ? close() : void go(position, true))} />
            <View style={row}>
              <Button secondary label="A−" onPress={() => setSize(Math.max(15, size - 2))} />
              <Button secondary label="A+" onPress={() => setSize(Math.min(31, size + 2))} />
            </View>
          </View>
          <ScrollView
            key={position}
            contentContainerStyle={{ paddingHorizontal: 8, gap: 18, paddingVertical: 24 }}
          >
            <Text style={[typography.caption, { color: c.accent }]}>
              {book.author} / {book.title}
            </Text>
            <Text style={[typography.display, { color: c.ink }]}>{page.title}</Text>
            <Text
              selectable
              style={{
                fontFamily: 'PlayfairDisplay_500Medium',
                fontSize: size,
                lineHeight: size * 1.8,
                color: c.ink,
              }}
            >
              {page.body}
            </Text>
          </ScrollView>
          {!!error && <Text style={{ color: c.ink }}>{error}</Text>}
          <View style={{ height: 4, backgroundColor: c.border }}>
            <View
              style={{
                height: 4,
                backgroundColor: c.accent,
                width: `${((position + 1) / pages.length) * 100}%`,
              }}
            />
          </View>
          <View style={[row, { justifyContent: 'space-between' }]}>
            <Button
              secondary
              label="Previous"
              disabled={!position || busy}
              onPress={() => void go(position - 1)}
            />
            <Text style={{ color: c.muted }}>
              {position + 1} / {pages.length}
            </Text>
            {position + 1 === pages.length ? (
              <Button disabled={busy} label="Finish" onPress={() => void go(0, true, true)} />
            ) : (
              <Button disabled={busy} label="Next" onPress={() => void go(position + 1)} />
            )}
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
