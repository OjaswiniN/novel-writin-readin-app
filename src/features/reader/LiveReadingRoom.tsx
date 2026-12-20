import { useEffect, useRef, useState } from 'react';
import { Modal, Text, View, ActivityIndicator } from 'react-native';
import { useApp } from '../../app/AppProvider';
import { ApiError, fetchProgress, javaRequest, type ChapterSummary, type ServerChapter } from '../../data/javaCloud';
import type { Book, ServerProgress } from '../../shared/types/domain';
import { Button } from '../../shared/design/Controls';
import { useAppTheme } from '../../shared/design/AppTheme';
import { ReadingRoom } from './ReadingRoom';

function pageIndex(body:string,point:number){
  const parts=body.match(/[\s\S]{1,1350}(?:\s+|$)|[\s\S]{1,1350}/gu)??[''];
  let offset=0;
  for(let i=0;i<parts.length;i++){offset+=Array.from(parts[i]??'').length;if(point<offset)return i}
  return Math.max(0,parts.length-1);
}
export function LiveReadingRoom({book,close,initialAnchor}:{book:Book;close:()=>void;initialAnchor?:{chapterId:string;revision:number;offset:number}}){
  const {cloud}=useApp();
  const {colors}=useAppTheme();
  const token=cloud.session?.token;
  const [items,setItems]=useState<ChapterSummary[]>([]);
  const [index,setIndex]=useState(-1);
  const [chapter,setChapter]=useState<ServerChapter>();
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  const progress=useRef<ServerProgress|undefined>(undefined);
  const anchor=useRef(initialAnchor);
  useEffect(()=>{
    let active=true;setError('');setItems([]);setChapter(undefined);setIndex(-1);progress.current=undefined;
    if(!token){setError('Sign in to read this book.');return;}
    Promise.all([javaRequest<ChapterSummary[]>('/reader/books/'+book.id+'/chapters',token),fetchProgress(book.id,token)])
      .then(([rows,p])=>{
        if(!active)return;
        progress.current=p;setItems(rows);
        if(!rows.length){setError('No published chapters.');return;}
        setIndex(Math.max(0,rows.findIndex(x=>x.id===(anchor.current?.chapterId??p?.chapterId))));
      }).catch(e=>{if(active)setError(String(e))});
    return()=>{active=false};
  },[book.id,token,retry]);
  const item=items[index];
  useEffect(()=>{
    if(!item||!token)return;
    let active=true;setChapter(undefined);setError('');
    javaRequest<ServerChapter>('/reader/books/'+book.id+'/chapters/'+item.id,token)
      .then(value=>{if(active)setChapter(value)}).catch(e=>{if(active)setError(String(e))});
    return()=>{active=false};
  },[book.id,item?.id,token,retry]);
  async function save(loaded:ServerChapter,position:number){
    if(!token)return;
    try{
      progress.current=await javaRequest<ServerProgress>('/reader/progress/'+book.id,token,'PUT',
        {chapterId:loaded.id,chapterRevision:loaded.revision,position,expectedVersion:progress.current?.version??0});
    }catch(e){
      if(e instanceof ApiError&&e.status===409)progress.current=await fetchProgress(book.id,token);
      throw e;
    }
  }
  const exit=()=>{void cloud.refresh();close()};
  if(chapter&&item&&chapter.id===item.id&&!error){
    const p=progress.current;
    const initial=anchor.current;
    const position=initial?.chapterId===chapter.id ? (initial.revision===chapter.revision?pageIndex(chapter.body,initial.offset):0) : p?.chapterId===chapter.id&&p.chapterRevision===chapter.revision?pageIndex(chapter.body,p.position):0;
    return <ReadingRoom key={chapter.id+'/'+chapter.revision} book={{...book,chapters:[chapter],position}}
      close={exit} translationSource={{chapterId:chapter.id,revision:chapter.revision}} onPageProgress={(_chapter,offset)=>save(chapter,offset)}
      chapterOptions={items.map(i=>i.title)} activeChapter={index}
      onSelectChapter={i=>{anchor.current=undefined;setIndex(i)}}
      onChapterFinished={index<items.length-1?()=>{anchor.current=undefined;setIndex(index+1)}:undefined}/>;
  }
  return <Modal onRequestClose={exit}><View style={{flex:1,alignItems:'center',justifyContent:'center',gap:16,padding:24,backgroundColor:colors.background}}>
    {error?<><Text accessibilityRole="alert" style={{color:colors.ink}}>{error}</Text><Button label="Retry" onPress={()=>setRetry(x=>x+1)}/></>:<ActivityIndicator color={colors.accent}/>}
    <Button secondary label="Back to book" onPress={exit}/>
  </View></Modal>;
}
