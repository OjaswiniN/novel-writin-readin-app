import {Ionicons} from '@expo/vector-icons';
import {useEffect,useRef,useState} from 'react';
import {Pressable,ScrollView,Text,View} from 'react-native';
import {useApp} from '../../app/AppProvider';
import {javaRequest} from '../../data/javaCloud';
import {Button,Field,row} from '../../shared/design/Controls';
import {useAppTheme} from '../../shared/design/AppTheme';
import {ReaderDialog} from './ReaderDialog';

type Settings={weeklyGoalDays:number;timezone:string};
type Activity={today:string;weekStart:string;activeDaysThisWeek:number;settings:Settings;streak:{currentDays:number;longestDays:number;totalDays:number;timezone:string};booksWithProgress:number;savedBooks:number;highlights:number;bookmarks:number};
const iso=(d:Date)=>d.toISOString().slice(0,10);
const monthDate=(month:string)=>new Date(month+'-01T00:00:00Z');
function shiftMonth(month:string,delta:number){const date=monthDate(month);date.setUTCMonth(date.getUTCMonth()+delta);return iso(date).slice(0,7)}
function monthEnd(month:string){const date=monthDate(shiftMonth(month,1));date.setUTCDate(0);return iso(date)}
const errorText=(e:unknown)=>e instanceof Error?e.message:String(e);

