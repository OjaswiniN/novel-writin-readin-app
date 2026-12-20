import {useEffect,useRef,useState} from 'react';
import {ScrollView,Text,View,Switch,Pressable} from 'react-native';
import {javaRequest,ApiError} from '../../data/javaCloud';
import {useAppTheme} from '../../shared/design/AppTheme';
import {Button,Field,row} from '../../shared/design/Controls';
import {ReaderDialog} from '../reader/ReaderDialog';
import {translationLanguageName,type Translation,type TranslationSummary} from '../reader/ChapterTranslationView';

type Book={id:string;title:string;language:string};
type Chapter={id:string;title:string;draftRevision:number;publishedRevision:number|null};
type Policy={allowAi:boolean};
type Catalog={targetLanguages:string[];aiAvailable:boolean};
type Revision={title:string;body:string;revision:number};
export function WriterTranslationsDialog({book,chapters,token,onClose}:{book:Book;chapters:Chapter[];token:string;onClose:()=>void}){
  const {colors:c}=useAppTheme();const base='/writer/books/'+book.id;
  const [policy,setPolicy]=useState<Policy>();const [catalog,setCatalog]=useState<Catalog>();const [chapter,setChapter]=useState<Chapter>();
  const [revision,setRevision]=useState<number>();const [source,setSource]=useState<Revision>();const [summaries,setSummaries]=useState<TranslationSummary[]>([]);
  const [language,setLanguage]=useState('');const [existing,setExisting]=useState<Translation>();const [title,setTitle]=useState('');const [body,setBody]=useState('');const [editorReady,setEditorReady]=useState(false);
  const [busy,setBusy]=useState(false);const [policyBusy,setPolicyBusy]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');const [confirmation,setConfirmation]=useState('');const [retry,setRetry]=useState(0);const [dirty,setDirty]=useState(false);
  const epoch=useRef(0);const lock=useRef(false);const policyLock=useRef(false);
  const chPath=chapter?base+'/chapters/'+chapter.id:'';
  useEffect(()=>{let active=true;setPolicy(undefined);setCatalog(undefined);setError('');Promise.all([javaRequest<Policy>(base+'/translation-policy',token),javaRequest<Catalog>('/reader/translation-languages',token)]).then(([p,l])=>{if(active){setPolicy(p);setCatalog(l)}}).catch(e=>{if(active)setError(String(e))});return()=>{active=false}},[base,token,retry]);
  useEffect(()=>{
    const id=++epoch.current;setSource(undefined);setSummaries([]);setExisting(undefined);setTitle('');setBody('');setLanguage('');setDirty(false);setEditorReady(false);setConfirmation('');
    if(!chapter||!revision){setBusy(false);return}
    setBusy(true);setError('');
    Promise.all([javaRequest<Revision>(chPath+'/revisions/'+revision,token),javaRequest<TranslationSummary[]>(chPath+'/translations?revision='+revision,token)]).then(([v,items])=>{if(id===epoch.current){setSource(v);setSummaries(items)}}).catch(e=>{if(id===epoch.current)setError(String(e))}).finally(()=>{if(id===epoch.current)setBusy(false)});
    return()=>{epoch.current++}
  },[chPath,revision,token,retry]);
  async function changePolicy(value:boolean){
    if(policyLock.current)return;policyLock.current=true;setPolicyBusy(true);setNotice('');setError('');
    try{setPolicy(await javaRequest<Policy>(base+'/translation-policy',token,'PUT',{allowAi:value}));setNotice(value?'Author AI permission enabled.':'AI permission revoked. AI versions are no longer available to readers.')}
    catch(e){setError(String(e))}finally{policyLock.current=false;setPolicyBusy(false)}
  }
  async function openLanguage(v:string){
    if(lock.current||!source||dirty)return;const id=++epoch.current;setLanguage(v);setExisting(undefined);setTitle('');setBody('');setEditorReady(false);setConfirmation('');setError('');setBusy(true);
    try{const data=await javaRequest<Translation>(chPath+'/translations/'+v+'?revision='+revision,token);if(id===epoch.current){setExisting(data);setTitle(data.title??'');setBody(data.body??'');setEditorReady(true)}}
    catch(e){if(id===epoch.current){if(e instanceof ApiError&&e.status===404)setEditorReady(true);else setError(String(e))}}
    finally{if(id===epoch.current)setBusy(false)}
  }
  async function save(remove=false){
    if(lock.current||!language||!revision||!editorReady)return;const id=epoch.current;lock.current=true;setBusy(true);setError('');setNotice('');
    try{if(remove){await javaRequest(chPath+'/translations/'+language+'?revision='+revision,token,'DELETE');if(id===epoch.current){setExisting(undefined);setTitle('');setBody('');setNotice('Translation removed.')}}else{
      const value=await javaRequest<Translation>(chPath+'/translations/'+language,token,'PUT',{sourceRevision:revision,title:title.trim(),body:body.trim()});
      if(id===epoch.current){setExisting(value);setNotice('Author translation saved for revision '+revision+'.')}
    }
    const items=await javaRequest<TranslationSummary[]>(chPath+'/translations?revision='+revision,token);
    if(id===epoch.current){setSummaries(items);setDirty(false);setConfirmation('')}
    }catch(e){if(id===epoch.current)setError(String(e))}finally{lock.current=false;if(id===epoch.current)setBusy(false)}
  }
  const panel={padding:14,gap:10,borderRadius:14,borderWidth:1,borderColor:c.border,backgroundColor:c.surface};
  const choose=(v:Chapter)=>{setChapter(v);setRevision(v.publishedRevision??v.draftRevision);setNotice('')};
  function chip(label:string,onPress:()=>void,selected=false,disabled=false){return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected,disabled}} onPress={onPress} disabled={disabled} style={{padding:10,minHeight:42,borderWidth:1,borderRadius:12,borderColor:selected?c.accent:c.border,backgroundColor:selected?c.accentSoft:c.surface,opacity:disabled?0.5:1}}><Text style={{color:selected?c.accent:c.ink,fontWeight:'600'}}>{label}</Text></Pressable>}
  const languages=catalog?.targetLanguages.filter(v=>v!==book.language.toLowerCase().split('-')[0])??[];
  return <ReaderDialog title="Story translations" onClose={()=>{if(dirty){setConfirmation('close');return}onClose()}} busy={busy||policyBusy} wide>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:14,paddingBottom:8}}>
      <Text style={{color:c.ink,fontSize:19,fontWeight:'700'}}>{book.title}</Text>
      <View style={panel}><View style={{flexDirection:'row',alignItems:'center',gap:12}}><View style={{flex:1,gap:4}}><Text style={{color:c.ink,fontWeight:'700'}}>Allow AI translation</Text><Text style={{color:c.muted}}>Optional per-book permission. Enabling it allows a configured translation provider to process published chapter text when a reader requests translation. It does not grant commercial reuse rights.</Text></View><Switch accessibilityLabel="Allow AI translation" value={!!policy?.allowAi} disabled={!policy||policyBusy} onValueChange={v=>void changePolicy(v)}/></View>
        <Text style={{color:c.muted}}>{catalog?.aiAvailable?'AI translation service configured.':'AI provider unavailable. You can still publish manual translations.'}</Text>
      </View>
      <Text style={{color:c.ink,fontWeight:'700',fontSize:16}}>Choose chapter</Text>
      {chapters.length===0&&<Text style={{color:c.muted}}>Create a chapter first.</Text>}
      <View style={row}>{chapters.map(ch=><View key={ch.id}>{chip(ch.title,()=>choose(ch),chapter?.id===ch.id,busy||dirty)}</View>)}</View>
      {chapter&&<View style={panel}><Text style={{color:c.ink,fontWeight:'700'}}>Source revision</Text>
        <View style={row}>{Array.from(new Set([chapter.publishedRevision,chapter.draftRevision].filter((v):v is number=>v!=null))).map(v=><View key={v}>{chip('Revision '+v+(v===chapter.publishedRevision?' · Published':' · Draft'),()=>setRevision(v),revision===v,busy||dirty)}</View>)}</View>
        <Text style={{color:c.muted}}>Readers see only translations linked to the current published revision.</Text>
        {source&&<><Text style={{color:c.ink,fontWeight:'600'}}>{source.title}</Text><ScrollView nestedScrollEnabled style={{maxHeight:150}}><Text selectable style={{color:c.muted,lineHeight:21}}>{source.body}</Text></ScrollView></>}
      </View>}
      {source&&<View style={panel}><Text style={{color:c.ink,fontWeight:'700'}}>Target language</Text><View style={row}>{languages.map(v=>{const summary=summaries.find(s=>s.targetLanguage===v);return <View key={v}>{chip(translationLanguageName(v)+(summary?' · '+summary.origin+' '+summary.status:''),()=>void openLanguage(v),v===language,busy||dirty)}</View>})}</View></View>}
      {language&&source&&editorReady&&<View style={panel}>
        <Text style={{color:c.ink,fontWeight:'700'}}>{translationLanguageName(language)} translation</Text>
        {existing&&<Text style={{color:c.muted}}>Existing version: {existing.origin==='author'?'Author':'AI'} · {existing.status}. Saving replaces this target with an author-written translation.</Text>}
        <Field label="Translated chapter title" value={title} onChangeText={v=>{setTitle(v);setDirty(true);setNotice('');setConfirmation('')}} maxLength={200} editable={!busy}/>
        <Field label="Translated chapter text" value={body} onChangeText={v=>{setBody(v);setDirty(true);setNotice('');setConfirmation('')}} multiline maxLength={200000} editable={!busy} style={{minHeight:220,textAlignVertical:'top',writingDirection:['ar','ur'].includes(language)?'rtl':'auto'}}/>
        <Button label="Save author translation" disabled={busy||!title.trim()||!body.trim()||!dirty} onPress={()=>void save()}/>
        {dirty&&<Button secondary label="Discard translation edits" disabled={busy} onPress={()=>{setTitle(existing?.title??'');setBody(existing?.body??'');setDirty(false);setConfirmation('')}}/>}
        {existing&&<Button secondary label={confirmation==='delete'?'Confirm remove translation':'Remove translation'} disabled={busy||dirty} onPress={()=>confirmation==='delete'?void save(true):setConfirmation('delete')}/>}
      </View>}
      {confirmation==='close'&&<View style={panel}><Text style={{color:c.ink}}>Discard unsaved translation edits and close?</Text><Button label="Discard and close" onPress={onClose}/><Button secondary label="Keep editing" onPress={()=>setConfirmation('')}/></View>}
      {!!notice&&<Text accessibilityLiveRegion="polite" style={{color:c.accent}}>{notice}</Text>}
      {!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}
      {busy&&<Text style={{color:c.muted}}>Loading translation…</Text>}
      {!!error&&<Button secondary label="Reload translations" disabled={busy||dirty} onPress={()=>setRetry(v=>v+1)}/>}
    </ScrollView>
  </ReaderDialog>
}
