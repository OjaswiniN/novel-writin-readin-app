import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useApp } from '../../app/AppProvider';
import { javaRequest } from '../../data/javaCloud';
import { Button, Field, row } from '../../shared/design/Controls';
import { useAppTheme } from '../../shared/design/AppTheme';
import { CloudAccount } from './CloudAccount';

type SessionInfo={id:string;createdAt:string|null;expiresAt:string;current:boolean};
type Section='security'|'account'|'feedback';
type Confirm='logout-all'|'logout'|'deactivate'|'delete'|null;
const minPassword=12;
export function LiveAccountManagement({section}:{section:Section}){
  const {cloud}=useApp();
  const {colors:c}=useAppTheme();
  const session=cloud.session;
  const token=session?.token;
  const [sessions,setSessions]=useState<SessionInfo[]>([]);
  const [loading,setLoading]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [currentPassword,setCurrentPassword]=useState('');
  const [newPassword,setNewPassword]=useState('');
  const [repeatPassword,setRepeatPassword]=useState('');
  const [confirmation,setConfirmation]=useState('');
  const [dangerPassword,setDangerPassword]=useState('');
  const [confirm,setConfirm]=useState<Confirm>(null);
  const [revokeId,setRevokeId]=useState<string>();
  const [feedback,setFeedback]=useState('');
  const lock=useRef(false);
  const serial=useRef(0);
  const request=<T,>(path:string,method='GET',body?:unknown)=>javaRequest<T>('/account'+path,token,method,body);
  async function list(){
    const rows:SessionInfo[]=[];let after='';
    do{
      const page=await request<SessionInfo[]>('/sessions?limit=100'+(after?'&after='+after:''));
      rows.push(...page);after=page.length===100?page[page.length-1]?.id??'':'';
    }while(after)
    return rows.sort((a,b)=>Number(b.current)-Number(a.current)||Date.parse(b.expiresAt)-Date.parse(a.expiresAt))
  }
  async function refresh(){
    const id=++serial.current;setLoading(true);
    try{const items=await list();if(id===serial.current)setSessions(items)}
    finally{if(id===serial.current)setLoading(false)}
  }
  useEffect(()=>{
    ++serial.current;setSessions([]);setError('');if(token)setNotice('');setConfirm(null);setRevokeId(undefined);
    setCurrentPassword('');setNewPassword('');setRepeatPassword('');setDangerPassword('');setConfirmation('');setFeedback('');
    if(token&&section==='security'){const id=++serial.current;setLoading(true);list().then(items=>{if(id===serial.current)setSessions(items)}).catch(e=>{if(id===serial.current)setError(String(e))}).finally(()=>{if(id===serial.current)setLoading(false)})}
    return()=>{++serial.current}
  },[token,section]);
  async function act(work:()=>Promise<void>){
    if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
    try{await work()}catch(e){setError(e instanceof Error?e.message:String(e))}
    finally{lock.current=false;setBusy(false)}
  }
  async function endSession(path:string,body:unknown,message:string){
    await request(path,'POST',body);
    setCurrentPassword('');setNewPassword('');setRepeatPassword('');setDangerPassword('');setConfirmation('');setConfirm(null);
    await cloud.logout();setNotice(message);
  }
  function resetConfirm(next:Confirm){setConfirm(next);setDangerPassword('');setConfirmation('');setError('')}
  const card={borderRadius:16,borderWidth:1,borderColor:c.border,backgroundColor:c.surface,padding:16,gap:12};
  const caption={color:c.muted,fontSize:13,lineHeight:20};
  const heading=(label:string)=><Text accessibilityRole="header" style={{fontSize:17,fontWeight:'700',color:c.ink}}>{label}</Text>;
  const passwordValid=currentPassword.length>0&&newPassword.length>=minPassword&&newPassword.length<=72&&newPassword===repeatPassword&&newPassword!==currentPassword;
  if(!session)return <View style={{gap:12}}>{!!notice&&<Text accessibilityLiveRegion="polite" style={{color:c.accent}}>{notice}</Text>}<Text style={caption}>Sign in to manage your shared Taleo account.</Text><CloudAccount open/></View>;
  return <View style={{gap:14}}>
    {section!=='feedback'&&<View style={card}>
      {heading('Shared account')}
      <Text style={{color:c.ink,fontWeight:'700'}}>@{session.name}</Text>
      <Text style={caption}>Your reader and writer profiles share this login and account security.</Text>
    </View>}
    {section==='security'&&<>
      <View style={card}>
        {heading('Change password')}
        <Text style={caption}>Changing your password signs you out on all devices, including this one.</Text>
        <Field label="Current password" value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry autoCapitalize="none" maxLength={72} autoComplete="current-password" editable={!busy}/>
        <Field label="New password" value={newPassword} onChangeText={setNewPassword} secureTextEntry autoCapitalize="none" maxLength={72} autoComplete="new-password" editable={!busy}/>
        <Text style={caption}>At least 12 characters, up to 72 UTF-8 bytes.</Text>
        <Field label="Confirm new password" value={repeatPassword} onChangeText={setRepeatPassword} secureTextEntry autoCapitalize="none" maxLength={72} autoComplete="new-password" editable={!busy}/>
        {!!repeatPassword&&repeatPassword!==newPassword&&<Text style={caption}>Passwords do not match.</Text>}
        <Button label="Change password and sign out" disabled={busy||!passwordValid} onPress={()=>void act(()=>endSession('/password',{currentPassword,newPassword},'Password updated. Sign in with your new password.'))}/>
      </View>
      <View style={card}>
        {heading('Active sessions')}
        <Text style={caption}>Review account sessions from either mode. Revoke an unfamiliar session.</Text>
        <Button secondary disabled={busy||loading} label={loading?'Loading sessions…':'Refresh sessions'} onPress={()=>void act(refresh)}/>
        {sessions.map(s=><View key={s.id} style={{borderBottomWidth:1,borderBottomColor:c.border,paddingBottom:12,gap:6}}>
          <Text style={{color:c.ink,fontWeight:'700'}}>{s.current?'This session':'Other session'}</Text>
          {s.createdAt&&<Text style={caption}>Started {new Date(s.createdAt).toLocaleString()}</Text>}
          <Text style={caption}>Expires {new Date(s.expiresAt).toLocaleString()}</Text>
          {!s.current&&<View style={row}>
            <Button secondary disabled={busy} label={revokeId===s.id?'Confirm revoke session':'Revoke session'} onPress={()=>{if(revokeId!==s.id){setRevokeId(s.id);return}void act(async()=>{await request('/sessions/'+s.id,'DELETE');setRevokeId(undefined);await refresh();setNotice('Session revoked.')})}}/>
            {revokeId===s.id&&<Button secondary label="Cancel" disabled={busy} onPress={()=>setRevokeId(undefined)}/>}
          </View>}
        </View>)}
        {!loading&&!sessions.length&&!error&&<Text style={caption}>No active sessions returned.</Text>}
        {confirm==='logout-all'?<>
          <Text style={caption}>This will end all active sessions for both identities.</Text>
          <Button label="Confirm log out everywhere" disabled={busy} onPress={()=>void act(()=>endSession('/logout-all',undefined,'All sessions ended.'))}/>
          <Button secondary label="Cancel" disabled={busy} onPress={()=>resetConfirm(null)}/>
        </>:<Button secondary label="Log out everywhere" disabled={busy} onPress={()=>resetConfirm('logout-all')}/>}
      </View>
    </>}
    {section==='account'&&<>
      <View style={card}>
        {heading('Log out')}
        {confirm==='logout'?<><Text style={caption}>End the current session. Your account and saved data stay available.</Text><Button label="Confirm log out" disabled={busy} onPress={()=>void act(async()=>{await javaRequest('/auth/logout',token,'POST');await cloud.logout();setNotice('Logged out.');setConfirm(null)})}/><Button secondary label="Cancel" disabled={busy} onPress={()=>resetConfirm(null)}/></>:<Button secondary label="Log out" disabled={busy} onPress={()=>resetConfirm('logout')}/>}
      </View>
      <View style={card}>
        {heading('Deactivate account')}
        <Text style={caption}>Disable your shared login and end active sessions. You can reactivate using your username and password. Deactivation does not erase previously published stories.</Text>
        {confirm==='deactivate'?<><Field label="Password to deactivate" value={dangerPassword} onChangeText={setDangerPassword} secureTextEntry maxLength={72} editable={!busy}/><Button label="Confirm deactivation" disabled={busy||!dangerPassword} onPress={()=>void act(()=>endSession('/deactivate',{password:dangerPassword},'Account deactivated. Choose Reactivate account to return.'))}/><Button secondary label="Cancel" disabled={busy} onPress={()=>resetConfirm(null)}/></>:<Button secondary label="Deactivate account" disabled={busy} onPress={()=>resetConfirm('deactivate')}/>}
      </View>
      <View style={card}>
        <Text accessibilityRole="header" style={{color:'#B64A4A',fontWeight:'700',fontSize:17}}>Delete account permanently</Text>
        <Text style={caption}>This permanently deletes your shared account, both profiles and associated server data, including published stories. First transfer ownership or delete any groups you own. Local device files are not automatically erased.</Text>
        {confirm==='delete'?<>
          <Field label="Password to delete account" value={dangerPassword} onChangeText={setDangerPassword} secureTextEntry maxLength={72} editable={!busy}/>
          <Field label="Type DELETE to confirm" value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" maxLength={6} editable={!busy}/>
          <Button label="Permanently delete my account" disabled={busy||!dangerPassword||confirmation!=='DELETE'} onPress={()=>void act(()=>endSession('/delete',{password:dangerPassword,confirmation},'Your account was deleted.'))}/>
          <Button secondary label="Cancel" disabled={busy} onPress={()=>resetConfirm(null)}/>
        </>:<Button secondary label="Delete account" disabled={busy} onPress={()=>resetConfirm('delete')}/>}
      </View>
    </>}
    {section==='feedback'&&<View style={card}>
      {heading('Write to us')}
      <Text style={caption}>Tell us what is working, what needs fixing, or what you would like to see. Do not include passwords or payment details.</Text>
      <Field label="Your feedback" value={feedback} onChangeText={setFeedback} placeholder="Share your feedback…" multiline maxLength={4000} editable={!busy} style={{minHeight:100,maxHeight:180,textAlignVertical:'top'}}/>
      <Text style={caption}>{feedback.length}/4000</Text>
      <Button label="Send feedback" disabled={busy||!feedback.trim()} onPress={()=>void act(async()=>{await request('/feedback','POST',{message:feedback.trim()});setFeedback('');setNotice('Feedback submitted. Thank you!')})}/>
    </View>}
    {!!notice&&<Text accessibilityLiveRegion="polite" style={{color:c.accent}}>{notice}</Text>}
    {!!error&&<Text accessibilityRole="alert" style={{color:c.ink}}>{error}</Text>}
  </View>
}
