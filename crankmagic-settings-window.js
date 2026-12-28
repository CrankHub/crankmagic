/* THE SETTINGS WINDOW (ROB-724; Rob, 2026-12-27: "I want one universal settings menu"). One window, opened over whatever
 * is on the screen, with its sections down the left. This file is the component: the tab registry, the rows, the one
 * save rule, the pane that drills in, and the phone's sheet. What each tab holds is declared by the module that owns it
 * (crankmagic-settings.js, crankmagic-settings-play.js), as data, so a setting has one home and one definition and
 * tests/settings-window.mjs can walk the registry and fail on a second one. The design, approved, is
 * docs/design/2026-12-27-unified-settings/.
 *
 * A TAB is {id, icon, label, order, show?, ready?, refused?, locked?, foot?, groups()}; foot() is what its tab adds at the foot's left; ready() is waited for when an address asks for the tab, and
 * refused() is told when it is not this person's; a group is {title, rows, note?, lead?, columns?} (columns: the rows are choices from one set, drawn as a table under those headings); a ROW is one of
 *   switch | slider | seg | cards | select | field   a setting: get() reads what is kept, preview(v) shows a choice before it
 *                                             is kept, check(v) refuses or cleans it, and one of write(values, v, prefs)
 *                                             (the account's preferences, saved together) or keep(v) (this device) keeps it
 *   buttons | nav | value | html               things that act now, or only say; they are never part of Save.
 *                                             A nav with a pane, {title, groups()}, drills into rows of its own.
 * `key` names where a setting is kept, so the registry can prove that no two rows keep the same thing.
 *
 * ONE SAVE RULE (decision D2): the foot says Close until something changes, then "2 changes not saved · Cancel · Save",
 * and the changed tab wears a dot. Leaving any other way (the corner, Escape) is Cancel: what was shown goes back.
 *
 * NOTHING OPENS OVER IT (decision D1). A window asked for from inside this one -- Edit profile, History, a confirmation --
 * is drawn in the pane instead, under "‹ Tab › Here", and closing it returns to the tab with the choices not yet saved
 * still there. The app's modal() asks C.settingsPane for that, so no caller needs to know. */
