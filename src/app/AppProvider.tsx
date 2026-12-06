import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppMode, Book } from '../shared/types/domain';
import { mockRepository } from '../data/mock/mockRepository';

type AppContextValue = { activeMode: AppMode; setActiveMode: (mode: AppMode) => Promise<void>; books: Book[]; library: Book[]; loading: boolean };
const AppContext = createContext<AppContextValue | undefined>(undefined);
const ACTIVE_MODE_KEY = '@wrivo/active-mode';

export function AppProvider({ children }: PropsWithChildren) {
  const [activeMode, setMode] = useState<AppMode>('READER');
  const [books, setBooks] = useState<Book[]>([]);
  const [library, setLibrary] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { void Promise.all([mockRepository.getPreferences(), mockRepository.getBooks(), mockRepository.getLibrary(), AsyncStorage.getItem(ACTIVE_MODE_KEY)]).then(([prefs, nextBooks, nextLibrary, storedMode]) => { const mode = storedMode === 'READER' || storedMode === 'WRITER' ? storedMode : prefs.activeMode; setMode(mode); setBooks(nextBooks); setLibrary(nextLibrary); }).finally(() => setLoading(false)); }, []);
  const value = useMemo(() => ({ activeMode, books, library, loading, setActiveMode: async (mode: AppMode) => { await Promise.all([mockRepository.setActiveMode(mode), AsyncStorage.setItem(ACTIVE_MODE_KEY, mode)]); setMode(mode); } }), [activeMode, books, library, loading]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() { const context = useContext(AppContext); if (!context) throw new Error('useApp must be used inside AppProvider'); return context; }
