import { isDraftBook, type AppMode, type Book, type LibraryBookAction, type UserPreferences } from '../../shared/types/domain';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BOOKS_KEY = '@wrivo/books';
let books: Book[] = [];
let bookWrites = Promise.resolve();

let preferences: UserPreferences = { activeMode: 'READER' };

function queueBookWrite<T>(operation: () => Promise<T>): Promise<T> {
  const write = bookWrites.then(operation);
  bookWrites = write.then(() => undefined, () => undefined);
  return write;
}

async function persistBooks(catalog: Book[]) {
  await AsyncStorage.setItem(BOOKS_KEY, JSON.stringify(catalog));
  books = catalog;
}

export const mockRepository = {
  async getPreferences(): Promise<UserPreferences> { return preferences; },
  async setActiveMode(activeMode: AppMode): Promise<UserPreferences> { preferences = { ...preferences, activeMode }; return preferences; },
  async getBooks(): Promise<Book[]> { const stored = await AsyncStorage.getItem(BOOKS_KEY); if (stored) books = JSON.parse(stored) as Book[]; return books; },
  saveBook(book: Book): Promise<Book> {
    return queueBookWrite(async () => {
      const previous = books.find((item) => item.id === book.id);
      const libraryState = previous ?? book;
      const saved = libraryState.saved ?? true;
      const now = Date.now();
      const savedBook = {
        ...book,
        saved,
        savedAt: saved ? (libraryState.savedAt ?? (previous?.saved ? undefined : now)) : undefined,
        archivedAt: saved ? libraryState.archivedAt : undefined,
        updatedAt: now,
        tags: book.tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean),
      };
      await persistBooks([...books.filter((item) => item.id !== book.id), savedBook]);
      return savedBook;
    });
  },
  changeLibraryBook(bookId: string, action: LibraryBookAction): Promise<Book> {
    return queueBookWrite(async () => {
      const book = books.find((item) => item.id === bookId);
      if (!book || !book.saved || isDraftBook(book)) throw new Error('This book is no longer in your library.');

      const updatedBook: Book = action === 'remove'
        ? { ...book, saved: false, savedAt: undefined, archivedAt: undefined }
        : { ...book, archivedAt: action === 'archive' ? book.archivedAt ?? Date.now() : undefined };
      await persistBooks(books.map((item) => item.id === bookId ? updatedBook : item));
      return updatedBook;
    });
  },
  getLibrary(catalog: Book[]): Book[] {
    return catalog.filter((book) => book.saved && !isDraftBook(book));
  },
};

export const categories = ['For you', 'Romance', 'Comedy', 'Fantasy', 'Mystery', 'Poetry', 'Thriller'];
