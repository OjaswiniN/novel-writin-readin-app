import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type PropsWithChildren, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../../app/AppProvider';
import type { ReaderTabParamList } from '../../app/AppNavigator';
import { displayFont, platformFont, spacing, typography } from '../../shared/design/theme';
import type { Book } from '../../shared/types/domain';
import { ReaderAvatar } from '../profile/ReaderAvatar';
import { getPopularTags, getPublishedBooks, getReaderGenres, prioritizeStories, searchStories } from './readerCatalog';
import { DirectMessagesDialog } from './DirectMessagesDialog';
import { ReaderSearchField } from './ReaderSearchField';
import { StoryDetails, StoryRow } from './ReaderStoryPreview';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';

const readingRoomImage = require('./assets/reading-room.jpg');
const coverTones = ['#27463A', '#55434C', '#664735', '#374657'];
type IconName = keyof typeof Ionicons.glyphMap;

function getDiscoveryShelves(published: Book[]) {
  const authors = new Map<string, { name: string; sales: number }>();

  for (const book of published) {
    const name = book.author.trim();
    if (name && name.toLowerCase() !== 'anonymous') {
      const key = name.toLowerCase();
      const author = authors.get(key) ?? { name, sales: 0 };
      author.sales += book.salesCount ?? 0;
      authors.set(key, author);
    }
  }

  return {
    genres: getReaderGenres(published),
    popularTags: getPopularTags(published),
    newAuthors: [...authors.values()].reverse().map(({ name }) => name),
    topAuthors: [...authors.values()].filter(({ sales }) => sales > 0)
      .sort((first, second) => second.sales - first.sales).map(({ name }) => name),
    topSelling: published.filter((book) => (book.salesCount ?? 0) > 0)
      .sort((first, second) => (second.salesCount ?? 0) - (first.salesCount ?? 0)),
    shortStories: published.filter((book) => book.format === 'short-story'),
    premiumStories: published.filter((book) => book.premium === true),
  };
}

