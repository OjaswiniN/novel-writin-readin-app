import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { useApp } from '../../app/AppProvider';
import { DirectMessagesDialog } from '../reader/DirectMessagesDialog';
import { ReaderDialog } from '../reader/ReaderDialog';
import { StoryDetails } from '../reader/ReaderStoryPreview';
import { getPublishedBooks } from '../reader/readerCatalog';
import { ProfilePage } from './ProfilePage';
import { ProfileSettingsPage, type SettingsView } from './ProfileSettingsPage';
import { PublicLibraryDialog } from './PublicLibraryDialog';
import { ReaderConnectionsDialog, ReaderList, type ConnectionList } from './ReaderConnectionsDialog';
import { ReaderOptionsDialog } from './ReaderOptionsDialog';
import { ReaderProfileEditor } from './ReaderProfileEditor';
import {
  changeReaderRelationship, currentReaderId, emptyReaderSocial, getReaderConnections, loadReaderSocial, type SocialAction,
} from './readerSocial';

type ProfileView = 'owner' | 'visitor' | SettingsView;
type ProfilePanel = 'editProfile' | 'editBio' | 'publicLibrary' | 'options' | 'restrictions' | 'messages' | ConnectionList;

export function ProfileScreen() {
  const { readerProfile, saveReaderProfile, library, books, activeMode, setActiveMode } = useApp();
  const { name, username, bio, links, photoUrl, coverUrl, publicLibraryBookIds } = readerProfile;
  const [view, setView] = useState<ProfileView>('owner');
  const [panel, setPanel] = useState<ProfilePanel | null>(null);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [social, setSocial] = useState(emptyReaderSocial);
  const [readerTrail, setReaderTrail] = useState<string[]>([]);
  const [changingFollow, setChangingFollow] = useState(false);
  const [followError, setFollowError] = useState(false);
  const currentReader = { id: currentReaderId, name, username, bio, links, photoUrl, coverUrl };
  const reader = social.readers.find(({ id }) => id === readerTrail.at(-1));
  const connections = getReaderConnections(social, reader?.id ?? currentReaderId, currentReader);
  const blocked = !!reader && social.blocked.includes(reader.id);
  const muted = !!reader && social.muted.includes(reader.id);
  const followingReader = !!reader && social.follows.some(({ followerId, followingId }) => followerId === currentReaderId && followingId === reader.id);
  const eligibleBooks = library.filter((book) => book.archivedAt === undefined);
  const publicIds = new Set(publicLibraryBookIds);
  const publicBooks = eligibleBooks
    .filter((book) => publicIds.has(book.id))
    .map(({ id, title, author, description, category, tags }) => ({ id, title, author, description, category, tags }));
  const premiumBooks = view === 'premium' ? getPublishedBooks(books).filter((book) => book.premium === true) : [];
  const selectedBook = (view === 'premium' ? premiumBooks : publicBooks).find((book) => book.id === selectedBookId);

  useEffect(() => {
    let active = true;
    void loadReaderSocial().then((value) => {
      if (active) setSocial(value);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const goBack = useCallback(() => {
    setFollowError(false);
    if (readerTrail.length) {
      setReaderTrail((trail) => trail.slice(0, -1));
      return;
    }
    setView(view === 'settings' ? 'owner' : 'settings');
  }, [readerTrail.length, view]);

  useFocusEffect(useCallback(() => {
    if (view === 'owner' && !readerTrail.length) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => subscription.remove();
  }, [goBack, readerTrail.length, view]));

  function closePanel() {
    setPanel(null);
  }

  function openReader(id: string) {
    closePanel();
    setFollowError(false);
    if (id === currentReaderId) {
      setReaderTrail([]);
      setView('owner');
    } else if (id !== reader?.id) {
      setReaderTrail((trail) => [...trail, id]);
    }
  }

  async function updateRelationship(id: string, action: SocialAction) {
    const updated = await changeReaderRelationship(id, action);
    setSocial(updated);
  }

  async function toggleFollow() {
    if (!reader || blocked || changingFollow) return;
    setChangingFollow(true);
    setFollowError(false);
    try {
      await updateRelationship(reader.id, followingReader ? 'unfollow' : 'follow');
    } catch {
      setFollowError(true);
    } finally {
      setChangingFollow(false);
    }
  }

  return (
    <>
      {!reader && view !== 'owner' && view !== 'visitor' ? (
        <ProfileSettingsPage
          view={view}
          activeMode={activeMode}
          premiumBooks={premiumBooks}
          onBack={goBack}
          onEditProfile={() => setPanel('editProfile')}
          onPreviewProfile={() => setView('visitor')}
          onManageLibrary={() => setPanel('publicLibrary')}
          onManageRestrictions={() => setPanel('restrictions')}
          onSwitchMode={setActiveMode}
          onOpenPage={setView}
          onOpenBook={setSelectedBookId}
        />
      ) : (
        <ProfilePage
          key={reader?.id ?? view}
          profile={reader ?? currentReader}
          publicBooks={reader ? [] : publicBooks}
          followerCount={connections.followers.length}
          followingCount={connections.following.length}
          followError={followError}
          onOpenBook={setSelectedBookId}
          onOpenConnections={setPanel}
          controls={reader || view === 'visitor' ? {
            mode: 'visitor',
            heading: reader ? 'Reader profile' : 'Public profile preview',
            backLabel: reader ? 'Back' : 'Back to Settings',
            onBack: goBack,
            onOptions: reader ? () => setPanel('options') : undefined,
            followLabel: blocked ? 'Blocked' : followingReader ? 'Following' : 'Follow',
            onFollow: reader && !blocked && !changingFollow ? () => void toggleFollow() : undefined,
            onMessage: blocked ? undefined : () => setPanel('messages'),
          } : {
            mode: 'owner',
            onSettings: () => setView('settings'),
            onEditProfile: () => setPanel('editProfile'),
            onEditBio: () => setPanel('editBio'),
            onManageLibrary: () => setPanel('publicLibrary'),
          }}
        />
      )}

      {view !== 'visitor' && (panel === 'editProfile' || panel === 'editBio') && (
        <ReaderProfileEditor
          key={panel}
          section={panel === 'editBio' ? 'bio' : 'details'}
          title={view === 'settings' ? 'User profile' : 'Edit profile'}
          profile={readerProfile}
          onSave={saveReaderProfile}
          onClose={closePanel}
        />
      )}
      {view !== 'visitor' && panel === 'publicLibrary' && (
        <PublicLibraryDialog
          books={eligibleBooks}
          selectedIds={publicLibraryBookIds}
          onSave={(bookIds) => saveReaderProfile({ ...readerProfile, publicLibraryBookIds: bookIds })}
          onClose={closePanel}
        />
      )}
      {(panel === 'followers' || panel === 'following') && (
        <ReaderConnectionsDialog list={panel} connections={connections} onChangeList={setPanel} onOpen={openReader} onClose={closePanel} />
      )}
      {reader && panel === 'options' && (
        <ReaderOptionsDialog blocked={blocked} muted={muted}
          onChange={(action) => updateRelationship(reader.id, action)}
          onClose={closePanel} />
      )}
      {panel === 'messages' && <DirectMessagesDialog onClose={closePanel} />}
      {panel === 'restrictions' && (
        <ReaderDialog title="Muted and blocked readers" onClose={closePanel}>
          <ReaderList readers={social.readers.filter(({ id }) => social.muted.includes(id) || social.blocked.includes(id))}
            readerStatus={(id) => social.blocked.includes(id) ? 'Blocked' : 'Muted'}
            emptyLabel="You haven’t muted or blocked any readers." onOpen={openReader} />
        </ReaderDialog>
      )}
      {selectedBook && <StoryDetails book={selectedBook} onClose={() => setSelectedBookId(null)} />}
    </>
  );
}
