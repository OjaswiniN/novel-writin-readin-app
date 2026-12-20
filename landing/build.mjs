import { copyFileSync as copy, mkdirSync } from 'node:fs';
const out=process.argv[2] || 'dist';
const put=(source,file)=>copy(source,out+'/'+file);
mkdirSync(out,{recursive:true});
if (!process.argv.includes('--refresh')) put(out+'/index.html','app.html');
for(const file of ['index.html','welcome.css','welcome.js','taleo-launch-trailer.mp4']) put('landing/'+file,file);
for(const n of [0,1,5]) put('src/features/reader/assets/story-'+n+'.jpg','cover-'+n+'.jpg');
for(const [family,style,filename] of [
 ['manrope','500Medium','Manrope'],['manrope','700Bold','Manrope'],
 ['playfair-display','700Bold','PlayfairDisplay'],['playfair-display','600SemiBold_Italic','PlayfairDisplay']
]) {
 put('node_modules/@expo-google-fonts/'+family+'/'+style+'/'+filename+'_'+style+'.ttf',family+'-'+style+'.ttf');
 put('node_modules/@expo-google-fonts/'+family+'/LICENSE_FONT',family+'-license.txt');
}
for (const file of ['desktop.jpg','phone.jpg','studio.png','studio-phone.png']) {
  put('docs/'+file,file);
}

import {buildPwa} from './pwa.mjs';
buildPwa(out);
