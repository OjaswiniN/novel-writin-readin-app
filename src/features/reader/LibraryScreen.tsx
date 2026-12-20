import {javaMode} from '../../data/javaCloud';
import {CloudReadingHistory,CloudReadingCollection,collectionKinds} from './CloudReadingCollections';
import {CloudReadingLists} from './CloudReadingLists';
import {LiveOfflineDownloads} from './LiveOfflineDownloads';
import { LocalPdf } from './LocalPdf';
import { CloudAccount } from '../profile/CloudAccount';
import { StoryDetails } from './ReaderStoryPreview';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../../app/AppProvider';
import { BookCard } from '../../shared/design/BookCard';
import { platformFont, spacing, typography } from '../../shared/design/theme';
import { LibraryBookActions } from './LibraryBookActions';
import { librarySortOptions, sortLibraryBooks, type LibrarySort } from './librarySort';
import { ReaderSearchField } from './ReaderSearchField';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';

const tabs = ['Books', 'History', 'Lists', 'Vocabulary', 'Quotes', 'Highlights', 'Bookmarks', 'Notes', 'Downloads', 'Personal books'] as const;
type Tab = (typeof tabs)[number];
type NoteTab = keyof typeof notes;
type IconName = keyof typeof Ionicons.glyphMap;

const notes = {
  Highlights: {key:'@taleo/highlights',icon:'bookmark-outline',placeholder:'Add a private highlight…',empty:'Your private highlights will appear here.'},
  Lists: {
    key: '@wrivo/reading-lists',
    icon: 'list-outline',
    placeholder: 'Create a reading list…',
    empty: 'Create your first reading list.',
  },
  Vocabulary: {
    key: '@wrivo/vocabulary',
    icon: 'language-outline',
    placeholder: 'Add a word and meaning…',
    empty: 'Words you save while reading will appear here.',
  },
  Quotes: {
    key: '@wrivo/quotes',
    icon: 'chatbubble-outline',
    placeholder: 'Save a favourite quote…',
    empty: 'Favourite quotes will appear here.',
  },
} as const;

