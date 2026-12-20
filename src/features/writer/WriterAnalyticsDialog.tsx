import {Ionicons} from '@expo/vector-icons';
import {useEffect,useRef,useState} from 'react';
import {Pressable,ScrollView,Text,View} from 'react-native';
import {useApp} from '../../app/AppProvider';
import {javaRequest} from '../../data/javaCloud';
import {Button,row} from '../../shared/design/Controls';
import {useAppTheme} from '../../shared/design/AppTheme';
import {ReaderDialog} from '../reader/ReaderDialog';

type Book={id:string;title:string;status:string};
type Analytics={uniqueReaders:number|null;readerDays:number|null;votes:number;comments:number;lowSampleSuppressed:boolean;from:string;to:string};
type Chapter={chapterId:string;ordinal:number;title:string;uniqueReaders:number|null;openingChapterCohort:number|null;cohortReached:number|null;cohortReachPercent:number|null;votes:number;comments:number;lowSampleSuppressed:boolean};
const pageSize=20;
const errorText=(e:unknown)=>e instanceof Error?e.message:String(e);
function range(days:number){const end=new Date();const start=new Date(end);start.setUTCDate(start.getUTCDate()-days+1);return {from:start.toISOString().slice(0,10),to:end.toISOString().slice(0,10)}}
export function WriterAnalyticsDialog({onClose,initialBook}:{onClose:()=>void;initialBook?:Book}){
  const {cloud}=useApp();const token=cloud.session?.token;const {colors:c}=useAppTheme();
  const [books,setBooks]=useState<Book[]>([]);const [selected,setSelected]=useState<Book|undefined>(initialBook);const [period,setPeriod]=useState(30);const [dates,setDates]=useState(()=>range(30));
  const [bookBusy,setBookBusy]=useState(false);const [bookMore,setBookMore]=useState(false);const [bookError,setBookError]=useState('');
  const [data,setData]=useState<Analytics>();const [chapters,setChapters]=useState<Chapter[]>([]);const [busy,setBusy]=useState(false);const [more,setMore]=useState(false);const [error,setError]=useState('');const [reload,setReload]=useState(0);
  const bookEpoch=useRef(0);const detailEpoch=useRef(0);
  async function loadBooks(next=false){
    const id=++bookEpoch.current;setBookBusy(true);setBookError('');
    try{const last=books[books.length-1];const items=await javaRequest<Book[]>('/writer/books?limit='+pageSize+(next&&last?'&after='+last.id:''),token);if(id===bookEpoch.current){setBooks(old=>next?[...old,...items.filter(b=>!old.some(v=>v.id===b.id))]:items);setBookMore(items.length===pageSize)}}
    catch(e){if(id===bookEpoch.current)setBookError(errorText(e))}finally{if(id===bookEpoch.current)setBookBusy(false)}
  }
  useEffect(()=>{setBooks([]);setBookMore(false);if(token)void loadBooks();return()=>{bookEpoch.current++}},[token]);
  async function loadDetails(next=false){
    if(!selected||!token)return;const id=++detailEpoch.current;setBusy(true);setError('');
    const path='/writer/books/'+selected.id+'/analytics';const q=new URLSearchParams(dates);const last=chapters[chapters.length-1];
    try{
      const [summary,items]=await Promise.all([next?Promise.resolve(undefined):javaRequest<Analytics>(path+'?'+q.toString(),token),javaRequest<Chapter[]>(path+'/chapters?'+q.toString()+'&limit='+pageSize+(next&&last?'&afterOrdinal='+last.ordinal:''),token)]);
      if(id===detailEpoch.current){if(summary)setData(summary);setChapters(old=>next?[...old,...items.filter(v=>!old.some(x=>x.chapterId===v.chapterId))]:items);setMore(items.length===pageSize)}
    }catch(e){if(id===detailEpoch.current)setError(errorText(e))}finally{if(id===detailEpoch.current)setBusy(false)}
  }
  useEffect(()=>{setData(undefined);setChapters([]);setError('');setMore(false);if(selected&&token)void loadDetails();return()=>{detailEpoch.current++}},[selected?.id,token,dates.from,dates.to,reload]);
  const panel={padding:14,borderRadius:16,backgroundColor:c.surface,borderWidth:1,borderColor:c.border,gap:10};
  function metric(label:string,value:number|null|undefined){
    return <View key={label} style={{flex:1,minWidth:128,padding:12,borderRadius:12,borderWidth:1,borderColor:c.border,backgroundColor:c.background,gap:6}}><Text style={{color:c.ink,fontSize:24,fontWeight:'700'}}>{value==null?'—':value.toLocaleString()}</Text><Text style={{color:c.muted,fontSize:12}}>{label}</Text></View>
  }
  function percent(value:number){return <View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:value}} style={{height:8,borderRadius:8,backgroundColor:c.border,overflow:'hidden'}}><View style={{height:8,width:`${value}%`,backgroundColor:c.accent,borderRadius:8}}/></View>}
  return <ReaderDialog title="Writer analytics" onClose={onClose} wide>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:14,paddingBottom:8}}>
      {!token?<Text style={{color:c.muted}}>Sign in to view your own stories' analytics.</Text>:!selected?<>
        <Text style={{color:c.ink,fontSize:18,fontWeight:'700'}}>Choose a story</Text>
        <Text style={{color:c.muted}}>Performance data is available only for your own cloud manuscripts.</Text>
        {books.map(b=><Pressable key={b.id} accessibilityRole="button" accessibilityLabel={'View analytics for '+b.title} onPress={()=>setSelected(b)} style={[panel,{flexDirection:'row',alignItems:'center'}]}><View style={{flex:1,gap:3}}><Text style={{color:c.ink,fontWeight:'700'}}>{b.title}</Text><Text style={{color:c.muted}}>{b.status==='published'?'Published':'Draft / unpublished'}</Text></View><Ionicons name="chevron-forward" size={18} color={c.accent}/></Pressable>)}
        {bookBusy&&<Text style={{color:c.muted}}>Loading manuscripts…</Text>}
        {!bookBusy&&!bookError&&!books.length&&<Text style={{color:c.muted}}>No cloud manuscripts yet.</Text>}
        {!!bookError&&<Text accessibilityRole="alert" style={{color:c.ink}}>{bookError}</Text>}
        {bookMore&&<Button secondary label="Load more manuscripts" onPress={()=>void loadBooks(true)} disabled={bookBusy}/>}
        {!!bookError&&<Button secondary label="Retry manuscripts" onPress={()=>void loadBooks()} disabled={bookBusy}/>}
      </>:<>
        <Button secondary label="Choose another story" onPress={()=>setSelected(undefined)}/>
        <Text accessibilityRole="header" style={{fontSize:21,fontWeight:'700',color:c.ink}}>{selected.title}</Text>
        <View style={row}>{[7,30,90].map(n=><Pressable key={n} accessibilityRole="button" accessibilityLabel={'Last '+n+' days'} accessibilityState={{selected:period===n}} onPress={()=>{setPeriod(n);setDates(range(n))}} style={{borderWidth:1,borderColor:period===n?c.accent:c.border,backgroundColor:period===n?c.accentSoft:c.surface,borderRadius:20,minHeight:42,paddingHorizontal:14,justifyContent:'center'}}><Text style={{color:period===n?c.accent:c.ink,fontWeight:'600'}}>{n} days</Text></Pressable>)}</View>
        <Text style={{color:c.muted}}>{dates.from} – {dates.to} (UTC)</Text>
        {data&&<>
          <View style={panel}><Text style={{color:c.ink,fontSize:17,fontWeight:'700'}}>Story performance</Text>
            <View style={row}>{metric('Unique readers',data.uniqueReaders)}{metric('Reader-days',data.readerDays)}{metric('Chapter votes',data.votes)}{metric('Comments',data.comments)}</View>
            {data.lowSampleSuppressed&&<Text style={{color:c.muted}}>Audience metrics appear after at least five different readers record progress.</Text>}
            <Text style={{color:c.muted}}>Reader-days count active reader/date pairs, not minutes read. Votes and comments are recorded interactions, not impressions.</Text>
          </View>
          <View style={panel}><Text style={{color:c.ink,fontSize:17,fontWeight:'700'}}>Chapter engagement & audience reach</Text><Text style={{color:c.muted}}>Opening-chapter cohort reach: share of readers who recorded progress in the opening chapter and reached this chapter on the same or a later day in the selected period. Small groups are hidden. Data begins when chapter tracking is enabled.</Text></View>
          {chapters.map(ch=><View key={ch.chapterId} style={panel}>
            <Text style={{fontSize:16,fontWeight:'700',color:c.ink}}>{ch.ordinal}. {ch.title}</Text>
            <View style={row}>{metric('Readers',ch.uniqueReaders)}{metric('Votes',ch.votes)}{metric('Comments',ch.comments)}</View>
            {ch.cohortReachPercent!=null?<><View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Text style={{color:c.muted}}>Opening cohort reach</Text><Text style={{color:c.accent,fontWeight:'700'}}>{ch.cohortReachPercent}%</Text></View>{percent(ch.cohortReachPercent)}<Text style={{color:c.muted}}>{ch.cohortReached} of {ch.openingChapterCohort} qualifying readers</Text></>:<Text style={{color:c.muted}}>Opening cohort reach unavailable — insufficient qualifying audience.</Text>}
          </View>)}
          {!busy&&!chapters.length&&<Text style={{color:c.muted}}>No published chapters available for analytics.</Text>}
          {more&&<Button secondary label="Load more chapters" disabled={busy} onPress={()=>void loadDetails(true)}/>}
        </>}
        {busy&&<Text accessibilityLiveRegion="polite" style={{color:c.muted}}>Loading story analytics…</Text>}
        {!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}
        <Button secondary label="Refresh analytics" onPress={()=>{setDates(range(period));setReload(v=>v+1)}} disabled={busy}/>
        <View style={[panel,{flexDirection:'row',alignItems:'center'}]}><Ionicons name="shield-checkmark-outline" color={c.accent} size={22}/><Text style={{color:c.muted,flex:1}}>Aggregate reporting only. Your readers’ names, private libraries, highlights and reading timelines are not shown.</Text></View>
      </>}
    </ScrollView>
  </ReaderDialog>
}
