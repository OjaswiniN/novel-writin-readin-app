import { useState } from 'react';
import { javaMode } from '../../data/javaCloud';
import { LiveMessagesDialog } from './LiveMessagesDialog';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { typography } from '../../shared/design/theme';
import { ReaderDialog } from './ReaderDialog';
import { useAppTheme } from '../../shared/design/AppTheme';

const filters = ['All', 'Unread', 'Groups', 'Requests'] as const;
type Filter = typeof filters[number];
type GroupSettings = { description:string; admins:string[]; posting:'Everyone'|'Admins'; invitations:'Admins'|'Everyone'; muted:boolean; pinned?:number };
const defaultGroup:GroupSettings={description:'',admins:[],posting:'Everyone',invitations:'Admins',muted:false};

function PreviewMessagesDialog({ onClose, premiumMessaging = false }: { onClose: () => void; premiumMessaging?: boolean }) {
  const { palette } = useAppTheme();
  const [filter, setFilter] = useState<Filter>('All');
  const [search, setSearch] = useState('');
  const [privacy, setPrivacy] = useState(false);
  const [groupInfo,setGroupInfo]=useState(false);
  const [groupSettings,setGroupSettings]=useState<Record<number,GroupSettings>>({});
  const [newMember,setNewMember]=useState('');
  const [thread,setThread] = useState<number|null>(null);
  const [replies,setReplies] = useState<Record<number,{id:number;body:string;replyTo?:number;reaction?:string}[]>>({});
  const [replyText,setReplyText] = useState('');
  const [replyTo,setReplyTo] = useState<number|undefined>(undefined);
  const [attachmentMenu,setAttachmentMenu] = useState(false);
  const [viewOnce,setViewOnce] = useState(true);
  const [editReply,setEditReply] = useState<number|null>(null);
  const [requests, setRequests] = useState('Followers');
  const [receipts, setReceipts] = useState(false);
  const [online, setOnline] = useState(false);
  const [invites, setInvites] = useState(false);
  const [compose, setCompose] = useState(false);
  const [recipient, setRecipient] = useState('');
  const [draft, setDraft] = useState('');
  const [group, setGroup] = useState(false);
  const [members, setMembers] = useState('');
  const [drafts, setDrafts] = useState<{id:number; recipient:string; body:string; group:boolean; members:string}[]>([]);
  const [editing, setEditing] = useState<number|null>(null);
  const currentThread = drafts.find(d=>d.id===thread);
  const settings=thread===null?defaultGroup:groupSettings[thread]??defaultGroup;
  function patchGroup(patch:Partial<GroupSettings>){if(thread===null)return;setGroupSettings(old=>({...old,[thread]:{...(old[thread]??defaultGroup),...patch}}));}
  const proposedMembers=Array.from(new Set((currentThread?.members??'').split(',').map(v=>v.trim().replace(/^@/, '').toLowerCase()).filter(Boolean)));
  function changeMembers(next:string[]){if(thread===null)return;setDrafts(old=>old.map(d=>d.id===thread?{...d,members:next.join(', ')}:d));patchGroup({admins:settings.admins.filter(a=>next.includes(a))});}
  const threadMessages = thread===null?[]:replies[thread]??[];
  function openThread(id:number){setThread(id);setGroupInfo(false);setNewMember('');setReplyText('');setReplyTo(undefined);setEditReply(null);setAttachmentMenu(false);}
  function updateThread(fn:(items:typeof threadMessages)=>typeof threadMessages){if(thread===null)return;setReplies(old=>({...old,[thread]:fn(old[thread]??[])}));}
  function addReply(){if(!replyText.trim())return;const body=replyText.trim();updateThread(items=>editReply===null?[...items,{id:Date.now(),body,replyTo}]:items.map(m=>m.id===editReply?{...m,body}:m));setReplyText('');setReplyTo(undefined);setEditReply(null);}
  const visibleDrafts = drafts.filter(d => (filter === 'All' || (filter === 'Groups' && d.group)) && (d.recipient+' '+d.body).toLowerCase().includes(search.trim().toLowerCase()));
  function openNew(){setEditing(null);setRecipient('');setDraft('');setMembers('');setGroup(false);setCompose(true);}
  function saveDraft(){if(!recipient.trim()||!draft.trim())return;const next={id:editing??Date.now(),recipient:recipient.trim(),body:draft.trim(),group,members};setDrafts(old=>[next,...old.filter(d=>d.id!==next.id)]);setCompose(false);setFilter('All');setSearch('');}
  const inputStyle = { color: palette.forest, backgroundColor: palette.sage, borderRadius: 12, padding: 12, fontSize: 15 };
  const empty = filter === 'Groups' ? 'No group conversations' : filter === 'Requests' ? 'No message requests' : filter === 'Unread' ? 'No unread messages' : 'No conversations yet';
  return (
    <ReaderDialog title={currentThread ? currentThread.recipient : privacy ? 'Messaging privacy' : compose ? 'New message' : 'Messages'} onClose={onClose}>
      <View style={{ gap: 12 }}>
        <Text style={{ ...typography.caption, color: palette.muted }}>Messaging preview · Delivery is not connected.</Text>
        {currentThread && currentThread.group && groupInfo ? <ScrollView style={{maxHeight:440}} contentContainerStyle={{gap:12}} keyboardShouldPersistTaps="handled">
          <Pressable onPress={()=>setGroupInfo(false)}><Text style={{color:palette.green}}>‹ Back to conversation</Text></Pressable>
          <Text style={{...typography.heading,color:palette.forest}}>Group information</Text>
          <Text style={{color:palette.muted}}>Private invitation-only group draft · You are the proposed owner</Text>
          <TextInput accessibilityLabel="Group description" placeholder="Group description" placeholderTextColor={palette.muted} value={settings.description} onChangeText={description=>patchGroup({description})} multiline maxLength={500} style={inputStyle}/>
          <Text style={{...typography.heading,color:palette.forest}}>Proposed members ({proposedMembers.length})</Text>
          {proposedMembers.map(name=><View key={name} style={{padding:10,backgroundColor:palette.sage,borderRadius:10,gap:6}}><Text style={{color:palette.forest}}>@{name} · {settings.admins.includes(name)?'Admin':'Member'}</Text><View style={{flexDirection:'row',gap:12}}><Pressable onPress={()=>patchGroup({admins:settings.admins.includes(name)?settings.admins.filter(a=>a!==name):[...settings.admins,name]})}><Text style={{color:palette.green}}>{settings.admins.includes(name)?'Remove admin':'Make admin'}</Text></Pressable><Pressable onPress={()=>changeMembers(proposedMembers.filter(n=>n!==name))}><Text style={{color:palette.danger}}>Remove member</Text></Pressable></View></View>)}
          <View style={{flexDirection:'row',gap:8}}><TextInput accessibilityLabel="Proposed member username" placeholder="Username" placeholderTextColor={palette.muted} value={newMember} onChangeText={setNewMember} autoCapitalize="none" maxLength={80} style={[inputStyle,{flex:1}]}/><Pressable onPress={()=>{const name=newMember.trim().replace(/^@/,'').toLowerCase();if(/^[a-z0-9_.-]+$/.test(name)&&!proposedMembers.includes(name)){changeMembers([...proposedMembers,name]);setNewMember('')}}}><Text style={{color:palette.green,padding:12}}>Add</Text></Pressable></View>
          <Text style={{...typography.heading,color:palette.forest}}>Permissions</Text>
          {(['posting','invitations'] as const).map(key=><View key={key} style={{gap:6}}><Text style={{color:palette.forest}}>{key==='posting'?'Who can send messages?':'Who can invite members?'}</Text><View style={{flexDirection:'row',gap:8}}>{(['Everyone','Admins'] as const).map(v=><Pressable key={v} accessibilityRole="radio" accessibilityState={{checked:settings[key]===v}} onPress={()=>patchGroup({[key]:v})} style={{padding:10,borderRadius:10,backgroundColor:settings[key]===v?palette.greenFill:palette.sage}}><Text style={{color:settings[key]===v?'#FFFFFF':palette.forest}}>{v}</Text></Pressable>)}</View></View>)}
          <Pressable accessibilityRole="switch" accessibilityState={{checked:settings.muted}} onPress={()=>patchGroup({muted:!settings.muted})}><Text style={{color:palette.green}}>Mute group: {settings.muted?'On':'Off'}</Text></Pressable>
          <Text style={{...typography.caption,color:palette.muted}}>Session preview only. Members are not invited, roles are not verified and permissions are not enforced. Free text-only; premium image sharing; no audio.</Text>
        </ScrollView> : currentThread ? <>
          <Pressable accessibilityRole="button" onPress={()=>setThread(null)}><Text style={{color:palette.green}}>‹ Back to inbox</Text></Pressable>
          <Text style={{...typography.caption,color:palette.muted}}>{currentThread.group?'Group':'Direct'} · Private session preview · Nothing sent</Text>
          {currentThread.group&&<Pressable onPress={()=>setGroupInfo(true)}><Text style={{color:palette.green}}>Group information · Members & permissions</Text></Pressable>}
          {currentThread.group&&threadMessages.some(m=>m.id===settings.pinned)&&<View style={{backgroundColor:palette.sage,padding:10,borderRadius:10}}><Text style={{color:palette.green}}>Pinned draft</Text><Text numberOfLines={2} style={{color:palette.forest}}>{threadMessages.find(m=>m.id===settings.pinned)?.body}</Text></View>}
          <ScrollView style={{maxHeight:260}} contentContainerStyle={{gap:10,paddingVertical:8}} keyboardShouldPersistTaps="handled">
            <View style={{alignSelf:'flex-end',maxWidth:'90%',backgroundColor:palette.sage,padding:12,borderRadius:14}}><Text style={{color:palette.forest}}>{currentThread.body}</Text><Text style={{color:palette.muted,fontSize:11}}>Original draft</Text></View>
            {threadMessages.map(m=><View key={m.id} style={{alignSelf:'flex-end',maxWidth:'95%',backgroundColor:palette.sage,padding:12,borderRadius:14,gap:6}}>
              {m.replyTo!==undefined&&<Text numberOfLines={2} style={{color:palette.muted,fontSize:12}}>Replying to: {threadMessages.find(x=>x.id===m.replyTo)?.body??'Removed draft'}</Text>}
              <Text style={{color:palette.forest}}>{m.body}</Text>
              <Text style={{color:palette.muted,fontSize:11}}>Unsent draft {m.reaction??''}</Text>
              <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
                {currentThread.group&&<Pressable onPress={()=>patchGroup({pinned:settings.pinned===m.id?undefined:m.id})}><Text style={{color:palette.green}}>{settings.pinned===m.id?"Unpin":"Pin"}</Text></Pressable>}
                <Pressable onPress={()=>{setReplyTo(m.id);setEditReply(null);setReplyText('')}}><Text style={{color:palette.green}}>Reply</Text></Pressable>
                <Pressable onPress={()=>{setEditReply(m.id);setReplyTo(undefined);setReplyText(m.body)}}><Text style={{color:palette.green}}>Edit</Text></Pressable>
                <Pressable onPress={()=>{updateThread(items=>items.filter(x=>x.id!==m.id));if(editReply===m.id){setEditReply(null);setReplyText('')}if(replyTo===m.id)setReplyTo(undefined)}}><Text style={{color:palette.danger}}>Discard</Text></Pressable>
              </View>
              <View style={{flexDirection:'row',gap:14}}>{['❤️','😂','👏','📚'].map(e=><Pressable key={e} accessibilityLabel={'React '+e} onPress={()=>updateThread(items=>items.map(x=>x.id===m.id?{...x,reaction:x.reaction===e?undefined:e}:x))}><Text style={{fontSize:18}}>{e}</Text></Pressable>)}</View>
            </View>)}
          </ScrollView>
          {(replyTo!==undefined||editReply!==null)&&<Pressable onPress={()=>{setReplyTo(undefined);setEditReply(null);setReplyText('')}}><Text style={{color:palette.green}}>{editReply!==null?'Editing draft':'Replying to draft'} · Cancel ×</Text></Pressable>}
          {attachmentMenu&&<View style={{padding:10,backgroundColor:palette.sage,borderRadius:12,gap:8}}><Text style={{color:palette.muted}}>{premiumMessaging?'Image sharing':'Image sharing · Premium only'}</Text>{premiumMessaging&&<Pressable accessibilityRole="switch" accessibilityState={{checked:viewOnce}} onPress={()=>setViewOnce(v=>!v)}><Text style={{color:palette.green}}>View once: {viewOnce?'On':'Off'}</Text></Pressable>}<Text style={{...typography.caption,color:palette.muted}}>Image uploads are not connected. Downloads are not offered.</Text></View>}
          <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
            <Pressable accessibilityLabel="Image sharing options" onPress={()=>setAttachmentMenu(v=>!v)}><Ionicons name="attach-outline" size={26} color={palette.green}/></Pressable>
            <TextInput accessibilityLabel="Conversation draft" placeholder="Write a draft…" placeholderTextColor={palette.muted} value={replyText} onChangeText={setReplyText} multiline maxLength={2000} style={[inputStyle,{flex:1,maxHeight:100}]}/>
            <Pressable accessibilityLabel="Save unsent draft" disabled={!replyText.trim()} onPress={addReply}><Ionicons name="checkmark-circle-outline" size={28} color={replyText.trim()?palette.green:palette.muted}/></Pressable>
          </View>
        </> : privacy ? <ScrollView style={{maxHeight:420}} contentContainerStyle={{gap:14}}>
          <Pressable accessibilityRole="button" onPress={()=>setPrivacy(false)}><Text style={{color:palette.green}}>‹ Back to inbox</Text></Pressable>
          <Text style={{...typography.heading,color:palette.forest}}>Who can request a conversation?</Text>
          {['Everyone','Followers','Nobody'].map(v=><Pressable key={v} accessibilityRole="radio" accessibilityState={{checked:requests===v}} onPress={()=>setRequests(v)} style={{padding:12,borderRadius:12,backgroundColor:palette.sage,flexDirection:'row',justifyContent:'space-between'}}><Text style={{color:palette.forest}}>{v}</Text><Ionicons name={requests===v?'radio-button-on':'radio-button-off'} size={20} color={palette.green}/></Pressable>)}
          {([{label:'Read receipts',value:receipts,change:setReceipts},{label:'Show online status',value:online,change:setOnline},{label:'Allow group invitations',value:invites,change:setInvites}]).map(item=><Pressable key={item.label} accessibilityRole="switch" accessibilityState={{checked:item.value}} onPress={()=>item.change(!item.value)} style={{padding:12,borderRadius:12,backgroundColor:palette.sage,flexDirection:'row',justifyContent:'space-between'}}><Text style={{color:palette.forest}}>{item.label}</Text><Ionicons name={item.value?'toggle':'toggle-outline'} size={26} color={palette.green}/></Pressable>)}
          <Text style={{...typography.caption,color:palette.muted}}>Session preview only. These choices do not yet enforce permissions or change account settings.</Text>
        </ScrollView> : compose ? <>
          <Pressable accessibilityRole="button" onPress={() => setCompose(false)}><Text style={{ color: palette.green }}>‹ Back to inbox</Text></Pressable>
          <View style={{flexDirection:"row",gap:12}}>{[false,true].map(g=><Pressable key={String(g)} accessibilityRole="button" accessibilityState={{selected:group===g}} onPress={()=>setGroup(g)} style={{padding:10,borderRadius:12,backgroundColor:group===g?palette.greenFill:palette.sage}}><Text style={{color:group===g?"#FFFFFF":palette.forest}}>{g?"Group draft":"Direct message"}</Text></Pressable>)}</View>
          <TextInput accessibilityLabel={group?"Group name":"Recipient username"} placeholder={group?"Group name":"Recipient username"} placeholderTextColor={palette.muted} value={recipient} onChangeText={setRecipient} autoCapitalize="none" style={inputStyle} maxLength={80}/>
          {group&&<TextInput accessibilityLabel="Proposed members" placeholder="Member usernames, separated by commas" placeholderTextColor={palette.muted} value={members} onChangeText={setMembers} style={inputStyle} maxLength={500}/>}
          <TextInput accessibilityLabel="Message draft" placeholder="Write a message…" placeholderTextColor={palette.muted} value={draft} onChangeText={setDraft} multiline maxLength={2000} style={[inputStyle,{height:100,textAlignVertical:'top'}]}/>
          <Text style={{color:palette.muted,textAlign:'right'}}>{draft.length}/2000</Text>
          <Pressable accessibilityRole="button" disabled={!recipient.trim()||!draft.trim()} onPress={saveDraft} style={{padding:12,borderRadius:12,backgroundColor:palette.greenFill,opacity:recipient.trim()&&draft.trim()?1:0.5}}><Text style={{color:"#FFFFFF",textAlign:"center"}}>Save session draft</Text></Pressable>
          <View style={{padding:12,borderRadius:12,backgroundColor:palette.sage,opacity:0.65}}><Text style={{color:palette.muted,textAlign:'center'}}>Send unavailable</Text></View>
        </> : <>
          <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
            <TextInput accessibilityLabel="Search conversations" placeholder="Search conversations" placeholderTextColor={palette.muted} value={search} onChangeText={setSearch} style={[inputStyle,{flex:1}]}/>
            <Pressable accessibilityRole="button" accessibilityLabel="Messaging privacy" onPress={()=>setPrivacy(true)} style={{padding:12,backgroundColor:palette.sage,borderRadius:12}}><Ionicons name="settings-outline" size={22} color={palette.green}/></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="New message" onPress={openNew} style={{padding:12,backgroundColor:palette.sage,borderRadius:12}}><Ionicons name="create-outline" size={22} color={palette.green}/></Pressable>
          </View>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
            {filters.map(f=><Pressable key={f} accessibilityRole="button" accessibilityState={{selected:filter===f}} onPress={()=>setFilter(f)} style={{paddingHorizontal:12,paddingVertical:8,borderRadius:18,backgroundColor:filter===f?palette.greenFill:palette.sage}}><Text style={{color:filter===f?'#FFFFFF':palette.forest,fontSize:13}}>{f}</Text></Pressable>)}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:300}} contentContainerStyle={{alignItems:'center',paddingVertical:40,gap:12}}>
            {visibleDrafts.length>0?visibleDrafts.map(d=><View key={d.id} style={{width:"100%",padding:12,borderRadius:12,backgroundColor:palette.sage,gap:6}}><Pressable onPress={()=>{setEditing(d.id);setRecipient(d.recipient);setDraft(d.body);setGroup(d.group);setMembers(d.members);setCompose(true)}}><Text style={{...typography.heading,color:palette.forest}}>{d.recipient}</Text><Text numberOfLines={2} style={{color:palette.muted}}>{d.body}</Text><Text style={{color:palette.green,fontSize:12}}>{d.group?"Group":"Direct"} · Unsent session draft</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>openThread(d.id)}><Text style={{color:palette.green}}>Open conversation preview</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>{setDrafts(old=>old.filter(x=>x.id!==d.id));setReplies(old=>{const next={...old};delete next[d.id];return next;})}}><Text style={{color:palette.danger}}>Discard draft</Text></Pressable></View>):<>
            <Ionicons name="chatbubbles-outline" size={36} color={palette.green}/>
            <Text style={{...typography.heading,color:palette.forest,textAlign:'center'}}>{search.trim()?'No conversations found':empty}</Text>
            <Text style={{...typography.caption,color:palette.muted,textAlign:'center'}}>{filter==="Requests"?"Requests from people outside your permitted contacts will require server-side permission checks. No requests are connected yet.":"Conversations will appear here when messaging is connected."}</Text></>}
          </ScrollView>
        </>}
      </View>
    </ReaderDialog>
  );
}

export function DirectMessagesDialog(props:{onClose:()=>void;premiumMessaging?:boolean}) {
  return javaMode?<LiveMessagesDialog onClose={props.onClose}/>:<PreviewMessagesDialog {...props}/>;
}
