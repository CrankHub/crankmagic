/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* PAYING MANA ON ONE SCREEN (ROB-735, the December 28 playtest's B1: "Paying mana is asked source by source, with no question").
   A real engine game behind the real board: every press goes to the engine and its answer comes back as the room's view.

   1. A cast shows its cost and the sources the engine suggests, and one Confirm casts it.
   2. Replace on a source changes that source and keeps the rest, sending nothing; it is not offered on identical lands, nor
      where nothing else could pay. Tapping by hand (ROB-672, Rob, 2026-12-21) is still there, and what the rest was paid with
      is kept when the cast is taken again.
   3. An ability's cost and "Pay {2}: choose the mana" (Dawn of Hope) are the same panel.

   UAT_SHOTS=<dir> writes the pictures. */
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
const {browser,base,stub,close}=await openBrowser({name:'board-pay-panel',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};const ok=(c,m)=>{assert.ok(c,m);checks++;};
const fixtures={'Heal Three':{types:['Instant'],manaCost:'{W}',colors:['W'],spell:{id:'s',text:'You gain 3 life.',targets:[],effects:[{effect:'gainLife',amount:3}]}}};
const game=(lands,hand,{theirs=['Forest'],steps=[],more={}}={})=>runScenario({name:'Pay panel',pooledTaps:true,xTaps:true,abilityTaps:true,abilityManaTaps:true,...more,setup:[
 {seat:0,zone:'hand',cards:hand},{seat:0,zone:'battlefield',cards:lands},{seat:1,zone:'battlefield',cards:theirs}],steps},catalog.definition,fixtures).state;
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
 const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(mode=>{localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');},mode);
 const page=await context.newPage();page.setDefaultTimeout(15000);if(stub && process.env.UAT_ART!=='live')await stub(page);
 const errors=[],sent=[];let revision=1,now=viewed(state,revision),failed=null;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const v=now.v,table={tableId:'paypanel01',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===0?'human':'ai',you:p.playerId===0,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 await page.routeWebSocket(/\/api\/tables\/paypanel01\/connect$/,s=>{
  s.onMessage(m=>{const said=JSON.parse(m);if(!['act','cancel'].includes(said.type))return;sent.push(said);
   try{if(said.type==='cancel')cancelAwaiting(state);else if(state.awaiting)resolveAwaiting(state,said.indices);else applyAction(state,0,now.actions[said.indices[0]]);}catch(error){failed=error;return;}
   now=viewed(state,++revision);s.send(JSON.stringify({type:'view',view:now.v}));});
  s.send(JSON.stringify({type:'view',view:now.v}));});
 await page.goto(`${base}/index.html#table?id=paypanel01`);await page.locator('#cm-board').waitFor();
 if(width<500){const rail=page.locator('[data-action=board-stage-rail][aria-expanded=false]:not([disabled])');if(await rail.count())await rail.click();}
 let presses=0;
 const press=async at=>{await (typeof at==='string'?page.locator(at).first():at.first()).click();presses++;await page.waitForTimeout(80);if(failed)throw failed;};
 return {page,context,errors,sent,press,presses:()=>presses,acts:()=>sent.filter(s=>s.type==='act')};
}
const shot=async(page,name)=>{if(process.env.UAT_SHOTS){mkdirSync(process.env.UAT_SHOTS,{recursive:true});await page.mouse.move(3,3);await page.waitForTimeout(500);await page.screenshot({path:path.join(process.env.UAT_SHOTS,name+'.png')});}};
const named=(state,name)=>Object.entries(state.objects).filter(([,o])=>o.card===name && o.controller===0).map(([id])=>Number(id));
const offer=id=>`[data-action=board-choose][data-card="${id}"]`,CONFIRM='[data-action=board-flow-confirm]',ROWS='#cm-board-decision .cm-choice-review li[data-kind=mana-source]';
const texts=async(t,at=ROWS)=>(await t.page.locator(at).allInnerTexts()).map(x=>x.replace(/\s*\n\s*Replace$/,'').trim());
const cost=async t=>await t.page.locator('.cm-flow-cost').count() ? t.page.locator('.cm-flow-cost').getAttribute('aria-label') : null;
const swap=(t,name)=>t.page.locator(ROWS).filter({hasText:name}).locator('.cm-flow-swap');
const tapped=state=>Object.values(state.objects).filter(o=>o.zone==='battlefield' && o.controller===0 && o.tapped).map(o=>o.card).sort();
/* The panel fits the window: nothing of it outside, nothing in it scrolled, no control small or cut off. */
const fits=async(t,what)=>{const bad=await t.page.evaluate(()=>{const p=document.querySelector('#cm-board-decision'),r=p.getBoundingClientRect(),out=[];
 if(r.left<0 || r.top<0 || r.right>innerWidth+1 || r.bottom>innerHeight+1)out.push('outside the window');
 for(const el of [p,...p.querySelectorAll('.cm-board-options')])if(el.scrollHeight>el.clientHeight+1 || el.scrollWidth>el.clientWidth+1)out.push(`scrolls: ${el.className}`);
 for(const el of p.querySelectorAll('button')){const b=el.getBoundingClientRect();if(b.width<24 || b.height<24)out.push(`small: ${el.innerText}`);if(b.left<r.left || b.right>r.right || b.bottom>r.bottom)out.push(`cut off: ${el.innerText}`);}
 for(const el of p.querySelectorAll('span'))if(el.innerText && parseFloat(getComputedStyle(el).fontSize)<10)out.push(`tiny: ${el.innerText}`);
 return out;});eq(bad,[],`${what}: fits`);};
try{
 for(const size of [{width:1600,height:900},{width:390,height:844}]){const at=`at ${size.width}`;
  {/* 1. several ways to pay: the first panel has the cost and the suggestion, and one Confirm casts it. */
   const state=game(['Forest','Island','Plains','Forest'],['Reclamation Sage']),t=await sit(state,size),[sage]=named(state,'Reclamation Sage');
   await t.press(offer(sage));
   eq(await cost(t),'Cost {2}{G}, paid in full',`${at}: the cost in full`);
   eq(await texts(t),['Forest ×2','Island'],`${at}: the suggested sources`);
   eq(tapped(state),[],`${at}: nothing is tapped before Confirm`);await fits(t,`${at}, cast`);
   await t.press(CONFIRM);
   eq(t.presses(),2,`${at}: two presses cast a creature with the suggested payment`);
   eq([state.stack.length,tapped(state)],[1,['Forest','Forest','Island']],`${at}: cast, with what was shown`);eq(t.errors,[],'no page errors');await t.context.close();}
  {/* 2. Replace: that source, the rest kept, nothing sent. */
   const state=game(['Forest','Island','Plains','Forest'],['Reclamation Sage']),t=await sit(state,size),[sage]=named(state,'Reclamation Sage');
   await t.press(offer(sage));const sent=t.sent.length;
   await t.press(swap(t,'Island'));eq(await texts(t,'.cm-pay-others [data-action=board-pay-with]'),['Plains'],`${at}: what else could pay`);eq(await t.page.locator('.cm-pay-others [data-hand=true]').count(),1,`${at}: and tapping by hand`);await fits(t,`${at}, replacing`);
   await t.press('.cm-pay-others button');
   eq(await texts(t),['Forest ×2','Plains'],`${at}: one source changed, the rest kept`);eq(t.sent.length,sent,`${at}: Replace sends nothing`);
   await t.press(CONFIRM);
   eq(t.presses(),4,`${at}: two more presses change one source`);
   eq(tapped(state),['Forest','Forest','Plains'],`${at}: paid as shown`);eq(t.errors,[],'no page errors');await t.context.close();}
  {/* 3. Dawn of Hope's {2}, in the same panel. */
   const state=game(['Dawn of Hope','Plains','Plains','Island','Wastes','Forest'],['Heal Three'],{steps:[{tap:'Plains'},{cast:'Heal Three'},{resolve:true},{resolve:true}]}),t=await sit(state,size);
   await t.press('#cm-board-decision [data-action=board-flow-choice]');await t.press(CONFIRM);
   eq([await cost(t),await texts(t)],['Cost {2}, paid in full',['Plains','Island']],`${at}: an ability's cost, the same panel`);await fits(t,`${at}, ability`);
   await t.press(swap(t,'Island'));eq(await texts(t,'.cm-pay-others button'),['Wastes','Forest'],`${at}: what else could pay {2}`);
   await t.press(t.page.locator('.cm-pay-others button').filter({hasText:'Forest'}));
   eq(await texts(t),['Plains','Forest'],`${at}: one source changed`);await t.press(CONFIRM);
   eq(tapped(state),['Forest','Plains','Plains'],`${at}: {2} paid as shown`);eq(t.errors,[],'no page errors');await t.context.close();}
 }
 {/* One way to pay: the same rows and cost, and no Replace on lands that are all alike. */
  const state=game(['Forest','Forest','Forest','Forest'],['Reclamation Sage']),t=await sit(state),[sage]=named(state,'Reclamation Sage');
  await t.press(offer(sage));
  eq([await cost(t),await texts(t)],['Cost {2}{G}',['Forest ×3']],'one way to pay: its cost and sources');
  eq(await t.page.locator('.cm-flow-swap').count(),0,'no Replace on identical lands');
  await t.press(CONFIRM);eq([t.presses(),state.stack.length],[2,1],'two presses');eq(t.errors,[],'no page errors');await t.context.close();}
 {/* Tapping by hand (ROB-672) stays, and is one press where it is the only other way: a Signet is never in the room's ways. */
  const state=game(['Forest','Forest','Forest','Simic Signet'],['Reclamation Sage']),t=await sit(state),[sage]=named(state,'Reclamation Sage');
  await t.press(offer(sage));eq(await texts(t),['Forest ×3'],'the lands pay');
  await t.press('.cm-flow-swap');eq(await t.page.locator('#cm-mana-swap').count(),1,'Replace goes to the table, as before');
  eq([state.stack.length,tapped(state)],[0,[]],'nothing cast or tapped by it');eq(t.errors,[],'no page errors');await t.context.close();}
 {/* A target picked first is shown beside the payment, so the one Confirm shows the whole cast; Back returns to the target. */
  const state=game(['Mountain','Forest','Plains','Mountain'],['Naturalize'],{theirs:['Sol Ring','Mind Stone']}),t=await sit(state),[spell]=named(state,'Naturalize');
  await t.press(offer(spell));
  await t.press(t.page.locator('[data-action=board-flow-choice]').filter({hasText:'Sol Ring'}));
  ok(/Sol Ring/.test(await t.page.locator('#cm-board-decision .cm-choice-review').innerText()),'the target is in the payment panel');
  /* This page has no record of Naturalize, so its cost is not known: the mana spent is never called the cost. */
  eq(await cost(t),'Paying {R}{G}, paid in full','what is spent, said as that');
  await t.press('[data-action=board-pay-back]');
  eq(await t.page.locator('[data-action=board-flow-choice]').count(),2,'Back asks the target again');eq([state.stack.length,tapped(state)],[0,[]],'and nothing was paid');
  await t.press(t.page.locator('[data-action=board-flow-choice]').filter({hasText:'Mind Stone'}));await t.press(CONFIRM);
  eq(state.stack.length,1,'then cast');eq(t.errors,[],'no page errors');await t.context.close();}
 {/* A dear cast from many kinds of land, on a phone: every row, and Confirm, in the window. */
  const state=game(['Plains','Island','Swamp','Mountain','Forest','Wastes','Forest','Island'],['Colossal Dreadmaw']),t=await sit(state,{width:390,height:844}),[big]=named(state,'Colossal Dreadmaw');
  await t.press(offer(big));await shot(t.page,'b1-crowded-390-after');await fits(t,'six mana on a phone');
  await t.press('.cm-flow-swap');await shot(t.page,'b1-crowded-replace-390-after');await fits(t,'six mana on a phone, replacing');eq(t.errors,[],'no page errors');await t.context.close();}
 {/* Replaced by hand: the sources left alone still pay when the cast is taken again. */
  const state=game(['Forest','Island','Plains','Forest'],['Reclamation Sage']),t=await sit(state),[sage]=named(state,'Reclamation Sage'),[plains]=named(state,'Plains');
  await t.press(offer(sage));await t.press(swap(t,'Island'));await t.press('.cm-pay-others [data-hand=true]');
  await t.page.locator('#cm-mana-swap').waitFor();
  const at=await t.page.locator(`#cm-board .cm-bcard[data-card="${plains}"]`).first().boundingBox();
  await t.page.mouse.dblclick(at.x+at.width/2,at.y+at.height/2);await t.page.waitForTimeout(300);
  eq(tapped(state),['Plains'],'the Plains is tapped by hand');
  await t.press('[data-action=board-swap-continue]');
  eq(await texts(t),['Forest ×2'],'both Forests still pay the rest');
  ok(/Your pool/.test(await t.page.locator('.cm-choice-review').innerText()),'beside the mana in the pool');
  await t.press(CONFIRM);eq([state.stack.length,tapped(state)],[1,['Forest','Forest','Plains']],'and the Island is left');eq(t.errors,[],'no page errors');await t.context.close();}
 {/* Cancel at the payment gives the cast back whole. */
  const state=game(['Forest','Island','Plains','Forest'],['Reclamation Sage']),t=await sit(state),[sage]=named(state,'Reclamation Sage');
  await t.press(offer(sage));await t.press('[data-action=board-flow-cancel]');
  eq([state.awaiting ?? null,state.stack.length,tapped(state),state.objects[sage].zone],[null,0,[],'hand'],'Cancel: nothing cast, nothing tapped');await t.context.close();}
 {/* A source that asks a price (ROB-730: a pain land, Mana Confluence), in a table's new matches: the price of the way shown is on the
     panel before Confirm, it changes with the source Replace puts in, and what is paid is what was shown. */
  const state=game(['Mana Confluence','Caves of Koilos','Forest'],["Night's Whisper"],{more:{pricedTaps:true,xReduced:true}}),t=await sit(state),[whisper]=named(state,"Night's Whisper");
  const PRICE='#cm-board-decision .cm-choice-review li[data-kind=cost]';
  await t.press(offer(whisper));
  eq(await texts(t),['Caves of Koilos','Forest'],'priced: the way shown');
  eq(await texts(t,PRICE),['1 damage to you'],'priced: its price is named before Confirm');await fits(t,'priced');
  const sent=t.sent.length;
  await t.press(swap(t,'Caves of Koilos'));await t.press(t.page.locator('.cm-pay-others [data-action=board-pay-with]').filter({hasText:'Mana Confluence'}));
  eq(await texts(t),['Mana Confluence','Forest'],'priced: another source put in');
  eq(await texts(t,PRICE),['Pay 1 life'],'priced: the price is that source\'s now');
  eq([t.sent.length,state.players[0].life,tapped(state)],[sent,40,[]],'priced: nothing is paid before Confirm');
  await t.press(CONFIRM);
  eq([state.stack.length,state.players[0].life,tapped(state)],[1,39,['Forest','Mana Confluence']],'priced: paid as shown');eq(t.errors,[],'no page errors');await t.context.close();}
 {/* City of Brass (the staging check of 2026-12-28): the damage it deals for being tapped is on the panel as a pain land's is. */
  const state=game(['City of Brass','Mana Confluence','Forest'],["Night's Whisper"],{more:{pricedTaps:true,hurtTaps:true,xReduced:true}}),t=await sit(state),[whisper]=named(state,"Night's Whisper");
  const PRICE='#cm-board-decision .cm-choice-review li[data-kind=cost]';
  await t.press(offer(whisper));
  if((await texts(t))[0]!=='City of Brass'){await t.press(swap(t,'Mana Confluence'));await t.press(t.page.locator('.cm-pay-others [data-action=board-pay-with]').filter({hasText:'City of Brass'}));}
  eq(await texts(t),['City of Brass','Forest'],'City of Brass: the way shown');
  eq(await texts(t,PRICE),['1 damage to you'],'City of Brass: its damage is named before Confirm');
  await t.press(CONFIRM);
  eq(tapped(state),['City of Brass','Forest'],'City of Brass: paid as shown');eq(t.errors,[],'no page errors');await t.context.close();}
 console.log(`board-pay-panel: ${checks} checks passed`);
}finally{await close();}
