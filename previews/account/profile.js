
const $=s=>document.querySelector(s),panel=$('#panel'),historyStack=[],role=document.body.dataset.role,writer=role==="writer",key="taleo.demo."+role;
const profile=writer?{name:"A. Noor",handle:"anoorwrites",bio:"I write mysteries set in small towns.",avatar:"🌙",followers:328}:{name:"Mira Rao",handle:"mirareads",bio:"Reading mysteries on the metro.",avatar:"🌿",followers:42};
let prefs={};
try{prefs=JSON.parse(localStorage.getItem(key))||{}}catch{}
function save(){try{localStorage.setItem(key,JSON.stringify(prefs));return true}catch{return false}}
function esc(x){return String(x).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")}
function field(x){return esc(prefs[x]??profile[x])}
const menu={
'Account management':['Email address','Password','Two-step verification','Signed-in devices','Linked accounts'],
'Reports and safety':['Report a problem','My reports','Blocked and muted accounts','Violations and appeals'],
'Subscription and purchases':['Purchase history'],
'Delete or deactivate account':['Deactivate account','Delete account']};
const notes={
'Email address':'m•••@example.com · Verified','Password':'Verify your identity before changing your password.','Two-step verification':'Set up an authenticator app for both modes.','Signed-in devices':'Chrome · Current session (example)','Linked accounts':'Google · Example connection',
'My reports':'No reports yet. Track submitted reports, review status and outcomes here.','Blocked and muted accounts':'No blocked or muted accounts. Block to prevent contact or mute to hide updates.','Violations and appeals':'No restrictions. Review moderation decisions and submit appeals here.',
'About Taleo':'Taleo brings readers and writers together to publish stories, discuss chapters and build communities. One account works across both modes.',
'Log out':'End your session in both modes on this device?',
'Deactivate account':'Temporarily hide your profile in both modes. Sign back in to reactivate. Review the impact on published books and subscriptions before continuing.',
'Delete account':'Permanently delete your shared account? This affects your library, drafts and published work. Export your data and review active subscriptions first. Identity verification and final confirmation would follow.',
'Privacy and data':'Reading history stays private. Shared lists are separate from your library. Your payment details are visible only to you.'};
function go(t){historyStack.push(t);render()}
function render(){
const t=historyStack.at(-1)||'Your account';
const card='<article><span style="font-size:36px">'+field('avatar')+'</span><div style="overflow-wrap:anywhere;min-width:0"><strong>'+field('name')+'</strong> <em>✦ Premium</em><small>@'+field('handle')+' · '+profile.followers+' followers</small></div></article>' ;
$('h1').textContent=t;$('#back').style.visibility=historyStack.length?'visible':'hidden';
panel.innerHTML='';
const add=h=>panel.insertAdjacentHTML('beforeend',h),p=s=>add('<p>'+s+'</p>'),head=s=>add('<h2>'+s+'</h2>'),row=x=>add('<button class="row '+(/Delete|Log out/.test(x)?'danger':'')+'" data-page="'+x+'">'+x+'</button>'),
toggle=(x,key=x)=>add('<label>'+x+'<input type=checkbox data-key="'+key+'" '+(prefs[key]?'checked':'')+'></label>'),
choose=(x,opts)=>add('<label>'+x+'<select data-key="'+x+'">'+opts.map(o=>'<option '+(prefs[x]===o?'selected':'')+'>'+o+'</option>').join('')+'</select></label>');
if(t==='Your account'){
add('<aside>'+card+'<section><button data-page="View profile">View profile</button><button data-page="Share profile">Share profile</button></section></aside>');
head('Settings');['Edit profile','Account management','Profile visibility',writer?'Publishing preferences':'Reading preferences','Social permissions','Content permissions','Notifications','Subscription and purchases','Privacy and data'].forEach(row);
head('Help and information');['Reports and safety','Write to us','Terms and conditions','About Taleo'].forEach(row);
head('Account actions');['Log out','Delete or deactivate account'].forEach(row)
}else if(t==='Edit profile'){
 p('Changes apply only to your '+role+' profile.');
 add('<form id="editor"><label>Avatar<select name="avatar">'+['🌿','🌙','🌻','🦊','📚'].map(a=>'<option '+(field('avatar')===a?'selected':'')+'>'+a+'</option>').join('')+'</select></label><label>Display name<input name="name" required maxlength="32"></label><label>Username<input name="handle" required pattern="[a-zA-Z0-9_]{3,25}"></label><label>Bio<textarea name="bio" maxlength="150"></textarea></label><button>Save profile</button></form>');
 const form=$('#editor');
 for(let k of ['name','handle','bio'])form.elements[k].value=prefs[k]??profile[k];
 form.onsubmit=e=>{e.preventDefault();Object.assign(prefs,Object.fromEntries(new FormData(form)));let stored=save();historyStack.pop();render();$('h1').textContent=stored?'Saved on this device':'Saved for this session'}
}else if(t==='View profile'){add('<aside>'+card+''+field('bio')+'</aside>');p('Public profile preview · Private activity is hidden.');if(writer)head('Published books · The Last Train');for(let k of (writer?['Following list']:['Shared book lists','Shared highlights','Following list']))if(prefs[k]==='Everyone')head(k+' · Nothing shared yet')}
else if(t==='Share profile')add('<output>https://taleo.in/@'+field('handle')+'</output>');
else if(t==='Profile visibility'){
if(!writer)p('Following you does not unlock your library, votes or reading history.');for(let k of (writer?['Following list']:['Shared book lists','Shared highlights','Following list']))choose(k,['Only me','Followers','Everyone']);
head('Comments');p('Comments appear where you post them. Your profile has no comment feed.');if(!writer){head('Votes');p('Only the total is public. Your name stays private.')}}
else if(t==='Notifications'){
p('Choose where updates for your '+role+' profile reach you.');for(let x of ['Mentions','Comment replies','Group messages','Direct messages','New followers','Awards',writer?'Comments on my books':'New chapters','Subscriptions and receipts']){head(x);for(let c of ['In-app','Push','Email'])toggle(c,x+c)}}
else if(t==='Reading preferences'){toggle('Personalised recommendations');toggle('Download new chapters automatically')}
else if(t==='Publishing preferences'){toggle('Allow comments on new chapters');toggle('Show featured book')}
else if(t==='Social permissions'){choose('Messages',['Followers','Everyone','Nobody']);toggle('Group invitations')}
else if(t==='Content permissions'){toggle('Allow mentions');toggle('Allow sharing public quotes')}
else if(menu[t]){
if(t==='Subscription and purchases')add('<aside>✦ Premium · Example plan<p>25 awards per month across both modes. Free accounts receive 5.</p></aside>');
if(t==='Delete or deactivate account')p('These actions affect both Reader and Writer modes.');
if(t==='Account management')p('Email, password and sign-in security apply to both profiles.');menu[t].forEach(row)}
else if(t==='Purchase history'){
for(const [title,date] of [['The Last Train','19 Dec 2026 · 10:42 PM'],['Saatvin Seedhi / Chapter 3','18 Dec 2026 · 9:16 AM']])add('<div style="display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:3px 12px;padding:12px 0;border-bottom:1px solid var(--line)"><b style="font-weight:550">'+title+'</b><small style="margin:0">'+date+'</small></div>')}
else if(t==='Write to us'||t==='Report a problem'){
let report=t==='Report a problem';choose('Topic',report?['Harassment','Spam','Copyright','Other']:['Feedback','Bug','Billing','Other']);p(report?'Include the link to the post, account or group.':'Tell us what happened or what you’d improve.');
add('<textarea aria-label="Description" style="width:100%;padding:12px;border-radius:12px;background:var(--soft);color:inherit;font:inherit" rows=6 placeholder="Write here…"></textarea><button id=review>Review '+(report?'report':'feedback')+'</button><output hidden id=result></output>');$('#result').style.display='none';$('#review').onclick=()=>{let o=$('#result');o.hidden=false;o.style.display='block';o.textContent=$('textarea').value.trim()?'Preview only · Nothing sent. '+$('textarea').value:'Please enter a description.'}}
else if(t==='Terms and conditions'){
p('Draft for review · Proposed terms for readers and writers');for(let [a,b] of [['Your account','Keep your login private. You are responsible for activity under your account.'],['Your writing','You retain ownership of your work. By publishing, you allow Taleo to store and display it to your chosen audience. Only upload material you have permission to use.'],['Community','Do not harass others, impersonate people or post spam. We may restrict content or accounts after review. You can appeal through Reports and safety.'],['Subscriptions','Review the price, renewal schedule and refund conditions at checkout. Monthly award credits expire at the end of each cycle.'],['Questions','Use Write to us for support.']]){head(a);p(b)}}
else {add('<aside>'+notes[t]+'</aside>');if(/account$|Log out/.test(t))p('Preview only · No changes will be made.')}
window.scrollTo(0,0)}
panel.onclick=e=>{let b=e.target.closest('[data-page]');if(b)go(b.dataset.page)};
panel.onchange=e=>{let x=e.target;if(x.dataset.key)prefs[x.dataset.key]=x.type==='checkbox'?x.checked:x.value;save()};
$('#back').onclick=()=>{historyStack.pop();render()};$('#theme').onclick=e=>e.currentTarget.textContent=document.body.classList.toggle('dark')?'☀':'☾';
render()
