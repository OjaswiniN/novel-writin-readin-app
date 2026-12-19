import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { typography } from '../../shared/design/theme';
import { ReaderDialog } from './ReaderDialog';
import { useAppTheme } from '../../shared/design/AppTheme';

const filters = ['All', 'Unread', 'Groups', 'Requests'] as const;
type Filter = typeof filters[number];

export function DirectMessagesDialog({ onClose }: { onClose: () => void }) {
  const { palette } = useAppTheme();
  const [filter, setFilter] = useState<Filter>('All');
  const [search, setSearch] = useState('');
  const [compose, setCompose] = useState(false);
  const [recipient, setRecipient] = useState('');
  const [draft, setDraft] = useState('');
  const [group, setGroup] = useState(false);
  const [members, setMembers] = useState('');
  const [drafts, setDrafts] = useState<{id:number; recipient:string; body:string; group:boolean; members:string}[]>([]);
  const [editing, setEditing] = useState<number|null>(null);
  const visibleDrafts = drafts.filter(d => (filter === 'All' || (filter === 'Groups' && d.group)) && (d.recipient+' '+d.body).toLowerCase().includes(search.trim().toLowerCase()));
  function openNew(){setEditing(null);setRecipient('');setDraft('');setMembers('');setGroup(false);setCompose(true);}
  function saveDraft(){if(!recipient.trim()||!draft.trim())return;const next={id:editing??Date.now(),recipient:recipient.trim(),body:draft.trim(),group,members};setDrafts(old=>[next,...old.filter(d=>d.id!==next.id)]);setCompose(false);setFilter('All');setSearch('');}
  const inputStyle = { color: palette.forest, backgroundColor: palette.sage, borderRadius: 12, padding: 12, fontSize: 15 };
  const empty = filter === 'Groups' ? 'No group conversations' : filter === 'Requests' ? 'No message requests' : filter === 'Unread' ? 'No unread messages' : 'No conversations yet';
  return (
    <ReaderDialog title={compose ? 'New message' : 'Messages'} onClose={onClose}>
      <View style={{ gap: 12 }}>
        <Text style={{ ...typography.caption, color: palette.muted }}>Messaging preview · Delivery is not connected.</Text>
        {compose ? <>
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
            <Pressable accessibilityRole="button" accessibilityLabel="New message" onPress={openNew} style={{padding:12,backgroundColor:palette.sage,borderRadius:12}}><Ionicons name="create-outline" size={22} color={palette.green}/></Pressable>
          </View>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
            {filters.map(f=><Pressable key={f} accessibilityRole="button" accessibilityState={{selected:filter===f}} onPress={()=>setFilter(f)} style={{paddingHorizontal:12,paddingVertical:8,borderRadius:18,backgroundColor:filter===f?palette.greenFill:palette.sage}}><Text style={{color:filter===f?'#FFFFFF':palette.forest,fontSize:13}}>{f}</Text></Pressable>)}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:300}} contentContainerStyle={{alignItems:'center',paddingVertical:40,gap:12}}>
            {visibleDrafts.length>0?visibleDrafts.map(d=><View key={d.id} style={{width:"100%",padding:12,borderRadius:12,backgroundColor:palette.sage,gap:6}}><Pressable onPress={()=>{setEditing(d.id);setRecipient(d.recipient);setDraft(d.body);setGroup(d.group);setMembers(d.members);setCompose(true)}}><Text style={{...typography.heading,color:palette.forest}}>{d.recipient}</Text><Text numberOfLines={2} style={{color:palette.muted}}>{d.body}</Text><Text style={{color:palette.green,fontSize:12}}>{d.group?"Group":"Direct"} · Unsent session draft</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>setDrafts(old=>old.filter(x=>x.id!==d.id))}><Text style={{color:palette.danger}}>Discard draft</Text></Pressable></View>):<>
            <Ionicons name="chatbubbles-outline" size={36} color={palette.green}/>
            <Text style={{...typography.heading,color:palette.forest,textAlign:'center'}}>{search.trim()?'No conversations found':empty}</Text>
            <Text style={{...typography.caption,color:palette.muted,textAlign:'center'}}>Conversations will appear here when messaging is connected.</Text></>}
          </ScrollView>
        </>}
      </View>
    </ReaderDialog>
  );
}
