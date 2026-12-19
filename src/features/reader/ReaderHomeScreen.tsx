import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type PropsWithChildren, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Image, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../../app/AppProvider';
import type { ReaderTabParamList } from '../../app/AppNavigator';
import { displayFont, platformFont, spacing, typography } from '../../shared/design/theme';
import type { Book } from '../../shared/types/domain';
import { ReaderAvatar } from '../profile/ReaderAvatar';
import { discoveryBooks, getReaderGenres, prioritizeStories } from './readerCatalog';
import { DirectMessagesDialog } from './DirectMessagesDialog';
import { StoryDetails, StoryRow } from './ReaderStoryPreview';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';

import { artwork, samples } from './samples';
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
  const { catalog: books, readerProfile, readerSettings, setActiveMode } = useApp();
  const navigation = useNavigation<BottomTabNavigationProp<ReaderTabParamList, 'Home'>>();
  const { width } = useWindowDimensions();
  const wide = width >= 800;
  const compactHeader = width < 430;
  const iconOnlyWriter = width < 350;
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [authorFilter, setAuthorFilter] = useState('');
  const [genre, setGenre] = useState<string | null>(null);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [messagesOpen, setMessagesOpen] = useState(false);

  const published = useMemo(() => discoveryBooks(books), [books]);
  const shelves = useMemo(() => getDiscoveryShelves(published), [published]);
  const activeGenre = genre && shelves.genres.includes(genre) ? genre.toLowerCase() : null;
  const filtered = prioritizeStories(published.filter((book) =>
    (!authorFilter || book.author.trim() === authorFilter) &&
    (!activeGenre || book.category.trim().toLowerCase() === activeGenre),
  ), readerSettings);
  const readingOrder = [...published].reverse().sort((first, second) => (second.lastReadAt ?? 0) - (first.lastReadAt ?? 0));
  const inProgress = readingOrder.filter((book): book is Book & { progress: number } =>
    book.progress !== undefined && book.progress > 0 && book.progress < 100,
  );
  const unsavedHistory = readingOrder.filter((book) =>
    !book.saved && ((book.lastReadAt ?? 0) > 0 || (book.progress ?? 0) > 0),
  );
  const selectedBook = published.find((book) => book.id === selectedBookId);
  const demo = published === samples;
  function searchForAuthor(author: string) {
    setGenre(null);
    setAuthorFilter(author);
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
            <Text numberOfLines={1} style={[styles.greetingText, compactHeader && styles.compactGreeting]}>Wrivo</Text>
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
              {!iconOnlyWriter && <Text style={styles.writerLabel}>Write</Text>}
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

          {!authorFilter && !activeGenre && (
            <FeaturedBanner books={published} blocked={messagesOpen || !!selectedBook} wide={wide} onOpen={setSelectedBookId} />
          )}

          <HomeSection title="Genres">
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
          </HomeSection>

          <HomeSection title={authorFilter || (demo ? 'Sample stories' : 'For you')} action={authorFilter ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear author filter"
              onPress={() => setAuthorFilter('')} style={styles.sectionAction}>
              <Ionicons name="close-circle-outline" size={18} color={palette.green} />
              <Text style={styles.genreLabel}>Clear author</Text>
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Explore', { all: true })} style={styles.sectionAction}>
              <Text style={styles.genreLabel}>View all</Text>
              <Ionicons name="arrow-forward" size={16} color={palette.green} />
            </Pressable>
          )}>
            {authorFilter && filtered.length > 0 ? (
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

          {!authorFilter && !activeGenre && (
            <>
              <View style={wide && styles.authorPair}>
                {shelves.topAuthors.length > 0 && (<HomeSection title="Top authors" paired={wide}>
                  <AuthorShelf authors={shelves.topAuthors} onOpen={searchForAuthor} emptyIcon="trophy-outline" emptyText="Author rankings will appear here." />
                </HomeSection>)}
                {shelves.newAuthors.length > 0 && (<HomeSection title={demo ? "Featured authors" : "New authors"} paired={wide && shelves.topAuthors.length > 0}>
                  <AuthorShelf authors={shelves.newAuthors} onOpen={searchForAuthor} emptyIcon="people-outline" emptyText="New authors will appear when they publish." />
                </HomeSection>)}
              </View>

              {inProgress.length > 0 && (<HomeSection title="Continue reading" action={(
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
              </HomeSection>)}

              {unsavedHistory.length > 0 && (<HomeSection title="Reading history">
                <StoryShelf books={unsavedHistory} wide={wide} onOpen={setSelectedBookId} emptyIcon="time-outline" emptyText="Books you read without saving to your library will appear here." />
              </HomeSection>)}
              {shelves.topSelling.length > 0 && (<HomeSection title="Top-selling books">
                <StoryShelf books={shelves.topSelling} wide={wide} onOpen={setSelectedBookId} emptyIcon="trending-up-outline" emptyText="Sales rankings will appear here." />
              </HomeSection>)}
              {shelves.shortStories.length > 0 && (<HomeSection title="Explore short stories">
                <StoryShelf books={shelves.shortStories} wide={wide} onOpen={setSelectedBookId} emptyIcon="book-outline" emptyText="No short stories available yet." />
              </HomeSection>)}
              {shelves.premiumStories.length > 0 && (<HomeSection title="Premium exclusive content">
                <StoryShelf books={shelves.premiumStories} wide={wide} onOpen={setSelectedBookId} emptyIcon="diamond-outline" emptyText="No premium stories available yet." />
              </HomeSection>)}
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

// Set both public build variables only for an approved book placement.
const sponsor = process.env.EXPO_PUBLIC_SPONSOR_NAME?.trim();
const sponsorId = process.env.EXPO_PUBLIC_SPONSOR_BOOK_ID;

function FeaturedBanner({ books, blocked, wide, onOpen }: {
  books: Book[]; blocked: boolean; wide: boolean; onOpen: (id: string) => void;
}) {
  const styles = useStyles();
  const { setActiveMode } = useApp();
  const focused = useIsFocused();
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [index, setIndex] = useState(0);
  const progress = useRef(new Animated.Value(1)).current;
  const paid = sponsor && books.find(item => item.id.startsWith('public-') && item.id === sponsorId);
  const picks = books.filter(item => item !== paid).slice(-4).reverse();
  const count = picks.length + 1;
  const current = index % count;
  const book = current ? picks[current - 1] : paid || undefined;

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => listener.remove();
  }, []);

  useEffect(() => {
    if (!focused || paused || reduced || blocked || count < 2) return;
    const timer = setTimeout(() => setIndex((current + 1) % count), 8500);
    return () => clearTimeout(timer);
  }, [current, count, focused, paused, reduced, blocked]);

  useEffect(() => {
    if (reduced) return;
    progress.setValue(0);
    const transition = Animated.timing(progress, { toValue: 1, duration: 650, useNativeDriver: false });
    transition.start();
    return () => transition.stop();
  }, [current, progress, reduced]);

  const title = book?.title ?? 'Write with Wrivo';
  const label = current ? 'SPOTLIGHT' : paid ? 'SPONSORED · ' + sponsor : 'WRIVO FOR AUTHORS';
  const action = book ? 'Preview story' : 'Start writing';
  return (
    <View style={[styles.banner, wide && styles.wideBanner, !wide && { paddingBottom: 48 }]}>
      <Image accessible={false} source={require('./assets/night.jpg')} style={[styles.heroImage, !wide && { opacity: 0.65 }]} />
      <Pressable accessibilityRole="button" accessibilityLabel={label + ', ' + title + ', ' + action}
        style={{ flex: 1, justifyContent: 'center' }}
        onPress={() => book ? onOpen(book.id) : void setActiveMode('WRITER')}>
        <Animated.View style={[styles.bannerCopy, !reduced && {
          opacity: progress, transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }],
        }]}>
          <Text numberOfLines={2} style={styles.featuredLabel}>✦  {label}</Text>
          <Text numberOfLines={2} style={[styles.featuredTitle, wide && styles.wideFeaturedTitle]}>{title}</Text>
          <Text numberOfLines={1} style={styles.featuredAuthor}>{book ? book.author + '  ·  ' + book.category : 'Publish your first story.'}</Text>
          <View style={styles.preview}>
            <Text style={styles.previewText}>{action}</Text>
            <Ionicons name="arrow-forward" size={16} color="#221941" />
          </View>
        </Animated.View>
      </Pressable>
      {count > 1 && <View style={styles.controls}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous slide" style={styles.control}
          onPress={() => setIndex((current + count - 1) % count)}>
          <Ionicons name="chevron-back" size={19} color="white" />
        </Pressable>
        {!reduced && <Pressable accessibilityRole="button" accessibilityLabel={paused ? 'Resume slideshow' : 'Pause slideshow'}
          style={styles.control} onPress={() => setPaused(!paused)}>
          <Ionicons name={paused ? 'play' : 'pause'} size={16} color="white" />
        </Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel="Next slide" style={styles.control}
          onPress={() => setIndex((current + 1) % count)}>
          <Ionicons name="chevron-forward" size={19} color="white" />
        </Pressable>
      </View>}
    </View>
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
  if (artwork[book.id]) return <Image accessible={false} source={artwork[book.id]} style={{ width: '100%', height: '100%' }} />;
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
  content: { width: '100%', maxWidth: 1200, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 4 },
  banner: {
    minHeight: 235, flexDirection: 'row', alignItems: 'stretch', borderRadius: 20,
    overflow: 'hidden', backgroundColor: '#1A1636', marginTop: 12,
  },
  wideBanner: { minHeight: 285 },
  bannerCopy: { width: '90%', justifyContent: 'center', paddingLeft: '6%', paddingVertical: 18, zIndex: 1 },
  heroImage: { position: 'absolute', right: 0, top: 0, width: '70%', height: '100%', resizeMode: 'stretch' },
  featuredLabel: { ...typography.caption, fontSize: 11, letterSpacing: 2, color: '#D9CBFF', marginBottom: 8 },
  featuredTitle: { fontFamily: displayFont, fontSize: 29, lineHeight: 34, color: '#FFFFFF' },
  wideFeaturedTitle: { fontSize: 50, lineHeight: 60 },
  featuredAuthor: { ...typography.caption, color: '#E5DFF8', marginTop: 8 },
  preview: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 10, marginTop: 20, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 11, backgroundColor: '#E1D6FF' },
  previewText: { ...typography.caption, color: '#221941' },
  section: { marginTop: spacing.lg, gap: 10 },
  authorPair: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg },
  pairedSection: { flex: 1, minWidth: 0 },
  sectionHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: spacing.sm },
  sectionTitle: { fontFamily: "Manrope_700Bold", fontSize: 21, lineHeight: 30, color: palette.forest, letterSpacing: -0.35, flexShrink: 1 },
  storyCount: { ...typography.caption, color: palette.muted },
  genreTabs: { gap: spacing.sm, paddingRight: spacing.sm },
  genreTab: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 22, backgroundColor: palette.sage },
  selectedGenre: { backgroundColor: palette.greenFill },
  genreLabel: { ...typography.caption, color: palette.green },
  selectedGenreLabel: { fontFamily: 'Manrope_700Bold', color: '#FFFFFF' },
  shelf: { gap: 16, paddingBottom: spacing.sm },
  tile: { width: 130, gap: 3 },
  wideTile: { width: 170 },
  coverArea: { aspectRatio: 0.69, width: '100%', marginBottom: 6, borderRadius: 12, overflow: 'hidden' },
  cover: { width: '100%', aspectRatio: 0.69, padding: 7, justifyContent: 'center' },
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
  controls: { flexDirection: 'row', position: 'absolute', right: 8, bottom: 8, backgroundColor: '#171333BC', borderRadius: 24 },
  control: { width: 42, height: 42, justifyContent: 'center', alignItems: 'center' },
}));
