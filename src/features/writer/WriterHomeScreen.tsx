import {javaMode} from '../../data/javaCloud';
import {WriterAnalyticsDialog} from './WriterAnalyticsDialog';
import { ExportWord } from './ExportWord';
import { Paper } from './Paper';
import { ImportChapter } from './ImportChapter';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View, Pressable, Share, Platform, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Screen } from '../../shared/design/Screen';
import { Button, Field, row } from '../../shared/design/Controls';
import { useAppTheme } from '../../shared/design/AppTheme';
import { typography } from '../../shared/design/theme';
import { useApp } from '../../app/AppProvider';
import { CloudAccount } from '../profile/CloudAccount';
import { DirectMessagesDialog } from '../reader/DirectMessagesDialog';
import { call, type Work } from '../../data/cloud';

function blank(author: string): Work {
  return {
    id: '',
    version: 0,
    published: null,
    title: '',
    author,
    category: 'Fiction',
    description: '',
    language: 'English',
    tags: [],
    chapters: [{ title: 'Chapter 1', body: '' }],
  };
}
export function WriterHomeScreen() {
  const wide=useWindowDimensions().width>=880;
  const { cloud, readerProfile, setActiveMode, books } = useApp();
  const { colors: c } = useAppTheme();
  const [messagesOpen,setMessagesOpen]=useState(false);
  const [analyticsOpen,setAnalyticsOpen]=useState(false);
  const [items, setItems] = useState<Work[]>([]);
  const [draft, setDraft] = useState<Work>();
  const [error, setError] = useState('');
  const token = cloud.session?.token;
  const load = useCallback(() => {
    let active = true;
    if (token)
      void call<Work[]>('works', {}, token)
        .then((data) => {
          if (active) {
            setItems(data);
            setError('');
          }
        })
        .catch((e) => {
          if (active) setError(String(e));
        });
    return () => {
      active = false;
    };
  }, [token]);
  useFocusEffect(load);
  useEffect(() => {
    setItems([]);
    setDraft(undefined);
  }, [token]);
  const local = books.filter((b) => b.id.startsWith('draft-') && b.deviceOwner === cloud.session?.id);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'left', 'right']}>
      {analyticsOpen&&<WriterAnalyticsDialog onClose={()=>setAnalyticsOpen(false)}/>}
      {messagesOpen&&<DirectMessagesDialog onClose={()=>setMessagesOpen(false)}/>}
      <Screen>
        <View
          style={{
            alignSelf: 'center',
            maxWidth: draft ? 1220 : 960,
            width: '100%',
            gap: draft && !wide ? 11 : 20,
          }}
        >
          {draft && token ? (
            <Manuscript
              initial={draft}
              token={token}
              done={() => {
                setDraft(undefined);
                load();
              }}
            />
          ) : (
            <>
              <View style={[row, { justifyContent: 'space-between' }]}>
                <Text style={[typography.display, { color: c.ink }]}>Your studio</Text>
                <View style={[row,{flexWrap:'wrap'}]}>{javaMode&&token&&<Button secondary label="Writer analytics" onPress={()=>setAnalyticsOpen(true)}/>}<Button secondary label="Messages" onPress={()=>setMessagesOpen(true)}/><Button secondary label="Reader" onPress={() => void setActiveMode('READER')} /></View>
              </View>
              <View style={{ backgroundColor: '#211B35', padding: 25, borderRadius: 22, gap: 14 }}>
                <Text style={[typography.title, { color: '#fff' }]}>What happens next?</Text>
                <Text style={[typography.body, { color: '#E8DFFF' }]}>
                  Keep a private draft, then publish when you’re ready.
                </Text>
                {!!token && (
                  <View style={row}>
                    <Button
                      label="New story"
                      onPress={() => setDraft(blank(readerProfile.name || cloud.session!.name))}
                    />
                  </View>
                )}
              </View>
              <CloudAccount open />
              {!!token && (
                <>
                  <Text style={[typography.heading, { color: c.ink }]}>Manuscripts · {items.length}</Text>
                  {!!error && <Text style={{ color: c.ink }}>{error}</Text>}
                  {items.map((item) => (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      onPress={() => setDraft(item)}
                      style={{ padding: 20, borderRadius: 16, backgroundColor: c.surface, gap: 8 }}
                    >
                      <Text style={[typography.caption, { color: c.accent }]}>
                        {item.published
                          ? item.published === item.version
                            ? 'Published'
                            : 'Unpublished edits'
                          : 'Private draft'}{' '}
                        · Version {item.version}
                      </Text>
                      <Text style={[typography.title, { color: c.ink }]}>
                        {item.title || 'Untitled story'}
                      </Text>
                      <Text style={[typography.caption, { color: c.muted }]}>
                        {item.chapters.length} chapter(s) · {item.author}
                      </Text>
                    </Pressable>
                  ))}
                  {local.map((b) => (
                    <Button
                      key={b.id}
                      secondary
                      label={'Copy device draft · ' + b.title}
                      onPress={() =>
                        setDraft({
                          ...blank(b.author),
                          title: b.title,
                          description: b.description,
                          tags: b.tags,
                          category: b.category,
                          language: b.language ?? '',
                          chapters: b.chapters ?? blank(b.author).chapters,
                        })
                      }
                    />
                  ))}
                </>
              )}
            </>
          )}
        </View>
      </Screen>
    </SafeAreaView>
  );
}

