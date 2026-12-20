import {Ionicons} from '@expo/vector-icons';
import type {BottomTabNavigationProp} from '@react-navigation/bottom-tabs';
import {useIsFocused,useNavigation,useRoute,type RouteProp} from '@react-navigation/native';
import {useEffect,useRef,useState} from 'react';
import {Pressable,ScrollView,Text,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import type {ReaderTabParamList} from '../../app/AppNavigator';
import {useApp} from '../../app/AppProvider';
import {javaRequest,mapBook,type PublishedBook} from '../../data/javaCloud';
import {createThemedStyles} from '../../shared/design/AppTheme';
import {spacing,typography} from '../../shared/design/theme';
import type {Book} from '../../shared/types/domain';
import {DiscoveryPreferencesPanel} from './DiscoveryPreferencesPanel';
import {ReaderDialog} from './ReaderDialog';
import {ReaderSearchField} from './ReaderSearchField';
import {StoryDetails,StoryRow} from './ReaderStoryPreview';

type Sort='newest'|'relevance'|'trending'|'top'|'personalized';
type Hit=PublishedBook&{score:number;matchedTags?:string[];languageMatch?:boolean;followedAuthor?:boolean;similarTags?:string[];feedbackTags?:string[];moreLikeThis?:boolean;rankScore?:number};
type FeedbackChoice='more_like_this'|'not_interested'|'hide_author';
type Facet={name:string;stories:number};
type Facets={tags:Facet[];languages:Facet[]};
type Author={handle:string;displayName:string;bio:string};
const sorts:[Sort,string][]=[['personalized','For you'],['trending','Trending'],['top','Top ranked'],['newest','New releases'],['relevance','Relevance']];
const pageSize=20;
const languageNames:Record<string,string>={en:'English',hi:'Hindi',bn:'Bengali',mr:'Marathi',gu:'Gujarati',ta:'Tamil',te:'Telugu',ur:'Urdu',pa:'Punjabi',es:'Spanish',fr:'French',ja:'Japanese',ko:'Korean',de:'German'};
export function LiveExploreScreen(){
  const styles=useStyles();const {cloud,catalog}=useApp();const token=cloud.session?.token;
  const focused=useIsFocused();const navigation=useNavigation<BottomTabNavigationProp<ReaderTabParamList,'Explore'>>();
  const {params}=useRoute<RouteProp<ReaderTabParamList,'Explore'>>();
  const [editingPrefs,setEditingPrefs]=useState(false);
  const [query,setQuery]=useState('');const [sort,setSort]=useState<Sort>('newest');const [tab,setTab]=useState<'stories'|'authors'>('stories');
  const [tag,setTag]=useState('');const [language,setLanguage]=useState('');const [author,setAuthor]=useState<Author>();const [showTags,setShowTags]=useState(false);
  const [facets,setFacets]=useState<Facets>({tags:[],languages:[]});const [facetError,setFacetError]=useState('');
  const [hits,setHits]=useState<Hit[]>([]);const [authors,setAuthors]=useState<Author[]>([]);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [more,setMore]=useState(false);const [reload,setReload]=useState(0);const [selected,setSelected]=useState<Book>();
  const epoch=useRef(0);
  const [feedbackMenu,setFeedbackMenu]=useState<string>();
  const [feedbackNotice,setFeedbackNotice]=useState('');
  const [feedbackError,setFeedbackError]=useState('');
  const [feedbackBusy,setFeedbackBusy]=useState(false);
  const feedbackLock=useRef(false);
  const feedbackIdentity=useRef(token);feedbackIdentity.current=token;
  useEffect(()=>{setFeedbackMenu(undefined);setFeedbackNotice('');setFeedbackError('')},[token]);
  async function submitFeedback(hit:Hit,choice:FeedbackChoice){
    if(!token||feedbackLock.current)return;
    feedbackLock.current=true;setFeedbackBusy(true);setFeedbackError('');setFeedbackNotice('');
    try{await javaRequest('/reader/recommendation-feedback/books/'+hit.id,token,'PUT',{choice});
      if(feedbackIdentity.current!==token)return;
      setFeedbackMenu(undefined);setFeedbackNotice(choice==='more_like_this'?'Preference saved. Similar stories will be prioritized.':choice==='not_interested'?'Story hidden from For you.':'Author hidden from For you.');setReload(v=>v+1);
    }catch(e){if(feedbackIdentity.current===token)setFeedbackError(e instanceof Error?e.message:'Could not save feedback.')}
    finally{feedbackLock.current=false;setFeedbackBusy(false)}
  }
  const rank=sort==='top'||sort==='trending';
  const filtered=!!(query.trim()||tag||language||author);
  const actualSort=sort==='personalized'&&filtered?'relevance':sort;
  useEffect(()=>{if(!params?.all&&!params?.personalized)return;setQuery('');setTag('');setLanguage('');setAuthor(undefined);setTab('stories');setSort(params?.personalized?'personalized':'newest');setSelected(undefined);navigation.setParams({all:undefined,personalized:undefined})},[params?.all,params?.personalized,navigation]);
  useEffect(()=>{let current=true;setFacets({tags:[],languages:[]});setFacetError('');if(token&&focused)javaRequest<Facets>('/reader/discovery/facets',token).then(v=>{if(current)setFacets(v)}).catch(e=>{if(current)setFacetError(String(e))});return()=>{current=false}},[token,focused,reload]);
  async function load(next=false){
    const generation=++epoch.current;setBusy(true);setError('');
    try{
      const q=new URLSearchParams({limit:String(pageSize)});
      if(tab==='authors'){
        q.set('q',query.trim().slice(0,100));const lastAuthor=authors[authors.length-1];if(next&&lastAuthor)q.set('afterHandle',lastAuthor.handle);
        const rows=await javaRequest<Author[]>('/reader/search/authors?'+q.toString(),token);
        if(generation===epoch.current){setAuthors(old=>next?[...old,...rows.filter(r=>!old.some(v=>v.handle===r.handle))]:rows);setMore(rows.length===pageSize)}
      }else{
        if(actualSort!=='personalized'){q.set('sort',actualSort);q.set('q',query.trim().slice(0,150));if(tag)q.set('tag',tag);if(language)q.set('language',language);if(author)q.set('author',author.handle)}
        const last=hits[hits.length-1];if(next&&last){q.set('afterScore',String(actualSort==='personalized'?(last.rankScore??last.score):last.score));q.set('afterId',last.id)}
        const rows=await javaRequest<Hit[]>((actualSort==='personalized'?'/reader/recommendations?':'/reader/discovery/books?')+q.toString(),token);
        if(generation===epoch.current){setHits(old=>next?[...old,...rows.filter(r=>!old.some(v=>v.id===r.id))]:rows);setMore(rows.length===pageSize)}
      }
    }catch(e){if(generation===epoch.current)setError(e instanceof Error?e.message:String(e))}
    finally{if(generation===epoch.current)setBusy(false)}
  }
  useEffect(()=>{
    setHits([]);setAuthors([]);setMore(false);setError('');setBusy(!!token&&focused);
    const timer=token&&focused?setTimeout(()=>void load(),query.trim()?220:0):undefined;
    return()=>{epoch.current++;if(timer)clearTimeout(timer)}
  },[token,focused,tab,query,sort,tag,language,author?.handle,reload]);
  function chip(title:string,onPress:()=>void,active=false,accessibilityLabel=title){return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{selected:active}} onPress={onPress} style={[styles.chip,active&&styles.activeChip]}><Text style={[styles.chipText,active&&styles.activeText]}>{title}</Text></Pressable>}
  function switchTab(t:'stories'|'authors'){setTab(t);setAuthor(undefined);setQuery('');setTag('');setLanguage('')}
  function selectAuthor(a:Author){setTab('stories');setQuery('');setTag('');setLanguage('');setAuthor(a);setSort('newest')}
  function open(hit:Hit){const mapped=mapBook(hit);setSelected({...catalog.find(b=>b.id===hit.id),...mapped,...cloud.shelf[hit.id]})}
  return <SafeAreaView edges={['top','left','right']} style={styles.screen}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}><View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>Explore</Text>
      <ReaderSearchField value={query} onChangeText={v=>{setQuery(v.slice(0,150));if(tab==='stories'&&v.trim()&&!rank)setSort('relevance')}} placeholder={tab==='authors'?'Search authors by name or username':'Search stories, authors, genres, or tags'}/>
      <View style={styles.chips}>{chip('Stories',()=>switchTab('stories'),tab==='stories')}{chip('Authors',()=>switchTab('authors'),tab==='authors')}</View>
      {!token?<Text style={styles.muted}>Sign in to discover live stories.</Text>:tab==='stories'?<>
        <View style={styles.panel}>
          <View style={styles.header}><Text style={styles.heading}>Popular tags</Text>{facets.tags.length>12&&chip(showTags?'Show less':'See all',()=>setShowTags(x=>!x))}</View>
          {!!facetError&&<Text accessibilityRole="alert" style={styles.muted}>{facetError}</Text>}
          {!facets.tags.length&&!facetError&&<Text style={styles.muted}>Tags appear when authors publish stories.</Text>}
          <View style={styles.chips}>{chip('All tags',()=>setTag(''),!tag)}{facets.tags.slice(0,showTags?60:12).map(t=><View key={t.name}>{chip('#'+t.name,()=>{setTag(v=>v===t.name?'':t.name)},tag===t.name,'Browse stories tagged '+t.name)}</View>)}</View>
          {!!tag&&<Text style={styles.muted}>#{tag} selected</Text>}
          {!!facets.languages.length&&<><Text style={styles.heading}>Language</Text><View style={styles.chips}>{chip('All languages',()=>setLanguage(''),!language)}{facets.languages.map(l=><View key={l.name}>{chip(languageNames[l.name]??l.name,()=>setLanguage(l.name),language===l.name)}</View>)}</View></>}
          {author&&<View style={styles.header}><Text style={styles.muted}>Stories by @{author.handle}</Text>{chip('Clear author',()=>setAuthor(undefined))}</View>}
          {filtered&&chip('Clear filters',()=>{setQuery('');setTag('');setLanguage('');setAuthor(undefined);setSort('newest')})}
        </View>
        <View style={styles.chips}>{sorts.filter(([s])=>s!=='relevance'||query.trim()).map(([s,title])=><View key={s}>{chip(title,()=>{if(s==='personalized'){setQuery('');setTag('');setLanguage('');setAuthor(undefined)}setSort(s)},actualSort===s)}</View>)}</View>
        <View style={styles.header}><Text accessibilityRole="header" style={styles.heading}>{sort==='trending'?'Trending stories':sort==='top'?'Top ranked stories':actualSort==='personalized'?'Recommended for you':query.trim()?'Search results':'Discover stories'}</Text>{chip('Refresh',()=>setReload(v=>v+1))}</View>
        {actualSort==='personalized'&&<View style={styles.panel}><Text style={styles.muted}>Recommendations use preferred languages, genres, author-tagged writing styles and optional follows, reading history and personal feedback.</Text>{chip('Refine recommendations',()=>setEditingPrefs(true))}</View>}
        {actualSort==='personalized'&&!!feedbackNotice&&<Text accessibilityLiveRegion="polite" style={styles.muted}>{feedbackNotice} Manage feedback in Refine recommendations.</Text>}
        {actualSort==='personalized'&&!!feedbackError&&<Text accessibilityRole="alert" style={styles.muted}>{feedbackError}</Text>}
        {rank&&<Text style={styles.muted}>{sort==='trending'?'Unique active voters in the last 7 days':'Unique active voters of all time'} · One vote-based score per reader per story. Rankings respect your filters.</Text>}
        {hits.map((hit,i)=><View key={hit.id} style={styles.result}>
          {rank&&<View style={styles.rank}><Ionicons name={i===0?'trophy-outline':'stats-chart-outline'} size={18} color={styles.rankText.color}/><Text style={styles.rankText}>#{i+1}</Text></View>}
          <View style={styles.story}><StoryRow book={mapBook(hit)} onOpen={()=>open(hit)}/>
          {actualSort==='personalized'&&<Text style={styles.muted}>{[hit.followedAuthor?'Author you follow':'',hit.languageMatch?'Preferred language':'',...(hit.matchedTags??[]).map(t=>'#'+t),...(hit.similarTags?.length?['Similar to your recent reading: '+hit.similarTags.map(t=>'#'+t).join(', ')]:[]),...(hit.feedbackTags?.length?['Matches your feedback: '+hit.feedbackTags.map(t=>'#'+t).join(', ')]:[])].filter(Boolean).join(' · ')||'Explore something new'}</Text>}<View style={styles.chips}>{rank&&<Text style={styles.muted}>{hit.score} {hit.score===1?'voter':'voters'}</Text>}{(hit.tags??[]).slice(0,4).map(t=><Pressable key={t} accessibilityRole="button" accessibilityLabel={'Filter by tag '+t} onPress={()=>setTag(t)}><Text style={styles.smallTag}>#{t}</Text></Pressable>)}</View>
          {actualSort==='personalized'&&<View style={{gap:6,alignSelf:'stretch'}}><Pressable accessibilityRole="button" accessibilityLabel={'Recommendation options for '+hit.title} accessibilityState={{expanded:feedbackMenu===hit.id}} disabled={feedbackBusy} onPress={()=>setFeedbackMenu(v=>v===hit.id?undefined:hit.id)} style={[styles.chip,{alignSelf:'flex-start'}]}><Ionicons name="ellipsis-horizontal" size={20} color={styles.chipText.color}/></Pressable>
            {feedbackMenu===hit.id&&<View style={styles.chips}>{([['more_like_this',hit.moreLikeThis?'More like this · Saved':'More like this'],['not_interested','Not interested'],['hide_author','Hide author']] as [FeedbackChoice,string][]).map(([choice,label])=><Pressable key={choice} accessibilityRole="button" disabled={feedbackBusy} onPress={()=>void submitFeedback(hit,choice)} style={styles.chip}><Text style={styles.chipText}>{label}</Text></Pressable>)}</View>}
          </View>}
          </View>
        </View>)}
        {!busy&&!error&&!hits.length&&<Text style={styles.muted}>{rank?'No ranked stories yet for these filters.':'No matching stories.'}</Text>}
      </>:<>
        <View style={styles.header}><Text style={styles.heading}>Discover authors</Text>{chip('Refresh',()=>setReload(v=>v+1))}</View>
        {authors.map(a=><Pressable key={a.handle} accessibilityRole="button" accessibilityLabel={'Browse stories by @'+a.handle} onPress={()=>selectAuthor(a)} style={styles.panel}><Text style={styles.heading}>{a.displayName}</Text><Text style={styles.smallTag}>@{a.handle}</Text>{!!a.bio&&<Text numberOfLines={3} style={styles.muted}>{a.bio}</Text>}<Text style={styles.smallTag}>View stories →</Text></Pressable>)}
        {!busy&&!error&&!authors.length&&<Text style={styles.muted}>No matching authors.</Text>}
      </>}
      {!!error&&<Text accessibilityRole="alert" style={styles.muted}>{error}</Text>}
      {busy&&<Text accessibilityLiveRegion="polite" style={styles.muted}>Loading discovery…</Text>}
      {more&&!busy&&chip('Load more',()=>void load(true))}
    </View></ScrollView>
    {editingPrefs&&<ReaderDialog title="Discovery preferences" onClose={()=>setEditingPrefs(false)}><ScrollView keyboardShouldPersistTaps="handled"><DiscoveryPreferencesPanel onSaved={()=>setReload(v=>v+1)}/></ScrollView></ReaderDialog>}
    {selected&&<StoryDetails book={selected} onClose={()=>setSelected(undefined)}/>}
  </SafeAreaView>
}
const useStyles=createThemedStyles(({colors,palette})=>({
  screen:{flex:1,backgroundColor:colors.background},scroll:{padding:spacing.lg,paddingBottom:spacing.xxl},container:{maxWidth:900,width:'100%',alignSelf:'center',gap:spacing.md},
  title:{...typography.display,color:colors.ink},heading:{...typography.title,color:colors.ink},
  muted:{...typography.caption,color:colors.muted},panel:{padding:16,borderRadius:18,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,gap:12},
  header:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:8},chips:{flexDirection:'row',flexWrap:'wrap',gap:8,alignItems:'center'},
  chip:{minHeight:42,justifyContent:'center',paddingHorizontal:14,paddingVertical:8,borderRadius:24,backgroundColor:colors.accentSoft},activeChip:{backgroundColor:colors.accent},
  chipText:{...typography.caption,color:colors.ink},activeText:{color:colors.background},
  result:{flexDirection:'row',gap:10,alignItems:'center',borderBottomWidth:1,borderColor:colors.border,paddingBottom:10},
  rank:{width:48,alignItems:'center',gap:4},rankText:{fontSize:17,fontWeight:'700',color:palette.gold},story:{flex:1,minWidth:0,gap:6},smallTag:{...typography.caption,color:colors.accent},
}));
