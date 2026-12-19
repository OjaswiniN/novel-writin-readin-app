import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { javaMode, javaRequest, fetchProfile } from '../data/javaCloud';
import { useCloud } from '../data/cloud';
import { samples } from '../features/reader/samples';
import { isDraftBook } from '../shared/types/domain';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  normalizeProfileLink,
  type AppMode,
  type Book,
  type LibraryBookAction,
  type ReaderProfile,
} from '../shared/types/domain';
import { mockRepository } from '../data/mock/mockRepository';
import {
  defaultReaderSettings,
  loadReaderSettings,
  persistReaderSettings,
  type ReaderSettings,
} from '../data/readerSettings';

type AppContextValue = {
  cloud: ReturnType<typeof useCloud>;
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
  name: '',
  username: '',
  bio: '',
  gender: '',
  location: '',
  links: [],
  photoUrl: '',
  coverUrl: '',
  publicLibraryBookIds: [],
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
        name: typeof profile?.name === 'string' ? profile.name : (storedName ?? ''),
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
  const cloud = useCloud();
  const accountId = cloud.session?.id;
  const profileRole=activeMode==='WRITER'?'writer':'reader';
  const profileId=accountId && (javaMode?accountId+'/'+profileRole:accountId);
  const [accountProfile, setAccountProfile] = useState<{ id: string; profile: ReaderProfile }>();
  useEffect(() => {
    if (!profileId || !cloud.session) return;
    let active=true;
    const token=cloud.session.token;
    async function load(){
      const stored=await AsyncStorage.getItem(READER_PROFILE_KEY+'/'+profileId).catch(()=>null);
      const local=stored?JSON.parse(stored) as ReaderProfile:emptyReaderProfile;
      if(javaMode){
        const remote=await fetchProfile(profileRole,token);
        if(active)setAccountProfile({id:profileId!,profile:remote?{...local,name:remote.displayName,username:remote.handle,bio:remote.bio}:{...emptyReaderProfile,name:cloud.session?.name??''}});
      }else if(active&&stored)setAccountProfile({id:profileId!,profile:local});
    }
    void load().catch(()=>{});
    return()=>{active=false};
  },[profileId,profileRole,cloud.session?.token]);
  const { catalog, library } = useMemo(() => {
    const personal = javaMode || cloud.session ? [] : books.filter((b) => !isDraftBook(b));
    const published = [...personal, ...cloud.remote];
    const source = javaMode ? published : published.length ? published : samples;
    const merge = (book: Book) => ({ ...book, ...cloud.shelf[book.id] });
    const available = javaMode ? published : published.length ? [...published, ...samples] : samples;
    return {
      catalog: source.map(merge),
      library: cloud.session ? available.map(merge).filter((b) => b.saved) : [],
    };
  }, [books, cloud.session, cloud.remote, cloud.shelf]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void Promise.all([
      mockRepository.getPreferences(),
      mockRepository.getBooks(),
      loadReaderProfile(),
      loadReaderSettings(),
    ])
      .then(([, nextBooks, profile, settings]) => {
        setMode(typeof window !== 'undefined' && window.location?.search === '?mode=write' ? 'WRITER' : 'READER');
        setBooks(nextBooks);
        setProfile(profile);
        currentSettings.current = settings;
        setReaderSettings(settings);
      })
      .finally(() => setLoading(false));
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

  const value = useMemo(
    () => ({
      cloud,
      activeMode,
      readerProfile: accountId
        ? accountProfile && accountProfile.id === profileId
          ? accountProfile.profile
          : { ...emptyReaderProfile, name: cloud.session?.name ?? '' }
        : readerProfile,
      readerSettings,
      updateReaderSettings,
      books: books.filter((b) => !b.deviceOwner || b.deviceOwner === accountId),
      catalog,
      library,
      loading,
      setActiveMode: async (mode: AppMode) => {
        await Promise.all([mockRepository.setActiveMode(mode), AsyncStorage.setItem(ACTIVE_MODE_KEY, mode)]);
        setMode(mode);
      },
      saveReaderProfile: async ({
        name,
        username,
        bio,
        gender,
        location,
        links,
        photoUrl,
        coverUrl,
        publicLibraryBookIds,
      }: ReaderProfile) => {
        const profile = {
          name: name.trim(),
          username: username.trim(),
          bio: bio.trim(),
          gender: gender.trim(),
          location: location.trim(),
          links: normalizeProfileLinks(links),
          photoUrl: photoUrl.trim(),
          coverUrl: coverUrl.trim(),
          publicLibraryBookIds: [...new Set(publicLibraryBookIds)],
        };
        if (accountId && profileId) {
          if(javaMode && cloud.session){
            await javaRequest('/profiles/'+profileRole,cloud.session.token,'PUT',{handle:profile.username,displayName:profile.name,bio:profile.bio});
          }
          await AsyncStorage.setItem(READER_PROFILE_KEY + '/' + profileId, JSON.stringify(profile));
          setAccountProfile({ id: profileId, profile });
          return;
        }
        await AsyncStorage.setItem(READER_PROFILE_KEY, JSON.stringify(profile));
        setProfile(profile);
      },
      saveBook: async (book: Book) => {
        const savedBook = await mockRepository.saveBook(book);
        setBooks((current) => [...current.filter((item) => item.id !== savedBook.id), savedBook]);
      },
      changeLibraryBook: async (bookId: string, action: LibraryBookAction) => {
        const book = library.find((b) => b.id === bookId);
        if (!book) throw Error('Story unavailable');
        await cloud.record(book, {
          saved: action !== 'remove',
          archivedAt: action === 'archive' ? Date.now() : undefined,
        });
      },
    }),
    [
      accountProfile,
      accountId,
      profileId,
      profileRole,
      cloud,
      activeMode,
      readerProfile,
      readerSettings,
      updateReaderSettings,
      books,
      catalog,
      library,
      loading,
    ],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider');
  return context;
}
