import { useEffect, useRef, useState } from 'react';
import { Modal, Text, View, ActivityIndicator } from 'react-native';
import { useApp } from '../../app/AppProvider';
import { ApiError, NetworkError, fetchProgress, javaRequest, type ChapterSummary, type ServerChapter } from '../../data/javaCloud';
import type { Book, ServerProgress } from '../../shared/types/domain';
import { Button } from '../../shared/design/Controls';
import { useAppTheme } from '../../shared/design/AppTheme';
import {cacheChapter,offlineSettings,offlineState,queueProgress,rememberProgress,syncOfflineProgress,wifiKnown} from '../../data/offlineReading';
import { ReadingRoom } from './ReadingRoom';

function pageIndex(body:string,point:number){
  const parts=body.match(/[\s\S]{1,1350}(?:\s+|$)|[\s\S]{1,1350}/gu)??[''];
  let offset=0;
  for(let i=0;i<parts.length;i++){offset+=Array.from(parts[i]??'').length;if(point<offset)return i}
  return Math.max(0,parts.length-1);
}
export function LiveReadingRoom({book,close,initialAnchor,downloaded=false}:{book:Book;close:()=>void;downloaded?:boolean;initialAnchor?:{chapterId:string;revision:number;offset:number}}){
  const {cloud}=useApp();
  const {colors}=useAppTheme();
  const token=cloud.session?.token;
  const account=cloud.session?.id;
  const [offline,setOffline]=useState(false);
  const version=useRef(-1);
  const localPosition=useRef<{chapterId:string;chapterRevision:number;position:number}|undefined>(undefined);
  const [items,setItems]=useState<ChapterSummary[]>([]);
  const [index,setIndex]=useState(-1);
  const [searchJump,setSearchJump]=useState(0);
  const [chapter,setChapter]=useState<ServerChapter>();
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  const progress=useRef<ServerProgress|undefined>(undefined);
  const anchor=useRef(initialAnchor);
  useEffect(()=>{
    let active=true;setError('');setItems([]);setChapter(undefined);setIndex(-1);progress.current=undefined;version.current=-1;localPosition.current=undefined;setOffline(false);
    if(!token||!account){setError('Sign in to read this book.');return;}
    const id=account, auth=token;
    async function useCached(){
      const s=await offlineState(id);
      const rows=s.downloads.filter(d=>d.book.id===book.id).map(d=>d.chapter).sort((a,b)=>a.ordinal-b.ordinal);
      if(!active)return;
      if(!rows.length){setError('No downloaded chapters for this book. Connect to download first.');return}
      const p=s.baseline[book.id];progress.current=p??undefined;
      localPosition.current=s.pending[book.id]??p??undefined;
      version.current=s.pending[book.id]?.expectedVersion??(p===undefined?-1:p?.version??0);
      setOffline(true);setItems(rows);
      setIndex(Math.max(0,rows.findIndex(x=>x.id===(anchor.current?.chapterId??localPosition.current?.chapterId))));
    }
    async function load(){
      try{
        if(downloaded||(await offlineSettings(id)).offline){await useCached();return}
        const s=await syncOfflineProgress(id,auth);
        const [rows,p]=await Promise.all([javaRequest<ChapterSummary[]>('/reader/books/'+book.id+'/chapters',auth),fetchProgress(book.id,auth)]);
        if(!active)return;
        progress.current=p;version.current=p?.version??0;localPosition.current=s.pending[book.id]??p;
        const queued=s.pending[book.id];if(queued)version.current=queued.expectedVersion;
        setItems(rows);
        if(!rows.length){setError('No published chapters.');return;}
        setIndex(Math.max(0,rows.findIndex(x=>x.id===(anchor.current?.chapterId??localPosition.current?.chapterId))));
        void rememberProgress(id,book.id,p??null).catch(()=>{});
      }catch(e){if(e instanceof NetworkError)await useCached();else if(active)setError(String(e))}
    }
    void load().catch(e=>{if(active)setError(String(e))});
    return()=>{active=false};
  },[book.id,token,account,retry,downloaded]);
  const item=items[index];
  useEffect(()=>{
    if(!item||!token||!account)return;
    let active=true;setChapter(undefined);setError('');
    const id=account, auth=token, chapterId=item.id;
    async function cached(){
      const s=await offlineState(id);const found=s.downloads.find(d=>d.book.id===book.id&&d.chapter.id===chapterId);
      if(!found)throw Error('This chapter is not downloaded. Connect to read it.');
      if(active)setChapter(found.chapter);
    }
    async function loadChapter(){
      if(offline){await cached();return}
      try{
        const value=await javaRequest<ServerChapter>('/reader/books/'+book.id+'/chapters/'+chapterId,auth);
        if(!active)return;
        setChapter(value);
        const prefs=await offlineSettings(id);
        if(prefs.automatic&&!prefs.offline&&(!prefs.wifi||wifiKnown()))await cacheChapter(id,book,value,progress.current??null).catch(()=>{});
      }catch(e){if(e instanceof NetworkError){await cached();if(active)setOffline(true)}else throw e}
    }
    void loadChapter().catch(e=>{if(active)setError(String(e))});
    return()=>{active=false};
  },[book.id,item?.id,token,account,retry,offline]);
  async function save(loaded:ServerChapter,position:number){
    if(!token||!account)throw Error('Sign in to save progress.');
    const queued=(await offlineState(account)).pending[book.id];
    if(offline||queued){
      await queueProgress(account,book.id,loaded,position,version.current);
      localPosition.current={chapterId:loaded.id,chapterRevision:loaded.revision,position};
      return;
    }
    try{
      progress.current=await javaRequest<ServerProgress>('/reader/progress/'+book.id,token,'PUT',
        {chapterId:loaded.id,chapterRevision:loaded.revision,position,expectedVersion:version.current});
      version.current=progress.current.version;localPosition.current=progress.current;
      await rememberProgress(account,book.id,progress.current).catch(()=>{});
    }catch(e){
      if(e instanceof NetworkError){await queueProgress(account,book.id,loaded,position,version.current);localPosition.current={chapterId:loaded.id,chapterRevision:loaded.revision,position};return}
      if(e instanceof ApiError&&e.status===409){await queueProgress(account,book.id,loaded,position,version.current);return}
      throw e;
    }
  }
  const exit=()=>{void cloud.refresh();close()};
  if(chapter&&item&&chapter.id===item.id&&!error){
    const p=localPosition.current??progress.current;
    const initial=anchor.current;
    const position=initial?.chapterId===chapter.id ? (initial.revision===chapter.revision?pageIndex(chapter.body,initial.offset):0) : p?.chapterId===chapter.id&&p.chapterRevision===chapter.revision?pageIndex(chapter.body,p.position):0;
    return <ReadingRoom key={chapter.id+'/'+chapter.revision+'/'+searchJump} book={{...book,chapters:[chapter],position}}
      close={exit} offlineSource={offline} translationSource={{chapterId:chapter.id,revision:chapter.revision}} onPageProgress={(_chapter,offset)=>save(chapter,offset)}
      onOpenSearchResult={hit=>{const target=items.findIndex(i=>i.id===hit.chapterId);if(target<0)return;anchor.current={chapterId:hit.chapterId,revision:hit.revision,offset:hit.offset};setIndex(target);setSearchJump(v=>v+1)}}
      chapterOptions={items.map(i=>i.title)} activeChapter={index}
      onSelectChapter={i=>{anchor.current=undefined;setIndex(i)}}
      onChapterFinished={index<items.length-1?()=>{anchor.current=undefined;setIndex(index+1)}:undefined}/>;
  }
  return <Modal onRequestClose={exit}><View style={{flex:1,alignItems:'center',justifyContent:'center',gap:16,padding:24,backgroundColor:colors.background}}>
    {error?<><Text accessibilityRole="alert" style={{color:colors.ink}}>{error}</Text><Button label="Retry" onPress={()=>setRetry(x=>x+1)}/></>:<ActivityIndicator color={colors.accent}/>}
    <Button secondary label="Back to book" onPress={exit}/>
  </View></Modal>;
}
