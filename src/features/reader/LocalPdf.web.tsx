import {useEffect,useRef,useState} from 'react';
import {Modal,ScrollView,Text,View} from 'react-native';
import {Button,row} from '../../shared/design/Controls';
import {useAppTheme} from '../../shared/design/AppTheme';
import {useApp} from '../../app/AppProvider';
import {importPersonalBook,personalBooks,removePersonalBook,savePersonalPage,type PersonalBook} from '../../data/personalBooks.web';

export function LocalPdf(){
 const {cloud}=useApp(),owner=cloud.session?.id;
 const {colors:c}=useAppTheme();
 const picker=useRef<HTMLInputElement>(null);
 const [books,setBooks]=useState<PersonalBook[]>([]);
 const [opened,setOpened]=useState<PersonalBook>();
 const [pdf,setPdf]=useState('');
 const [page,setPage]=useState(0);
 const [font,setFont]=useState(19);
 const [busy,setBusy]=useState(false);
 const [ready,setReady]=useState(false);
 const [confirm,setConfirm]=useState('');
 const [error,setError]=useState('');
 const lock=useRef(false);
 useEffect(()=>{let active=true;setBooks([]);setOpened(undefined);setReady(false);setError('');if(owner)personalBooks(owner).then(v=>{if(active){setBooks(v);setReady(true)}}).catch(e=>{if(active)setError(String(e))});return()=>{active=false}},[owner]);
 useEffect(()=>{if(!(opened?.content instanceof Blob)){setPdf('');return}const url=URL.createObjectURL(opened.content);setPdf(url);return()=>URL.revokeObjectURL(url)},[opened]);
 async function run(fn:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn()}catch(e){setError(e instanceof Error?e.message:String(e))}finally{lock.current=false;setBusy(false)}}
 function open(book:PersonalBook){setOpened(book);setPage(book.page);setError('')}
 const pages=typeof opened?.content==='string'?(opened.content.match(/[\s\S]{1,1800}(?:\s+|$)|[\s\S]{1,1800}/gu)??['']):[];
 const index=Math.min(page,Math.max(0,pages.length-1));
 async function go(next:number){if(!owner||!opened)return;await run(async()=>{await savePersonalPage(owner,opened.id,next);setPage(next);setBooks(old=>old.map(b=>b.id===opened.id?{...b,page:next}:b))})}
 const card={padding:14,borderWidth:1,borderColor:c.border,borderRadius:14,backgroundColor:c.surface,gap:8};
 if(!owner)return <Text style={{color:c.muted}}>Sign in to open your device-specific personal shelf.</Text>;
 return <View style={{gap:10}}>
  <input type="file" aria-label="Import personal book file" accept=".pdf,.epub,.txt,application/pdf,application/epub+zip,text/plain" hidden ref={picker} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void run(async()=>{const book=await importPersonalBook(owner,file);setBooks(old=>[book,...old]);setConfirm('')})}}/>
  <Button label={busy?'Working…':'Import personal book'} disabled={busy||!ready} onPress={()=>picker.current?.click()}/>
  <Text style={{color:c.muted}}>PDF, EPUB and UTF-8 TXT · {books.length}/30 books · {(books.reduce((sum,b)=>sum+b.bytes,0)/1024/1024).toFixed(1)} / 100 MB used. Files never upload to Taleo.</Text>
  {!books.length&&ready&&<Text style={{color:c.muted}}>No personal books yet.</Text>}
  {books.map(b=><View key={b.id} style={card}><Text style={{color:c.ink,fontWeight:'700',fontSize:16}}>{b.title}</Text><Text style={{color:c.muted}}>{b.format} · {(b.bytes/1024).toFixed(1)} KB</Text><View style={row}><Button label={'Read personal book · '+b.title} disabled={busy} onPress={()=>open(b)}/><Button secondary label={confirm===b.id?'Confirm remove personal book':'Remove personal book'} disabled={busy} onPress={()=>{if(confirm!==b.id){setConfirm(b.id);return}void run(async()=>{await removePersonalBook(owner,b.id);setBooks(old=>old.filter(x=>x.id!==b.id));setConfirm('')})}}/>{confirm===b.id&&<Button secondary label="Cancel removal" onPress={()=>setConfirm('')}/>}</View></View>)}
  {!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}
  {opened&&<Modal onRequestClose={()=>setOpened(undefined)}><View style={{flex:1,padding:16,gap:12,backgroundColor:c.background}}>
    <View style={row}><Button secondary label="Close personal book" onPress={()=>setOpened(undefined)}/><Text style={{color:c.ink,fontWeight:'700',flex:1}}>{opened.title}</Text></View>
    {opened.format==='PDF'?<>{pdf&&<><a href={pdf} target="_blank" rel="noopener noreferrer" style={{color:c.accent}}>Open PDF in browser</a><iframe title="Personal PDF" src={pdf} style={{width:'100%',flex:1,border:0}}/></>}</>:<>
      <View style={row}><Button secondary label="Smaller text" disabled={font<=15} onPress={()=>setFont(x=>Math.max(15,x-2))}/><Button secondary label="Larger text" disabled={font>=31} onPress={()=>setFont(x=>Math.min(31,x+2))}/><Text style={{color:c.muted}}>Page {index+1} / {pages.length}</Text></View>
      <ScrollView key={index} style={{flex:1}} contentContainerStyle={{padding:12,maxWidth:700,width:'100%',alignSelf:'center'}}><Text selectable style={{color:c.ink,fontSize:font,lineHeight:font*1.65}}>{pages[index]}</Text></ScrollView>
      <View style={row}><Button secondary label="Previous page" disabled={busy||index===0} onPress={()=>void go(index-1)}/><Button label="Next page" disabled={busy||index>=pages.length-1} onPress={()=>void go(index+1)}/></View>
    </>}
    {!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}
  </View></Modal>}
 </View>;
}
