import {ReportDialog,type ReportTarget} from '../profile/ReportSafety';
import { useEffect, useRef, useState } from 'react';
import { Modal, View, Text, ScrollView, TextInput, Pressable, KeyboardAvoidingView, Platform, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../../app/AppProvider';
import { fetchProfile, javaRequest } from '../../data/javaCloud';

type Colors={surface:string;ink:string;muted:string;accent:string;border:string};
type Range={startOffset:number;endOffset:number};
type Comment={id:string;parentId:string|null;chapterRevision:number;body:string|null;anonymous:boolean;deleted:boolean;authorRole:string|null;authorHandle:string|null;authorName:string|null;startOffset:number|null;endOffset:number|null;mine:boolean;likes:number;awards:number;likedByMe:boolean;createdAt:string};
type Vote={votes:number;votedByMe:boolean;anonymous:boolean|null};
type Award={award:string;count:number;givenByMe:boolean};
const symbols:Record<string,string>={heart:'❤️',spark:'✨',ink:'🖋️',applause:'👏',gem:'💎'};
const pageSize=30;

// PostgreSQL char_length counts Unicode code points, not JS UTF-16 units.
// A paragraph cut by pagination still points to the same entire paragraph.
export function paragraphRange(chapter:string,pageStart:number,pageBody:string,index:number):Range|undefined {
  const lines=pageBody.split('\n');
  if(!lines[index]?.trim())return undefined;
  const point=pageStart+lines.slice(0,index).reduce((n,v)=>n+v.length+1,0);
  const start=point===0?0:chapter.lastIndexOf('\n',point-1)+1;
  const next=chapter.indexOf('\n',point);
  const end=next<0?chapter.length:next;
  return {startOffset:Array.from(chapter.slice(0,start)).length,endOffset:Array.from(chapter.slice(0,end)).length};
}

export function LiveCommentPanel({bookId,chapterId,revision,range,colors:c,close}:{bookId:string;chapterId:string;revision:number;range?:Range;colors:Colors;close:()=>void}){
  const {cloud,readerProfile,saveReaderProfile}=useApp();
  const token=cloud.session?.token;
  const {height,width}=useWindowDimensions();
  const [profile,setProfile]=useState<'loading'|'missing'|'ready'|'error'>('loading');
  const [name,setName]=useState(readerProfile.name||cloud.session?.name||'');
  const [handle,setHandle]=useState(readerProfile.username||cloud.session?.name||'');
  const [items,setItems]=useState<Comment[]>([]);
  const [thread,setThread]=useState<Comment[]>([]);
  const [vote,setVote]=useState<Vote>();
  const [voteAnon,setVoteAnon]=useState(false);
  const [body,setBody]=useState('');
  const [anonymous,setAnonymous]=useState(false);
  const [composerHeight,setComposerHeight]=useState(48);
  const [catalog,setCatalog]=useState<string[]>([]);
  const [awardBox,setAwardBox]=useState<{id:string;counts:Award[]}>();
  const [more,setMore]=useState(false);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [retry,setRetry]=useState(0);
  const [reportTarget,setReportTarget]=useState<ReportTarget>();
  const locked=useRef(false);
  const parent=thread[thread.length-1];
  const root='/social/reader/books/'+bookId+'/chapters/'+chapterId;
  const social='/social/reader/comments/';
  function request<T>(path:string,method='GET',payload?:unknown){return javaRequest<T>(path,token,method,payload)}
  function feed(last?:Comment){
    const q=new URLSearchParams({expectedRevision:String(revision),limit:String(pageSize)});
    if(parent)q.set('parentId',parent.id);
    else if(range){q.set('startOffset',String(range.startOffset));q.set('endOffset',String(range.endOffset));}
    if(last){q.set('before',last.createdAt);q.set('beforeId',last.id);}
    return request<Comment[]>(root+'/comments?'+q.toString());
  }
  async function action(work:()=>Promise<void>){
    if(locked.current)return;
    locked.current=true;setBusy(true);setError('');
    try{await work()}catch(e){setError(e instanceof Error?e.message:String(e))}
    finally{locked.current=false;setBusy(false)}
  }
  useEffect(()=>{
    let current=true;
    if(!token){setProfile('error');setError('Sign in to join the discussion.');return;}
    setProfile('loading');setError('');
    fetchProfile('reader',token).then(p=>{if(current)setProfile(p?'ready':'missing')})
      .catch(e=>{if(current){setProfile('error');setError(String(e))}});
    return()=>{current=false};
  },[token,retry]);
  useEffect(()=>{
    if(profile!=='ready')return;
    let current=true;
    locked.current=true;setBusy(true);setItems([]);setMore(false);setAwardBox(undefined);setError('');
    Promise.all([feed(),request<Vote>(root+'/vote'),request<string[]>('/social/reader/awards')]).then(([rows,v,cats])=>{
      if(current){setItems(rows);setMore(rows.length===pageSize);setVote(v);setVoteAnon(v.anonymous??false);setCatalog(cats)}
    }).catch(e=>{if(current)setError(String(e))}).finally(()=>{if(current){locked.current=false;setBusy(false)}});
    return()=>{current=false;locked.current=false};
  },[profile,parent?.id,revision,bookId,chapterId,token,range?.startOffset,range?.endOffset,retry]);
  async function refresh(){const rows=await feed();setItems(rows);setMore(rows.length===pageSize)}
  function button(label:string,onPress:()=>void,disabled=false,selected=false){
    return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy||disabled} onPress={onPress} style={{paddingHorizontal:10,paddingVertical:8,minHeight:36,justifyContent:'center',borderWidth:1,borderRadius:12,borderColor:selected?c.accent:c.border,opacity:busy||disabled?0.5:1}}><Text style={{color:selected?c.accent:c.ink,fontSize:13,fontWeight:'600'}}>{label}</Text></Pressable>
  }
  const input={color:c.ink,borderWidth:1,borderColor:c.border,borderRadius:10,paddingHorizontal:12,paddingVertical:8,fontSize:15};
  function openThread(item:Comment){setThread(old=>[...old,item]);setBody('');setAwardBox(undefined)}
  function showItem(item:Comment){
    return <View key={item.id} style={{borderBottomWidth:1,borderColor:c.border,paddingVertical:14,gap:8}}>
      <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
        <View style={{backgroundColor:c.border,borderRadius:18,width:32,height:32,alignItems:'center',justifyContent:'center'}}><Text style={{color:c.ink,fontWeight:'700'}}>{item.anonymous||item.deleted?'?':(item.authorName||'R')[0]?.toUpperCase()}</Text></View>
        <View style={{flex:1}}><Text style={{color:c.ink,fontWeight:'700'}}>{item.deleted?'Deleted comment':item.anonymous?'Anonymous':item.authorName||item.authorHandle||'Reader'}{item.mine?' · You':''}</Text><Text style={{color:c.muted,fontSize:11}}>{item.anonymous||item.deleted?'':('@'+item.authorHandle+' · '+item.authorRole+' · ')}{new Date(item.createdAt).toLocaleString()}{item.startOffset!==null?' · Inline':''}</Text></View>
      </View>
      <Text style={{color:item.deleted?c.muted:c.ink,fontSize:15,lineHeight:22}}>{item.deleted?'This comment was removed.':item.body}</Text>
      <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>
        {!item.deleted&&button((item.likedByMe?'Unlike':'Like')+' · '+item.likes,()=>void action(async()=>{await request(social+item.id+'/like',item.likedByMe?'DELETE':'PUT');await refresh()}),false,item.likedByMe)}
        {button('Replies',()=>openThread(item))}
        {!item.deleted&&button('Awards · '+item.awards,()=>void action(async()=>{if(awardBox?.id===item.id){setAwardBox(undefined);return}setAwardBox({id:item.id,counts:await request<Award[]>(social+item.id+'/awards')})}))}
        {!item.deleted&&!item.mine&&button('Report comment',()=>setReportTarget({kind:'comment',id:item.id,label:'Chapter comment'}))}
        {!item.deleted&&item.mine&&button('Delete',()=>void action(async()=>{await request(social+item.id,'DELETE');setAwardBox(undefined);await refresh()}))}
      </View>
      {awardBox?.id===item.id&&<View style={{gap:6}}><Text style={{color:c.muted,fontSize:12}}>{item.mine?'Awards received':'Free awards · tap again to remove'}</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
        {catalog.map(a=>{const v=awardBox.counts.find(x=>x.award===a);return <View key={a}>{button((symbols[a]??'')+' '+a+' · '+(v?.count??0),()=>void action(async()=>{await request(social+item.id+'/awards/'+a,v?.givenByMe?'DELETE':'PUT');setAwardBox({id:item.id,counts:await request<Award[]>(social+item.id+'/awards')});await refresh()}),item.mine,!!v?.givenByMe)}</View>})}
      </View></View>}
    </View>
  }
  if(reportTarget)return <ReportDialog target={reportTarget} reporterRole="reader" onClose={()=>setReportTarget(undefined)}/>;
  return <Modal transparent animationType="fade" onRequestClose={close}>
    <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':Platform.OS==='android'?'height':undefined} style={{flex:1,justifyContent:'flex-end',alignItems:'center',backgroundColor:'#0007'}}>
      <SafeAreaView style={{backgroundColor:c.surface,width:'100%',maxWidth:width>=768?640:undefined,height:Math.min(height*0.86,760),borderTopLeftRadius:22,borderTopRightRadius:22,padding:16,gap:8}}>
        <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Text style={{color:c.ink,fontSize:20,fontWeight:'700'}}>{parent?'Replies':range?'Paragraph comments':'Chapter comments'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close comments" onPress={close} style={{padding:10}}><Text style={{color:c.ink}}>Close</Text></Pressable></View>
        {profile==='loading'&&<Text style={{color:c.muted}}>Checking reader profile…</Text>}
        {profile==='error'&&button('Retry',()=>setRetry(v=>v+1))}
        {profile==='missing'&&<View style={{gap:10}}><Text style={{color:c.ink}}>Set up your reader profile to comment and vote.</Text><TextInput accessibilityLabel="Reader display name" value={name} onChangeText={setName} style={input} maxLength={80}/><TextInput accessibilityLabel="Reader username" value={handle} onChangeText={setHandle} autoCapitalize="none" style={input} maxLength={40}/>{button('Save reader profile',()=>void action(async()=>{await saveReaderProfile({...readerProfile,name,username:handle});setProfile('ready')}),!name.trim()||!handle.trim())}</View>}
        {profile==='ready'&&<>
          <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>
            {vote&&button((vote.votedByMe?'Remove vote':'Vote for chapter')+' · '+vote.votes,()=>void action(async()=>{if(vote.votedByMe){await request(root+'/vote','DELETE');setVote(await request<Vote>(root+'/vote'))}else setVote(await request<Vote>(root+'/vote','PUT',{anonymous:voteAnon}))}),false,vote.votedByMe)}
            {vote&&button(voteAnon?'Anonymous vote: on':'Anonymous vote: off',()=>void action(async()=>{const next=!voteAnon;if(vote.votedByMe)setVote(await request<Vote>(root+'/vote','PUT',{anonymous:next}));setVoteAnon(next)}),false,voteAnon)}
            {button('Refresh',()=>void action(async()=>{await refresh();setVote(await request<Vote>(root+'/vote'))}))}
          </View>
          {parent&&<View style={{gap:6}}>{button('Back to discussion',()=>{setThread(t=>t.slice(0,-1));setBody('')})}<Text numberOfLines={2} style={{color:c.muted}}>Replying to: {parent.deleted?'Deleted comment':parent.body}</Text></View>}
          <ScrollView keyboardShouldPersistTaps="handled" style={{flex:1,minHeight:0}}>{items.map(showItem)}{!items.length&&!busy&&<Text style={{color:c.muted,paddingVertical:16}}>No comments yet. Start the conversation.</Text>}{more&&button('Load more',()=>void action(async()=>{const rows=await feed(items[items.length-1]);setItems(old=>[...old,...rows.filter(r=>!old.some(x=>x.id===r.id))]);setMore(rows.length===pageSize)}))}</ScrollView>
          {!parent?.deleted&&<><TextInput accessibilityLabel="Write a comment" placeholder="Share your thoughts…" placeholderTextColor={c.muted} multiline value={body} maxLength={4000} onChangeText={setBody} scrollEnabled={composerHeight>=112} onContentSizeChange={e=>setComposerHeight(Math.max(48,Math.min(112,Math.ceil(e.nativeEvent.contentSize.height)+16)))} style={{...input,height:composerHeight,textAlignVertical:'top'}}/>
            <View style={{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'}}>{button(anonymous?'Anonymous comment: on':'Anonymous comment: off',()=>setAnonymous(v=>!v),false,anonymous)}<Text style={{color:c.muted,fontSize:11,flex:1,textAlign:'right'}}>{body.length}/4000</Text>{button(parent?'Post reply':'Post comment',()=>void action(async()=>{await request(root+'/comments','POST',{chapterRevision:revision,body:body.trim(),anonymous,...(parent?{parentId:parent.id}:range??{})});setBody('');await refresh()}),!body.trim())}</View>
          </>}
          {(anonymous||voteAnon)&&<Text style={{color:c.muted,fontSize:11}}>Anonymous activity hides your name from other readers. Taleo retains the account for moderation.</Text>}
        </>}
        {!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}
      </SafeAreaView>
    </KeyboardAvoidingView>
  </Modal>
}
