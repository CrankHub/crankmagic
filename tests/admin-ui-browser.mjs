/* Settings › Admin in Chromium (ROB-724): the real entry point, #admin and #admin?section=, private panes and phone fit. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {openBrowser,ROOT} from './uat/browser-runner.mjs';
let checks=0;const ok=(value,message)=>{checks++;assert.ok(value,message);};
const {browser,base,stub,close}=await openBrowser({name:'admin-ui-browser',flag:'GEOMETRY_REQUIRED'});
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('<head>','<head><meta name="crankmagic-accounts" content="on">');
const shots=process.env.UAT_SHOTS;
async function session(admin){const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'}),page=await context.newPage();if(stub)await stub(page);const privileged=[];
  await page.route('**/index.html*',r=>r.fulfill({contentType:'text/html',body:html}));
  await page.route('**/api/me',r=>r.fulfill({json:{email:'owner@example.test',head:null,admin,group:admin?'owner':'general'}}));
  await page.route('**/api/library',r=>r.fulfill({json:{head:null}}));
  await page.route('**/api/social/me',r=>r.fulfill({json:{name:'Owner',email:'owner@example.test',canInvite:false}}));
  await page.route('**/api/admin**',r=>{privileged.push(r.request().url());const p=new URL(r.request().url()).pathname;
    const value=p.endsWith('/features')?{readOnly:true,features:[{key:'SHARING',value:'off',defaultValue:'off',source:'Code default'}]}:p.endsWith('/invites')?{readOnly:true,invites:[{name:'Test player',email:'player@example.test',createdAt:'2026-10-26T12:00:00Z',status:'admitted',deliveryStatus:'failed'}],next:null}:p.endsWith('/spend')?{readOnly:true,since:'2026-10-25T12:00:00Z',until:'2026-10-26T12:00:00Z',calls:4,spentCents:125,capCents:500}:p.endsWith('/health')?{readOnly:true,release:{commit:'test-source',profile:'cloud-staging',date:'2026-10-26'}}:{readOnly:true,features:[],invitationsEnabled:false};return r.fulfill({status:admin?200:403,json:admin?value:{error:'Administrator access required.'}});});
  return {context,page,privileged};}
