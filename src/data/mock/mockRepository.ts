import type { AppMode, Book, UserPreferences } from '../../shared/types/domain';

const books: Book[] = [];

let preferences: UserPreferences = { activeMode: 'READER' };

export const mockRepository = {
  async getPreferences(): Promise<UserPreferences> { return preferences; },
  async setActiveMode(activeMode: AppMode): Promise<UserPreferences> { preferences = { ...preferences, activeMode }; return preferences; },
  async getBooks(): Promise<Book[]> { return books; },
  async getLibrary(): Promise<Book[]> { return books.filter((book) => book.progress !== undefined); },
};

export const categories = ['For you', 'Romance', 'Comedy', 'Fantasy', 'Mystery', 'Poetry', 'Thriller'];
