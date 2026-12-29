/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* THE PAYMENT'S ROWS FIT A PHONE (ROB-760, December 28, 2026). At 320 wide every source's Replace ran past the panel's right edge,
   and at 390 so did that of a row of four Forests: the list was as wide as its widest row wanted to be. A real engine game behind
   the real board, every press a touch where the control really is, at 320 x 568 and 390 x 844.

   At each width, before Replace and with each source's list open: no row or anything in it is past the list's edges, nothing scrolls
   sideways, no two things in a row overlap, every word is whole, and each Replace is under a finger across its whole width.

   UAT_SHOTS=<dir> writes the pictures; PAY_WIDTH=320, 390 or 1440 runs one width. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {openBrowser,ROOT} from './uat/browser-runner.mjs';
import {loadCardIndex} from '../game/tools/engine-cards.mjs';
import {runScenario} from '../game/engine/cards/scenario.mjs';
import {legalActions,applyAction,manaSources} from '../game/engine/rules/actions.mjs';
import {awaitingChoice,resolveAwaiting,cancelAwaiting,cancelWay} from '../game/engine/rules/turn.mjs';
import {describeDecision} from '../game/room/decision.mjs';
import {offerDetails} from '../game/room/room.mjs';
import {projectFor} from '../game/engine/projection.mjs';
const {browser,base,stub,close}=await openBrowser({name:'board-pay-replace-fits',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};const ok=(c,m)=>{assert.ok(c,m);checks++;};
const fixtures={'Big Bear':{types:['Creature'],power:6,toughness:6,manaCost:'{4}{G}{G}'},'Grove Bear':{types:['Creature'],power:4,toughness:4,manaCost:'{2}{G}{G}'},'Sea Bear':{types:['Creature'],power:3,toughness:3,manaCost:'{2}{U}'},'Huge Bear':{types:['Creature'],power:9,toughness:9,manaCost:'{8}{G}{G}'}};
const game=(lands,hand,{theirs=['Forest'],steps=[],command=[],more={}}={})=>runScenario({name:'Replace fits',pooledTaps:true,xTaps:true,abilityTaps:true,abilityManaTaps:true,...more,setup:[
 {seat:0,zone:'hand',cards:hand},{seat:0,zone:'battlefield',cards:lands},{seat:1,zone:'battlefield',cards:theirs},...(command.length?[{seat:0,zone:'command',cards:command}]:[])],steps},catalog.definition,fixtures).state;
/* The room's view of this state for seat 0: its offers with the words the room gives them, or the question it is asked. */
function viewed(state,revision){
 const v=structuredClone(sample);v.revision=revision;v.seat=0;v.state=projectFor(state,0);v.status='playing';v.manaSources=manaSources(state,0);
 const actions=state.awaiting?null:legalActions(state,0),details=actions?offerDetails(state,0,actions):[];
 const choice=awaitingChoice(state) || {id:`priority:${revision}`,title:'Your priority',kind:'priority',mode:'one',min:1,max:1,options:actions.map((a,index)=>({index,label:a.label || a.kind,cardId:a.objectId,act:a.kind,...(details[index]?{detail:details[index]}:{})}))};
 v.decision=describeDecision(state,choice,actions,v.state);
 const how=cancelWay(state);if(how)v.decision.cancel=how.way?{way:how.way,...(how.ends?{ends:how.ends}:{})}:{way:null,why:how.why};
 return {v,actions};
}
/* One person at the table: what they send is played by the engine and shown back, and every press is counted. */
async function sit(state,{mode='focus',width=1600,height=900}={}){
 const context=await browser.newContext({viewport:{width,height},...(width<500?{isMobile:true,hasTouch:true}:{}),reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(mode=>{localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');},mode);
 const page=await context.newPage();page.setDefaultTimeout(15000);if(stub && process.env.UAT_ART!=='live')await stub(page);
 const errors=[],sent=[];let revision=1,now=viewed(state,revision),failed=null;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const v=now.v,table={tableId:'payfits001',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===0?'human':'ai',you:p.playerId===0,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 await page.routeWebSocket(/\/api\/tables\/payfits001\/connect$/,s=>{
  s.onMessage(m=>{const said=JSON.parse(m);if(!['act','cancel'].includes(said.type))return;sent.push(said);
   try{if(said.type==='cancel')cancelAwaiting(state);else if(state.awaiting)resolveAwaiting(state,said.indices);else applyAction(state,0,now.actions[said.indices[0]]);}catch(error){failed=error;return;}
   now=viewed(state,++revision);s.send(JSON.stringify({type:'view',view:now.v}));});
  s.send(JSON.stringify({type:'view',view:now.v}));});
 await page.goto(`${base}/index.html#table?id=payfits001`);await page.locator('#cm-board').waitFor();
 /* A press where the control really is, after a hit test: Playwright's own click scrolls a clipped control into reach, which
    proves nothing of what a finger finds. What a player can scroll to is scrolled to first, in its drawer. */
 const press=async at=>{
  const el=(typeof at==='string'?page.locator(at):at).first();await el.waitFor();await el.evaluate(n=>n.scrollIntoView({block:'nearest'}));
  const p=await el.evaluate(n=>{const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,on=document.elementFromPoint(x,y);return {x,y,hit:n===on || n.contains(on),what:n.innerText};});
  ok(p.hit,`${width}: "${p.what}" is on top where it is pressed`);
  if(width<500)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y);
  await page.waitForTimeout(120);if(failed)throw failed;};
 const drawer=async()=>{const tab=page.locator('[data-action=board-stage-rail]');if(await tab.getAttribute('aria-expanded')==='false')await press(tab);};
 await drawer();
 return {page,context,errors,sent,press,drawer};
}
const shot=async(page,name)=>{if(process.env.UAT_SHOTS){mkdirSync(process.env.UAT_SHOTS,{recursive:true});await page.mouse.move(3,3);await page.waitForTimeout(500);await page.screenshot({path:path.join(process.env.UAT_SHOTS,name+'.png')});}};
const named=(state,name)=>Object.entries(state.objects).filter(([,o])=>o.card===name && o.controller===0).map(([id])=>Number(id));
const offer=id=>`#cm-actions-drawer [data-action=board-choose][data-card="${id}"]`,ROWS='#cm-board-decision .cm-choice-review li[data-kind=mana-source]';
/* Sideways, everything of the panel is where it can be read and pressed. Down is another matter: the list may scroll in its pane. */
const fits=async(t,what)=>{const bad=await t.page.evaluate(()=>{
 const out=[],panel=document.querySelector('#cm-board-decision'),pane=panel.querySelector('.cm-board-options'),edge=pane.getBoundingClientRect(),p=panel.getBoundingClientRect(),said=el=>`${el.tagName.toLowerCase()} "${(el.innerText ?? '').trim().replace(/\s+/g,' ')}"`;
 if(p.left<0 || p.right>innerWidth)out.push('the panel is outside the window');
 for(const el of [panel,pane,...pane.querySelectorAll('ul,li,button')])if(el.scrollWidth>el.clientWidth+1)out.push(`sideways by ${el.scrollWidth-el.clientWidth}: ${said(el)}`);
 for(const el of pane.querySelectorAll('ul,li,li *')){const b=el.getBoundingClientRect();if(b.width && (b.left<edge.left-.5 || b.right>edge.right+.5))out.push(`past the edge by ${Math.round(Math.max(edge.left-b.left,b.right-edge.right))}: ${said(el)}`);}
 for(const row of pane.querySelectorAll('li,.cm-flow-option')){const parts=[...row.children].map(el=>[el,el.getBoundingClientRect()]).filter(([,b])=>b.width);
  for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){const [,a]=parts[i],[,b]=parts[j];if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)out.push(`overlap: ${said(parts[i][0])} and ${said(parts[j][0])}`);}}
 for(const el of pane.querySelectorAll('span'))if(el.innerText && !el.children.length && parseFloat(getComputedStyle(el).fontSize)<10)out.push(`tiny: ${said(el)}`);
 /* A choice's own box holds all of it. */
 for(const box of pane.querySelectorAll('.cm-flow-option')){const b=box.getBoundingClientRect();for(const el of box.querySelectorAll('*')){const c=el.getBoundingClientRect();if(c.width && (c.left<b.left-.5 || c.right>b.right+.5 || c.top<b.top-.5 || c.bottom>b.bottom+.5))out.push(`outside its box: ${said(el)} of ${said(box)}`);}}
 /* A name breaks between its words or not at all: no word of a choice, or of a row, is taller than one line. */
 for(const el of pane.querySelectorAll('.cm-flow-option span,li>span'))if(!el.children.length && el.firstChild?.nodeType===3)for(const m of el.textContent.matchAll(/\S+/g)){
  const range=document.createRange();range.setStart(el.firstChild,m.index);range.setEnd(el.firstChild,m.index+m[0].length);
  if(new Set([...range.getClientRects()].map(b=>Math.round(b.top))).size>1)out.push(`broken word "${m[0]}" in ${said(el.closest('.cm-flow-option,li'))}`);}
 for(const el of pane.querySelectorAll('.cm-flow-swap')){el.scrollIntoView({block:'nearest'});const b=el.getBoundingClientRect();if(b.width<24 || b.height<24)out.push(`small: ${said(el)}`);
  for(const f of [.04,.5,.96]){const on=document.elementFromPoint(b.x+b.width*f,b.y+b.height/2);if(!(el===on || el.contains(on)))out.push(`not pressable at ${f}: ${said(el)}`);}}
 return [...new Set(out)];});eq(bad,[],`${what}: every row fits`);};
const SOURCES=[
 ['simple',2,['Forest','Island','Plains','Forest'],'Reclamation Sage',{}],
 ['many',3,['Plains','Island','Swamp','Mountain','Forest','Wastes','Forest','Island'],'Big Bear',{}],
 ['alike',1,['Forest','Forest','Forest','Forest','Forest','Forest','Island'],'Big Bear',{}],
 ['mixed',2,['Forest','Forest','Forest','Forest','Island','Island','Plains'],'Big Bear',{}],
 ['long',3,['Mana Confluence','Caves of Koilos','Llanowar Wastes','Forest','Swamp'],'Reclamation Sage',{more:{pricedTaps:true,xReduced:true}}],
 ['words',3,['Transformative Commons','Transformative Commons','Wastes','Swamp','Yavimaya Coast','Llanowar Wastes'],'Grove Bear',{more:{pricedTaps:true,xReduced:true}}],
 ['ten',1,[...Array(10).fill('Forest'),'Island'],'Huge Bear',{}]];
/* What stands in for one source may be two or three lands together (ROB-768): phones, and a desktop, where it was as bad. */
const SEVERAL=[
 ['three',['Swamp','Swamp','Swamp','Swamp','Underground River','Plains','Yavimaya Coast','Adarkar Wastes','Mountain'],'Gray Merchant of Asphodel',{more:{pricedTaps:true,xReduced:true}}],
 ['pairs',['Swamp','Swamp','Swamp','Swamp','Swamp','Underground River','Forest','Karplusan Forest','Plains'],'Wurmcoil Engine',{more:{pricedTaps:true,xReduced:true}}],
 /* Rob's own, December 29: three sources in one choice, a letter to a line and outside their box, and the list scrolled sideways. */
 ['rouser',['Mountain','Mountain','Wastes','Arcane Signet','Clifftop Retreat','Turbulent Steppe'],'Rubble Rouser',{command:['Akiri, Fearless Voyager'],more:{pricedTaps:true,xReduced:true}}],
 /* The longest names there are to pay with, and the longest words. */
 ['longest',['Swamp','Swamp','Swamp','Swamp','Brightclimb Pathway // Grimclimb Pathway','Sharlayan, Nation of Scholars','Minamo, School at Water\'s Edge','Transformative Commons','Temple of Enlightenment','Contaminated Aquifer'],'Gray Merchant of Asphodel',{more:{pricedTaps:true,xReduced:true}}],
 ['together',['Island','Island','Wastes','Class-F Shuttlecraft','Sharlayan, Nation of Scholars','Temple of Enlightenment'],'Sea Bear',{more:{pricedTaps:true,xReduced:true}}]];
try{
 const only=Number(process.env.PAY_WIDTH) || 0;
 for(const [width,height] of [[320,568],[390,844],[1440,900]])if(!only || only===width)for(const [name,swaps,lands,spell,how] of SOURCES)if((width<500 || ['ten','words'].includes(name)) && (!process.env.PAY_CASE || process.env.PAY_CASE===name)){
  const state=game(lands,[spell],how),t=await sit(state,{width,height}),[card]=named(state,spell),at=`${width}, ${name}`;
  await t.press(offer(card));const rows=t.page.locator(`${ROWS} .cm-flow-swap`),n=await rows.count();eq(n,swaps,`${at}: the sources with Replace`);
  await shot(t.page,`pay-rows-${name}-${width}`);await fits(t,`${at}, the payment`);
  for(let i=0;i<n;i++){
   const row=rows.nth(i);if(await row.getAttribute('aria-expanded')===null)continue;
   await t.press(row);eq(await rows.nth(i).getAttribute('aria-expanded'),'true',`${at}: Replace ${i+1} opens its list`);
   await fits(t,`${at}, Replace ${i+1} open`);if(!i)await shot(t.page,`pay-replace-${name}-${width}`);
   await t.press(rows.nth(i));}
  eq(t.errors,[],`${at}: no page errors`);await t.context.close();}
 for(const [width,height] of [[320,568],[390,844],[1440,900]])if(!only || only===width)for(const [name,lands,spell,how] of SEVERAL)if(!process.env.PAY_CASE || process.env.PAY_CASE===name){
  const state=game(lands,[spell],how),t=await sit(state,{width,height}),[card]=named(state,spell),at=`${width}, ${name}`;
  await t.press(offer(card));const rows=t.page.locator(`${ROWS} .cm-flow-swap`),n=await rows.count();let most=0;
  for(let i=0;i<n;i++){
   await t.press(rows.nth(i));await fits(t,`${at}, Replace ${i+1} open`);
   const said=await t.page.locator('.cm-pay-others [data-action=board-pay-with]').allInnerTexts(),here=Math.max(0,...said.map(x=>x.split('+').length));if(process.env.PAY_SAY)console.log(at,i,JSON.stringify(said.map(x=>x.replace(/\s+/g,' '))));
   eq(await t.page.locator('.cm-pay-others .is-several').evaluateAll(all=>all.filter(b=>{const c=getComputedStyle(b),parts=[...b.children].map(x=>x.getBoundingClientRect()),need=parts.reduce((n,x)=>n+x.width,0)+parseFloat(c.columnGap)*(parts.length-1);
    return new Set(parts.map(x=>Math.round(x.top))).size>1 && need<=b.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight)-1;}).map(b=>b.innerText)),[],`${at}, Replace ${i+1}: where there is room, a choice is one line`);
   if(here>most){most=here;await t.page.locator('.cm-pay-others').evaluate(el=>el.scrollIntoView({block:'nearest'}));await shot(t.page,`pay-several-${name}-${width}`);}
   await t.press(rows.nth(i));}
  eq(most,{three:3,pairs:2,rouser:3,longest:1,together:2}[name],`${at}: the most lands in one choice`);
  /* And such a choice pays: pressed, it is what the payment holds. */
  for(let i=0;i<n;i++){await t.press(rows.nth(i));const choice=t.page.locator('.cm-pay-others .is-several').first();
   if(!await choice.count()){await t.press(rows.nth(i));continue;}
   const names=(await choice.locator('.cm-pay-part>span:not([aria-hidden])').allInnerTexts()).map(x=>x.trim());ok(names.length>1,`${at}: a choice of several`);await t.press(choice);
   const paid=await t.page.locator(ROWS).allInnerTexts();for(const x of names)ok(paid.some(row=>row.includes(x)),`${at}: ${x} is in the payment`);break;}
  eq(t.errors,[],`${at}: no page errors`);await t.context.close();}
 console.log(`board-pay-replace-fits: ${checks} checks passed`);
}finally{await close();}
