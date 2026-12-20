import {useCallback,useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type AudioPreferences={voice:string;rate:number;pitch:number;volume:number};
const defaults:AudioPreferences={voice:'',rate:1,pitch:1,volume:1};
type Status='idle'|'playing'|'paused'|'finished';
const synth=()=>Platform.OS==='web'&&typeof window!=='undefined'&&'speechSynthesis' in window?window.speechSynthesis:undefined;
export function speechChunks(text:string){
 // Short chunks avoid browser long-utterance failures. Do not split Unicode surrogate pairs.
 const chunks:string[]=[];const points=Array.from(text.trim());
 let start=0;
 while(start<points.length){
  let end=Math.min(start+220,points.length);
  if(end<points.length){
   for(let i=end;i>start+100;i--)if(/[.!?。！？\n]/u.test(points[i-1]??'')){end=i;break}
   if(end===start+220)for(let i=end;i>start+100;i--)if(/\s/u.test(points[i-1]??'')){end=i;break}
  }
  const chunk=points.slice(start,end).join('').trim();if(chunk)chunks.push(chunk);
  start=end;
 }
 return chunks;
}
export function useNarration(account:string,language:string,onFinished?:()=>void){
 const [voices,setVoices]=useState<SpeechSynthesisVoice[]>([]);
 const [prefs,setPrefs]=useState<AudioPreferences>(defaults);
 const [ready,setReady]=useState(false);
 const [status,setStatus]=useState<Status>('idle');
 const [error,setError]=useState('');
 const [part,setPart]=useState({current:0,total:0});
 const ownerKey='@taleo/narration/'+account+'/'+(language||'en').toLowerCase();
 const generation=useRef(0);
 const active=useRef(false);
 const paused=useRef(false);
 const pendingNext=useRef<(()=>void)|undefined>(undefined);
 const utterance=useRef<SpeechSynthesisUtterance|undefined>(undefined);
 const finished=useRef(onFinished);finished.current=onFinished;
 const stop=useCallback(()=>{
  generation.current++;pendingNext.current=undefined;paused.current=false;
  const engine=synth();if(active.current&&engine){engine.cancel();if(engine.paused)engine.resume()}
  active.current=false;utterance.current=undefined;setStatus('idle');setPart({current:0,total:0});
 },[]);
 useEffect(()=>{
  const engine=synth();if(!engine)return;
  const update=()=>setVoices(engine.getVoices().filter(v=>v.localService===true));
  update();engine.addEventListener('voiceschanged',update);
  return()=>{engine.removeEventListener('voiceschanged',update)};
 },[]);
 useEffect(()=>{
  let live=true;setReady(false);setPrefs(defaults);
  AsyncStorage.getItem(ownerKey).then(raw=>{if(!live)return;try{
   const p=JSON.parse(raw??'{}') as Partial<AudioPreferences>;
   setPrefs({voice:typeof p.voice==='string'?p.voice:'',rate:[.75,1,1.25,1.5,2].includes(p.rate??0)?p.rate!:1,pitch:[.8,1,1.2].includes(p.pitch??0)?p.pitch!:1,volume:[.25,.5,.75,1].includes(p.volume??0)?p.volume!:1});
  }catch{setPrefs(defaults)}setReady(true)}).catch(()=>{if(live)setReady(true)});
  return()=>{live=false};
 },[ownerKey]);
 useEffect(()=>{if(ready)void AsyncStorage.setItem(ownerKey,JSON.stringify(prefs)).catch(()=>{})},[ownerKey,prefs,ready]);
 useEffect(()=>()=>{generation.current++;if(active.current){const engine=synth();engine?.cancel();if(engine?.paused)engine.resume()}active.current=false;utterance.current=undefined;pendingNext.current=undefined},[]);
 const voice=voices.find(v=>v.voiceURI===prefs.voice)??voices.find(v=>v.lang.toLowerCase().startsWith((language||'en').split('-')[0]!.toLowerCase()))??voices[0];
 function play(text:string){
  const engine=synth();
  if(!engine||!voice){setError('No local device voice is available. Enable a local speech voice in your browser or operating system.');return}
  const chunks=speechChunks(text);if(!chunks.length){setError('No text to narrate.');return}
  stop();setError('');const id=++generation.current;active.current=true;paused.current=false;setStatus('playing');
  let index=0;
  function next(){
   if(generation.current!==id)return;
   if(paused.current){pendingNext.current=next;return}
   pendingNext.current=undefined;
   if(index>=chunks.length){active.current=false;utterance.current=undefined;setStatus('finished');finished.current?.();return}
   const chunk=chunks[index];if(!chunk)return;
   const u=new SpeechSynthesisUtterance(chunk);
   u.voice=voice!;u.lang=voice!.lang;u.rate=prefs.rate;u.pitch=prefs.pitch;u.volume=prefs.volume;
   utterance.current=u;setPart({current:index+1,total:chunks.length});
   u.onend=()=>{if(id!==generation.current)return;utterance.current=undefined;index++;next()};
   u.onerror=event=>{if(id!==generation.current)return;active.current=false;utterance.current=undefined;setStatus('idle');setError('Narration stopped: '+event.error+'. Try another local voice.')};
   try{engine!.speak(u)}catch{active.current=false;utterance.current=undefined;setStatus('idle');setError('Device narration could not start.')}
  }
  next();
 }
 function pause(){if(status!=='playing'||!active.current)return;paused.current=true;synth()?.pause();setStatus('paused')}
 function resume(){if(status!=='paused'||!active.current)return;paused.current=false;setStatus('playing');synth()?.resume();pendingNext.current?.()}
 function configure<K extends keyof AudioPreferences>(key:K,value:AudioPreferences[K]){if(active.current)return;setPrefs(p=>({...p,[key]:value}))}
 return {supported:!!synth(),voices,voice,prefs,configure,status,error,part,ready,play,pause,resume,stop};
}
export type Narration=ReturnType<typeof useNarration>;
