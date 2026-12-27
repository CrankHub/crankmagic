/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* SEND ALL TO ONE, OR CHOOSE EACH; RECIPIENTS BY PLAYER (ROB-711; Rob, 2026-12-27: "I want the option up front to first select which
 * path I want to take. Select individual recipients or send all triggers to one recipient ... I want the recipients grouped
 * underneath the player name ... a caret to collapse that section, or ... I just click the player name row").
 *
 * Driven against the real engine: the page's socket is answered by applying what the board sends (game/engine/rules/turn.mjs,
 * resolveAwaiting) and sending the next view, so what lands is the game's. Niv-Mizzet, Parun and Thought Reflection out, an
 * instant that draws three: six Niv-Mizzet triggers, each "1 damage to any target"; Maya has Grizzly Bears and Ironroot Ox, Trey an
 * Ironroot Ox. In Focus and 3D at 1440x900, and Focus at 1280x720:
 * 1. The first question asks the way first: "Send all to one ×6" and "Choose each", and no recipient yet.
 * 2. Send all to one: the recipients under each player's name (yours first, then Maya, then Trey), each name a row with a caret
 *    and a count, and no All remaining on any row (it is all). Pressing Maya's row folds her three away (caret ▸, aria-expanded
 *    false); pressing its caret brings them back. Trey, then Confirm: one answer, `allRemaining: true`, no are-you-sure -- three
 *    presses from the first screen, two after the way -- and Trey takes all six.
 * 3. Choose each: today's list, grouped the same way, with All remaining ×6 on each row. Your name folded stays folded for the
 *    next copy; one sent to Maya's Bears, the next question goes straight to the list (×5); Back there returns to the two ways;
 *    Choose each again, and the rest one at a time to Trey, the last copy (nothing left to share) still under the names. The
 *    Bears take 1 and live; Trey takes five.
 * 4. Send all to one offers only what the room marks every copy's; Choose each offers the rest without All remaining.
 * The way lasts for those copies only: asked again, later, the two ways come back.
 */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {openBrowser,ROOT} from './uat/browser-runner.mjs';
