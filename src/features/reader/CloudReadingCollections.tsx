import {useEffect,useRef,useState} from 'react';
import {Text,View,Pressable} from 'react-native';
import {useIsFocused} from '@react-navigation/native';
import {useApp} from '../../app/AppProvider';
import {javaRequest,NetworkError,mapBook,type PublishedBook} from '../../data/javaCloud';
import {offlineSettings,offlineState} from '../../data/offlineReading';
import {allCachedAnnotations,syncOfflineAnnotations} from '../../data/offlineAnnotations';
import type {AnnotationKind,CollectionItem,HistoryItem} from '../../data/readerCollections';
import type {Book} from '../../shared/types/domain';
import {useAppTheme} from '../../shared/design/AppTheme';
import {Button,Field,row} from '../../shared/design/Controls';
import {LiveReadingRoom} from './LiveReadingRoom';

export const collectionKinds={Bookmarks:'bookmark',Highlights:'highlight',Notes:'note',Quotes:'quote',Vocabulary:'vocabulary'} as const;
const labels:Record<AnnotationKind,string>={bookmark:'bookmarks',highlight:'highlights',note:'notes',quote:'quotes',vocabulary:'vocabulary'};
const limit=30;
type Anchor={chapterId:string;revision:number;offset:number};
type Opened={book:Book;anchor?:Anchor;downloaded?:boolean};
function useOpenSource(){
  const {cloud}=useApp();const [opened,setOpened]=useState<Opened>();const [opening,setOpening]=useState(false);const [openError,setOpenError]=useState('');
  const lock=useRef(false);
  async function open(bookId:string,anchor?:Anchor){
    if(lock.current)return;lock.current=true;setOpening(true);setOpenError('');
    try{const book=mapBook(await javaRequest<PublishedBook>('/reader/books/'+bookId,cloud.session?.token));setOpened({book,anchor})}
    catch(e){setOpenError(String(e))}finally{lock.current=false;setOpening(false)}
  }
  return {opened,setOpened,opening,openError,open};
}
export function CloudReadingCollection({kind}:{kind:AnnotationKind}){
  const {cloud}=useApp();const token=cloud.session?.token;const {colors:c}=useAppTheme();const focused=useIsFocused();
  const [local,setLocal]=useState(false);
  const [items,setItems]=useState<CollectionItem[]>([]);const [busy,setBusy]=useState(false);const [more,setMore]=useState(false);const [error,setError]=useState('');const [confirm,setConfirm]=useState('');const [editing,setEditing]=useState<CollectionItem>();const [note,setNote]=useState('');const [reload,setReload]=useState(0);
  const epoch=useRef(0);const lock=useRef(false);const {opened,setOpened,opening,openError,open}=useOpenSource();
  async function load(next=false){
    const id=++epoch.current;setBusy(true);setError('');
    async function useCached(){
      if(!cloud.session)return;
      const [marks,s]=await Promise.all([allCachedAnnotations(cloud.session.id),offlineState(cloud.session.id)]);
      const rows:CollectionItem[]=marks.filter(m=>m.kind===kind).map(m=>{
        const d=s.downloads.find(d=>d.book.id===m.bookId&&d.chapter.id===m.chapterId&&d.chapter.revision===m.chapterRevision);
        return {...m,bookTitle:d?.book.title,chapterTitle:d?.chapter.title,excerpt:d?Array.from(d.chapter.body).slice(m.startOffset,m.endOffset).join(''):null,available:!!d,currentRevision:!!d};
      }).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
      if(id===epoch.current){setLocal(true);setItems(rows);setMore(false)}
    }
    try{
      if(cloud.session&&(await offlineSettings(cloud.session.id)).offline){await useCached();return}
      if(cloud.session)await syncOfflineAnnotations(cloud.session.id,cloud.session.token);
      const q=new URLSearchParams({kind,limit:String(limit)});const last=items[items.length-1];if(next&&last){q.set('before',last.createdAt);q.set('beforeId',last.id)}
      const rows=await javaRequest<CollectionItem[]>('/reader/annotations?'+q.toString(),token);if(id===epoch.current){setLocal(false);setItems(old=>next?[...old,...rows.filter(v=>!old.some(x=>x.id===v.id))]:rows);setMore(rows.length===limit)}
    }catch(e){if(e instanceof NetworkError){try{await useCached()}catch(f){if(id===epoch.current)setError(String(f))}}else if(id===epoch.current)setError(String(e))}finally{if(id===epoch.current)setBusy(false)}
  }
  useEffect(()=>{setItems([]);setMore(false);setConfirm('');setEditing(undefined);if(token&&focused)void load();return()=>{epoch.current++}},[kind,token,focused,reload]);
  async function act(fn:()=>Promise<void>){if(lock.current||busy)return;lock.current=true;setBusy(true);setError('');try{await fn()}catch(e){setError(String(e))}finally{lock.current=false;setBusy(false)}}
  const card={padding:14,borderWidth:1,borderRadius:14,borderColor:c.border,backgroundColor:c.surface,gap:9};
  return <View style={{gap:12}}>
    <Text style={{color:c.ink,fontSize:18,fontWeight:'700'}}>Private {labels[kind]}</Text>
    <Text style={{color:c.muted}}>{local?'Offline · downloaded chapter annotations and pending changes. Connect to manage your full collection.':'Saved to your account across devices. Add entries from the original chapter while reading.'}</Text>
    <Button secondary label="Refresh collection" disabled={busy} onPress={()=>setReload(v=>v+1)}/>
    {items.map(item=><View key={item.id} style={card}>
      <Text style={{color:c.ink,fontWeight:'700'}}>{item.bookTitle??'Unavailable story'}{item.chapterTitle?' · '+item.chapterTitle:''}</Text>
      <Text style={{color:c.muted,fontSize:12}}>{new Date(item.createdAt).toLocaleString()} · Revision {item.chapterRevision}{!item.currentRevision?' · Earlier revision':''}</Text>
      {item.excerpt!=null&&<Text selectable style={{color:c.ink,lineHeight:22,borderLeftWidth:3,borderColor:item.color??c.accent,paddingLeft:10}}>{item.excerpt}</Text>}
      {!!item.note&&<Text selectable style={{color:c.ink}}>{item.note}</Text>}
      {editing?.id===item.id?<><Field label="Edit private note" value={note} onChangeText={setNote} maxLength={2000} multiline editable={!busy}/><View style={row}>
        <Button label="Save note changes" disabled={busy||(['note','vocabulary'].includes(kind)&&!note.trim())} onPress={()=>void act(async()=>{await javaRequest('/reader/annotations/'+item.id,token,'PUT',{note:note.trim(),expectedVersion:item.version});setEditing(undefined);setReload(v=>v+1)})}/>
        <Button secondary label="Cancel edit" disabled={busy} onPress={()=>setEditing(undefined)}/>
      </View></>:<View style={row}>
        {item.available&&<Button secondary label={item.currentRevision?'Open saved passage':'Open current chapter'} disabled={opening||busy} onPress={()=>{const anchor={chapterId:item.chapterId,revision:item.chapterRevision,offset:item.startOffset};if(local&&cloud.session){void act(async()=>{const s=await offlineState(cloud.session!.id);const d=s.downloads.find(v=>v.book.id===item.bookId&&v.chapter.id===item.chapterId&&v.chapter.revision===item.chapterRevision);if(d)setOpened({book:d.book,anchor,downloaded:true});else throw Error('Chapter no longer downloaded.')})}else void open(item.bookId,anchor)}}/>}
        <Button secondary label="Edit private note" disabled={busy||local} onPress={()=>{setEditing(item);setNote(item.note);setConfirm('')}}/>
        <Button secondary label={confirm===item.id?'Confirm remove entry':'Remove entry'} disabled={busy||local} onPress={()=>{if(confirm!==item.id){setConfirm(item.id);return}void act(async()=>{await javaRequest('/reader/annotations/'+item.id,token,'DELETE');setItems(old=>old.filter(v=>v.id!==item.id));setConfirm('')})}}/>
      </View>}
    </View>)}
    {!!(error||openError)&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error||openError}</Text>}
    {busy&&<Text style={{color:c.muted}}>Loading collection…</Text>}
    {!busy&&!items.length&&!error&&<Text style={{color:c.muted}}>No {labels[kind]} yet.</Text>}
    {more&&<Button secondary label="Load more entries" disabled={busy} onPress={()=>void load(true)}/>}
    {opened&&<LiveReadingRoom book={opened.book} initialAnchor={opened.anchor} downloaded={opened.downloaded} close={()=>{setOpened(undefined);setReload(v=>v+1)}}/>}
  </View>
}
export function CloudReadingHistory(){
  const {cloud}=useApp();const token=cloud.session?.token;const {colors:c}=useAppTheme();const focused=useIsFocused();
  const [items,setItems]=useState<HistoryItem[]>([]);const [busy,setBusy]=useState(false);const [more,setMore]=useState(false);const [error,setError]=useState('');const [confirm,setConfirm]=useState('');const [reload,setReload]=useState(0);
  const epoch=useRef(0);const lock=useRef(false);const {opened,setOpened,opening,openError,open}=useOpenSource();
  async function load(next=false){
    const id=++epoch.current;setBusy(true);setError('');
    try{const q=new URLSearchParams({limit:String(limit)});const last=items[items.length-1];if(next&&last){q.set('before',last.updatedAt);q.set('beforeBook',last.bookId)}
      const rows=await javaRequest<HistoryItem[]>('/reader/history/details?'+q.toString(),token);if(id===epoch.current){setItems(old=>next?[...old,...rows.filter(v=>!old.some(x=>x.bookId===v.bookId))]:rows);setMore(rows.length===limit)}
    }catch(e){if(id===epoch.current)setError(String(e))}finally{if(id===epoch.current)setBusy(false)}
  }
  useEffect(()=>{setItems([]);setMore(false);setConfirm('');if(token&&focused)void load();return()=>{epoch.current++}},[token,focused,reload]);
  async function remove(id?:string){if(lock.current||busy)return;lock.current=true;setBusy(true);setError('');try{await javaRequest('/reader/history'+(id?'/'+id:''),token,'DELETE');setConfirm('');setReload(v=>v+1);void cloud.refresh()}catch(e){setError(String(e))}finally{lock.current=false;setBusy(false)}}
  return <View style={{gap:12}}>
    <Text style={{color:c.ink,fontSize:18,fontWeight:'700'}}>Private reading history</Text><Text style={{color:c.muted}}>Includes stories you read without saving. Clearing history removes reading progress, not saved books or annotations.</Text>
    <View style={row}><Button secondary label="Refresh history" disabled={busy} onPress={()=>setReload(v=>v+1)}/>
      {!!items.length&&<Button secondary label={confirm==='all'?'Confirm clear all history':'Clear reading history'} disabled={busy} onPress={()=>confirm==='all'?void remove():setConfirm('all')}/>}
      {!!confirm&&<Button secondary label="Cancel removal" disabled={busy} onPress={()=>setConfirm('')}/>}
    </View>
    {items.map(item=><View key={item.bookId} style={{padding:14,borderRadius:14,backgroundColor:c.surface,borderWidth:1,borderColor:c.border,gap:8}}>
      <Text style={{color:c.ink,fontWeight:'700'}}>{item.bookTitle??'Unavailable story'}</Text>
      <Text style={{color:c.muted}}>{item.chapterTitle??'Chapter unavailable'} · {new Date(item.updatedAt).toLocaleString()}</Text>
      <View style={row}>{item.available&&<Button secondary label="Continue reading" disabled={busy||opening} onPress={()=>void open(item.bookId)}/>}
        <Button secondary label={confirm===item.bookId?'Confirm remove history':'Remove from history'} disabled={busy} onPress={()=>confirm===item.bookId?void remove(item.bookId):setConfirm(item.bookId)}/></View>
    </View>)}
    {!!(error||openError)&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error||openError}</Text>}
    {busy&&<Text style={{color:c.muted}}>Loading history…</Text>}
    {!busy&&!error&&!items.length&&<Text style={{color:c.muted}}>No reading history yet.</Text>}
    {more&&<Button secondary label="Load more history" disabled={busy} onPress={()=>void load(true)}/>}
    {opened&&<LiveReadingRoom book={opened.book} close={()=>{setOpened(undefined);setReload(v=>v+1)}}/>}
  </View>
}
