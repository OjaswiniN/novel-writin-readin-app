import type { Book } from '../../shared/types/domain';

export const librarySortOptions = {
  lastRead: { field: 'lastReadAt', label: 'Last read', icon: 'time-outline' },
  recentlyAdded: { field: 'savedAt', label: 'Recently added', icon: 'bookmark-outline' },
  recentlyUpdated: { field: 'updatedAt', label: 'Recently updated', icon: 'refresh-outline' },
} as const;

export type LibrarySort = (typeof librarySortOptions)[keyof typeof librarySortOptions];

export function sortLibraryBooks(books: Book[], field: LibrarySort['field']) {
  const ordered = [...books];
  // Before saved dates were recorded, the library stored additions in insertion order.
  if (field === 'savedAt') ordered.reverse();
  return ordered.sort((first, second) => (second[field] ?? 0) - (first[field] ?? 0));
}
