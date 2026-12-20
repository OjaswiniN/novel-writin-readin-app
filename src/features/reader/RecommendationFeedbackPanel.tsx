import {useEffect,useRef,useState} from 'react';
import {Text,View} from 'react-native';
import {javaRequest} from '../../data/javaCloud';
import {Button,row} from '../../shared/design/Controls';
import {useAppTheme} from '../../shared/design/AppTheme';
type Feedback={id:string;choice:'more_like_this'|'not_interested'|'hide_author';label:string|null;updatedAt:string};
const labels={more_like_this:'More like this',not_interested:'Not interested',hide_author:'Hidden author'};
const path='/reader/recommendation-feedback';
const pageSize=20;
export function RecommendationFeedbackPanel({token,onChanged}:{token:string;onChanged?:()=>void}){
  const {colors:c}=useAppTheme();
  const [items,setItems]=useState<Feedback[]>([]);
  const [busy,setBusy]=useState(true),[more,setMore]=useState(false),[confirm,setConfirm]=useState(false);
  const [error,setError]=useState(''),[notice,setNotice]=useState('');
  const epoch=useRef(0),lock=useRef(false);
  async function load(older=false){
    const id=++epoch.current;setBusy(true);setError('');
    if(!older){setItems([]);setMore(false)}
    try{
      const q=new URLSearchParams({limit:String(pageSize)}),last=older?items[items.length-1]:undefined;
      if(last){q.set('before',last.updatedAt);q.set('beforeId',last.id)}
      const data=await javaRequest<Feedback[]>(path+'?'+q,token);
      if(epoch.current===id){setItems(old=>older?[...old,...data.filter(v=>!old.some(x=>x.id===v.id))]:data);setMore(data.length===pageSize)}
    }catch(e){if(epoch.current===id)setError(e instanceof Error?e.message:'Could not load feedback.')}
    finally{if(epoch.current===id)setBusy(false)}
  }
  useEffect(()=>{setConfirm(false);setNotice('');void load();return()=>{++epoch.current}},[token]);
  async function remove(id?:string){
    if(lock.current)return;lock.current=true;const generation=++epoch.current;setBusy(true);setError('');setNotice('');
    try{
      await javaRequest(path+(id?'/'+id:''),token,'DELETE');
      if(epoch.current!==generation)return;
      setConfirm(false);setNotice(id?'Feedback removed.':'All recommendation feedback cleared.');onChanged?.();
      await load();
    }catch(e){if(epoch.current===generation)setError(e instanceof Error?e.message:'Could not update feedback.')}
    finally{lock.current=false;if(epoch.current===generation)setBusy(false)}
  }
  return <View style={{gap:10,padding:12,borderWidth:1,borderColor:c.border,borderRadius:14}}>
    <Text style={{color:c.ink,fontWeight:'700'}}>Your recommendation feedback</Text>
    <Text style={{color:c.muted,fontSize:13}}>Private choices for For you only. Removing them does not affect follows, votes, your library or search.</Text>
    {items.map(item=><View key={item.id} style={{gap:5,paddingVertical:8,borderBottomWidth:1,borderColor:c.border}}><Text style={{color:c.ink,fontWeight:'600'}}>{item.label??'Unavailable '+(item.choice==='hide_author'?'author':'story')}</Text><Text style={{color:c.muted}}>{labels[item.choice]}</Text><Button secondary label="Remove feedback" disabled={busy} onPress={()=>void remove(item.id)}/></View>)}
    {busy&&<Text accessibilityLiveRegion="polite" style={{color:c.muted}}>Loading feedback…</Text>}
    {!busy&&!error&&!items.length&&<Text style={{color:c.muted}}>No saved feedback.</Text>}
    {!!notice&&<Text accessibilityLiveRegion="polite" style={{color:c.accent}}>{notice}</Text>}
    {!!error&&<><Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text><Button secondary label="Retry feedback" disabled={busy} onPress={()=>void load()}/></>}
    {more&&<Button secondary label="Load older feedback" disabled={busy} onPress={()=>void load(true)}/>}
    {!confirm&&!!items.length&&<Button secondary label="Clear all recommendation feedback" disabled={busy} onPress={()=>setConfirm(true)}/>}
    {confirm&&<><Text style={{color:c.ink}}>Clear all hidden authors, dismissed stories and saved positive feedback?</Text><View style={row}><Button label="Confirm clear feedback" disabled={busy} onPress={()=>void remove()}/><Button secondary label="Cancel" disabled={busy} onPress={()=>setConfirm(false)}/></View></>}
  </View>;
}
