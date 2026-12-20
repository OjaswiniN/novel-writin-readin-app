import { useEffect, useRef, useState } from 'react';
import { Pressable, Switch, Text, TextInput, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useApp } from '../../app/AppProvider';
import { StoryDetails } from '../reader/ReaderStoryPreview';
import type { Book } from '../../shared/types/domain';
import { fetchProfile, javaRequest, mapBook, type PublishedBook } from '../../data/javaCloud';
import { useAppTheme } from '../../shared/design/AppTheme';
import { Screen } from '../../shared/design/Screen';
import { LiveMessagesDialog } from '../reader/LiveMessagesDialog';

type Preference={category:string;inApp:boolean;email:boolean};
type Notice={id:string;category:string;resourceId:string;contextId:string|null;createdAt:string;readAt:string|null;bookTitle:string|null;chapterTitle:string|null;authorName:string|null};
type Policy='everyone'|'following'|'nobody';
type Permissions={dmPolicy:Policy;invitePolicy:Policy};
type Blocked={role:'reader'|'writer';handle:string;displayName:string;createdAt:string};
const labels:Record<string,string>={book_update:'Book updates',follow:'New followers',comment:'Comments',reply:'Comment replies',award:'Awards',vote:'Votes',mention:'Mentions',group_invite:'Group invitations',group_message:'Group messages',dm_request:'Message requests',direct_message:'Direct messages'};
const eventLabels:Record<string,string>={book_update:'New release from an author you follow',follow:'You have a new follower',comment:'New comment',reply:'New reply',award:'You received an award',vote:'New vote',mention:'You were mentioned',group_invite:'You received a group invitation',group_message:'New group message',dm_request:'New message request',direct_message:'New direct message'};
const choices:Record<Policy,string>={everyone:'Everyone',following:'People I follow',nobody:'Nobody'};

