import { Ionicons } from '@expo/vector-icons';
import { useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {CloudAccount} from './CloudAccount';
import { Image, Linking, TextInput, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { spacing, typography } from '../../shared/design/theme';
import type { Book, ReaderProfile } from '../../shared/types/domain';
import { StoryRow } from '../reader/ReaderStoryPreview';
import { ReaderAvatar } from './ReaderAvatar';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';
import { ProfileLinkIcon } from './ProfileLinkIcon';
import { describeProfileLink, platformLabels } from './profileLinks';

const defaultCover = require('../reader/assets/reading-room.jpg');
const profileSections = ['About', 'Public library', 'Groups', 'Activity', 'Message board'] as const;
type ProfileIdentity = Pick<ReaderProfile, 'name' | 'username' | 'bio' | 'links' | 'photoUrl' | 'coverUrl'>;
type PublicCommunity={id:string;name:string;description:string;visibility:'Public'|'Private';membership:'none'|'joined'|'requested';memberCount?:number};
type AuthorAnnouncement={id:string;body:string;kind:string;pinned?:boolean;publishedAt:string};
type ProfileMembership = { premiumReader?: boolean; premiumWriter?: boolean; verifiedAuthor?: boolean; hidePremiumBadges?: boolean };
type PublicStory = Pick<Book, 'id' | 'title' | 'author' | 'description' | 'category' | 'tags'>;
type ProfileControls = {
  mode: 'owner';
  onSettings: () => void;
  onEditProfile: () => void;
  onEditBio: () => void;
  onManageLibrary: () => void;
} | {
  mode: 'visitor';
  heading: string;
  backLabel: string;
  onBack: () => void;
  onOptions?: () => void;
  followLabel?: string;
  onFollow?: () => void;
  onMessage?: () => void;
};

export function ProfilePage({ profile, publicBooks, controls, followerCount, followingCount, followError, onOpenBook, onOpenConnections, membership, communities=[], announcements=[], onJoinCommunity }: {
  profile: ProfileIdentity;
  membership?: ProfileMembership;
  communities?: PublicCommunity[];
  announcements?: AuthorAnnouncement[];
  onJoinCommunity?: (id:string)=>Promise<void>;
  publicBooks: PublicStory[];
  controls: ProfileControls;
  followerCount: number;
  followingCount: number;
  followError: boolean;
  onOpenBook: (bookId: string) => void;
  onOpenConnections: (list: 'followers' | 'following') => void;
}) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 850;
  const owner = controls.mode === 'owner';
  const [section, setSection] = useState<(typeof profileSections)[number]>('About');
  const [linkError, setLinkError] = useState(false);

  async function openProfileLink(link: string) {
    setLinkError(false);
    try {
      await Linking.openURL(link);
    } catch {
      setLinkError(true);
    }
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.scrollContent, wide && styles.wideContent]} keyboardShouldPersistTaps="handled">
        <View style={styles.page}>
          <View style={[styles.identity, wide && styles.wideIdentity]}>
            <View style={[styles.cover, wide && styles.wideCover]}>
              <ProfileCover key={profile.coverUrl} coverUrl={profile.coverUrl} />
              <View style={styles.toolbar}>
                {owner ? (
                  <>
                    <Text accessibilityRole="header" style={styles.coverTitle}>My profile</Text>
                    <ProfileButton label="Settings" icon="settings-outline" onPress={controls.onSettings} />
                  </>
                ) : (
                  <>
                    <ProfileButton label={controls.backLabel} icon="arrow-back" onPress={controls.onBack} />
                    <Text accessibilityRole="header" style={styles.coverTitle}>{controls.heading}</Text>
                    {controls.onOptions && (
                      <Pressable accessibilityRole="button" accessibilityLabel="More profile options" onPress={controls.onOptions} style={styles.moreButton}>
                        <Ionicons name="ellipsis-horizontal" size={22} color={palette.green} />
                      </Pressable>
                    )}
                  </>
                )}
              </View>
            </View>
            <View style={styles.identityContent}>
              <View style={styles.avatarFrame}>
                <ReaderAvatar key={profile.photoUrl} photoUrl={profile.photoUrl} size={88} />
              </View>
              <Text accessibilityRole="header" style={styles.name}>{profile.name || 'Reader'}</Text>
              {!!membership&&<View style={styles.badges}>{(!membership.hidePremiumBadges&&membership.premiumReader)&&<View style={styles.membershipBadge}><Ionicons name="diamond-outline" size={15} color="#795398"/><Text style={styles.badgeText}>Premium reader</Text></View>}{(!membership.hidePremiumBadges&&membership.premiumWriter)&&<View style={styles.membershipBadge}><Ionicons name="pencil-outline" size={15} color="#795398"/><Text style={styles.badgeText}>Premium writer</Text></View>}{membership.verifiedAuthor&&<View style={styles.membershipBadge}><Ionicons name="checkmark-circle" size={15} color="#386EAB"/><Text style={styles.badgeText}>Verified author</Text></View>}</View>}
              {profile.username ? (
                <Text style={styles.handle}>@{profile.username}</Text>
              ) : owner && (
                <Pressable accessibilityRole="button" onPress={controls.onEditProfile} style={[styles.textAction, styles.usernameAction]}>
                  <Text style={styles.controlText}>Add a username</Text>
                </Pressable>
              )}

              <View style={styles.connections}>
                <ConnectionButton label="Followers" count={followerCount} onOpen={() => onOpenConnections('followers')} />
                <View style={styles.connectionDivider} />
                <ConnectionButton label="Following" count={followingCount} onOpen={() => onOpenConnections('following')} />
              </View>
              {!owner && (
                <View style={styles.buttonRow}>
                  <ProfileButton label={controls.followLabel ?? 'Follow'} icon="person-add-outline" onPress={controls.onFollow} primary />
                  <ProfileButton label="Message" icon="chatbubble-outline" onPress={controls.onMessage} />
                </View>
              )}
              {followError && <Text accessibilityRole="alert" style={styles.body}>Couldn’t update who you follow. Try again.</Text>}
              {profile.links.length > 0 && (
                <View style={styles.links}>
                  {profile.links.map((link) => {
                    const { platform, label } = describeProfileLink(link);
                    return (
                      <Pressable key={link} accessibilityRole="link" accessibilityLabel={`${platformLabels[platform]} ${label}`}
                        onPress={() => void openProfileLink(link)} style={styles.link}>
                        <ProfileLinkIcon platform={platform} />
                        <Text numberOfLines={1} style={[styles.controlText, styles.linkLabel]}>{label}</Text>
                      </Pressable>
                    );
                  })}
                  {linkError && <Text accessibilityRole="alert" style={styles.body}>Couldn’t open that link.</Text>}
                </View>
              )}
            </View>
          </View>

          {owner&&<CloudAccount/>}
          <View style={styles.content}>
            <View accessibilityRole="tablist" accessibilityLabel="Profile sections" style={styles.tabs}>
              {profileSections.map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="tab"
                  aria-selected={item === section}
                  onPress={() => setSection(item)}
                  style={({ pressed }) => [styles.tab, item === section && styles.activeTab, pressed && styles.pressed]}
                >
                  <Text style={[styles.tabLabel, item === section && styles.activeTabLabel]}>{item}</Text>
                </Pressable>
              ))}
            </View>

            {section === 'About' ? (
              <View style={styles.section}>
                {owner ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={profile.bio || 'Add a bio'}
                    accessibilityHint="Opens the bio editor" onPress={controls.onEditBio}
                    style={({ pressed }) => [styles.bioAction, pressed && styles.pressed]}>
                    <Text style={profile.bio ? styles.body : styles.controlText}>{profile.bio || 'Add a bio'}</Text>
                  </Pressable>
                ) : <Text style={styles.body}>{profile.bio || 'No bio yet.'}</Text>}
              </View>
            ) : section === 'Public library' ? (
              <View style={styles.section}>
                {owner && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Manage public library"
                    onPress={controls.onManageLibrary}
                    style={({ pressed }) => [styles.textAction, styles.manage, pressed && styles.pressed]}
                  >
                    <Text style={styles.controlText}>Manage</Text>
                    <Ionicons name="chevron-forward" color={palette.green} size={15} />
                  </Pressable>
                )}
                {publicBooks.length > 0 ? publicBooks.map((book) => (
                  <StoryRow key={book.id} book={book} onOpen={() => onOpenBook(book.id)} />
                )) : (
                  <View style={styles.libraryEmpty}>
                    <View style={styles.libraryIcon}><Ionicons name="library-outline" size={21} color={palette.green} /></View>
                    <Text style={[styles.body, styles.libraryEmptyText]}>
                      {owner ? 'No books in your public library yet.' : 'No public books to show yet.'}
                    </Text>
                  </View>
                )}
              </View>
            ) : section === 'Groups' && owner ? <CommunityGroups account={profile.username} premium={membership?.premiumReader===true||membership?.premiumWriter===true} communities={communities} onJoinCommunity={onJoinCommunity}/> : section==='Message board' ? <View style={styles.section}><Text style={styles.count}>Message board</Text>{announcements.length===0?<Text style={styles.body}>No published announcements yet.</Text>:[...announcements].sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)).map(post=><View key={post.id} style={styles.section}><Text style={styles.controlText}>{post.pinned?'Pinned · ':''}{post.kind}</Text><Text style={styles.body}>{post.body}</Text><Text style={styles.body}>{post.publishedAt}</Text></View>)}</View> : section==='Groups' ? <CommunityDiscovery communities={communities} onJoin={onJoinCommunity}/> : <View style={styles.section}><View style={styles.libraryEmpty}><View style={styles.libraryIcon}><Ionicons name={section==='Groups'?'people-outline':'time-outline'} size={21} color={palette.green}/></View><Text style={[styles.body,styles.libraryEmptyText]}>{section==='Groups'?'Public community memberships are not connected yet.':'Only explicitly shared activity will appear here. Reading history remains private.'}</Text></View></View>}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function ProfileCover({ coverUrl }: { coverUrl: string }) {
  const styles = useStyles();
  const [failed, setFailed] = useState(false);

  return (
    <View style={StyleSheet.absoluteFill}>
      <Image accessible={false} source={defaultCover} style={styles.coverImage} resizeMode="cover" />
      {!!coverUrl && !failed && (
        <Image accessible={false} source={{ uri: coverUrl }} style={styles.coverImage} resizeMode="cover" onError={() => setFailed(true)} />
      )}
    </View>
  );
}

