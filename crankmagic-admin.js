/* SETTINGS › ADMIN (ROB-724; Rob, 2026-12-27: "my admin settings would be within it and only visible to me"). The owner's tab
 * of the one Settings window (crankmagic-settings-window.js): each section of the Admin page that was is a pane of it, and
 * #admin and #admin?section= open it.
 *
 * WHO SEES IT. The owner: /api/me answers admin and group "owner". For anyone else there is no tab, no menu row and no
 * request to an Admin route. That is a convenience: the Worker authorizes every /api/admin request by itself. */
(globalThis.CrankFeatures ||= []).push(function(C){
  const {esc:e,button:b,actions}=C;
  const enabled=document.querySelector('meta[name="crankmagic-accounts"]')?.content==='on';
  let person=null;
  async function read(path){const r=await fetch(path,{credentials:'same-origin',redirect:'manual',cache:'no-store'});
    if(r.type==='opaqueredirect'||r.status===401)throw Error('Sign in to open Admin.');
    const value=await r.json().catch(()=>({}));if(!r.ok)throw Error(value.error||'Admin is unavailable. Try again.');return value;}
  C.ownerAllowed=()=>person?.admin===true&&person?.owner===true;
  C.adminAllowed=()=>person?.admin===true;   /* what the lobby asks (crankmagic-table.js, crankmagic-lounge.js) */
  const menu=()=>C.ownerAllowed()?'<a href="#admin" data-action="open-admin" data-admin-link><span class="cm-btn-icon" aria-hidden="true">🛡</span>Admin<span class="cm-menu-lock" title="Only you see this" aria-hidden="true">🔒</span></a>':'';
  function drawMenu(){const target=document.getElementById('cm-user-menu');if(!target)return;
    let slot=target.querySelector('[data-admin-menu]');if(!slot&&!C.ownerAllowed())return;if(!slot){slot=document.createElement('div');slot.dataset.adminMenu='';(target.querySelector('[aria-label="Go to"]')||target).append(slot);}slot.innerHTML=menu();}
  /* Who this is, asked once a page load with the account's own question (ROB-677); asked again only after a failure. */
  let asking=null;
  const identity=()=>!enabled?Promise.resolve(false):asking||=(person?.error||!C.meRead?read('/api/me'):C.meRead).then(v=>{person={admin:v.admin===true,owner:v.group==='owner'};})
    .catch(error=>{person={error:error.message};asking=null;}).then(()=>{drawMenu();C.settingsTabsChanged?.();return C.ownerAllowed();});
  C.adminMenu=menu;C.adminReady=identity();
  document.getElementById('cm-user-menu')?.addEventListener('beforetoggle',drawMenu);
  actions['open-admin']=()=>C.openSettings({tab:'admin'});

  const number=n=>Number(n||0).toLocaleString('en-US');
  const dollars=cents=>(Number(cents||0)/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
  /* A date-only release is that calendar date wherever it is read, not the evening before. */
  const date=(value,how)=>{const day=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||''));
    if(day){const [y,m,d]=day.slice(1).map(Number),at=new Date(y,m-1,d);return at.getMonth()===m-1&&at.getDate()===d?at.toLocaleDateString('en-US',how):'Unavailable';}
    const at=new Date(value);return value&&!Number.isNaN(at.getTime())?(how?at.toLocaleDateString('en-US',how):at.toLocaleString('en-US')):'Unavailable';};
  const DAY={month:'short',day:'numeric',year:'numeric'};
  const word=text=>String(text||'').replace(/^./,c=>c.toUpperCase());

  /* ---------- the panes: read, then drawn ---------- */
  const rows=list=>`<div class="cm-set-card">${list.map(([title,value,help])=>C.settingsRow({id:'fact-'+title.toLowerCase().replace(/[^a-z]+/g,'-'),kind:'value',title,help,value})).join('')}</div>`;
  const table=(heads,body)=>`<div class="cm-set-card cm-set-wide"><table class="cm-set-table"><thead><tr>${heads.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${body.map(([first,...rest])=>`<tr><th scope="row">${e(first)}</th>${rest.map(x=>`<td>${e(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const PANES={
    people:{title:'People and invites',async draw({before='',after=''}={}){
      const q=before||after?'?'+new URLSearchParams({before,after}):'',[data,setup]=await Promise.all([read('/api/admin/invites'+q),setupNow()]);
      return `<div class="cm-admin-top"><p class="cm-set-note">${setup?`${number(setup.invitations.total)} invited · ${number(setup.invitations.admitted)} admitted`:''}</p>${C.canInvite?.()?b('Invite to CrankMagic','invite-crankmagic',{},true):''}</div>`
        +(data.invites?.length?table(['Name','Email','Invited','Admission','Email delivery'],data.invites.map(x=>[x.name||'—',x.email,date(x.createdAt,DAY),word(x.status),word(x.deliveryStatus||'Not queued')])):'<p class="cm-set-note">No invitations yet.</p>')
        +(data.next?b('Older invitations','admin-pane',{pane:'people',before:data.next.before,after:data.next.after}):'');}},
    spend:{title:'AI spend',async draw(){const x=await read('/api/admin/spend');
      return rows([['Spent',dollars(x.spentCents)],['Calls',number(x.calls)],['Overall cap',x.capCents===null?'None set':dollars(x.capCents)]])+`<p class="cm-set-note">The last 24 hours: ${e(date(x.since))} to ${e(date(x.until))}</p>`;}},
    features:{title:'Feature switches',async draw(){const x=await read('/api/admin/features');
      return '<p class="cm-set-note">Read-only. Changes are made in the Worker configuration.</p>'+table(['Feature','Current','Code default','Source'],(x.features||[]).map(f=>[f.key,f.value,f.defaultValue,f.source]));}},
    health:{title:'Release and health',async draw(){
      const [{release},setup]=await Promise.all([read('/api/admin/health'),setupNow()]),is=(v,yes='Ready')=>v?'✓ '+yes:'✕ Not configured';
      return '<h3>This release</h3>'+(release?rows([['Source commit',release.commit||'Unavailable'],['Profile',release.profile||'Unavailable'],['Build date',date(release.date,DAY)],['Address',location.host]]):'<p class="cm-set-note">Release details unavailable.</p>')
        +(setup?'<h3>What is set up</h3>'+rows([['Invitation email',is(setup.emailReady)],['Cloudflare Access',is(setup.accessReady,`Ready · ${setup.accessTargets} sign-in${setup.accessTargets===1?'':'s'}`)],['Invitation link',setup.linkOrigin],['AI features',setup.aiEveryone?'Everyone signed in':'Not open to everyone']]):'');}}};
  /* The owner's two that write (crankmagic-admin-ai.js, ROB-338). */
  const pane=key=>PANES[key]||(C.adminOwnerPanes||[]).find(p=>p.key===key);
  /* What this copy is set up to do is the invitation administrator's to read, the same person by another setting: asked only when
     the account says so, and a pane without it still draws. */
  async function setupNow(){await C.sharingReady;return C.inviteAdmin?.()?read('/api/social/admin').catch(()=>null):null;}
  async function openPane(key,data={}){
    const p=pane(key);if(!p||!C.ownerAllowed())return;
    const box=C.modal(p.title||p.label,'<div class="cm-admin-pane"><p class="cm-set-note" role="status">Loading…</p></div>'),host=box.querySelector('.cm-admin-pane');
    try{const html=await (p.draw||p.render)(data);if(host.isConnected)host.innerHTML=html;}
    catch(error){if(host.isConnected)host.innerHTML=`<p class="cm-error" role="alert">${e(error.message)}</p>${b('Retry','admin-pane',{pane:key},true)}`;}
  }
  C.openAdminPane=openPane;
  actions['admin-pane']=el=>openPane(el.dataset.pane,el.dataset);

  /* ---------- the tab: each row says what its pane would ---------- */
  const facts={};let factsAt=0;
  const FACTS={
    people:async()=>{const s=await setupNow();return s?`${number(s.invitations.total)} invited · ${number(s.invitations.admitted)} admitted`:'';},
    'ai-model':async()=>{const x=await read('/api/admin/ai-model'),now=(x.models||[]).find(m=>m.current);return now?.name||x.model.id;},
    spend:async()=>{const x=await read('/api/admin/spend');return `${dollars(x.spentCents)}${x.capCents===null?'':' of '+dollars(x.capCents)} · ${number(x.calls)} call${x.calls===1?'':'s'}`;},
    features:async()=>{const f=(await read('/api/admin/features')).features||[],on=f.filter(x=>x.value==='on').length;return `${on} on · ${f.length-on} off`;},
    health:async()=>{const r=(await read('/api/admin/health')).release;return r?[r.profile,r.date&&date(r.date,DAY)].filter(Boolean).join(' · '):'';}};
  function readFacts(){if(!C.ownerAllowed()||Date.now()-factsAt<60000)return;factsAt=Date.now();
    for(const [key,ask] of Object.entries(FACTS))ask().catch(()=>'Unavailable').then(text=>{facts[key]=text;C.redrawSettings('admin');});}
  /* A pane that changes something (the AI model) has its row read again. */
  C.adminChanged=()=>{factsAt=0;};
  const nav=(key,title,help)=>({id:'admin-'+key,kind:'nav',title,help,value:facts[key]||'',action:'admin-pane',data:{pane:key}});
  const LOOK='cm-look-strength',look=()=>{try{const v=localStorage.getItem(LOOK),n=Number(v);return v!==null&&v!==''&&n>=0&&n<=1?Math.round(n*100):50;}catch{return 50;}};
  C.settingsTab({id:'admin',icon:'🛡',label:'Admin',order:90,locked:true,show:C.ownerAllowed,ready:identity,drawn:readFacts,
    refused:()=>C.notice(person?.error?`Admin could not be opened: ${person.error}`:'This account cannot open Admin.',true,{undo:false}),
    groups:()=>[
      {title:'People',lead:'Only you see this tab. The server checks every request; hiding it is a convenience.',rows:[nav('people','People and invites','Who was invited, who was admitted, whether the email arrived'),
        C.canInvite?.()&&{id:'admin-invite',kind:'nav',title:'Invite to CrankMagic',help:'Send an invitation by email',action:'invite-crankmagic'}]},
      {title:'AI',rows:[nav('ai-model','AI model','The model the next AI call uses'),nav('spend','AI spend','The last 24 hours, against the overall cap'),nav('ai-game','AI-only game','Seat two to four AIs and watch them play')]},
      {title:'Operations',rows:[nav('features','Feature switches','Read-only: changed in the Worker\'s configuration'),nav('health','Release and health','The commit, profile and build date, and what this copy is set up to do')]},
      {title:'Trying out',rows:[{id:'look',key:'device:'+LOOK,device:true,kind:'slider',title:'3D camera glance',help:'How far a held card turns the 3D camera toward it',min:()=>0,max:()=>100,get:look,keep:v=>{try{localStorage.setItem(LOOK,String(v/100));}catch{/* this visit only */}}}]}]});
});
