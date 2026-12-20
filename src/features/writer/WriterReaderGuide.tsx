import {useEffect,useState} from 'react';
import {Text,View} from 'react-native';
import {javaRequest} from '../../data/javaCloud';
import {Button,Field,row} from '../../shared/design/Controls';
import {useAppTheme} from '../../shared/design/AppTheme';
import type {ReaderGuide} from '../reader/ReaderToolsPanel';

export function WriterReaderGuide({bookId,chapterId,revision,token}:{bookId:string;chapterId:string;revision:number;token:string}){
 const {colors:c}=useAppTheme();
 const [guide,setGuide]=useState<ReaderGuide>();
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 const path='/writer/books/'+bookId+'/chapters/'+chapterId+'/reader-guide';
 useEffect(()=>{let active=true;setGuide(undefined);setBusy(true);setError('');setMessage('');
  javaRequest<ReaderGuide>(path,token).then(v=>{if(active)setGuide(v)}).catch(e=>{if(active)setError(String(e))}).finally(()=>{if(active)setBusy(false)});return()=>{active=false};
 },[path,token,revision]);
 async function save(){if(!guide||busy)return;setBusy(true);setError('');setMessage('');
  try{setGuide(await javaRequest<ReaderGuide>(path,token,'PUT',{expectedRevision:guide.revision,recap:guide.recap,characters:guide.characters}));setMessage('Reader guide saved.')}
  catch(e){setError(String(e))}finally{setBusy(false)}
 }
 return <View style={{padding:14,borderWidth:1,borderColor:c.border,borderRadius:12,gap:10}}>
  <Text style={{fontSize:18,fontWeight:'700',color:c.ink}}>Reader guide · published revision {revision}</Text>
  <Text style={{color:c.muted}}>Explicitly publish a spoiler-safe recap and character updates for this chapter. Readers unlock them only after marking this revision complete. Never include later plot events.</Text>
  {guide&&<><Field label="Chapter recap" multiline maxLength={2000} value={guide.recap} editable={!busy} onChangeText={recap=>setGuide(g=>g?{...g,recap}:g)}/>
   {guide.characters.map((ch,i)=><View key={i} style={{gap:6}}><Field label={'Character name '+(i+1)} value={ch.name} maxLength={100} editable={!busy} onChangeText={name=>setGuide(g=>g?{...g,characters:g.characters.map((v,j)=>j===i?{...v,name}:v)}:g)}/><Field label={'Character details '+(i+1)} value={ch.details} multiline maxLength={1000} editable={!busy} onChangeText={details=>setGuide(g=>g?{...g,characters:g.characters.map((v,j)=>j===i?{...v,details}:v)}:g)}/><Button secondary label={'Remove character note '+(i+1)} disabled={busy} onPress={()=>setGuide(g=>g?{...g,characters:g.characters.filter((_,j)=>j!==i)}:g)}/></View>)}
   <View style={row}><Button secondary label="Add character note" disabled={busy||guide.characters.length>=20} onPress={()=>setGuide(g=>g?{...g,characters:[...g.characters,{name:'',details:''}]}:g)}/><Button label="Save reader guide" disabled={busy||guide.characters.some(x=>!x.name.trim()||!x.details.trim())} onPress={()=>void save()}/></View>
  </>}
  {!!message&&<Text accessibilityLiveRegion="polite" style={{color:c.accent}}>{message}</Text>}{!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}
 </View>;
}
