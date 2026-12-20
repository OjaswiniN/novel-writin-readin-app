import AsyncStorage from '@react-native-async-storage/async-storage';
import {ApiError,NetworkError,javaRequest} from './javaCloud';
import {chapterAnnotations,type CloudAnnotation} from './readerCollections';
import {offlineSettings} from './offlineReading';

export type AnnotationDraft=Pick<CloudAnnotation,'chapterId'|'chapterRevision'|'kind'|'startOffset'|'endOffset'|'note'|'color'>;
type Scope={bookId:string;chapterId:string;chapterRevision:number};
type Operation={key:string;kind:'add'|'remove';mark:CloudAnnotation;conflict?:string};
type Cached={scope:Scope;marks:CloudAnnotation[];savedAt:number};
type State={snapshots:Record<string,Cached>;pending:Operation[]};
const storage=(account:string)=>'@taleo/offline-annotations-v1/'+encodeURIComponent(account);
const scopeKey=(s:Scope)=>[s.bookId,s.chapterId,s.chapterRevision].join('/');
const inScope=(m:CloudAnnotation,s:Scope)=>scopeKey(m)===scopeKey(s);
const locks=new Map<string,Promise<unknown>>();
function serial<T>(account:string,fn:()=>Promise<T>):Promise<T>{
 const job=(locks.get(account)??Promise.resolve()).catch(()=>{}).then(fn);
 locks.set(account,job);void job.finally(()=>{if(locks.get(account)===job)locks.delete(account)}).catch(()=>{});
 return job;
}
async function read(account:string):Promise<State>{
 const raw=await AsyncStorage.getItem(storage(account));
 return raw?JSON.parse(raw):{snapshots:{},pending:[]};
}
async function write(account:string,s:State){
 // Keep pending edits durable; prune old snapshots first, never pending operations.
 const keys=Object.keys(s.snapshots).sort((a,b)=>(s.snapshots[a]?.savedAt??0)-(s.snapshots[b]?.savedAt??0));
 while(keys.length&&(keys.length>10||JSON.stringify(s).length*2>1024*1024)){
  const k=keys.shift();if(k)delete s.snapshots[k];
 }
 if(s.pending.length>200||JSON.stringify(s).length*2>1024*1024)throw Error('Offline annotation storage full. Sync or discard pending changes.');
 await AsyncStorage.setItem(storage(account),JSON.stringify(s));
}
function same(a:CloudAnnotation,b:CloudAnnotation){
 return inScope(a,b)&&a.kind===b.kind&&a.startOffset===b.startOffset&&a.endOffset===b.endOffset&&
 (['highlight','bookmark'].includes(a.kind)||a.note===b.note);
}
function merged(s:State,scope:Scope){
 let marks=[...(s.snapshots[scopeKey(scope)]?.marks??[])];
 for(const op of s.pending.filter(p=>inScope(p.mark,scope))){
  if(op.kind==='remove')marks=marks.filter(m=>m.id!==op.mark.id);
  else marks=[...marks.filter(m=>!same(m,op.mark)),op.mark];
 }
 return marks;
}
export function cachedAnnotations(account:string,scope:Scope){return serial(account,async()=>merged(await read(account),scope))}
export function cacheAnnotations(account:string,scope:Scope,marks:CloudAnnotation[]){return serial(account,async()=>{
 const s=await read(account);s.snapshots[scopeKey(scope)]={scope,marks,savedAt:Date.now()};
 await write(account,s);return merged(s,scope);
})}
export function pendingAnnotations(account:string){return serial(account,async()=>(await read(account)).pending)}
export function discardAnnotation(account:string,key:string){return serial(account,async()=>{
 const s=await read(account);s.pending=s.pending.filter(p=>p.key!==key);await write(account,s);
})}
export function offlineAdd(account:string,bookId:string,draft:AnnotationDraft){return serial(account,async()=>{
 const s=await read(account);const key='local-'+Date.now()+'-'+Math.random().toString(36).slice(2);
 const mark:CloudAnnotation={...draft,bookId,id:key,version:1,createdAt:new Date().toISOString()};
 const previous=merged(s,mark).find(m=>same(m,mark));
 if(previous&&previous.color===mark.color)return merged(s,mark);
 s.pending=s.pending.filter(p=>!(p.kind==='add'&&same(p.mark,mark)));
 s.pending.push({key,kind:'add',mark});
 await write(account,s);return merged(s,mark);
})}
export function offlineRemove(account:string,marks:CloudAnnotation[]){return serial(account,async()=>{
 const s=await read(account);const first=marks[0];if(!first)return [];
 for(const mark of marks){
  if(mark.id.startsWith('local-')){
   s.pending=s.pending.filter(p=>p.key!==mark.id);
  }else if(!s.pending.some(p=>p.kind==='remove'&&p.mark.id===mark.id)){
   s.pending.push({key:'remove-'+mark.id,kind:'remove',mark});
  }
 }
 await write(account,s);return merged(s,first);
})}
export async function syncOfflineAnnotations(account:string,token:string){return serial(account,async()=>{
 const s=await read(account);
 if((await offlineSettings(account)).offline)return s.pending;
 for(const op of [...s.pending]){
  if(op.conflict)continue;
  const m=op.mark;
  try{
   if(op.kind==='add'){
    const saved=await javaRequest<CloudAnnotation>('/reader/books/'+m.bookId+'/annotations?preserveExisting=true',token,'POST',
      {chapterId:m.chapterId,chapterRevision:m.chapterRevision,kind:m.kind,startOffset:m.startOffset,endOffset:m.endOffset,note:m.note,color:m.color});
    const cached=s.snapshots[scopeKey(m)];if(cached)cached.marks=[...cached.marks.filter(x=>!same(x,saved)),saved];
   }else{
    await javaRequest('/reader/annotations/'+m.id+'?expectedVersion='+m.version,token,'DELETE');
    const cached=s.snapshots[scopeKey(m)];if(cached)cached.marks=cached.marks.filter(x=>x.id!==m.id);
   }
   s.pending=s.pending.filter(p=>p.key!==op.key);
  }catch(e){
   if(e instanceof NetworkError)break;
   if(e instanceof ApiError&&[400,403,404,409,422].includes(e.status))op.conflict=e.message;
   else throw e;
  }
  await write(account,s);
 }
 return s.pending;
})}
export async function refreshAnnotations(account:string,scope:Scope,token:string){
 const rows=await chapterAnnotations(scope.bookId,scope.chapterId,scope.chapterRevision,token);
 // The network fetch may race a pending edit; merge it under the account lock.
 return cacheAnnotations(account,scope,rows);
}
export function allCachedAnnotations(account:string){return serial(account,async()=>{
 const s=await read(account);
 const scopes=new Map<string,Scope>();
 Object.values(s.snapshots).forEach(v=>scopes.set(scopeKey(v.scope),v.scope));
 s.pending.forEach(p=>scopes.set(scopeKey(p.mark),p.mark));
 return [...scopes.values()].flatMap(scope=>merged(s,scope));
})}
