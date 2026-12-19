export type AppMode = 'READER' | 'WRITER';

export type Mark = { start: number; end: number; attributes: Record<string, unknown> };
export type ServerProgress = {bookId:string;chapterId:string;chapterRevision:number;position:number;version:number;updatedAt:string};
export type Chapter = {
  id?: string;
  revision?: number;
  title: string;
  body: string;
  font?: 'Serif' | 'Playfair' | 'Manrope' | 'Mono';
  size?: number;
  spacing?: number;
  marks?: Mark[];
};
export type Book = {
  serverProgress?: ServerProgress;
  planning?: Record<string, string>;
  deviceOwner?: string;
  chapters?: Chapter[];
  position?: number;
  id: string;
  title: string;
  author: string;
  description: string;
  category: string;
  language?: string;
  tags: string[];
  saved?: boolean;
  savedAt?: number;
  archivedAt?: number;
  updatedAt?: number;
  progress?: number;
  lastReadAt?: number;
  salesCount?: number;
  format?: 'book' | 'short-story';
  premium?: boolean;
};

export type LibraryBookAction = 'archive' | 'restore' | 'remove';

export function isDraftBook(book: Book) {
  return book.id.startsWith('draft-');
}

export type UserPreferences = {
  activeMode: AppMode;
};

export type ReaderProfile = {
  name: string;
  username: string;
  bio: string;
  gender: string;
  location: string;
  links: string[];
  photoUrl: string;
  coverUrl: string;
  publicLibraryBookIds: string[];
};

export function normalizeProfileLink(value: string) {
  try {
    const url = new URL(value.trim());
    if (
      !url.hostname ||
      (url.protocol !== 'http:' && url.protocol !== 'https:') ||
      url.username ||
      url.password
    ) {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}