export function LibraryScreen() {
  const styles = useStyles();
  const { palette } = useAppTheme();
  const { cloud, library, changeLibraryBook } = useApp();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<Tab>('Books');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<LibrarySort>(librarySortOptions.recentlyAdded);
  const [showSort, setShowSort] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [actionBookId, setActionBookId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  const search = query.trim().toLowerCase();
  const currentBooks = library.filter((book) => (book.archivedAt !== undefined) === showArchived);
  const visibleBooks = sortLibraryBooks(
    currentBooks.filter((book) => `${book.title} ${book.author}`.toLowerCase().includes(search)),
    sort.field,
  );
  const [preview, setPreview] = useState('');
  const selected = library.find((b) => b.id === preview);
  const actionBook = library.find((book) => book.id === actionBookId);

  function switchCollection(archived: boolean) {
    if (showArchived === archived) return;
    setShowArchived(archived);
    setQuery('');
    setShowSort(false);
    setFeedback('');
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scrollContent, width >= 800 && styles.wideContent]}
      >
        <View style={styles.content}>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text accessibilityRole="header" style={styles.title}>
                Your library
              </Text>
              <Text style={styles.count}>
                {library.length} {library.length === 1 ? 'saved book' : 'saved books'}
              </Text>
            </View>
            <View style={styles.headerIcon}>
              <Ionicons name="library-outline" size={27} color={palette.green} />
            </View>
          </View>

          <CloudAccount open />
          {!!cloud.session && (
            <>
              <ScrollView
                horizontal
                keyboardShouldPersistTaps="handled"
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.tabs}
              >
                {tabs.filter(t=>javaMode||!['Bookmarks','Notes'].includes(t)).map((item) => (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    accessibilityState={{ selected: item === tab }}
                    onPress={() => {
                      setTab(item);
                      setShowSort(false);
                    }}
                    style={({ pressed }) => [
                      styles.tab,
                      item === tab && styles.activeTab,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={[styles.tabText, item === tab && styles.activeTabText]}>{item}</Text>
                  </Pressable>
                ))}
              </ScrollView>

              {tab === 'Books' ? (
                <>
                  <View
                    accessibilityRole="tablist"
                    accessibilityLabel="Library books"
                    style={styles.bookViews}
                  >
                    <Pressable
                      accessibilityRole="tab"
                      aria-selected={!showArchived}
                      onPress={() => switchCollection(false)}
                      style={({ pressed }) => [
                        styles.bookView,
                        !showArchived && styles.bookViewSelected,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.bookViewLabel}>Saved</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="tab"
                      accessibilityLabel="Archived"
                      aria-selected={showArchived}
                      onPress={() => switchCollection(true)}
                      style={({ pressed }) => [
                        styles.bookView,
                        showArchived && styles.bookViewSelected,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons name="archive-outline" size={16} color={palette.green} />
                      <Text style={styles.bookViewLabel}>Archived</Text>
                    </Pressable>
                  </View>
                  <View style={styles.tools}>
                    <View style={styles.search}>
                      <ReaderSearchField
                        value={query}
                        onChangeText={setQuery}
                        placeholder={showArchived ? 'Search archived books' : 'Search saved books'}
                      />
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Sort ${showArchived ? 'archived' : 'saved'} books, ${sort.label}`}
                      aria-expanded={showSort}
                      onPress={() => setShowSort(!showSort)}
                      style={({ pressed }) => [
                        styles.sortButton,
                        width < 380 && styles.sortIconOnly,
                        showSort && styles.sortOpen,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons name="swap-vertical-outline" size={20} color={palette.green} />
                      {width >= 380 && <Text style={styles.sortLabel}>{sort.label}</Text>}
                      {width >= 380 && (
                        <Ionicons
                          name={showSort ? 'chevron-up' : 'chevron-down'}
                          size={13}
                          color={palette.green}
                        />
                      )}
                    </Pressable>
                  </View>

                  {showSort && (
                    <View
                      accessibilityRole="radiogroup"
                      accessibilityLabel="Sort books"
                      style={styles.sortMenu}
                    >
                      {Object.values(librarySortOptions).map((option) => (
                        <Pressable
                          key={option.field}
                          accessibilityRole="radio"
                          accessibilityLabel={option.label}
                          aria-checked={option.field === sort.field}
                          onPress={() => {
                            setSort(option);
                            setShowSort(false);
                          }}
                          style={({ pressed }) => [
                            styles.sortOption,
                            option.field === sort.field && styles.sortOptionSelected,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Ionicons name={option.icon} size={18} color={palette.green} />
                          <Text style={styles.sortOptionLabel}>{option.label}</Text>
                          {option.field === sort.field && (
                            <Ionicons name="checkmark" size={17} color={palette.green} />
                          )}
                        </Pressable>
                      ))}
                    </View>
                  )}

                  {!!feedback && (
                    <Text accessibilityLiveRegion="polite" style={styles.feedback}>
                      {feedback}
                    </Text>
                  )}
                  {visibleBooks.length > 0 ? (
                    <View>
                      {visibleBooks.map((book) => (
                        <BookCard
                          onOpen={() => setPreview(book.id)}
                          key={book.id}
                          book={book}
                          action={
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Actions for ${book.title}`}
                              onPress={() => setActionBookId(book.id)}
                              style={({ pressed }) => [styles.bookActions, pressed && styles.pressed]}
                            >
                              <Ionicons name="ellipsis-horizontal" size={21} color={palette.green} />
                            </Pressable>
                          }
                        />
                      ))}
                    </View>
                  ) : (
                    <LibraryEmpty
                      icon={showArchived ? 'archive-outline' : 'book-outline'}
                      text={
                        currentBooks.length
                          ? 'No matching books.'
                          : showArchived
                            ? 'No archived books yet.'
                            : 'No saved books yet.'
                      }
                    />
                  )}
                </>
              ) : tab === 'Downloads' ? (
                <View style={styles.noteList}>
                  <Text style={styles.title}>Downloads</Text>
                  {javaMode?<LiveOfflineDownloads key={cloud.session.id} books={library}/>:<>
                  <OfflinePreferences />
                  <Text style={styles.count}>Read offline inside Taleo. Offline storage is not connected yet.</Text>
                  <LibraryEmpty icon="download-outline" text="No offline downloads yet."/>
                  <Text style={styles.count}>Complete book PDF · Premium</Text>
                  <Text style={styles.count}>PDF export requires Premium, a completed book and author permission. Export is not available yet.</Text></>}
                </View>
              ) : tab === 'Personal books' ? (
                <View style={styles.noteList}>
                  <Text style={styles.title}>Personal books</Text>
                  <Text style={styles.count}>Private files stay on this device. Personal imports are free.</Text>
                  <LocalPdf />
                  <Text style={styles.count}>Browser storage may be cleared by the device. EPUB is text-only; PDF uses the browser viewer. Mobile import is not connected yet.</Text>
                </View>
              ) : tab === 'Lists' && javaMode ? <CloudReadingLists key={cloud.session.id}/> : tab === 'History' && javaMode ? <CloudReadingHistory/> : tab === 'History' ? (
                <View style={styles.noteList}>
                  <Text style={styles.count}>Private · reading progress from saved books</Text>
                  {library.filter(b=>(b.position??0)>0).map(book=><BookCard key={book.id} book={book} onOpen={()=>setPreview(book.id)}/>)}
                  {!library.some(b=>(b.position??0)>0)&&<LibraryEmpty icon="time-outline" text="No saved books with reading progress yet."/>}
                  <Text style={styles.count}>Unsaved story history is not connected yet.</Text>
                </View>
              ) : javaMode&&tab in collectionKinds ? (
                <CloudReadingCollection key={tab} kind={collectionKinds[tab as keyof typeof collectionKinds]}/>
              ) : (
                <LibraryNotes key={tab} tab={tab as NoteTab} />
              )}
            </>
          )}
        </View>
      </ScrollView>
      {selected && <StoryDetails book={selected} onClose={() => setPreview('')} />}
      {actionBook && (
        <LibraryBookActions
          book={actionBook}
          onClose={() => setActionBookId(null)}
          onChange={async (action) => {
            await changeLibraryBook(actionBook.id, action);
            const messages = {
              archive: 'Book archived.',
              restore: 'Book restored to your library.',
              remove: 'Book removed from your library.',
            };
            setFeedback(messages[action]);
          }}
        />
      )}
    </SafeAreaView>
  );
}

