import {useEffect,useRef,useState} from 'react';
import {Pressable,Switch,Text,View} from 'react-native';
import {useApp} from '../../app/AppProvider';
import {javaRequest} from '../../data/javaCloud';
import {Button,Field,row} from '../../shared/design/Controls';
import {styleMoodTags as stylesAndMoods} from '../../shared/discoveryTags';
import {RecommendationFeedbackPanel} from './RecommendationFeedbackPanel';
import {useAppTheme} from '../../shared/design/AppTheme';

type Preferences={languages:string[];tags:string[];useFollowing:boolean;hideStarted:boolean;languageOnly:boolean;timezone:string;useReadingHistory:boolean};
type Facets={tags:{name:string}[];languages:{name:string}[]};
const languageNames:Record<string,string>={en:'English',hi:'Hindi',bn:'Bengali',gu:'Gujarati',mr:'Marathi',ta:'Tamil',te:'Telugu',ur:'Urdu',pa:'Punjabi',es:'Spanish',fr:'French',ja:'Japanese',ko:'Korean',de:'German',pt:'Portuguese',ar:'Arabic',zh:'Chinese'};
const starterTags=['romance','fantasy','mystery','thriller','poetry','historical-fiction','science-fiction','horror','comedy','biography','found-family','slow-burn'];
const unique=(values:string[])=>Array.from(new Set(values));
const describeError=(e:unknown)=>e instanceof Error?e.message:String(e);

