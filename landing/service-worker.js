/* Build-time substitutions provide an immutable allowlist. No API, authorization or user data is cached. */
const VERSION=__BUILD_ID__;
const FILES=__PRECACHE__;
const SCOPE=self.registration.scope;
const PREFIX='taleo-shell:'+SCOPE+':';
const CACHE=PREFIX+VERSION;
const APP=new URL('app.html',SCOPE).href;
// Encode/decode differences (e.g. @expo vs %40expo) must resolve to the same static cache key.
const normalized=url=>{try{return decodeURIComponent(url.pathname)}catch{return null}};
const ALLOWED=new Map(FILES.map(f=>{const url=new URL(f,SCOPE);return [normalized(url),url.href]}));
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  try{
   for(let i=0;i<FILES.length;i+=8){
    await Promise.all(FILES.slice(i,i+8).map(async f=>{
     const url=new URL(f,SCOPE);
     const response=await fetch(url,{cache:'reload',credentials:'omit',redirect:'error'});
     if(!response.ok||response.type==='opaque')throw Error('Unable to cache '+url.pathname);
     await cache.put(url,response);
    }));
   }
  }catch(e){await caches.delete(CACHE);throw e}
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||request.headers.has('authorization')||request.headers.has('range'))return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin)return;
 // Only the exact exported app navigation and build assets are eligible.
 const isApp=request.mode==='navigate'&&url.pathname===new URL(APP).pathname;
 const staticKey=ALLOWED.get(normalized(url));
 if(!isApp&&!staticKey)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  const cached=await cache.match(isApp?APP:staticKey);
  return cached??fetch(request);
 })());
});
