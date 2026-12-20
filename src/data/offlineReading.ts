import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError, NetworkError, fetchProgress, javaRequest, type ServerChapter } from './javaCloud';
import type { Book, ServerProgress } from '../shared/types/domain';

export const CHAPTER_LIMIT=10;
const STORAGE_LIMIT=2*1024*1024; // Conservative serialized UTF-16 storage budget.
export type OfflineSettings={offline:boolean;automatic:boolean;wifi:boolean};
export type Download={book:Book;chapter:ServerChapter;savedAt:number};
type Pending={chapterId:string;chapterRevision:number;position:number;expectedVersion:number;conflict?:boolean};
export type OfflineState={downloads:Download[];baseline:Record<string,ServerProgress|null>;pending:Record<string,Pending>};
const empty=():OfflineState=>({downloads:[],baseline:{},pending:{}});
const key=(id:string)=>'@taleo/offline-v1/'+encodeURIComponent(id);
const prefsKey=(id:string)=>'@taleo/offline-preferences/'+id;
export const defaultPrefs:OfflineSettings={offline:false,automatic:false,wifi:true};
export async function offlineSettings(id:string):Promise<OfflineSettings>{
 const p=JSON.parse(await AsyncStorage.getItem(prefsKey(id))??'{}');
 return {offline:p.offline===true,automatic:p.automatic===true,wifi:p.wifi!==false};
}
export async function setOfflineSettings(id:string,prefs:OfflineSettings){await AsyncStorage.setItem(prefsKey(id),JSON.stringify(prefs))}
export function wifiKnown(){
 const n=typeof navigator==='undefined'?undefined:navigator as Navigator & {connection?:{type?:string}};
 return ['wifi','ethernet'].includes(n?.connection?.type??'');
}
const locks=new Map<string,Promise<unknown>>();
function serial<T>(id:string,action:()=>Promise<T>):Promise<T>{
 const next=(locks.get(id)??Promise.resolve()).catch(()=>{}).then(action);
 locks.set(id,next);void next.finally(()=>{if(locks.get(id)===next)locks.delete(id)}).catch(()=>{});
 return next;
}
async function read(id:string):Promise<OfflineState>{const raw=await AsyncStorage.getItem(key(id));return raw?JSON.parse(raw):empty()}
export const offlineState=(id:string)=>serial(id,()=>read(id));
export function storageBytes(s:OfflineState){return JSON.stringify(s.downloads).length*2}
async function write(id:string,s:OfflineState){await AsyncStorage.setItem(key(id),JSON.stringify(s))}
export async function cacheChapter(id:string,book:Book,chapter:ServerChapter,baseline:ServerProgress|null){
 return serial(id,async()=>{
  const s=await read(id);
  const {id:bookId,title,author,description,category,language,tags}=book;
  const item:Download={book:{id:bookId,title,author,description,category,language,tags},chapter,savedAt:Date.now()};
  const next=[...s.downloads.filter(d=>!(d.book.id===bookId&&d.chapter.id===chapter.id)),item];
  if(next.length>CHAPTER_LIMIT)throw Error('10 chapter limit reached. Remove a download to make space.');
  if(storageBytes({...s,downloads:next})>STORAGE_LIMIT)throw Error('Offline storage is full. Remove a download.');
  s.downloads=next;
  if(!s.pending[bookId])s.baseline[bookId]=baseline;
  await write(id,s);
 });
}
export async function removeDownload(id:string,bookId:string,chapterId:string){return serial(id,async()=>{
 const s=await read(id);s.downloads=s.downloads.filter(d=>!(d.book.id===bookId&&d.chapter.id===chapterId));
 if(!s.downloads.some(d=>d.book.id===bookId)&&!s.pending[bookId])delete s.baseline[bookId];
 await write(id,s);
})}
export async function rememberProgress(id:string,bookId:string,p:ServerProgress|null){return serial(id,async()=>{
 const s=await read(id);if(!s.pending[bookId]&&s.downloads.some(d=>d.book.id===bookId)){s.baseline[bookId]=p;await write(id,s)}
})}
export async function queueProgress(id:string,bookId:string,chapter:ServerChapter,position:number,version:number){return serial(id,async()=>{
 const s=await read(id);const prev=s.pending[bookId];
 s.pending[bookId]={chapterId:chapter.id,chapterRevision:chapter.revision,position,expectedVersion:prev?.expectedVersion??version,conflict:prev?.conflict};
 await write(id,s);
})}
export async function discardProgress(id:string,bookId:string,token:string){return serial(id,async()=>{const p=await fetchProgress(bookId,token);const s=await read(id);delete s.pending[bookId];s.baseline[bookId]=p??null;await write(id,s)})}
export async function syncOfflineProgress(id:string,token:string){return serial(id,async()=>{
 const s=await read(id);if((await offlineSettings(id)).offline)return s;
 for(const [bookId,p] of Object.entries(s.pending)){
  if(p.conflict)continue;
  try{
   const remote=await fetchProgress(bookId,token);
   if(p.expectedVersion<0||(remote?.version??0)!==p.expectedVersion){p.conflict=true;await write(id,s);continue}
   const fresh=await javaRequest<ServerProgress>('/reader/progress/'+bookId,token,'PUT',{chapterId:p.chapterId,chapterRevision:p.chapterRevision,position:p.position,expectedVersion:p.expectedVersion});
   delete s.pending[bookId];s.baseline[bookId]=fresh;await write(id,s);
  }catch(e){
   if(e instanceof NetworkError)break;
   if(e instanceof ApiError&&[403,404,409,422,400].includes(e.status)){p.conflict=true;await write(id,s)}else throw e;
  }
 }
 return s;
})}
