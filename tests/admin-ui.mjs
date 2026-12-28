/* Settings › Admin (ROB-724; crankmagic-admin.js) reads only verified server state and never invents write controls. The window around it: tests/settings-window.mjs. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../crankmagic-admin.js',import.meta.url),'utf8');
let checks=0;const ok=(value,message)=>{checks++;assert.ok(value,message);};
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
function setup({enabled=true,admin=false,group=admin?'owner':'general',inviteAdmin=false,canInvite=false,responses={}}={}){
  const requests=[],slots=[],boxes=[],notices=[];let tab=null;
  const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const menu={querySelector:s=>s==='[data-admin-menu]'?slots.at(-1)||null:null,append:x=>slots.push(x),addEventListener:()=>{}};
  const document={querySelector:()=>({content:enabled?'on':'off'}),getElementById:()=>menu,createElement:()=>({dataset:{},innerHTML:''})};
  const context={CrankFeatures:[],document,URLSearchParams,Date,location:{host:'crankmagic.test'},localStorage:{getItem:()=>null,setItem:()=>{}},
    fetch:async(path,options)=>{requests.push({path,options});const answer=responses[path]??(path==='/api/me'?{admin,group}:{readOnly:true,features:[],invitations:{total:0,admitted:0}});return Response.json(typeof answer==='function'?await answer():answer);}};
  vm.runInNewContext(source,context);
  const C={esc:e,button:(label,action,data={})=>`<button data-action="${action}"${Object.entries(data).map(([k,v])=>` data-${k}="${e(v)}"`).join('')}>${e(label)}</button>`,actions:{},
    settingsTab:t=>{tab=t;},settingsRow:r=>`<div>${e(r.title)} ${e(r.value)}</div>`,redrawSettings:()=>{},settingsTabsChanged:()=>{},openSettings:()=>{},notice:text=>notices.push(text),
    sharingReady:Promise.resolve(),inviteAdmin:()=>inviteAdmin,canInvite:()=>canInvite,
    /* a pane replaces the one before it, whose host is then out of the page */
    modal:title=>{for(const b of boxes)b.host.isConnected=false;const box={title,host:{isConnected:true,innerHTML:''},querySelector:()=>box.host};boxes.push(box);return box;}};
  context.CrankFeatures[0](C);
  return {C,requests,slots,boxes,notices,tab:()=>tab,leave:()=>{for(const b of boxes)b.host.isConnected=false;},pane:async(key,data)=>{await C.openAdminPane(key,data);return boxes.at(-1)?.host.innerHTML||'';}};
}
const onlyMe=x=>x.requests.every(r=>r.path==='/api/me');
{
  const x=setup({enabled:false});await x.C.adminReady;const html=await x.pane('people');
  ok(x.requests.length===0,'a copy with accounts disabled makes no account or admin request');
  ok(!x.tab().show()&&html==='','and has no Admin tab and no pane');
}
for(const [who,given] of [['a player',{}],['an Insider',{group:'insider'}],['a read administrator who is not the owner',{admin:true,group:'insider'}],['the invitation administrator who is not the owner',{inviteAdmin:true}],['an owner the server does not call an administrator',{group:'owner'}]]){
  const x=setup(given);await x.C.adminReady;
  for(const key of ['people','spend','features','health'])await x.pane(key);
  x.tab().drawn();await tick();
  ok(onlyMe(x),`${who} never requests admin data, from the tab, a pane or a row`);
  ok(!x.tab().show()&&x.boxes.length===0,`${who} gets no Admin tab and no pane`);
  ok(x.C.adminMenu()===''&&x.slots.length===0,`${who} gets no Admin row`);
  x.tab().refused();ok(x.notices[0]==='This account cannot open Admin.',`${who} is told so when an address asks for it`);
}
{
  const x=setup({admin:true,responses:{'/api/admin/features':{features:[{key:'SHARING',value:'off',defaultValue:'off',source:'Code default'}]}}});await x.C.adminReady;
  ok(x.C.adminMenu().includes('#admin')&&x.tab().show(),'the verified owner gets an Admin row and the tab');
  ok(onlyMe(x),'and nothing is asked of an Admin route until the tab is opened');
  let html=await x.pane('features');
  ok(html.includes('SHARING')&&html.includes('Code default'),'feature current value, code default and source are visible');
  ok(!/type="checkbox"|<select|Reset/.test(html),'read-only features have no pretend edit or reset controls');
  ok(x.requests.every(r=>!r.options.method||r.options.method==='GET'),'the Admin UI makes no mutation request');
  ok(x.requests.every(r=>r.options.credentials==='same-origin'&&r.options.redirect==='manual'&&r.options.cache==='no-store'),'requests preserve authenticated private no-cache behavior');
  ok((await x.pane('people')).includes('No invitations yet.'),'an empty invite list has an honest empty state');
  ok((await x.pane('health')).includes('Release details unavailable.'),'missing release metadata is not invented');
  ok(x.requests.every(r=>r.path!=='/api/social/admin'),'an owner who is not the invitation administrator asks nothing of that route');
}
{
  const x=setup({admin:true,canInvite:true,responses:{'/api/admin/invites':{invites:[{email:'<person>',name:'<script>',createdAt:'2026-10-26T12:00:00Z',status:'admitted',deliveryStatus:'failed'}],next:{before:'2026-10-25',after:'cursor'}}}});await x.C.adminReady;const html=await x.pane('people');
  ok(!html.includes('<script>')&&html.includes('&lt;script&gt;'),'invitation names are escaped');
  ok(html.includes('Admitted')&&html.includes('Failed'),'admission and delivery states stay separate');
  ok(html.includes('Older invitations')&&html.includes('data-after="cursor"'),'the server pagination cursor is preserved');
  x.C.actions['admin-pane']({dataset:{pane:'people',before:'2026-10-25',after:'cursor'}});await tick();
  ok(x.requests.some(r=>r.path==='/api/admin/invites?before=2026-10-25&after=cursor'),'and the next page is asked for with it');
  ok(html.includes('Invite to CrankMagic')&&!html.includes('Resend')&&!html.includes('Revoke'),'the invitation form is offered, and no unsupported invitation mutation');
}
{
  let resolveIdentity;
  const x=setup({responses:{'/api/me':()=>new Promise(resolve=>{resolveIdentity=resolve;})}});await tick();
  await x.pane('features');x.tab().drawn();await tick();
  ok(!x.tab().show()&&onlyMe(x),'before the account has answered there is no tab, no pane and no privileged request');
  resolveIdentity({admin:true,group:'owner'});await x.C.adminReady;ok(x.tab().show(),'and the tab is there once it has');
}
{
  const oldTZ=process.env.TZ;process.env.TZ='America/New_York';
  try{const x=setup({admin:true,responses:{'/api/admin/health':{release:{commit:'abc',profile:'cloud-staging',date:'2026-10-26'}}}});await x.C.adminReady;const html=await x.pane('health');
    ok(html.includes('Oct 26, 2026')&&!html.includes('Oct 25'),'a date-only release stays on its calendar date in the US timezone');
  }finally{if(oldTZ===undefined)delete process.env.TZ;else process.env.TZ=oldTZ;}
}
{
  const pending=[];
  const x=setup({admin:true,responses:{'/api/admin/features':()=>new Promise(resolve=>pending.push(resolve))}});await x.C.adminReady;
  const older=x.pane('features');while(pending.length<1)await tick();
  const newer=x.pane('features');while(pending.length<2)await tick();
  pending[1]({features:[{key:'NEW_VALUE',value:'on',defaultValue:'off',source:'Worker configuration'}]});await newer;
  pending[0]({features:[{key:'OLD_VALUE',value:'off',defaultValue:'off',source:'Code default'}]});await older;
  const shown=x.boxes.at(-1).host.innerHTML;ok(shown.includes('NEW_VALUE')&&!shown.includes('OLD_VALUE'),'opening the same pane again rejects an older response resolved last');
  const left=x.pane('features');while(pending.length<3)await tick();x.leave();const before=x.boxes.at(-1).host.innerHTML;pending[2]({features:[]});await left;
  ok(x.boxes.at(-1).host.innerHTML===before,'a response that arrives after the pane was left draws nothing');
}
{
  let down=true;
  const x=setup({responses:{'/api/me':()=>{if(down)throw Error('Connection unavailable.');return {admin:true,group:'owner'};}}});await x.C.adminReady;
  ok(!x.tab().show()&&onlyMe(x),'a failed identity read shows no tab and never requests privileged data');
  x.tab().refused();ok(x.notices[0].includes('Connection unavailable.'),'and says the connection failed rather than a false permission diagnosis');
  down=false;ok(await x.tab().ready()===true&&x.tab().show(),'asking for Admin again asks who you are again');
}
{
  let down=true;const x=setup({admin:true,responses:{'/api/admin/features':()=>{if(down)throw Error('Connection unavailable.');return {features:[]};}}});await x.C.adminReady;
  const html=await x.pane('features');ok(html.includes('Connection unavailable.')&&html.includes('Retry')&&html.includes('data-pane="features"'),'a pane that could not be read says so, with Retry');
  down=false;ok(!(await x.pane('features')).includes('Retry'),'and Retry reads it');
}
console.log(`admin-ui: ${checks} checks passed; verified owner, read-only panes, privacy and setup states.`);
