import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { useApp } from '../../app/AppProvider';
import { Screen } from '../../shared/design/Screen';
import { useAppTheme } from '../../shared/design/AppTheme';
import { WritingStudioScreen } from './WritingStudioScreen';

type Draft = { id: string; title: string; description: string; cover?: string; chapters: { id: string; title: string }[] };
const storage = '@wrivo/studio-books/v1';
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
export function WriterWorkspaceScreen() {
  const { colors } = useAppTheme();
  const { setActiveMode } = useApp();
  const [books, setBooks] = useState<Draft[]>([]);
  const [ready, setReady] = useState(false);
  const [form, setForm] = useState<Draft | null>(null);
  const [bookId, setBookId] = useState<string | null>(null);
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [chapterTitle, setChapterTitle] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { let active = true; AsyncStorage.getItem(storage).then(raw => { if (active && raw) setBooks(JSON.parse(raw)); }).catch(() => { if (active) setError('Unable to load books'); }).finally(() => { if (active) setReady(true); }); return () => { active = false; }; }, []);
  const persist = async (next: Draft[]) => { setBusy(true); try { await AsyncStorage.setItem(storage, JSON.stringify(next)); setBooks(next); setError(''); return true; } catch { setError('Could not save. Check device storage.'); return false; } finally { setBusy(false); } };
  const book = books.find(b => b.id === bookId);
  const button = (label: string, action: () => void, primary = false) => <Pressable disabled={busy} accessibilityRole="button" onPress={action} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 14, backgroundColor: primary ? colors.accentFill : colors.background }}><Text style={{ color: primary ? colors.white : colors.ink, fontWeight: '600', textAlign: 'center' }}>{label}</Text></Pressable>;
  const field = (label: string, value: string, change: (v: string) => void, multiline = false) => <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={colors.muted} value={value} onChangeText={change} multiline={multiline} style={{ color: colors.ink, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: 14, minHeight: multiline ? 100 : 48 }} />;
  const cover = async () => { try { const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.7 }); if (result.canceled) return; const a = result.assets[0]; if (!a) return; const uri = a.uri.startsWith('data:') ? a.uri : a.base64 ? 'data:' + (a.mimeType || 'image/jpeg') + ';base64,' + a.base64 : ''; if (!uri || uri.length > 2000000) { setError('Choose a smaller cover image'); return; } setForm(f => f ? { ...f, cover: uri } : f); } catch { setError('Unable to select cover'); } };
  if (book && chapterId) return <WritingStudioScreen key={chapterId} bookId={book.id} chapterId={chapterId} bookTitle={book.title} initialTitle={book.chapters.find(c => c.id === chapterId)?.title || ''} onBack={() => setChapterId(null)} />;
  return <Screen><ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled"><View style={{ width: '100%', maxWidth: 1000, alignSelf: 'center', gap: 16, padding: 16 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}><Text style={{ color: colors.ink, fontSize: 28, fontWeight: '700' }}>Writing Studio</Text>{button('Reader mode', () => void setActiveMode('READER'))}</View>
    <Text style={{ color: colors.muted }}>Your private author workspace</Text>
    {error ? <Text accessibilityLiveRegion="polite" style={{ color: colors.ink }}>{error}</Text> : null}
    {!ready ? <Text style={{ color: colors.ink }}>Loading books…</Text> : form ? <>
      <Text style={{ color: colors.ink, fontSize: 22 }}>Create your book</Text>
      {form.cover ? <Image source={{ uri: form.cover }} style={{ width: 140, height: 210, borderRadius: 10 }} /> : null}
      {button('Upload book cover', () => void cover())}
      {field('Book title', form.title, title => setForm(f => f ? { ...f, title } : f))}
      {field('Description', form.description, description => setForm(f => f ? { ...f, description } : f), true)}
      {button('Create private draft', () => { if (!form.title.trim()) { setError('Enter a book title'); return; } const draft = { ...form, title: form.title.trim() }; void persist([...books, draft]).then(ok => { if (ok) { setBookId(draft.id); setForm(null); } }); }, true)}
      {button('Cancel', () => setForm(null))}
    </> : book ? <>
      {button('All books', () => setBookId(null))}
      <Text style={{ color: colors.ink, fontSize: 24, fontWeight: '700' }}>{book.title}</Text>
      <Text style={{ color: colors.muted }}>{book.description}</Text>
      <Text style={{ color: colors.ink, fontSize: 20 }}>Chapters</Text>
      {book.chapters.map((c, i) => <View key={c.id}>{button((i + 1) + '. ' + c.title, () => setChapterId(c.id))}</View>)}
      {field('New chapter name', chapterTitle, setChapterTitle)}
      {button('Create chapter', () => { const c = { id: id(), title: chapterTitle.trim() || 'Chapter ' + (book.chapters.length + 1) }; void persist(books.map(b => b.id === book.id ? { ...b, chapters: [...b.chapters, c] } : b)).then(ok => { if (ok) { setChapterTitle(''); setChapterId(c.id); } }); }, true)}
    </> : <>
      {button('+ Create new book', () => setForm({ id: id(), title: '', description: '', chapters: [] }), true)}
      <Text style={{ color: colors.ink, fontSize: 22 }}>Your books</Text>
      {books.length === 0 ? <Text style={{ color: colors.muted }}>Create your first private manuscript.</Text> : books.map(b => <Pressable key={b.id} onPress={() => setBookId(b.id)} style={{ flexDirection: 'row', gap: 16, padding: 14, borderWidth: 1, borderColor: colors.border, borderRadius: 12, alignItems: 'center' }}>{b.cover ? <Image source={{ uri: b.cover }} style={{ width: 60, height: 90, borderRadius: 5 }} /> : null}<View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontSize: 18, fontWeight: '700' }}>{b.title}</Text><Text style={{ color: colors.muted }}>{b.chapters.length} chapters · Private draft</Text></View></Pressable>)}
    </>}
  </View></ScrollView></Screen>;
}