(()=>{
/* THE ADDRESSES (decision D1): #settings and #settings?tab=library-data open the window over the page that is there, and
 * the address goes back to that page's, so a refresh, a Back and every reader of the route see the page and not the window.
 * This listens from the moment the file loads, not when the features start: a window's listeners run in the order they were
 * added, whatever their phase, and the app's own router (crankmagic-app.js, which loads later) must not see this address. */
const {asked,opens}=(()=>{
const ADDRESS=/^#(settings|admin)(?:\?(.*))?$/;let open=null;
/* #admin and #admin?section=people, the retired Admin page's own, are Settings › Admin and its panes. */
const asked=()=>{const m=ADDRESS.exec(location.hash);if(!m)return null;const q=new URLSearchParams(m[2]||''),at=q.get('section');return m[1]==='admin'?{tab:'admin',pane:at?'admin-'+at:null}:{tab:q.get('tab')};};
addEventListener('hashchange',event=>{const want=asked();if(!want||!open)return;event.stopImmediatePropagation();
  const before=new URL(event.oldURL).hash;history.replaceState(history.state,'',ADDRESS.test(before)||!before?'#decks':before);
  open(want);});
return {asked,opens:fn=>{open=fn;}};
})();
(globalThis.CrankFeatures ||= []).push(function(C){
const {esc:e,button:b,actions}=C,TABS=[];
let win=null;   /* {dialog, tab, drafts, rows, pane, nested, from, home, chip} while the window is open, else null */

/* ---------- the registry ---------- */
C.settingsTab=def=>{const at=TABS.findIndex(t=>t.id===def.id);if(at>=0)TABS.splice(at,1);TABS.push(def);TABS.sort((x,y)=>x.order-y.order);};
const shown=()=>TABS.filter(t=>!t.show||t.show());
const SETS=new Set(['switch','slider','seg','cards','select','field']);
const rowsOf=t=>t.groups().filter(Boolean).flatMap(g=>g.rows).filter(Boolean).flatMap(r=>r.pane?[r,...rowsOf(r.pane)]:[r]);
/** Every tab this person sees, with its rows: what the suites walk. */
C.settingsRegistry=()=>shown().map(t=>({id:t.id,label:t.label,rows:rowsOf(t).map(({id,key,title,kind})=>({id,key:key||null,title:title||'',kind}))}));
/* Listed once per drawing: a dragged slider asks many times a second, and a tab's rows may count a whole library. */
const list=()=>shown().flatMap(t=>rowsOf(t).filter(r=>SETS.has(r.kind)).map(r=>({...r,tab:t.id})));
const settings=()=>win?(win.rows||=list()):list();
/** What a setting stands at now: the choice not yet saved, or what is kept. */
C.settingValue=id=>{const r=settings().find(x=>x.id===id);return win?.drafts.has(id)?win.drafts.get(id):r?.get();};

/* ---------- the rows ---------- */
const scope=r=>r.device?'<span class="cm-set-scope">This device</span>':'';
const rowText=r=>`<div class="cm-set-text">${SETS.has(r.kind)&&!['seg','cards'].includes(r.kind)?`<label class="cm-set-name" for="cm-set-${r.id}">${e(r.title)}</label>`:`<b class="cm-set-name" id="cm-set-${r.id}-name">${e(r.title)}</b>`}${scope(r)}${r.help?`<small id="cm-set-${r.id}-help">${e(r.help)}</small>`:''}</div>`;
/* Two values that say the same thing: "$1,200" and "1200" are one budget. */
const same=(r,x,y)=>r.same?r.same(x,y):x===y;
const said=(r,v)=>r.say?r.say(v):v+'%';
const helped=r=>r.help?` aria-describedby="cm-set-${r.id}-help"`:'';
const CONTROL={
  switch:(r,v)=>`<button type="button" role="switch" class="cm-set-switch" id="cm-set-${r.id}" data-set="${r.id}" aria-checked="${!!v}"${helped(r)}><i></i></button>`,
  slider:(r,v)=>`<span class="cm-set-slider"><input type="range" id="cm-set-${r.id}" data-set="${r.id}" min="${r.min()}" max="${r.max()}" step="${r.step||1}" value="${v}" aria-valuetext="${e(said(r,v))}"${helped(r)}><output>${e(said(r,v))}</output></span>${r.extra?.()||''}`,
  seg:(r,v)=>`<span class="cm-set-seg" role="group" aria-labelledby="cm-set-${r.id}-name">${r.options.map(([k,t])=>`<button type="button" id="cm-set-${r.id}-${k}" data-set="${r.id}" data-value="${e(k)}" aria-pressed="${k===v}"><span>${e(t)}</span></button>`).join('')}</span>`,
  select:(r,v)=>`<select class="cm-set-select" id="cm-set-${r.id}" data-set="${r.id}"${helped(r)}>${r.options().map(([k,t,off])=>`<option value="${e(k)}"${k===v?' selected':''}${off?' disabled':''}>${e(t)}</option>`).join('')}</select>`,
  field:(r,v)=>`<input class="cm-set-field" id="cm-set-${r.id}" data-set="${r.id}" value="${e(v)}" ${r.attrs||''}${helped(r)}>`,
  buttons:r=>r.html,value:r=>`<span class="cm-set-value"${r.valueId?` id="${r.valueId}"`:''}>${e(r.value)}</span>`};
function rowHTML(r){
  if(r.kind==='html')return r.html;
  if(r.kind==='nav')return `<button type="button" class="cm-set-row cm-set-nav" id="cm-set-${r.id}" data-action="${e(r.pane?'settings-drill':r.action)}"${Object.entries(r.data||{}).map(([k,v])=>` data-${k}="${e(v)}"`).join('')}><span class="cm-set-text"><b class="cm-set-name">${e(r.title)}</b>${r.help?`<small>${e(r.help)}</small>`:''}</span><span class="cm-set-ctl">${r.value?`<span class="cm-set-value">${e(r.value)}</span>`:''}<span class="cm-set-go" aria-hidden="true">›</span></span></button>`;
  const v=SETS.has(r.kind)?C.settingValue(r.id):null;
  if(r.kind==='cards')return `<div class="cm-set-cards" role="group" aria-label="${e(r.title)}" data-row="${r.id}">${r.draw(v)}</div>`;
  return `<div class="cm-set-row is-${r.kind}${r.danger?' is-danger':''}" data-row="${r.id}">${rowText(r)}<div class="cm-set-ctl">${CONTROL[r.kind](r,v)}</div></div>`;
}
const group=g=>`<section class="cm-set-group"${g.title?` aria-label="${e(g.title)}"`:''}>${g.lead?`<p class="cm-set-lead"><span aria-hidden="true">🔒</span>${e(g.lead)}</p>`:''}${g.title?`<h3>${e(g.title)}</h3>`:''}<div class="cm-set-card${g.columns?' is-columns':''}"${g.id?` id="${g.id}"`:''}>${g.columns?`<div class="cm-set-heads" aria-hidden="true">${g.columns.map(x=>`<span>${e(x)}</span>`).join('')}</div>`:''}${g.rows.filter(Boolean).map(rowHTML).join('')}</div>${g.note?`<p class="cm-set-note">${e(g.note)}</p>`:''}</section>`;
/* For a module that fills a card of its own when an answer comes (crankmagic-account.js, crankmagic-sharing.js). */
C.settingsRow=rowHTML;

/* ---------- what is not saved yet ---------- */
/* A choice put back to what is kept is no change; one saved from elsewhere meanwhile is none either. */
function changed(){if(!win)return [];const all=settings(),out=[];for(const id of [...win.drafts.keys()]){const r=all.find(x=>x.id===id);if(!r||same(r,r.get(),win.drafts.get(id)))win.drafts.delete(id);else out.push(r);}return out;}
function drawFoot(){
  if(!win)return;const rows=changed(),n=rows.length,foot=win.dialog.querySelector('.cm-set-foot');if(!foot)return;
  const had=foot.contains(document.activeElement)?document.activeElement.dataset.action:null;
  foot.innerHTML=`${shown().find(t=>t.id===win.tab)?.foot?.()||''}<p class="cm-set-error" role="alert" hidden></p><span class="cm-set-changed" role="status">${n?`${n} change${n===1?'':'s'} not saved`:''}</span>${n?b('Cancel','settings-cancel')+b('Save','settings-save',{},true):b('Close','settings-cancel')}`;
  if(had)(foot.querySelector(`[data-action="${had}"]`)||foot.querySelector('button')).focus({preventScroll:true});
  for(const tab of win.dialog.querySelectorAll('.cm-tabbed-nav>[role=tab]')){const on=rows.some(r=>r.tab===tab.dataset.tab),dot=tab.querySelector('.cm-set-dot');
    if(on&&!dot)tab.insertAdjacentHTML('beforeend','<span class="cm-set-dot" title="Not saved yet"><span class="cm-sr-only">, not saved yet</span></span>');else if(!on)dot?.remove();}
}
function choose(id,v,live=false){
  const r=settings().find(x=>x.id===id);if(!win||!r)return;
  if(same(r,v,r.get()))win.drafts.delete(id);else win.drafts.set(id,v);
  r.preview?.(v);
  /* A press may change another row's look (the skins wear the mode), so the tab is drawn again; a slider being dragged
     or a field being typed in is not taken out from under the hand. */
  if(!live)redraw();
  drawFoot();
}
/** Let go of the choices not saved yet that `which` names: they show as they are kept. */
C.dropSettings=which=>{if(!win)return;for(const r of changed())if(which(r)){win.drafts.delete(r.id);r.preview?.(r.get());}};
const complain=text=>{const el=win?.dialog.querySelector('.cm-set-error');if(el){el.textContent=text;el.hidden=!text;}};
async function save(){
  const rows=changed(),values={},prefs=C.state.preferences||{},device=[];
  for(const r of rows){let v=win.drafts.get(r.id);
    try{if(r.check)v=r.check(v);}catch(error){showTab(r.tab);complain(error.message);document.getElementById('cm-set-'+r.id)?.focus();return;}
    if(r.write)r.write(values,v,prefs);if(r.keep)device.push(()=>r.keep(v));}
  /* A live table is not drawn again from nothing for a preference: each row shows itself there (preview, keep). */
  try{if(Object.keys(values).length)await C.commit({type:'preferences',values},{renderView:!['table','game'].includes(C.route().view)});}catch(error){if(!win)throw error;complain(error.message);return;}
  for(const keep of device)keep();
  if(!win)return;
  win.drafts.clear();for(const r of rows)r.preview?.(r.get());win.dialog.close();leave();
  C.notice('Settings saved.');
}

/* ---------- the window ---------- */
const panel=()=>win?.dialog.querySelector(`[data-tab-panel="${win.tab}"]`);
const phone=at=>{win.dialog.dataset.phone=at;};
function drawTab(){
  const host=panel(),t=shown().find(x=>x.id===win.tab);if(!host||!t)return;win.pane=null;win.nested=null;win.rows=null;C.setModalBack(null);
  C.keepFocus(host,()=>{host.innerHTML=`<div class="cm-set-crumb cm-set-crumb-phone"><button type="button" data-action="settings-list" aria-label="Back to Settings">‹ Settings</button><span aria-hidden="true">›</span><b>${e(t.label)}</b></div>`+t.groups().filter(Boolean).map(group).join('');});
  t.drawn?.(host);
}
/* What is in the pane now, drawn again: the tab, or the rows it drilled into. A window drawn in the pane by its own module
   is that module's to draw. */
const redraw=()=>{if(win.nested)drawNested();else if(!win.pane)drawTab();};
function drawNested(){win.rows=null;const box=win.nested.box;C.keepFocus(box,()=>{box.innerHTML=win.nested.row.pane.groups().filter(Boolean).map(group).join('');});}
function drill(id){const row=rowsOf(shown().find(t=>t.id===win.tab)).find(r=>r.id===id&&r.pane);if(!row)return;
  C.modal(row.pane.title||row.title,'<div class="cm-set-nested"></div>');win.nested={row,box:win.pane.querySelector('.cm-set-nested')};drawNested();}
/* Which sections there are can change while the window is open: who you are is answered after the page is drawn. */
const tabsHTML=at=>C.tabbed({id:'settings',label:'Settings sections',active:at,tabs:shown().map(t=>({id:t.id,icon:t.icon,label:t.label,html:''}))});
function drawLocks(){for(const t of shown().filter(x=>x.locked)){const el=win.dialog.querySelector(`.cm-tabbed-nav>[data-tab="${t.id}"]`);
  if(el&&!el.querySelector('.cm-menu-lock')){el.classList.add('is-locked');el.insertAdjacentHTML('beforeend','<span class="cm-menu-lock" title="Only you see this" aria-hidden="true">🔒</span>');}}}
C.settingsTabsChanged=()=>{
  if(!win)return;const nav=win.dialog.querySelector('.cm-tabbed-nav'),panels=win.dialog.querySelector('.cm-tabbed-panels'),want=shown().map(t=>t.id);
  if(want.join()===[...nav.children].map(t=>t.dataset.tab).join()||!want.includes(win.tab))return;
  const next=document.createElement('div');next.innerHTML=tabsHTML(win.tab);
  C.keepFocus(nav,()=>nav.replaceChildren(...next.querySelector('.cm-tabbed-nav').children));
  for(const p of [...panels.children])if(!want.includes(p.dataset.tabPanel))p.remove();
  for(const p of [...next.querySelector('.cm-tabbed-panels').children])if(!panels.querySelector(`[data-tab-panel="${p.dataset.tabPanel}"]`))panels.append(p);
  win.rows=null;drawLocks();drawFoot();
};
/* A row's own pane, whoever draws it: what pressing the row does. */
const enter=id=>{const row=[...(panel()?.querySelectorAll('.cm-set-nav')||[])].find(x=>x.id==='cm-set-'+id);if(row){row.focus({preventScroll:true});row.click();}};
function showTab(id,{phoneAt='pane'}={}){
  const moved=win.tab!==id;
  /* What was drilled into in the section being left goes with it: left hidden, its fields and ids would still be there. */
  if(moved)panel()?.replaceChildren();
  win.tab=id;phone(phoneAt);
  const tab=win.dialog.querySelector(`.cm-tabbed-nav>[data-tab="${CSS.escape(id)}"]`);
  if(tab&&tab.getAttribute('aria-selected')!=='true'){win.quiet=true;C.chooseTab(tab);win.quiet=false;}
  const inNav=!!document.activeElement?.closest?.('.cm-tabbed-nav');
  drawTab();drawFoot();if(moved||phoneAt==='list')win.dialog.querySelector('.cm-tabbed-panels').scrollTop=0;
  /* On a phone the list the press was in has gone, so the focus follows to the way back. */
  if(inNav&&tab&&!tab.getClientRects().length)panel().querySelector('.cm-set-crumb button')?.focus({preventScroll:true});
}
/** Open Settings: on a tab if one is named, and inside one of its rows' panes if one is. Already open, it goes there. */
C.openSettings=({tab=null,pane=null}={})=>{
  const tabs=shown(),want=tabs.some(t=>t.id===tab)?tab:null;
  if(win){showTab(want||win.tab,{phoneAt:want?'pane':'list'});if(want&&pane)enter(pane);return win.dialog;}
  /* The account menu that asked for this window is closed by now, so the focus goes back to the chip that opened it. */
  const menu=document.getElementById('cm-user-menu'),chip=menu?.contains(document.activeElement)?C.accountMenuChip?.():null;
  const opener=C.focusKey(document.activeElement);
  const last=C.tabbedActive('settings'),at=want||(tabs.some(t=>t.id===last)?last:tabs[0].id);
  const dialog=C.modal('Settings',tabsHTML(at)+'<div class="cm-set-foot"></div>');
  dialog.classList.add('cm-tabbed-dialog','cm-set-dialog');
  const corner=dialog.querySelector('.cm-dialog-close');corner.dataset.action='settings-cancel';corner.setAttribute('aria-label','Close Settings');
  /* A message raised while the window is open is said on top of it, where it can be read and its Undo pressed. */
  const toast=document.getElementById('cm-notice'),home=toast?.parentElement||null;if(toast)dialog.append(toast);
  win={dialog,tab:at,drafts:new Map(),rows:null,pane:null,nested:null,from:null,home,chip,opener};
  drawLocks();showTab(at,{phoneAt:want?'pane':'list'});if(want&&pane)enter(pane);
  return dialog;
};
C.settingsOpen=()=>!!win;
/* Gone, however it went: the shown-but-not-saved goes back, and the message bar returns to the page. The app's modal()
   calls this before another window takes the dialog, since a dialog says it closed only afterwards. */
function leave(){
  if(!win)return;unpeek();const was=win,rows=changed();win=null;C.setModalBack(null);
  for(const r of rows)r.preview?.(r.get());
  for(const id of ['cm-notice','cm-undo-notice']){const el=document.getElementById(id);if(el&&was.home&&was.dialog.contains(el))was.home.append(el);}
  if(was.dialog.open)return;
  if(was.chip?.isConnected)was.chip.focus({preventScroll:true});
  /* A page drawn again while the window was open (a table, at every move) has a new button where the one that opened it was. */
  else if([null,document.body].includes(document.activeElement)||was.dialog.contains(document.activeElement))C.focusFind(was.opener)?.focus({preventScroll:true});
}
C.leaveSettings=leave;
document.getElementById('cm-dialog')?.addEventListener('close',event=>{if(win&&!event.target.open)leave();});
/* Escape is Cancel, at once: what was shown goes back with the window, not a moment after it. In a pane it goes back one level (crankmagic-app.js). */
document.getElementById('cm-dialog')?.addEventListener('cancel',event=>{if(win&&!win.pane&&!event.defaultPrevented&&event.target===win.dialog){event.preventDefault();actions['settings-cancel']();}});

/* THE PANE THAT DRILLS IN. What modal() was asked to draw, drawn in the tab under its name and the way back. The box it
   returns stands in for the dialog the caller expected: close() goes back to the tab, open says whether it is still shown. */
C.settingsPane=(title,body)=>{
  if(!win||!win.dialog.open)return null;
  const host=panel(),t=TABS.find(x=>x.id===win.tab);if(!host||!t)return null;
  if(!win.pane)win.from=C.focusKey(document.activeElement);
  phone('pane');
  const box=document.createElement('div');box.className='cm-set-pane';
  box.innerHTML=`<div class="cm-set-crumb"><button type="button" data-action="close" aria-label="Back to ${e(t.label)}">‹ ${e(t.label)}</button><span aria-hidden="true">›</span><h3 id="cm-set-pane-title">${e(title)}</h3></div>${body}`;
  box.setAttribute('role','group');box.setAttribute('aria-labelledby','cm-set-pane-title');
  const back=()=>{if(!win||!box.isConnected)return;const from=win.from;drawTab();drawFoot();win.dialog.querySelector('.cm-tabbed-panels').scrollTop=0;const el=C.focusFind(from);if(el&&win.dialog.contains(el))el.focus({preventScroll:false});};
  Object.defineProperties(box,{open:{get:()=>box.isConnected&&!!win?.dialog.open},close:{value:back}});
  win.pane=box;win.nested=null;host.replaceChildren(box);win.dialog.querySelector('.cm-tabbed-panels').scrollTop=0;
  box.querySelector('.cm-set-crumb button').focus({preventScroll:true});
  return box;
};

/* OUT OF THE WAY FOR A MOMENT, to show something on the page behind it (Callouts' Try). The next press or key brings it back
   and does nothing else, since what it would land on cannot be seen. */
let peek=0;
const unpeek=event=>{if(!peek)return;clearTimeout(peek);peek=0;document.getElementById('cm-dialog').classList.remove('is-peeking');if(event){event.preventDefault();event.stopImmediatePropagation();}};
C.settingsPeek=ms=>{if(!win)return;clearTimeout(peek);win.dialog.classList.add('is-peeking');peek=setTimeout(()=>unpeek(),ms);};
/* A press is a pointerdown and the click after it: the first brings the window back, so the second is stopped too, or it would land on
   the button now under the pointer. */
let swallow=false;
addEventListener('pointerdown',event=>{swallow=!!peek;unpeek(event);},true);
addEventListener('click',event=>{if(swallow){swallow=false;event.preventDefault();event.stopImmediatePropagation();}else unpeek(event);},true);
addEventListener('keydown',event=>{swallow=false;unpeek(event);},true);

/* ---------- what the hand does ---------- */
document.addEventListener('cm-tab',event=>{if(win&&!win.quiet&&event.detail.id==='settings'&&win.dialog.contains(event.target))showTab(event.detail.tab);});
document.addEventListener('click',event=>{
  if(!win||!win.dialog.contains(event.target))return;
  const el=event.target.closest('button[data-set]');
  if(el)choose(el.dataset.set,el.getAttribute('role')==='switch'?el.getAttribute('aria-checked')!=='true':el.dataset.value);
});
const typed=el=>el.type==='range'?Number(el.value):el.value;
document.addEventListener('input',event=>{
  const el=event.target;if(!win||!el.dataset?.set||!win.dialog.contains(el)||el.tagName==='SELECT')return;
  if(el.type==='range'){const text=said(settings().find(r=>r.id===el.dataset.set),Number(el.value));el.setAttribute('aria-valuetext',text);const out=el.parentElement.querySelector('output');if(out)out.textContent=text;}
  choose(el.dataset.set,typed(el),true);
});
document.addEventListener('change',event=>{const el=event.target;if(win&&el.dataset?.set&&el.tagName==='SELECT'&&win.dialog.contains(el))choose(el.dataset.set,el.value);});
document.addEventListener('keydown',event=>{if(win&&event.key==='Enter'&&event.target.matches?.('.cm-set-field')&&win.dialog.contains(event.target)){event.preventDefault();if(changed().length)save();}});
/* The page was drawn again under the window (a sync, an undo, another tab): the figures here are read again too, unless
   the reader is inside a pane or has a slider or a field in hand. */
function refresh(){if(!win)return;win.rows=null;if(win.pane)return;const a=document.activeElement;if(a?.matches?.('input,select,textarea')&&panel()?.contains(a))return;drawTab();drawFoot();}
document.addEventListener('cm-rendered',refresh);
/** A module whose own answer a tab shows (the account's sync, the profile) says it changed. */
C.redrawSettings=tab=>{if(win?.tab===tab)refresh();};
actions['open-settings']=el=>{C.openSettings({tab:el?.dataset?.tab||null});};
actions['settings-drill']=el=>drill(el.id.replace(/^cm-set-/,''));
actions['settings-cancel']=()=>{if(win)win.dialog.close();leave();};
actions['settings-save']=save;
actions['settings-list']=()=>{if(!win)return;phone('list');win.dialog.querySelector('.cm-tabbed-nav>[aria-selected=true]')?.focus({preventScroll:true});};

/* Gone to another page (Back, a link in a pane): the window goes too, as Cancel, so it never covers a page it was not opened over. */
addEventListener('hashchange',()=>{if(win)actions['settings-cancel']();});
/* A cold load on one of Settings' addresses: the page under it is Decks, and the window opens once that is drawn. */
const openAsked=async want=>{const t=TABS.find(x=>x.id===want.tab);if(t?.ready){const at=location.hash;await t.ready();if(location.hash!==at)return;   /* gone to another page while it was asked */
  if(!shown().includes(t)){C.openSettings();t.refused?.();return;}}C.openSettings(want);};
opens(openAsked);
{const want=asked();if(want){history.replaceState(history.state,'','#decks');document.addEventListener('cm-rendered',()=>openAsked(want),{once:true});}}
});
})();
