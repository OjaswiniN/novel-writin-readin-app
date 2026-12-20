import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('offline worker resolves encoded font URL and excludes API/auth requests',async()=>{
 const events={};const app='https://taleo.invalid/app.html';const font='https://taleo.invalid/assets/node_modules/%40expo/font.ttf';
 const cache=new Map([[app,'app shell'],[font,'font bytes']]);
 const worker=readFileSync(new URL('../landing/service-worker.js',import.meta.url),'utf8')
 .replace('__BUILD_ID__','"test"').replace('__PRECACHE__',JSON.stringify(['app.html','assets/node_modules/%40expo/font.ttf']));
 runInNewContext(worker,{URL,self:{location:{origin:'https://taleo.invalid'},registration:{scope:'https://taleo.invalid/'},addEventListener:(name,fn)=>events[name]=fn},caches:{open:async()=>({match:async key=>cache.get(key)})},fetch:()=>{throw Error('Offline')}});
 async function request(url,mode='cors',headers=[]){
   let response;events.fetch({request:{method:'GET',url,mode,headers:new Set(headers)},respondWith:r=>response=r});return response?await response:undefined;
 }
 assert.equal(await request('https://taleo.invalid/app.html?mode=offline','navigate'),'app shell');
 assert.equal(await request('https://taleo.invalid/assets/node_modules/@expo/font.ttf'),'font bytes');
 assert.equal(await request(font+'?v=1'),'font bytes');
 assert.equal(await request('https://taleo.invalid/api/v1/reader/library'),undefined);
 assert.equal(await request(font,'cors',['authorization']),undefined);
 assert.equal(await request('https://other.invalid/assets/node_modules/@expo/font.ttf'),undefined);
});
