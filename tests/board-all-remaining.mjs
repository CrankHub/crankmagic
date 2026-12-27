/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* ALL REMAINING AND ALL MINE ON THE BOARD (ROB-702; Rob, 2026-12-26).
 *
 * Driven against the real engine: the page's socket is answered by applying what the board sends (game/engine/rules/turn.mjs,
 * resolveAwaiting) and sending the next view, so what lands is the game's, not the suite's guess.
 *
 * 1. Rob's table: Niv-Mizzet, Parun and Thought Reflection out, an instant that draws three -- six Niv-Mizzet triggers, each
 *    "1 damage to any target". In Focus and in 3D (at 1440x900, Focus also at 1280x720):
 *    - every target row carries "All remaining ×6" at the right end of its own row box;
 *    - one row sent the ordinary way (Trey) sends no "all", and the next question says ×5;
 *    - All remaining on Maya, Confirm: the pop-up asks "Are you sure you want to send all 5 remaining triggers at Maya?";
 *      Cancel goes back to the list, nothing sent and nothing aimed;
 *    - again, and Confirm: one answer, `allRemaining: true`; nothing more is asked, and the damage lands -- Trey 1, Maya 5
 *      (and the cast trigger's 2, aimed at her before).
 * 2. Proliferate across three players: a section for each, yours first, "All mine ×2" beside your name. Pressed, it picks
 *    your two creatures and nothing of anyone else's, nor your own player row (poison); pressed again, it takes them back.
 *    All mine, then Maya's creature by hand, Confirm: counters go on exactly those three.
 * 3. All theirs (Rob, 2026-12-26: "yes", a button for each opponent's section too). Maya with two creatures and poison, Trey
 *    with one: "All theirs ×2" beside Maya's name, "×1" beside Trey's, none in yours. Maya's picks her two creatures and
 *    not her poison, nor anything of yours or Trey's; pressed again, takes them back. All theirs on both and All mine, Confirm:
 *    a counter more on all five creatures, and nobody's poison moved. Focus and 3D at 1440x900, Focus at 1280x720.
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
const {browser,base,stub,close}=await openBrowser({name:'board-all-remaining',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};const ok=(c,m)=>{assert.ok(c,m);checks++;};
const fixtures={
 'Triple Peek':{types:['Instant'],manaCost:'{C}',spell:{id:'s',text:'Draw three cards.',targets:[],effects:[{effect:'draw',count:3}]}},
 'Spread':{types:['Sorcery'],manaCost:'{C}',spell:{id:'s',text:'Proliferate.',targets:[],effects:[{effect:'proliferate'}]}},
 'Grizzly Bears':{types:['Creature'],power:2,toughness:2,manaCost:'{1}{G}'},
 'Ironroot Ox':{types:['Creature'],power:3,toughness:3,manaCost:'{2}{G}'},
};
const ROB=0,MAYA=1,TREY=2;
const at=(c,label)=>{const o=c.options.find(x=>x.label===label);if(!o)throw new Error(`no option ${label}: ${c.options.map(x=>x.label)}`);return o.index;};
/* Six Niv-Mizzet triggers waiting for their targets; the cast trigger's two aimed at Maya, one by one. */
function nivTable(){
 const {state}=runScenario({name:'board-all-remaining',seats:3,setup:[
  {seat:ROB,zone:'battlefield',cards:['Niv-Mizzet, Parun','Thought Reflection','Wastes'],sick:true},{seat:ROB,zone:'hand',cards:['Triple Peek']}],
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
/* Proliferate with counters on creatures of all three players, and poison on Rob. */
function proliferateTable(mayaMore=false){
 const {state}=runScenario({name:'board-all-mine',seats:3,setup:[
  {seat:ROB,zone:'battlefield',cards:['Grizzly Bears','Ironroot Ox','Wastes'],sick:true},{seat:ROB,zone:'hand',cards:['Spread']},
  {seat:MAYA,zone:'battlefield',cards:mayaMore?['Grizzly Bears','Ironroot Ox']:['Grizzly Bears'],sick:true},{seat:TREY,zone:'battlefield',cards:['Ironroot Ox'],sick:true}],
  steps:[{tap:'Wastes'},{cast:'Spread'}]},catalog.definition,fixtures);
 const creatures=state.zones.battlefield.filter(id=>(state.objects[id].types??[]).includes('Creature'));
 creatures.forEach((id,i)=>{state.objects[id].counters={'+1/+1':1+(i%2)};});
 state.players[ROB].poison=1;
 if(mayaMore)state.players[MAYA].poison=1;
 return {state,creatures};
}
function viewed(state,revision){
 const v=structuredClone(sample);v.revision=revision;v.seat=ROB;v.seatId=ROB;v.state=projectFor(state,ROB);v.status='playing';
 v.decision=state.awaiting?describeDecision(state,awaitingChoice(state),null,v.state):null;return v;
}
async function open(state,mode,width,height){
 let revision=1;
 const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(mode=>{localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');},mode);
 const page=await context.newPage();page.setDefaultTimeout(15000);if(stub)await stub(page);
 const errors=[],sent=[];page.on('pageerror',e=>errors.push(e.message));
 const v=viewed(state,revision);
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const table={tableId:'allrem01',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===ROB?'human':'ai',you:p.playerId===ROB,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 /* The room, cut down: an answer is applied to the engine, and the next view goes back. */
 await page.routeWebSocket(/\/api\/tables\/allrem01\/connect$/,s=>{
  s.onMessage(m=>{const a=JSON.parse(m);sent.push(a);if(a.type!=='act'||a.kind!=='answer')return;
   resolveAwaiting(state,a.indices,a.amounts??null,null,a);revision+=1;s.send(JSON.stringify({type:'receipt',receipt:{actionId:a.actionId}}));s.send(JSON.stringify({type:'view',view:viewed(state,revision)}));});
  s.send(JSON.stringify({type:'view',view:v}));});
 await page.goto(`${base}/index.html#table?id=allrem01`);await page.locator('#cm-board').waitFor();
 return {page,context,errors,sent};
}
const shot=async(page,name)=>{if(process.env.UAT_SHOTS){mkdirSync(process.env.UAT_SHOTS,{recursive:true});await page.mouse.move(3,3);await page.screenshot({path:path.join(process.env.UAT_SHOTS,name+'.png')});}};
const settle=state=>{for(let n=0;n<200&&state.stack.length;n++){if(state.awaiting)throw new Error(`still asked ${state.awaiting.kind}`);passPriority(state,null);}};
const answers=sent=>sent.filter(m=>m.type==='act'&&m.kind==='answer');
const row=(page,name)=>page.locator('#cm-decision-slot .cm-flow-row').filter({has:page.locator('.cm-flow-option',{hasText:new RegExp(`^\\s*${name}\\s*$`)})});
try{
 for(const [mode,width,height] of [['focus',1440,900],['full',1440,900],['focus',1280,720]]){
  const tag=`${mode} ${width}x${height}`,state=nivTable();
  const {page,context,errors,sent}=await open(state,mode,width,height);
  /* ROB-711 asks the way first (Rob, 2026-12-27, yes to this change): Choose each is today's list. */
  await page.locator('#cm-decision-slot [data-action=board-flow-path][data-path=each]').click();
  await page.locator('#cm-decision-slot .cm-flow-row').first().waitFor();
  const rows=page.locator('#cm-decision-slot .cm-flow-row');
  eq(await rows.count(),4,`${tag}: four target rows, each with the button (the players and Niv-Mizzet)`);
  eq(await page.locator('#cm-decision-slot .cm-flow-all').allInnerTexts().then(t=>t.map(x=>x.replace(/\s+/g,' ').trim())),Array(4).fill('All remaining ×6'),`${tag}: each says All remaining ×6`);
  /* Right-justified inside its own row box, every one reachable: the button is what is at its own center. */
  for(let i=0;i<4;i++){
   /* The pop-up's own list scrolls; the name rows ROB-711 adds can put a row below its fold (Rob, 2026-12-27, yes to this change). */
   await rows.nth(i).scrollIntoViewIfNeeded();
   const r=await rows.nth(i).locator('.cm-flow-option').boundingBox(),a=await rows.nth(i).locator('.cm-flow-all').boundingBox();
   ok(a.x+a.width<=r.x+r.width+0.5 && r.x+r.width-(a.x+a.width)<=16 && a.y>=r.y-0.5 && a.y+a.height<=r.y+r.height+0.5,`${tag}: row ${i}'s button sits at the right end of its row box (${JSON.stringify({r,a})})`);
   const hit=await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('button')?.className||'',[a.x+a.width/2,a.y+a.height/2]);
   ok(/cm-flow-all/.test(hit),`${tag}: row ${i}'s button is what a press there reaches (${hit})`);
   const label=await rows.nth(i).locator('.cm-flow-option span').first().boundingBox();
   ok(label.x+label.width<=a.x,`${tag}: row ${i}'s name never runs under the button`);
  }
  await shot(page,`all-remaining-list-${mode}-${width}`);
  /* One sent the ordinary way. */
  await row(page,'Trey').locator('.cm-flow-option').click();
  await page.locator('[data-action=board-flow-confirm]').click();
  await page.locator('#cm-decision-slot .cm-flow-all >> text=×5').first().waitFor();
  eq(answers(sent).length,1,`${tag}: one answer sent`);eq(answers(sent)[0].allRemaining,undefined,`${tag}: and it is not "all"`);
  /* All remaining, Confirm, then Cancel: back to the list, nothing sent, nothing aimed. */
  await row(page,'Maya').locator('.cm-flow-all').click();
  eq((await page.locator('#cm-decision-slot .cm-flow-all-note').innerText()).replace(/\s+/g,' ').trim(),'All remaining ×5',`${tag}: the review says All remaining ×5`);
  await page.locator('[data-action=board-flow-confirm]').click();
  const q=page.locator('#cm-decision-slot .cm-flow-all-ask h2');
  eq((await q.innerText()).trim(),'Are you sure you want to send all 5 remaining triggers at Maya?',`${tag}: the pop-up asks, naming the target`);
  eq(await page.locator('#cm-decision-slot .cm-flow-all-ask [data-action=board-flow-all-confirm]').isVisible(),true,`${tag}: with Confirm`);
  await shot(page,`all-remaining-ask-${mode}-${width}`);
  await page.locator('[data-action=board-flow-all-cancel]').click();
  await page.locator('#cm-decision-slot .cm-flow-row').first().waitFor();
  eq(await rows.count(),4,`${tag}: Cancel goes back to the list`);
  eq(answers(sent).length,1,`${tag}: and sends nothing`);
  eq(state.stack.filter(e=>e.stage==='targeting').length,5,`${tag}: nothing aimed: five still wait`);
  /* Again, and Confirm: all five to Maya in one answer. */
  await row(page,'Maya').locator('.cm-flow-all').click();
  await page.locator('[data-action=board-flow-confirm]').click();
  await page.locator('[data-action=board-flow-all-confirm]').click();
  await page.waitForFunction(()=>!document.querySelector('#cm-decision-slot .cm-flow-row'));
  eq(answers(sent).length,2,`${tag}: one more answer`);eq(answers(sent)[1].allRemaining,true,`${tag}: it says all remaining`);
  eq(state.awaiting,null,`${tag}: nothing more is asked`);
  settle(state);
  eq(state.players.map(p=>p.life),[40,40-2-5,39],`${tag}: Trey takes 1; Maya the cast trigger's 2 and the five`);
  eq(errors,[],`${tag}: no browser errors`);
  await context.close();
 }

 for(const [mode,width,height] of [['focus',1440,900],['full',1440,900]]){
  const tag=`proliferate ${mode}`,{state,creatures}=proliferateTable();
  const [robBears,robOx,mayaBears,treyOx]=creatures;
  const robId=state.players[ROB].playerId;
  /* Spread, cast, resolves to the proliferate question. */
  for(let n=0;n<20&&!state.awaiting;n++)passPriority(state,null);
  eq(state.awaiting?.effect,'proliferate',`${tag}: the game asks proliferate`);
  const {page,context,errors,sent}=await open(state,mode,width,height);
  const sections=page.locator('#cm-decision-slot .cm-proliferate-options>.cm-target-controller');
  await sections.first().waitFor();
  eq(await sections.locator('h3>span').allInnerTexts(),['You','Maya','Trey'],`${tag}: a section for each player, yours first`);
  const mine=sections.first().locator('[data-action=board-all-mine]');
  eq((await mine.innerText()).replace(/\s+/g,' ').trim(),'All mine ×2',`${tag}: All mine ×2 beside your name`);
  eq(await sections.nth(1).locator('[data-action=board-all-mine]').count()+await sections.nth(2).locator('[data-action=board-all-mine]').count(),0,`${tag}: only your section has it`);
  const h=await sections.first().locator('h3').boundingBox(),m=await mine.boundingBox(),firstCard=await sections.first().locator('.v-button[data-action^=board-option]').first().boundingBox();
  ok(m.y>=h.y-0.5&&m.y+m.height<=h.y+h.height+0.5&&m.y+m.height<=firstCard.y+0.5,`${tag}: on the line of your name, above your cards`);
  await mine.click();
  eq(await mine.getAttribute('aria-pressed'),'true',`${tag}: pressed`);
  const pickedNow=await page.$$eval('#cm-decision-slot .is-picked[data-index]',bs=>bs.map(b=>Number(b.dataset.index)));
  const choice=awaitingChoice(state),idx=id=>choice.options.find(o=>o.cardId===id).index,robRow=choice.options.find(o=>o.playerId===robId)?.index;
  eq(pickedNow.sort(),[idx(robBears),idx(robOx)].sort(),`${tag}: exactly your two creatures picked: none of Maya's or Trey's, not your poison`);
  ok(robRow!==undefined,`${tag}: (your player row, poison, is on offer and was left alone)`);
  await shot(page,`all-mine-${mode}-${width}`);
  await mine.click();
  eq(await page.locator('#cm-decision-slot .is-picked[data-index]').count(),0,`${tag}: pressed again, taken back`);
  await mine.click();
  await page.locator(`#cm-decision-slot [data-action=board-option][data-index="${idx(mayaBears)}"]`).click();
  await page.locator('#cm-decision-slot [data-action=board-confirm]').click();
  await page.waitForFunction(()=>!document.querySelector('#cm-decision-slot .cm-proliferate-options'));
  eq(answers(sent).at(-1).indices.slice().sort(),[idx(robBears),idx(robOx),idx(mayaBears)].sort(),`${tag}: the answer is your two and Maya's`);
  eq([robBears,robOx,mayaBears,treyOx].map(id=>state.objects[id].counters['+1/+1']),[2,3,2,2],`${tag}: a counter more on exactly those three`);
  eq(state.players[ROB].poison,1,`${tag}: your poison is as it was`);
  eq(errors,[],`${tag}: no browser errors`);
  await context.close();
 }

 for(const [mode,width,height] of [['focus',1440,900],['full',1440,900],['focus',1280,720]]){
  const tag=`all theirs ${mode} ${width}x${height}`,{state,creatures}=proliferateTable(true);
  const [robBears,robOx,mayaBears,mayaOx,treyOx]=creatures;
  const mayaId=state.players[MAYA].playerId;
  for(let n=0;n<20&&!state.awaiting;n++)passPriority(state,null);
  eq(state.awaiting?.effect,'proliferate',`${tag}: the game asks proliferate`);
  const {page,context,errors,sent}=await open(state,mode,width,height);
  const sections=page.locator('#cm-decision-slot .cm-proliferate-options>.cm-target-controller');
  await sections.first().waitFor();
  eq(await sections.locator('h3>span').allInnerTexts(),['You','Maya','Trey'],`${tag}: a section for each player, yours first`);
  const maya=sections.nth(1).locator('[data-action=board-all-theirs]'),trey=sections.nth(2).locator('[data-action=board-all-theirs]'),mine=sections.first().locator('[data-action=board-all-mine]');
  eq((await maya.innerText()).replace(/\s+/g,' ').trim(),'All theirs ×2',`${tag}: All theirs ×2 beside Maya's name`);
  eq((await trey.innerText()).replace(/\s+/g,' ').trim(),'All theirs ×1',`${tag}: All theirs ×1 beside Trey's name`);
  eq(await sections.first().locator('[data-action=board-all-theirs]').count(),0,`${tag}: none in your section`);
  eq(await maya.getAttribute('aria-label'),"All theirs: select all 2 of Maya's permanents",`${tag}: it says whose`);
  for(const [i,b] of [[1,maya],[2,trey]]){
   const h=await sections.nth(i).locator('h3').boundingBox(),m=await b.boundingBox(),first=await sections.nth(i).locator('.v-button[data-action^=board-option]').first().boundingBox();
   ok(m.y>=h.y-0.5&&m.y+m.height<=h.y+h.height+0.5&&m.y+m.height<=first.y+0.5&&m.x+m.width<=h.x+h.width+0.5,`${tag}: section ${i}'s on the line of the name, inside it, above the cards`);
  }
  await maya.click();
  eq(await maya.getAttribute('aria-pressed'),'true',`${tag}: Maya's pressed`);
  eq(await trey.getAttribute('aria-pressed'),'false',`${tag}: Trey's not`);
  const choice=awaitingChoice(state),idx=id=>choice.options.find(o=>o.cardId===id).index,mayaRow=choice.options.find(o=>o.playerId===mayaId)?.index;
  const pickedNow=await page.$$eval('#cm-decision-slot .is-picked[data-index]',bs=>bs.map(b=>Number(b.dataset.index)));
  eq(pickedNow.sort(),[idx(mayaBears),idx(mayaOx)].sort(),`${tag}: exactly Maya's two creatures: none of yours or Trey's, not her poison`);
  ok(mayaRow!==undefined,`${tag}: (Maya's player row, poison, is on offer and was left alone)`);
  await shot(page,`all-theirs-${mode}-${width}`);
  await maya.click();
  eq(await page.locator('#cm-decision-slot .is-picked[data-index]').count(),0,`${tag}: pressed again, taken back`);
  await maya.click();await trey.click();await mine.click();
  eq((await page.$$eval('#cm-decision-slot .is-picked[data-index]',bs=>bs.map(b=>Number(b.dataset.index)))).sort(),creatures.map(idx).sort(),`${tag}: both All theirs and All mine pick all five creatures`);
  await page.locator('#cm-decision-slot [data-action=board-confirm]').click();
  await page.waitForFunction(()=>!document.querySelector('#cm-decision-slot .cm-proliferate-options'));
  eq(answers(sent).at(-1).indices.slice().sort(),creatures.map(idx).sort(),`${tag}: the answer is the five creatures`);
  eq([robBears,robOx,mayaBears,mayaOx,treyOx].map(id=>state.objects[id].counters['+1/+1']),[2,3,2,3,2],`${tag}: a counter more on each`);
  eq([state.players[ROB].poison,state.players[MAYA].poison],[1,1],`${tag}: nobody's poison moved`);
  eq(errors,[],`${tag}: no browser errors`);
  await context.close();
 }
}finally{await close();}
console.log(`board-all-remaining: ${checks} checks passed -- All remaining sends every unaimed Niv-Mizzet trigger at one target after its are-you-sure (Cancel sends nothing), All mine picks only your own permanents in proliferate and All theirs only that opponent's, in Focus and 3D (ROB-702).`);
