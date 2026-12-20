import {Text,View,ScrollView,Pressable} from 'react-native';
import type {Narration} from './useNarration';
type Colors={ink:string;muted:string;accent:string;border:string;surface:string};
export function NarrationPanel({audio,colors:c,text,autoNext,setAutoNext,compact=false}:{audio:Narration;colors:Colors;text:string;autoNext?:boolean;setAutoNext?:(value:boolean)=>void;compact?:boolean}){
 const active=audio.status==='playing'||audio.status==='paused';
 const button=(label:string,onPress:()=>void,disabled=false,selected=false)=><Pressable accessibilityRole="button" accessibilityState={{selected}} disabled={disabled} onPress={onPress} style={{paddingHorizontal:12,minHeight:44,justifyContent:'center',borderRadius:12,borderWidth:1,borderColor:selected?c.accent:c.border,backgroundColor:c.surface,opacity:disabled?0.45:1}}><Text style={{color:selected?c.accent:c.ink,fontWeight:'600'}}>{label}</Text></Pressable>;
 const choices={flexDirection:'row' as const,flexWrap:'wrap' as const,gap:6};
 if(!audio.supported)return <Text style={{color:c.muted}}>Device narration requires a supported web browser. Native narration is not connected yet.</Text>;
 return <View style={{gap:8}}>
  {!compact&&<Text style={{color:c.muted}}>Read aloud with local device voices. No text is sent to a cloud narration service.</Text>}
  <Text accessibilityLiveRegion="polite" style={{color:c.ink,fontWeight:'600'}}>{audio.status==='playing'?'Narrating':audio.status==='paused'?'Narration paused':audio.status==='finished'?'Narration finished':'Narration ready'}{active&&audio.part.total?' · Part '+audio.part.current+' / '+audio.part.total:''}</Text>
  <View style={choices}>
    {audio.status==='playing'?button('Pause narration',audio.pause):audio.status==='paused'?button('Resume narration',audio.resume):button('Play narration',()=>audio.play(text),!audio.voice||!audio.ready)}
    {button('Stop narration',audio.stop,!active)}
  </View>
  {!audio.voices.length&&<Text style={{color:c.muted}}>No local speech voices found. Configure a local voice in your operating system.</Text>}
  {!!audio.error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{audio.error}</Text>}
  {!compact&&audio.voices.length>0&&<>
    <Text style={{color:c.ink}}>Voice · {audio.voice?.name} ({audio.voice?.lang})</Text>
    <ScrollView style={{maxHeight:125}}>{audio.voices.map(v=><View key={v.voiceURI} style={{paddingVertical:3}}>{button(v.name+' · '+v.lang,()=>audio.configure('voice',v.voiceURI),active,audio.voice?.voiceURI===v.voiceURI)}</View>)}</ScrollView>
    <Text style={{color:c.ink}}>Speed</Text><View style={choices}>{[.75,1,1.25,1.5,2].map(v=><View key={v}>{button(v+'×',()=>audio.configure('rate',v),active,audio.prefs.rate===v)}</View>)}</View>
    <Text style={{color:c.ink}}>Pitch</Text><View style={choices}>{[.8,1,1.2].map((v,i)=><View key={v}>{button(['Low','Normal','High'][i]!,()=>audio.configure('pitch',v),active,audio.prefs.pitch===v)}</View>)}</View>
    <Text style={{color:c.ink}}>Volume</Text><View style={choices}>{[.25,.5,.75,1].map(v=><View key={v}>{button(Math.round(v*100)+'%',()=>audio.configure('volume',v),active,audio.prefs.volume===v)}</View>)}</View>
    {setAutoNext&&button(autoNext?'Auto-next page: On':'Auto-next page: Off',()=>setAutoNext(!autoNext),false,!!autoNext)}
  </>}
 </View>;
}