function ProfileButton({ label, icon, onPress, primary = false }: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  primary?: boolean;
}) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  const color = primary ? palette.cream : palette.green;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.button, primary && styles.primaryButton, (pressed || !onPress) && styles.pressed]}
    >
      <Ionicons name={icon} color={color} size={18} />
      <Text style={[styles.controlText, { color }]}>{label}</Text>
    </Pressable>
  );
}

function ConnectionButton({ label, count, onOpen }: { label: string; count: number; onOpen: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${count} ${label.toLowerCase()}`}
      onPress={onOpen}
      style={({ pressed }) => [styles.connection, pressed && styles.pressed]}
    >
      <Text style={styles.count}>{count}</Text>
      <Text style={styles.controlText}>{label}</Text>
    </Pressable>
  );
}

const useStyles = createThemedStyles(({ palette }) => ({
  screen: { flex: 1, backgroundColor: palette.paper },
  scrollContent: { paddingBottom: spacing.xxl },
  wideContent: { paddingHorizontal: 48, paddingTop: spacing.lg },
  page: { width: '100%', maxWidth: 1104, alignSelf: 'center' },
  toolbar: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: '#142820BB',
  },
  coverTitle: { ...typography.heading, color: palette.cream },
  button: {
    minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: 13,
    borderWidth: 1, borderColor: palette.line, borderRadius: 24, backgroundColor: palette.panel,
  },
  primaryButton: { minWidth: 104, borderColor: palette.green, backgroundColor: palette.greenFill },
  moreButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.panel },
  controlText: { ...typography.caption, color: palette.green },
  pressed: { opacity: 0.72 },
  identity: { backgroundColor: palette.panel, borderBottomWidth: 1, borderColor: palette.line, overflow: 'hidden' },
  wideIdentity: { borderWidth: 1, borderRadius: 18 },
  cover: { height: 188, overflow: 'hidden', backgroundColor: palette.forestFill },
  wideCover: { height: 238 },
  coverImage: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  identityContent: { alignItems: 'center', paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  avatarFrame: { marginTop: -48, padding: 4, borderRadius: 48, backgroundColor: palette.panel, marginBottom: spacing.sm },
  name: { ...typography.display, color: palette.forest, textAlign: 'center' },
  handle: { ...typography.body, color: palette.muted, marginTop: spacing.xs, textAlign: 'center' },
  textAction: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  usernameAction: { alignSelf: 'center' },
  buttonRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.sm },
  connections: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  connectionDivider: { width: 1, height: 18, backgroundColor: palette.line },
  connection: {
    minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10,
  },
  count: { ...typography.heading, color: palette.forest },
  content: { paddingHorizontal: spacing.md },
  badges:{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:6,marginTop:6},
  membershipBadge:{flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:9,paddingVertical:5,borderRadius:16,backgroundColor:'#EDE3F5'},
  badgeText:{fontSize:11,color:'#35164F',fontWeight:'600'},
  tabs: { flexWrap:'wrap',flexDirection: 'row', gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: palette.line },
  tab: { minHeight: 52, justifyContent: 'center', paddingHorizontal: spacing.md, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  activeTab: { borderBottomColor: palette.goldLine },
  tabLabel: { ...typography.caption, color: palette.muted },
  activeTabLabel: { color: palette.forest, fontFamily: 'Manrope_700Bold' },
  section: { paddingVertical: spacing.md, gap: spacing.sm },
  manage: { alignSelf: 'flex-end' },
  body: { ...typography.body, color: palette.muted, fontSize: 14, lineHeight: 21 },
  bioAction: { minHeight: 44, justifyContent: 'center' },
  links: { gap: spacing.xs, marginTop: spacing.sm },
  link: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  linkLabel: { flexShrink: 1 },
  libraryEmpty: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, borderRadius: 12, padding: spacing.sm, backgroundColor: palette.paper },
  libraryIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: palette.sage, alignItems: 'center', justifyContent: 'center' },
  libraryEmptyText: { flex: 1 },
}));

type GroupPost={id:string;kind:'Discussion'|'Poll'|'Reading challenge';body:string;options:string[];pinned:boolean};
type LocalGroup={id:string;name:string;description:string;visibility:'Public'|'Private';rules:string;moderators:string[];posts?:GroupPost[]};
function CommunityGroups({account,premium,communities,onJoinCommunity}:{account:string;premium:boolean;communities:PublicCommunity[];onJoinCommunity?:(id:string)=>Promise<void>}){
 const styles=useStyles();const {palette}=useAppTheme();
 const key='@taleo/community-drafts/'+encodeURIComponent(account);
 const [communityView,setCommunityView]=useState('Owned');
 const [groups,setGroups]=useState<LocalGroup[]>([]);const [ready,setReady]=useState(false);
 const [draft,setDraft]=useState<LocalGroup|null>(null);const [moderator,setModerator]=useState('');const [groupTab,setGroupTab]=useState('Settings');const [postKind,setPostKind]=useState<GroupPost['kind']>('Discussion');const [postBody,setPostBody]=useState('');const [pollOptions,setPollOptions]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 useEffect(()=>{let active=true;setReady(false);setGroups([]);setDraft(null);if(account)AsyncStorage.getItem(key).then(raw=>{if(active){setGroups(raw?JSON.parse(raw):[]);setReady(true)}}).catch(()=>{if(active)setError('Could not load group drafts.')});return()=>{active=false}},[key,account]);
 async function save(){if(!draft||busy||!ready)return;const name=draft.name.trim();if(!name){setError('Enter a group name.');return}const existing=groups.some(g=>g.id===draft.id);if(!existing&&groups.length>=(premium?10:1)){setError('Group limit reached.');return}setBusy(true);try{const next=[...groups.filter(g=>g.id!==draft.id),{...draft,name}];await AsyncStorage.setItem(key,JSON.stringify(next));setGroups(next);setDraft(null);setError('')}catch{setError('Could not save group draft.')}finally{setBusy(false)}}
 const inputStyle={borderWidth:1,borderColor:palette.line,borderRadius:10,padding:12,color:palette.forest,backgroundColor:palette.panel};
 return <View style={styles.section}>
 <View style={styles.buttonRow}>{['Discover','Joined','Owned'].map(v=><ProfileButton key={v} label={v} icon="people-outline" primary={communityView===v} onPress={()=>setCommunityView(v)}/>)}</View>
 {communityView!=='Owned'?<CommunityDiscovery communities={communities} onJoin={onJoinCommunity} joinedOnly={communityView==='Joined'}/>:<>
 <Text style={styles.count}>Your communities</Text><Text style={styles.body}>Create and configure local group drafts. Publishing and member management require the community service.</Text>
 {!account?<Text style={styles.body}>Add a username before creating a group draft.</Text>:null}
 <ProfileButton label="Create group" icon="add-circle-outline" primary onPress={ready&&!busy&&groups.length<(premium?10:1)?()=>{setError('');setModerator('');setGroupTab('Settings');setDraft({id:Date.now().toString(),name:'',description:'',visibility:'Public',rules:'',moderators:[]})}:undefined}/>
 <Text style={styles.body}>{groups.length} / {premium?10:1} group drafts</Text>
 {groups.map(g=><View key={g.id} style={[styles.libraryEmpty,{flexWrap:'wrap'}]}><Ionicons name="people-outline" size={24} color={palette.green}/><View style={{flex:1}}><Text style={styles.count}>{g.name}</Text><Text style={styles.body}>{g.visibility} · Owner · Draft</Text><Text style={styles.body}>{g.description}</Text></View><ProfileButton label="Manage" icon="settings-outline" onPress={()=>{setDraft({...g});setGroupTab('Feed');setPostBody('');setPollOptions('');setModerator('');setError('')}}/></View>)}
 {draft&&<View style={styles.section}><Text style={styles.count}>{draft.name||'New community'}</Text><View style={styles.buttonRow}>{['Feed','Members','Challenges','Settings'].map(tab=><ProfileButton key={tab} label={tab} icon="ellipse-outline" primary={groupTab===tab} onPress={()=>setGroupTab(tab)}/>)}</View>{groupTab==='Settings'&&<>
<Text style={styles.count}>Group settings</Text>
 <TextInput accessibilityLabel="Group name" placeholder="Group name" maxLength={80} value={draft.name} onChangeText={name=>setDraft({...draft,name})} style={inputStyle}/>
 <TextInput accessibilityLabel="Description" placeholder="Description" multiline maxLength={500} value={draft.description} onChangeText={description=>setDraft({...draft,description})} style={inputStyle}/>
 <View style={styles.buttonRow}>{(['Public','Private'] as const).map(visibility=><ProfileButton key={visibility} label={visibility} icon={visibility==='Public'?'globe-outline':'lock-closed-outline'} primary={draft.visibility===visibility} onPress={()=>setDraft({...draft,visibility})}/>)}</View>
 <TextInput accessibilityLabel="Group rules" placeholder="Group rules" multiline maxLength={2000} value={draft.rules} onChangeText={rules=>setDraft({...draft,rules})} style={inputStyle}/>
 <Text style={styles.count}>Planned moderators</Text><Text style={styles.body}>Usernames only; no permissions are granted until the community service verifies membership.</Text>
 {draft.moderators.map(m=><ProfileButton key={m} label={'Remove @'+m} icon="close-circle-outline" onPress={()=>setDraft({...draft,moderators:draft.moderators.filter(v=>v!==m)})}/>)}
 <TextInput accessibilityLabel="Moderator username" placeholder="Username" autoCapitalize="none" value={moderator} onChangeText={setModerator} style={inputStyle}/>
 <ProfileButton label="Add planned moderator" icon="person-add-outline" onPress={()=>{const m=moderator.trim().replace(/^@/,'');if(m&&/^[a-zA-Z0-9_.-]{1,40}$/.test(m)){setDraft({...draft,moderators:[...new Set([...draft.moderators,m])]});setModerator('')}}}/>
 </>}{(groupTab==='Feed'||groupTab==='Challenges')&&<View style={styles.section}>
<Text style={styles.body}>Private planning feed. Posts are not published.</Text>
{(draft.posts??[]).filter(p=>groupTab==='Challenges'?p.kind==='Reading challenge':true).sort((a,b)=>Number(b.pinned)-Number(a.pinned)).map(p=><View key={p.id} style={styles.section}><Text style={styles.controlText}>{p.pinned?'Pinned · ':''}{p.kind}</Text><Text style={styles.body}>{p.body}</Text>{p.options.map((o,i)=><Text key={i} style={styles.body}>○ {o}</Text>)}<View style={styles.buttonRow}><ProfileButton label={p.pinned?'Unpin':'Pin'} icon="pin-outline" onPress={()=>setDraft({...draft,posts:(draft.posts??[]).map(v=>v.id===p.id?{...v,pinned:!v.pinned}:v)})}/><ProfileButton label="Remove" icon="trash-outline" onPress={()=>setDraft({...draft,posts:(draft.posts??[]).filter(v=>v.id!==p.id)})}/></View></View>)}
<View style={styles.buttonRow}>{(['Discussion','Poll','Reading challenge'] as const).map(kind=><ProfileButton key={kind} label={kind} icon="create-outline" primary={postKind===kind} onPress={()=>setPostKind(kind)}/>)}</View>
<TextInput style={inputStyle} multiline maxLength={2000} placeholder="Write a discussion, poll question or challenge" value={postBody} onChangeText={setPostBody}/>
{postKind==='Poll'&&<TextInput style={inputStyle} multiline placeholder="One poll option per line" value={pollOptions} onChangeText={setPollOptions}/>}
<ProfileButton label="Add post draft" icon="add-circle-outline" onPress={()=>{const body=postBody.trim();const options=postKind==='Poll'?[...new Set(pollOptions.split(/\n/).map(v=>v.trim()).filter(Boolean))].slice(0,8):[];if(!body||(postKind==='Poll'&&options.length<2)){setError('Enter a post and at least two distinct options for a poll.');return}setDraft({...draft,posts:[...(draft.posts??[]),{id:Date.now().toString(),kind:postKind,body,options,pinned:false}]});setPostBody('');setPollOptions('');setError('')}}/>
</View>}{groupTab==='Members'&&<View style={styles.section}><Text style={styles.count}>Owner</Text><Text style={styles.body}>@{account}</Text><Text style={styles.count}>Planned moderators</Text>{draft.moderators.map(m=><Text key={m} style={styles.body}>@{m}</Text>)}<Text style={styles.body}>Member directory and approval requests require the community service.</Text><ProfileButton label="Manage moderator plans" icon="settings-outline" onPress={()=>setGroupTab('Settings')}/></View>}
<ProfileButton label={busy?'Saving…':'Save group draft'} icon="checkmark-outline" primary onPress={busy?undefined:()=>void save()}/><ProfileButton label="Cancel" icon="close-outline" onPress={busy?undefined:()=>setDraft(null)}/>
 </View>}
 {!!error&&<Text accessibilityRole="alert" style={styles.body}>{error}</Text>}
 <Text style={styles.body}>Membership requests, public discovery, scheduled posts and analytics are not connected yet.</Text></>}
 </View>
}

function CommunityDiscovery({communities,onJoin,joinedOnly=false}:{communities:PublicCommunity[];onJoin?:(id:string)=>Promise<void>;joinedOnly?:boolean}){
 const styles=useStyles();const {palette}=useAppTheme();const [query,setQuery]=useState('');const [filter,setFilter]=useState('All');const [busy,setBusy]=useState<string|null>(null);const [error,setError]=useState('');
 const visible=communities.filter(g=>(!joinedOnly||g.membership==='joined')&&(filter==='All'||g.visibility===filter)&&[g.name,g.description].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 return <View style={styles.section}><Text style={styles.count}>{joinedOnly?'Joined communities':'Discover communities'}</Text><TextInput accessibilityLabel="Search communities" placeholder="Search communities" value={query} onChangeText={setQuery} style={{borderWidth:1,borderColor:palette.line,borderRadius:10,padding:12,color:palette.forest}}/><View style={styles.buttonRow}>{['All','Public','Private'].map(v=><ProfileButton key={v} label={v} icon="filter-outline" primary={filter===v} onPress={()=>setFilter(v)}/>)}</View>
 {visible.length===0&&<Text style={styles.body}>{communities.length===0?'No community directory data available yet.':'No matching communities.'}</Text>}
 {visible.map(g=><View key={g.id} style={[styles.libraryEmpty,{flexWrap:'wrap'}]}><Ionicons name="people-outline" size={24} color={palette.green}/><View style={{flex:1}}><Text style={styles.count}>{g.name}</Text><Text style={styles.body}>{g.visibility}{typeof g.memberCount==='number'?' · '+g.memberCount+' members':''}</Text><Text style={styles.body}>{g.description}</Text></View><ProfileButton label={g.membership==='joined'?'Joined':g.membership==='requested'?'Requested':busy===g.id?'Please wait…':g.visibility==='Private'?'Request':'Join'} icon="person-add-outline" onPress={onJoin&&g.membership==='none'&&!busy?()=>{setBusy(g.id);setError('');onJoin(g.id).catch(()=>setError('Could not update membership.')).finally(()=>setBusy(null))}:undefined}/></View>)}
 {!!error&&<Text accessibilityRole="alert" style={styles.body}>{error}</Text>}</View>
}