export function DiscoveryPreferencesPanel({onSaved}:{onSaved?:()=>void}){
  const {cloud}=useApp();const token=cloud.session?.token;
  const {colors:c}=useAppTheme();
  const [showFeedback,setShowFeedback]=useState(false);
  const [prefs,setPrefs]=useState<Preferences>();const [facets,setFacets]=useState<Facets>({tags:[],languages:[]});const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');const [reload,setReload]=useState(0);const [tagText,setTagText]=useState('');const [languageText,setLanguageText]=useState('');const [allTags,setAllTags]=useState(false);const [dirty,setDirty]=useState(false);const requestId=useRef(0);const lock=useRef(false);
  useEffect(()=>{
    const id=++requestId.current;setPrefs(undefined);setFacets({tags:[],languages:[]});setError('');setNotice('');setDirty(false);setTagText('');setLanguageText('');setBusy(!!token);
    if(token){
      javaRequest<Preferences>('/reader/discovery/preferences',token).then(v=>{if(requestId.current===id)setPrefs(v)}).catch(e=>{if(requestId.current===id)setError(describeError(e))}).finally(()=>{if(requestId.current===id)setBusy(false)});
      javaRequest<Facets>('/reader/discovery/facets',token).then(v=>{if(requestId.current===id)setFacets(v)}).catch(()=>{});
    }
    return()=>{requestId.current++}
  },[token,reload]);
  function update(patch:Partial<Preferences>){setPrefs(old=>old?{...old,...patch}:old);setDirty(true);setNotice('');setError('')}
  function toggle(key:'languages'|'tags',value:string){
    if(!prefs)return;const selected=prefs[key];const next=selected.includes(value)?selected.filter(t=>t!==value):[...selected,value];
    if(next.length>(key==='tags'?20:10)){setError(key==='tags'?'Choose up to 20 tags.':'Choose up to 10 languages.');return}
    update(key==='languages'?{languages:next,...(!next.length?{languageOnly:false}:{})}:{tags:next});
  }
  function custom(key:'languages'|'tags'){
    if(!prefs)return;const value=(key==='tags'?tagText.replace(/^\s*#/,''):languageText).trim().toLowerCase();
    if(key==='languages'&&!/^[a-z]{2,8}(-[a-z0-9]{1,8})*$/.test(value)){setError('Enter a valid language code, for example en or hi.');return}
    if(key==='tags'&&(!value||value.length>40)){setError('Enter a tag of 1–40 characters.');return}
    if(!prefs[key].includes(value))toggle(key,value);
    if(key==='tags')setTagText('');else setLanguageText('');
  }
  async function save(){
    if(!prefs||!token||lock.current)return;const id=requestId.current;lock.current=true;setBusy(true);setError('');setNotice('');
    try{const saved=await javaRequest<Preferences>('/reader/discovery/preferences',token,'PUT',prefs);if(requestId.current===id){setPrefs(saved);setDirty(false);setNotice('Discovery preferences saved.');onSaved?.()}}
    catch(e){if(requestId.current===id)setError(describeError(e))}finally{lock.current=false;if(requestId.current===id)setBusy(false)}
  }
  function chip(label:string,value:string,key:'languages'|'tags'){
    const selected=!!prefs?.[key].includes(value);
    return <Pressable key={value} accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{checked:selected}} disabled={busy} onPress={()=>toggle(key,value)} style={{minHeight:42,justifyContent:'center',borderRadius:22,paddingHorizontal:14,paddingVertical:8,borderWidth:1,borderColor:selected?c.accent:c.border,backgroundColor:selected?c.accentSoft:c.surface}}><Text style={{color:selected?c.accent:c.ink,fontWeight:selected?'700':'400'}}>{selected?'✓ ':''}{label}</Text></Pressable>
  }
  function choice(title:string,detail:string,key:'useFollowing'|'hideStarted'|'languageOnly'|'useReadingHistory',disabled=false){
    return <View style={{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:10,borderBottomWidth:1,borderColor:c.border}}><View style={{flex:1}}><Text style={{color:c.ink,fontWeight:'600'}}>{title}</Text><Text style={{color:c.muted,fontSize:13,lineHeight:19}}>{detail}</Text></View><Switch accessibilityLabel={title} value={!!prefs?.[key]} disabled={busy||disabled} onValueChange={v=>update({[key]:v})}/></View>
  }
  if(!token)return <Text style={{color:c.muted}}>Sign in to personalize discovery.</Text>;
  if(!prefs)return <View style={{gap:10}}><Text accessibilityLiveRegion="polite" style={{color:c.muted}}>{busy?'Loading preferences…':error||'Preferences unavailable.'}</Text>{!busy&&<Button secondary label="Retry preferences" onPress={()=>setReload(v=>v+1)}/>}</View>;
  const languages=unique([...prefs.languages,...Object.keys(languageNames),...facets.languages.map(l=>l.name)]);
  const tags=unique([...prefs.tags,...facets.tags.map(t=>t.name),...starterTags]).filter(t=>!stylesAndMoods.includes(t));
  return <View style={{gap:14}}>
    <Text style={{color:c.ink,fontWeight:'700',fontSize:18}}>Make discovery yours</Text>
    <Text style={{color:c.muted,lineHeight:21}}>These preferences affect For you only. All published stories remain available through search, tags and rankings. Your choices are not displayed publicly.</Text>
    <Text style={{color:c.ink,fontWeight:'700'}}>Preferred languages · {prefs.languages.length}/10</Text>
    <View style={row}>{languages.map(v=>chip(languageNames[v]??v,v,'languages'))}</View>
    <Field label="Other language code" placeholder="e.g. it" value={languageText} onChangeText={setLanguageText} autoCapitalize="none" maxLength={35} editable={!busy}/>
    <Button secondary label="Add language" disabled={busy||!languageText.trim()} onPress={()=>custom('languages')}/>
    <Text style={{color:c.ink,fontWeight:'700'}}>Genres & story tags · {prefs.tags.length}/20</Text>
    <View style={row}>{tags.slice(0,allTags?tags.length:Math.max(16,prefs.tags.length)).map(v=>chip('#'+v,v,'tags'))}</View>
    {tags.length>16&&<Button secondary label={allTags?'Show fewer tags':'Show more tags'} disabled={busy} onPress={()=>setAllTags(v=>!v)}/>}
    <Text style={{color:c.ink,fontWeight:'700'}}>Writing style & mood</Text>
    <Text style={{color:c.muted,fontSize:13}}>Matches tags chosen by authors, included in your 20-tag limit.</Text>
    <View style={row}>{stylesAndMoods.map(v=>chip(v.replace(/-/g,' '),v,'tags'))}</View>
    <Field label="Other story tag" placeholder="e.g. mythology" value={tagText} onChangeText={setTagText} maxLength={40} editable={!busy}/>
    <Button secondary label="Add tag" disabled={busy||!tagText.trim()} onPress={()=>custom('tags')}/>
    <View style={{padding:14,borderColor:c.border,borderWidth:1,borderRadius:14,backgroundColor:c.surface}}>
      {choice('Prioritize followed authors','Boost stories from the writers you follow.','useFollowing')}
      {choice('Only preferred languages','Exclude other languages from For you.', 'languageOnly',!prefs.languages.length)}
      {choice('Use my reading history','Optional: match tags from up to 30 recently started stories within 90 days. Your history stays private.','useReadingHistory')}
      {choice('Hide already-started stories','Use your private reading progress only to exclude stories already started in For you.','hideStarted')}
    </View>
    {!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}
    {!!notice&&<Text accessibilityLiveRegion="polite" style={{color:c.accent}}>{notice}</Text>}
    <Button label={busy?'Saving…':'Save discovery preferences'} disabled={busy||!dirty} onPress={()=>void save()}/>
    <Button secondary label={showFeedback?'Hide recommendation feedback':'Manage recommendation feedback'} onPress={()=>setShowFeedback(v=>!v)}/>
    {showFeedback&&<RecommendationFeedbackPanel key={token} token={token} onChanged={onSaved}/>}
    <Button secondary label="Reset recommendation choices" disabled={busy} onPress={()=>update({languages:[],tags:[],useFollowing:false,hideStarted:false,languageOnly:false,useReadingHistory:false})}/>
  </View>
}