export function ReaderHomeScreen() {
  const styles = useStyles();
  const { palette } = useAppTheme();
  const { books, readerProfile, readerSettings, setActiveMode } = useApp();
  const navigation = useNavigation<BottomTabNavigationProp<ReaderTabParamList, 'Home'>>();
  const { params } = useRoute<RouteProp<ReaderTabParamList, 'Home'>>();
  const { width } = useWindowDimensions();
  const wide = width >= 800;
  const compactHeader = width < 430;
  const iconOnlyWriter = width < 350;
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState<string | null>(null);
  const [showTags, setShowTags] = useState(false);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [messagesOpen, setMessagesOpen] = useState(false);

  const published = useMemo(() => getPublishedBooks(books), [books]);
  const shelves = useMemo(() => getDiscoveryShelves(published), [published]);
  const activeGenre = genre && shelves.genres.includes(genre) ? genre.toLowerCase() : null;
  const activeTag = selectedTag && shelves.popularTags.includes(selectedTag) ? selectedTag : null;
  const search = query.trim();
  const filtered = prioritizeStories(searchStories(published, search).filter((book) =>
    (!activeGenre || book.category.trim().toLowerCase() === activeGenre)
    && (!activeTag || book.tags.some((tag) => tag.trim().toLowerCase() === activeTag)),
  ), readerSettings);
  const readingOrder = [...published].reverse().sort((first, second) => (second.lastReadAt ?? 0) - (first.lastReadAt ?? 0));
  const inProgress = readingOrder.filter((book): book is Book & { progress: number } =>
    book.progress !== undefined && book.progress > 0 && book.progress < 100,
  );
  const unsavedHistory = readingOrder.filter((book) =>
    !book.saved && ((book.lastReadAt ?? 0) > 0 || (book.progress ?? 0) > 0),
  );
  const featured = published.at(-1);
  const selectedBook = published.find((book) => book.id === selectedBookId);
  const greeting = `Hi, ${readerProfile.name || 'Reader'}`;
  const incomingTag = params?.tag;

  useEffect(() => {
    if (!incomingTag) return;
    setQuery('');
    setGenre(null);
    setShowTags(true);
    setSelectedTag(incomingTag);
    navigation.setParams({ tag: undefined });
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [incomingTag, navigation]);

  function searchForAuthor(author: string) {
    setGenre(null);
    setSelectedTag(null);
    setQuery(author);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <View style={styles.header}>
        <View style={[styles.headerContent, wide && styles.wideGutters, compactHeader && styles.compactHeader]}>
          <View style={styles.greeting}>
            <Pressable accessibilityRole="button" accessibilityLabel="Open my profile" onPress={() => navigation.navigate('Profile')}
              style={({ pressed }) => [styles.avatarButton, pressed && styles.pressed]}>
              <ReaderAvatar key={readerProfile.photoUrl} photoUrl={readerProfile.photoUrl} />
            </Pressable>
            <Text numberOfLines={1} style={[styles.greetingText, compactHeader && styles.compactGreeting]}>{greeting}</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Switch to Writer mode"
              onPress={() => void setActiveMode('WRITER')}
              style={({ pressed }) => [styles.writerButton, iconOnlyWriter && styles.compactWriterButton, pressed && styles.pressed]}
            >
              <View style={styles.writerIcon}>
                <Ionicons name="create-outline" size={17} color={palette.forestFill} />
              </View>
              {!iconOnlyWriter && <Text style={styles.writerLabel}>{compactHeader ? 'Writer' : 'Writer mode'}</Text>}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Direct messages"
              onPress={() => setMessagesOpen(true)}
              style={({ pressed }) => [styles.messagesButton, pressed && styles.pressed]}
            >
              <Ionicons name="chatbubble-ellipses-outline" size={21} color={palette.green} />
            </Pressable>
          </View>
        </View>
      </View>

      <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollContent}>
        <View style={[styles.content, wide && styles.wideGutters]}>
          <ReaderSearchField value={query} onChangeText={setQuery} />

          {!search && (
            <FeaturedBanner book={featured} wide={wide} onOpen={setSelectedBookId} />
          )}

          <HomeSection title="Popular genres" action={(
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showTags }}
              onPress={() => {
                setShowTags(!showTags);
                if (showTags) setSelectedTag(null);
              }}
              style={({ pressed }) => [styles.sectionAction, pressed && styles.pressed]}
            >
              <Ionicons name="pricetags-outline" size={15} color={palette.green} />
              <Text style={styles.genreLabel}>Popular tags</Text>
              <Ionicons name={showTags ? 'chevron-up' : 'chevron-down'} size={15} color={palette.green} />
            </Pressable>
          )}>
            <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.genreTabs}>
              {[null, ...shelves.genres].map((category) => {
                const selected = (category?.toLowerCase() ?? null) === activeGenre;
                return (
                  <Pressable
                    key={category === null ? 'all' : `genre:${category}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setGenre(category)}
                    style={({ pressed }) => [styles.genreTab, selected && styles.selectedGenre, pressed && styles.pressed]}
                  >
                    <Text style={[styles.genreLabel, selected && styles.selectedGenreLabel]}>{category ?? 'All'}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            {showTags && (shelves.popularTags.length > 0 ? (
              <View style={styles.tags}>
                {shelves.popularTags.map((tag) => (
                  <Pressable
                    key={tag}
                    accessibilityRole="button"
                    accessibilityState={{ selected: tag === activeTag }}
                    onPress={() => setSelectedTag(tag === activeTag ? null : tag)}
                    style={({ pressed }) => [styles.tagButton, tag === activeTag && styles.selectedGenre, pressed && styles.pressed]}
                  >
                    <Text style={[styles.genreLabel, tag === activeTag && styles.selectedGenreLabel]}>#{tag}</Text>
                  </Pressable>
                ))}
              </View>
            ) : <Text accessibilityLiveRegion="polite" style={styles.mutedText}>Tags will appear as stories are published.</Text>)}
          </HomeSection>

          <HomeSection title={search ? 'Search results' : 'Browse stories'} action={!!search && published.length > 0 && (
            <Text accessibilityLiveRegion="polite" style={styles.storyCount}>
              {filtered.length} {filtered.length === 1 ? 'story' : 'stories'}
            </Text>
          )}>
            {search && filtered.length > 0 ? (
              <View style={styles.storyList}>
                {filtered.map((book) => <StoryRow key={book.id} book={book} onOpen={() => setSelectedBookId(book.id)} />)}
              </View>
            ) : (
              <StoryShelf
                books={filtered}
                wide={wide}
                onOpen={setSelectedBookId}
                emptyIcon={published.length ? 'search-outline' : 'library-outline'}
                emptyText={published.length ? 'No matching stories' : 'No published stories yet'}
                largeEmpty
              />
            )}
          </HomeSection>

          {!search && (
            <>
              <View style={wide && styles.authorPair}>
                <HomeSection title="Top authors" paired={wide}>
                  <AuthorShelf authors={shelves.topAuthors} onOpen={searchForAuthor} emptyIcon="trophy-outline" emptyText="Author rankings will appear here." />
                </HomeSection>
                <HomeSection title="New authors" paired={wide}>
                  <AuthorShelf authors={shelves.newAuthors} onOpen={searchForAuthor} emptyIcon="people-outline" emptyText="New authors will appear when they publish." />
                </HomeSection>
              </View>

              <HomeSection title="Continue reading" action={(
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open your library"
                  onPress={() => navigation.navigate('Library')}
                  style={({ pressed }) => [styles.sectionAction, pressed && styles.pressed]}
                >
                  <Text style={styles.genreLabel}>Library</Text>
                  <Ionicons name="arrow-forward" size={15} color={palette.green} />
                </Pressable>
              )}>
                {inProgress.length > 0 ? (
                  <View style={styles.storyList}>
                    {inProgress.map((book) => (
                      <StoryRow key={book.id} book={book} progress={book.progress} onOpen={() => setSelectedBookId(book.id)} />
                    ))}
                  </View>
                ) : <ShelfNotice icon="bookmark-outline" text="Stories you start will appear here." />}
              </HomeSection>

              <HomeSection title="Reading history">
                <StoryShelf books={unsavedHistory} wide={wide} onOpen={setSelectedBookId} emptyIcon="time-outline" emptyText="Books you read without saving to your library will appear here." />
              </HomeSection>
              <HomeSection title="Top-selling books">
                <StoryShelf books={shelves.topSelling} wide={wide} onOpen={setSelectedBookId} emptyIcon="trending-up-outline" emptyText="Sales rankings will appear here." />
              </HomeSection>
              <HomeSection title="Explore short stories">
                <StoryShelf books={shelves.shortStories} wide={wide} onOpen={setSelectedBookId} emptyIcon="book-outline" emptyText="No short stories available yet." />
              </HomeSection>
              <HomeSection title="Premium exclusive content">
                <StoryShelf books={shelves.premiumStories} wide={wide} onOpen={setSelectedBookId} emptyIcon="diamond-outline" emptyText="No premium stories available yet." />
              </HomeSection>
            </>
          )}
        </View>
      </ScrollView>

      {selectedBook && <StoryDetails book={selectedBook} onClose={() => setSelectedBookId(null)} />}
      {messagesOpen && <DirectMessagesDialog onClose={() => setMessagesOpen(false)} />}
    </SafeAreaView>
  );
}

function HomeSection({ title, action, paired, children }: PropsWithChildren<{ title: string; action?: ReactNode; paired?: boolean }>) {
  const styles = useStyles();
  return (
    <View style={[styles.section, paired && styles.pairedSection]}>
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
        {action}
      </View>
      {children}
    </View>
  );
}

function ShelfNotice({ icon, text, large = false }: { icon: IconName; text: string; large?: boolean }) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  return (
    <View style={[styles.notice, large && styles.emptyShelf]}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={20} color={palette.green} />
      </View>
      <Text accessibilityLiveRegion="polite" style={[styles.mutedText, large ? styles.emptyTitle : styles.noticeLabel]}>{text}</Text>
    </View>
  );
}

function StoryShelf({ books, wide, onOpen, emptyIcon, emptyText, largeEmpty }: {
  books: Book[];
  wide: boolean;
  onOpen: (id: string) => void;
  emptyIcon: IconName;
  emptyText: string;
  largeEmpty?: boolean;
}) {
  const styles = useStyles();
  if (!books.length) return <ShelfNotice icon={emptyIcon} text={emptyText} large={largeEmpty} />;

  return (
    <ScrollView horizontal keyboardShouldPersistTaps="handled" contentContainerStyle={styles.shelf}>
      {books.map((book) => (
        <StoryTile key={book.id} book={book} wide={wide} onOpen={() => onOpen(book.id)} />
      ))}
    </ScrollView>
  );
}

function AuthorShelf({ authors, onOpen, emptyIcon, emptyText }: {
  authors: string[];
  onOpen: (author: string) => void;
  emptyIcon: IconName;
  emptyText: string;
}) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  if (!authors.length) return <ShelfNotice icon={emptyIcon} text={emptyText} />;

  return (
    <ScrollView horizontal keyboardShouldPersistTaps="handled" contentContainerStyle={styles.shelf}>
      {authors.map((author) => (
        <Pressable
          key={author}
          accessibilityRole="button"
          accessibilityLabel={`Browse stories by ${author}`}
          onPress={() => onOpen(author)}
          style={({ pressed }) => [styles.authorCard, pressed && styles.pressed]}
        >
          <View style={styles.emptyIcon}>
            <Ionicons name="person-outline" size={20} color={palette.green} />
          </View>
          <Text numberOfLines={2} style={styles.tileTitle}>{author}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function FeaturedBanner({ book, wide, onOpen }: { book?: Book; wide: boolean; onOpen: (id: string) => void }) {
  const styles = useStyles();
  if (!book) {
    return (
      <View style={[styles.banner, wide && styles.wideBanner]}>
        <View style={styles.bannerCopy}>
          <View style={styles.heroRule} />
          <Text accessibilityRole="header" style={[styles.heroTitle, wide && styles.wideHeroTitle]}>
            Find your{'\n'}<Text style={styles.heroEmphasis}>next story.</Text>
          </Text>
        </View>
        <Image accessible={false} resizeMode="cover" source={readingRoomImage} style={styles.heroImage} />
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Latest story: ${book.title}, by ${book.author}`}
      accessibilityHint="Opens story details"
      onPress={() => onOpen(book.id)}
      style={({ pressed }) => [styles.banner, wide && styles.wideBanner, pressed && styles.pressed]}
    >
      <View style={styles.bannerCopy}>
        <Text style={styles.featuredLabel}>Latest story</Text>
        <Text numberOfLines={3} style={[styles.featuredTitle, wide && styles.wideFeaturedTitle]}>{book.title}</Text>
        <Text numberOfLines={1} style={styles.featuredAuthor}>by {book.author}</Text>
      </View>
      <View style={styles.featuredCoverArea}>
        <StoryCover book={book} />
      </View>
    </Pressable>
  );
}

function StoryTile({ book, wide, onOpen }: { book: Book; wide: boolean; onOpen: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${book.title}, by ${book.author}`}
      accessibilityHint="Opens story details"
      onPress={onOpen}
      style={({ pressed }) => [styles.tile, wide && styles.wideTile, pressed && styles.pressed]}
    >
      <View style={styles.coverArea}>
        <StoryCover book={book} />
      </View>
      <Text numberOfLines={2} style={styles.tileTitle}>{book.title}</Text>
      <Text numberOfLines={1} style={styles.tileAuthor}>by {book.author}</Text>
    </Pressable>
  );
}

function StoryCover({ book }: { book: Book }) {
  const styles = useStyles();
  const backgroundColor = coverTones[(book.title.codePointAt(0) ?? 0) % coverTones.length];

  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.cover, { backgroundColor }]}>
      <View style={styles.coverInset}>
        <View style={styles.coverRule} />
        <Text numberOfLines={3} style={styles.coverTitle}>{book.title}</Text>
        <Text numberOfLines={1} style={styles.coverAuthor}>{book.author}</Text>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ palette }) => ({
  screen: { flex: 1, backgroundColor: palette.paper },
  header: { borderBottomWidth: 1, borderBottomColor: palette.line },
  headerContent: {
    width: '100%', maxWidth: 1200, alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 12,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md,
  },
  compactHeader: { gap: spacing.sm },
  wideGutters: { paddingHorizontal: 48 },
  greeting: { minHeight: 44, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  avatarButton: { minWidth: 44, minHeight: 44, justifyContent: 'center' },
  greetingText: { fontFamily: displayFont, fontSize: 26, lineHeight: 34, color: palette.forest, letterSpacing: -0.65, flexShrink: 1 },
  compactGreeting: { fontSize: 22, lineHeight: 28 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  writerButton: {
    minHeight: 44, paddingLeft: 7, paddingRight: 12, paddingVertical: 5, borderWidth: 1, borderColor: palette.line,
    backgroundColor: palette.panel, borderRadius: 24, flexDirection: 'row', alignItems: 'center', gap: 7,
  },
  compactWriterButton: { width: 44, paddingLeft: 0, paddingRight: 0, justifyContent: 'center' },
  writerIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.gold },
  writerLabel: { ...typography.caption, color: palette.green },
  messagesButton: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line,
  },
  pressed: { opacity: 0.72 },
  scrollContent: { paddingBottom: spacing.xxl },
  content: { width: '100%', maxWidth: 1200, alignSelf: 'center', paddingHorizontal: 20, paddingTop: spacing.md },
  banner: {
    minHeight: 164, flexDirection: 'row', alignItems: 'stretch', borderRadius: 20,
    overflow: 'hidden', backgroundColor: palette.forestFill, marginTop: spacing.md,
  },
  wideBanner: { minHeight: 240 },
  bannerCopy: { width: '57%', justifyContent: 'center', paddingLeft: '6%', paddingVertical: spacing.md, zIndex: 1 },
  heroRule: { width: 26, height: 2, borderRadius: 1, backgroundColor: palette.gold, marginBottom: 10 },
  heroTitle: { fontFamily: displayFont, fontSize: 31, lineHeight: 34, letterSpacing: -0.6, color: palette.cream },
  wideHeroTitle: { fontSize: 54, lineHeight: 57, letterSpacing: -1.5 },
  heroEmphasis: { color: palette.gold },
  heroImage: { position: 'absolute', right: 0, top: 0, width: '52%', height: '100%' },
  featuredLabel: { ...typography.caption, color: palette.gold, marginBottom: spacing.xs },
  featuredTitle: { fontFamily: displayFont, fontSize: 25, lineHeight: 29, color: palette.cream },
  wideFeaturedTitle: { fontSize: 42, lineHeight: 47 },
  featuredAuthor: { ...typography.caption, color: palette.cream, marginTop: spacing.sm },
  featuredCoverArea: {
    flex: 1, justifyContent: 'center', alignItems: 'center', marginLeft: 10,
    paddingVertical: spacing.md, backgroundColor: '#20392C',
  },
  section: { marginTop: spacing.lg, gap: 10 },
  authorPair: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg },
  pairedSection: { flex: 1, minWidth: 0 },
  sectionHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: spacing.sm },
  sectionTitle: { fontFamily: displayFont, fontSize: 24, lineHeight: 30, color: palette.forest, letterSpacing: -0.35, flexShrink: 1 },
  storyCount: { ...typography.caption, color: palette.muted },
  genreTabs: { gap: spacing.md, paddingRight: spacing.sm },
  genreTab: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.xs, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  selectedGenre: { borderBottomColor: palette.goldLine },
  genreLabel: { ...typography.caption, color: palette.green },
  selectedGenreLabel: { fontFamily: 'Manrope_700Bold', color: palette.goldText },
  shelf: { gap: 12, paddingBottom: spacing.sm },
  tile: { width: 136, gap: 3 },
  wideTile: { width: 174 },
  coverArea: {
    alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderWidth: 1,
    borderColor: palette.line, borderRadius: 12, backgroundColor: palette.panel, marginBottom: 5,
  },
  cover: {
    width: '67%', maxWidth: 116, aspectRatio: 0.69, borderRadius: 3, padding: 7,
    borderLeftWidth: 3, borderLeftColor: '#00000033', justifyContent: 'center',
  },
  coverInset: {
    flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.xs, gap: 5,
    borderWidth: 1, borderColor: '#E4CA9B66', borderRadius: 1,
  },
  coverRule: { width: 12, height: 1, marginBottom: spacing.xs, backgroundColor: palette.gold },
  coverTitle: { fontFamily: displayFont, fontSize: 12, lineHeight: 15, color: palette.cream, textAlign: 'center' },
  coverAuthor: { fontFamily: platformFont, fontSize: 9, lineHeight: 13, color: palette.gold, textAlign: 'center' },
  tileTitle: { fontFamily: displayFont, fontSize: 15, lineHeight: 20, color: palette.forest },
  tileAuthor: { fontFamily: platformFont, fontSize: 12, lineHeight: 17, color: palette.muted },
  notice: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, padding: 10,
    borderRadius: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.panel,
  },
  emptyShelf: { flexDirection: 'column', minHeight: 112, justifyContent: 'center', padding: spacing.md, gap: spacing.sm },
  emptyIcon: {
    width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.sage,
  },
  emptyTitle: { ...typography.caption, color: palette.muted, textAlign: 'center' },
  noticeLabel: { flex: 1 },
  mutedText: { fontFamily: platformFont, color: palette.muted, fontSize: 14, lineHeight: 20 },
  sectionAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 4 },
  authorCard: {
    width: 124, minHeight: 104, alignItems: 'center', gap: spacing.sm, padding: spacing.sm,
    borderWidth: 1, borderRadius: 14, borderColor: palette.line, backgroundColor: palette.panel,
  },
  storyList: { gap: spacing.sm },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tagButton: {
    minHeight: 44, justifyContent: 'center', paddingHorizontal: 10,
    borderWidth: 1, borderColor: palette.sage, borderRadius: 12, backgroundColor: palette.sage,
  },
}));
