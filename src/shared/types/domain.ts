export type AppMode = 'READER' | 'WRITER';

export type Book = {
  id: string;
  title: string;
  author: string;
  description: string;
  category: string;
  tags: string[];
  saved?: boolean;
  progress?: number;
};

export type UserPreferences = {
  activeMode: AppMode;
};
