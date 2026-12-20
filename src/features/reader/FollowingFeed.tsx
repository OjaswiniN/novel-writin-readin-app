import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useApp } from '../../app/AppProvider';
import { javaRequest, mapBook, type PublishedBook } from '../../data/javaCloud';
import { useAppTheme } from '../../shared/design/AppTheme';
import type { Book } from '../../shared/types/domain';
import { StoryDetails } from './ReaderStoryPreview';

type Publication={id:string;bookId:string;chapterId:string|null;bookTitle:string;chapterTitle:string|null;authorName:string;authorHandle:string;createdAt:string};
const pageSize=10;
export function FollowingFeed({token}:{token:string}){
  const {palette}=useAppTheme();
  const {cloud}=useApp();
  const focused=useIsFocused();
  const [items,setItems]=useState<Publication[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [more,setMore]=useState(false);
  const [book,setBook]=useState<Book>();
  const epoch=useRef(0);
  const active=useRef(true);
  const busy=useRef(false);
  useEffect(()=>{active.current=true;return()=>{active.current=false;++epoch.current}},[]);
  async function load(older=false){
    const serial=++epoch.current;
    setLoading(true);setError('');
    if(!older)setItems([]);
    const last=older?items[items.length-1]:undefined;
    const query=new URLSearchParams({limit:String(pageSize)});
    if(last){query.set('before',last.createdAt);query.set('beforeId',last.id)}
    try{
      const rows=await javaRequest<Publication[]>('/social/reader/following/publications?'+query.toString(),token);
      if(active.current&&serial===epoch.current){setItems(old=>older?[...old,...rows.filter(r=>!old.some(i=>i.id===r.id))]:rows);setMore(rows.length===pageSize)}
    }catch(e){if(active.current&&serial===epoch.current)setError(e instanceof Error?e.message:'Unable to load updates.')}
    finally{if(active.current&&serial===epoch.current)setLoading(false)}
  }
  useEffect(()=>{if(focused)void load();return()=>{++epoch.current}},[token,focused]);
  async function open(item:Publication){
    if(busy.current)return;
    busy.current=true;setError('');
    try{
      const fresh=await javaRequest<PublishedBook>('/reader/books/'+item.bookId,token);
      if(active.current)setBook({...mapBook(fresh),...cloud.shelf[item.bookId]});
    }catch(e){if(active.current)setError(e instanceof Error?e.message:'This story is unavailable.')}
    finally{busy.current=false}
  }
  return <View style={{gap:9}}>
    <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:12}}>
      <Text style={{color:palette.muted,fontSize:13,flex:1}}>New books and chapters from authors you follow.</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Refresh following feed" disabled={loading} onPress={()=>void load()} style={{padding:8,opacity:loading?.5:1}}><Ionicons name="refresh-outline" size={21} color={palette.green}/></Pressable>
    </View>
    {items.map(item=><Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'Open '+item.bookTitle+(item.chapterTitle?', '+item.chapterTitle:'')} onPress={()=>void open(item)} style={{flexDirection:'row',alignItems:'center',gap:12,borderRadius:14,padding:14,borderWidth:1,borderColor:palette.line,backgroundColor:palette.panel}}>
      <View style={{width:42,height:42,borderRadius:12,backgroundColor:palette.paper,alignItems:'center',justifyContent:'center'}}><Ionicons name={item.chapterId?'document-text-outline':'book-outline'} size={22} color={palette.green}/></View>
      <View style={{flex:1,gap:4}}>
        <Text style={{color:palette.muted,fontSize:12}}>{item.chapterId?'New chapter':'New book'} · {item.authorName}</Text>
        <Text numberOfLines={2} style={{color:palette.forest,fontSize:16,fontWeight:'700'}}>{item.bookTitle}</Text>
        {!!item.chapterTitle&&<Text numberOfLines={2} style={{color:palette.forest,fontSize:14}}>{item.chapterTitle}</Text>}
        <Text style={{color:palette.muted,fontSize:12}}>{new Date(item.createdAt).toLocaleString()}</Text>
      </View><Ionicons name="chevron-forward" size={18} color={palette.green}/>
    </Pressable>)}
    {loading&&<Text accessibilityLiveRegion="polite" style={{color:palette.muted,padding:12}}>Loading updates…</Text>}
    {!loading&&!error&&!items.length&&<Text style={{color:palette.muted,padding:14,borderRadius:14,borderWidth:1,borderColor:palette.line}}>Follow authors to see their published books and new chapters here.</Text>}
    {!!error&&<Text accessibilityRole="alert" style={{color:palette.forest}}>{error}</Text>}
    {more&&!loading&&<Pressable accessibilityRole="button" onPress={()=>void load(true)} style={{alignSelf:'center',padding:12}}><Text style={{color:palette.green,fontWeight:'700'}}>Load older updates</Text></Pressable>}
    {book&&<StoryDetails book={book} onClose={()=>setBook(undefined)}/>}
  </View>;
}
