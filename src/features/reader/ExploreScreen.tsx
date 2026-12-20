import {LiveExploreScreen} from './LiveExploreScreen';
import { javaMode } from '../../data/javaCloud';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ReaderTabParamList } from '../../app/AppNavigator';
import { useApp } from '../../app/AppProvider';
import { spacing, typography } from '../../shared/design/theme';
import { getPopularTags, discoveryBooks, prioritizeStories, searchStories } from './readerCatalog';
import { ReaderSearchField } from './ReaderSearchField';
import { StoryDetails, StoryRow } from './ReaderStoryPreview';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';

export function ExploreScreen(){return javaMode?<LiveExploreScreen/>:<PreviewExploreScreen/>}
function PreviewExploreScreen() {
  const styles = useStyles();
  const { catalog: books, readerSettings } = useApp();
  const navigation = useNavigation<BottomTabNavigationProp<ReaderTabParamList, 'Explore'>>();
  const { params } = useRoute<RouteProp<ReaderTabParamList, 'Explore'>>();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (!params?.all) return;
    setQuery('');
    setGenre(''); setLanguage(''); setMood(''); setPersonalized(true);
    setSelectedBookId(null);
    setBrowse('Stories');setAuthorName(null);
    scroll.current?.scrollTo({ y: 0, animated: false });
    navigation.setParams({ all: undefined });
  }, [params?.all, navigation]);
  const [query, setQuery] = useState('');
  const [browse,setBrowse]=useState<'Stories'|'Authors'>('Stories');
  const [authorName,setAuthorName]=useState<string|null>(null);
  const [savedAuthors,setSavedAuthors]=useState<string[]>([]);
  const [genre,setGenre]=useState('');
  const [language,setLanguage]=useState('');
  const [mood,setMood]=useState('');
  const [personalized,setPersonalized]=useState(true);
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const published = useMemo(() => discoveryBooks(books,!javaMode), [books]);
  const tags = useMemo(() => getPopularTags(published), [published]);
  const search = query.trim();
  const genres=[...new Set(published.map(b=>b.category.trim()).filter(Boolean))].sort();
  const languages=[...new Set(published.map(b=>b.language?.trim()).filter((x):x is string=>!!x))].sort();
  const moods=['Comforting','Heartbreaking','Suspenseful','Funny','Romantic','Dark'];
  const moodTerms:Record<string,string[]>={Comforting:['comfort','cozy','wholesome','healing'],Heartbreaking:['heartbreak','sad','tragic','angst'],Suspenseful:['suspense','thriller','mystery'],Funny:['comedy','humor','funny'],Romantic:['romance','romantic','love'],Dark:['dark','horror','gothic']};
  const active=!!(search||genre||language||mood);
  const filtered=searchStories(published,search).filter(b=>(!genre||b.category===genre)&&(!language||b.language?.trim()===language)&&(!mood||(moodTerms[mood]??[]).some(t=>[b.category,...b.tags].join(' ').toLowerCase().includes(t))));
  const results=personalized?prioritizeStories(filtered,readerSettings):filtered;
  const authors=Array.from(new Set(published.map(b=>b.author.trim()).filter(Boolean))).sort((a,b)=>a.localeCompare(b));
  const matchingAuthors=authors.filter(a=>a.toLowerCase().includes(search.toLowerCase()));
  const authorBooks=published.filter(b=>b.author.trim()===authorName);
  const selectedBook = published.find((book) => book.id === selectedBookId);

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollContent}>
        <View style={styles.content}>
          <Text accessibilityRole="header" style={styles.title}>Explore</Text>
          <ReaderSearchField value={query} onChangeText={setQuery} />
          <View style={styles.tags}>{(['Stories','Authors'] as const).map(t=><Pressable key={t} accessibilityRole="button" accessibilityState={{selected:browse===t}} onPress={()=>{setBrowse(t);setAuthorName(null)}} style={[styles.tag,browse===t&&styles.activeTag]}><Text style={[styles.tagLabel,browse===t&&styles.activeLabel]}>{t}</Text></Pressable>)}</View>
          {browse==='Authors'?<View style={styles.section}>
            {authorName?<><Pressable onPress={()=>setAuthorName(null)}><Text style={styles.tagLabel}>‹ All authors</Text></Pressable><View style={styles.discovery}><Text style={styles.title}>{authorName}</Text><Text style={styles.resultCount}>{authorBooks.length} catalog {authorBooks.length===1?'story':'stories'}</Text><Pressable accessibilityRole="button" onPress={()=>setSavedAuthors(old=>old.includes(authorName)?old.filter(a=>a!==authorName):[...old,authorName])} style={styles.tag}><Text style={styles.tagLabel}>{savedAuthors.includes(authorName)?'Remove from saved authors':'Save author for this session'}</Text></Pressable><Text style={styles.resultCount}>Catalog collection only. Verified profile, followers and messaging are not connected.</Text></View><Text style={styles.sectionTitle}>Stories by {authorName}</Text>{authorBooks.map(book=><StoryRow key={book.id} book={book} onOpen={()=>setSelectedBookId(book.id)}/>)}</>:<><Text style={styles.sectionTitle}>Discover authors</Text><Text style={styles.resultCount}>Browse author names from the published catalog. Names are not verified account identities.</Text>{matchingAuthors.length?matchingAuthors.map(a=><Pressable key={a} accessibilityRole="button" onPress={()=>setAuthorName(a)} style={styles.discovery}><Text style={styles.sectionTitle}>{a}</Text><Text style={styles.resultCount}>{published.filter(b=>b.author.trim()===a).length} stories{savedAuthors.includes(a)?' · Saved for this session':''}</Text></Pressable>):<ExploreNotice icon="search-outline" text="No matching authors"/>}</>}
          </View>:<>
          <View style={styles.discovery}>
            <Text style={styles.sectionTitle}>Find your next favourite story</Text>
            <Text style={styles.resultCount}>Explore by mood, genre or language.</Text>
            <Text style={styles.sectionTitle}>What are you in the mood for?</Text>
            <View style={styles.tags}>{moods.map(x=><Pressable key={x} accessibilityRole="button" accessibilityState={{selected:mood===x}} onPress={()=>setMood(mood===x?'':x)} style={[styles.tag,mood===x&&styles.activeTag]}><Text style={[styles.tagLabel,mood===x&&styles.activeLabel]}>{x}</Text></Pressable>)}</View>
            <View style={styles.resultsHeader}><Pressable accessibilityRole="button" accessibilityState={{expanded:filtersOpen}} onPress={()=>setFiltersOpen(!filtersOpen)} style={styles.tag}><Text style={styles.tagLabel}>{filtersOpen?'Hide filters':'More filters'}</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>{setQuery('');setGenre('');setLanguage('');setMood('')}}><Text style={styles.tagLabel}>Clear filters</Text></Pressable></View>
            {filtersOpen&&<><Text style={styles.sectionTitle}>Genre</Text><View style={styles.tags}>{['',...genres].map(x=><Pressable key={x} accessibilityRole="button" accessibilityState={{selected:genre===x}} onPress={()=>setGenre(x)} style={[styles.tag,genre===x&&styles.activeTag]}><Text style={[styles.tagLabel,genre===x&&styles.activeLabel]}>{x||'All genres'}</Text></Pressable>)}</View><Text style={styles.sectionTitle}>Language</Text><View style={styles.tags}>{['',...languages].map(x=><Pressable key={x} accessibilityRole="button" accessibilityState={{selected:language===x}} onPress={()=>setLanguage(x)} style={[styles.tag,language===x&&styles.activeTag]}><Text style={[styles.tagLabel,language===x&&styles.activeLabel]}>{x||'All languages'}</Text></Pressable>)}</View></>}
            <Text style={styles.sectionTitle}>Discovery order</Text><View style={styles.tags}>{[true,false].map(x=><Pressable key={String(x)} accessibilityRole="button" accessibilityState={{selected:personalized===x}} onPress={()=>setPersonalized(x)} style={[styles.tag,personalized===x&&styles.activeTag]}><Text style={[styles.tagLabel,personalized===x&&styles.activeLabel]}>{x?'For you':'Catalog order'}</Text></Pressable>)}</View>
          </View>
          {active ? (
            <View style={styles.section}>
              <View style={styles.resultsHeader}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>Search results</Text>
                {published.length > 0 && (
                  <Text accessibilityLiveRegion="polite" style={styles.resultCount}>
                    {results.length} {results.length === 1 ? 'story' : 'stories'}
                  </Text>
                )}
              </View>
              {results.length > 0 ? (
                <View style={styles.results}>
                  {results.map((book) => (
                    <StoryRow key={book.id} book={book} onOpen={() => setSelectedBookId(book.id)} />
                  ))}
                </View>
              ) : <ExploreNotice icon="search-outline" text={published.length ? 'No matching stories' : 'No published stories yet'} />}
            </View>
          ) : (
            <View style={styles.section}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Popular tags</Text>
              {tags.length > 0 ? (
                <View style={styles.tags}>
                  {tags.map((tag) => (
                    <Pressable
                      key={tag}
                      accessibilityRole="button"
                      accessibilityLabel={`Browse stories tagged ${tag}`}
                      onPress={() => setQuery(tag)}
                      style={({ pressed }) => [styles.tag, pressed && styles.pressed]}
                    >
                      <Text style={styles.tagLabel}>#{tag}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : <ExploreNotice icon="pricetags-outline" text="Tags will appear as stories are published." />}
              <Text accessibilityRole="header" style={styles.sectionTitle}>All stories</Text>
              {results.map(book => (
                <StoryRow key={book.id} book={book} onOpen={() => setSelectedBookId(book.id)} />
              ))}
            </View>
          )}
          </>}
        </View>
      </ScrollView>
      {selectedBook && <StoryDetails book={selectedBook} onClose={() => setSelectedBookId(null)} />}
    </SafeAreaView>
  );
}

function ExploreNotice({ icon, text }: { icon: 'search-outline' | 'pricetags-outline'; text: string }) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  return (
    <View style={styles.empty}>
      <View style={styles.icon}>
        <Ionicons name={icon} size={21} color={colors.accent} />
      </View>
      <Text accessibilityLiveRegion="polite" style={styles.emptyLabel}>{text}</Text>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  scrollContent: { padding: spacing.lg, paddingBottom: spacing.xxl },
  content: { width: '100%', maxWidth: 1104, alignSelf: 'center', gap: spacing.lg },
  title: { ...typography.display, color: colors.ink },
  section: { gap: spacing.md },
  discovery:{gap:spacing.md,padding:spacing.lg,borderRadius:18,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border},
  activeTag:{backgroundColor:colors.accent},
  activeLabel:{color:colors.background},
  sectionTitle: { ...typography.title, color: colors.ink },
  resultsHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  resultCount: { ...typography.caption, color: colors.muted },
  results: { gap: spacing.sm },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tag: {
    minHeight: 44, maxWidth: '100%', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: spacing.sm,
    borderRadius: 24, backgroundColor: colors.accentSoft,
  },
  tagLabel: { ...typography.caption, color: colors.ink },
  pressed: { opacity: 0.72 },
  empty: {
    minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10,
    borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: colors.surface,
  },
  icon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  emptyLabel: { ...typography.body, flex: 1, fontSize: 14, lineHeight: 20, color: colors.ink },
}));
