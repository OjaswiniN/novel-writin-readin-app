import {useEffect,useState} from 'react';
import {Text,View,Pressable,Platform} from 'react-native';
import {useApp} from '../../app/AppProvider';
import {useAppTheme} from '../../shared/design/AppTheme';
import {Button,Field} from '../../shared/design/Controls';
import {enableOfflineLaunch,offlineLaunchEnabled,offlineLaunchSupported,clearOfflineLaunch} from '../../data/offlineLaunch';
import {fetchProgress,javaRequest,type ChapterSummary,type ServerChapter} from '../../data/javaCloud';
import {CHAPTER_LIMIT,cacheChapter,defaultPrefs,discardProgress,offlineSettings,offlineState,removeDownload,setOfflineSettings,storageBytes,syncOfflineProgress,wifiKnown,type Download,type OfflineSettings,type OfflineState} from '../../data/offlineReading';
import {pendingAnnotations,syncOfflineAnnotations,refreshAnnotations,discardAnnotation} from '../../data/offlineAnnotations';
import type {Book} from '../../shared/types/domain';
import {LiveReadingRoom} from './LiveReadingRoom';

export function LiveOfflineDownloads({books}:{books:Book[]}){
 const {cloud}=useApp();
 const {colors,palette}=useAppTheme();
 const id=cloud.session?.id,token=cloud.session?.token;
 const [prefs,setPrefs]=useState<OfflineSettings>(defaultPrefs);
 const [state,setState]=useState<OfflineState>();
 const [annotationQueue,setAnnotationQueue]=useState<Awaited<ReturnType<typeof pendingAnnotations>>>([]);
 const [busy,setBusy]=useState(false);
 const [launch,setLaunch]=useState(()=>offlineLaunchEnabled(id));
 const [phrase,setPhrase]=useState('');
 const [confirmPhrase,setConfirmPhrase]=useState('');
 const [message,setMessage]=useState('');
 const [choice,setChoice]=useState<Book>();
 const [chapters,setChapters]=useState<ChapterSummary[]>([]);
 const [reading,setReading]=useState<Download>();
 async function reload(){if(id){const [s,q]=await Promise.all([offlineState(id),pendingAnnotations(id)]);setState(s);setAnnotationQueue(q)}}
 useEffect(()=>{
  let active=true;setState(undefined);setChoice(undefined);setChapters([]);setReading(undefined);
  if(!id||!token)return;
  Promise.all([offlineSettings(id),offlineState(id),pendingAnnotations(id)]).then(([p,s,q])=>{if(active){setPrefs(p);setState(s);setAnnotationQueue(q)}if(!p.offline)void Promise.all([syncOfflineProgress(id,token),syncOfflineAnnotations(id,token)]).then(([v,a])=>{if(active){setState(v);setAnnotationQueue(a)}}).catch(()=>{})}).catch(e=>{if(active)setMessage(String(e))});
  function online(){if(id&&token)void Promise.all([syncOfflineProgress(id,token),syncOfflineAnnotations(id,token)]).then(([v,a])=>{if(active){setState(v);setAnnotationQueue(a)}}).catch(()=>{})}
  if(typeof window!=='undefined')window.addEventListener('online',online);
  return()=>{active=false;if(typeof window!=='undefined')window.removeEventListener('online',online)};
 },[id,token]);
 async function run(action:()=>Promise<void>){
  if(busy||!id||!token)return;
  setBusy(true);setMessage('');
  try{await action();await reload()}catch(e){setMessage(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
 }
 async function toggle(field:keyof OfflineSettings){
  if(!id||!token)return;
  await run(async()=>{const p={...prefs,[field]:!prefs[field]};await setOfflineSettings(id,p);setPrefs(p);
   if(p.offline){setChoice(undefined);setChapters([])}
   else if(field==='offline'){await Promise.all([syncOfflineProgress(id,token),syncOfflineAnnotations(id,token)]);void cloud.refresh()}
  });
 }
 async function browse(book:Book){
  if(!token)return;
  await run(async()=>{setChoice(undefined);setChapters([]);const list=await javaRequest<ChapterSummary[]>('/reader/books/'+book.id+'/chapters',token);setChoice(book);setChapters(list)});
 }
 async function download(book:Book,chapter:ChapterSummary){
  if(!id||!token)return;
  await run(async()=>{
   const [body,p]=await Promise.all([javaRequest<ServerChapter>('/reader/books/'+book.id+'/chapters/'+chapter.id,token),fetchProgress(book.id,token)]);
   await cacheChapter(id,book,body,p??null);
   await refreshAnnotations(id,{bookId:book.id,chapterId:body.id,chapterRevision:body.revision},token).catch(()=>{});
   setMessage('Chapter downloaded.');
  });
 }
 const card={backgroundColor:palette.panel,borderWidth:1,borderColor:palette.line,borderRadius:14,padding:14,gap:8};
 const title={color:palette.forest,fontWeight:'700' as const,fontSize:16};
 const muted={color:palette.muted,fontSize:13};
 if(!state||!id||!token)return <Text style={muted}>{message||'Loading downloads…'}</Text>;
 const entries=Object.entries(state.pending);
 return <View style={{gap:12}}>
  <View style={card}>
   <Text style={title}>Offline storage</Text>
   <Text style={{color:palette.green,fontSize:24,fontWeight:'700'}}>{state.downloads.length} / {CHAPTER_LIMIT} chapters</Text>
   <View style={{height:7,backgroundColor:palette.line,borderRadius:4,overflow:'hidden'}}><View style={{height:7,width:(100*state.downloads.length/CHAPTER_LIMIT)+'%' as `${number}%`,backgroundColor:palette.greenFill}}/></View>
   <Text style={muted}>{(storageBytes(state)/1024).toFixed(1)} KB used · Free plan · Stored on this device</Text>
   {([{key:'offline',label:'Offline mode',detail:'Read downloaded chapters without a connection.'},{key:'automatic',label:'Automatic downloads',detail:'Save chapters as you open them, up to the limit.'},{key:'wifi',label:'Wi-Fi only',detail:wifiKnown()?'Automatic downloads use Wi-Fi or Ethernet.':'If connection type is unknown, automatic downloads pause.'}] as const).map(o=><Pressable key={o.key} disabled={busy} accessibilityRole="switch" accessibilityLabel={o.label} aria-checked={prefs[o.key]} accessibilityState={{checked:prefs[o.key]}} onPress={()=>void toggle(o.key)} style={{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:10,borderTopWidth:1,borderTopColor:palette.line}}><View style={{flex:1}}><Text style={title}>{o.label}</Text><Text style={muted}>{o.detail}</Text></View><Text style={{color:palette.green,fontWeight:'700'}}>{prefs[o.key]?'On':'Off'}</Text></Pressable>)}
  </View>
  {Platform.OS==='web'&&offlineLaunchSupported()&&<View style={card}><Text style={title}>Open Taleo offline after closing</Text><Text style={muted}>Optional device passphrase. Access downloaded chapters for 7 days without signing in. No cloud login token is saved; device storage is not encrypted.</Text>{launch?<><Text style={muted}>Offline launch enabled</Text><Button secondary label="Disable offline launch" onPress={()=>{clearOfflineLaunch(id);setLaunch(false)}}/></>:<><Field label="Choose device passphrase" secureTextEntry value={phrase} onChangeText={setPhrase} maxLength={128} autoCapitalize="none"/><Field label="Confirm device passphrase" secureTextEntry value={confirmPhrase} onChangeText={setConfirmPhrase} maxLength={128} autoCapitalize="none"/><Button label="Enable offline launch" disabled={busy||phrase.length<8||phrase!==confirmPhrase} onPress={()=>void run(async()=>{await enableOfflineLaunch(id,phrase);setPhrase('');setConfirmPhrase('');setLaunch(true)})}/></>}</View>}
  <View style={card}><Text style={title}>Reading progress</Text>
    <Text style={muted}>{entries.length?entries.length+' book(s) with unsynced progress':'No pending progress'}</Text>
    <Button secondary label="Sync now" disabled={busy||prefs.offline} onPress={()=>void run(async()=>{const [s,q]=await Promise.all([syncOfflineProgress(id,token),syncOfflineAnnotations(id,token)]);setMessage(Object.keys(s.pending).length||q.length?'Some changes are still pending.':'Progress and annotations are up to date.');void cloud.refresh()})}/>
    {entries.filter(([,p])=>p.conflict).map(([bookId])=><View key={bookId} style={{gap:5}}><Text style={muted}>{state.downloads.find(d=>d.book.id===bookId)?.book.title??'Book'} · Server progress or chapter changed. Your offline position has not overwritten it.</Text><Button secondary label="Keep server progress · Discard device position" disabled={busy||prefs.offline} onPress={()=>void run(()=>discardProgress(id,bookId,token))}/></View>)}
  </View>
  <View style={card}><Text style={title}>Private annotations</Text><Text style={muted}>{annotationQueue.length?annotationQueue.length+' annotation change(s) pending':'No pending annotations'}</Text>
    {annotationQueue.filter(op=>op.conflict).map(op=><View key={op.key} style={{gap:6}}><Text style={muted}>{op.mark.kind} · {op.conflict}</Text>{!!op.mark.note&&<Text style={{color:colors.ink}}>{op.mark.note}</Text>}<Button secondary label="Discard conflicting offline annotation" disabled={busy} onPress={()=>void run(()=>discardAnnotation(id,op.key))}/></View>)}
  </View>
  <Text style={title}>Downloaded chapters</Text>
  {!state.downloads.length&&<Text style={muted}>No offline downloads yet.</Text>}
  {[...state.downloads].sort((a,b)=>a.book.title.localeCompare(b.book.title)||a.chapter.ordinal-b.chapter.ordinal).map(d=><View style={card} key={d.book.id+'/'+d.chapter.id}><Text style={title}>{d.chapter.title}</Text><Text style={muted}>{d.book.title} · Chapter {d.chapter.ordinal} · {(JSON.stringify(d.chapter).length*2/1024).toFixed(1)} KB</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}><Button label="Read offline" disabled={busy} onPress={()=>setReading(d)}/><Button secondary label="Remove download" disabled={busy} onPress={()=>void run(()=>removeDownload(id,d.book.id,d.chapter.id))}/></View></View>)}
  {!prefs.offline&&<View style={card}><Text style={title}>Download from your library</Text>{books.filter(b=>!b.archivedAt).map(b=><Button key={b.id} secondary label={'Choose chapters · '+b.title} disabled={busy} onPress={()=>void browse(b)}/>)}
  {choice&&<><Text style={title}>{choice.title}</Text>{chapters.map(ch=>{const cached=state.downloads.some(d=>d.book.id===choice.id&&d.chapter.id===ch.id);return <View style={{gap:4}} key={ch.id}><Text style={muted}>{ch.title}</Text><Button secondary label={cached?'Refresh download':'Download chapter'} disabled={busy||(!cached&&state.downloads.length>=CHAPTER_LIMIT)} onPress={()=>void download(choice,ch)}/></View>})}</>}</View>}
  {!!message&&<Text accessibilityLiveRegion="polite" style={{color:colors.ink}}>{message}</Text>}
  <Text style={muted}>Complete book PDF · Premium. Not available yet.</Text>
  {reading&&<LiveReadingRoom book={reading.book} downloaded initialAnchor={{chapterId:reading.chapter.id,revision:reading.chapter.revision,offset:(()=>{const p=state.pending[reading.book.id]??state.baseline[reading.book.id];return p?.chapterId===reading.chapter.id&&p.chapterRevision===reading.chapter.revision?p.position:0})()}} close={()=>{setReading(undefined);void (async()=>{if(!prefs.offline)await Promise.all([syncOfflineProgress(id,token),syncOfflineAnnotations(id,token)]).catch(()=>{});await reload()})().catch(()=>{})}}/>}
 </View>;
}