function useIdentity(){
  const {cloud,activeMode}=useApp();
  const role=activeMode==='WRITER'?'writer':'reader';
  const token=cloud.session?.token;
  const [ready,setReady]=useState<'loading'|'ready'|'missing'|'error'>('loading');
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  useEffect(()=>{let current=true;setError('');setReady('loading');
    if(!token){setReady('missing');return}
    fetchProfile(role,token).then(p=>{if(current)setReady(p?'ready':'missing')}).catch(e=>{if(current){setReady('error');setError(String(e))}});
    return()=>{current=false}
  },[role,token,retry]);
  return {role,token,ready,error,setError,retry:()=>setRetry(n=>n+1)}
}
function Action({label,onPress,disabled=false,selected=false}:{label:string;onPress:()=>void;disabled?:boolean;selected?:boolean}){
  const {colors:c}=useAppTheme();return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected}} disabled={disabled} onPress={onPress} style={{padding:10,borderWidth:1,borderColor:selected?c.accent:c.border,borderRadius:12,opacity:disabled?.5:1}}><Text style={{color:selected?c.accent:c.ink,fontWeight:'600'}}>{label}</Text></Pressable>
}
function IdentityStatus({identity}:{identity:ReturnType<typeof useIdentity>}){
  const {colors:c}=useAppTheme();
  return <View style={{gap:8}}><Text style={{color:c.muted}}>{identity.ready==='loading'?'Loading profile…':identity.ready==='error'?identity.error:identity.token?'Create this mode’s profile in Edit profile first.':'Sign in to manage your account.'}</Text>{identity.ready==='error'&&<Action label="Retry" onPress={identity.retry}/>}</View>
}
export function LiveNotificationPreferences(){
  const identity=useIdentity();const {role,token,ready}=identity;
  const {colors:c}=useAppTheme();
  const [items,setItems]=useState<Preference[]>([]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [retry,setRetry]=useState(0);
  const lock=useRef(false);
  const path='/chat/'+role+'/notification-preferences';
  useEffect(()=>{let active=true;setItems([]);setError('');if(ready!=='ready')return;
    javaRequest<Preference[]>(path,token).then(rows=>{if(active)setItems(rows)}).catch(e=>{if(active)setError(String(e))});return()=>{active=false}
  },[path,token,ready,retry]);
  async function save(item:Preference,key:'inApp'|'email',value:boolean){
    if(lock.current)return;lock.current=true;setBusy(true);setError('');
    const next={...item,[key]:value};try{await javaRequest(path+'/'+item.category,token,'PUT',{inApp:next.inApp,email:next.email});setItems(old=>old.map(i=>i.category===item.category?next:i))}
    catch(e){setError(String(e))}finally{lock.current=false;setBusy(false)}
  }
  if(ready!=='ready')return <IdentityStatus identity={identity}/>;
  return <View style={{gap:12}}>
    <Text style={{color:c.ink,fontSize:17,fontWeight:'700'}}>Notification preferences · {role}</Text>
    <Text style={{color:c.muted,fontSize:13}}>Choose which activity appears in your inbox. Email choices are saved for future delivery; email and push delivery are not active yet.</Text>
    {items.map(i=><View key={i.category} style={{padding:12,borderRadius:12,borderWidth:1,borderColor:c.border,backgroundColor:c.surface,gap:8}}>
      <Text style={{color:c.ink,fontWeight:'700'}}>{labels[i.category]??i.category}</Text>
      <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Text style={{color:c.muted}}>In-app</Text><Switch accessibilityLabel={(labels[i.category]??i.category)+' in-app'} disabled={busy} value={i.inApp} onValueChange={v=>void save(i,'inApp',v)}/></View>
      <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Text style={{color:c.muted}}>Email preference</Text><Switch accessibilityLabel={(labels[i.category]??i.category)+' email'} disabled={busy} value={i.email} onValueChange={v=>void save(i,'email',v)}/></View>
    </View>)}
    {!!error&&<><Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text><Action label="Reload preferences" onPress={()=>setRetry(n=>n+1)}/></>}
  </View>
}

export function LiveNotificationScreen(){
  const identity=useIdentity();const {role,token,ready}=identity;
  const focused=useIsFocused();
  const {colors:c}=useAppTheme();
  const [items,setItems]=useState<Notice[]>([]);
  const [unread,setUnread]=useState(0);
  const [filter,setFilter]=useState('all');
  const [more,setMore]=useState(false);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [prefs,setPrefs]=useState(false);
  const [messages,setMessages]=useState(false);
  const [releaseBook,setReleaseBook]=useState<Book>();
  const lock=useRef(false);
  const epoch=useRef(0);
  const path='/chat/'+role+'/notifications';
  function query(last?:Notice){
    const q=new URLSearchParams({limit:'30'});
    if(filter==='unread')q.set('unreadOnly','true');else if(filter!=='all')q.set('category',filter);
    if(last){q.set('before',last.createdAt);q.set('beforeId',last.id)}
    return path+'?'+q.toString()
  }
  async function refresh(last?:Notice){
    const [rows,n]=await Promise.all([javaRequest<Notice[]>(query(last),token),javaRequest<{count:number}>(path+'/unread-count',token)]);
    setItems(old=>last?[...old,...rows.filter(r=>!old.some(x=>x.id===r.id))]:rows);setUnread(n.count);setMore(rows.length===30)
  }
  async function act(work:()=>Promise<void>){
    if(lock.current)return;lock.current=true;++epoch.current;setBusy(true);setError('');
    try{await work()}catch(e){setError(String(e))}finally{lock.current=false;setBusy(false)}
  }
  useEffect(()=>{let active=true;setItems([]);setMore(false);setError('');if(ready!=='ready'||!focused)return;
    const initial=++epoch.current;
    let running=false;
    async function poll(){
      if(!active||running||lock.current)return;running=true;const serial=epoch.current;
      try{const [rows,n]=await Promise.all([javaRequest<Notice[]>(query(),token),javaRequest<{count:number}>(path+'/unread-count',token)]);if(active&&serial===epoch.current){setItems(rows);setUnread(n.count);setMore(rows.length===30);setError('')}}
      catch(e){if(active&&serial===epoch.current)setError(String(e))}finally{running=false}
    }
    void poll();const timer=setInterval(()=>void poll(),20000);
    return()=>{active=false;clearInterval(timer);if(epoch.current===initial)++epoch.current}
  },[role,token,ready,focused,filter]);
  const messageCategories=['group_invite','group_message','dm_request','direct_message'];
  return <Screen>
    <View style={{gap:12,width:'100%',maxWidth:720,alignSelf:'center'}}>
      <Text accessibilityRole="header" style={{color:c.ink,fontSize:28,fontWeight:'700'}}>Notifications</Text>
      <Text style={{color:c.muted}}>{role==='reader'?'Reader':'Writer'} profile · {unread} unread</Text>
      {ready!=='ready'?<IdentityStatus identity={identity}/>:<>
        <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}><Action label="Refresh" disabled={busy} onPress={()=>void act(()=>refresh())}/><Action label="Mark all read" disabled={busy||!unread} onPress={()=>void act(async()=>{await javaRequest(path+'/read-all',token,'PUT');await refresh()})}/><Action label={prefs?'Hide preferences':'Notification preferences'} onPress={()=>setPrefs(v=>!v)}/></View>
        {prefs?<LiveNotificationPreferences/>:<>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{['all','unread',...Object.keys(labels)].map(k=><Action key={k} label={k==='all'?'All':k==='unread'?'Unread':labels[k]??k} selected={filter===k} disabled={busy} onPress={()=>setFilter(k)}/>)}</View>
          {items.map(n=><View key={n.id} style={{backgroundColor:n.readAt?c.surface:c.accentSoft,borderWidth:1,borderColor:c.border,borderRadius:14,padding:14,gap:6}}>
            <Text style={{color:c.ink,fontWeight:n.readAt?'500':'700'}}>{n.category==='book_update'?(n.chapterTitle?'New chapter':'New book')+' · '+(n.bookTitle??'Book update'):eventLabels[n.category]??'New activity'}</Text>
            {n.category==='book_update'&&<Text style={{color:c.ink}}>{[n.chapterTitle,n.authorName].filter(Boolean).join(' · ')}</Text>}
            <Text style={{color:c.muted,fontSize:12}}>{new Date(n.createdAt).toLocaleString()}{!n.readAt?' · Unread':''}</Text>
            <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>{!n.readAt&&<Action label="Mark read" disabled={busy} onPress={()=>void act(async()=>{await javaRequest(path+'/'+n.id+'/read',token,'PUT');await refresh()})}/>}
            {role==='reader'&&n.category==='book_update'&&n.contextId&&<Action label="Open book" disabled={busy} onPress={()=>void act(async()=>{const book=await javaRequest<PublishedBook>('/reader/books/'+n.contextId,token);if(!n.readAt)await javaRequest(path+'/'+n.id+'/read',token,'PUT');setReleaseBook(mapBook(book));await refresh()})}/>}
            {messageCategories.includes(n.category)&&<Action label="Open messages" disabled={busy} onPress={()=>void act(async()=>{if(!n.readAt)await javaRequest(path+'/'+n.id+'/read',token,'PUT');setMessages(true);await refresh()})}/>}</View>
          </View>)}
          {!items.length&&!error&&<Text style={{color:c.muted,paddingVertical:24}}>No notifications yet.</Text>}
          {more&&<Action label="Load older notifications" disabled={busy} onPress={()=>void act(()=>refresh(items[items.length-1]))}/>}
        </>}
      </>}
      {!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}
      {releaseBook&&<StoryDetails book={releaseBook} onClose={()=>setReleaseBook(undefined)}/>}
      {messages&&<LiveMessagesDialog onClose={()=>setMessages(false)}/>}
    </View>
  </Screen>
}

