import {useEffect,useState} from 'react';
import {Text,View,ScrollView} from 'react-native';
import {javaRequest} from '../../data/javaCloud';
import {Button,Field} from '../../shared/design/Controls';

export type SearchHit={chapterId:string;revision:number;ordinal:number;title:string;offset:number;excerpt:string};
export type ReaderGuide={chapterId:string;revision:number;ordinal:number;title:string;recap:string;characters:{name:string;details:string}[]};
type Palette={ink:string;muted:string;accent:string;border:string};
export function ReaderToolsPanel({bookId,chapterId,token,tool,colors:c,onOpen}:{bookId:string;chapterId:string;token:string;tool:'Book search'|'Recap'|'Characters';colors:Palette;onOpen?:(hit:SearchHit)=>void}){
 const [guide,setGuide]=useState<ReaderGuide[]>([]);
 const [hits,setHits]=useState<SearchHit[]>([]);
 const [query,setQuery]=useState('');
 const [unread,setUnread]=useState(false);
 const [searched,setSearched]=useState(false);
 const [more,setMore]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 useEffect(()=>{
  let active=true;setError('');setGuide([]);setBusy(false);
  if(tool!=='Book search'){setBusy(true);void javaRequest<ReaderGuide[]>('/reader/books/'+bookId+'/guides?throughChapterId='+chapterId,token).then(v=>{if(active)setGuide(v)}).catch(e=>{if(active)setError(String(e))}).finally(()=>{if(active)setBusy(false)})}
  return()=>{active=false};
 },[bookId,chapterId,token,tool]);
 async function search(next=false){
  if(busy||query.trim().length<2)return;
  setBusy(true);setError('');
  try{
   const q=new URLSearchParams({q:query.trim(),includeUnread:String(unread),afterOrdinal:String(next?hits[hits.length-1]?.ordinal??0:0)});
   const rows=await javaRequest<SearchHit[]>('/reader/books/'+bookId+'/search?'+q.toString(),token);
   setHits(old=>next?[...old,...rows]:rows);setMore(rows.length===30);setSearched(true);
  }catch(e){setError(String(e))}finally{setBusy(false)}
 }
 const text={color:c.ink,fontWeight:'700' as const};
 const muted={color:c.muted,fontSize:13};
 const card={borderBottomWidth:1,borderBottomColor:c.border,paddingVertical:10,gap:5};
 const relevant=guide.filter(g=>tool==='Recap'?!!g.recap:g.characters.length>0);
 return <View style={{gap:8}}>
  {tool==='Book search'?<>
   <Text style={muted}>Search across completed chapters, or explicitly include unread chapters and spoilers.</Text>
   <Field label="Search book text" value={query} onChangeText={v=>{setQuery(v);setHits([]);setSearched(false);setMore(false)}} maxLength={100} editable={!busy}/>
   <Button secondary label={unread?'Include unread chapters: On':'Include unread chapters: Off'} disabled={busy} onPress={()=>{setUnread(v=>!v);setHits([]);setSearched(false);setMore(false)}}/>
   <Button label="Search across book" disabled={busy||query.trim().length<2} onPress={()=>void search()}/>
   <ScrollView style={{maxHeight:250}}>{hits.map(hit=><View key={hit.chapterId} style={card}><Text style={text}>Chapter {hit.ordinal} · {hit.title}</Text><Text style={muted}>{hit.excerpt}</Text><Button secondary label={'Open match · '+hit.title} disabled={!onOpen||busy} onPress={()=>onOpen?.(hit)}/></View>)}{searched&&!hits.length&&<Text style={muted}>No matches in the selected scope.</Text>}{more&&<Button secondary label="More matches" disabled={busy} onPress={()=>void search(true)}/>}</ScrollView>
  </>:<><Text style={muted}>Author-provided {tool==='Recap'?'recaps':'character notes'} from chapters you have marked complete, no later than this chapter. New revisions unlock when marked complete again.</Text>
   <ScrollView style={{maxHeight:270}}>{relevant.map(g=><View key={g.chapterId} style={card}><Text style={text}>Chapter {g.ordinal} · {g.title}</Text>{tool==='Recap'?<Text style={{color:c.ink,lineHeight:22}}>{g.recap}</Text>:g.characters.map(ch=><View key={ch.name} style={{gap:3}}><Text style={text}>{ch.name}</Text><Text style={{color:c.ink,lineHeight:20}}>{ch.details}</Text></View>)}</View>)}{!busy&&!relevant.length&&!error&&<Text style={muted}>No unlocked {tool==='Recap'?'recaps':'character notes'} yet.</Text>}</ScrollView>
  </>}
  {busy&&<Text style={muted}>Loading…</Text>}{!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}
 </View>;
}
