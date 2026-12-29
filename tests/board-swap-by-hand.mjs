/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* TAPPING BY HAND FOR A SPELL BEING PAID FOR, ON A PHONE (found on staging, December 28, 2026). Replace, then "Tap by hand", opens
   the Actions drawer on a phone, and tapping a land there ended the replacement: the spell had to be cast again. A real engine
   game behind the real board, every press a touch (a click at 1440) where the control really is.

   1. A land tapped from the Actions drawer counts toward the spell: the swap bar stays, shows the mana, and Cast goes back to the
      same payment, the sources left alone still in it. The same at 1440, where the drawer can be opened again.
   2. A tap thought better of leaves the swap as it was; so does a land with two colors, and a Signet paid from the pool.
   3. Another spell, or a land's other ability, still ends the swap.
   4. The bar on a phone: Cast <card> is whole, however long the name; it covers neither the drawers' tabs nor the open drawer.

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
const {browser,base,stub,close}=await openBrowser({name:'board-swap-by-hand',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};const ok=(c,m)=>{assert.ok(c,m);checks++;};
const LONG='Asmoranomardicadaistinaculdacar';
const fixtures={[LONG]:{types:['Creature'],power:3,toughness:3,manaCost:'{2}{G}'},'Bear Twin':{types:['Creature'],power:2,toughness:2,manaCost:'{G}'},'Heal Three':{types:['Instant'],manaCost:'{W}',colors:['W'],spell:{id:'s',text:'You gain 3 life.',targets:[],effects:[{effect:'gainLife',amount:3}]}}};
const game=(lands,hand,{theirs=['Forest'],steps=[],more={}}={})=>runScenario({name:'Swap by hand',pooledTaps:true,xTaps:true,abilityTaps:true,abilityManaTaps:true,...more,setup:[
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
 const context=await browser.newContext({viewport:{width,height},...(width<500?{isMobile:true,hasTouch:true}:{}),reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(mode=>{localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');},mode);
 const page=await context.newPage();page.setDefaultTimeout(15000);if(stub && process.env.UAT_ART!=='live')await stub(page);
 const errors=[],sent=[];let revision=1,now=viewed(state,revision),failed=null;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const v=now.v,table={tableId:'swaphand01',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===0?'human':'ai',you:p.playerId===0,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 await page.routeWebSocket(/\/api\/tables\/swaphand01\/connect$/,s=>{
  s.onMessage(m=>{const said=JSON.parse(m);if(!['act','cancel'].includes(said.type))return;sent.push(said);
   try{if(said.type==='cancel')cancelAwaiting(state);else if(state.awaiting)resolveAwaiting(state,said.indices);else applyAction(state,0,now.actions[said.indices[0]]);}catch(error){failed=error;return;}
   now=viewed(state,++revision);s.send(JSON.stringify({type:'view',view:now.v}));});
  s.send(JSON.stringify({type:'view',view:now.v}));});
 await page.goto(`${base}/index.html#table?id=swaphand01`);await page.locator('#cm-board').waitFor();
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
const offer=id=>`#cm-actions-drawer [data-action=board-choose][data-card="${id}"]`,CONFIRM='[data-action=board-flow-confirm]',ROWS='#cm-board-decision .cm-choice-review li[data-kind=mana-source]',BAR='#cm-mana-swap',GO='[data-action=board-swap-continue]';
const texts=async t=>(await t.page.locator(ROWS).allInnerTexts()).map(x=>x.replace(/\s*\n\s*Replace$/,'').trim());
const tapped=state=>Object.values(state.objects).filter(o=>o.zone==='battlefield' && o.controller===0 && o.tapped).map(o=>o.card).sort();
const pool=t=>t.page.locator(`${BAR} .cm-mana-swap-pool`).getAttribute('aria-label');
/* To the swap: the cast begun, Replace on that source, "Tap by hand" where other ways are listed. */
async function byHand(t,spell,source){
 await t.press(offer(spell));if(await t.page.locator('[data-action=board-flow-choice]').count())await t.press('[data-action=board-flow-choice]');
 await t.press(t.page.locator(ROWS).filter({hasText:source}).locator('.cm-flow-swap'));
 const hand=t.page.locator('.cm-pay-others [data-hand=true]');if(await hand.count())await t.press(hand);
 await t.page.locator(BAR).waitFor();await t.drawer();
}
/* The bar on a phone: every word of it readable, nothing under it that a player needs, nothing over it. */
const clear=async(t,what)=>{const bad=await t.page.evaluate(()=>{
 const out=[],bar=document.querySelector('#cm-mana-swap'),r=bar.getBoundingClientRect(),go=bar.querySelector('[data-action=board-swap-continue]'),x=bar.querySelector('.cm-mana-swap-x').getBoundingClientRect();
 const text=document.createRange();text.selectNodeContents(go);const g=go.getBoundingClientRect();
 for(const l of text.getClientRects())if(l.left<g.left || l.right>g.right || l.top<g.top || l.bottom>g.bottom)out.push('the label is cut off');
 if(go.scrollWidth>go.clientWidth+1 || go.scrollHeight>go.clientHeight+1)out.push('the label overflows');
 if(r.left<0 || r.right>innerWidth || r.bottom>innerHeight)out.push('outside the window');
 if(x.width<44 || x.height<44 || g.height<44)out.push('too small for a finger');
 for(const el of [go,bar.querySelector('.cm-mana-swap-x')]){const b=el.getBoundingClientRect();for(const f of [.05,.5,.95]){const on=document.elementFromPoint(b.x+b.width*f,b.y+b.height/2);if(!(el===on || el.contains(on)))out.push(`under ${on?.className}`);}}
 for(const el of document.querySelectorAll('#cm-board .cm-drawer.is-open,#cm-board .cm-drawer-tab')){const b=el.getBoundingClientRect();if(b.width && b.bottom>r.top+1 && b.top<r.bottom-1)out.push(`over ${el.id || el.getAttribute('aria-label')}`);}
 const main=document.querySelector('.cm-phone-battlefield').getBoundingClientRect();if(main.bottom>r.top+1)out.push('over the battlefield');
 return [...new Set(out)];});eq(bad,[],`${what}: the whole label, over nothing`);};
const done=async(t,what)=>{eq(t.errors,[],`${what}: no page errors`);await t.context.close();};
async function at({width,height}){
 const phone=width<500,mode=phone?'focus':'full';
 {/* 1. The staging report: the Island replaced by a Plains, tapped from the drawer. */
  const state=game(['Forest','Island','Plains','Forest'],['Reclamation Sage']),t=await sit(state,{width,height,mode}),[sage]=named(state,'Reclamation Sage'),[plains]=named(state,'Plains');
  await byHand(t,sage,'Island');if(phone)await clear(t,`${width}`);await shot(t.page,`swap-by-hand-bar-${width}`);
  await t.press(offer(plains));
  /* Thought better of: nothing tapped, still replacing. */
  await t.press('[data-action=board-flow-cancel]');eq([await t.page.locator(BAR).count(),tapped(state)],[1,[]],`${width}: a tap canceled leaves the swap`);
  await t.drawer();await t.press(offer(plains));await t.press(CONFIRM);
  eq([await t.page.locator(BAR).count(),tapped(state)],[1,['Plains']],`${width}: the Plains is tapped, and the swap goes on`);
  eq([await pool(t),(await t.page.locator(GO).innerText()).trim()],['Your pool: {W}','Cast Reclamation Sage'],`${width}: its mana counts toward the spell`);
  if(phone)await clear(t,`${width}, mana in the pool`);await shot(t.page,`swap-by-hand-tapped-${width}`);
  await t.press(GO);
  eq(await texts(t),['Forest ×2'],`${width}: the same payment, both Forests still in it`);
  ok(/Your pool/.test(await t.page.locator('.cm-choice-review').innerText()),`${width}: beside the mana tapped by hand`);await shot(t.page,`swap-by-hand-payment-${width}`);
  await t.press(CONFIRM);
  eq([state.stack.at(-1)?.name,tapped(state),await t.page.locator(BAR).count()],['Reclamation Sage',['Forest','Forest','Plains'],0],`${width}: cast, the Island left alone`);
  await done(t,`${width}, one land`);}
 {/* 2. A land of two colors asks which, and a Signet is paid from the pool: three taps, one swap, and Cast sends it. */
  const state=game(['Swamp','Forest','Caves of Koilos','Golgari Signet','Swamp'],['Reclamation Sage']),t=await sit(state,{width,height,mode}),[sage]=named(state,'Reclamation Sage'),[caves]=named(state,'Caves of Koilos'),[signet]=named(state,'Golgari Signet'),[forest]=named(state,'Forest');
  await byHand(t,sage,'Swamp');
  await t.press(offer(caves));eq(await t.page.locator(CONFIRM).count(),0,`${width}: the Caves ask which mana`);
  await t.press(t.page.locator('[data-action=board-flow-choice]').first());if(await t.page.locator('[data-action=board-flow-choice]').count())await t.press(t.page.locator('[data-action=board-flow-choice]').first());
  await t.press(CONFIRM);eq([await t.page.locator(BAR).count(),tapped(state)],[1,['Caves of Koilos']],`${width}: the Caves tapped, still replacing`);
  await t.drawer();await t.press(offer(signet));await t.press(CONFIRM);eq([await t.page.locator(BAR).count(),tapped(state)],[1,['Caves of Koilos','Golgari Signet']],`${width}: the Signet too`);
  await t.drawer();await t.press(offer(forest));await t.press(CONFIRM);if(phone)await clear(t,`${width}, three in the pool`);
  await t.press(GO);eq([state.stack.at(-1)?.name,tapped(state)],['Reclamation Sage',['Caves of Koilos','Forest','Golgari Signet']],`${width}: all of it by hand, both Swamps left`);
  await done(t,`${width}, three sources`);}
 {/* 3. Another spell ends it, and so does a land's ability that makes no mana. */
  const state=game(['Forest','Island','Plains','Forest'],['Reclamation Sage','Bear Twin']),t=await sit(state,{width,height,mode}),[sage]=named(state,'Reclamation Sage'),[bear]=named(state,'Bear Twin');
  await byHand(t,sage,'Island');await t.press(offer(bear));await t.press('[data-action=board-flow-cancel]');
  eq(await t.page.locator(BAR).count(),0,`${width}: another spell begun ends the swap`);await done(t,`${width}, another spell`);
  const land=game(['Forest','Island','Strip Mine','Forest'],['Reclamation Sage']),u=await sit(land,{width,height,mode}),[s]=named(land,'Reclamation Sage'),[mine]=named(land,'Strip Mine');
  await byHand(u,s,'Strip Mine');await u.press(`${offer(mine)}[data-act=activate]`);
  for(let i=0;i<4 && await u.page.locator('[data-action=board-flow-choice]').count();i++)await u.press('[data-action=board-flow-choice]');
  await u.press(CONFIRM);
  eq([land.stack.length,await u.page.locator(BAR).count()],[1,0],`${width}: activated, and the swap is over`);await done(u,`${width}, another ability`);}
 if(!phone)for(const [name,lands,source] of [['Reclamation Sage',['Forest','Island','Plains','Forest'],'Island'],['Naturalize',['Mountain','Forest','Plains','Mountain'],'Mountain']]){
  /* And the spell itself, begun again from its own card in the hand: sent at once, or by Confirm where it asks a target. */
  const state=game(lands,[name],{theirs:['Sol Ring','Mind Stone']}),t=await sit(state,{width,height,mode}),[spell]=named(state,name);
  await byHand(t,spell,source);await t.press(`#cm-board .cm-bcard[data-card="${spell}"]`);await t.press('#cm-card-menu [data-act=cast]');
  if(await t.page.locator('[data-action=board-flow-choice]').count())await t.press('[data-action=board-flow-choice]');
  for(let i=0;i<2 && await t.page.locator(CONFIRM).count();i++)await t.press(CONFIRM);
  eq([state.stack.at(-1)?.name,await t.page.locator(BAR).count()],[name,0],`${width}: ${name} cast from its card, and the swap is over`);await done(t,`${width}, ${name} from its card`);}
 if(phone){/* 4. The longest one-word name there is, and the drawer shut: the land pressed on the battlefield, and its menu's Tap. */
  const state=game(['Forest','Island','Plains','Forest'],[LONG]),t=await sit(state,{width,height,mode}),[spell]=named(state,LONG),[plains]=named(state,'Plains');
  await byHand(t,spell,'Island');await clear(t,`${width}, a long name`);await shot(t.page,`swap-by-hand-long-${width}`);
  await t.press('[data-action=board-stage-rail]');await clear(t,`${width}, the drawer shut`);
  await t.press(`.cm-phone-battlefield .cm-bcard[data-card="${plains}"]`);await t.press('#cm-card-menu [data-act=activate-mana]');
  eq([await t.page.locator(BAR).count(),tapped(state),await pool(t)],[1,['Plains'],'Your pool: {W}'],`${width}: tapped on the battlefield`);
  await t.press('[data-action=board-swap-cancel]');eq(await t.page.locator(BAR).count(),0,`${width}: and the X puts the bar away`);
  await t.drawer();eq(await t.page.evaluate(()=>document.querySelector('#cm-board').style.getPropertyValue('--swap-h')),'',`${width}: the drawer has its height back`);await done(t,`${width}, a long name`);}
}
try{
 const only=Number(process.env.SWAP_WIDTH) || 0;
 for(const size of [{width:390,height:844},{width:320,height:568},{width:1440,height:900}])if(!only || only===size.width)await at(size);
 console.log(`board-swap-by-hand: ${checks} checks passed`);
}finally{await close();}