export function LiveSocialPermissions(){
  const identity=useIdentity();const {role,token,ready}=identity;
  const {colors:c}=useAppTheme();
  const [permissions,setPermissions]=useState<Permissions>();
  const [blocks,setBlocks]=useState<Blocked[]>([]);
  const [target,setTarget]=useState('');
  const [targetRole,setTargetRole]=useState<'reader'|'writer'>('reader');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const lock=useRef(false);
  const path='/safety/'+role;
  async function getBlocks(){
    const out:Blocked[]=[];let cursor='';
    do{const rows:Blocked[]=await javaRequest<Blocked[]>(path+'/blocks?limit=100'+cursor,token);out.push(...rows);const last=rows[rows.length-1];cursor=rows.length===100&&last?'&afterRole='+last.role+'&afterHandle='+encodeURIComponent(last.handle):''}while(cursor);
    return out
  }
  async function reload(){const [p,b]=await Promise.all([javaRequest<Permissions>(path+'/permissions',token),getBlocks()]);setPermissions(p);setBlocks(b)}
  async function act(work:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await work()}catch(e){setError(String(e))}finally{lock.current=false;setBusy(false)}}
  useEffect(()=>{let active=true;setPermissions(undefined);setBlocks([]);setError('');if(ready!=='ready')return;
    Promise.all([javaRequest<Permissions>(path+'/permissions',token),getBlocks()]).then(([p,b])=>{if(active){setPermissions(p);setBlocks(b)}}).catch(e=>{if(active)setError(String(e))});return()=>{active=false}
  },[path,token,ready]);
  if(ready!=='ready')return <IdentityStatus identity={identity}/>;
  return <View style={{gap:12}}>
    <Text style={{color:c.ink,fontWeight:'700',fontSize:17}}>Social permissions · {role}</Text>
    {permissions&&(['dmPolicy','invitePolicy'] as const).map(key=><View key={key} style={{gap:8,padding:14,borderColor:c.border,borderWidth:1,borderRadius:14}}><Text style={{color:c.ink,fontWeight:'600'}}>{key==='dmPolicy'?'Who can request a direct message?':'Who can invite you to groups?'}</Text><View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>{(Object.keys(choices) as Policy[]).map(p=><Action key={p} label={choices[p]} selected={permissions[key]===p} disabled={busy} onPress={()=>void act(async()=>setPermissions(await javaRequest<Permissions>(path+'/permissions',token,'PUT',{...permissions,[key]:p})))}/>)}</View></View>)}
    <Text style={{color:c.ink,fontWeight:'700',fontSize:17}}>Blocked accounts</Text>
    <Text style={{color:c.muted}}>Blocking applies across both identities on your account.</Text>
    {blocks.map(b=><View key={b.role+'/'+b.handle} style={{gap:6,borderWidth:1,borderColor:c.border,borderRadius:12,padding:12}}><Text style={{color:c.ink}}>{b.displayName} · @{b.handle} · {b.role}</Text><Action label={'Unblock @'+b.handle} disabled={busy} onPress={()=>void act(async()=>{await javaRequest(path+'/blocks/'+b.role+'/'+encodeURIComponent(b.handle),token,'DELETE');setBlocks(await getBlocks())})}/></View>)}
    <TextInput accessibilityLabel="Username to block" value={target} onChangeText={setTarget} autoCapitalize="none" placeholder="Username to block" placeholderTextColor={c.muted} maxLength={33} style={{padding:12,borderColor:c.border,borderWidth:1,borderRadius:10,color:c.ink}}/>
    <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}><Action label="Reader" selected={targetRole==='reader'} onPress={()=>setTargetRole('reader')}/><Action label="Writer" selected={targetRole==='writer'} onPress={()=>setTargetRole('writer')}/><Action label="Block account" disabled={busy||!/^@?[a-zA-Z0-9_]{3,32}$/.test(target.trim())} onPress={()=>void act(async()=>{await javaRequest(path+'/blocks/'+targetRole+'/'+encodeURIComponent(target.trim().replace(/^@/,'')),token,'PUT');setTarget('');setBlocks(await getBlocks())})}/></View>
    {!!error&&<><Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text><Action label="Reload privacy" disabled={busy} onPress={()=>void act(reload)}/></>}
  </View>
}
