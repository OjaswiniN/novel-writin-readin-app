import { samples } from './samples';
import { isDraftBook, type Book } from '../../shared/types/domain';

export const readerGenres = ['Romance', 'Comedy', 'Crime', 'Mystery', 'Thriller', 'Poetry'] as const;

export function getReaderGenres(published: Book[]) {
  const genres = new Map<string, string>(readerGenres.map((genre) => [genre.toLowerCase(), genre]));
  for (const book of published) {
    const category = book.category.trim();
    if (category && !genres.has(category.toLowerCase())) genres.set(category.toLowerCase(), category);
  }
  return [...genres.values()];
}

export function getPublishedBooks(books: Book[]) {
  return books.filter((book) => !isDraftBook(book));
}

export function discoveryBooks(books: Book[], allowSamples=true) {
  const published = getPublishedBooks(books);
  return published.length || !allowSamples ? published : samples;
}

export function searchStories(published: Book[], query: string) {
  const search = query.trim().toLowerCase();
  if (!search) return published;

  const terms = search.split(/\s+/);
  return published.filter((book) => {
    const searchable = [book.title, book.author, book.category, book.language, ...book.tags].join(' ').toLowerCase();
    return terms.every((term) => searchable.includes(term));
  });
}

export function prioritizeStories(books: Book[], { preferredLanguages, preferredGenres }: {
  preferredLanguages: string[];
  preferredGenres: string[];
}) {
  if (!preferredLanguages.length && !preferredGenres.length) return books;
  const languages = new Set(preferredLanguages.map((language) => language.trim().toLowerCase()));
  const genres = new Set(preferredGenres.map((genre) => genre.trim().toLowerCase()));
  const exactMatches: Book[] = [];
  const partialMatches: Book[] = [];
  const otherBooks: Book[] = [];

  for (const book of books) {
    const languageMatch = languages.has(book.language?.trim().toLowerCase() ?? '');
    const genreMatch = genres.has(book.category.trim().toLowerCase());
    if (languageMatch && genreMatch) exactMatches.push(book);
    else if (languageMatch || genreMatch) partialMatches.push(book);
    else otherBooks.push(book);
  }
  return [...exactMatches, ...partialMatches, ...otherBooks];
}

export function getPopularTags(published: Book[]) {
  const counts = new Map<string, number>();

  for (const book of published) {
    const tags = new Set(book.tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean));
    for (const tag of tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }

  return [...counts.entries()]
    .sort(([firstTag, firstCount], [secondTag, secondCount]) => secondCount - firstCount || firstTag.localeCompare(secondTag))
    .map(([tag]) => tag);
}