try{
  /* One /api/me a page load (ROB-677): the account's read is shared, and the administrator's Admin row still comes from it. */
  {const y=await session(true);let asked=0;y.page.on('request',r=>{if(new URL(r.url()).pathname==='/api/me')asked++;});
    await y.page.goto(base+'/index.html#decks');await y.page.locator('[data-admin-link]').waitFor({state:'attached'});await y.page.waitForTimeout(800);
    ok(asked===1,`a page load asks who you are once (${asked}), and the administrator still gets the Admin row`);await y.context.close();}
  /* Who you are is answered late: the tab joins an open window where it stands, and an address asked for by someone who has moved on opens nothing. */
  {const y=await session(true),{page}=y;let answer;const late=new Promise(resolve=>{answer=resolve;});
    await page.addInitScript(()=>(globalThis.CrankFeatures||=[]).push(C=>{globalThis.__cm=C;}));
    await page.route('**/api/me',async r=>{await late;await r.fulfill({json:{email:'owner@example.test',head:null,admin:true,group:'owner'}});});
    await page.goto(base+'/index.html#decks');await page.waitForFunction(()=>globalThis.__cm?.openSettings&&document.querySelector('#cm-main h1'));
    await page.evaluate(()=>{location.hash='#admin';});await page.waitForTimeout(150);
    ok(await page.locator('#cm-dialog[open]').count()===0&&y.privileged.length===0,'#admin waits for the account, asking nothing of an Admin route');
    await page.evaluate(()=>{location.hash='#cards';});await page.waitForFunction(()=>document.querySelector('#cm-main h1')?.textContent==='Library');
    await page.evaluate(()=>__cm.openSettings({tab:'appearance'}));const tabs=()=>page.locator('#cm-dialog [role=tab]').evaluateAll(t=>t.map(x=>x.dataset.tab));
    ok(!(await tabs()).includes('admin'),'no Admin tab before the answer');answer();
    await page.locator('#cm-dialog [role=tab][data-tab=admin]').waitFor();await page.waitForTimeout(200);
    ok((await tabs()).at(-1)==='admin'&&await page.locator('#cm-dialog [role=tab][aria-selected=true]').getAttribute('data-tab')==='appearance','the tab joins the open window, which stays on its own section: the abandoned #admin opens nothing');
    const rows=await page.evaluate(()=>__cm.settingsRegistry().flatMap(t=>t.rows)),twice=key=>rows.map(r=>r[key]).filter((v,i,all)=>v&&all.indexOf(v)!==i);
    ok(rows.some(r=>r.id==='look')&&twice('id').length===0&&twice('key').length===0,`one home per setting holds with Admin's own rows in the walk (${twice('id')} ${twice('key')})`);
    await y.context.close();}
  const ordinary=await session(false);await ordinary.page.goto(base+'/index.html#admin?section=people');await ordinary.page.locator('#cm-dialog[open].cm-set-dialog').waitFor();
  await ordinary.page.locator('#cm-notice').filter({hasText:'This account cannot open Admin.'}).waitFor();
  ok(ordinary.privileged.length===0,'a non-owner deep link never fetches private admin data');
  ok(await ordinary.page.locator('[data-admin-link],#cm-dialog [data-tab=admin],#cm-dialog [data-tab-panel=admin],[id^=cm-set-admin]').count()===0,'an ordinary account has no Admin menu row, tab or markup');await ordinary.context.close();
  const x=await session(true),page=x.page,panel=page.locator('#cm-dialog [data-tab-panel=admin]'),title=page.locator('#cm-set-pane-title');
  const drawn=name=>title.filter({hasText:name}).waitFor();
  await page.goto(base+'/index.html#admin?section=features');await drawn('Feature switches');await panel.locator('.cm-set-table').waitFor();
  ok(await page.locator('#cm-dialog [role=tab][data-tab=admin][aria-selected=true]').count()===1,'the real entry point registers the Admin tab, and #admin?section= opens it at the pane');
  ok(await panel.locator('.cm-set-table').innerText().then(t=>t.includes('SHARING')&&t.includes('Code default')),'feature values and their code defaults render');
  ok(await panel.locator('input,select').count()===0,'read-only feature flags cannot be edited');
  if(shots){mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,'admin-features-1440.png'),fullPage:true});}
  const open=async(key,name)=>{await panel.locator('.cm-set-crumb button').first().click();await page.locator('#cm-set-admin-'+key).click();await drawn(name);};
  await open('people','People and invites');await panel.getByRole('cell',{name:'player@example.test',exact:true}).waitFor();
  const row=await panel.locator('.cm-set-table tbody tr').innerText();ok(row.includes('Admitted')&&row.includes('Failed'),'admission and email delivery remain separate');
  await panel.locator('.cm-set-crumb button').first().click();await page.locator('#cm-set-admin-spend').filter({hasText:'$1.25'}).waitFor();
  ok(await page.locator('#cm-set-admin-spend').innerText().then(t=>t.includes('4 calls')),'the row says the rolling spend before its pane is opened');
  await page.locator('#cm-set-admin-spend').click();await drawn('AI spend');await panel.getByText('$1.25',{exact:true}).waitFor();ok(await panel.innerText().then(t=>/Calls\s+4/.test(t)),'rolling spend reads as dollars and calls');
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>{location.hash='#admin?section=health';});await drawn('Release and health');await panel.getByText('test-source').waitFor();
  ok(await panel.innerText().then(t=>t.includes('Oct 26, 2026')),'a release calendar date keeps its US date');
  ok(await page.evaluate(()=>{const p=document.querySelector('#cm-dialog .cm-tabbed-panels');return document.documentElement.scrollWidth<=innerWidth&&p.scrollWidth<=p.clientWidth;}),'Admin fits the phone without horizontal scrolling');
  if(shots)await page.screenshot({path:path.join(shots,'admin-health-390.png'),fullPage:true});await x.context.close();
}finally{await close();}
console.log(`admin-ui-browser: ${checks} checks passed; actual routing, authorization-aware reads and phone fit.`);
