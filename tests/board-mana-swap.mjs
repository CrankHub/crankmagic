/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* REPLACING ONE SOURCE'S MANA ON THE CONFIRM SCREEN (Rob, 2026-12-21: "I want to be able to click that swamp in the confirm
   screen, press replace. Then on my battlefield, tap the basic mana, then tap the signet to spend that basic mana ... which would
   then be ... auto-assigned"). A real engine game behind the board: Night Bear ({1}{B}) in hand, two Swamps, an Island and a Dimir
   Signet. The room asks which sources pay; the Swamp's row ends in Replace, which backs the question out (nothing tapped), puts
   a bar, and leaves the battlefield usable: the Island and then the Signet are tapped by hand, its button casts it again, and it
   is paid from the pool -- both Swamps still untapped. And from priority (one way to pay, nothing sent yet), Replace just closes
   the pop-up; the bar's Cancel puts it away. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {openBrowser,ROOT} from './uat/browser-runner.mjs';
import {loadCardIndex} from '../game/tools/engine-cards.mjs';
import {runScenario} from '../game/engine/cards/scenario.mjs';
import {legalActions,applyAction,manaSources} from '../game/engine/rules/actions.mjs';
import {awaitingChoice} from '../game/engine/rules/turn.mjs';
import {describeDecision} from '../game/room/decision.mjs';
import {projectFor} from '../game/engine/projection.mjs';
const {browser,base,stub,close}=await openBrowser({name:'board-mana-swap',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};const ok=(c,m)=>{assert.ok(c,m);checks++;};
const fixtures={'Night Bear':{types:['Creature'],power:2,toughness:2,manaCost:'{1}{B}'},'Grizzly Bears':{types:['Creature'],power:2,toughness:2,manaCost:'{1}{G}'}};
const game=(lands,hand='Night Bear',theirs=['Forest'])=>runScenario({name:'Mana swap',pooledTaps:true,xTaps:true,setup:[
 {seat:0,zone:'hand',cards:[hand]},{seat:0,zone:'battlefield',cards:lands},{seat:1,zone:'battlefield',cards:theirs}],steps:[]},catalog.definition,fixtures).state;
function viewed(state,revision){
 const v=structuredClone(sample);v.revision=revision;v.seat=0;v.state=projectFor(state,0);v.status='playing';v.manaSources=manaSources(state,0);
 const actions=state.awaiting?null:legalActions(state,0);
 const choice=awaitingChoice(state) || {id:`priority:${revision}`,kind:'priority',mode:'one',min:1,max:1,options:actions.map((a,index)=>({index,label:a.label || a.kind,cardId:a.objectId,act:a.kind}))};
 v.decision=describeDecision(state,choice,actions,v.state);
 /* The room's word on how its own cast's question is canceled (game/room/room.mjs, withCancel). */
 if(state.awaiting)v.decision.cancel={way:'back-out'};
 return {v,actions};
}
async function open(v,width,height,mode='focus'){
 const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(mode=>{localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');},mode);
 const page=await context.newPage();page.setDefaultTimeout(15000);if(stub)await stub(page);
 const errors=[],sent=[];let socket;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const table={tableId:'swap01',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===0?'human':'ai',you:p.playerId===0,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 await page.routeWebSocket(/\/api\/tables\/swap01\/connect$/,s=>{socket=s;s.onMessage(m=>sent.push(JSON.parse(m)));s.send(JSON.stringify({type:'view',view:v}));});
 await page.goto(`${base}/index.html#table?id=swap01`);await page.locator('#cm-board').waitFor();
 return {page,context,errors,sent,feed:next=>socket.send(JSON.stringify({type:'view',view:next}))};
}
const shot=async(page,name)=>{if(process.env.UAT_SHOTS){mkdirSync(process.env.UAT_SHOTS,{recursive:true});await page.mouse.move(3,3);await page.screenshot({path:path.join(process.env.UAT_SHOTS,name+'.png')});}};
const named=(state,name)=>Object.entries(state.objects).filter(([,o])=>o.card===name && o.controller===0).map(([id])=>Number(id));
const acts=sent=>sent.filter(s=>s.type==='act');
/* A double click where the card really is, after a hit test: Playwright's own dblclick scrolls the mat inside its clipped region
   first, which proves no reach (the drawer then sat over it). The card must be the topmost thing at its center. */
const tapAt=async(page,id)=>{
 const at=await page.evaluate(id=>{const el=document.querySelector(`#cm-board .cm-bcard[data-card="${id}"]`);if(!el)return null;const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:el.contains(document.elementFromPoint(x,y))};},id);
 ok(at?.hit,`card ${id} is on top at its center, so a player can press it`);
 await page.mouse.dblclick(at.x,at.y);
};
const nextAct=async(sent,n)=>{for(let i=0;i<100 && acts(sent).length<n;i++)await new Promise(r=>setTimeout(r,20));return acts(sent)[n-1];};
try{
 /* Focus and 3D, the two views there are (ROB-673: the Table view goes). */
 for(const [mode,width,height] of [['focus',1280,720],['full',1280,720],['focus',1920,1080],['full',1920,1080]]){
  /* From the room's payment question: Replace backs it out, the Island and the Signet are tapped by hand, Continue pays from the pool. */
  const state=game(['Swamp','Swamp','Island','Dimir Signet']);
  const [bear]=named(state,'Night Bear'),swamps=named(state,'Swamp'),[island]=named(state,'Island'),[signet]=named(state,'Dimir Signet');
  let {v,actions}=viewed(state,1);
  const {page,context,errors,sent,feed}=await open(v,width,height,mode);
  await page.locator(`[data-action=board-choose][data-card="${bear}"]`).first().click();
  await page.locator('[data-action=board-flow-confirm]').click();
  const cast=actions[(await nextAct(sent,1)).indices[0]];eq(cast.kind,'cast','the cast is sent from priority');
  const asked=structuredClone(state);applyAction(asked,0,cast);
  const cost=viewed(asked,2).v;eq(cost.decision.cost,'mana','the room asks which sources pay');feed(cost);
  await page.waitForFunction(()=>document.querySelector('#cm-board-decision')?.dataset.choiceId?.startsWith('choose-cost:'));
  const buttons=page.locator('[data-action=board-flow-choice]');
  let guard=0;while(await buttons.count()){ok(++guard<10,'a finite mana sequence');await buttons.first().click();}
  const rows=page.locator('li.cm-flow-swappable');
  ok(await rows.count()>=1,'each source on the confirm screen is a row that can be changed');
  eq(await page.locator('li.cm-flow-swappable [data-action=board-flow-swap]').count(),await rows.count(),'each ends in its own Replace');
  const swampRow=rows.filter({hasText:'Swamp'}).first(),replace=swampRow.locator('[data-action=board-flow-swap]');
  ok(/^Replace Swamp/.test(await replace.getAttribute('aria-label')),'Replace names the source it replaces');
  /* On the row's own line, at its end: no line of its own beneath (Rob, 2026-12-22: "The design doesn't make sense"). */
  {const r=await swampRow.boundingBox(),x=await replace.boundingBox();
   ok(x.y>=r.y-0.5 && x.y+x.height<=r.y+r.height+0.5,`Replace sits inside its row (${Math.round(x.y)}..${Math.round(x.y+x.height)} in ${Math.round(r.y)}..${Math.round(r.y+r.height)})`);
   ok(x.x+x.width>=r.x+r.width-24,'at the row\'s end');ok(x.height>=24,'a target big enough to press');}
  await swampRow.hover();
  await shot(page,`mana-swap-replace-${mode}-${width}`);
  await replace.click();
  /* The Island could pay in its place (ROB-735), so Replace lists it, and tapping by hand after it. */
  await page.locator('.cm-pay-others [data-hand=true]').click();
  await page.waitForTimeout(40);
  eq(sent.filter(s=>s.type==='cancel').map(s=>s.choiceId),[cost.decision.id],'Replace backs the room\'s payment question out');
  eq(acts(sent).length,1,'and answers nothing');
  /* The room puts the card back and gives priority again (nothing was tapped). */
  ({v,actions}=viewed(state,3));feed(v);
  const bar=page.locator('#cm-mana-swap');await bar.waitFor();
  ok(/^Replacing Swamp/.test(await bar.getAttribute('aria-label')),`the bar says what is replaced (${await bar.getAttribute('aria-label')})`);
  ok(/Swamp/.test(await bar.locator('.cm-mana-swap-what').innerText()),'and shows the source');
  eq(await page.locator('.cm-required-popup').count(),0,'no pop-up covers the battlefield');
  eq(await page.locator('#cm-actions-drawer.is-open').count(),0,'the Actions drawer steps aside: it lay over your lands');
  /* One slim line in the pass's place at the top of the table: the pass would empty the pool. */
  eq(await page.locator('[data-action=board-pass]').count(),0,'the pass gives way to it while you tap');
  {const r=await bar.boundingBox();
   ok(r.height<=64,`the bar is one line (${Math.round(r.height)}px tall)`);ok(r.width<=560,`and only as wide as it needs (${Math.round(r.width)}px)`);
   ok(r.y<height/3,`at the top of the table (top ${Math.round(r.y)})`);ok(r.x>=0 && r.x+r.width<=width,'inside the window');
   const hand=await page.locator('.cm-stage-hand').first().boundingBox().catch(()=>null);
   if(hand)ok(r.y+r.height<=hand.y || r.y>=hand.y+hand.height,'clear of the hand');}
  ok((await bar.locator('.cm-mana-swap-pool').getAttribute('class')).includes('is-empty'),'the pool starts empty');
  const tapByHand=async(id,revision,n)=>{
   await tapAt(page,id);
   const sentAct=await nextAct(sent,n);ok(sentAct,`a double click taps ${state.objects[id].card}`);
   const a=actions[sentAct.indices[0]];eq([a.kind,a.objectId],['activate-mana',id],`and taps that very ${state.objects[id].card} for mana`);
   applyAction(state,0,a);({v,actions}=viewed(state,revision));feed(v);
   await page.waitForTimeout(120);
  };
  await tapByHand(island,4,2);
  ok(await bar.isVisible(),'the bar stays while the Island floats');
  await tapByHand(signet,5,3);
  ok(/^Your pool: /.test(await bar.locator('.cm-mana-swap-pool').getAttribute('aria-label')),'the bar shows what floats');
  eq(await page.locator('#cm-mana-swap .cm-mana-swap-pool .cm-mana, #cm-mana-swap .cm-mana-swap-pool [class*=mana]').count()>0,true,'as mana symbols');
  await shot(page,`mana-swap-bar-${mode}-${width}`);
  const go=page.locator('[data-action=board-swap-continue]');
  eq((await go.innerText()).trim(),'Cast Night Bear','the bar\'s button says what it does');
  await go.click();
  /* The pool pays it all and nothing else was picked: the button casts it, with no empty confirm screen between. */
  const again=actions[(await nextAct(sent,4)).indices[0]];eq([again.kind,again.objectId],['cast',bear],'Cast Night Bear sends the cast again');
  eq(await page.locator('#cm-mana-swap').count(),0,'and puts the bar away');
  applyAction(state,0,again);
  eq(awaitingChoice(state),null,'paid from the pool, nothing more is asked');
  eq(state.stack.at(-1)?.name,'Night Bear','Night Bear is on the stack');
  eq(swamps.map(id=>state.objects[id].tapped===true),[false,false],'and both Swamps are still untapped');
  /* The room's answer: the cast is on the stack, the pop-up gone, and the Actions drawer Replace tucked away is back. */
  ({v,actions}=viewed(state,6));feed(v);
  await page.waitForFunction(()=>document.querySelector('#cm-actions-drawer')?.classList.contains('is-open'),null,{timeout:3000}).catch(()=>{});
  eq(await page.locator('#cm-actions-drawer.is-open').count(),1,'and the Actions drawer comes back');
  eq(errors,[],`${mode} ${width}: no browser errors`);
  await context.close();
 }
 /* From priority, one way to pay (the Swamp and the Island), nothing sent yet: Replace closes the pop-up and sends nothing; the
    bar's Cancel puts it away. */
 {
  const state=game(['Swamp','Island','Dimir Signet']),[bear]=named(state,'Night Bear');
  const {v}=viewed(state,1),{page,context,errors,sent}=await open(v,1280,720);
  await page.locator(`[data-action=board-choose][data-card="${bear}"]`).first().click();
  await page.locator('[data-action=board-flow-confirm]').waitFor();
  const rows=page.locator('li.cm-flow-swappable');
  eq(await rows.count(),2,'the one way to pay lists its two sources, each a row that can be changed');
  await rows.filter({hasText:'Swamp'}).first().locator('[data-action=board-flow-swap]').click();
  await page.locator('#cm-mana-swap').waitFor();
  eq(sent.length,0,'Replace before anything is sent sends nothing');
  eq(await page.locator('.cm-required-popup').count(),0,'and closes the pop-up');
  await page.locator('[data-action=board-swap-cancel]').click();
  eq(await page.locator('#cm-mana-swap').count(),0,'Cancel puts the bar away');
  eq(await page.locator('#cm-actions-drawer.is-open').count(),1,'and the Actions drawer comes back');
  eq(errors,[],'priority Replace: no browser errors');
  await context.close();
 }
 /* A spell's target, picked before the payment question, is picked again for the player after the swap: Doom Blade at the Bears,
    the Swamp replaced by the Island and the Signet, and its button casts it at the Bears with no screen between. */
 {
  const state=game(['Swamp','Swamp','Island','Dimir Signet'],'Doom Blade',['Llanowar Elves','Grizzly Bears']);
  const [blade]=named(state,'Doom Blade'),[island]=named(state,'Island'),[signet]=named(state,'Dimir Signet'),swamps=named(state,'Swamp');
  const bears=Number(Object.entries(state.objects).find(([,o])=>o.card==='Grizzly Bears')[0]);
  let {v,actions}=viewed(state,1);
  const {page,context,errors,sent,feed}=await open(v,1280,720);
  await page.locator(`[data-action=board-choose][data-card="${blade}"]`).first().click();
  await page.locator('[data-action=board-flow-choice]').filter({hasText:'Grizzly Bears'}).click();
  await page.locator('[data-action=board-flow-confirm]').click();
  const cast=actions[(await nextAct(sent,1)).indices[0]];eq(cast.targets?.[0]?.id ?? cast.targets?.[0]?.[0]?.id,bears,'Doom Blade is sent at the Bears');
  const asked=structuredClone(state);applyAction(asked,0,cast);feed(viewed(asked,2).v);
  await page.waitForFunction(()=>document.querySelector('#cm-board-decision')?.dataset.choiceId?.startsWith('choose-cost:'));
  const buttons=page.locator('[data-action=board-flow-choice]');
  let guard=0;while(await buttons.count()){ok(++guard<10,'a finite mana sequence');await buttons.first().click();}
  await page.locator('li.cm-flow-swappable').filter({hasText:'Swamp'}).first().locator('[data-action=board-flow-swap]').click();
  await page.locator('.cm-pay-others [data-hand=true]').click();
  ({v,actions}=viewed(state,3));feed(v);await page.locator('#cm-mana-swap').waitFor();
  let n=1;
  for(const [id,revision] of [[island,4],[signet,5]]){
   await tapAt(page,id);
   const a=actions[(await nextAct(sent,++n)).indices[0]];eq([a.kind,a.objectId],['activate-mana',id],`${state.objects[id].card} tapped by hand`);
   applyAction(state,0,a);({v,actions}=viewed(state,revision));feed(v);await page.waitForTimeout(120);
  }
  await page.locator('[data-action=board-swap-continue]').click();
  const again=actions[(await nextAct(sent,++n)).indices[0]];
  eq([again.kind,again.objectId,again.targets?.[0]?.id ?? again.targets?.[0]?.[0]?.id],['cast',blade,bears],'its button casts Doom Blade at the Bears again, the target picked for the player');
  applyAction(state,0,again);
  eq(awaitingChoice(state),null,'paid from the pool, nothing more is asked');
  eq(swamps.map(id=>state.objects[id].tapped===true),[false,false],'and both Swamps are still untapped');
  eq(errors,[],'target replay: no browser errors');
  await context.close();
 }
}finally{await close();}
console.log(`board-mana-swap: ${checks} checks passed`);
