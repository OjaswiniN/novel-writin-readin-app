import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeProfileLink, type AppMode, type Book, type LibraryBookAction, type ReaderProfile } from '../shared/types/domain';
import { mockRepository } from '../data/mock/mockRepository';
import { defaultReaderSettings, loadReaderSettings, persistReaderSettings, type ReaderSettings } from '../data/readerSettings';

type AppContextValue = {
  activeMode: AppMode;
  setActiveMode: (mode: AppMode) => Promise<void>;
  readerProfile: ReaderProfile;
  saveReaderProfile: (profile: ReaderProfile) => Promise<void>;
  readerSettings: ReaderSettings;
  updateReaderSettings: (changes: Partial<ReaderSettings>) => Promise<void>;
  books: Book[];
  catalog: Book[];
  library: Book[];
  loading: boolean;
  saveBook: (book: Book) => Promise<void>;
  changeLibraryBook: (bookId: string, action: LibraryBookAction) => Promise<void>;
};
const AppContext = createContext<AppContextValue | undefined>(undefined);
const ACTIVE_MODE_KEY = '@wrivo/active-mode';
const READER_NAME_KEY = '@wrivo/reader-name';
const READER_PROFILE_KEY = '@wrivo/reader-profile';
const emptyReaderProfile: ReaderProfile = {
  name: '', username: '', bio: '', gender: '', location: '', links: [], photoUrl: '', coverUrl: '', publicLibraryBookIds: [],
};

function normalizeProfileLinks(links: unknown) {
  if (!Array.isArray(links)) return [];
  const validLinks = links.flatMap((value: unknown) => {
    const link = typeof value === 'string' ? normalizeProfileLink(value) : null;
    return link ? [link] : [];
  });
  return [...new Set(validLinks)];
}

async function loadReaderProfile(): Promise<ReaderProfile> {
  const [storedProfile, storedName] = await Promise.all([
    AsyncStorage.getItem(READER_PROFILE_KEY).catch(() => null),
    AsyncStorage.getItem(READER_NAME_KEY).catch(() => null),
  ]);
  if (storedProfile) {
    try {
      const profile = JSON.parse(storedProfile) as Partial<ReaderProfile> | null;
      return {
        name: typeof profile?.name === 'string' ? profile.name : storedName ?? '',
        username: typeof profile?.username === 'string' ? profile.username : '',
        bio: typeof profile?.bio === 'string' ? profile.bio : '',
        gender: typeof profile?.gender === 'string' ? profile.gender : '',
        location: typeof profile?.location === 'string' ? profile.location : '',
        links: normalizeProfileLinks(profile?.links),
        photoUrl: typeof profile?.photoUrl === 'string' ? profile.photoUrl : '',
        coverUrl: typeof profile?.coverUrl === 'string' ? profile.coverUrl : '',
        publicLibraryBookIds: Array.isArray(profile?.publicLibraryBookIds)
          ? [...new Set(profile.publicLibraryBookIds.filter((id) => typeof id === 'string'))]
          : [],
      };
    } catch {
      // Recover the saved name if the profile record is unreadable.
    }
  }
  return { ...emptyReaderProfile, name: storedName ?? '' };
}

export function AppProvider({ children }: PropsWithChildren) {
  const [activeMode, setMode] = useState<AppMode>('READER');
  const [readerProfile, setProfile] = useState<ReaderProfile>(emptyReaderProfile);
  const [readerSettings, setReaderSettings] = useState(defaultReaderSettings);
  const currentSettings = useRef(defaultReaderSettings);
  const settingsWrites = useRef(Promise.resolve());
  const [books, setBooks] = useState<Book[]>([]);
  // Public discovery never grants ownership in the local writer workspace.
  const [remote, setRemote] = useState<Book[]>([]);
  const catalog = useMemo(() => {
    const ids = new Set(books.map(book => book.id));
    return [...remote.filter(book => !ids.has(book.id)), ...books];
  }, [remote, books]);

  useEffect(() => {
    const origin = process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === 'web' ? '' : null);
    if (origin === null) return;
    const controller = new AbortController();
    fetch(origin + '/api/stories', { signal: controller.signal })
      .then(response => response.ok ? response.json() : [])
      .then(data => {
        if (Array.isArray(data) && !controller.signal.aborted) setRemote(data);
      })
      .catch(() => { /* Offline and static builds use the local catalog. */ });
    return () => controller.abort();
  }, []);

  const library = useMemo(() => mockRepository.getLibrary(books), [books]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void Promise.all([
      mockRepository.getPreferences(),
      mockRepository.getBooks(),
      loadReaderProfile(),
      loadReaderSettings(),
    ]).then(([, nextBooks, profile, settings]) => {
      setMode('READER');
      setBooks(nextBooks);
      setProfile(profile);
      currentSettings.current = settings;
      setReaderSettings(settings);
    }).finally(() => setLoading(false));
  }, []);

  const updateReaderSettings = useCallback((changes: Partial<ReaderSettings>) => {
    const write = settingsWrites.current.then(async () => {
      const settings = { ...currentSettings.current, ...changes };
      await persistReaderSettings(settings);
      currentSettings.current = settings;
      setReaderSettings(settings);
    });
    settingsWrites.current = write.catch(() => {});
    return write;
  }, []);

  const value = useMemo(() => ({
    activeMode,
    readerProfile,
    readerSettings,
    updateReaderSettings,
    books,
    catalog,
    library,
    loading,
    setActiveMode: async (mode: AppMode) => {
      await Promise.all([mockRepository.setActiveMode(mode), AsyncStorage.setItem(ACTIVE_MODE_KEY, mode)]);
      setMode(mode);
    },
    saveReaderProfile: async ({ name, username, bio, gender, location, links, photoUrl, coverUrl, publicLibraryBookIds }: ReaderProfile) => {
      const profile = {
        name: name.trim(), username: username.trim(), bio: bio.trim(),
        gender: gender.trim(), location: location.trim(), links: normalizeProfileLinks(links),
        photoUrl: photoUrl.trim(), coverUrl: coverUrl.trim(),
        publicLibraryBookIds: [...new Set(publicLibraryBookIds)],
      };
      await AsyncStorage.setItem(READER_PROFILE_KEY, JSON.stringify(profile));
      setProfile(profile);
    },
    saveBook: async (book: Book) => {
      const savedBook = await mockRepository.saveBook(book);
      setBooks((current) => [...current.filter((item) => item.id !== savedBook.id), savedBook]);
    },
    changeLibraryBook: async (bookId: string, action: LibraryBookAction) => {
      const updatedBook = await mockRepository.changeLibraryBook(bookId, action);
      setBooks((current) => current.map((book) => book.id === bookId ? updatedBook : book));
    },
  }), [activeMode, readerProfile, readerSettings, updateReaderSettings, books, catalog, library, loading]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() { const context = useContext(AppContext); if (!context) throw new Error('useApp must be used inside AppProvider'); return context; }
