import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { Screen } from '../../shared/design/Screen';
import { useAppTheme } from '../../shared/design/AppTheme';

type Block = { id: string; kind: 'text' | 'quote' | 'image' | 'gif'; text: string; uri?: string; bold?: boolean; italic?: boolean; width?: number };
type Chapter = { title: string; banner?: string; blocks: Block[] };

const initial: Chapter = { title: '', blocks: [{ id: 'first', kind: 'text', text: '' }] };
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2);

export function WritingStudioScreen({ bookId, chapterId, bookTitle, initialTitle, onBack }: { bookId: string; chapterId: string; bookTitle: string; initialTitle: string; onBack: () => void }) {
  const key = '@wrivo/writing-studio/v2/' + bookId + '/' + chapterId;
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const [chapter, setChapter] = useState<Chapter>({ ...initial, title: initialTitle });
  const [ready, setReady] = useState(false);
  const [preview, setPreview] = useState(false);
  const [status, setStatus] = useState('');
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(key).then(raw => {
      if (active && raw) setChapter(JSON.parse(raw));
    }).catch(() => { if (active) setStatus('Could not load draft'); }).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [key]);
  const update = (id: string, patch: Partial<Block>) => setChapter(c => ({ ...c, blocks: c.blocks.map(b => b.id === id ? { ...b, ...patch } : b) }));
  const insert = (block: Block, after?: string) => setChapter(c => {
    const blocks = [...c.blocks];
    blocks.splice(after ? blocks.findIndex(b => b.id === after) + 1 : blocks.length, 0, block);
    return { ...c, blocks };
  });
  const pick = async (kind: 'image' | 'gif' | 'banner', after?: string) => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: false, base64: true });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) { setStatus('No media selected'); return; }
      const mime = asset.mimeType || (asset.uri.toLowerCase().endsWith('.gif') ? 'image/gif' : 'image/jpeg');
      if (kind === 'gif' && mime !== 'image/gif') { setStatus('Choose a GIF file'); return; }
      if (!asset.base64 && !asset.uri.startsWith('data:')) { setStatus('Unable to persist this media'); return; }
      const uri = asset.uri.startsWith('data:') ? asset.uri : 'data:' + mime + ';base64,' + asset.base64;
      if (uri.length > 4000000) { setStatus('Choose a smaller image (about 3 MB or less)'); return; }
      if (kind === 'banner') setChapter(c => ({ ...c, banner: uri }));
      else insert({ id: newId(), kind, text: '', uri, width: 100 }, after);
      setStatus('');
    } catch { setStatus('Media could not be opened'); }
  };
  const save = async () => {
    try { await AsyncStorage.setItem(key, JSON.stringify(chapter)); setStatus('Draft saved on this device'); }
    catch { setStatus('Save failed. Device storage may be full.'); }
  };
  const button = (label: string, action: () => void) => <Pressable key={label} accessibilityRole="button" onPress={action} style={{ padding: 9, borderWidth: 1, borderColor: colors.border, borderRadius: 8 }}><Text style={{ color: colors.ink }}>{label}</Text></Pressable>;
  const toolbar = (after?: string) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{button('+ Text', () => insert({ id: newId(), kind: 'text', text: '' }, after))}{button('+ Quote', () => insert({ id: newId(), kind: 'quote', text: '' }, after))}{button('+ Image', () => void pick('image', after))}{button('+ GIF', () => void pick('gif', after))}</View>;
  if (!ready) return <Screen><Text style={{ color: colors.ink }}>Loading draft…</Text></Screen>;
  return <Screen><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 32 }}>
    <View style={{ width: '100%', maxWidth: 780, alignSelf: 'center', gap: 16 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>{button('Back to chapters (save first)', onBack)}<Text style={{ color: colors.ink, fontSize: 26, fontWeight: '700' }}>Writing Studio</Text></View><Text style={{ color: colors.muted }}>{bookTitle}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{button(preview ? 'Edit' : 'Preview', () => setPreview(p => !p))}{button('Save draft', () => void save())}</View>
      <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>{status || 'Private local draft'}</Text>
      {chapter.banner ? <Image source={{ uri: chapter.banner }} accessibilityLabel="Chapter banner" style={{ width: '100%', height: Math.min(220, width * 0.42), borderRadius: 12 }} resizeMode="cover" /> : null}
      {!preview && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{button(chapter.banner ? 'Replace banner' : 'Add chapter banner', () => void pick('banner'))}{chapter.banner && button('Remove banner', () => setChapter(c => ({ ...c, banner: undefined })))}</View>}
      {preview ? <Text style={{ fontSize: 28, color: colors.ink, textAlign: 'center' }}>{chapter.title || 'Untitled chapter'}</Text> : <TextInput accessibilityLabel="Chapter title" placeholder="Chapter title" placeholderTextColor={colors.muted} value={chapter.title} onChangeText={title => setChapter(c => ({ ...c, title }))} style={{ fontSize: 28, color: colors.ink, textAlign: 'center', padding: 12 }} />}
      {chapter.blocks.map(b => <View key={b.id} style={{ gap: 8, padding: 12, borderRadius: 10, borderWidth: b.kind === 'quote' || !preview ? 1 : 0, borderColor: colors.border }}>
        {b.uri ? <Image source={{ uri: b.uri }} accessibilityLabel={b.text || 'Chapter media'} style={{ width: b.width === 50 ? '50%' : b.width === 75 ? '75%' : '100%', aspectRatio: 16 / 9, alignSelf: 'center', borderRadius: 8 }} resizeMode="contain" /> : null}
        {preview ? <Text style={{ color: colors.ink, fontSize: 17, lineHeight: 27, fontWeight: b.bold ? '700' : '400', fontStyle: b.italic || b.kind === 'quote' ? 'italic' : 'normal' }}>{b.text}</Text> : <>
          <TextInput accessibilityLabel={b.uri ? 'Media caption' : 'Chapter text'} placeholder={b.uri ? 'Caption' : 'Write here…'} placeholderTextColor={colors.muted} multiline value={b.text} onChangeText={text => update(b.id, { text })} style={{ color: colors.ink, minHeight: b.uri ? 40 : 100, fontSize: 17, lineHeight: 27, fontWeight: b.bold ? '700' : '400', fontStyle: b.italic || b.kind === 'quote' ? 'italic' : 'normal', textAlignVertical: 'top' }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{b.uri ? [50,75,100].map(n => button(n + '%', () => update(b.id, { width: n }))) : <>{button(b.bold ? 'Unbold' : 'Bold', () => update(b.id, { bold: !b.bold }))}{button(b.italic ? 'Unitalic' : 'Italic', () => update(b.id, { italic: !b.italic }))}</>}{button('Remove', () => setChapter(c => ({ ...c, blocks: c.blocks.filter(x => x.id !== b.id) })))}</View>
          {toolbar(b.id)}
        </>}
      </View>)}
      {!preview && toolbar()}
    </View>
  </ScrollView></Screen>;
}
