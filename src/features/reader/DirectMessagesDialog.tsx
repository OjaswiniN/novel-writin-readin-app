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
  const inputStyle = { color: palette.forest, backgroundColor: palette.sage, borderRadius: 12, padding: 12, fontSize: 15 };
  const empty = filter === 'Groups' ? 'No group conversations' : filter === 'Requests' ? 'No message requests' : filter === 'Unread' ? 'No unread messages' : 'No conversations yet';
  return (
    <ReaderDialog title={compose ? 'New message' : 'Messages'} onClose={onClose}>
      <View style={{ gap: 12 }}>
        <Text style={{ ...typography.caption, color: palette.muted }}>Messaging preview · Delivery is not connected.</Text>
        {compose ? <>
          <Pressable accessibilityRole="button" onPress={() => setCompose(false)}><Text style={{ color: palette.green }}>‹ Back to inbox</Text></Pressable>
          <TextInput accessibilityLabel="Recipient username" placeholder="Recipient username" placeholderTextColor={palette.muted} value={recipient} onChangeText={setRecipient} autoCapitalize="none" style={inputStyle} maxLength={80}/>
          <TextInput accessibilityLabel="Message draft" placeholder="Write a message…" placeholderTextColor={palette.muted} value={draft} onChangeText={setDraft} multiline maxLength={2000} style={[inputStyle,{height:100,textAlignVertical:'top'}]}/>
          <Text style={{color:palette.muted,textAlign:'right'}}>{draft.length}/2000</Text>
          <View style={{padding:12,borderRadius:12,backgroundColor:palette.sage,opacity:0.65}}><Text style={{color:palette.muted,textAlign:'center'}}>Send unavailable</Text></View>
        </> : <>
          <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
            <TextInput accessibilityLabel="Search conversations" placeholder="Search conversations" placeholderTextColor={palette.muted} value={search} onChangeText={setSearch} style={[inputStyle,{flex:1}]}/>
            <Pressable accessibilityRole="button" accessibilityLabel="New message" onPress={()=>setCompose(true)} style={{padding:12,backgroundColor:palette.sage,borderRadius:12}}><Ionicons name="create-outline" size={22} color={palette.green}/></Pressable>
          </View>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
            {filters.map(f=><Pressable key={f} accessibilityRole="button" accessibilityState={{selected:filter===f}} onPress={()=>setFilter(f)} style={{paddingHorizontal:12,paddingVertical:8,borderRadius:18,backgroundColor:filter===f?palette.greenFill:palette.sage}}><Text style={{color:filter===f?'#FFFFFF':palette.forest,fontSize:13}}>{f}</Text></Pressable>)}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:300}} contentContainerStyle={{alignItems:'center',paddingVertical:40,gap:12}}>
            <Ionicons name="chatbubbles-outline" size={36} color={palette.green}/>
            <Text style={{...typography.heading,color:palette.forest,textAlign:'center'}}>{search.trim()?'No conversations found':empty}</Text>
            <Text style={{...typography.caption,color:palette.muted,textAlign:'center'}}>Conversations will appear here when messaging is connected.</Text>
          </ScrollView>
        </>}
      </View>
    </ReaderDialog>
  );
}
