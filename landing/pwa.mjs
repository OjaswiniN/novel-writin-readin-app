import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,readdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {deflateSync} from 'node:zlib';

// Generate a small branded, opaque PNG icon for the installable web app.
function icon(size){
 const raw=Buffer.alloc((size*4+1)*size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const xx=x/size,yy=y/size,i=y*(size*4+1)+1+x*4;
  const page=yy>.30&&yy<.71&&((xx>.20&&xx<.485)||(xx>.515&&xx<.80));
  const line=page&&yy>.39&&yy<.42;
  const rgb=line?[105,131,113]:page?[250,244,223]:[35,71,57];
  raw[i]=rgb[0];raw[i+1]=rgb[1];raw[i+2]=rgb[2];raw[i+3]=255;
 }
 function chunk(type,data){
  const body=Buffer.concat([Buffer.from(type),data]);let crc=0xffffffff;
  for(const b of body){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
  const length=Buffer.alloc(4),sum=Buffer.alloc(4);length.writeUInt32BE(data.length);sum.writeUInt32BE((crc^0xffffffff)>>>0);
  return Buffer.concat([length,body,sum]);
 }
 const header=Buffer.alloc(13);header.writeUInt32BE(size);header.writeUInt32BE(size,4);header[8]=8;header[9]=6;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
function files(root,dir){if(!existsSync(join(root,dir)))return [];return readdirSync(join(root,dir),{withFileTypes:true}).flatMap(d=>d.isDirectory()?files(root,dir+'/'+d.name):[dir+'/'+d.name])}
export function buildPwa(out){
 const app=join(out,'app.html');
 if(!existsSync(app))throw Error('Missing exported app.html');
 for(const n of [192,512])writeFileSync(join(out,'taleo-icon-'+n+'.png'),icon(n));
 const manifest={id:'./app.html',name:'Taleo',short_name:'Taleo',start_url:'./app.html',scope:'./',display:'standalone',background_color:'#ffffff',theme_color:'#234739',icons:[192,512].map(n=>({src:'./taleo-icon-'+n+'.png',sizes:n+'x'+n,type:'image/png',purpose:'any'}))};
 writeFileSync(join(out,'manifest.webmanifest'),JSON.stringify(manifest));
 let html=readFileSync(app,'utf8');
 const links='<link rel="manifest" href="./manifest.webmanifest"><meta name="theme-color" content="#234739"><link rel="apple-touch-icon" href="./taleo-icon-192.png"><script src="./pwa-register.js" defer></script>';
 if(!html.includes('pwa-register.js'))html=html.replace('</head>',links+'</head>');
 writeFileSync(app,html);
 const registration="if ('serviceWorker' in navigator && window.isSecureContext) { navigator.serviceWorker.register(new URL('./service-worker.js', document.baseURI), {updateViaCache:'none'}).catch(console.warn); }";
 writeFileSync(join(out,'pwa-register.js'),registration);
 const assets=['app.html','manifest.webmanifest','taleo-icon-192.png','taleo-icon-512.png','pwa-register.js',...files(out,'_expo'),...files(out,'assets')].sort();
 const hash=createHash('sha256');for(const f of assets){hash.update(f);hash.update(readFileSync(join(out,f)))}
 const template=readFileSync(new URL('./service-worker.js',import.meta.url),'utf8');hash.update(template);
 // URL-encode path segments to match browser requests with spaces or symbols.
 const urls=assets.map(f=>f.split('/').map(encodeURIComponent).join('/'));
 writeFileSync(join(out,'service-worker.js'),template.replace('__BUILD_ID__',JSON.stringify(hash.digest('hex').slice(0,24))).replace('__PRECACHE__',JSON.stringify(urls)));
}
