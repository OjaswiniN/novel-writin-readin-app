import type { AppMode, Book, UserPreferences } from '../../shared/types/domain';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BOOKS_KEY = '@wrivo/books';
let books: Book[] = [];

let preferences: UserPreferences = { activeMode: 'READER' };

export const mockRepository = {
  async getPreferences(): Promise<UserPreferences> { return preferences; },
  async setActiveMode(activeMode: AppMode): Promise<UserPreferences> { preferences = { ...preferences, activeMode }; return preferences; },
  async getBooks(): Promise<Book[]> { const stored = await AsyncStorage.getItem(BOOKS_KEY); if (stored) books = JSON.parse(stored) as Book[]; return books; },
  async saveBook(book: Book): Promise<Book> { const savedBook = { ...book, saved: true, tags: book.tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean) }; books = [...books.filter((item) => item.id !== book.id), savedBook]; await AsyncStorage.setItem(BOOKS_KEY, JSON.stringify(books)); return savedBook; },
  async getLibrary(): Promise<Book[]> { return books.filter((book) => book.saved || book.progress !== undefined); },
};

export const categories = ['For you', 'Romance', 'Comedy', 'Fantasy', 'Mystery', 'Poetry', 'Thriller'];
