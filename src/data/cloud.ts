import { javaMode, useJavaCloud } from './javaCloud';
import { Platform } from 'react-native';
import { useState, useRef, useEffect, useCallback } from 'react';

import type { Book } from '../shared/types/domain';
export type Work = Book & {
  version: number;
  published: number | null;
  language: string;
  chapters: NonNullable<Book['chapters']>;
};
type Shelf = Record<string, Partial<Book>>;
type Session = { id: string; name: string; token: string };
const base = process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === 'web' ? '' : null);
export async function call<T>(path: string, input: unknown, token?: string): Promise<T> {
  if (javaMode) throw Error('This legacy action is not connected to Java yet.');
  if (base === null) throw Error('Configure EXPO_PUBLIC_API_URL to connect this device.');
  const res = await fetch(base + '/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || 'Request failed');
  return data;
}
function useLegacyCloud() {
  const [session, setSession] = useState<Session>();
  const [shelf, setShelf] = useState<Shelf>({});
  const [remote, setRemote] = useState<Book[]>([]);
  const [offline, setOffline] = useState(false);
  const current = useRef<Session | undefined>(undefined);
  const request = useRef(0);
  const refresh = useCallback(async () => {
    if (javaMode || base === null) return;
    const id = ++request.current;
    try {
      const res = await fetch(base + '/api/stories');
      const data = await res.json();
      if (!res.ok || !Array.isArray(data)) throw Error();
      if (request.current === id) {
        setRemote(data);
        setOffline(false);
      }
    } catch {
      if (request.current === id) setOffline(true);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  async function login(name: string, password: string, register: boolean, credential?: string, reactivate = false) {
    if (reactivate) throw Error('Reactivation is only available with the Java backend.');
    const auth = await call<Session>(
      credential ? 'google' : register ? 'register' : 'login',
      credential
        ? { credential }
        : {
            name: name.trim().toLowerCase(),
            password,
          },
    );
    const data = await call<Shelf>('shelf', {}, auth.token);
    current.current = auth;
    setSession(auth);
    setShelf(data);
    void refresh();
  }
  async function logout() {
    const token = session?.token;
    current.current = undefined;
    setSession(undefined);
    setShelf({});
    if (token) await call('logout', {}, token).catch(() => {});
  }
  async function record(book: Book, changes: Partial<Book>) {
    const state = { ...shelf[book.id], ...changes };
    if (session && /^(story|public|sample)-/.test(book.id)) {
      const data = await call<Shelf>('shelf', { id: book.id, state }, session.token);
      if (current.current === session) setShelf(data);
    } else throw Error('Sign in to save a catalog story.');
  }
  return { session, login, logout, refresh, remote, shelf, record, offline };
}

export function useCloud() {
  const legacy=useLegacyCloud();
  const java=useJavaCloud();
  return javaMode ? java : legacy;
}
