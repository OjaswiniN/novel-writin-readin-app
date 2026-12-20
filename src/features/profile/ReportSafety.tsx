import {useEffect,useRef,useState} from 'react';
import {Pressable,ScrollView,Text,TextInput,View} from 'react-native';
import {useApp} from '../../app/AppProvider';
import {javaRequest} from '../../data/javaCloud';
import {useAppTheme} from '../../shared/design/AppTheme';
import {ReaderDialog} from '../reader/ReaderDialog';

type Role='reader'|'writer';
export type ReportTarget={kind:'book'|'comment'|'group'|'group_message'|'direct_message';id:string;label:string}|{kind:'profile';role:Role;handle:string;label:string};
type Report={id:string;targetType:string;reason:string;status:string;createdAt:string;details:string};
type StaffReport=Report&{targetId:string;targetRole?:Role};
type Evidence={available:boolean;content:string|null;subjectAccount:string|null};
const reasons=[['harassment','Harassment or bullying'],['spam','Spam or scam'],['hate','Hateful content'],['sexual_content','Inappropriate sexual content'],['copyright','Copyright concern'],['other','Other']] as const;
const labels:Record<string,string>={book:'Story',comment:'Chapter comment',group:'Community group',group_message:'Group message',direct_message:'Direct message',profile:'Profile',submitted:'Submitted',reviewing:'Under review',resolved:'Resolved',dismissed:'Dismissed',all:'All'};
const states=['all','submitted','reviewing','resolved','dismissed'];
const label=(v:string)=>labels[v]??reasons.find(([key])=>key===v)?.[1]??v;
const err=(e:unknown)=>e instanceof Error?e.message:String(e);
function useControls(){
  const {colors:c}=useAppTheme();
  const input={color:c.ink,borderWidth:1,borderColor:c.border,borderRadius:12,padding:12,minHeight:44,backgroundColor:c.surface};
  const card={backgroundColor:c.surface,borderColor:c.border,borderWidth:1,borderRadius:16,padding:14,gap:10};
  const button=(title:string,onPress:()=>void,disabled=false,selected=false)=> <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{selected,disabled}} onPress={onPress} disabled={disabled} style={{minHeight:42,padding:12,borderRadius:10,borderWidth:1,borderColor:selected?c.accent:c.border,backgroundColor:selected?c.background:c.surface,opacity:disabled?0.5:1}}><Text style={{color:selected?c.accent:c.ink,fontWeight:'600'}}>{title}</Text></Pressable>;
  return {c,input,card,button};
}
export function ReportDialog({target,onClose,onSubmitted,reporterRole}:{target:ReportTarget;onClose:()=>void;onSubmitted?:()=>void;reporterRole?:Role}){
  const {cloud,activeMode}=useApp();const role=reporterRole??(activeMode==='WRITER'?'writer':'reader');
  const {c,input,button}=useControls();
  const [reason,setReason]=useState('');const [details,setDetails]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [done,setDone]=useState(false);
  const lock=useRef(false);
  async function submit(){
    if(lock.current||!reason||!cloud.session)return;lock.current=true;setBusy(true);setError('');
    try{
      const path=target.kind==='profile'?'profile/'+target.role+'/'+encodeURIComponent(target.handle):target.kind+'/'+target.id;
      await javaRequest<Report>('/safety/'+role+'/reports/'+path,cloud.session.token,'POST',{reason,details:details.trim()});setDone(true);onSubmitted?.();
    }catch(e){setError(err(e));}finally{lock.current=false;setBusy(false)}
  }
  return <ReaderDialog title={done?'Report submitted':'Report '+label(target.kind).toLowerCase()} onClose={onClose} busy={busy}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:12}}>
      {done?<><Text style={{color:c.ink}}>Our safety team will review your report. You can track it in Settings → Reports & safety.</Text>{button('Done',onClose)}</>:<>
        <Text style={{color:c.ink,fontWeight:'600'}}>{target.label}</Text>
        <Text style={{color:c.muted}}>Select a reason. Your report is private and the reported item may be reviewed by authorized staff.</Text>
        {reasons.map(([key,title])=><Pressable key={key} accessibilityRole="radio" accessibilityLabel={title} accessibilityState={{checked:reason===key}} disabled={busy} onPress={()=>setReason(key)} style={{padding:12,borderWidth:1,borderColor:reason===key?c.accent:c.border,borderRadius:10}}><Text style={{color:c.ink}}>{reason===key?'●':'○'}  {title}</Text></Pressable>)}
        <Text style={{color:c.muted}}>Additional details (optional)</Text>
        <TextInput accessibilityLabel="Additional details" value={details} onChangeText={setDetails} multiline maxLength={2000} editable={!busy} style={[input,{minHeight:90,textAlignVertical:'top'}]}/>
        {!cloud.session&&<Text style={{color:c.muted}}>Sign in to submit a report.</Text>}
        {!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error} — check that your current profile is set up.</Text>}
        {button(busy?'Submitting…':'Submit report',()=>void submit(),busy||!reason||!cloud.session)}
      </>}
    </ScrollView>
  </ReaderDialog>
}
export function ReportsSafetyCentre(){
  const {cloud,activeMode}=useApp();const role=activeMode==='WRITER'?'writer':'reader';const token=cloud.session?.token;
  const {c,input,card,button}=useControls();const [filter,setFilter]=useState('all');const [rows,setRows]=useState<Report[]>([]);const [more,setMore]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [reload,setReload]=useState(0);const [target,setTarget]=useState<ReportTarget>();const [handle,setHandle]=useState('');const [targetRole,setTargetRole]=useState<Role>('reader');
  const epoch=useRef(0);
  async function fetchRows(last?:Report){
    const generation=++epoch.current;setBusy(true);setError('');
    try{const q=new URLSearchParams({limit:'30'});if(filter!=='all')q.set('status',filter);if(last){q.set('before',last.createdAt);q.set('beforeId',last.id)}
      const next=await javaRequest<Report[]>('/safety/'+role+'/reports?'+q.toString(),token);if(epoch.current===generation){setRows(old=>last?[...old,...next.filter(n=>!old.some(x=>x.id===n.id))]:next);setMore(next.length===30)}
    }catch(e){if(epoch.current===generation)setError(err(e));}finally{if(epoch.current===generation)setBusy(false)}
  }
  useEffect(()=>{setRows([]);setMore(false);if(token)void fetchRows();return()=>{epoch.current++}},[token,role,filter,reload]);
  const username=handle.trim().replace(/^@/,'');
  return <View style={{gap:14}}>
    <View style={card}><Text style={{color:c.ink,fontSize:18,fontWeight:'700'}}>Report a profile</Text><Text style={{color:c.muted}}>For stories, comments and messages, use Report on the item itself.</Text>
      <View style={{flexDirection:'row',gap:8}}>{button('Reader',()=>setTargetRole('reader'),false,targetRole==='reader')}{button('Writer',()=>setTargetRole('writer'),false,targetRole==='writer')}</View>
      <TextInput accessibilityLabel="Profile username to report" placeholder="@username" placeholderTextColor={c.muted} autoCapitalize="none" value={handle} onChangeText={setHandle} maxLength={33} style={input}/>
      {button('Report profile',()=>setTarget({kind:'profile',role:targetRole,handle:username,label:'@'+username}),!token||!/^[a-zA-Z0-9_]{3,32}$/.test(username))}
    </View>
    <Text style={{color:c.ink,fontSize:18,fontWeight:'700'}}>Your reports</Text>
    <Text style={{color:c.muted}}>Showing reports submitted from your {role} profile.</Text>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{states.map(s=><View key={s}>{button(label(s),()=>setFilter(s),busy,filter===s)}</View>)}{button('Refresh',()=>setReload(n=>n+1),busy)}</View>
    {!token&&<Text style={{color:c.muted}}>Sign in to view your reports.</Text>}{!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}
    {rows.map(r=><View key={r.id} style={card}><Text style={{color:c.ink,fontWeight:'700'}}>{label(r.targetType)} · {label(r.reason)}</Text><Text style={{color:c.accent,fontWeight:'600'}}>{label(r.status)}</Text><Text style={{color:c.muted}}>{new Date(r.createdAt).toLocaleString()}</Text>{!!r.details&&<Text style={{color:c.ink}}>{r.details}</Text>}<Text selectable style={{color:c.muted,fontSize:11}}>Report ID: {r.id}</Text></View>)}
    {!!token&&!busy&&!error&&!rows.length&&<Text style={{color:c.muted}}>No reports in this section.</Text>}
    {busy&&<Text style={{color:c.muted}}>Loading reports…</Text>}{more&&button('Load more',()=>void fetchRows(rows[rows.length-1]),busy)}
    {target&&<ReportDialog target={target} onClose={()=>setTarget(undefined)} onSubmitted={()=>setReload(n=>n+1)}/>}
  </View>
}
export function ModerationConsole(){
  const {cloud}=useApp();const token=cloud.session?.token;
  const {c,input,card,button}=useControls();const [staff,setStaff]=useState('');const [filter,setFilter]=useState('submitted');const [rows,setRows]=useState<StaffReport[]>([]);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [more,setMore]=useState(false);const [selected,setSelected]=useState<StaffReport>();const [evidence,setEvidence]=useState<Evidence>();const [reason,setReason]=useState('');const [confirm,setConfirm]=useState('');const [notice,setNotice]=useState('');const [reload,setReload]=useState(0);const lock=useRef(false);const epoch=useRef(0);
  useEffect(()=>{let current=true;setStaff('');setSelected(undefined);setEvidence(undefined);setRows([]);if(token)javaRequest<{role:string}>('/admin/me',token).then(v=>{if(current)setStaff(v.role)}).catch(()=>{if(current)setStaff('denied')});return()=>{current=false}},[token]);
  async function fetchRows(last?:StaffReport){
    const generation=++epoch.current;setBusy(true);setError('');
    try{const q=new URLSearchParams({limit:'30'});if(filter!=='all')q.set('status',filter);if(last){q.set('before',last.createdAt);q.set('beforeId',last.id)}
      const next=await javaRequest<StaffReport[]>('/admin/reports?'+q.toString(),token);
      if(generation===epoch.current){setRows(old=>last?[...old,...next.filter(n=>!old.some(x=>x.id===n.id))]:next);setMore(next.length===30)}
    }catch(e){if(generation===epoch.current)setError(err(e))}finally{if(generation===epoch.current)setBusy(false)}
  }
  const allowed=staff==='admin'||staff==='moderator';
  useEffect(()=>{setRows([]);setSelected(undefined);setEvidence(undefined);setMore(false);setConfirm('');if(allowed)void fetchRows();return()=>{epoch.current++}},[token,staff,filter,reload]);
  async function act(work:()=>Promise<void>){if(lock.current||!allowed)return;lock.current=true;setBusy(true);setError('');setNotice('');try{await work()}catch(e){setError(err(e))}finally{lock.current=false;setBusy(false)}}
  function mutation(title:string,path:string,method:string,body:unknown){
    return button(confirm===title?'Confirm '+title.toLowerCase():title,()=>{if(confirm!==title){setConfirm(title);return}setConfirm('');void act(async()=>{await javaRequest(path,token,method,body);setNotice('Action recorded in moderation audit log.');setSelected(undefined);setEvidence(undefined);setReason('');setReload(n=>n+1)})},busy||!reason.trim());
  }
  if(!allowed)return <Text style={{color:c.muted}}>{staff==='denied'||!token?'Staff access required.':'Checking staff access…'}</Text>;
  return <View style={{gap:12}}>
    <Text style={{color:c.ink,fontSize:18,fontWeight:'700'}}>Moderation queue</Text><Text style={{color:c.muted}}>Staff only · Evidence access and actions are audited.</Text>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{states.map(s=><View key={s}>{button(label(s),()=>{setFilter(s);setNotice('')},busy,filter===s)}</View>)}{button('Refresh',()=>setReload(n=>n+1),busy)}</View>
    {!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}{!!notice&&<Text style={{color:c.accent}}>{notice}</Text>}
    {selected?<View style={card}>
      {button('Back to queue',()=>{setSelected(undefined);setEvidence(undefined);setConfirm('');setReason('')},busy)}
      <Text style={{color:c.ink,fontSize:17,fontWeight:'700'}}>{label(selected.targetType)} · {label(selected.reason)}</Text><Text style={{color:c.muted}}>{label(selected.status)} · {new Date(selected.createdAt).toLocaleString()}</Text><Text style={{color:c.ink}}>{selected.details||'No additional details.'}</Text>
      {button('View reported item',()=>void act(async()=>setEvidence(await javaRequest<Evidence>('/admin/reports/'+selected.id+'/evidence',token))),busy)}
      {evidence&&<View style={{gap:6}}><Text style={{color:c.muted}}>Current content, not a historical snapshot.</Text><Text selectable style={{color:c.ink}}>{evidence.available?(evidence.content||'(empty)'):'Reported item is unavailable.'}</Text></View>}
      {!['resolved','dismissed'].includes(selected.status)&&<>
        <Text style={{color:c.muted}}>Reason for moderation action (required)</Text><TextInput accessibilityLabel="Moderation reason" value={reason} onChangeText={v=>{setReason(v);setConfirm('')}} multiline maxLength={500} style={[input,{minHeight:72}]}/>
        {['reviewing','resolved','dismissed'].filter(s=>s!==selected.status).map(s=><View key={s}>{mutation(s==='reviewing'?'Mark under review':s==='resolved'?'Resolve report':'Dismiss report','/admin/reports/'+selected.id+'/status','PUT',{status:s,reason:reason.trim()})}</View>)}
        {evidence?.available&&['comment','group_message','direct_message'].includes(selected.targetType)&&mutation('Hide reported content','/admin/reports/'+selected.id+'/hide-content','POST',{reason:reason.trim()})}
        {evidence?.available&&selected.targetType==='book'&&mutation('Block story','/admin/books/'+selected.targetId+'/block','POST',{reason:reason.trim()})}
        {staff==='admin'&&evidence?.subjectAccount&&mutation('Suspend reported account','/admin/users/'+evidence.subjectAccount+'/suspend','POST',{reason:reason.trim()})}
      </>}
    </View>:<>
      {rows.map(r=><View key={r.id} style={card}><Text style={{color:c.ink,fontWeight:'700'}}>{label(r.targetType)} · {label(r.reason)}</Text><Text style={{color:c.muted}}>{label(r.status)} · {new Date(r.createdAt).toLocaleString()}</Text>{button('Review report',()=>{setSelected(r);setEvidence(undefined);setReason('');setConfirm('')},busy)}</View>)}
      {!busy&&!error&&!rows.length&&<Text style={{color:c.muted}}>No reports in this queue.</Text>}{more&&button('Load more',()=>void fetchRows(rows[rows.length-1]),busy)}
    </>}{busy&&<Text style={{color:c.muted}}>Loading…</Text>}
  </View>
}