export function ReadingActivityDialog({onClose}:{onClose:()=>void}){
  return <ReaderDialog title="Reading activity" onClose={onClose}><ScrollView keyboardShouldPersistTaps="handled"><ReadingActivityPanel/></ScrollView></ReaderDialog>
}
export function ReadingActivityPanel(){
  const {cloud}=useApp();const token=cloud.session?.token;const {colors:c,palette}=useAppTheme();
  const [completions,setCompletions]=useState<{completedChapters:number;completedBooks:number}>();
  const [summary,setSummary]=useState<Activity>();const [month,setMonth]=useState('');const [days,setDays]=useState<string[]>([]);
  const [settings,setSettings]=useState<Settings>();const [busy,setBusy]=useState(false);const [calendarBusy,setCalendarBusy]=useState(false);
  const [error,setError]=useState('');const [calendarError,setCalendarError]=useState('');const [notice,setNotice]=useState('');const [confirm,setConfirm]=useState(false);
  const [reload,setReload]=useState(0);const epoch=useRef(0);const lock=useRef(false);
  useEffect(()=>{
    const id=++epoch.current;setSummary(undefined);setCompletions(undefined);setSettings(undefined);setMonth('');setError('');setConfirm(false);setBusy(!!token);
    if(token)javaRequest<Activity>('/reader/activity',token).then(v=>{if(id===epoch.current){setSummary(v);setSettings(v.settings);setMonth(v.today.slice(0,7))}}).catch(e=>{if(id===epoch.current)setError(errorText(e))}).finally(()=>{if(id===epoch.current)setBusy(false)});
    if(token)void javaRequest<{completedChapters:number;completedBooks:number}>('/reader/activity/completions',token).then(v=>{if(id===epoch.current)setCompletions(v)}).catch(()=>{});
    return()=>{epoch.current++}
  },[token,reload]);
  useEffect(()=>{
    let current=true;setDays([]);setCalendarError('');setCalendarBusy(!!token&&!!month);
    if(token&&month)javaRequest<string[]>('/reader/streak/calendar?from='+month+'-01&to='+monthEnd(month),token).then(v=>{if(current)setDays(v)}).catch(e=>{if(current)setCalendarError(errorText(e))}).finally(()=>{if(current)setCalendarBusy(false)});
    return()=>{current=false}
  },[token,month,reload]);
  async function mutate(clear=false){
    if(lock.current||!token||!settings)return;lock.current=true;setBusy(true);setError('');setNotice('');const id=epoch.current;
    try{
      if(clear)await javaRequest('/reader/streak',token,'DELETE');
      else await javaRequest<Settings>('/reader/activity/settings',token,'PUT',{...settings,timezone:settings.timezone.trim()});
      if(id===epoch.current){setNotice(clear?'Reading activity cleared.':'Reading goal and timezone saved.');setConfirm(false);setReload(v=>v+1)}
    }catch(e){if(id===epoch.current)setError(errorText(e))}
    finally{lock.current=false;if(id===epoch.current)setBusy(false)}
  }
  const card={backgroundColor:c.surface,borderColor:c.border,borderWidth:1,borderRadius:16,padding:14,gap:12};
  function metric(value:number,label:string){return <View key={label} style={{flex:1,minWidth:104,padding:10,borderRadius:12,backgroundColor:c.background,gap:4}}><Text style={{fontSize:23,fontWeight:'700',color:c.ink}}>{value}</Text><Text style={{color:c.muted,fontSize:12}}>{label}</Text></View>}
  function chip(title:string,onPress:()=>void,selected=false,disabled=false){return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{selected,disabled}} onPress={onPress} disabled={disabled} style={{minHeight:40,paddingHorizontal:12,justifyContent:'center',borderColor:selected?c.accent:c.border,borderWidth:1,borderRadius:18,backgroundColor:selected?c.accentSoft:c.surface,opacity:disabled?0.5:1}}><Text style={{color:selected?c.accent:c.ink,fontWeight:'600'}}>{title}</Text></Pressable>}
  if(!token)return <Text style={{color:c.muted}}>Sign in to view your private reading activity.</Text>;
  if(!summary||!settings||!month)return <View style={{gap:12}}>{!!notice&&<Text style={{color:c.accent}}>{notice}</Text>}<Text accessibilityLiveRegion="polite" style={{color:c.muted}}>{busy?'Loading reading activity…':error||'Reading activity unavailable.'}</Text>{!busy&&<Button secondary label="Retry activity" onPress={()=>setReload(v=>v+1)}/>}</View>;
  const first=monthDate(month);const end=Number(monthEnd(month).slice(-2));const leading=(first.getUTCDay()+6)%7;
  const active=new Set(days);const cells=Array.from({length:Math.ceil((leading+end)/7)*7},(_,i)=>i-leading+1);
  const heading=first.toLocaleDateString(undefined,{month:'long',year:'numeric',timeZone:'UTC'});
  const goal=summary.settings.weeklyGoalDays,done=summary.activeDaysThisWeek;
  const changed=settings.weeklyGoalDays!==goal||settings.timezone!==summary.settings.timezone;
  return <View style={{gap:14}}>
    <View style={card}>
      <View style={{flexDirection:'row',alignItems:'center',gap:8}}><Ionicons name="lock-closed-outline" size={18} color={c.accent}/><Text style={{color:c.ink,fontSize:16,fontWeight:'700'}}>Only you can see this</Text></View>
      <Text style={{color:c.muted}}>An active day is a day with recorded reading progress. Reading days are not a measure of minutes read or book completion.</Text>
      <View style={row}>{metric(summary.streak.currentDays,'Current streak')}{metric(summary.streak.longestDays,'Longest streak')}{metric(summary.streak.totalDays,'Total active days')}</View>
    </View>
    <View style={card}>
      <Text style={{fontSize:17,fontWeight:'700',color:c.ink}}>Weekly reading goal</Text>
      <Text style={{color:c.muted}}>Week starting {summary.weekStart} · {done} {done===1?'active day':'active days'}</Text>
      {goal>0?<><View accessibilityRole="progressbar" accessibilityValue={{min:0,max:goal,now:Math.min(done,goal)}} style={{height:10,borderRadius:10,backgroundColor:c.border,overflow:'hidden'}}><View style={{height:10,width:`${Math.min(done/goal,1)*100}%`,backgroundColor:c.accent,borderRadius:10}}/></View><Text style={{color:c.ink,fontWeight:'600'}}>{done>=goal?'Goal reached!':`${goal-done} more ${goal-done===1?'day':'days'} to reach your goal`}</Text></>:<Text style={{color:c.muted}}>Set a goal to track your weekly reading habit.</Text>}
      <Text style={{color:c.ink,fontWeight:'600'}}>Choose reading days per week</Text>
      <View style={row}>{[0,1,2,3,4,5,6,7].map(n=><View key={n}>{chip(n===0?'Off':n+' '+(n===1?'day':'days'),()=>{setSettings({...settings,weeklyGoalDays:n});setNotice('')},settings.weeklyGoalDays===n,busy)}</View>)}</View>
    </View>
    <View style={card}>
      <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6}}>
        {chip('Previous month',()=>setMonth(m=>shiftMonth(m,-1)),false,calendarBusy)}
        <Text accessibilityRole="header" style={{color:c.ink,fontWeight:'700',flex:1,textAlign:'center'}}>{heading}</Text>
        {chip('Next month',()=>setMonth(m=>shiftMonth(m,1)),false,calendarBusy||month>=summary.today.slice(0,7))}
      </View>
      <View style={{flexDirection:'row',flexWrap:'wrap',width:'100%'}}>
        {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><View key={d} style={{width:'14.2857%',alignItems:'center',paddingVertical:6}}><Text style={{color:c.muted,fontSize:11}}>{d}</Text></View>)}
        {cells.map((d,i)=>{
          const valid=d>=1&&d<=end;const date=month+'-'+String(d).padStart(2,'0');const read=valid&&active.has(date),today=valid&&date===summary.today,future=valid&&date>summary.today;
          return <View key={i} accessible={valid} accessibilityLabel={valid?date+(read?' active reading day':future?' future day':' no recorded activity'):undefined} style={{width:'14.2857%',alignItems:'center',minHeight:42,justifyContent:'center'}}>{valid&&<View style={{width:32,height:32,borderRadius:16,alignItems:'center',justifyContent:'center',backgroundColor:read?c.accent:c.surface,borderWidth:today?1:0,borderColor:palette.gold,opacity:future?0.4:1}}><Text style={{color:read?c.background:c.ink,fontWeight:today||read?'700':'400'}}>{d}</Text></View>}</View>
        })}
      </View>
      {calendarBusy?<Text style={{color:c.muted}}>Loading calendar…</Text>:calendarError?<Text accessibilityRole="alert" style={{color:c.ink}}>{calendarError}</Text>:<Text style={{color:c.muted}}>{days.length} active {days.length===1?'day':'days'} this month · filled circles mark reading days.</Text>}
    </View>
    <View style={card}><Text style={{color:c.ink,fontSize:17,fontWeight:'700'}}>Your reading collection</Text><View style={row}>{metric(summary.booksWithProgress,'Books with progress')}{metric(summary.savedBooks,'Saved books')}{metric(summary.highlights,'Highlights')}{metric(summary.bookmarks,'Bookmarks')}{completions&&<>{metric(completions.completedChapters,'Chapters completed')}{metric(completions.completedBooks,'Books completed')}</>}</View></View>
    <View style={card}>
      <Text style={{color:c.ink,fontWeight:'700'}}>Calendar timezone</Text>
      <Field label="Timezone" value={settings.timezone} onChangeText={timezone=>{setSettings({...settings,timezone});setNotice('')}} editable={!busy} autoCapitalize="none" maxLength={80} placeholder="Asia/Kolkata"/>
      <Button secondary label="Use device timezone" disabled={busy} onPress={()=>{const timezone=Intl.DateTimeFormat().resolvedOptions().timeZone;if(timezone){setSettings({...settings,timezone});setNotice('')}}}/>
      <Text style={{color:c.muted}}>Changing timezone affects future reading days, not previously recorded dates.</Text>
      <Button label="Save reading goal" disabled={busy||!changed||!settings.timezone.trim()} onPress={()=>void mutate()}/>
      {!!notice&&<Text accessibilityLiveRegion="polite" style={{color:c.accent}}>{notice}</Text>}
      {!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}
    </View>
    <View style={card}><Text style={{color:c.ink,fontWeight:'700'}}>Manage activity</Text><Text style={{color:c.muted}}>Clear your streak and activity calendar without deleting books, reading progress or highlights. Future reading starts a new streak.</Text>
      {confirm?<><Text style={{color:c.ink,fontWeight:'600'}}>This cannot be undone.</Text><Button label="Confirm clear activity" disabled={busy} onPress={()=>void mutate(true)}/><Button secondary label="Cancel" disabled={busy} onPress={()=>setConfirm(false)}/></>:<Button secondary label="Clear reading activity" disabled={busy} onPress={()=>setConfirm(true)}/>}
      <Button secondary label="Refresh activity" disabled={busy} onPress={()=>{setNotice('');setReload(v=>v+1)}}/>
    </View>
  </View>
}
