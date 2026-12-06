export type AppMode = 'READER' | 'WRITER';

export type Book = {
  id: string;
  title: string;
  author: string;
  description: string;
  category: string;
  progress?: number;
};

export type UserPreferences = {
  activeMode: AppMode;
};