function OfflinePreferences(){
  const styles=useStyles();
  const {cloud}=useApp();
  const key='@taleo/offline-preferences/'+cloud.session?.id;
  const [prefs,setPrefs]=useState({offline:false,automatic:false,wifi:true});
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{let active=true;setReady(false);setError('');setPrefs({offline:false,automatic:false,wifi:true});AsyncStorage.getItem(key).then(raw=>{if(!active)return;const p=JSON.parse(raw??'{}');setPrefs({offline:p.offline===true,automatic:p.automatic===true,wifi:p.wifi!==false});setReady(true)}).catch(()=>{if(active)setError('Could not load preferences.')});return()=>{active=false}},[key]);
  async function toggle(field:keyof typeof prefs){if(!ready||busy)return;setBusy(true);setError('');const next={...prefs,[field]:!prefs[field]};try{await AsyncStorage.setItem(key,JSON.stringify(next));setPrefs(next)}catch{setError('Could not save preferences.')}finally{setBusy(false)}}
  const options=[{key:'offline',label:'Offline mode',detail:'Preference only · offline engine pending'},{key:'automatic',label:'Automatic chapter downloads',detail:'Free plan: up to 10 automatically downloaded chapters'},{key:'wifi',label:'Wi-Fi only',detail:'Apply to automatic downloads when available'}] as const;
  return <View style={styles.noteList}>{options.map(o=><Pressable key={o.key} accessibilityRole="switch" accessibilityState={{checked:prefs[o.key],disabled:!ready||busy}} disabled={!ready||busy} onPress={()=>void toggle(o.key)} style={styles.note}><View style={{flex:1}}><Text style={styles.noteText}>{o.label}</Text><Text style={styles.count}>{o.detail}</Text></View><Text style={styles.noteText}>{prefs[o.key]?'On':'Off'}</Text></Pressable>)}<Text style={styles.count}>Automatic download limit: 10 chapters on Free. Premium limit and storage usage will be connected later.</Text>{!!error&&<Text accessibilityRole="alert" style={styles.count}>{error}</Text>}</View>
}

