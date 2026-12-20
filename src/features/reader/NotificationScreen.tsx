import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { useApp } from '../../app/AppProvider';
import {javaMode} from '../../data/javaCloud';
import {LiveNotificationScreen} from '../profile/LiveAccountPanels';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';
import { Screen } from '../../shared/design/Screen';
import { spacing, typography } from '../../shared/design/theme';

const categories = ['All','Unread','Book updates','Followers','Comments','Awards','Messages','Mentions','Community','Account'] as const;
type Category = typeof categories[number];
const channels=['In-app','Push','Email'] as const;
type Channel=typeof channels[number];
const topics=['Chapter releases','New followers','Comment replies','Awards','Direct messages','Group messages','Mentions','Community activity','Subscription and account updates','Promotions'] as const;
type Topic=typeof topics[number];

function PreviewNotificationScreen() {
  const { readerSettings } = useApp();
  const { colors } = useAppTheme();
  const styles = useStyles();
  const enabled = readerSettings.inAppNotifications;
  const [category,setCategory]=useState<Category>('All');
  const [showPreferences,setShowPreferences]=useState(false);
  const [frequency,setFrequency]=useState('Grouped');
  const [showChannels,setShowChannels]=useState(false);
  const [preferences,setPreferences]=useState<Partial<Record<Topic,Partial<Record<Channel,boolean>>>>>({});
  function isOn(topic:Topic,channel:Channel){return preferences[topic]?.[channel]??(topic!=='Promotions'&&channel==='In-app');}
  function change(topic:Topic,channel:Channel,value:boolean){setPreferences(old=>({...old,[topic]:{...old[topic],[channel]:value}}));}

  return (
    <Screen>
      <Text accessibilityRole="header" style={styles.title}>Notifications</Text>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:8,marginBottom:16}}>
        {categories.map(item=><Pressable key={item} accessibilityRole="button" accessibilityState={{selected:category===item}} onPress={()=>setCategory(item)} style={{paddingHorizontal:12,paddingVertical:9,borderRadius:18,backgroundColor:category===item?colors.accentFill:colors.accentSoft}}><Text style={{...typography.caption,color:category===item?'#FFFFFF':colors.ink}}>{item}</Text></Pressable>)}
      </View>
      <View style={styles.empty}>
        <View style={styles.icon}>
          <Ionicons name={enabled ? 'notifications-outline' : 'notifications-off-outline'} size={22} color={colors.accent} />
        </View>
        <Text style={styles.message}>{enabled ? (category==='All'?'No notifications yet':category==='Unread'?'No unread notifications':'No '+category.toLowerCase()+' notifications yet') : 'In-app notifications are off'}</Text>
        {!enabled && <Text style={styles.detail}>Turn them on in Profile → Settings → Notifications.</Text>}
        {enabled&&<Text style={styles.detail}>New activity will appear here when notification delivery is connected.</Text>}
      </View>
      <Pressable accessibilityRole="button" accessibilityState={{expanded:showPreferences}} onPress={()=>setShowPreferences(v=>!v)} style={{paddingVertical:16}}><Text style={{...typography.heading,color:colors.accent}}>Chapter release preferences {showPreferences?'−':'+'}</Text></Pressable>
      {showPreferences&&<View style={{gap:12,padding:16,borderRadius:16,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border}}>
        <Text style={{...typography.body,color:colors.ink}}>How often should chapter updates arrive?</Text>
        {['Instant','Grouped','Daily','Weekly','Off'].map(item=><Pressable key={item} accessibilityRole="radio" accessibilityState={{checked:frequency===item}} onPress={()=>setFrequency(item)} style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',padding:8}}><Text style={{color:colors.ink}}>{item}</Text><Ionicons name={frequency===item?'radio-button-on':'radio-button-off'} size={22} color={colors.accent}/></Pressable>)}
        <Text style={styles.detail}>Grouped updates combine consecutive releases for the same book within a 15-minute window. Different books stay separate.</Text>
        <Text style={styles.detail}>Example: 10 new chapters in one book → one notification.</Text>
        <Text style={styles.detail}>Session preview only. Account preferences, email, push delivery and release grouping are not connected yet.</Text>
      </View>}
      <Pressable accessibilityRole="button" accessibilityState={{expanded:showChannels}} onPress={()=>setShowChannels(v=>!v)} style={{paddingVertical:16}}><Text style={{...typography.heading,color:colors.accent}}>Notification channels {showChannels?'−':'+'}</Text></Pressable>
      {showChannels&&<View style={{gap:12,padding:16,borderRadius:16,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border}}>
        <Text style={styles.detail}>Choose how each type of activity should reach you. In-app notifications follow your existing account setting.</Text>
        {topics.map(topic=><View key={topic} style={{gap:8,paddingVertical:10,borderBottomWidth:1,borderBottomColor:colors.border}}>
          <Text style={{...typography.heading,color:colors.ink,fontSize:15}}>{topic}</Text>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:16}}>{channels.map(channel=><View key={channel} style={{alignItems:'center',gap:4}}><Text style={{...typography.caption,color:colors.muted}}>{channel}</Text><Switch accessibilityLabel={topic+' '+channel} value={channel==='In-app'&&!enabled?false:isOn(topic,channel)} disabled={channel==='In-app'&&!enabled} onValueChange={v=>change(topic,channel,v)} trackColor={{true:colors.accentFill,false:colors.border}}/></View>)}</View>
        </View>)}
        <Text style={styles.detail}>Promotions, push and email are off by default in this preview. Essential security notices may require separate delivery rules. These session preferences do not yet change account settings or send notifications.</Text>
      </View>}
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  title: { ...typography.display, color: colors.ink, marginBottom: spacing.lg },
  empty: {
    minHeight: 140, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.lg,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16,
  },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  message: { ...typography.heading, color: colors.ink, textAlign: 'center' },
  detail: { ...typography.body, color: colors.muted, textAlign: 'center' },
}));

export function NotificationScreen(){return javaMode?<LiveNotificationScreen/>:<PreviewNotificationScreen/>}
