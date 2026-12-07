import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ThemeMode } from '../shared/design/theme';

export type ReaderSettings = {
  theme: ThemeMode;
  inAppNotifications: boolean;
  preferredLanguages: string[];
  preferredGenres: string[];
};

const settingsKey = '@wrivo/reader-settings';
export const defaultReaderSettings: ReaderSettings = {
  theme: 'light', inAppNotifications: true, preferredLanguages: [], preferredGenres: [],
};

function readOptions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.flatMap((item: unknown) => typeof item === 'string' && item.trim() ? [item.trim()] : []))];
}

export async function loadReaderSettings(): Promise<ReaderSettings> {
  try {
    const stored = await AsyncStorage.getItem(settingsKey);
    if (!stored) return defaultReaderSettings;
    const settings = JSON.parse(stored) as Partial<ReaderSettings> | null;
    return {
      theme: settings?.theme === 'dark' ? 'dark' : 'light',
      inAppNotifications: settings?.inAppNotifications !== false,
      preferredLanguages: readOptions(settings?.preferredLanguages),
      preferredGenres: readOptions(settings?.preferredGenres),
    };
  } catch {
    return defaultReaderSettings;
  }
}

export function persistReaderSettings(settings: ReaderSettings) {
  return AsyncStorage.setItem(settingsKey, JSON.stringify(settings));
}
