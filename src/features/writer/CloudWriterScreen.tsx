import {WriterReaderGuide} from './WriterReaderGuide';
import {useEffect,useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {useApp} from '../../app/AppProvider';
import {fetchProfile,javaRequest,type ServerProfile} from '../../data/javaCloud';
import {WriterTranslationsDialog} from './WriterTranslationsDialog';
import {WriterAnalyticsDialog} from './WriterAnalyticsDialog';
import {CloudAccount} from '../profile/CloudAccount';
import {Screen} from '../../shared/design/Screen';
import {Button,Field,row} from '../../shared/design/Controls';
import {useAppTheme} from '../../shared/design/AppTheme';
import {styleMoodTags} from '../../shared/discoveryTags';
import {typography} from '../../shared/design/theme';

type Manuscript={id:string;title:string;description:string;language:string;status:string};
type Summary={id:string;title:string;draftRevision:number;publishedRevision:number|null};
type Draft={id:string;title:string;body:string;revision:number};

export function CloudWriterScreen(){
  const {cloud}=useApp();
  return !cloud.session?<Screen><CloudAccount open/></Screen>:<CloudWriter key={cloud.session.id} token={cloud.session.token} name={cloud.session.name}/>;
}
function CloudWriter({token,name}:{token:string;name:string}){
  const {colors}=useAppTheme();
  const [profile,setProfile]=useState<ServerProfile>();
  const [loaded,setLoaded]=useState(false);
  const [books,setBooks]=useState<Manuscript[]>([]);
  const [current,setCurrent]=useState<Manuscript>();
  const [chapters,setChapters]=useState<Summary[]>([]);
  const [draft,setDraft]=useState<Draft>();
  const [handle,setHandle]=useState(name);
  const [displayName,setDisplayName]=useState(name);
  const [title,setTitle]=useState('');
  const [description,setDescription]=useState('');
  const [language,setLanguage]=useState('en');
  const [chapterTitle,setChapterTitle]=useState('');
  const [tags,setTags]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [analyticsOpen,setAnalyticsOpen]=useState(false);
  const [translationsOpen,setTranslationsOpen]=useState(false);
  const selectedTags=Array.from(new Set(tags.split(',').map(t=>t.trim().toLowerCase().replace(/^#/, '')).filter(Boolean)));
  const bookPath=current?'/writer/books/'+current.id:'';
  async function refresh(){
    const p=await fetchProfile('writer',token);setProfile(p);
    if(p)setBooks(await javaRequest<Manuscript[]>('/writer/books?limit=100',token));
    setLoaded(true);
  }
  useEffect(()=>{void refresh().catch(e=>{setMessage(String(e));setLoaded(true)})},[token]);
  async function run(action:()=>Promise<void>){
    if(busy)return;setBusy(true);setMessage('');
    try{await action()}catch(e){setMessage(String(e))}finally{setBusy(false)}
  }
  async function open(book:Manuscript){
    const base='/writer/books/'+book.id;
    const [nextChapters,nextTags]=await Promise.all([javaRequest<Summary[]>(base+'/chapters',token),javaRequest<{tags:string[]}>(base+'/tags',token)]);
    setCurrent(book);setDraft(undefined);setChapters(nextChapters);setTags(nextTags.tags.join(', '));
  }
  async function loadChapter(id:string){
    setDraft(await javaRequest<Draft>(bookPath+'/chapters/'+id+'/draft',token));
  }
  async function save(){
    if(!draft)return;
    const updated=await javaRequest<Draft>(bookPath+'/chapters/'+draft.id+'/draft',token,'PUT',
      {expectedRevision:draft.revision,title:draft.title,body:draft.body});
    setDraft(updated);setChapters(await javaRequest<Summary[]>(bookPath+'/chapters',token));setMessage('Draft saved to cloud.');
  }
  return <Screen><View style={{gap:14,maxWidth:760,width:'100%',alignSelf:'center'}}>
    <Text style={[typography.heading,{color:colors.ink}]}>Cloud manuscripts</Text>
    {profile&&<Button secondary label={current?'Story analytics':'Writer analytics'} disabled={busy} onPress={()=>setAnalyticsOpen(true)}/>}
    {analyticsOpen&&<WriterAnalyticsDialog initialBook={current} onClose={()=>setAnalyticsOpen(false)}/>}
    <Text style={{color:colors.muted}}>Java-connected text drafting and publishing. The full rich-writing studio remains separate.</Text>
    {!!message&&<Text accessibilityLiveRegion="polite" style={{color:colors.ink}}>{message}</Text>}
    {!loaded?<Text style={{color:colors.muted}}>Loading…</Text>:!profile?<><Field label="Writer username" value={handle} onChangeText={setHandle}/><Field label="Writer name" value={displayName} onChangeText={setDisplayName}/>
      <Button label="Create writer profile" disabled={busy} onPress={()=>void run(async()=>{await javaRequest('/profiles/writer',token,'PUT',{handle,displayName,bio:''});await refresh()})}/></>:!current?<>
      {books.map(b=><View key={b.id} style={{gap:6,padding:12,borderWidth:1,borderColor:colors.border,borderRadius:14}}>
        <Text style={{color:colors.ink,fontWeight:'700'}}>{b.title}</Text><Text style={{color:colors.muted}}>{b.status}</Text>
        <Button secondary label="Open manuscript" disabled={busy} onPress={()=>void run(()=>open(b))}/></View>)}
      <Field label="Book title" value={title} onChangeText={setTitle}/><Field label="Book description" value={description} onChangeText={setDescription}/>
      <Field label="Language code" value={language} onChangeText={setLanguage}/>
      <Button label="Create cloud book" disabled={busy||!title.trim()} onPress={()=>void run(async()=>{const b=await javaRequest<Manuscript>('/writer/books',token,'POST',{title,description,language});setTitle('');await refresh();await open(b)})}/>
    </>:<>
      <Button secondary label="Back to cloud books" disabled={busy} onPress={()=>{setCurrent(undefined);setDraft(undefined);void run(refresh)}}/>
      <Text style={[typography.heading,{color:colors.ink}]}>{current.title} · {current.status}</Text>
      <Button secondary label="Story translations" disabled={busy} onPress={()=>setTranslationsOpen(true)}/>
      {translationsOpen&&<WriterTranslationsDialog book={current} chapters={chapters} token={token} onClose={()=>setTranslationsOpen(false)}/>}
      <Field label="Discovery tags (comma-separated)" value={tags} onChangeText={setTags}/>
      <Text style={{color:colors.muted}}>Add up to 10 accurate genre, theme, writing style or mood tags. Unpublish before changing live tags.</Text>
      <View style={row}>{styleMoodTags.map(tag=>{
        const selected=selectedTags.includes(tag);
        return <Pressable key={tag} accessibilityRole="checkbox" accessibilityLabel={tag.replace(/-/g,' ')} accessibilityState={{checked:selected}} disabled={busy||current.status==='published'||(!selected&&selectedTags.length>=10)} onPress={()=>setTags((selected?selectedTags.filter(t=>t!==tag):[...selectedTags,tag]).join(', '))} style={{borderWidth:1,borderColor:selected?colors.accent:colors.border,backgroundColor:selected?colors.accentSoft:colors.surface,borderRadius:20,padding:10}}><Text style={{color:selected?colors.accent:colors.ink}}>{selected?'✓ ':''}{tag.replace(/-/g,' ')}</Text></Pressable>
      })}</View>
      <Button secondary label="Save discovery tags" disabled={busy||current.status==='published'} onPress={()=>void run(async()=>{
        const values=Array.from(new Set(tags.split(',').map(t=>t.trim().toLowerCase().replace(/^#/, '')).filter(Boolean)));
        if(values.length>10||values.some(t=>t.length>40))throw Error('Use up to 10 tags, each 40 characters or fewer.');
        const result=await javaRequest<{tags:string[]}>(bookPath+'/tags',token,'PUT',{tags:values});setTags(result.tags.join(', '));setMessage('Discovery tags saved.');
      })}/>
      <View style={row}>
        <Button label={current.status==='published'?'Unpublish book':'Publish book'} disabled={busy} onPress={()=>void run(async()=>{const next=await javaRequest<Manuscript>(bookPath+(current.status==='published'?'/unpublish':'/publish'),token,'POST');setCurrent(next);setMessage(next.status==='published'?'Book published.':'Book unpublished.')})}/>
      </View>
      {chapters.map(c=><Button key={c.id} secondary disabled={busy} label={c.title+(c.publishedRevision?' · published':' · draft')} onPress={()=>void run(()=>loadChapter(c.id))}/>)}
      <Field label="New chapter title" value={chapterTitle} onChangeText={setChapterTitle}/>
      <Button label="Create chapter" disabled={busy||!chapterTitle.trim()} onPress={()=>void run(async()=>{const d=await javaRequest<Draft>(bookPath+'/chapters',token,'POST',{title:chapterTitle,body:''});setChapterTitle('');setDraft(d);setChapters(await javaRequest<Summary[]>(bookPath+'/chapters',token))})}/>
      {draft&&<><Field label="Chapter title" value={draft.title} onChangeText={title=>setDraft(d=>d?{...d,title}:d)}/>
        <Field label="Cloud manuscript" multiline value={draft.body} onChangeText={body=>setDraft(d=>d?{...d,body}:d)} style={{minHeight:220,textAlignVertical:'top'}}/>
        <Text style={{color:colors.muted}}>Revision {draft.revision}. Save before publishing.</Text>
        <View style={row}><Button label="Save cloud draft" disabled={busy} onPress={()=>void run(save)}/>
          <Button label="Publish saved chapter" disabled={busy} onPress={()=>void run(async()=>{await javaRequest(bookPath+'/chapters/'+draft.id+'/publish',token,'POST',{expectedRevision:draft.revision});setChapters(await javaRequest<Summary[]>(bookPath+'/chapters',token));setMessage('Saved chapter revision published.')})}/>
          <Button secondary label="Reload saved draft" disabled={busy} onPress={()=>void run(()=>loadChapter(draft.id))}/></View>
        {chapters.find(c=>c.id===draft.id)?.publishedRevision&&<WriterReaderGuide key={draft.id} bookId={current.id} chapterId={draft.id} revision={chapters.find(c=>c.id===draft.id)!.publishedRevision!} token={token}/>}
      </>}
    </>}
  </View></Screen>;
}
