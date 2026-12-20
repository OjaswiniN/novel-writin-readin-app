import {useNarration} from './useNarration';
import {NarrationPanel} from './NarrationPanel';
import {useSleepTimer,timerLabel} from './useSleepTimer';
import {useEffect,useRef,useState} from 'react';
import {ScrollView,Text,View,Pressable} from 'react-native';
import {javaRequest} from '../../data/javaCloud';
import {useApp} from '../../app/AppProvider';
export const translationLanguageNames:Record<string,string>={en:'English',hi:'Hindi',ja:'Japanese',ko:'Korean',zh:'Chinese',es:'Spanish',fr:'French',de:'German',pt:'Portuguese',ar:'Arabic',ru:'Russian',bn:'Bengali',ta:'Tamil',te:'Telugu',mr:'Marathi',ur:'Urdu',it:'Italian',tr:'Turkish'};
export const translationLanguageName=(v:string)=>translationLanguageNames[v]??v;
export type TranslationSummary={targetLanguage:string;origin:'author'|'ai';status:'pending'|'processing'|'ready'|'failed';sourceRevision:number};
export type Translation=TranslationSummary&{id:string;title?:string|null;body?:string|null;updatedAt:string};
type Options={sourceRevision:number;sourceLanguage:string;allowAi:boolean;aiAvailable:boolean;targetLanguages:string[];translations:TranslationSummary[]};
type Colors={surface:string;ink:string;muted:string;accent:string;border:string};
export function ChapterTranslationView({bookId,chapterId,revision,colors:c,fontSize,onBack,onFinish}:{bookId:string;chapterId:string;revision:number;colors:Colors;fontSize:number;onBack:()=>void;onFinish:()=>void}){
  const {cloud}=useApp();const token=cloud.session?.token;
  const path='/reader/books/'+bookId+'/chapters/'+chapterId;
  const [options,setOptions]=useState<Options>();const [selected,setSelected]=useState('');const [result,setResult]=useState<Translation>();const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [reload,setReload]=useState(0);const [polls,setPolls]=useState(0);
  const audio=useNarration(cloud.session?.id??'local',result?.targetLanguage??selected??'en');
  const sleep=useSleepTimer(()=>audio.stop());
  const [narrationOpen,setNarrationOpen]=useState(false);
  const epoch=useRef(0);
  useEffect(()=>{
    const id=++epoch.current;setOptions(undefined);setSelected('');setResult(undefined);setError('');setBusy(true);setPolls(0);
    if(!token){setBusy(false);setError('Sign in to read translations.');return}
    javaRequest<Options>(path+'/translation-options',token).then(v=>{if(id===epoch.current){if(v.sourceRevision!==revision){setError('The author published a newer revision. Reopen the chapter to see its translations.');return}setOptions(v)}}).catch(e=>{if(id===epoch.current)setError(String(e))}).finally(()=>{if(id===epoch.current)setBusy(false)});
    return()=>{epoch.current++}
  },[token,path,revision,reload]);
  async function openLanguage(language:string,request=false){
    audio.stop();sleep.start(0);setNarrationOpen(false);
    const id=++epoch.current;setSelected(language);setResult(undefined);setBusy(true);setError('');
    try{const data=await javaRequest<Translation>(path+'/translations/'+language,token,request?'POST':'GET');if(id===epoch.current){if(data.sourceRevision!==revision)throw Error('This chapter was updated. Reopen the original chapter.');setResult(data)}}
    catch(e){if(id===epoch.current)setError(e instanceof Error?e.message:String(e))}
    finally{if(id===epoch.current)setBusy(false)}
  }
  useEffect(()=>{
    if(!result||!selected||busy||polls>=12||!['pending','processing'].includes(result.status))return;
    const timer=setTimeout(()=>{setPolls(n=>n+1);void openLanguage(selected)},5000);return()=>clearTimeout(timer)
  },[result,selected,busy,polls]);
  function button(label:string,onPress:()=>void,selected=false,disabled=false){return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected,disabled}} disabled={disabled} onPress={onPress} style={{minHeight:44,padding:10,borderRadius:12,borderColor:selected?c.accent:c.border,borderWidth:1,justifyContent:'center',opacity:disabled?0.5:1}}><Text style={{color:selected?c.accent:c.ink,fontWeight:'600'}}>{label}</Text></Pressable>}
  const available=options?.translations??[];const missing=options?.targetLanguages.filter(t=>!available.some(v=>v.targetLanguage===t))??[];
  return <View style={{flex:1,gap:12}}>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8}}>{button('Back to original',onBack)}<Text style={{color:c.ink,fontWeight:'700',fontSize:16}}>Chapter translation</Text></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:14,paddingBottom:24}}>
      {result?.status==='ready'&&result.title&&result.body!=null?<View style={{gap:12}}>
        <Text style={{color:c.accent,fontWeight:'600'}}>{translationLanguageName(result.targetLanguage)} · {result.origin==='author'?'Author translation':'AI translation (may contain errors)'}</Text>
        <Text style={{color:c.ink,fontSize:fontSize+5,fontWeight:'700'}}>{result.title}</Text>
        {button(narrationOpen?'Hide narration controls':'Listen to translation',()=>setNarrationOpen(v=>!v))}
        {(narrationOpen||audio.status==='playing'||audio.status==='paused')&&<NarrationPanel audio={audio} colors={c} text={result.body} compact={!narrationOpen}/>}
        {narrationOpen&&<><Text style={{color:c.muted}}>Sleep timer {sleep.deadline?'· '+timerLabel(sleep.remaining):'· Off'}</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{[0,5,15,30,60].map(m=><View key={m}>{button(m?m+' min':'Cancel timer',()=>sleep.start(m))}</View>)}</View></>}
        <Text selectable style={{color:c.ink,fontSize,lineHeight:fontSize*1.8,writingDirection:['ar','ur'].includes(result.targetLanguage)?'rtl':'auto'}}>{result.body}</Text>
        <Text style={{color:c.muted}}>Inline comments, highlights and original-page progress remain attached to the original text. Finish only after reading this chapter.</Text>
        {button('Finish translated chapter',onFinish)}{button('Choose another language',()=>{audio.stop();sleep.start(0);setNarrationOpen(false);setResult(undefined);setSelected('');setPolls(0)})}
      </View>:<>
        <Text style={{color:c.muted}}>Original text and annotations are preserved. Choose an available translation of this published chapter.</Text>
        {options&&<>
          <Text style={{color:c.ink,fontWeight:'700'}}>Available translations</Text>
          {available.length===0&&<Text style={{color:c.muted}}>No translations published for this chapter yet.</Text>}
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{available.map(v=><View key={v.targetLanguage}>{button(translationLanguageName(v.targetLanguage)+(v.origin==='author'?' · Author':' · AI')+(v.status==='ready'?'':' · '+v.status),()=>{setPolls(0);void openLanguage(v.targetLanguage)},selected===v.targetLanguage,busy)}</View>)}</View>
          {options.allowAi&&options.aiAvailable?<><Text style={{color:c.ink,fontWeight:'700'}}>Request AI translation</Text><Text style={{color:c.muted}}>Author permission is enabled. Translation may take some time.</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{missing.map(v=><View key={v}>{button('Request '+translationLanguageName(v),()=>{setPolls(0);void openLanguage(v,true)},false,busy)}</View>)}</View></>:<Text style={{color:c.muted}}>{options.allowAi?'AI translation provider is not configured.':'The author has not enabled AI translation.'}</Text>}
        </>}
        {!!result&&['pending','processing'].includes(result.status)&&<Text style={{color:c.muted}}>Translation queued or processing. You can return to the original chapter while it runs.</Text>}
        {result?.status==='failed'&&<Text style={{color:c.muted}}>Translation failed. The author can remove the failed version before requesting another.</Text>}
        {!!selected&&button('Check translation status',()=>{setPolls(0);void openLanguage(selected)},false,busy)}
      </>}
      {!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}
      {busy&&<Text accessibilityLiveRegion="polite" style={{color:c.muted}}>Loading translation…</Text>}
      {button('Refresh translations',()=>setReload(v=>v+1),false,busy)}
    </ScrollView>
  </View>
}
