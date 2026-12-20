// A local, opt-in reading grant only. Never persist a cloud bearer token or password.
const KEY='@taleo/offline-launch-v1';
const TTL=7*24*60*60*1000;
type Grant={owner:string;expires:number;salt:number[];iv:number[];cipher:number[]};
export function offlineLaunchSupported(){return typeof window!=='undefined'&&window.isSecureContext&&!!window.crypto?.subtle&&'serviceWorker' in navigator}
function readGrant():Grant|undefined{
 if(!offlineLaunchSupported())return undefined;
 try{const raw=localStorage.getItem(KEY);const g:Grant|undefined=raw?JSON.parse(raw):undefined;
 if(g&&g.expires>Date.now())return g;if(raw)localStorage.removeItem(KEY);
 }catch{}return undefined;
}
export function offlineLaunchEnabled(account?:string){const g=readGrant();return !!g&&(!account||g.owner===account)}
export function clearOfflineLaunch(account?:string){if(!offlineLaunchSupported())return;try{if(!account||readGrant()?.owner===account)localStorage.removeItem(KEY)}catch{}}
export function clearOtherOfflineLaunch(account:string){if(offlineLaunchEnabled()&&!offlineLaunchEnabled(account))clearOfflineLaunch()}
async function derive(passphrase:string,salt:Uint8Array<ArrayBuffer>){
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(passphrase),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function enableOfflineLaunch(account:string,passphrase:string){
 if(!offlineLaunchSupported())throw Error('Offline launch requires a secure browser with service worker support.');
 if(passphrase.length<8||passphrase.length>128)throw Error('Use a device passphrase of 8–128 characters.');
 const registration=await navigator.serviceWorker.getRegistration();
 if(!registration?.active||!navigator.serviceWorker.controller)throw Error('Offline app is still preparing. Stay online and try again.');
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),expires=Date.now()+TTL;
 const key=await derive(passphrase,salt);
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(account+':'+expires)},key,new TextEncoder().encode(account));
 const grant:Grant={owner:account,expires,salt:Array.from(salt),iv:Array.from(iv),cipher:Array.from(new Uint8Array(cipher))};
 localStorage.setItem(KEY,JSON.stringify(grant));
}
export async function unlockOfflineLaunch(passphrase:string):Promise<string>{
 const grant=readGrant();if(!grant)throw Error('Offline access expired or was not enabled. Sign in online.');
 try{
  const key=await derive(passphrase,Uint8Array.from(grant.salt));
  const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:Uint8Array.from(grant.iv),additionalData:new TextEncoder().encode(grant.owner+':'+grant.expires)},key,Uint8Array.from(grant.cipher));
  const account=new TextDecoder().decode(data);
  if(account!==grant.owner||grant.expires<=Date.now())throw Error('Invalid grant');
  return account;
 }catch{throw Error('Incorrect device passphrase or expired offline access.')}
}
