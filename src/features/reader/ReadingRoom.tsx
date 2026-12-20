import {useNarration} from './useNarration';
import {NarrationPanel} from './NarrationPanel';
import {useSleepTimer,timerLabel} from './useSleepTimer';
import {ReaderToolsPanel,type SearchHit} from './ReaderToolsPanel';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {javaRequest,NetworkError} from '../../data/javaCloud';
import {type CloudAnnotation,type AnnotationKind} from '../../data/readerCollections';
import {cachedAnnotations,cacheAnnotations,refreshAnnotations,offlineAdd,offlineRemove,syncOfflineAnnotations,type AnnotationDraft} from '../../data/offlineAnnotations';
import { paragraphs } from '../writer/paragraphs';
import {ChapterTranslationView} from './ChapterTranslationView';
import { LiveCommentPanel, paragraphRange } from './LiveCommentPanel';
import type { Chapter } from '../../shared/types/domain';
import { useState, useEffect, useRef, type ReactNode, type ComponentRef } from 'react';
import { Modal, ScrollView, Text, View, Pressable, TextInput, Animated, AccessibilityInfo, KeyboardAvoidingView, Platform, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../../app/AppProvider';
import type { Book } from '../../shared/types/domain';
import { row } from '../../shared/design/Controls';
import { useAppTheme } from '../../shared/design/AppTheme';
import { typography } from '../../shared/design/theme';

export function ReadingRoom({ book, close,onPageProgress,onChapterFinished,chapterOptions,activeChapter,onSelectChapter,translationSource,offlineSource=false,offlineAccountId,onOpenSearchResult }: {
  book: Book; close: () => void;
  onPageProgress?:(chapter:Chapter,offset:number)=>Promise<void>;
  onChapterFinished?:()=>void;
  chapterOptions?:string[];activeChapter?:number;onSelectChapter?:(index:number)=>void;
  onOpenSearchResult?:(hit:SearchHit)=>void;
  offlineSource?:boolean;
  offlineAccountId?:string;
  translationSource?:{chapterId:string;revision:number};
}) {
  const { cloud } = useApp();
  const readingAccount=offlineSource&&offlineAccountId?offlineAccountId:cloud.session?.id;
  const readingToken=offlineSource?undefined:cloud.session?.token;
  const { colors: base } = useAppTheme();
  const [paper,setPaper]=useState('White');
  const [highContrast,setHighContrast]=useState(false);
  const [letterSpace,setLetterSpace]=useState(0);
  const [settings,setSettings]=useState(false);
  const [contents,setContents]=useState(false);
  const [font,setFont]=useState('Original');
  const [line,setLine]=useState(0);
  const [margin,setMargin]=useState(8);
  const papers:Record<string,{surface:string;ink:string;muted:string;accent:string;border:string}>={White:{surface:'#FFFFFF',ink:'#20202B',muted:'#625E68',accent:'#604080',border:'#DDD8E0'},Sepia:{surface:'#F4E9D5',ink:'#392C20',muted:'#75614C',accent:'#805735',border:'#D9C7AD'},Lavender:{surface:'#F1EAF7',ink:'#30213F',muted:'#665775',accent:'#704B92',border:'#D8CBE6'},Midnight:{surface:'#181923',ink:'#E8E4EF',muted:'#B9B3C8',accent:'#C9A8F2',border:'#393748'}};
  const c={...base,...(papers[paper]??papers.White),...(highContrast?(paper==='Midnight'?{surface:'#000000',ink:'#FFFFFF',muted:'#E5E5E5',accent:'#F2D7FF',border:'#FFFFFF'}:{surface:'#FFFFFF',ink:'#000000',muted:'#292929',accent:'#442065',border:'#333333'}):{})};
  function ReaderButton({label,onPress,disabled=false,secondary=false}:{label:string;onPress:()=>void;disabled?:boolean;secondary?:boolean}){
    return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={{minHeight:44,justifyContent:'center',paddingHorizontal:12,borderRadius:10,backgroundColor:secondary?'transparent':c.accent,opacity:disabled?0.35:1}}><Text style={{color:secondary?c.ink:paper==='Midnight'?'#181923':'#FFFFFF',fontSize:13,fontWeight:'600'}}>{label}</Text></Pressable>
  }
  const [inlineComments,setInlineComments]=useState(false);
  const [commentTarget,setCommentTarget]=useState<{chapter:number;paragraph?:string}|null>(null);
  const [tools,setTools]=useState(false);
  const [translationOpen,setTranslationOpen]=useState(false);
  const [focus,setFocus]=useState(false);
  const [query,setQuery]=useState('');
  const [tool,setTool]=useState('Search');
  const [localMarks,setMarks]=useState<number[]>([]);
  const [cloudMarks,setCloudMarks]=useState<CloudAnnotation[]>([]);
  const [annotationReload,setAnnotationReload]=useState(0);
  const markLock=useRef(false);
  const [markError,setMarkError]=useState('');
  const [marksReady,setMarksReady]=useState(false);
  const [localAnnotations,setLocalAnnotations]=useState(false);
  const markKey='@taleo/reader-bookmarks/'+(readingAccount??'local')+'/'+book.id+'/'+(book.chapters?.[0]?.id??'all');
  useEffect(()=>{
    let active=true;setMarksReady(false);setMarks([]);setCloudMarks([]);setMarkError('');setLocalAnnotations(false);
    if(translationSource&&readingAccount){
      const id=readingAccount,token=readingToken;
      const scope={bookId:book.id,chapterId:translationSource.chapterId,chapterRevision:translationSource.revision};
      async function load(){
        if(offlineSource){const rows=await cachedAnnotations(id,scope);if(active){setCloudMarks(rows);setMarksReady(true);setLocalAnnotations(true)}return}
        try{
          if(!token)throw Error('Sign in to load cloud annotations.');
          const pending=await syncOfflineAnnotations(id,token);
          const rows=await refreshAnnotations(id,scope,token);
          if(active){setCloudMarks(rows);setMarksReady(true);setLocalAnnotations(pending.some(op=>op.mark.bookId===scope.bookId&&op.mark.chapterId===scope.chapterId&&op.mark.chapterRevision===scope.chapterRevision))}
        }catch(e){
          if(e instanceof NetworkError){const rows=await cachedAnnotations(id,scope);if(active){setCloudMarks(rows);setMarksReady(true);setLocalAnnotations(true)}}
          else throw e;
        }
      }
      void load().catch(e=>{if(active)setMarkError(String(e))});return()=>{active=false};
    }
    AsyncStorage.getItem(markKey).then(raw=>{if(active){const v=JSON.parse(raw??'[]');setMarks(Array.isArray(v)?v.filter(n=>Number.isInteger(n)&&n>=0):[]);setMarksReady(true)}}).catch(()=>{if(active)setMarkError('Bookmarks could not load.')});return()=>{active=false};
  },[markKey,readingAccount,readingToken,translationSource?.chapterId,translationSource?.revision,annotationReload,offlineSource]);
  async function persistDraft(draft:AnnotationDraft){
    if(!readingAccount)throw Error('Sign in first.');
    const id=readingAccount,token=readingToken;
    if(offlineSource||localAnnotations){setCloudMarks(await offlineAdd(id,book.id,draft));return false}
    if(!token)throw Error('Sign in first.');
    try{
      const v=await javaRequest<CloudAnnotation>('/reader/books/'+book.id+'/annotations',token,'POST',draft);
      const rows=[...cloudMarks.filter(a=>a.id!==v.id),v];setCloudMarks(rows);
      void cacheAnnotations(id,v,rows).catch(()=>{});return true;
    }catch(e){
      if(!(e instanceof NetworkError))throw e;
      setCloudMarks(await offlineAdd(id,book.id,draft));setLocalAnnotations(true);return false;
    }
  }
  async function toggleMark(n:number){
    if(!marksReady||markLock.current)return;markLock.current=true;setMarksReady(false);
    try{
      if(translationSource&&readingAccount){
        const p=pages[n];if(!p)return;
        const id=readingAccount,token=readingToken;
        const start=Array.from(p.chapter.body.slice(0,p.start)).length;
        const matches=cloudMarks.filter(v=>v.kind==='bookmark'&&bookmarkPage(v)===n);
        if(matches.length){
          if(offlineSource||localAnnotations)setCloudMarks(await offlineRemove(id,matches));
          else try{
            if(!token)throw Error('Sign in first.');
            for(const item of matches)await javaRequest('/reader/annotations/'+item.id+'?expectedVersion='+item.version,token,'DELETE');
            const rows=cloudMarks.filter(v=>!matches.some(m=>m.id===v.id));setCloudMarks(rows);
            void cacheAnnotations(id,matches[0]!,rows).catch(()=>{});
          }catch(e){
            if(!(e instanceof NetworkError))throw e;
            setCloudMarks(await offlineRemove(id,matches));setLocalAnnotations(true);
          }
        }else await persistDraft({chapterId:translationSource.chapterId,chapterRevision:translationSource.revision,kind:'bookmark',startOffset:start,endOffset:start,note:''});
      }else{const next=localMarks.includes(n)?localMarks.filter(x=>x!==n):[...localMarks,n];await AsyncStorage.setItem(markKey,JSON.stringify(next));setMarks(next)}
      setMarkError('');
    }catch(e){setMarkError(e instanceof Error?e.message:'Bookmark could not save.');if(translationSource)setAnnotationReload(v=>v+1)}
    finally{markLock.current=false;setMarksReady(true)}
  }
  const pages = (
    book.chapters?.length ? book.chapters : [{ title: book.title, body: book.description }]
  ).flatMap((chapter, i) => {
    const parts = chapter.body.match(/[\s\S]{1,1350}(?:\s+|$)|[\s\S]{1,1350}/gu) ?? [''];
    let offset = 0;
    return parts.map((body) => {
      const start = offset;
      offset += body.length;
      return { title: chapter.title, body, chapter: chapter as Chapter, start };
    });
  });
  function bookmarkPage(annotation:CloudAnnotation){
    const index=pages.findIndex(p=>{const start=Array.from(p.chapter.body.slice(0,p.start)).length;const end=start+Array.from(p.body).length;return annotation.startOffset>=start&&annotation.startOffset<end});
    return index>=0?index:Math.max(0,pages.length-1);
  }
  const marks=translationSource?Array.from(new Set(cloudMarks.filter(v=>v.kind==='bookmark').map(bookmarkPage))):localMarks;
  const [position, setPosition] = useState(Math.min(book.position ?? 0, pages.length - 1));
  const [size, setSize] = useState(19);
  const scrollRef=useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollY=useRef(0);
  const swipeStart=useRef<{x:number;y:number}|null>(null);
  const navigating=useRef(false);
  const [swipe,setSwipe]=useState(true);
  const [autoScroll,setAutoScroll]=useState(false);
  const [scrollSpeed,setScrollSpeed]=useState(24);
  const [autoNarrateNext,setAutoNarrateNext]=useState(false);
  const [ruler,setRuler]=useState(false);
  const [continuous,setContinuous]=useState(false);
  const [settingSection,setSettingSection]=useState('');
  const [transition,setTransition]=useState('Fade');
  const [reduced,setReduced]=useState(false);
  const [prefsReady,setPrefsReady]=useState(false);
  const [prefsError,setPrefsError]=useState('');
  const motion=useRef(new Animated.Value(1)).current;
  const globalPrefKey='@taleo/reading-defaults/'+(readingAccount??'local');
  const prefKey='@taleo/reading-appearance/'+(readingAccount??'local')+'/'+book.id;
  useEffect(()=>{let active=true;setPrefsReady(false);setPaper('White');setFont('Original');setLine(0);setMargin(8);setSize(19);setTransition('Fade');setHighContrast(false);setLetterSpace(0);setRuler(false);Promise.all([AsyncStorage.getItem(globalPrefKey),AsyncStorage.getItem(prefKey)]).then(([defaults,raw])=>{if(!active)return;const p={...JSON.parse(defaults??'{}'),...JSON.parse(raw??'{}')};if(['Original','White','Sepia','Lavender','Midnight'].includes(p.paper))setPaper(p.paper);if(['Original','Serif','Sans','Mono'].includes(p.font))setFont(p.font);if([0,1.4,1.8,2.2].includes(p.line))setLine(p.line);if([8,24,40].includes(p.margin))setMargin(p.margin);if(typeof p.size==='number'&&p.size>=15&&p.size<=40)setSize(p.size);if(['None','Fade','Slide'].includes(p.transition))setTransition(p.transition);setHighContrast(p.highContrast===true);setLetterSpace(p.letterSpace===1?1:0);setRuler(p.ruler===true);setPrefsReady(true)}).catch(()=>{if(active)setPrefsError('Appearance preferences could not load.')});return()=>{active=false}},[prefKey,globalPrefKey]);
  useEffect(()=>{if(prefsReady)AsyncStorage.setItem(prefKey,JSON.stringify({paper,font,line,margin,size,transition,highContrast,letterSpace,ruler})).catch(()=>setPrefsError('Appearance preferences could not save.'))},[prefKey,prefsReady,paper,font,line,margin,size,transition,highContrast,letterSpace,ruler]);
  useEffect(()=>{let active=true;AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(active)setReduced(v)}).catch(()=>{});const sub=AccessibilityInfo.addEventListener('reduceMotionChanged',setReduced);return()=>{active=false;sub.remove()}},[]);
  useEffect(()=>{motion.stopAnimation();if(reduced||transition==='None'){motion.setValue(1);return}motion.setValue(0);const animation=Animated.timing(motion,{toValue:1,duration:220,useNativeDriver:true});animation.start();return()=>animation.stop()},[position,transition,reduced,motion]);
  async function applyDefaults(){try{await AsyncStorage.setItem(globalPrefKey,JSON.stringify({paper,font,line,margin,size,transition}));setPrefsError('Default preferences saved for books without custom settings.')}catch{setPrefsError('Could not save defaults.')}}
  function resetAppearance(){setPaper('White');setFont('Original');setLine(0);setMargin(8);setSize(19);setTransition('Fade');setHighContrast(false);setLetterSpace(0);setRuler(false);setPrefsError('Default appearance restored for this book.')}
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [selection,setSelection]=useState<{index:number;text:string}|null>(null);
  const [note,setNote]=useState('');
  const [annotationStatus,setAnnotationStatus]=useState('');
  const [annotationBusy,setAnnotationBusy]=useState(false);
  const [highlights,setHighlights]=useState<Record<string,string>>({});
  const highlightKey='@taleo/paragraph-colors/'+(readingAccount??'local')+'/'+book.id;
  useEffect(()=>{let active=true;setHighlights({});if(translationSource)return;AsyncStorage.getItem(highlightKey).then(raw=>{if(active&&raw)setHighlights(JSON.parse(raw))}).catch(()=>{});return()=>{active=false}},[highlightKey,translationSource?.chapterId]);
  useEffect(()=>{setSelection(null);setNote('');setAnnotationStatus('')},[position]);
  async function saveAnnotation(kind:'Highlights'|'Vocabulary'|'Quotes'|'Notes',color?:string){
    if(!selection||annotationBusy||markLock.current)return;
    if(!readingAccount){setAnnotationStatus('Sign in to save to your private library.');return}
    markLock.current=true;setAnnotationBusy(true);
    try{
      if(translationSource){
        if(!marksReady){setAnnotationStatus('Cloud collections are still loading. Retry if needed.');return}
        const range=paragraphRange(page.chapter.body,page.start,page.body,selection.index);
        if(!range||range.startOffset===range.endOffset){setAnnotationStatus('Select a nonempty paragraph.');return}
        const kinds:Record<typeof kind,AnnotationKind>={Highlights:'highlight',Vocabulary:'vocabulary',Quotes:'quote',Notes:'note'};
        const synced=await persistDraft({
          chapterId:translationSource.chapterId,chapterRevision:translationSource.revision,kind:kinds[kind],
          startOffset:range.startOffset,endOffset:Math.min(range.endOffset,range.startOffset+4000),
          note:kind==='Notes'||kind==='Vocabulary'?note.trim():'',...(color?{color}:{})});
        setAnnotationStatus(synced?'Saved privately to '+kind+' in the cloud.':'Saved privately on this device · sync pending.');return;
      }
      const keys={Highlights:'@taleo/highlights',Vocabulary:'@wrivo/vocabulary',Quotes:'@wrivo/quotes',Notes:'@taleo/highlights'};
      const key=keys[kind]+'-'+readingAccount;
      const raw=await AsyncStorage.getItem(key);
      const old=JSON.parse(raw??'[]');
      const entry=(kind==='Notes'?'Note: '+note.trim()+' — ':kind==='Vocabulary'?note.trim()+' — ':'')+selection.text+' — '+book.title+' / '+(pages[position]?.title??'Chapter');
      await AsyncStorage.setItem(key,JSON.stringify([...new Set([...(Array.isArray(old)?old:[]),entry])]));
      if(color){const next={...highlights,[position+':'+selection.index]:color};await AsyncStorage.setItem(highlightKey,JSON.stringify(next));setHighlights(next)}
      setAnnotationStatus('Saved privately to '+(kind==='Notes'?'Highlights':kind)+'.');
    }catch{setAnnotationStatus('Could not save. Please retry.')}finally{markLock.current=false;setAnnotationBusy(false)}
  }
  const page = pages[position] ?? pages[0]!;
  const audio=useNarration(readingAccount??'local',book.language??'en',()=>{if(autoNarrateNext&&position+1<pages.length)void go(position+1,false,false,true)});
  const sleep=useSleepTimer(()=>{audio.stop();setAutoScroll(false)});
  const audioActive=audio.status==='playing'||audio.status==='paused';
  useEffect(()=>{if(translationOpen||commentTarget)audio.stop()},[translationOpen,commentTarget]);
  function sleepControls(){return <View style={{gap:6}}><Text style={{color:c.ink,fontWeight:'600'}}>Sleep timer {sleep.deadline?'· '+timerLabel(sleep.remaining):'· Off'}</Text><View style={{flexDirection:'row',flexWrap:'wrap'}}>{[0,5,15,30,60].map(v=><ReaderButton key={v} secondary label={v?v+' min':'Cancel timer'} onPress={()=>sleep.start(v)}/>)}</View><Text style={{color:c.muted}}>Stops narration and auto-scroll in this reader when time runs out.</Text></View>}
  function paragraphHighlight(index:number){
    if(!translationSource)return highlights[position+':'+index];
    const range=paragraphRange(page.chapter.body,page.start,page.body,index);
    if(!range)return undefined;
    return cloudMarks.find(v=>v.kind==='highlight'&&v.startOffset<range.endOffset&&v.endOffset>range.startOffset)?.color??(cloudMarks.some(v=>v.kind==='highlight'&&v.startOffset<range.endOffset&&v.endOffset>range.startOffset)?'#F6E3A0':undefined);
  }
  const chapterStart=pages.reduce((start,p,i)=>i<=position&&p.start===0?i:start,0);
  const track = cloud.session && /^(sample|public|story)-/.test(book.id);
  async function go(next: number, exit = false, finish = false,narrateNext=false) {
    if (busy||navigating.current) return;
    navigating.current=true;
    if(!narrateNext)audio.stop();
    setBusy(true);
    setError('');
    try {
      if(onPageProgress){
        const target=pages[finish?position:next];
        if(target)await onPageProgress(target.chapter,Array.from(finish?target.chapter.body:target.chapter.body.slice(0,target.start)).length);
      }else if (track)
        await cloud.record(book, {
          position: next,
          lastReadAt: Date.now(),
          progress: finish ? 100 : Math.max(1, Math.floor((100 * next) / pages.length)),
        });
      if(finish&&onChapterFinished)onChapterFinished();
      else if (exit) close();
      else {setPosition(next);if(narrateNext&&pages[next]&&(!sleep.deadline||Date.now()<sleep.deadline))audio.play(pages[next]!.body)}
    } catch {
      setError('Progress could not sync. You can still read on this device.');
      if (!exit) setPosition(next);
    } finally {
      navigating.current=false;
      setBusy(false);
    }
  }
  useEffect(()=>{scrollY.current=0;scrollRef.current?.scrollTo({y:0,animated:false})},[position]);
  useEffect(()=>{if(!autoScroll||settings||tools||contents||selection||commentTarget)return;const timer=setInterval(()=>{scrollY.current+=scrollSpeed/10;scrollRef.current?.scrollTo({y:scrollY.current,animated:false})},100);return()=>clearInterval(timer)},[autoScroll,scrollSpeed,settings,tools,contents,selection,commentTarget,position]);

  if(translationOpen&&translationSource)return <Modal onRequestClose={()=>setTranslationOpen(false)}><SafeAreaView style={{flex:1,backgroundColor:c.surface}}><View style={{flex:1,maxWidth:720,width:'100%',alignSelf:'center',padding:20}}><ChapterTranslationView bookId={book.id} chapterId={translationSource.chapterId} revision={translationSource.revision} colors={c} fontSize={size} onBack={()=>setTranslationOpen(false)} onFinish={()=>{setTranslationOpen(false);void go(position,true,true)}}/></View></SafeAreaView></Modal>;
  return (
    <Modal onRequestClose={() => void go(position, true)}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.surface }}>
        <View style={{ flex: 1, maxWidth: 720, alignSelf: 'center', width: '100%', padding: 20, gap: 12 }}>
          {focus?<ReaderButton secondary label="Exit focus" onPress={()=>setFocus(false)}/>:<View style={{flexDirection:'row',alignItems:'center',gap:4}}>
            <Pressable accessibilityRole="button" accessibilityLabel="Close reader" onPress={()=>error?close():void go(position,true)} style={{padding:10}}><Ionicons name="arrow-back" size={22} color={c.ink}/></Pressable>
            <View style={{flex:1,minWidth:0}}><Text numberOfLines={1} style={{color:c.ink,fontWeight:'600'}}>{book.title}</Text><Text numberOfLines={1} style={{color:c.muted,fontSize:11}}>{book.author}</Text></View>
            <Pressable accessibilityRole="checkbox" accessibilityLabel="Bookmark page" aria-checked={marks.includes(position)} accessibilityState={{checked:marks.includes(position)}} disabled={!marksReady||annotationBusy} onPress={()=>void toggleMark(position)} style={{padding:8}}><Ionicons name={marks.includes(position)?'bookmark':'bookmark-outline'} size={22} color={c.accent}/></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Chapter contents" onPress={()=>{setContents(!contents);setSettings(false);setTools(false)}} style={{padding:8}}><Ionicons name="list-outline" size={22} color={c.ink}/></Pressable>
            <ReaderButton secondary label="Aa" onPress={()=>{setSettings(!settings);setSettingSection('');setContents(false);setTools(false)}}/>
            <Pressable accessibilityRole="button" accessibilityLabel="More reading options" onPress={()=>{setTools(!tools);setTool('Menu');setSettings(false);setContents(false)}} style={{padding:8}}><Ionicons name="ellipsis-horizontal" size={22} color={c.ink}/></Pressable>
          </View>}
          {!!markError&&<View style={{gap:4}}><Text style={{color:c.ink}}>{markError}</Text>{translationSource&&<ReaderButton secondary label="Reload private annotations" onPress={()=>setAnnotationReload(v=>v+1)}/>}</View>}
          {tools&&!focus&&<View style={{padding:12,borderRadius:12,borderWidth:1,borderColor:c.border,gap:8}}>
            <View style={{flexDirection:'row',flexWrap:'wrap',gap:4}}>{(tool==='Menu'?(offlineSource?['Search','Bookmarks','Listen','Focus']:['Search',...(translationSource&&readingToken?['Book search','Recap','Characters']:[]),'Bookmarks','Ask the book','Translate','Listen','Focus','Offline reading','Chapter comments']):['Menu']).map(t=><ReaderButton key={t} secondary label={t} onPress={()=>{if(t==='Translate'&&translationSource){setTranslationOpen(true);setTools(false);setAutoScroll(false);setSelection(null)}else if(t==='Focus'){setFocus(true);setTools(false)}else if(t==='Chapter comments'){setCommentTarget({chapter:chapterStart});setTools(false);setAutoScroll(false)}else setTool(t)}}/>)}</View>
            {tool==='Menu'?null:tool==='Listen'?<ScrollView style={{maxHeight:320}}><NarrationPanel audio={audio} colors={c} text={page.body} autoNext={autoNarrateNext} setAutoNext={setAutoNarrateNext}/>{sleepControls()}</ScrollView>:(tool==='Book search'||tool==='Recap'||tool==='Characters')&&translationSource&&readingToken?<ReaderToolsPanel key={tool+'/'+translationSource.chapterId} tool={tool} colors={c} bookId={book.id} chapterId={translationSource.chapterId} token={readingToken} onOpen={hit=>{setTools(false);onOpenSearchResult?.(hit)}}/>:tool==='Search'?<><TextInput value={query} onChangeText={setQuery} placeholder="Find in current chapter" placeholderTextColor={c.muted} style={{color:c.ink,borderWidth:1,borderColor:c.border,padding:10,borderRadius:8}}/><ScrollView style={{maxHeight:140}}>{query.trim().length>1&&pages.map((p,i)=>p.body.toLowerCase().includes(query.trim().toLowerCase())?<ReaderButton key={i} secondary label={p.title+' · Page '+(i+1)} onPress={()=>{setTools(false);void go(i)}}/>:null)}</ScrollView></>:tool==='Bookmarks'?<ScrollView style={{maxHeight:140}}>{marks.length?marks.filter(n=>Number.isInteger(n)&&n>=0&&n<pages.length).map(n=><ReaderButton key={n} secondary label={(pages[n]?.title??'Chapter')+' · Page '+(n+1)} onPress={()=>{setTools(false);void go(n)}}/>):<Text style={{color:c.muted}}>No bookmarks yet.</Text>}</ScrollView>:<><Text style={{color:c.ink,fontWeight:'600'}}>{tool}</Text><Text style={{color:c.muted}}>{tool==='Ask the book'?'Planned: answers limited to your reading position.':tool==='Transitions'?'Planned: page curl, slide, fade and continuous scroll.':tool==='Characters'?'Planned: spoiler-free character directory.':tool==='Recap'?'Planned: recap of previously read chapters.':'This service is not connected yet.'}</Text></>}
          </View>}
          {settings&&<ScrollView style={{maxHeight:340}} contentContainerStyle={{gap:10,padding:12,borderWidth:1,borderColor:c.border,borderRadius:14}}>
          <Text style={{color:c.ink,fontWeight:'700',fontSize:16}}>Reading settings</Text>
          {['Appearance','Typography','Page animations','Reading layout','Auto-scroll','Accessibility','Audio & narration','Reading interactions','Language'].map(s=><Pressable key={s} accessibilityRole="button" accessibilityState={{expanded:settingSection===s}} onPress={()=>setSettingSection(settingSection===s?'':s)} style={{flexDirection:'row',justifyContent:'space-between',paddingVertical:10,borderBottomWidth:1,borderColor:c.border}}><Text style={{color:c.ink}}>{s}</Text><Ionicons name={settingSection===s?'chevron-up':'chevron-down'} size={16} color={c.muted}/></Pressable>)}
          {settingSection==='Typography'&&<View style={[row,{justifyContent:'space-between'}]}><ReaderButton secondary label="A−" onPress={()=>setSize(Math.max(15,size-2))}/><Text style={{color:c.ink}}>Text size · {size}</Text><ReaderButton secondary label="A+" onPress={()=>setSize(Math.min(40,size+2))}/></View>}{settingSection==='Page animations'&&<><Text style={{color:c.ink,fontWeight:'600'}}>Page transition</Text><View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>{['None','Fade','Slide'].map(v=><ReaderButton key={v} secondary={transition!==v} label={v} onPress={()=>setTransition(v)}/>)}</View>{reduced&&<Text style={{color:c.muted}}>System reduced motion is enabled.</Text>}</>}
            {([{label:'Paper',values:['Original','White','Sepia','Lavender','Midnight'],selected:paper,change:setPaper},{label:'Font',values:['Original','Serif','Sans','Mono'],selected:font,change:setFont},{label:'Line spacing',values:['Original','Compact','Comfortable','Wide'],selected:line===0?'Original':line===1.4?'Compact':line===1.8?'Comfortable':'Wide',change:(v:string)=>setLine(v==='Original'?0:v==='Compact'?1.4:v==='Comfortable'?1.8:2.2)},{label:'Margins',values:['Narrow','Medium','Wide'],selected:margin===8?'Narrow':margin===24?'Medium':'Wide',change:(v:string)=>setMargin(v==='Narrow'?8:v==='Medium'?24:40)}]).filter(group=>settingSection==='Appearance'?group.label==='Paper':settingSection==='Typography'?group.label!=='Paper':false).map(group=><View key={group.label} style={{gap:6}}><Text style={{color:c.ink,fontWeight:'600'}}>{group.label}</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{group.values.map(v=><Pressable key={v} accessibilityRole="button" accessibilityState={{selected:group.selected===v}} onPress={()=>group.change(v)} style={{padding:9,borderRadius:18,borderWidth:1,borderColor:group.selected===v?c.accent:c.border}}><Text style={{color:c.ink}}>{v}</Text></Pressable>)}</View></View>)}
          {settingSection==='Accessibility'&&<Text style={{color:c.muted}}>System reduced motion: {reduced?'On':'Off'}. Adjust contrast, letter spacing and the reading guide below.</Text>}
          {settingSection==='Reading layout'&&<View style={{gap:6}}><ReaderButton secondary={!continuous} label="Continue at page end" onPress={()=>setContinuous(!continuous)}/><ReaderButton secondary={!swipe} label={swipe?'Swipe navigation on':'Swipe navigation off'} onPress={()=>setSwipe(!swipe)}/><Text style={{color:c.muted}}>{continuous?'On · Next page opens when you reach the bottom while scrolling.':'Off · Use page navigation.'}</Text></View>}
          {settingSection==='Auto-scroll'&&<View style={{gap:6}}><ReaderButton label={autoScroll?'Pause auto-scroll':'Start auto-scroll'} onPress={()=>{setAutoScroll(!autoScroll);setSettings(false)}}/><Text style={{color:c.ink}}>Speed</Text><View style={{flexDirection:'row',flexWrap:'wrap'}}>{[12,24,48].map((v,i)=><ReaderButton key={v} secondary={scrollSpeed!==v} label={['Slow','Medium','Fast'][i]??'Speed'} onPress={()=>setScrollSpeed(v)}/>)}</View>{sleepControls()}</View>}
          {settingSection==='Accessibility'&&<View style={{gap:6}}><ReaderButton secondary={!ruler} label={ruler?'Reading guide on':'Reading guide off'} onPress={()=>setRuler(!ruler)}/><ReaderButton secondary={!highContrast} label={highContrast?'High contrast on':'High contrast off'} onPress={()=>setHighContrast(!highContrast)}/><ReaderButton secondary={!letterSpace} label={letterSpace?'Letter spacing expanded':'Letter spacing normal'} onPress={()=>setLetterSpace(v=>v?0:1)}/></View>}
          {settingSection==='Language'&&translationSource&&!offlineSource&&<ReaderButton label="Change reading language" onPress={()=>{setTranslationOpen(true);setSettings(false);setAutoScroll(false);setSelection(null)}}/>}
          {settingSection==='Audio & narration'&&<><NarrationPanel audio={audio} colors={c} text={page.body} autoNext={autoNarrateNext} setAutoNext={setAutoNarrateNext}/>{sleepControls()}</>}{settingSection==='Language'&&!translationSource&&<Text style={{color:c.muted}}>Chapter translations are not available for this story.</Text>}
          {settingSection==='Reading interactions'&&<ReaderButton secondary={!inlineComments} label={inlineComments?'Inline comments on':'Inline comments off'} onPress={()=>setInlineComments(!inlineComments)}/>}
          <Text style={{color:c.muted}}>Appearance changes are saved for this book.</Text>
          <ReaderButton secondary label="Save as default for other books" onPress={()=>void applyDefaults()}/>
          <ReaderButton secondary label="Restore original defaults" onPress={resetAppearance}/>
          {!!prefsError&&<Text style={{color:c.muted}}>{prefsError}</Text>}
          </ScrollView>}
          {contents&&<ScrollView style={{maxHeight:180}}>{chapterOptions?chapterOptions.map((title,i)=><Pressable key={i} disabled={busy||i===activeChapter} onPress={()=>{setContents(false);onSelectChapter?.(i)}} style={{padding:12,borderBottomWidth:1,borderColor:c.border}}><Text style={{color:c.ink}}>{title}</Text></Pressable>):pages.map((p,i)=>p.start===0?<Pressable key={i} disabled={busy} onPress={()=>{setContents(false);void go(i)}} style={{padding:12,borderBottomWidth:1,borderColor:c.border}}><Text style={{color:c.ink}}>{p.title}</Text></Pressable>:null)}</ScrollView>}
          {selection&&!focus&&<View style={{borderWidth:1,borderColor:c.border,borderRadius:12,padding:12,gap:8}}>
            <View style={[row,{justifyContent:'space-between'}]}><Text style={{color:c.ink,fontWeight:'600'}}>Paragraph tools</Text><ReaderButton secondary label="Close" onPress={()=>setSelection(null)}/></View>
            <Text numberOfLines={2} style={{color:c.muted}}>{selection.text}</Text>
            <View style={{flexDirection:'row',gap:12}}>{['#F6E3A0','#E9B8CD','#C8DDB6','#C9B8E8','#B8DCE8'].map(color=><Pressable key={color} accessibilityLabel={'Highlight '+color} disabled={annotationBusy} onPress={()=>void saveAnnotation('Highlights',color)} style={{width:30,height:30,borderRadius:15,backgroundColor:color,borderWidth:1,borderColor:c.border}}/>)}</View>
            <TextInput accessibilityLabel="Private note or vocabulary word" maxLength={2000} value={note} onChangeText={setNote} placeholder="Private note or vocabulary word" placeholderTextColor={c.muted} style={{color:c.ink,borderColor:c.border,borderWidth:1,borderRadius:8,padding:8}}/>
            <View style={{flexDirection:'row',flexWrap:'wrap'}}><ReaderButton secondary disabled={annotationBusy} label="Save quote" onPress={()=>void saveAnnotation('Quotes')}/><ReaderButton secondary disabled={annotationBusy||!note.trim()} label="Save note" onPress={()=>void saveAnnotation('Notes')}/><ReaderButton secondary disabled={annotationBusy||!note.trim()} label="Save vocabulary" onPress={()=>void saveAnnotation('Vocabulary')}/></View>
            <ReaderButton secondary disabled={offlineSource||!selection.text.trim()} label="Paragraph comments" onPress={()=>{setCommentTarget({chapter:chapterStart,paragraph:page.start+':'+selection.index});setSelection(null);setAutoScroll(false)}}/>
            {!!annotationStatus&&<Text style={{color:c.muted}}>{annotationStatus}</Text>}
          </View>}
          <Animated.View style={{flex:1,opacity:motion,transform:[{translateX:transition==='Slide'&&!reduced?motion.interpolate({inputRange:[0,1],outputRange:[18,0]}):0}]}}>
          <ScrollView
            ref={scrollRef}
            onTouchStart={e=>{if(autoScroll)setAutoScroll(false);swipeStart.current={x:e.nativeEvent.pageX,y:e.nativeEvent.pageY}}}
            onTouchCancel={()=>{swipeStart.current=null}}
            onTouchEnd={e=>{const start=swipeStart.current;swipeStart.current=null;if(!start||!swipe||selection||busy)return;const dx=e.nativeEvent.pageX-start.x,dy=e.nativeEvent.pageY-start.y;if(Math.abs(dx)<70||Math.abs(dx)<Math.abs(dy)*1.8)return;const next=position+(dx<0?1:-1);if(next>=0&&next<pages.length)void go(next)}}
            scrollEventThrottle={100}
            onScroll={e=>{const n=e.nativeEvent;scrollY.current=n.contentOffset.y;if(continuous&&n.contentOffset.y>0&&n.contentOffset.y+n.layoutMeasurement.height>=n.contentSize.height-8&&!busy&&position+1<pages.length){void go(position+1)}}}
            key={position}
            contentContainerStyle={{ paddingHorizontal: margin, gap: 24, paddingVertical: 36 }}
          >
            <Text style={[typography.caption, { color: c.muted, textAlign:'center', letterSpacing:1.5 }]}>{book.title.toUpperCase()}</Text>
            {offlineSource&&<Text style={{color:c.muted,textAlign:'center'}}>Offline reading · Progress saved on this device</Text>}
            {localAnnotations&&<Text style={{color:c.muted,textAlign:'center'}}>Private annotations saved on device · sync when online</Text>}
            <Text style={[typography.display, { color: c.ink, textAlign:'center', fontFamily:'PlayfairDisplay_500Medium', marginVertical:12 }]}>{page.title}</Text>
            <Text style={{color:c.accent,textAlign:'center',fontSize:22,marginBottom:12}}>❦</Text>
            <View style={{ gap: 18 }}>
              {paragraphs(page.chapter, page.start, page.body.length).map(({ runs, style }, i) => (
                <View key={i} style={{flexDirection:'row',alignItems:'flex-start',gap:6}}><Text
                  key={i}
                  selectable
                  onLongPress={()=>{if(!focus){setSelection({index:i,text:runs.map(r=>r.text).join('')});setNote('');setAnnotationStatus('')}}}
                  style={{
                    flex:1,
                    backgroundColor:paragraphHighlight(i)??'transparent',
                    fontFamily:
                      font==='Serif'?'serif':font==='Sans'?'Manrope_400Regular':font==='Mono'?'monospace':page.chapter.font === 'Manrope'
                        ? 'Manrope_400Regular'
                        : page.chapter.font === 'Mono'
                          ? 'monospace'
                          : page.chapter.font === 'Serif'
                            ? 'serif'
                            : 'PlayfairDisplay_500Medium',
                    fontSize: style.header ? size * 1.4 : size,
                    letterSpacing:letterSpace,
                    lineHeight: size * (line || page.chapter.spacing || 1.8),
                    color: paragraphHighlight(i)?'#30213F':c.ink,
                    textAlign:
                      style.align === 'center' ? 'center' : style.align === 'right' ? 'right' : 'left',
                    fontWeight: style.header ? 'bold' : 'normal',
                    fontStyle: style.blockquote ? 'italic' : 'normal',
                    ...(style.blockquote
                      ? { borderLeftWidth: 3, borderLeftColor: c.accent, paddingLeft: 14 }
                      : {}),
                  }}
                >
                  {runs.map(({ text, style: mark }, j) => (
                    <Text
                      key={j}
                      style={{
                        ...(mark.bold ? { fontWeight: 'bold' as const } : {}),
                        ...(mark.italic ? { fontStyle: 'italic' as const } : {}),
                        textDecorationLine:
                          mark.underline && mark.strike
                            ? 'underline line-through'
                            : mark.underline
                              ? 'underline'
                              : mark.strike
                                ? 'line-through'
                                : 'none',
                        ...(mark.background ? { backgroundColor: '#ffe88f', color: '#271842' } : {}),
                      }}
                    >
                      {text}
                    </Text>
                  ))}
                </Text>{inlineComments&&!offlineSource&&!focus&&runs.some(r=>r.text.trim())&&<Pressable accessibilityRole="button" accessibilityLabel={'Comments for paragraph '+(i+1)} onPress={()=>{setCommentTarget({chapter:chapterStart,paragraph:page.start+':'+i});setAutoScroll(false)}} style={{padding:8}}><Ionicons name="chatbubble-outline" size={16} color={c.accent}/></Pressable>}</View>
              ))}
            </View>
          </ScrollView>
          {ruler&&<View pointerEvents="none" style={{position:'absolute',top:'45%',left:0,right:0,height:36,borderTopWidth:1,borderBottomWidth:1,borderColor:c.accent,backgroundColor:'#9271B018'}}/>}
          </Animated.View>
          {!focus&&!offlineSource&&<ReaderButton secondary label="Chapter comments" onPress={()=>{setCommentTarget({chapter:chapterStart});setAutoScroll(false)}}/>}
          {!offlineSource&&commentTarget&&(onPageProgress&&page.chapter.id&&page.chapter.revision&&cloud.session?.token
            ? <LiveCommentPanel key={page.chapter.id+'/'+page.chapter.revision+'/'+(commentTarget.paragraph??'chapter')} bookId={book.id} chapterId={page.chapter.id} revision={page.chapter.revision} range={commentTarget.paragraph?paragraphRange(page.chapter.body,page.start,page.body,Number(commentTarget.paragraph.split(':')[1])):undefined} colors={c} close={()=>setCommentTarget(null)}/>
            : <CommentDraftPanel key={(cloud.session?.id??'guest')+'/'+book.id+'/'+commentTarget.chapter+'/'+(commentTarget.paragraph??'chapter')} account={cloud.session?.id} storageId={book.id+'/'+commentTarget.chapter+'/'+(commentTarget.paragraph??'chapter')} paragraph={!!commentTarget.paragraph} colors={c} close={()=>setCommentTarget(null)}/>)}
          {audioActive&&!(tools&&tool==='Listen')&&!(settings&&settingSection==='Audio & narration')&&<NarrationPanel audio={audio} colors={c} text={page.body} compact/>}
          {sleep.deadline>0&&<Text style={{color:c.muted,textAlign:'center'}}>Sleep timer · {timerLabel(sleep.remaining)}</Text>}
          {autoScroll&&<ReaderButton secondary label="Pause auto-scroll" onPress={()=>setAutoScroll(false)}/>}
          {!!error && <Text style={{ color: c.ink }}>{error}</Text>}
          <View style={{flexDirection:'row',gap:3,height:4}}>{pages.map((p,i)=>p.start===0?<View key={i} style={{flex:1,height:4,backgroundColor:i<=position?c.accent:c.border,borderRadius:2}}/>:null)}</View>
          <View style={{ height: 4, backgroundColor: c.border }}>
            <View
              style={{
                height: 4,
                backgroundColor: c.accent,
                width: `${((position + 1) / pages.length) * 100}%`,
              }}
            />
          </View>
          <View style={[row, { justifyContent: 'space-between' }]}>
            <ReaderButton
              secondary
              label="Previous"
              disabled={!position || busy}
              onPress={() => void go(position - 1)}
            />
            <Text style={{ color: c.muted }}>
              {position + 1} / {pages.length}
            </Text>
            {position + 1 === pages.length ? (
              <ReaderButton disabled={busy} label={onChapterFinished?"Next chapter":"Finish"} onPress={() => void go(0, true, true)} />
            ) : (
              <ReaderButton disabled={busy} label="Next" onPress={() => void go(position + 1)} />
            )}
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

