import { useCallback, useEffect, useRef, useState } from 'react';
import {clearOfflineLaunch,clearOtherOfflineLaunch} from './offlineLaunch';
import type { Book, Chapter, ServerProgress } from '../shared/types/domain';

const base = process.env.EXPO_PUBLIC_JAVA_API_URL;
export const javaMode = base !== undefined;
export type Session = { id: string; name: string; token: string };
type Shelf = Record<string, Partial<Book>>;
export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export class NetworkError extends Error {}
export async function javaRequest<T>(path: string, token?: string, method='GET', body?: unknown): Promise<T> {
  if (!javaMode) throw new Error('Java backend is not configured.');
  const res = await fetch((base ?? '').replace(/\/$/,'') + '/api/v1' + path, {
    method, headers: { Accept: 'application/json', ...(body !== undefined ? {'Content-Type':'application/json'} : {}),
      ...(token ? { Authorization: 'Bearer '+token } : {}) },
    ...(body !== undefined ? {body:JSON.stringify(body)} : {}),
  }).catch(()=>{throw new NetworkError('Network unavailable. Check your connection.')});
  if (!res.ok) {
    const payload = await res.json().catch(() => null);
    throw new ApiError(res.status, payload?.detail || payload?.message ||
      (res.status===401?'Sign in or check your credentials.':res.status===409?'Conflict: reload and retry.':'Request failed ('+res.status+')'));
  }
  if(res.status===204 || res.headers.get('content-length')==='0') return undefined as T;
  const text=await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
export type PublishedBook = {id:string;title:string;description:string;language:string;authorHandle:string;authorName:string;publishedAt:string;tags?:string[]};
export type ChapterSummary = {id:string;ordinal:number;title:string};
export type ServerChapter = Chapter & {id:string;revision:number;ordinal:number};
export type ServerProfile = {role:'reader'|'writer';handle:string;displayName:string;bio:string};
type Saved = {bookId:string;title:string|null;available:boolean;addedAt:string};
export const isServerBook = (id:string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export function mapBook(b:PublishedBook):Book {
  return {id:b.id,title:b.title,description:b.description,author:b.authorName,language:b.language,category:b.tags?.[0]??'',tags:b.tags??[]};
}
export async function fetchProgress(bookId:string,token:string):Promise<ServerProgress|undefined>{
  try{return await javaRequest<ServerProgress>('/reader/progress/'+bookId,token)}
  catch(e){if(e instanceof ApiError&&e.status===404)return undefined;throw e}
}
export async function fetchProfile(role:'reader'|'writer',token:string):Promise<ServerProfile|undefined>{
  try{return await javaRequest<ServerProfile>('/profiles/'+role,token)}
  catch(e){if(e instanceof ApiError&&e.status===404)return undefined;throw e}
}

export function useJavaCloud() {
  const [session,setSession]=useState<Session>();
  const [shelf,setShelf]=useState<Shelf>({});
  const [remote,setRemote]=useState<Book[]>([]);
  const [offline,setOffline]=useState(false);
  const current=useRef<Session|undefined>(undefined);
  const serial=useRef(0);
  const shelfRef=useRef<Shelf>({});
  function setCurrentShelf(value:Shelf){shelfRef.current=value;setShelf(value)}
  const refresh=useCallback(async()=>{
    const auth=current.current;
    if(!javaMode||!auth)return;
    const id=++serial.current;
    try{
      await (await import('./offlineReading')).syncOfflineProgress(auth.id,auth.token).catch(()=>{});
      await (await import('./offlineAnnotations')).syncOfflineAnnotations(auth.id,auth.token).catch(()=>{});
      const [catalog,saved,history]=await Promise.all([
        javaRequest<PublishedBook[]>('/reader/books?limit=100',auth.token),
        javaRequest<Saved[]>('/reader/library?limit=100',auth.token),
        javaRequest<ServerProgress[]>('/reader/history?limit=100',auth.token),
      ]);
      const data: Shelf={};
      for(const b of saved)if(b.available)data[b.bookId]={saved:true,savedAt:Date.parse(b.addedAt)};
      for(const p of history)data[p.bookId]={...data[p.bookId],serverProgress:p,lastReadAt:Date.parse(p.updatedAt)};
      const known=new Set(catalog.map(b=>b.id));
      // Fetch only saved books missing from the first catalog page, in bounded batches.
      const extras=saved.filter(b=>b.available&&!known.has(b.bookId));
      for(let i=0;i<extras.length;i+=5){
        const batch=await Promise.all(extras.slice(i,i+5).map(b=>javaRequest<PublishedBook>('/reader/books/'+b.bookId,auth.token)
          .catch(e=>{if(e instanceof ApiError&&e.status===404)return undefined;throw e})));
        for(const b of batch)if(b)catalog.push(b);
      }
      if(current.current===auth&&id===serial.current){setCurrentShelf(data);setRemote(catalog.map(mapBook));setOffline(false)}
    }catch(e){
      if(current.current===auth&&id===serial.current){
        if(e instanceof ApiError&&e.status===401){clearOfflineLaunch(auth.id);current.current=undefined;++serial.current;setCurrentShelf({});setRemote([]);setSession(undefined);setOffline(false)}
        else setOffline(true);
      }
    }
  },[]);
  async function login(name:string,password:string,register:boolean,credential?:string,reactivate=false){
    if(credential)throw Error('Google sign-in is not connected to Java yet.');
    const loginName=name.trim().toLowerCase();
    const result=await javaRequest<{accountId:string;token:string}>('/auth/'+(reactivate?'reactivate':register?'register':'login'),undefined,'POST',{loginName,password});
    const auth={id:result.accountId,name:loginName,token:result.token};
    clearOtherOfflineLaunch(auth.id);
    current.current=auth;++serial.current;setCurrentShelf({});setRemote([]);setSession(auth);setOffline(false);
    void refresh();
  }
  async function logout(){
    const auth=current.current;
    if(auth)clearOfflineLaunch(auth.id);
    current.current=undefined;++serial.current;setSession(undefined);setCurrentShelf({});setRemote([]);setOffline(false);
    if(auth)await javaRequest('/auth/logout',auth.token,'POST').catch(()=>{});
  }
  async function record(book:Book,changes:Partial<Book>){
    const auth=current.current;
    if(!auth||!isServerBook(book.id))throw Error('Sign in to save a live catalog story.');
    if(changes.archivedAt!==undefined)throw Error('Library archive is not available on the Java backend yet.');
    const prior=shelfRef.current[book.id]??{};
    const next={...prior,...changes};
    if(changes.saved!==undefined)await javaRequest('/reader/library/'+book.id,auth.token,changes.saved?'PUT':'DELETE');
    if(changes.serverProgress){
      const p=changes.serverProgress;
      const fresh=await javaRequest<ServerProgress>('/reader/progress/'+book.id,auth.token,'PUT',{
        chapterId:p.chapterId,chapterRevision:p.chapterRevision,position:p.position,expectedVersion:p.version,
      });
      next.serverProgress=fresh;
    }
    if(auth===current.current){++serial.current;setCurrentShelf({...shelfRef.current,[book.id]:next})}
  }
  useEffect(()=>{if(typeof window==='undefined')return;window.addEventListener('online',refresh);return()=>window.removeEventListener('online',refresh)},[refresh]);
  useEffect(()=>{return()=>{current.current=undefined;++serial.current}},[]);
  return {session,login,logout,refresh,remote,shelf,record,offline};
}
