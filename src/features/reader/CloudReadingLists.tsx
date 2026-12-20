import {useEffect,useRef,useState} from 'react';
import {Text,View} from 'react-native';
import {useApp} from '../../app/AppProvider';
import {javaRequest,mapBook,type PublishedBook} from '../../data/javaCloud';
import type {Book} from '../../shared/types/domain';
import {Button,Field,row} from '../../shared/design/Controls';
import {useAppTheme} from '../../shared/design/AppTheme';
import {StoryDetails} from './ReaderStoryPreview';

type Shelf={id:string;name:string;createdAt:string};
type Entry={bookId:string;title:string|null;available:boolean;addedAt:string};
const PAGE=30;
export function CloudReadingLists(){
 const {cloud,catalog,library}=useApp();
 const {colors:c}=useAppTheme();
 const token=cloud.session?.token;
 const [lists,setLists]=useState<Shelf[]>([]);
 const [selected,setSelected]=useState<Shelf>();
 const [items,setItems]=useState<Entry[]>([]);
 const [more,setMore]=useState(false);
 const [name,setName]=useState('');
 const [rename,setRename]=useState(false);
 const [confirmDelete,setConfirmDelete]=useState(false);
 const [search,setSearch]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const [opened,setOpened]=useState<Book>();
 const lock=useRef(false);
 const epoch=useRef(0);
 const card={padding:14,borderWidth:1,borderColor:c.border,borderRadius:14,backgroundColor:c.surface,gap:10};
 const title={color:c.ink,fontSize:17,fontWeight:'700' as const};
 const muted={color:c.muted,fontSize:13};
 async function fetchLists(auth:string){return javaRequest<Shelf[]>('/reader/lists?limit=100',auth)}
 async function loadList(shelf:Shelf,auth:string,after?:string){const q=new URLSearchParams({limit:String(PAGE)});if(after)q.set('after',after);return javaRequest<Entry[]>('/reader/lists/'+shelf.id+'/books?'+q.toString(),auth)}
 useEffect(()=>{
  const generation=++epoch.current;setSelected(undefined);setItems([]);setLists([]);setError('');
  if(!token)return;
  setBusy(true);void fetchLists(token).then(v=>{if(epoch.current===generation)setLists(v)}).catch(e=>{if(epoch.current===generation)setError(String(e))}).finally(()=>{if(epoch.current===generation)setBusy(false)});
  return()=>{epoch.current++};
 },[token]);
 async function act(fn:(auth:string)=>Promise<void>){
  if(!token||busy||lock.current)return;
  lock.current=true;setBusy(true);setError('');setMessage('');
  try{await fn(token)}catch(e){setError(e instanceof Error?e.message:String(e))}finally{lock.current=false;setBusy(false)}
 }
 async function choose(shelf:Shelf,auth:string){
  const rows=await loadList(shelf,auth);setSelected(shelf);setItems(rows);setMore(rows.length===PAGE);setRename(false);setConfirmDelete(false);setName('');setSearch('');
 }
 const candidates=[...new Map([...library,...catalog].map(b=>[b.id,b])).values()].filter(b=>!items.some(i=>i.bookId===b.id)&&b.title.toLowerCase().includes(search.trim().toLowerCase())).slice(0,20);
 return <View style={{gap:12}}>
  <Text style={{...title,fontSize:22}}>Reading lists</Text>
  <Text style={muted}>Create private bookshelves. They sync across devices, and removing a book from a list does not remove it from your library.</Text>
  {!selected?<><View style={card}><Field label="List name" value={name} onChangeText={setName} maxLength={80} editable={!busy}/><Button label="Create reading list" disabled={busy||!name.trim()||lists.length>=50} onPress={()=>void act(async auth=>{const created=await javaRequest<Shelf>('/reader/lists',auth,'POST',{name:name.trim()});setLists(old=>[...old,created]);await choose(created,auth);setMessage('Reading list created.')})}/><Text style={muted}>{lists.length} / 50 lists</Text></View>
    {!lists.length&&!busy&&<Text style={muted}>No reading lists yet.</Text>}
    {lists.map(shelf=><View key={shelf.id} style={card}><Text style={title}>{shelf.name}</Text><Button secondary label={'Open list · '+shelf.name} disabled={busy} onPress={()=>void act(auth=>choose(shelf,auth))}/></View>)}
  </>:<>
    <Button secondary label="Back to reading lists" disabled={busy} onPress={()=>{setSelected(undefined);setName('');setItems([]);setRename(false);setConfirmDelete(false);setMessage('')}}/>
    <View style={card}><Text style={{...title,fontSize:23}}>{selected.name}</Text><Text style={muted}>{items.length}{more?'+':''} books</Text>
      {rename?<><Field label="New list name" value={name} onChangeText={setName} maxLength={80}/><View style={row}><Button label="Save list name" disabled={busy||!name.trim()} onPress={()=>void act(async auth=>{const changed=await javaRequest<Shelf>('/reader/lists/'+selected.id,auth,'PUT',{name:name.trim()});setSelected(changed);setLists(old=>old.map(x=>x.id===changed.id?changed:x));setRename(false);setName('');setMessage('List renamed.')})}/><Button secondary label="Cancel rename" disabled={busy} onPress={()=>setRename(false)}/></View></>:<View style={row}><Button secondary label="Rename list" disabled={busy} onPress={()=>{setRename(true);setName(selected.name);setConfirmDelete(false)}}/><Button secondary label={confirmDelete?'Confirm delete list':'Delete list'} disabled={busy} onPress={()=>{if(!confirmDelete){setConfirmDelete(true);return}void act(async auth=>{await javaRequest('/reader/lists/'+selected.id,auth,'DELETE');setLists(old=>old.filter(x=>x.id!==selected.id));setSelected(undefined);setItems([]);setName('');setConfirmDelete(false);setMessage('List deleted. Your library is unchanged.')})}}/>{confirmDelete&&<Button secondary label="Cancel deletion" onPress={()=>setConfirmDelete(false)}/>}</View>}
    </View>
    {!items.length&&<Text style={muted}>This shelf is empty.</Text>}
    {items.map(item=><View key={item.bookId} style={card}><Text style={title}>{item.title??'Unavailable story'}</Text><View style={row}>{item.available&&<Button label={'Open story · '+item.title} disabled={busy} onPress={()=>void act(async auth=>{const book=catalog.find(b=>b.id===item.bookId)??mapBook(await javaRequest<PublishedBook>('/reader/books/'+item.bookId,auth));setOpened(book)})}/>}<Button secondary label={'Remove from list · '+(item.title??'Unavailable story')} disabled={busy} onPress={()=>void act(async auth=>{await javaRequest('/reader/lists/'+selected.id+'/books/'+item.bookId,auth,'DELETE');const rows=await loadList(selected,auth);setItems(rows);setMore(rows.length===PAGE);setMessage('Removed from this list only.')})}/></View></View>)}
    {more&&<Button secondary label="Load more books" disabled={busy} onPress={()=>void act(async auth=>{const after=items[items.length-1]?.bookId;if(!after)return;const rows=await loadList(selected,auth,after);setItems(old=>[...old,...rows.filter(x=>!old.some(y=>y.bookId===x.bookId))]);setMore(rows.length===PAGE)})}/>}
    <View style={card}><Text style={title}>Add stories</Text><Field label="Search available stories" value={search} onChangeText={setSearch}/>{candidates.map(book=><View key={book.id} style={{gap:5}}><Text style={{color:c.ink}}>{book.title} · {book.author}</Text><Button secondary label={'Add to list · '+book.title} disabled={busy} onPress={()=>void act(async auth=>{await javaRequest('/reader/lists/'+selected.id+'/books/'+book.id,auth,'PUT');const rows=await loadList(selected,auth);setItems(rows);setMore(rows.length===PAGE);setMessage('Story added to list.')})}/></View>)}{!candidates.length&&<Text style={muted}>No matching new stories in your loaded library or catalog.</Text>}</View>
  </>}
  {!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}
  {!!message&&<Text accessibilityLiveRegion="polite" style={{color:c.accent}}>{message}</Text>}
  {opened&&<StoryDetails book={opened} onClose={()=>setOpened(undefined)}/>}
 </View>;
}
