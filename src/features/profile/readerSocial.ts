import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeProfileLink, type ReaderProfile } from '../../shared/types/domain';

export const currentReaderId = '@me';
const storageKey = '@wrivo/reader-social';

export type PublicReader = Pick<ReaderProfile, 'name' | 'username' | 'bio' | 'links' | 'photoUrl' | 'coverUrl'> & { id: string };
type Follow = { followerId: string; followingId: string };
export type SocialAction = 'follow' | 'unfollow' | 'mute' | 'unmute' | 'block' | 'unblock';
export type ReaderSocial = {
  readers: PublicReader[];
  follows: Follow[];
  muted: string[];
  blocked: string[];
};

export const emptyReaderSocial: ReaderSocial = { readers: [], follows: [], muted: [], blocked: [] };
let socialWrites = Promise.resolve();

export async function loadReaderSocial(): Promise<ReaderSocial> {
  const stored = await AsyncStorage.getItem(storageKey);
  if (!stored) return emptyReaderSocial;

  const social = JSON.parse(stored) as Partial<ReaderSocial> | null;
  if (!social) return emptyReaderSocial;
  const readers = (social.readers ?? []).filter((reader) => reader && typeof reader.id === 'string' && reader.id !== currentReaderId)
    .map((reader) => ({
      id: reader.id,
      name: typeof reader.name === 'string' ? reader.name : '',
      username: typeof reader.username === 'string' ? reader.username : '',
      bio: typeof reader.bio === 'string' ? reader.bio : '',
      photoUrl: typeof reader.photoUrl === 'string' ? reader.photoUrl : '',
      coverUrl: typeof reader.coverUrl === 'string' ? reader.coverUrl : '',
      links: [...new Set((reader.links ?? []).flatMap((value) => {
        const link = typeof value === 'string' ? normalizeProfileLink(value) : null;
        return link ? [link] : [];
      }))],
    }));
  const readerIds = new Set([currentReaderId, ...readers.map(({ id }) => id)]);

  return {
    readers,
    follows: (social.follows ?? []).filter((edge) => edge && edge.followerId !== edge.followingId
      && readerIds.has(edge.followerId) && readerIds.has(edge.followingId)),
    muted: (social.muted ?? []).filter((id) => readerIds.has(id) && id !== currentReaderId),
    blocked: (social.blocked ?? []).filter((id) => readerIds.has(id) && id !== currentReaderId),
  };
}

export function getReaderConnections(social: ReaderSocial, readerId: string, currentReader: PublicReader) {
  const readers = new Map([currentReader, ...social.readers].map((reader) => [reader.id, reader]));
  const blocked = new Set(social.blocked);
  const followers = new Set<string>();
  const following = new Set<string>();

  for (const follow of social.follows) {
    if (blocked.has(follow.followerId) || blocked.has(follow.followingId)) continue;
    if (follow.followingId === readerId) followers.add(follow.followerId);
    if (follow.followerId === readerId) following.add(follow.followingId);
  }

  const resolveReaders = (ids: Set<string>) => [...ids].flatMap((id) => {
    const reader = readers.get(id);
    return reader ? [reader] : [];
  });
  return { followers: resolveReaders(followers), following: resolveReaders(following) };
}

export function changeReaderRelationship(id: string, action: SocialAction): Promise<ReaderSocial> {
  const write = socialWrites.then(async () => {
    const social = await loadReaderSocial();
    if (!social.readers.some((reader) => reader.id === id)) throw new Error('Reader unavailable.');

    const followsReader = ({ followerId, followingId }: Follow) => followerId === currentReaderId && followingId === id;
    switch (action) {
      case 'follow':
        if (!social.blocked.includes(id) && !social.follows.some(followsReader)) {
          social.follows = [...social.follows, { followerId: currentReaderId, followingId: id }];
        }
        break;
      case 'unfollow':
        social.follows = social.follows.filter((follow) => !followsReader(follow));
        break;
      case 'mute':
        social.muted = [...new Set([...social.muted, id])];
        break;
      case 'unmute':
        social.muted = social.muted.filter((readerId) => readerId !== id);
        break;
      case 'block':
        social.blocked = [...new Set([...social.blocked, id])];
        social.follows = social.follows.filter((follow) => !followsReader(follow)
          && !(follow.followerId === id && follow.followingId === currentReaderId));
        break;
      case 'unblock':
        social.blocked = social.blocked.filter((readerId) => readerId !== id);
        break;
    }

    await AsyncStorage.setItem(storageKey, JSON.stringify(social));
    return social;
  });
  socialWrites = write.then(() => undefined, () => undefined);
  return write;
}