function LibraryNotes({ tab }: { tab: NoteTab }) {
  const styles = useStyles();
  const { palette, colors } = useAppTheme();
  const { cloud } = useApp();
  const note = { ...notes[tab], key: notes[tab].key + '-' + cloud.session?.id };
  const [entry, setEntry] = useState('');
  const [items, setItems] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(note.key)
      .then((stored) => {
        const loaded: unknown = JSON.parse(stored ?? '[]');
        if (!Array.isArray(loaded) || !loaded.every((item) => typeof item === 'string')) {
          throw new Error('Invalid saved entries');
        }
        if (active) setItems(loaded);
      })
      .catch(() => {
        if (active) setError(`Couldn’t load ${tab.toLowerCase()}.`);
      });
    return () => {
      active = false;
    };
  }, [note.key, tab]);

  async function addItem() {
    const value = entry.trim();
    if (!items || !value || saving) return;
    setSaving(true);
    setError('');
    const nextItems = [...items, value];
    try {
      await AsyncStorage.setItem(note.key, JSON.stringify(nextItems));
      setItems(nextItems);
      setEntry('');
    } catch {
      setError('Couldn’t save this entry. Try again.');
    } finally {
      setSaving(false);
    }
  }

  async function removeItem(index:number) {
    if(!items||saving)return;
    setSaving(true);setError('');
    const next=items.filter((_,i)=>i!==index);
    try{await AsyncStorage.setItem(note.key,JSON.stringify(next));setItems(next)}catch{setError('Could not remove entry. Try again.')}finally{setSaving(false)}
  }
  const canAdd = !!items && !!entry.trim() && !saving;

  return (
    <>
      <View style={styles.tools}>
        <TextInput
          accessibilityLabel={note.placeholder}
          editable={!!items && !saving}
          value={entry}
          onChangeText={setEntry}
          onSubmitEditing={() => void addItem()}
          placeholder={note.placeholder}
          placeholderTextColor={palette.muted}
          style={styles.noteInput}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add to ${tab.toLowerCase()}`}
          disabled={!canAdd}
          onPress={() => void addItem()}
          style={({ pressed }) => [styles.addButton, (pressed || !canAdd) && styles.pressed]}
        >
          <Ionicons name="add" size={23} color={colors.white} />
        </Pressable>
      </View>
      {!!error && (
        <Text accessibilityRole="alert" style={styles.emptyText}>
          {error}
        </Text>
      )}
      {items &&
        (items.length > 0 ? (
          <View style={styles.noteList}>
            {items.map((item, index) => (
              <View key={`${item}-${index}`} style={styles.note}>
                <Ionicons name={note.icon} size={20} color={palette.green} />
                <Text style={styles.noteText}>{item}</Text><Pressable accessibilityRole="button" accessibilityLabel="Remove entry" disabled={saving} onPress={()=>void removeItem(index)}><Ionicons name="trash-outline" size={19} color={palette.muted}/></Pressable>
              </View>
            ))}
          </View>
        ) : (
          <LibraryEmpty icon={note.icon} text={note.empty} />
        ))}
    </>
  );
}

function LibraryEmpty({ icon, text }: { icon: IconName; text: string }) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={23} color={palette.green} />
      </View>
      <Text accessibilityLiveRegion="polite" style={styles.emptyText}>
        {text}
      </Text>
    </View>
  );
}

const useStyles = createThemedStyles(({ palette, colors }) => ({
  screen: { flex: 1, backgroundColor: palette.paper },
  scrollContent: { padding: 20, paddingTop: spacing.lg, paddingBottom: spacing.xxl },
  wideContent: { paddingHorizontal: 48 },
  content: { width: '100%', maxWidth: 1104, alignSelf: 'center', gap: spacing.md },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
    paddingBottom: spacing.sm,
  },
  headerCopy: { flex: 1, gap: spacing.xs },
  title: { ...typography.display, color: palette.forest, letterSpacing: -0.6 },
  count: { ...typography.body, color: palette.muted },
  headerIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: palette.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: { gap: spacing.sm, paddingBottom: spacing.xs },
  tab: {
    minHeight: 44,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 24,
    paddingHorizontal: 14,
    backgroundColor: palette.panel,
  },
  activeTab: { borderColor: palette.green, backgroundColor: palette.greenFill },
  tabText: { ...typography.caption, fontSize: 14, color: palette.forest },
  activeTabText: { color: colors.white },
  bookViews: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  bookView: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  bookViewSelected: { backgroundColor: palette.sage },
  bookViewLabel: { ...typography.caption, color: palette.green },
  bookActions: {
    width: 44,
    height: 44,
    marginLeft: spacing.sm,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedback: { ...typography.caption, color: palette.green },
  pressed: { opacity: 0.72 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  search: { flex: 1, minWidth: 0 },
  sortButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 24,
    backgroundColor: palette.panel,
  },
  sortIconOnly: { width: 48, paddingHorizontal: 0 },
  sortOpen: { backgroundColor: palette.sage },
  sortLabel: { ...typography.caption, color: palette.green },
  sortMenu: {
    width: 240,
    maxWidth: '100%',
    alignSelf: 'flex-end',
    padding: spacing.xs,
    gap: 2,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 14,
    backgroundColor: palette.panel,
  },
  sortOption: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  sortOptionSelected: { backgroundColor: palette.sage },
  sortOptionLabel: { ...typography.caption, flex: 1, color: palette.forest },
  empty: {
    alignItems: 'center',
    gap: 10,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 16,
    backgroundColor: palette.panel,
  },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: palette.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: { ...typography.body, fontSize: 14, color: palette.muted, textAlign: 'center' },
  noteInput: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 24,
    backgroundColor: palette.panel,
    fontFamily: platformFont,
    fontSize: 14,
    color: palette.forest,
  },
  addButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: palette.greenFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteList: { gap: spacing.sm },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 14,
    backgroundColor: palette.panel,
  },
  noteText: { ...typography.body, flex: 1, color: palette.forest },
}));
