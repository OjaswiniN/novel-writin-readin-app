import type { AppMode, Book, UserPreferences } from '../../shared/types/domain';

const books: Book[] = [
  { id: '1', title: 'The Quiet Atlas', author: 'Mira Sen', description: 'A lyrical journey through memory, place, and belonging.', category: 'Literary fiction', progress: 42 },
  { id: '2', title: 'Small Weather', author: 'Jon Bell', description: 'Essays about paying attention to ordinary days.', category: 'Essays' },
  { id: '3', title: 'The Last Orchard', author: 'Amara Cole', description: 'A family story rooted in a changing landscape.', category: 'Contemporary' },
];

let preferences: UserPreferences = { activeMode: 'READER' };

export const mockRepository = {
  async getPreferences(): Promise<UserPreferences> { return preferences; },
  async setActiveMode(activeMode: AppMode): Promise<UserPreferences> { preferences = { ...preferences, activeMode }; return preferences; },
  async getBooks(): Promise<Book[]> { return books; },
  async getLibrary(): Promise<Book[]> { return books.filter((book) => book.progress !== undefined); },
};

export const categories = ['For you', 'Romance', 'Comedy', 'Fantasy', 'Mystery', 'Poetry', 'Thriller'];
