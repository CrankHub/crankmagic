/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* A SMALL PILE'S DOUBLE CLICK OPENS ITS LIST, AND NEVER CASTS (ROB-780; found in a game on staging, December 29, 2026). An opponent's exile or
   graveyard is a thumbnail, 18x25 px in the Playmat view: with its top card yours to cast (Hostage Taker), the card's quick Cast button
   lay over the whole pile, so a double click cast it, and the list could not be opened. A real engine game of four players behind the
   real board, in the Playmat and Realm views, every press a real pointer event where the pile really is, after a hit test.

   UAT_SHOTS=<dir> writes the pictures; SMALL_PART=1 to 3 runs one part of three (they share nothing). */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {openBrowser,ROOT} from './uat/browser-runner.mjs';
import {loadCardIndex} from '../game/tools/engine-cards.mjs';
import {runScenario} from '../game/engine/cards/scenario.mjs';
import {legalActions,applyAction,manaSources} from '../game/engine/rules/actions.mjs';
import {explainGraveyard,explainExile} from '../game/engine/rules/from-graveyard.mjs';
import {awaitingChoice,resolveAwaiting,cancelAwaiting,cancelWay} from '../game/engine/rules/turn.mjs';
import {describeDecision} from '../game/room/decision.mjs';
import {offerDetails} from '../game/room/room.mjs';
import {projectFor} from '../game/engine/projection.mjs';
import {passPriority} from '../game/engine/rules/priority.mjs';
const {browser,base,stub,close}=await openBrowser({name:'board-small-pile',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};const ok=(c,m)=>{assert.ok(c,m);checks++;};
/* What a new match turns on (game/room/table.mjs), so untapped lands pay for a cast from the graveyard. */
const NEW_MATCH={pooledTaps:true,xTaps:true,abilityTaps:true,abilityManaTaps:true,permittedTaps:true,flashbackTaps:true,escapeTaps:true,pricedTaps:true,hybridTaps:true,phyrexianTaps:true,alternativeTaps:true,convokeTaps:true};
/* Your turn, four at the table: Maya's creature exiled by your Hostage Taker, and one in her graveyard that is yours to cast by the same kind of
   permission. The mana for both is made, so each can be cast at once. Your own exile has Squee, whom you may cast from there. */
const BASE=['Island','Swamp','Mountain','Mountain'];
const game=()=>{
 const state=runScenario({name:'A small pile',seats:4,...NEW_MATCH,setup:[{seat:0,zone:'battlefield',cards:[...BASE,'Mountain','Mountain','Mountain','Mountain','Mountain']},{seat:0,zone:'exile',cards:['Forest','Squee, the Immortal']},
  {seat:0,zone:'hand',cards:['Hostage Taker']},{seat:1,zone:'battlefield',cards:['Selfless Spirit']},{seat:1,zone:'exile',cards:['Forest']},{seat:1,zone:'graveyard',cards:['Forest','Raging Goblin']}],
  steps:[...BASE.map(tap=>({tap})),{cast:'Hostage Taker'},{resolve:true},{choose:['Selfless Spirit']},{resolve:true}]},catalog.definition,{}).state;
 const taken=state.effects.find(e=>e.rule==='may-play');state.effects.push({...structuredClone(taken),id:'small-pile',affects:{ids:[find(state,'Raging Goblin')]}});
 for(let n=0;n<2;n++)applyAction(state,0,legalActions(state,0).find(a=>a.kind==='activate-mana'));
 return state;};
const find=(state,name)=>Number(Object.entries(state.objects).find(([,o])=>o.card===name)[0]);
/* The room's view of this state for seat 0: its offers in the room's words, why a graveyard card can't be used, or the question asked. */
function viewed(state,revision){
 const v=structuredClone(sample);v.revision=revision;v.seat=0;v.state=projectFor(state,0);v.status='playing';v.manaSources=manaSources(state,0);
 const mine=!state.awaiting && state.priorityPlayer===0,actions=mine?legalActions(state,0):null,details=actions?offerDetails(state,0,actions):[];
 if(actions){explainGraveyard(state,v.state,0,actions);explainExile(state,v.state,0,actions);}
 const choice=awaitingChoice(state) || (mine?{id:`priority:${revision}`,title:'Your priority',kind:'priority',mode:'one',min:1,max:1,options:actions.map((a,index)=>({index,label:a.label || a.kind,cardId:a.objectId,act:a.kind,...(details[index]?{detail:details[index]}:{})}))}:null);
 v.decision=describeDecision(state,choice,actions,v.state);
 if(v.decision){const how=cancelWay(state);if(how)v.decision.cancel=how.way?{way:how.way,...(how.ends?{ends:how.ends}:{})}:{way:null,why:how.why};}
 return {v,actions};
}
async function sit(state,{mode='focus',width=1440,height=900,foes=null}={}){
 const context=await browser.newContext({viewport:{width,height},...(width<500?{isMobile:true,hasTouch:true}:{}),reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(([mode,foes])=>{localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');if(foes)for(const k of ['cm-board-opponents-v1','cm-board-opponent-cards-v1'])localStorage.setItem(k,foes);},[mode,foes]);
 const page=await context.newPage();page.setDefaultTimeout(45000);if(stub && process.env.UAT_ART!=='live')await stub(page);
 const errors=[],sent=[];let revision=1,now=viewed(state,revision),failed=null,wire=null;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const v=now.v,table={tableId:'smallpile1',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===0?'human':'ai',you:p.playerId===0,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 const show=()=>{now=viewed(state,++revision);wire.send(JSON.stringify({type:'view',view:now.v}));};
 await page.routeWebSocket(/\/api\/tables\/smallpile1\/connect$/,s=>{wire=s;
  s.onMessage(m=>{const said=JSON.parse(m);if(!['act','cancel'].includes(said.type))return;sent.push(said);
   try{if(said.type==='cancel')cancelAwaiting(state);else if(state.awaiting)resolveAwaiting(state,said.indices);else applyAction(state,0,now.actions[said.indices[0]]);}catch(error){failed=error;return;}
   show();});
  s.send(JSON.stringify({type:'view',view:now.v}));});
 await page.goto(`${base}/index.html#table?id=smallpile1`);await page.locator('#cm-board').waitFor();await page.waitForTimeout(400);
 /* Where a pointer finds it: a hit test first, since Playwright's own click scrolls a clipped control into reach. */
 const spot=async at=>{const el=(typeof at==='string'?page.locator(at):at).first();await el.waitFor();await el.evaluate(n=>n.scrollIntoView({block:'nearest'}));
  return el.evaluate(n=>{const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,on=document.elementFromPoint(x,y);return {x,y,hit:n===on || n.contains(on),what:n.getAttribute('aria-label') || n.innerText};});};
 const press=async(at,{twice=false}={})=>{const p=await spot(at);ok(p.hit,`${mode} ${width}: "${p.what}" is on top where it is pressed`);
  if(width<500)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y,twice?{clickCount:2,delay:20}:{});
  await page.waitForTimeout(150);if(failed)throw failed;};
 return {page,context,errors,sent,press,spot,show};
}
const shot=async(page,name)=>{if(process.env.UAT_SHOTS){mkdirSync(process.env.UAT_SHOTS,{recursive:true});await page.waitForTimeout(500);await page.screenshot({path:path.join(process.env.UAT_SHOTS,name+'.png')});}};
const LIST='#cm-pile-list',pileOf=(seat,zone)=>`#cm-board .cm-mat[data-seat="${seat}"] .cm-board-pile[data-zone=${zone}]`,topOf=(seat,zone)=>`${pileOf(seat,zone)} .cm-bcard[data-card]`;
const isOpen=t=>t.page.locator(LIST).count(),title=t=>t.page.locator(`${LIST} h2`).innerText(),onStack=state=>state.stack.map(x=>state.objects[x.cardId]?.card);
const ZONES=[['exile','Selfless Spirit',"Maya's exile 2"],['graveyard','Raging Goblin',"Maya's graveyard 2"]];
/* Every pile with a list whose quick button can be seen and pressed: does its list's button show too? The ones without are named. */
const noWay=t=>t.page.evaluate(()=>{const seen=n=>{if(!n)return false;const r=n.getBoundingClientRect(),s=getComputedStyle(n);return r.width>0 && r.height>0 && s.visibility!=='hidden' && s.pointerEvents!=='none' && Number(getComputedStyle(n.closest('.cm-undo-drawer') || n).opacity)>.5;};
 return [...document.querySelectorAll('#cm-board .cm-board-pile:is([data-zone=graveyard],[data-zone=exile])')].filter(p=>[...p.querySelectorAll('.cm-undo-drawer button,button.cm-undo-drawer')].some(seen) && !seen(p.querySelector('.cm-pile-open'))).map(p=>`${p.closest('.cm-mat').dataset.seat} ${p.dataset.zone}`);});
/* A hand's double click: over the pile first, so its card is pointed at, then two presses a tenth of a second apart. */
const twice=async(t,x,y)=>{await t.page.mouse.move(x-30,y+60);await t.page.mouse.move(x,y,{steps:4});await t.page.waitForTimeout(300);
 for(const clickCount of [1,2]){await t.page.mouse.down({clickCount});await t.page.waitForTimeout(30);await t.page.mouse.up({clickCount});await t.page.waitForTimeout(70);}await t.page.waitForTimeout(200);};
async function small(mode,[width,height],foes=null){
 for(const [zone,name,says] of ZONES){
  const at=`${mode} ${width}x${height}${foes?`, their boards at ${foes}`:''}, her ${zone}`,state=game(),t=await sit(state,{mode,width,height,foes}),{page}=t;
  const r=await page.locator(pileOf(1,zone)).boundingBox(),x=r.x+r.width/2;
  ok(r.width>8 && (foes || r.width<60),`${at}: the pile is small, as it is in a game (${Math.round(r.width)}x${Math.round(r.height)})`);
  for(const part of [.5,.3,.7]){
   const y=r.y+r.height*part;await twice(t,x,y);
   eq([await isOpen(t),t.sent.length,onStack(state)],[1,0,[]],`${at}: a double click at ${part*100}% of its height opens the list, and casts nothing`);
   eq(await title(t),says,`${at}: it is that pile's list`);await page.keyboard.press('Escape');await page.waitForTimeout(100);}
  /* Pointed at: what is under the pointer is the pile's card, and no button is there without the list's own. */
  await page.mouse.move(x,r.y+r.height/2);await page.waitForTimeout(300);
  eq(await page.evaluate(([x,y])=>{const on=document.elementFromPoint(x,y);return on?.closest('.cm-bcard')?'card':on?.className;},[x,r.y+r.height/2]),'card',`${at}: pointed at, its card is what is pressed`);
  eq(await noWay(t),[],`${at}: no quick button without a way to the list`);await shot(page,`small-${mode}-${width}-${zone}${foes?'-larger':''}`);
  /* One click, and the keyboard: the card's menu has both the list and the cast. */
  await page.mouse.click(x,r.y+r.height/2);await page.waitForTimeout(400);
  eq([await page.locator('#cm-card-menu [data-action=board-pile-list]').count(),await page.locator('#cm-card-menu',{hasText:'Cast'}).count(),t.sent.length],[1,1,0],`${at}: one click is the card's menu, with its list and its cast`);
  await page.keyboard.press('Escape');await page.locator(topOf(1,zone)).focus();await page.waitForTimeout(250);eq(await noWay(t),[],`${at}: nor with the keyboard's focus on it`);
  await page.keyboard.press('Enter');await page.waitForTimeout(250);await t.press('#cm-card-menu [data-action=board-pile-list]');eq([await isOpen(t),await title(t)],[1,says],`${at}: the menu opens the list`);
  /* And the list casts it. */
  await t.press(`${LIST} .cm-pile-use[aria-label^="Cast: ${name}"]`);const go=page.locator('.cm-required-popup .v-button.primary');if(await go.count())await t.press(go);
  eq(onStack(state),[name],`${at}: the list's button casts it`);eq(t.errors,[],`${at}: no page errors`);await t.context.close();}
}
const PARTS=[
 async()=>{for(const size of [[1440,900],[1280,720],[1366,640]])await small('focus',size);},
 async()=>{for(const size of [[1440,900],[1280,720],[1366,640]])await small('full',size);},
 async()=>{for(const mode of ['focus','full']){                        /* the piles with room for both keep both */
  const state=game(),t=await sit(state,{mode}),{page}=t,own=await t.spot(topOf(0,'exile')),quick=page.locator(`${pileOf(0,'exile')} .cm-quick-do`);
  /* Clicked once first: in the Playmat view a pile lets its card's button out only when it has the focus. */
  await page.mouse.click(own.x,own.y);await page.waitForTimeout(300);await page.keyboard.press('Escape');await page.mouse.move(own.x+2,own.y+2);await page.waitForTimeout(350);
  ok(await quick.evaluate(n=>{const r=n.getBoundingClientRect();return Number(getComputedStyle(n.closest('.cm-undo-drawer')).opacity)===1 && r.width>0;}),`${mode}: your own exile keeps its quick button`);
  eq(await noWay(t),[],`${mode}: with the list's button beside it`);await shot(page,`small-own-${mode}`);
  const at=await quick.evaluate(n=>{const r=n.getBoundingClientRect(),x=r.x+r.width/2;for(let y=r.y+2;y<r.bottom;y+=2)if(n.contains(document.elementFromPoint(x,y)))return [x,y];return null;});
  ok(at,`${mode}: and it is within reach`);await page.mouse.click(...at);await page.waitForTimeout(400);
  const go=page.locator('.cm-required-popup .v-button.primary');if(await go.count())await t.press(go);
  eq([onStack(state),await isOpen(t)],[['Squee, the Immortal'],0],`${mode}: one click on it casts, as before`);eq(t.errors,[],`${mode}: no page errors`);await t.context.close();
  await small(mode,[1440,900],'200');}}];
try{
 const only=Number(process.env.SMALL_PART) || 0;
 for(const [i,part] of PARTS.entries())if(!only || only===i+1)await part();
}finally{await close();}
console.log(`board-small-pile: ${checks} checks passed`);
