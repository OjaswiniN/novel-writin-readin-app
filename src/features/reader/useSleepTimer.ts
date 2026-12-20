import {useEffect,useRef,useState} from 'react';
export function useSleepTimer(onExpire:()=>void){
 const [deadline,setDeadline]=useState(0);
 const [remaining,setRemaining]=useState(0);
 const callback=useRef(onExpire);callback.current=onExpire;
 function start(minutes:number){setDeadline(minutes?Date.now()+minutes*60000:0);setRemaining(minutes*60)}
 useEffect(()=>{
  if(!deadline)return;
  const tick=()=>{const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));setRemaining(seconds);if(!seconds){setDeadline(0);callback.current()}};
  tick();const id=setInterval(tick,1000);return()=>clearInterval(id);
 },[deadline]);
 return {start,remaining,deadline};
}
export const timerLabel=(seconds:number)=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