import {loadCardIndex} from '../game/tools/engine-cards.mjs';
import {runScenario} from '../game/engine/cards/scenario.mjs';
import {awaitingChoice,resolveAwaiting,advance} from '../game/engine/rules/turn.mjs';
import {passPriority} from '../game/engine/rules/priority.mjs';
import {describeDecision} from '../game/room/decision.mjs';
import {projectFor} from '../game/engine/projection.mjs';
const {browser,base,stub,close}=await openBrowser({name:'board-trigger-paths',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};const ok=(c,m)=>{assert.ok(c,m);checks++;};
const fixtures={
 'Triple Peek':{types:['Instant'],manaCost:'{C}',spell:{id:'s',text:'Draw three cards.',targets:[],effects:[{effect:'draw',count:3}]}},
 'Grizzly Bears':{types:['Creature'],power:2,toughness:2,manaCost:'{1}{G}'},
 'Ironroot Ox':{types:['Creature'],power:3,toughness:3,manaCost:'{2}{G}'},
};
const ROB=0,MAYA=1,TREY=2;
const at=(c,label)=>{const o=c.options.find(x=>x.label===label);if(!o)throw new Error(`no option ${label}: ${c.options.map(x=>x.label)}`);return o.index;};
/* Six Niv-Mizzet triggers waiting for their targets; the cast trigger's two sent to Maya, one by one, and resolved. */
function table(){
 const {state}=runScenario({name:'board-trigger-paths',seats:3,setup:[
  {seat:ROB,zone:'battlefield',cards:['Niv-Mizzet, Parun','Thought Reflection','Wastes'],sick:true},{seat:ROB,zone:'hand',cards:['Triple Peek']},
  {seat:MAYA,zone:'battlefield',cards:['Grizzly Bears','Ironroot Ox'],sick:true},{seat:TREY,zone:'battlefield',cards:['Ironroot Ox'],sick:true}],
  steps:[{tap:'Wastes'},{cast:'Triple Peek'}]},catalog.definition,fixtures);
 for(let n=0;n<60;n++){
  while(state.awaiting?.kind==='order-triggers')resolveAwaiting(state,awaitingChoice(state).options.map(o=>o.index));
  if(state.awaiting?.kind==='trigger-targets'){if(state.stack.filter(e=>e.stage==='targeting').length===6)return state;resolveAwaiting(state,[at(awaitingChoice(state),'Maya')]);continue;}
  if(state.awaiting)throw new Error(`asks ${state.awaiting.kind}`);
  if(state.priorityPlayer===null){advance(state);continue;}
  passPriority(state,null);
 }
 throw new Error('no six triggers');
}
function viewed(state,revision,doctor=null){
 const v=structuredClone(sample);v.revision=revision;v.seat=ROB;v.seatId=ROB;v.state=projectFor(state,ROB);v.status='playing';
 v.decision=state.awaiting?describeDecision(state,awaitingChoice(state),null,v.state):null;if(doctor&&v.decision)doctor(v.decision,state);return v;
}
async function open(state,mode,width,height,doctor=null){
 let revision=1,socket=null;
 const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(mode=>{localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');},mode);
 const page=await context.newPage();page.setDefaultTimeout(15000);if(stub)await stub(page);
 const errors=[],sent=[];page.on('pageerror',e=>errors.push(e.message));
 const v=viewed(state,revision,doctor);
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const table={tableId:'trigpath1',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===ROB?'human':'ai',you:p.playerId===ROB,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 await page.routeWebSocket(/\/api\/tables\/trigpath1\/connect$/,s=>{socket=s;
  s.onMessage(m=>{const a=JSON.parse(m);sent.push(a);if(a.type!=='act'||a.kind!=='answer')return;
   resolveAwaiting(state,a.indices,a.amounts??null,null,a);revision+=1;s.send(JSON.stringify({type:'receipt',receipt:{actionId:a.actionId}}));s.send(JSON.stringify({type:'view',view:viewed(state,revision,doctor)}));});
  s.send(JSON.stringify({type:'view',view:v}));});
 await page.goto(`${base}/index.html#table?id=trigpath1`);await page.locator('#cm-board').waitFor();
 /* A view of another table sent down the same socket: a new run of the game, as the room would send it. */
 const push=(other)=>{revision+=1;socket.send(JSON.stringify({type:'view',view:viewed(other,revision)}));};
 return {page,context,errors,sent,push};
}
const shot=async(page,name)=>{if(process.env.UAT_SHOTS){mkdirSync(process.env.UAT_SHOTS,{recursive:true});await page.mouse.move(3,3);await page.screenshot({path:path.join(process.env.UAT_SHOTS,name+'.png')});}};
const settle=state=>{for(let n=0;n<200&&state.stack.length;n++){if(state.awaiting)throw new Error(`still asked ${state.awaiting.kind}`);passPriority(state,null);}};
const answers=sent=>sent.filter(m=>m.type==='act'&&m.kind==='answer');
const S='#cm-decision-slot';
const text=async loc=>(await loc.innerText()).replace(/\s+/g,' ').trim();
/* What a press at an element's center reaches, scrolled into view inside the pop-up's own list: the element itself, not
   something over it. */
async function reaches(page,loc,tag,what){
 await loc.scrollIntoViewIfNeeded();
 const r=await loc.boundingBox();ok(r && r.width>0 && r.height>0,`${tag}: ${what} is on screen`);
 const hit=await page.evaluate(([x,y,sel])=>{const el=document.elementFromPoint(x,y);return !!el && !!el.closest(sel);},[r.x+r.width/2,r.y+r.height/2,await loc.evaluate(el=>{el.dataset.reachProbe='1';return '[data-reach-probe="1"]';})]);
 await loc.evaluate(el=>delete el.dataset.reachProbe);
 ok(hit,`${tag}: a press on ${what} reaches it`);
}
const groupNames=page=>page.locator(`${S} .cm-flow-group-head .cm-flow-group-name`).allInnerTexts();
const group=(page,name)=>page.locator(`${S} .cm-flow-group`).filter({has:page.locator('.cm-flow-group-name',{hasText:new RegExp(`^${name}$`)})});
const option=(page,name)=>page.locator(`${S} .cm-flow-option`,{hasText:new RegExp(`^\\s*${name}\\s*$`)});
try{
 for(const [mode,width,height] of [['focus',1440,900],['full',1440,900],['focus',1280,720]]){
  const tag=`${mode} ${width}x${height}`;
  /* 1 and 2: the two ways, then Send all to one. */
  {
   const state=table(),trey=()=>state.players[TREY].life,treyWas=trey(),mayaWas=state.players[MAYA].life;
   const {page,context,errors,sent,push}=await open(state,mode,width,height);
   const paths=page.locator(`${S} .cm-flow-path`);
   await paths.first().waitFor();
   eq(await paths.count(),2,`${tag}: two ways first`);
   eq([await text(paths.nth(0)),await text(paths.nth(1))],['⇉ Send all to one ×6','☰ Choose each'],`${tag}: Send all to one ×6, and Choose each`);
   eq(await page.locator(`${S} .cm-flow-option`).count(),0,`${tag}: no recipient yet`);
   for(const i of [0,1])await reaches(page,paths.nth(i),tag,`way ${i}`);
   await shot(page,`trigger-paths-ways-${mode}-${width}`);
   await paths.nth(0).click();
   await page.locator(`${S} .cm-flow-group-head`).first().waitFor();
   eq(await groupNames(page),['You','Maya','Trey'],`${tag}: recipients under each player's name, yours first`);
   eq(await page.locator(`${S} .cm-flow-group-head .cm-flow-caret`).allInnerTexts(),['▾','▾','▾'],`${tag}: each name row has its caret, open`);
   eq(await page.locator(`${S} .cm-flow-group-head .cm-flow-group-n`).allInnerTexts(),['2','3','2'],`${tag}: and how many are under it`);
   eq(await group(page,'Maya').locator('.cm-flow-option').allInnerTexts().then(t=>t.map(x=>x.trim()).sort()),['Grizzly Bears','Ironroot Ox','Maya'],`${tag}: Maya's section: Maya and what she controls, the cards by name alone`);
   eq((await group(page,'Maya').locator('.cm-flow-option').first().innerText()).trim(),'Maya',`${tag}: the player first in their own section`);
   eq(await group(page,'Trey').locator('.cm-flow-option').allInnerTexts().then(t=>t.map(x=>x.trim()).sort()),['Ironroot Ox','Trey'],`${tag}: Trey's: Trey and his Ox`);
   eq(await group(page,'You').locator('.cm-flow-option').allInnerTexts().then(t=>t.map(x=>x.trim()).sort()),['Niv-Mizzet, Parun','Rob'],`${tag}: yours: you and Niv-Mizzet`);
   eq(await page.locator(`${S} .cm-flow-all`).count(),0,`${tag}: no All remaining on any row: every pick sends all`);
   eq(await text(page.locator(`${S} .cm-flow-path-note`)),'⇉ All to one ×6',`${tag}: the list says all six go to the one picked`);
   /* Pressing a name's row folds that player's recipients away; its caret brings them back. */
   const mayaHead=group(page,'Maya').locator('.cm-flow-group-head');
   await reaches(page,mayaHead,tag,"Maya's name row");
   await mayaHead.click();
   eq(await mayaHead.getAttribute('aria-expanded'),'false',`${tag}: Maya's row folded`);
   eq(await text(mayaHead.locator('.cm-flow-caret')),'▸',`${tag}: its caret points right`);
   eq(await group(page,'Maya').locator('.cm-flow-option').count(),0,`${tag}: her three are put away`);
   eq(await page.locator(`${S} .cm-flow-option`).count(),4,`${tag}: yours and Trey's still shown`);
   await shot(page,`trigger-paths-one-folded-${mode}-${width}`);
   await group(page,'Maya').locator('.cm-flow-caret').click();
   eq(await group(page,'Maya').locator('.cm-flow-group-head').getAttribute('aria-expanded'),'true',`${tag}: the caret opens it again`);
   eq(await group(page,'Maya').locator('.cm-flow-option').count(),3,`${tag}: her three are back`);
   await shot(page,`trigger-paths-one-list-${mode}-${width}`);
   eq(answers(sent).length,0,`${tag}: nothing sent yet`);
   /* Trey, then Confirm: one answer for all six, no are-you-sure. */
   await reaches(page,option(page,'Trey'),tag,"Trey's row");
   await option(page,'Trey').click();
   eq(await text(page.locator(`${S} .cm-flow-all-note`)),'All remaining ×6',`${tag}: the review says all six`);
   await shot(page,`trigger-paths-one-review-${mode}-${width}`);
   await page.locator('[data-action=board-flow-confirm]').click();
   await page.waitForFunction(()=>!document.querySelector('#cm-decision-slot .cm-flow-group'));
   eq(await page.locator(`${S} .cm-flow-all-ask`).count(),0,`${tag}: no are-you-sure`);
   eq(answers(sent).length,1,`${tag}: one answer`);eq(answers(sent)[0].allRemaining,true,`${tag}: it says all remaining`);
   eq(state.awaiting,null,`${tag}: nothing more is asked`);
   settle(state);
   eq([trey(),state.players[MAYA].life],[treyWas-6,mayaWas],`${tag}: Trey takes all six; Maya nothing more`);
   /* The way chosen lasts for those copies only: the next time the trigger's copies are asked, the two ways are asked again. */
   push(table());
   await page.locator(`${S} .cm-flow-path`).first().waitFor();
   eq(await page.locator(`${S} .cm-flow-path`).count(),2,`${tag}: copies asked later ask the two ways again`);
   eq(errors,[],`${tag}: no browser errors`);
   await context.close();
  }
  /* 3: Choose each. */
  {
   const state=table(),treyWas=state.players[TREY].life;
   const bears=state.zones.battlefield.find(id=>state.objects[id].card==='Grizzly Bears');
   const {page,context,errors,sent}=await open(state,mode,width,height);
   await page.locator(`${S} .cm-flow-path`).first().waitFor();
   await page.locator(`${S} [data-action=board-flow-path][data-path=each]`).click();
   await page.locator(`${S} .cm-flow-group-head`).first().waitFor();
   eq(await groupNames(page),['You','Maya','Trey'],`${tag}: each: grouped the same way`);
   eq(await page.locator(`${S} .cm-flow-row .cm-flow-all`).allInnerTexts().then(t=>t.map(x=>x.replace(/\s+/g,' ').trim())),Array(7).fill('All remaining ×6'),`${tag}: each: today's rows, All remaining ×6 on every one`);
   eq(await page.locator(`${S} .cm-flow-path-note`).count(),0,`${tag}: each: no all-to-one note`);
   await group(page,'You').locator('.cm-flow-group-head').click();
   eq(await group(page,'You').locator('.cm-flow-option').count(),0,`${tag}: each: yours folded`);
   await shot(page,`trigger-paths-each-list-${mode}-${width}`);
   await option(page,'Grizzly Bears').click();
   await page.locator('[data-action=board-flow-confirm]').click();
   await page.locator(`${S} .cm-flow-all >> text=×5`).first().waitFor();
   eq(answers(sent).length,1,`${tag}: each: one answer`);eq(answers(sent)[0].allRemaining,undefined,`${tag}: each: and not all`);
   eq(await page.locator(`${S} .cm-flow-path`).count(),0,`${tag}: each: the next copy goes straight to the list`);
   eq(await group(page,'You').locator('.cm-flow-group-head').getAttribute('aria-expanded'),'false',`${tag}: each: yours still folded for the next copy`);
   /* Back with nothing picked: the two ways again. */
   await page.locator(`${S} [data-action=board-flow-paths]`).click();
   await page.locator(`${S} .cm-flow-path`).first().waitFor();
   eq(await text(page.locator(`${S} .cm-flow-path`).first()),'⇉ Send all to one ×5',`${tag}: each: Back returns to the two ways, ×5`);
   await page.locator(`${S} [data-action=board-flow-path][data-path=each]`).click();
   for(let left=5;left>=1;left--){
    await option(page,'Trey').waitFor();
    eq(await page.locator(`${S} .cm-flow-group`).count(),3,`${tag}: each: copy with ${left} left still under the names`);
    eq(await page.locator(`${S} .cm-flow-all`).count(),left>1?5:0,`${tag}: each: All remaining ${left>1?'on every row shown (yours still folded)':'gone on the last copy'}`);
    const asked=await page.locator('#cm-board-decision').getAttribute('data-choice-id');
    await option(page,'Trey').click();
    await page.locator('[data-action=board-flow-confirm]').click();
    await page.waitForFunction(id=>document.querySelector('#cm-board-decision')?.getAttribute('data-choice-id')!==id,asked);
    eq(answers(sent).length,7-left,`${tag}: each: that copy's answer sent`);
   }
   await page.waitForFunction(()=>!document.querySelector('#cm-decision-slot .cm-flow-group'));
   eq(answers(sent).length,6,`${tag}: each: six answers, one per copy`);
   ok(answers(sent).every(a=>a.allRemaining===undefined),`${tag}: each: none of them all`);
   settle(state);
   eq(state.players[TREY].life,treyWas-5,`${tag}: each: Trey takes five`);
   ok(state.zones.battlefield.includes(bears),`${tag}: each: the Bears take 1 and live`);
   eq(errors,[],`${tag}: each: no browser errors`);
   await context.close();
  }
 }
 /* 4. Send all to one offers only the recipients the room marks as every copy's (`allRemaining`); Choose each still offers the
    rest, without All remaining. Trey's Ox unmarked here (as a recipient some copy could not take would be). Focus 1440x900. */
 {
  const tag='unmarked focus 1440x900',state=table(),ox=state.zones.battlefield.find(id=>state.objects[id].card==='Ironroot Ox' && state.objects[id].controller===TREY);
  const {page,context,errors}=await open(state,'focus',1440,900,d=>{for(const o of d.options)if(o.targets?.[0]?.kind==='object' && o.targets[0].id===ox)delete o.allRemaining;});
  await page.locator(`${S} [data-action=board-flow-path][data-path=all]`).click();
  await page.locator(`${S} .cm-flow-group-head`).first().waitFor();
  eq(await group(page,'Trey').locator('.cm-flow-option').allInnerTexts().then(t=>t.map(x=>x.trim())),['Trey'],`${tag}: Send all to one: Trey's Ox, not every copy's, is not offered`);
  eq(await page.locator(`${S} .cm-flow-option`).count(),6,`${tag}: the other six are`);
  await page.locator(`${S} [data-action=board-flow-paths]`).click();
  await page.locator(`${S} [data-action=board-flow-path][data-path=each]`).click();
  await group(page,'Trey').locator('.cm-flow-option').first().waitFor();
  eq(await group(page,'Trey').locator('.cm-flow-option').count(),2,`${tag}: Choose each: the Ox is offered`);
  eq(await group(page,'Trey').locator('.cm-flow-all').count(),1,`${tag}: with no All remaining of its own (Trey's row has one)`);
  eq(errors,[],`${tag}: no browser errors`);
  await context.close();
 }
}finally{await close();}
console.log(`board-trigger-paths: ${checks} checks passed -- six copies of one trigger ask Send all to one or Choose each first; all to one is a pick and Confirm, each is today's list; recipients under each player's name fold by their row or caret, in Focus and 3D (ROB-711).`);
