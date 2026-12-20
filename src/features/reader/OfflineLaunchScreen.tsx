import {useState,useEffect} from 'react';
import {ScrollView,Text,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Button,Field} from '../../shared/design/Controls';
import {useAppTheme} from '../../shared/design/AppTheme';
import {offlineLaunchEnabled,unlockOfflineLaunch} from '../../data/offlineLaunch';
import {offlineState,queueProgress,type Download,type OfflineState} from '../../data/offlineReading';
import {ReadingRoom} from './ReadingRoom';

function pageIndex(body:string,point:number){
 const pages=body.match(/[\s\S]{1,1350}(?:\s+|$)|[\s\S]{1,1350}/gu)??[''];
 let offset=0;
 for(let i=0;i<pages.length;i++){offset+=Array.from(pages[i]??'').length;if(point<offset)return i}
 return Math.max(0,pages.length-1);
}
export function OfflineLaunchScreen(){
 const {colors:c}=useAppTheme();
 const [pass,setPass]=useState('');
 const [account,setAccount]=useState<string>();
 const [data,setData]=useState<OfflineState>();
 const [reading,setReading]=useState<Download>();
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [online,setOnline]=useState(typeof navigator!=='undefined'&&navigator.onLine);
 useEffect(()=>{const update=()=>setOnline(navigator.onLine);window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update)}},[]);
 async function unlock(){
  if(busy)return;setBusy(true);setError('');
  try{const id=await unlockOfflineLaunch(pass);const s=await offlineState(id);setAccount(id);setData(s)}
  catch(e){setError(e instanceof Error?e.message:String(e))}finally{setPass('');setBusy(false)}
 }
 function lock(){setReading(undefined);setData(undefined);setAccount(undefined);setPass('')}
 async function reload(){if(account)setData(await offlineState(account))}
 const card={padding:16,borderRadius:16,borderWidth:1,borderColor:c.border,backgroundColor:c.surface,gap:10};
 const title={color:c.ink,fontSize:27,fontWeight:'700' as const};
 if(reading&&account&&data){
  const p=data.pending[reading.book.id]??data.baseline[reading.book.id];
  const point=p?.chapterId===reading.chapter.id&&p.chapterRevision===reading.chapter.revision?p.position:0;
  const version=data.pending[reading.book.id]?.expectedVersion??(data.baseline[reading.book.id]===undefined?-1:data.baseline[reading.book.id]?.version??0);
  // This reader has a local account ID only and cannot call authenticated APIs.
  return <ReadingRoom key={reading.chapter.id+'/'+reading.chapter.revision} book={{...reading.book,chapters:[reading.chapter],position:pageIndex(reading.chapter.body,point)}} offlineSource offlineAccountId={account}
   translationSource={{chapterId:reading.chapter.id,revision:reading.chapter.revision}} onPageProgress={async(_,offset)=>{await queueProgress(account,reading.book.id,reading.chapter,offset,version)}}
   close={()=>{setReading(undefined);void reload().catch(()=>setError('Could not reload downloads.'))}}/>;
 }
 return <SafeAreaView style={{flex:1,backgroundColor:c.background}}>
  <ScrollView contentContainerStyle={{padding:22,gap:16,maxWidth:680,width:'100%',alignSelf:'center'}}>
   <Text style={{color:c.accent,fontWeight:'700',fontSize:16}}>Taleo</Text><Text style={title}>Offline library</Text>
   <Text style={{color:c.muted}}>Downloaded chapters only. Sign in online to sync progress and private annotations.</Text>
   {account&&data?<><Button secondary label="Lock offline library" onPress={lock}/>{!data.downloads.length&&<Text style={{color:c.muted}}>No downloaded chapters on this device.</Text>}
     {data.downloads.map(d=><View key={d.book.id+'/'+d.chapter.id} style={card}><Text style={{color:c.ink,fontWeight:'700'}}>{d.book.title}</Text><Text style={{color:c.muted}}>{d.chapter.title}</Text><Button label="Read offline" onPress={()=>setReading(d)}/></View>)}
   </>:offlineLaunchEnabled()?<View style={card}><Field label="Device passphrase" value={pass} onChangeText={setPass} secureTextEntry autoCapitalize="none" maxLength={128} editable={!busy}/><Button label={busy?'Unlocking…':'Unlock downloads'} disabled={busy||!pass} onPress={()=>void unlock()}/></View>:<Text style={{color:c.muted}}>Offline launch is not enabled or has expired. Sign in online and enable it in Library → Downloads.</Text>}
   {!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}
   <Button secondary label="Sign in online" disabled={!online} onPress={()=>{lock();window.location.assign(window.location.pathname+'?mode=login')}}/>
  </ScrollView>
 </SafeAreaView>;
}
