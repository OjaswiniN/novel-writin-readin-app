import {unzipSync} from 'fflate';

export type PersonalBook={id:string;owner:string;title:string;format:'PDF'|'EPUB'|'TXT';content:Blob|string;bytes:number;page:number;addedAt:number};
const FILE_LIMIT=25*1024*1024, TOTAL_LIMIT=100*1024*1024, TEXT_LIMIT=2*1024*1024;
const decoder=new TextDecoder('utf-8',{fatal:true});
const dbName='taleo-personal-books-v1';
function database():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{
 const req=indexedDB.open(dbName,1);
 req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('books'))req.result.createObjectStore('books',{keyPath:'id'}).createIndex('owner','owner')};
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
})}
function req<T>(r:IDBRequest<T>):Promise<T>{return new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function finished(tx:IDBTransaction){return new Promise<void>((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error??Error('Storage transaction aborted.'));tx.onerror=()=>reject(tx.error)})}
export async function personalBooks(owner:string){const db=await database();try{return await req<PersonalBook[]>(db.transaction('books').objectStore('books').index('owner').getAll(owner))}finally{db.close()}}
async function saveNew(book:PersonalBook){
 const db=await database();try{
  const tx=db.transaction('books','readwrite'),completed=finished(tx),store=tx.objectStore('books');
  try{
   const rows=await req<PersonalBook[]>(store.index('owner').getAll(book.owner));
   if(rows.length>=30||rows.reduce((sum,b)=>sum+b.bytes,0)+book.bytes>TOTAL_LIMIT){tx.abort();await completed.catch(()=>{});throw Error('Personal shelf is full (30 books or 100 MB). Remove a book first.')}
   await req(store.add(book));await completed;
  }catch(e){await completed.catch(()=>{});throw e}
 }finally{db.close()}
}
async function change(owner:string,id:string,page?:number){
 const db=await database();try{
  const tx=db.transaction('books','readwrite'),completed=finished(tx),store=tx.objectStore('books');
  try{const book=await req<PersonalBook|undefined>(store.get(id));if(book?.owner===owner){if(page===undefined)await req(store.delete(id));else await req(store.put({...book,page:Math.max(0,page)}))}await completed}
  catch(e){await completed.catch(()=>{});throw e}
 }finally{db.close()}
}
export const removePersonalBook=(owner:string,id:string)=>change(owner,id);
export const savePersonalPage=(owner:string,id:string,page:number)=>change(owner,id,page);

function xml(value:Uint8Array|undefined){
 if(!value)throw Error('EPUB structure is incomplete.');
 const input=decoder.decode(value).replace(/<!DOCTYPE[^>]*>/gi,'');
 if(/<!ENTITY|<!DOCTYPE/i.test(input))throw Error('Unsupported XML declaration in EPUB.');
 const doc=new DOMParser().parseFromString(input,'application/xml');
 if(doc.getElementsByTagName('parsererror').length)throw Error('EPUB contains invalid XML.');
 return doc;
}
const elements=(doc:Document,name:string)=>Array.from(doc.getElementsByTagNameNS('*',name));
function resolvePath(base:string,ref:string){
 if(!ref||ref.includes('\\'))throw Error('Invalid EPUB path.');
 const origin='https://epub.invalid';
 const u=new URL(ref,origin+'/'+base.split('/').map(encodeURIComponent).join('/'));
 if(u.origin!==origin||u.search||u.username||u.password)throw Error('External EPUB resources are not supported.');
 const result=decodeURIComponent(u.pathname.slice(1));if(!result||result.includes('\\')||result.split('/').includes('..'))throw Error('Invalid EPUB path.');
 return result;
}
export function unpackEpub(bytes:Uint8Array){
 let budget=0,entries=0;
 const files=unzipSync(bytes,{filter:f=>{
  if(++entries>2000)throw Error('EPUB has too many archive entries.');
  if(!/(^mimetype$|\.(xml|opf|xhtml|html|htm)$)/i.test(f.name))return false;
  budget+=f.originalSize;
  if(f.originalSize>TEXT_LIMIT||budget>8*TEXT_LIMIT)throw Error('EPUB text is too large.');
  return true;
 }});
 if(!files['mimetype']||decoder.decode(files['mimetype']).trim()!=='application/epub+zip')throw Error('Select a valid EPUB file.');
 if(files['META-INF/encryption.xml'])throw Error('Encrypted EPUBs are not supported.');
 const container=xml(files['META-INF/container.xml']);
 const opf=elements(container,'rootfile')[0]?.getAttribute('full-path');if(!opf)throw Error('EPUB package not found.');
 const pkg=xml(files[opf]);
 const title=elements(pkg,'title')[0]?.textContent?.trim();
 const manifest=new Map(elements(pkg,'item').map(x=>[x.getAttribute('id'),x.getAttribute('href')]));
 let content='';
 for(const item of elements(pkg,'itemref')){
  const href=manifest.get(item.getAttribute('idref'));if(!href)continue;
  const doc=xml(files[resolvePath(opf,href)]);
  // XML-only parser and text extraction: never mount imported HTML, scripts or remote resources.
  for(const tag of ['script','style','svg','math','iframe','object','head','noscript'])elements(doc,tag).forEach(x=>x.remove());
  const body=elements(doc,'body')[0];if(!body)continue;
  const chunks:string[]=[];
  function walk(n:Node){if(n.nodeType===3){chunks.push(n.textContent??'');return}if(n.nodeType!==1)return;
   const tag=(n as Element).localName.toLowerCase(),block=/^(p|h[1-6]|div|li|br|section|blockquote|pre|tr)$/.test(tag);
   if(block)chunks.push('\n');Array.from(n.childNodes).forEach(walk);if(block)chunks.push('\n');
  }
  walk(body);content+=chunks.join('').replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim()+'\n\n';
  if(content.length>TEXT_LIMIT)throw Error('EPUB extracted text is too large.');
 }
 if(!content.trim())throw Error('No readable EPUB text found.');
 return {title,content:content.trim()};
}
export async function importPersonalBook(owner:string,file:File):Promise<PersonalBook>{
 if(!file.size||file.size>FILE_LIMIT)throw Error('Choose a file of up to 25 MB.');
 const extension=file.name.split('.').pop()?.toLowerCase();
 let title=file.name.replace(/\.[^.]+$/,'').trim().slice(0,160)||'Untitled book';
 let content:Blob|string;let format:PersonalBook['format'];
 if(extension==='pdf'){
  if(await file.slice(0,5).text()!=='%PDF-')throw Error('Select a valid PDF document.');
  format='PDF';content=file.slice(0,file.size,'application/pdf');
 }else if(extension==='txt'){
  if(file.size>TEXT_LIMIT)throw Error('TXT files must be 2 MB or smaller.');
  format='TXT';content=decoder.decode(await file.arrayBuffer()).replace(/^\uFEFF/,'');
  if(!content.trim()||content.includes('\0'))throw Error('Choose a readable UTF-8 text file.');
 }else if(extension==='epub'){
  format='EPUB';const result=unpackEpub(new Uint8Array(await file.arrayBuffer()));content=result.content;if(result.title)title=result.title.slice(0,160);
 }else throw Error('Choose a PDF, EPUB or TXT file.');
 const book:PersonalBook={id:crypto.randomUUID(),owner,title,format,content,bytes:typeof content==='string'?content.length*2:content.size,page:0,addedAt:Date.now()};
 await saveNew(book);return book;
}
