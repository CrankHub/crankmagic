/* WHAT SETTINGS HOLDS (ROB-724; the page of R3.3 retired into it). The window itself is crankmagic-settings-window.js; here
   are the tabs that are the workshop's: Account, Appearance, AI Coach, Library & data and About, in the order Rob approved
   (docs/design/2026-12-27-unified-settings/, decision D4). A tab is data, so each setting is said once.

   The design once drew a second-currency switch. It is not here and never will be: prices are US dollars, only (AGENTS.md,
   "The United States, always"). Card size is a slider, never S, M or L (R3.9b; AGENTS.md, "Sizes are sliders, never steps"). */
(globalThis.CrankFeatures ||= []).push(function(C){const {M,esc:e,button:b,actions,notice,commit}=C;
const prefs=()=>C.state.preferences||{};

/* ---------- Account: who you are, the cloud copy, who you invited ---------- */
C.settingsTab({id:'account',icon:'👤',label:'Account',order:10,groups(){
  const acct=C.accountState?.(),me=C.profileState?.();
  if(!acct)return [{title:'Signed in',rows:[{id:'who',kind:'value',title:'Saved on this device',help:'Signing in is not offered on this copy of CrankMagic, so the library has no cloud copy here. Save a backup file in Library & data to keep an extra one.',value:''}]}];
  if(!acct.checked)return [{title:'Signed in',rows:[{id:'who',kind:'value',title:'Checking whether you are signed in…',value:''}]}];
  if(!acct.email)return [{title:'Signed in',rows:[{id:'who',kind:'buttons',title:'Signed out',help:'Sign in and the library saves itself to the cloud and follows you to any device you sign in on.',html:b('Sign in','account-sign-in',{},true)}]}];
  return [
    {title:'Signed in',rows:[{id:'who',kind:'buttons',title:acct.email,help:acct.running?'Syncing…':acct.status,html:b(acct.running?'Syncing…':'Sync now','account-sync')+b('Sign out','account-sign-out')}]},
    me&&{title:'Profile',rows:[
      {id:'profile',kind:'html',html:`<div class="cm-set-row is-buttons" data-row="profile"><div class="cm-set-text cm-set-person">${me.avatar?`<img src="${e(me.avatar)}" alt="Your profile picture">`:`<span class="cm-set-avatar" aria-hidden="true">${e((me.name||me.email)[0].toUpperCase())}</span>`}<div class="cm-set-text"><b class="cm-set-name">${e(me.name||'Set your name')}</b><small>The name and picture other players see</small></div></div><div class="cm-set-ctl">${b('Edit profile','profile-edit')}${b('Change email','profile-email')}</div></div>`},
      C.canInvite?.()&&{id:'invite',kind:'nav',title:'Invite someone',help:C.inviteAdmin?.()?'They get a sign-in and an email. You pick the group.':'Up to five people may join CrankMagic on your invitation',action:'invite-crankmagic'}]},
    {title:'Danger zone',rows:[{id:'delete-account',kind:'buttons',danger:true,title:'Delete account',help:'Removes your cloud copy and your sign-in record. This device keeps its library.',html:b('Delete account…','account-delete',{},false,{cls:'cm-danger'})}]}];
}});

/* ---------- Appearance: how CrankMagic looks and reads, everywhere ----------
   A SKIN IS PICKED BY ITS LOOK (A1): a swatch per skin, drawn in that skin's own tokens, wearing the mode chosen beside it.
   Skin and mode are two choices kept as one theme (C.themeFor), so either shows and keeps the pair. */
const pair=()=>({skin:C.settingValue('skin'),mode:C.settingValue('mode')});
const showTheme=()=>{const now=pair(),kept=C.keptTheme();C.previewTheme(now.skin===kept.skin&&now.mode===kept.mode?null:C.themeFor(now.skin,now.mode));};
const keepTheme=values=>{const {skin,mode}=pair();Object.assign(values,C.themeFor(skin,mode));};
const swatches=at=>{const face=C.themeFor(at,C.settingValue('mode')).theme.endsWith('-light')?'light':'dark';
  return C.THEMES.filter(([k])=>!k.endsWith('-light')).map(([k,label,line])=>`<button type="button" class="cm-theme-card" id="cm-set-skin-${k}" data-set="skin" data-value="${k}" aria-pressed="${k===at}" aria-label="${e(label)}" aria-description="${e(line)}"><span class="cm-theme-swatch" data-palette="${k}" data-theme="${face}" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><b></b><strong>${e(label)}</strong></span><small>${e(line)}</small></button>`).join('');};
/* The window opens over any page, and a page with a size of its own (the Table) keeps it: what is announced is what that page
   draws at after the change, not the default itself. */
const sized=live=>document.dispatchEvent(new CustomEvent('cm-card-scale',{detail:{scale:Math.round(parseFloat(document.documentElement.style.getPropertyValue('--card-scale')||'1')*100),live}}));
const showSize=v=>{C.setCardScale(v,{save:false,scope:'default'});sized(v!==C.defaultCardScale());};
C.settingsTab({id:'appearance',icon:'<svg viewBox="0 0 16 16" width="16" height="16" focusable="false"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 1.5a6.5 6.5 0 0 0 0 13z" fill="currentColor"/></svg>',label:'Appearance',order:20,groups:()=>[
  {title:'Theme',rows:[
    {id:'skin',key:'account:theme.skin',kind:'cards',title:'Theme',get:()=>C.keptTheme().skin,draw:swatches,preview:showTheme,write:keepTheme},
    {id:'mode',key:'account:theme.mode',kind:'seg',title:'Mode',help:'System follows your device\'s light or dark setting',options:[['dark','Dark'],['light','Light'],['system','System']],get:()=>C.keptTheme().mode,preview:showTheme,write:keepTheme}]},
  {title:'Reading',rows:[
    {id:'card-size',key:'device:cm-card-scale',device:true,kind:'slider',title:'Default card size',help:'Cards everywhere a view has not set its own: the hover preview, the inspector',min:()=>C.cardScaleRange()[0],max:()=>C.cardScaleRange()[1],get:C.defaultCardScale,preview:showSize,keep:v=>{C.setCardScale(v,{scope:'default'});sized(false);}},
    {id:'motion',key:'account:reduceMotion',kind:'switch',title:'Reduce motion',help:'Stills animated backgrounds and transitions. Your device\'s own setting does the same.',get:()=>prefs().reduceMotion===true,preview:v=>C.previewMotion(v===(prefs().reduceMotion===true)?null:v),write:(values,v)=>{values.reduceMotion=v;}},
    {id:'terms',key:'account:terms',kind:'switch',title:'Term definitions on hover',help:'Underlines game terms in rules text; hover one to read it',get:()=>C.termsOn(),write:(values,v)=>{values.terms=v;}}]}]});

/* ---------- Gameplay, until the Play lane's own rows land (ROB-724, phase 3) ----------
   The Play settings the page held, as they were, in the tab they are moving to: each still saves as it is moved. */
const asks=(id,title)=>({id:'ask-'+id,key:'account:confirmSkips.'+id,kind:'switch',title,get:()=>!(prefs().confirmSkips||{})[id],write:(values,v,p)=>{values.confirmSkips={...(values.confirmSkips||p.confirmSkips),[id]:!v};}});
const always=(id,title,help)=>({id,kind:'value',title,help,value:'Always'});
C.settingsTab({id:'gameplay',icon:'⚔',label:'Gameplay',order:30,groups:()=>[
  C.settingsPlayCard&&{title:'Play',rows:[{id:'play-card',kind:'html',html:`<div class="cm-set-legacy">${C.settingsPlayCard((id,title,body)=>body)}</div>`}]},
  {title:'At the table',rows:[{id:'confirmations',kind:'nav',title:'Confirmations',help:'Steps that ask before they act',value:(n=>n?`${n} off`:'All on')(Object.values(prefs().confirmSkips||{}).filter(Boolean).length),pane:{title:'Confirmations',groups:()=>[
    {title:'Ask before',rows:[asks('archive','Archiving a deck'),asks('deleteDeck','Deleting an archived deck permanently')]},
    {title:'Always asked',rows:[always('ask-concede','Concede and end game','Confirmed before the game ends'),always('ask-choices','Choices, targets and costs','Cancel before you submit; Back keeps the previous selection'),always('ask-optional','Optional effects','Don\'t is offered only when the rules allow declining')]}]}}]}]});

/* ---------- AI Coach (AI-6, docs/plan-to-done-2026-09-30.md) ----------
   Kept with the person's preferences (`aiCoach`) and synced with the library, so the Worker reads the advisor's from the
   library it holds (cloud/advise.mjs aiSettingsOf, whose defaults these are); the Coach's is sent with each question from
   the board. Nothing here turns a feature on: the door's gates do. */
const AI_DEFAULTS={suggestUnowned:false,preferOwned:true,inBracket:true,length:'short',coachSees:'hand'};
const ai=(id,name,kind,title,help,more={})=>({id,key:'account:aiCoach.'+name,kind,title,help,get:()=>({...AI_DEFAULTS,...prefs().aiCoach})[name],write:(values,v,p)=>{values.aiCoach={...AI_DEFAULTS,...(values.aiCoach||p.aiCoach),[name]:v};},...more});
let meter={at:0,text:'Reading your AI spending…'};
function readMeter(){
  if(Date.now()-meter.at<60000)return;meter={at:Date.now(),text:meter.text};
  fetch('/api/ai-meter',{credentials:'same-origin',redirect:'manual',cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null).then(m=>{
    meter.text=m&&m.open?`${m.spentCents}¢ of your ${m.capCents}¢`:'Not open to you here';const el=document.getElementById('cm-ai-meter');if(el)el.textContent=meter.text;});
}
C.settingsTab({id:'ai-coach',icon:'✦',label:'AI Coach',order:60,drawn:readMeter,groups:()=>[
  {title:'Deck advice',rows:[
    ai('ai-unowned','suggestUnowned','switch','Suggest cards I don\'t own','Each priced, within the deck\'s own cost cap'),
    ai('ai-owned','preferOwned','switch','Prefer what I own first','The bench, then To buy and Watching, before anything else'),
    ai('ai-bracket','inBracket','switch','Stay inside the deck\'s bracket','Keeps to the game changers your deck\'s bracket allows'),
    ai('ai-length','length','seg','Advice length','Short: one line per change. Detailed: the why, with the numbers.',{options:[['short','Short'],['detailed','Detailed']]})]},
  {title:'At the table',rows:[ai('ai-sees','coachSees','seg','What the Coach may see','',{options:[['hand','My board and hand'],['board','My board only']]})]},
  {title:'Spending',rows:[
    {id:'ai-meter',kind:'value',title:'Last 24 hours',help:'AI features are invite-only. Nothing here turns one on.',valueId:'cm-ai-meter',value:meter.text},
    {id:'ai-privacy',kind:'html',html:'<div class="cm-set-links"><a href="privacy.html#ai-features">What the AI features send, and what they never do</a></div>'}]}]});
/* The board's own door to it. */
actions['ai-settings']=()=>C.openSettings({tab:'ai-coach'});

/* ---------- Library & data: the budget, the copies, the history, and what erases ----------
   THE ACCOUNT'S BUDGET (Rob, 2026-10-18; docs/budgets.md) is set against what the decks plan to spend: each live deck at its
   own budget, or at its cost when that is more, and a deck with no budget at its cost. A deck never inherits this figure,
   and nothing is refused for either: both only inform. The figures are the model's (M.budgets). */
const cents=n=>'$'+Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const dollars=n=>n===null||n===undefined?'':'$'+Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
const amount=text=>{const raw=String(text??'').replace(/[$,\s]/g,'');return raw===''?null:Number(raw);};
const budgetLine=a=>a.budget===null?`Your decks plan ${cents(a.planned)} together`:`${cents(a.planned)} of ${cents(a.budget)} · ${cents(Math.abs(a.left))} ${a.over?'over':'left'}`;
actions['settings-budgets']=()=>{const a=M.budgets(C.state),n=v=>e(cents(v));
  C.modal('Budget per deck',`<p class="cm-set-note${a.over?' cm-over':''}">${e(budgetLine(a))}</p>`
    +(a.decks.length?`<div class="cm-set-card"><table class="cm-set-table"><thead><tr><th scope="col">Deck</th><th scope="col">Budget</th><th scope="col">Cost</th><th scope="col">Counts</th></tr></thead><tbody>${a.decks.map(x=>`<tr${x.over?' class="cm-over"':''}><th scope="row">${e(x.name)}</th><td>${x.budget===null?'—':n(x.budget)}</td><td${x.unpriced?` title="${x.unpriced} cop${x.unpriced===1?'y has':'ies have'} no price"`:''}>${x.unpriced?'≈ ':''}${n(x.cost)}</td><td>${n(x.counted)}</td></tr>`).join('')}</tbody></table></div>`:'<p>No decks yet.</p>')
    +'<p class="cm-set-note">A deck\'s budget is its own, in its Deck Definition, and does not inherit the account\'s. A deck counts at its budget, or at its cost when that is more.</p>');};
C.settingsTab({id:'library-data',icon:'▤',label:'Library & data',order:70,groups(){const a=M.budgets(C.state);return [
  {title:'Budget',rows:[
    {id:'budget',key:'account:accountBudget',kind:'field',title:'Account budget',help:'Only informs: nothing is refused for money. Prices are US dollars, from Scryfall\'s daily market prices.',attrs:'inputmode="decimal" autocomplete="off" placeholder="None"',get:()=>dollars(M.budgets(C.state).budget),same:(x,y)=>amount(x)===amount(y),
      check:v=>{const n=amount(v);if(n!==null&&!(Number.isFinite(n)&&n>0))throw Error('An account budget is a number of dollars above zero, or empty for none.');return n;},write:(values,v)=>{values.accountBudget=v;}},
    {id:'budgets',kind:'nav',title:'Per deck',help:'Each deck\'s budget against its cost',value:`${a.decks.length} deck${a.decks.length===1?'':'s'}${a.budget===null?` · ${cents(a.planned)} planned`:` · ${cents(Math.abs(a.left))} ${a.over?'over':'left'}`}`,action:'settings-budgets'}]},
  {title:'Backup and export',rows:[
    {id:'backup',kind:'buttons',title:'Backup file',help:'An extra copy of your library, in a file you keep. Restoring one replaces the library with the file\'s.',html:b('Save backup','backup')+b('Restore…','restore')},
    {id:'excel',kind:'buttons',title:'Excel export',help:'Your collection with prices, colors, types and what each card is for',html:b('Export','export-excel')+b('Email it…','share-export')}]},
  {title:'History',rows:[
    {id:'history',kind:'nav',title:'Every change',help:'What changed in your library, newest first',action:'history'},
    {id:'undo',kind:'buttons',title:'Last change',html:b('Undo last','undo')}]},
  {title:'Maintenance',rows:[
    {id:'reload',kind:'buttons',title:'Reload with newest files',help:'Fetches this release\'s files again. Your library stays.',html:b('Reload','app-refresh')},
    {id:'writeups',kind:'buttons',title:'Apply deck write-ups',help:'Descriptions and How to play for the Oct 21 decks',html:b('Preview…','apply-writeups')}]},
  {title:'Danger zone',rows:[
    {id:'reset-all',kind:'buttons',danger:true,title:'Reset All',help:'Library, settings and layout back to a new visitor\'s. Save a backup first.',html:b('Reset All…','reset-all',{},false,{cls:'cm-danger'})},
    {id:'clear',kind:'buttons',danger:true,title:'Clear all data',help:'Removes the library, decks, history and cached card data from this device',html:b('Clear…','clear',{},false,{cls:'cm-danger'})}]}];}});

/* ---------- About: this copy, its data, help and the legal pages ---------- */
C.settingsTab({id:'about',icon:'ⓘ',label:'About',order:80,drawn(){C.describeData();C.status?.();},groups(){const version=document.querySelector('meta[name="crankmagic-version"]')?.content||'';return [
  {title:'This copy',rows:[{id:'copy',kind:'html',html:`<div class="cm-set-row" data-row="copy"><div class="cm-set-text"><b class="cm-set-name">CrankMagic</b><small class="cm-version">${version?`Version ${e(version)}`:'A development copy: no release version'}</small><small id="cm-save-status"></small></div></div>`}]},
  {title:'Card data',rows:[{id:'card-data',kind:'html',html:'<div id="cm-data-dates" class="cm-set-dates"></div>'}]},
  {title:'Help',rows:[
    {id:'help',kind:'nav',title:'Help & glossary',help:'How each page works, and what the game\'s terms mean',action:'menu-help'},
    {id:'feedback',kind:'nav',title:'Send feedback',help:'Tell us what broke or what you want',action:'send-feedback'}]},
  {title:'Legal',rows:[{id:'legal',kind:'html',html:'<div class="cm-set-links"><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a><a href="THIRD-PARTY-NOTICES.md">Third-party notices</a><a href="LICENSE">License</a></div>'}]}];}});

/* APPLY DECK WRITE-UPS (DPG-5, DPG-6; Rob, 2026-10-23). A one-time action: each deck of the 10-21 backup gets its short
   description and How to play from data/deck-writeups-2026-10-23.json, in place of the text carried in from Excel. The
   preview names what matches and what doesn't before anything changes; Apply is one batch, so one Undo takes it back. */
const WRITEUPS='data/deck-writeups-2026-10-23.json',REFERENCE='data/deck-reference-2026-10-21.json';
actions['apply-writeups']=async()=>{
  const read=async url=>{const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error(`The deck write-ups could not be read (${r.status}). Try again when connected.`);return r.json();};
  const [writeups,hashes]=await Promise.all([read(WRITEUPS),read(REFERENCE)]);
  const noteHash=new Map();for(const d of C.state.decks)if(d.notes)noteHash.set(d.id,await C.E.hash(d.notes));
  const plan=M.writeupPlan(C.state,writeups,hashes,noteHash),list=(rows,f)=>`<ul class="cm-writeup-list">${rows.map(f).join('')}</ul>`;
  const body=`<div class="cm-full" id="cm-writeups-preview"><p><strong>${plan.matched.length}</strong> of ${Object.keys(writeups.decks||{}).length} write-ups match a deck${plan.todo.length<plan.matched.length?` · ${plan.matched.length-plan.todo.length} already applied`:''}.</p>`
    +(plan.todo.length?`<h3>Gets a description and How to play</h3>${list(plan.todo,m=>`<li data-writeup="${e(m.id)}">${e(m.name)}${m.clearNotes?' <span class="cm-muted">· Excel notes cleared</span>':''}</li>`)}`:'')
    +(plan.matched.some(m=>m.keptNotes)?`<h3>Your notes stay</h3>${list(plan.matched.filter(m=>m.keptNotes),m=>`<li data-kept="${e(m.id)}">${e(m.name)}</li>`)}`:'')
    +(plan.unmatched.length?`<h3>No deck found</h3>${list(plan.unmatched,m=>`<li data-unmatched="${e(m.id)}">${e(m.name)} <span class="cm-muted">· ${e(m.why)}</span></li>`)}`:'')+`</div>`;
  if(!plan.command)return C.modal('Apply deck write-ups',body+`<div class="cm-form-footer">${b('Close','close',{},true)}</div>`);
  C.form('Apply deck write-ups',body,async()=>{await commit(plan.command);},`Apply to ${plan.todo.length} deck${plan.todo.length===1?'':'s'}`);
};
});