type CommentDraft={id:string;body:string;parent?:string;spoiler:boolean;reaction?:string;sticker?:string;liked?:boolean;award?:string};
function CommentDraftPanel({account,storageId,paragraph,colors:c,close}:{account?:string;storageId:string;paragraph:boolean;colors:{surface:string;ink:string;muted:string;accent:string;border:string};close:()=>void}){
 const {width,height}=useWindowDimensions();
 const [composerHeight,setComposerHeight]=useState(48);
 const key='@taleo/comment-drafts/'+encodeURIComponent(account??'guest')+'/'+encodeURIComponent(storageId);
 const [awardTarget,setAwardTarget]=useState<string|null>(null);const [premiumAward,setPremiumAward]=useState('');const [anonymousAward,setAnonymousAward]=useState(false);const [items,setItems]=useState<CommentDraft[]>([]);const [ready,setReady]=useState(false);const [busy,setBusy]=useState(false);const [body,setBody]=useState('');const [spoiler,setSpoiler]=useState(false);const [parent,setParent]=useState<string|undefined>();const [sticker,setSticker]=useState('');const [revealed,setRevealed]=useState<string[]>([]);const [error,setError]=useState('');
 useEffect(()=>{let active=true;if(account)AsyncStorage.getItem(key).then(raw=>{if(active){const v=JSON.parse(raw??'[]');setItems(Array.isArray(v)?v:[]);setReady(true)}}).catch(()=>{if(active)setError('Could not load drafts.')});return()=>{active=false}},[key,account]);
 const blocked=(s:string)=>/(?:https?:|www\.|(?:[a-z0-9-]+\.)+(?:com|net|org|in|io|co|app|me|uk|link)\b|taleo:\/\/|\b(?:book|story)\s*link\b)/i.test(s.normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g,''));
 async function persist(next:CommentDraft[]){if(!ready||busy||!account)return false;setBusy(true);try{await AsyncStorage.setItem(key,JSON.stringify(next));setItems(next);setError('');return true}catch{setError('Could not save draft.');return false}finally{setBusy(false)}}
 async function add(){if((!body.trim()&&!sticker)||blocked(body))return;const ok=await persist([...items,{id:Date.now().toString(),body:body.trim(),parent,spoiler,sticker:sticker||undefined}]);if(ok){setBody('');setComposerHeight(48);setParent(undefined);setSpoiler(false);setSticker('')}}
 const button=(label:string,action:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={action} style={{padding:10,opacity:disabled?0.4:1}}><Text style={{color:c.accent,fontWeight:'600'}}>{label}</Text></Pressable>;
 function renderItem(item:CommentDraft,depth=0):ReactNode{return <View key={item.id} style={{marginLeft:Math.min(depth,3)*12,borderLeftWidth:depth?1:0,borderColor:c.border,padding:8,gap:4}}><Text style={{color:c.muted}}>You · Private draft</Text>{item.spoiler&&!revealed.includes(item.id)?button('Spoiler · Tap to reveal',()=>setRevealed(v=>[...v,item.id])):<Text style={{color:c.ink}}>{item.body} {item.sticker}</Text>}<View style={{flexDirection:'row',flexWrap:'wrap'}}>{['❤️','😂','😢','👏'].map(e=><Pressable key={e} disabled={busy} onPress={()=>void persist(items.map(v=>v.id===item.id?{...v,reaction:v.reaction===e?undefined:e}:v))} style={{padding:8,borderWidth:item.reaction===e?1:0,borderColor:c.accent}}><Text>{e}</Text></Pressable>)}{button(item.liked?'♥ Liked':'♡ Like',()=>void persist(items.map(v=>v.id===item.id?{...v,liked:!v.liked}:v)),busy)}{button(item.award?'🏅 '+item.award:'🏅 Award',()=>setAwardTarget(awardTarget===item.id?null:item.id),busy)}{button('Reply',()=>setParent(item.id))}</View>{awardTarget===item.id&&<View style={{flexDirection:'row',flexWrap:'wrap'}}><Text style={{color:c.ink,width:'100%',fontWeight:'700'}}>Monthly award wallet</Text><Text style={{color:c.muted,width:'100%'}}>Free: 5 credits · Premium: 25 credits. One credit per award. Monthly reset, no rollover.</Text><Text style={{color:c.muted,width:'100%'}}>Balance requires a verified account entitlement. Awarding your own comment is not allowed.</Text><Text style={{color:c.ink,width:'100%',fontWeight:'600'}}>Standard awards</Text>{['✨ Brilliant','💜 Heartfelt','😂 Hilarious','💡 Insightful','🏆 Top comment'].map(a=><Pressable key={a} onPress={()=>setPremiumAward(a)} style={{padding:8,borderWidth:premiumAward===a?1:0,borderColor:c.accent}}><Text style={{color:c.ink}}>{a} · 1 credit</Text></Pressable>)}<Text style={{color:c.ink,width:'100%',fontWeight:'700',marginTop:8}}>Exclusive subscription awards</Text>{['👑 Literary Royalty','🌹 Golden Rose','💎 Hidden Gem','🪶 Golden Quill','🏆 Masterpiece','🌌 Beyond Words'].map(a=><Pressable key={a} onPress={()=>setPremiumAward(a)} style={{padding:8,borderWidth:premiumAward===a?1:0,borderColor:c.accent}}><Text style={{color:c.ink}}>{a} · Premium · 1 credit</Text></Pressable>)}{button(anonymousAward?'Anonymous award: On':'Give anonymously',()=>setAnonymousAward(!anonymousAward))}{!!premiumAward&&<Text style={{color:c.muted,width:'100%'}}>{premiumAward} · Preview only</Text>}{button('Give award · 1 credit',()=>{},true)}<Text style={{color:c.muted,width:'100%'}}>Award delivery is unavailable until the shared subscription wallet is connected.</Text></View>}{items.filter(v=>v.parent===item.id).map(v=>renderItem(v,depth+1))}</View>}
 return <Modal transparent animationType="fade" onRequestClose={close}><KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':Platform.OS==='android'?'height':undefined} style={{flex:1,justifyContent:'flex-end',alignItems:'center',backgroundColor:'#0007'}}><SafeAreaView style={{backgroundColor:c.surface,width:'100%',maxWidth:width>=768?640:undefined,height:Math.min(height*0.82,720),maxHeight:'100%',borderTopLeftRadius:20,borderTopRightRadius:20,padding:16,gap:8}}><View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Text style={{color:c.ink,fontSize:18,fontWeight:'700'}}>{paragraph?'Paragraph comments':'Chapter comments'}</Text>{button('Close',close)}</View><Text style={{color:c.muted}}>Private comment drafts. Live discussions and author permissions are not connected.</Text><ScrollView keyboardShouldPersistTaps="handled" style={{flex:1,minHeight:0}}>{items.filter(v=>!v.parent).map(v=>renderItem(v))}{!items.length&&<Text style={{color:c.muted}}>No comment drafts yet.</Text>}</ScrollView>{!account?<Text style={{color:c.muted}}>Sign in to save comment drafts.</Text>:<>{parent&&button('Replying to a draft · Cancel',()=>setParent(undefined))}<TextInput accessibilityLabel="Write a comment" multiline scrollEnabled={composerHeight>=112} onContentSizeChange={e=>setComposerHeight(Math.max(48,Math.min(112,Math.ceil(e.nativeEvent.contentSize.height)+16)))} maxLength={1500} value={body} onChangeText={setBody} placeholder="Share your thoughts" placeholderTextColor={c.muted} style={{color:c.ink,borderWidth:1,borderColor:c.border,borderRadius:10,paddingHorizontal:12,paddingVertical:8,height:composerHeight,textAlignVertical:'top',fontSize:15}}/><Text style={{color:c.muted,fontSize:11,textAlign:'right'}}>{body.length}/1500</Text><View style={{flexDirection:'row',flexWrap:'wrap'}}>{['😊','❤️','😂','😭','✨'].map(e=><Pressable key={e} onPress={()=>setBody(v=>(v+e).slice(0,1500))} style={{padding:8}}><Text>{e}</Text></Pressable>)}{button('GIF',()=>{},true)}{button(spoiler?'Spoiler on':'Mark spoiler',()=>setSpoiler(!spoiler))}</View><View style={{flexDirection:'row',flexWrap:'wrap'}}>{['📚','🌙','💜','🔥'].map(e=><Pressable key={e} onPress={()=>setSticker(sticker===e?'':e)} style={{padding:8,borderWidth:sticker===e?1:0,borderColor:c.accent}}><Text>{e}</Text></Pressable>)}</View>{blocked(body)&&<Text accessibilityRole="alert" style={{color:c.ink}}>Links and book promotions are not allowed in comments.</Text>}{button(busy?'Saving…':'Save comment draft',()=>void add(),!ready||busy||blocked(body)||(!body.trim()&&!sticker))}</>}{!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}</SafeAreaView></KeyboardAvoidingView></Modal>
}