function Manuscript({ initial, token, done }: { initial: Work; token: string; done: () => void }) {
  const { cloud } = useApp();
  const { colors: c } = useAppTheme();
  const wide = useWindowDimensions().width >= 880;
  const [book, setBook] = useState(initial);
  const [outline, setOutline] = useState(false);
  const [focus, setFocus] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState(initial.version ? 'Saved' : 'New draft');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [meta, setMeta] = useState(wide && !initial.version);
  const [dirty, setDirty] = useState(false);
  const [revision, setRevision] = useState<number>();
  const locked = useRef(false);
  const chapter = book.chapters[index]!;
  function change(fields: Partial<Work>) {
    setBook((old) => ({ ...old, ...fields }));
    setDirty(true);
    setStatus('Unsaved changes');
    setConfirm(false);
  }
  function edit(fields: Partial<typeof chapter>) {
    change({ chapters: book.chapters.map((c, i) => (i === index ? { ...c, ...fields } : c)) });
  }
  async function save(action: 'draft' | 'publish' | 'withdraw' = 'draft') {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setStatus('Saving…');
    const snapshot = book;
    try {
      const result = await call<Pick<Work, 'id' | 'version' | 'published'>>(
        'save',
        {
          id: book.id || undefined,
          version: book.version,
          book,
          publish: action === 'publish',
          withdraw: action === 'withdraw',
        },
        token,
      );
      setBook((current) => ({ ...current, ...result }));
      if (snapshot === latest.current) {
        setDirty(false);
        setStatus(
          action === 'publish'
            ? 'Published'
            : action === 'withdraw'
              ? 'Removed from catalog'
              : 'Saved privately',
        );
      } else setStatus('Unsaved changes');
      setConfirm(false);
      if (action !== 'draft') await cloud.refresh();
    } catch (e) {
      setStatus(String(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  const latest = useRef(book);
  latest.current = book;
  useEffect(() => {
    if (!dirty || busy || status !== 'Unsaved changes') return;
    const timer = setTimeout(() => void save(), 2200);
    return () => clearTimeout(timer);
  }, [book, dirty, busy, status]);
  async function restore(version: number) {
    try {
      const old = await call<Work>('revision', { id: book.id, version }, token);
      change({ ...old, id: book.id, published: book.published, version: book.version });
      setGeneration((n) => n + 1);
      setIndex(0);
      setRevision(undefined);
    } catch (e) {
      setStatus(String(e));
    }
  }
  function backup() {
    const message = [
      book.title,
      book.author,
      book.description,
      ...book.chapters.map((ch) => ch.title + '\n\n' + ch.body),
    ].join('\n\n');
    if (Platform.OS !== 'web') {
      void Share.share({ message });
      return;
    }
    const url = URL.createObjectURL(new Blob([message], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = (book.title || 'Manuscript') + '.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  const text = { color: c.ink };
  return (
    <>
      <View style={[row, { justifyContent: 'space-between' }]}>
        <View style={row}>
          <Button label="Studio" secondary disabled={dirty || busy} onPress={done} />
          {wide && (
            <Button
              label={focus ? 'Show outline' : 'Focus mode'}
              secondary
              onPress={() => setFocus(!focus)}
            />
          )}
        </View>
        {wide && (
          <Text accessibilityLiveRegion="polite" style={[typography.caption, text, { flexShrink: 1 }]}>
            {status} · v{book.version}
          </Text>
        )}
        <View style={row}>
          <Button
            secondary
            disabled={busy}
            label={wide ? 'Save draft' : 'Save'}
            onPress={() => void save()}
          />
          <Button disabled={busy} label="Publish" onPress={() => setConfirm(true)} />
        </View>
      </View>
      {dirty && !busy && status.startsWith('Error') && (
        <Button secondary label="Discard unsaved changes" onPress={done} />
      )}
      {!wide && (
        <View style={[row, { justifyContent: 'space-between' }]}>
          <Button
            secondary
            label={outline ? 'Hide outline' : 'Chapters · ' + (index + 1) + ' / ' + book.chapters.length}
            onPress={() => setOutline(!outline)}
          />
          <Text
            accessibilityLiveRegion="polite"
            style={[typography.caption, { color: c.muted, flexShrink: 1 }]}
          >
            {status} · v{book.version}
          </Text>
        </View>
      )}
      {!wide && !outline && (
        <Field
          label="Story title"
          value={book.title}
          placeholder="Untitled story"
          onChangeText={(title) => change({ title })}
        />
      )}
      {confirm && (
        <View style={{ gap: 10, padding: 16, backgroundColor: c.accentSoft, borderRadius: 14 }}>
          <Text style={text}>
            Make the story, pen name and all chapters public? Only publish work you have rights to share.
          </Text>
          <View style={row}>
            <Button disabled={busy} label="Publish publicly" onPress={() => void save('publish')} />
            <Button secondary label="Cancel" onPress={() => setConfirm(false)} />
          </View>
        </View>
      )}
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 22 }}>
        {((wide && !focus) || (!wide && outline)) && (
          <View style={{ width: wide ? 245 : '100%', gap: 12 }}>
            <Field
              label="Story title"
              value={book.title}
              placeholder="Untitled story"
              onChangeText={(title) => change({ title })}
            />
            <Button
              secondary
              label={meta ? 'Hide details' : 'Story details'}
              onPress={() => setMeta(!meta)}
            />
            {meta && (
              <>
                {(['author', 'description', 'category', 'language'] as const).map((key, i) => (
                  <Field
                    key={key}
                    label={['Pen name', 'Synopsis', 'Category', 'Language'][i]!}
                    value={book[key]}
                    multiline={key === 'description'}
                    onChangeText={(value) => change({ [key]: value })}
                  />
                ))}
                <Field
                  label="Tags"
                  value={book.tags.join(',')}
                  onChangeText={(value) => change({ tags: value.split(',') })}
                />
              </>
            )}
            <View style={{ gap: 6, marginTop: 10 }}>
              <Text style={[typography.caption, { color: c.muted, letterSpacing: 1.3, marginBottom: 6 }]}>
                CHAPTERS
              </Text>
              {book.chapters.map((ch, i) => (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityState={{ selected: index === i }}
                  onPress={() => {
                    setIndex(i);
                    setOutline(false);
                  }}
                  style={[
                    row,
                    {
                      padding: 12,
                      backgroundColor: index === i ? c.accentSoft : c.surface,
                      borderRadius: 10,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: c.accent }]}>
                    {String(i + 1).padStart(2, '0')}
                  </Text>
                  <Text numberOfLines={1} style={[typography.caption, { color: c.ink, flex: 1 }]}>
                    {ch.title || 'Untitled'}
                  </Text>
                </Pressable>
              ))}
              <Button
                secondary
                label="+ Chapter"
                onPress={() => {
                  change({
                    chapters: [
                      ...book.chapters,
                      { title: 'Chapter ' + (book.chapters.length + 1), body: '' },
                    ],
                  });
                  setIndex(book.chapters.length);
                  setOutline(false);
                }}
              />
            </View>
          </View>
        )}
        <View
          style={{
            flex: wide ? 1 : undefined,
            minWidth: 0,
            gap: 12,
            maxWidth: focus && wide ? 900 : undefined,
            marginHorizontal: focus && wide ? 'auto' : 0,
          }}
        >
          <Paper key={generation + '-' + index} chapter={chapter} edit={edit} />
          <Text style={[typography.caption, { color: c.muted }]}>
            {chapter.body.match(/\S+/g)?.length || 0} words · {chapter.body.length} characters
          </Text>
          <View style={row}>
            <ImportChapter
              onImport={(value) => edit({ body: chapter.body ? chapter.body + '\n\n' + value : value })}
            />
            <ExportWord book={book} />
            <Button secondary label="Export text" onPress={backup} />
            {book.version > 1 && (
              <Button
                secondary
                disabled={dirty || busy}
                label="History"
                onPress={() => setRevision(revision ? undefined : book.version - 1)}
              />
            )}
            {!!book.published && (
              <Button secondary disabled={busy} label="Unpublish" onPress={() => void save('withdraw')} />
            )}
          </View>
          {!!revision && (
            <View style={row}>
              <Button
                secondary
                disabled={revision <= 1}
                label="Older"
                onPress={() => setRevision(revision - 1)}
              />
              <Button
                disabled={dirty || busy}
                label={'Restore v' + revision}
                onPress={() => void restore(revision)}
              />
              <Button
                secondary
                disabled={revision >= book.version - 1}
                label="Newer"
                onPress={() => setRevision(revision + 1)}
              />
            </View>
          )}
        </View>
      </View>
    </>
  );
}
