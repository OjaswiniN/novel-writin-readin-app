import {ReportDialog,type ReportTarget} from '../profile/ReportSafety';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { useApp } from '../../app/AppProvider';
import { ApiError, fetchProfile, javaRequest } from '../../data/javaCloud';
import { useAppTheme } from '../../shared/design/AppTheme';
import { ReaderDialog } from './ReaderDialog';

type Role='reader'|'writer';
type Group={id:string;name:string;description:string;visibility:'public'|'private';approvalRequired:boolean;memberInvites:boolean};
type GroupForm=Omit<Group,'id'>;
type Membership={id:string;memberRole:'owner'|'admin'|'member';muted:boolean};
type Member={id:string;profileRole:Role;handle:string;displayName:string;memberRole:Membership['memberRole']};
type Invite={id:string;groupId:string;groupName:string;expiresAt:string};
type JoinRequest=Omit<Member,'memberRole'>&{requestedAt:string};
type Thread={id:string;peerRole:Role;peerHandle:string;peerName:string;state:'pending'|'accepted'|'declined';requestedByMe:boolean;updatedAt:string};
type Message={id:string;body:string|null;mine:boolean;deleted:boolean;createdAt:string;authorName?:string;authorHandle?:string;authorRole?:Role};
type Target={kind:'direct'|'groups';id:string;title:string};
type Screen='inbox'|'new'|'create'|'discover'|'requests'|'chat'|'info'|'edit'|'join';
const blank:GroupForm={name:'',description:'',visibility:'private',approvalRequired:false,memberInvites:false};
const count=30;
const validHandle=(v:string)=>/^[a-zA-Z0-9_]{3,32}$/.test(v.trim().replace(/^@/,''));
export function inviteToken(value:string){
  const raw=value.trim();
  if(/^[A-Za-z0-9_-]{43}$/.test(raw))return raw;
  try{const u=new URL(raw);const t=new URLSearchParams(u.hash.slice(1)).get('group-invite');return t&&/^[A-Za-z0-9_-]{43}$/.test(t)?t:undefined}catch{return undefined}
}
export function LiveMessagesDialog({onClose,initialInvite}:{onClose:()=>void;initialInvite?:string}){
  const {cloud,activeMode,readerProfile,saveReaderProfile}=useApp();
  const role:Role=activeMode==='WRITER'?'writer':'reader';
  const token=cloud.session?.token;
  const {colors:c}=useAppTheme();
  const [profile,setProfile]=useState<'loading'|'missing'|'ready'|'error'>('loading');
  const [name,setName]=useState(readerProfile.name||cloud.session?.name||'');
  const [handle,setHandle]=useState(readerProfile.username||cloud.session?.name||'');
  const [screen,setScreen]=useState<Screen>(initialInvite?'join':'inbox');
  const [threads,setThreads]=useState<Thread[]>([]);
  const [groups,setGroups]=useState<Group[]>([]);
  const [invites,setInvites]=useState<Invite[]>([]);
  const [publicGroups,setPublicGroups]=useState<Group[]>([]);
  const [creation,setCreation]=useState(false);
  const [target,setTarget]=useState<Target>();
  const [thread,setThread]=useState<Thread>();
  const [group,setGroup]=useState<Group>();
  const [membership,setMembership]=useState<Membership>();
  const [members,setMembers]=useState<Member[]>([]);
  const [requests,setRequests]=useState<JoinRequest[]>([]);
  const [messages,setMessages]=useState<Message[]>([]);
  const [pin,setPin]=useState<Message>();
  const [moreMessages,setMoreMessages]=useState(false);
  const [recipient,setRecipient]=useState('');
  const [recipientRole,setRecipientRole]=useState<Role>('reader');
  const [form,setForm]=useState<GroupForm>(blank);
  const [link,setLink]=useState<{token:string;expiresAt:string}>();
  const [join,setJoin]=useState(initialInvite??'');
  const [draft,setDraft]=useState('');
  const [search,setSearch]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [confirm,setConfirm]=useState('');
  const [reportTarget,setReportTarget]=useState<ReportTarget>();
  const lock=useRef(false);
  const mutationEpoch=useRef(0);
  const groupRoot='/community/'+role+'/groups';
  const chat='/chat/'+role;
  const admin=membership?.memberRole==='owner'||membership?.memberRole==='admin';
  const owner=membership?.memberRole==='owner';
  const path=target?chat+'/'+target.kind+'/'+target.id:'';
  const gp=target?groupRoot+'/'+target.id:'';
  function api<T>(p:string,method='GET',body?:unknown){return javaRequest<T>(p,token,method,body)}
  async function all<T extends {id:string}>(p:string){
    const result:T[]=[];
    let cursor:string|undefined;
    do{const rows:T[]=await api<T[]>(p+'?limit=100'+(cursor?'&after='+cursor:''));result.push(...rows);cursor=rows.length===100?rows[rows.length-1]?.id:undefined;}while(cursor);
    return result
  }
  async function act(work:()=>Promise<void>){
    if(lock.current)return;
    lock.current=true;++mutationEpoch.current;setBusy(true);setError('');setNotice('');
    try{await work()}catch(e){setError(e instanceof Error?e.message:String(e))}
    finally{lock.current=false;setBusy(false)}
  }
  async function inbox(){
    const [d,g,i,cap]=await Promise.all([all<Thread>(chat+'/direct'),all<Group>(groupRoot),all<Invite>(groupRoot+'/invitations'),api<{creationEnabled:boolean}>(groupRoot+'/capabilities')]);
    setThreads(d.sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt)));setGroups(g);setInvites(i);setCreation(cap.creationEnabled);
  }
  async function check(){
    if(!token){setProfile('error');setError('Sign in to use messages and groups.');return;}
    setProfile('loading');
    try{const p=await fetchProfile(role,token);if(!p){setProfile('missing');return}setProfile('ready');await inbox()}
    catch(e){setProfile('error');throw e}
  }
  useEffect(()=>{void act(check)},[token,role]);
  async function loadMessages(p:string){
    const rows=await api<Message[]>(p+'/messages?limit='+count);
    setMessages(rows);setMoreMessages(rows.length===count)
  }
  async function loadGroup(id:string){
    const base=groupRoot+'/'+id;
    const [g,m,people]=await Promise.all([api<Group>(base),api<Membership>(base+'/membership'),all<Member>(base+'/members')]);
    setGroup(g);setMembership(m);setMembers(people);
    setRequests(m.memberRole==='member'?[]:await all<JoinRequest>(base+'/requests'));
    setPin(await api<Message>(chat+'/groups/'+id+'/pin').catch(e=>{if(e instanceof ApiError&&e.status===404)return undefined;throw e}));
  }
  async function openDirect(t:Thread){
    setTarget({kind:'direct',id:t.id,title:t.peerName});setThread(t);setGroup(undefined);setMembership(undefined);setPin(undefined);setLink(undefined);
    setDraft('');setMessages([]);setMoreMessages(false);setConfirm('');setScreen('chat');
    if(t.state==='accepted')await loadMessages(chat+'/direct/'+t.id)
  }
  async function openGroup(g:Group){
    setTarget({kind:'groups',id:g.id,title:g.name});setThread(undefined);setGroup(undefined);setMembership(undefined);setLink(undefined);setPin(undefined);setMessages([]);setMoreMessages(false);setDraft('');setConfirm('');setScreen('chat');
    await loadGroup(g.id);await loadMessages(chat+'/groups/'+g.id)
  }
  // Lightweight foreground refresh, not WebSocket transport. Ignore stale responses
  // whenever the user starts a mutation or changes conversations.
  useEffect(()=>{
    if(profile!=='ready'||screen!=='chat'||!target||!token||
       (target.kind==='direct'&&thread?.state!=='accepted')||
       (target.kind==='groups'&&!membership))return;
    let active=true,running=false;
    const refresh=async()=>{
      if(!active||running||lock.current||AppState.currentState==='background'||AppState.currentState==='inactive'||
         (Platform.OS==='web'&&document.visibilityState==='hidden'))return;
      running=true;const serial=mutationEpoch.current;
      try{
        const rows=await api<Message[]>(path+'/messages?limit='+count);
        if(!active||serial!==mutationEpoch.current)return;
        // Refresh newest page and retain previously loaded older messages.
        setMessages(old=>{
          const last=rows[rows.length-1];
          if(!last)return [];
          const ids=new Set(rows.map(m=>m.id));
          const older=old.filter(m=>!ids.has(m.id)&&(Date.parse(m.createdAt)<Date.parse(last.createdAt)||
             (Date.parse(m.createdAt)===Date.parse(last.createdAt)&&m.id<last.id)));
          return [...rows,...older];
        });
        if(rows.length===count)setMoreMessages(true);
      }catch(e){
        if(active&&serial===mutationEpoch.current&&e instanceof ApiError&&(e.status===403||e.status===404||e.status===401)){
          setMessages([]);setMembership(undefined);setTarget(undefined);setScreen('inbox');setError('Conversation access changed. Refresh the inbox.');
        }
      }finally{running=false}
    };
    const timer=setInterval(()=>void refresh(),5000);
    return()=>{active=false;clearInterval(timer)};
  },[profile,screen,target?.id,target?.kind,thread?.state,membership?.id,token,role]);
  async function back(){
    if(screen==='chat'||screen==='new'||screen==='create'||screen==='discover'||screen==='requests'||screen==='join'){setScreen('inbox');setTarget(undefined);await inbox()}
    else if(screen==='info'){setScreen('chat');if(target)await loadMessages(path)}
    else if(screen==='edit')setScreen('info');
    setConfirm('');
  }
  async function joinResult(p:string,payload?:unknown){
    const r=await api<{status:string}>(p,'POST',payload);await inbox();setNotice(r.status==='joined'?'Joined group.':'Join request sent to admins.');setScreen('inbox');setJoin('');
  }
  function button(label:string,work:()=>void,disabled=false,selected=false){
    return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy||disabled} onPress={work} style={{paddingHorizontal:12,paddingVertical:9,minHeight:40,justifyContent:'center',borderColor:selected?c.accent:c.border,borderWidth:1,borderRadius:10,opacity:busy||disabled?0.5:1}}><Text style={{color:selected?c.accent:c.ink,fontWeight:'600',fontSize:13}}>{label}</Text></Pressable>
  }
  const input={borderWidth:1,borderColor:c.border,borderRadius:11,padding:12,color:c.ink,fontSize:15};
  const muted={color:c.muted,fontSize:12};
  function field(label:string,value:string,change:(v:string)=>void,max=100,multiline=false){
    return <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={c.muted} style={input} value={value} onChangeText={change} maxLength={max} multiline={multiline} autoCapitalize={label.toLowerCase().includes('username')?'none':'sentences'}/>
  }
  function line(children:React.ReactNode){return <View style={{flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'center'}}>{children}</View>}
  function heading(label:string){return <Text style={{color:c.ink,fontSize:16,fontWeight:'700'}}>{label}</Text>}
  function card(children:React.ReactNode,key:string){return <View key={key} style={{borderBottomWidth:1,borderColor:c.border,paddingVertical:12,gap:6}}>{children}</View>}
  function rolePicker(){return line(<>{button('Reader',()=>setRecipientRole('reader'),false,recipientRole==='reader')}{button('Writer',()=>setRecipientRole('writer'),false,recipientRole==='writer')}</>)}
  function destructive(key:string,label:string,work:()=>Promise<void>){return button(confirm===key?'Confirm '+label.toLowerCase():label,()=>{if(confirm!==key)setConfirm(key);else{setConfirm('');void act(work)}})}
  function groupForm(){return <>
    {field('Group name',form.name,v=>setForm(f=>({...f,name:v})),100)}
    {field('Description',form.description,v=>setForm(f=>({...f,description:v})),1000,true)}
    {heading('Visibility')}{line(<>{button('Private',()=>setForm(f=>({...f,visibility:'private'})),false,form.visibility==='private')}{button('Public',()=>setForm(f=>({...f,visibility:'public'})),false,form.visibility==='public')}</>)}
    {button('Join approval: '+(form.approvalRequired?'On':'Off'),()=>setForm(f=>({...f,approvalRequired:!f.approvalRequired})),false,form.approvalRequired)}
    {button('Invitations: '+(form.memberInvites?'All members':'Admins only'),()=>setForm(f=>({...f,memberInvites:!f.memberInvites})))}
    {button(screen==='create'?'Create group':'Save group settings',()=>void act(async()=>{const g=await api<Group>(screen==='create'?groupRoot:gp,screen==='create'?'POST':'PUT',form);await inbox();await openGroup(g);setNotice('Group saved.')}),!form.name.trim())}
  </>}
  const title=screen==='chat'||screen==='info'||screen==='edit'?(group?.name??target?.title??'Conversation'):screen==='new'?'New message':screen==='create'?'New group':screen==='discover'?'Discover groups':screen==='requests'?'Invitations & requests':screen==='join'?'Join by invite link':'Messages';
  const shareUrl=link?(Platform.OS==='web'?window.location.origin:'https://taleo.in')+'/app.html#group-invite='+link.token:'';
  if(reportTarget)return <ReportDialog target={reportTarget} reporterRole={role} onClose={()=>setReportTarget(undefined)}/>;
  return <ReaderDialog title={title} onClose={onClose} busy={busy}>
    <ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:520}} contentContainerStyle={{gap:10,paddingBottom:8}}>
      <Text style={muted}>{role==='reader'?'Reader':'Writer'} identity · Messages and groups</Text>
      {profile==='loading'&&<Text style={muted}>Loading profile…</Text>}
      {profile==='error'&&button('Retry',()=>void act(check))}
      {profile==='missing'&&<>{heading('Set up this profile')}{field('Display name',name,setName,80)}{field('Profile username',handle,setHandle,32)}{button('Save profile',()=>void act(async()=>{await saveReaderProfile({...readerProfile,name,username:handle});await check()}),!name.trim()||!validHandle(handle))}</>}
      {profile==='ready'&&<>
        {screen!=='inbox'&&button(screen==='info'?'Back to chat':screen==='edit'?'Back to group information':'Back to inbox',()=>void act(back))}
        {screen==='inbox'&&<>
          {field('Search messages and groups',search,setSearch)}
          {line(<>{button('New message',()=>{setRecipient('');setScreen('new')})}{button('Discover groups',()=>void act(async()=>{setPublicGroups(await all<Group>(groupRoot+'/discover'));setScreen('discover')}))}{button('Invitations · '+invites.length,()=>{setScreen('requests')})}{button('Join by link',()=>setScreen('join'))}{button('Refresh',()=>void act(inbox))}{creation&&button('New group',()=>{setForm(blank);setScreen('create')})}</>)}
          {!creation&&<Text style={muted}>New group creation is not enabled yet. You can join existing groups.</Text>}
          {heading('Groups')}
          {groups.filter(g=>g.name.toLowerCase().includes(search.toLowerCase())).map(g=>card(<Pressable accessibilityRole="button" accessibilityLabel={'Open group '+g.name} disabled={busy} onPress={()=>void act(()=>openGroup(g))}><Text style={{color:c.ink,fontWeight:'700'}}>{g.name}</Text><Text style={muted}>{g.visibility} group</Text></Pressable>,g.id))}
          {!groups.length&&<Text style={muted}>No groups yet.</Text>}
          {heading('Direct messages')}
          {threads.filter(t=>(t.peerName+' '+t.peerHandle).toLowerCase().includes(search.toLowerCase())).map(t=>card(<Pressable accessibilityRole="button" accessibilityLabel={'Open conversation '+t.peerHandle} disabled={busy} onPress={()=>void act(()=>openDirect(t))}><Text style={{color:c.ink,fontWeight:'700'}}>{t.peerName}</Text><Text style={muted}>@{t.peerHandle} · {t.peerRole} · {t.state==='pending'?(t.requestedByMe?'Request sent':'Incoming request'):t.state}</Text></Pressable>,t.id))}
          {!threads.length&&<Text style={muted}>No direct conversations yet.</Text>}
        </>}
        {screen==='new'&&<>{heading('Send a message request')}{rolePicker()}{field('Recipient username',recipient,setRecipient,33)}{button('Send request',()=>void act(async()=>{await openDirect(await api<Thread>(chat+'/direct','POST',{role:recipientRole,handle:recipient.trim().replace(/^@/,'')}))}),!validHandle(recipient))}<Text style={muted}>Messages can be sent once the recipient accepts.</Text></>}
        {screen==='create'&&groupForm()}
        {screen==='edit'&&groupForm()}
        {screen==='discover'&&<>{publicGroups.filter(g=>!groups.some(x=>x.id===g.id)).map(g=>card(<>{heading(g.name)}<Text style={muted}>{g.description||'Public group'}</Text>{button('Report group',()=>setReportTarget({kind:'group',id:g.id,label:g.name}))}{button(g.approvalRequired?'Request to join':'Join group',()=>void act(()=>joinResult(groupRoot+'/'+g.id+'/join')))}</>,g.id))}{!publicGroups.some(g=>!groups.some(x=>x.id===g.id))&&<Text style={muted}>No new public groups available.</Text>}</>}
        {screen==='join'&&<>{heading('Group invite')}{field('Paste invite link or token',join,setJoin,1000)}{button('Join group',()=>void act(()=>joinResult(groupRoot+'/join-link',{token:inviteToken(join)})),!inviteToken(join))}<Text style={muted}>You will join using the current {role} profile. Some groups require approval.</Text></>}
        {screen==='requests'&&<>{invites.map(i=>card(<>{heading(i.groupName)}<Text style={muted}>Expires {new Date(i.expiresAt).toLocaleDateString()}</Text>{line(<>{button('Accept invitation',()=>void act(()=>joinResult(groupRoot+'/'+i.groupId+'/invitations/accept')))}{button('Decline invitation',()=>void act(async()=>{await api(groupRoot+'/'+i.groupId+'/invitations/me','DELETE');await inbox()}))}</>)}</>,i.id))}{threads.filter(t=>t.state==='pending'&&!t.requestedByMe).map(t=>card(<>{heading(t.peerName)}{button('Review message request',()=>void act(()=>openDirect(t)))}</>,t.id))}{!invites.length&&!threads.some(t=>t.state==='pending'&&!t.requestedByMe)&&<Text style={muted}>No pending invitations or requests.</Text>}</>}
        {screen==='chat'&&target&&<>
          {target.kind==='groups'&&line(<>{button('Group information',()=>void act(async()=>{await loadGroup(target.id);setScreen('info')}))}{button('Refresh messages',()=>void act(async()=>{await loadGroup(target.id);await loadMessages(path)}))}</>)}
          {target.kind==='direct'&&thread&&button('Report profile',()=>setReportTarget({kind:'profile',role:thread.peerRole,handle:thread.peerHandle,label:thread.peerName}))}
           {thread?.state==='pending'&&<><Text style={muted}>{thread.requestedByMe?'Waiting for the recipient to accept.':'Accept this conversation to exchange messages.'}</Text>{thread.requestedByMe?button('Refresh request',()=>void act(async()=>{await inbox();const rows=await all<Thread>(chat+'/direct');const t=rows.find(t=>t.id===target.id);if(t)await openDirect(t)})):line(<>{button('Accept request',()=>void act(async()=>{await openDirect(await api<Thread>(path+'/decision','POST',{accept:true}))}))}{button('Decline request',()=>void act(async()=>{await openDirect(await api<Thread>(path+'/decision','POST',{accept:false}))}))}</>)}</>}
          {thread?.state==='declined'&&<Text style={muted}>This request was declined.</Text>}
          {(thread?.state==='accepted'||(target.kind==='groups'&&membership))&&<>
            <Text style={muted}>Messages update automatically while this conversation is open.</Text>
            {target.kind==='direct'&&button('Refresh messages',()=>void act(()=>loadMessages(path)))}
            {pin&&<View style={{padding:10,borderRadius:10,backgroundColor:c.background,gap:4}}>{heading('Pinned message')}<Text numberOfLines={2} style={{color:c.ink}}>{pin.body}</Text>{admin&&button('Unpin',()=>void act(async()=>{await api(path+'/pin','DELETE');setPin(undefined)}))}</View>}
            {moreMessages&&button('Load older messages',()=>void act(async()=>{const last=messages[messages.length-1];if(!last)return;const rows=await api<Message[]>(path+'/messages?limit='+count+'&before='+encodeURIComponent(last.createdAt)+'&beforeId='+last.id);setMessages(m=>[...m,...rows.filter(r=>!m.some(x=>x.id===r.id))]);setMoreMessages(rows.length===count)}))}
            {!messages.length&&<Text style={muted}>Start a conversation.</Text>}
            {[...messages].reverse().map(m=><View key={m.id} style={{alignSelf:m.mine?'flex-end':'flex-start',maxWidth:'96%',minWidth:'35%',backgroundColor:m.mine?c.background:c.surface,borderWidth:1,borderColor:c.border,borderRadius:14,padding:10,gap:5}}>{target.kind==='groups'&&!m.mine&&<Text style={muted}>{m.authorName} · @{m.authorHandle}</Text>}<Text style={{color:m.deleted?c.muted:c.ink}}>{m.deleted?'Message deleted':m.body}</Text><Text style={muted}>{m.mine?'You · ':''}{new Date(m.createdAt).toLocaleString()}</Text>{!m.deleted&&line(<>{!m.mine&&button('Report message',()=>setReportTarget({kind:target.kind==='direct'?'direct_message':'group_message',id:m.id,label:'Message'}))}{(m.mine||admin)&&destructive(m.id,'Delete message',async()=>{await api(path+'/messages/'+m.id,'DELETE');await loadMessages(path);if(pin?.id===m.id)setPin(undefined)})}{admin&&button('Pin message',()=>void act(async()=>{await api(path+'/pins/'+m.id,'PUT');setPin(m)}))}</>)}</View>)}
            {field('Write a message',draft,setDraft,4000,true)}{line(<><Text style={muted}>{draft.length}/4000</Text>{button('Send message',()=>void act(async()=>{const m=await api<Message>(path+'/messages','POST',{body:draft.trim()});setDraft('');setMessages(old=>[m,...old.filter(x=>x.id!==m.id)])}),!draft.trim())}</>)}
          </>}
        </>}
        {screen==='info'&&group&&membership&&<>
          <Text style={{color:c.ink}}>{group.description||'No description'}</Text><Text style={muted}>{group.visibility} · {membership.memberRole} · {members.length} members</Text>
          {button('Report group',()=>setReportTarget({kind:'group',id:group.id,label:group.name}))}
           {line(<>{button(membership.muted?'Unmute group':'Mute group',()=>void act(async()=>{await api(gp+'/mute','PUT',{muted:!membership.muted});await loadGroup(group.id)}))}{admin&&button('Edit group',()=>{setForm({name:group.name,description:group.description,visibility:group.visibility,approvalRequired:group.approvalRequired,memberInvites:group.memberInvites});setScreen('edit')})}</>)}
          {heading('Participants')}
          {members.map(m=>card(<>{heading(m.displayName+(m.id===membership.id?' · You':''))}<Text style={muted}>@{m.handle} · {m.profileRole} · {m.memberRole}</Text>{m.id!==membership.id&&button('Report profile',()=>setReportTarget({kind:'profile',role:m.profileRole,handle:m.handle,label:m.displayName}))}{m.id!==membership.id&&m.memberRole!=='owner'&&line(<>{owner&&button(m.memberRole==='admin'?'Remove admin':'Make admin',()=>void act(async()=>{await api(gp+'/members/'+m.id+'/role','PUT',{memberRole:m.memberRole==='admin'?'member':'admin'});await loadGroup(group.id)}))}{admin&&(owner||m.memberRole==='member')&&destructive('remove'+m.id,'Remove participant',async()=>{await api(gp+'/members/'+m.id,'DELETE');await loadGroup(group.id)})}{owner&&destructive('transfer'+m.id,'Transfer ownership',async()=>{await api(gp+'/transfer/'+m.id,'POST');await loadGroup(group.id)})}</>)}</>,m.id))}
          {(admin||group.memberInvites)&&<>{heading('Invite participant')}{rolePicker()}{field('Participant username',recipient,setRecipient,33)}{button('Send invitation',()=>void act(async()=>{await api(gp+'/invitations','POST',{profileRole:recipientRole,handle:recipient.trim().replace(/^@/,'')});setRecipient('');setNotice('Invitation sent. The participant must accept.')}),!validHandle(recipient))}</>}
          {admin&&<>{heading('Invite link')}{line(<>{button('Generate / rotate link',()=>void act(async()=>{setLink(await api(gp+'/invite-link','POST'))}))}{destructive('revoke','Revoke link',async()=>{await api(gp+'/invite-link','DELETE');setLink(undefined);setNotice('Invite link revoked.')})}</>)}
            {link&&<><Text selectable style={{color:c.accent}}>{shareUrl}</Text><Text style={muted}>Expires {new Date(link.expiresAt).toLocaleString()}</Text>{button(Platform.OS==='web'?'Copy invite link':'Share invite link',()=>void act(async()=>{if(Platform.OS==='web'){if(!navigator.clipboard)throw Error('Select and copy the link above.');await navigator.clipboard.writeText(shareUrl);setNotice('Link copied.')}else await Share.share({message:shareUrl})}))}</>}
            {heading('Join requests')}{!requests.length&&<Text style={muted}>No pending join requests.</Text>}{requests.map(r=>card(<>{heading(r.displayName)}<Text style={muted}>@{r.handle} · {r.profileRole}</Text>{line(<>{button('Approve',()=>void act(async()=>{await api(gp+'/requests/'+r.id+'/approve','POST');await loadGroup(group.id)}))}{button('Reject',()=>void act(async()=>{await api(gp+'/requests/'+r.id,'DELETE');await loadGroup(group.id)}))}</>)}</>,r.id))}
          </>}
          {owner?destructive('delete','Delete group',async()=>{await api(gp,'DELETE');setScreen('inbox');setTarget(undefined);await inbox()}):destructive('leave','Leave group',async()=>{await api(gp+'/leave','POST');setScreen('inbox');setTarget(undefined);await inbox()})}
        </>}
      </>}
      {!!notice&&<Text style={{color:c.accent}}>{notice}</Text>}
      {!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}
    </ScrollView>
  </ReaderDialog>
}
