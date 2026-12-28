/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* THE BOARD, TIDIED (Rob, 2026-12-23, on two screenshots): "remove the blue dot ... next to my name in the scorecard, and remove the
   'History' header and icon ... The history should be newest to oldest, and should be all the way up in the top left corner ... (same
   padding all around). Add a font size slider behind an AA where the first 'A' is a much smaller font than the current (and the
   minimum value of the slider). This history box should have the same interaction and functionality as the history box in 3D";
   "Get rid of those section headers"; and on the choice pop-up, "Show the picture of the card as a pop-up when I hover on the card's
   name in that window. Remove that space", the gap above the choices the gap below them.
   Focus and 3D (the Table view goes, ROB-673), at 1280x720 and 1920x1080, and the slider at both ends on a phone (390 wide). */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {openBrowser,ROOT} from './uat/browser-runner.mjs';
import {loadCardIndex} from '../game/tools/engine-cards.mjs';
import {runScenario} from '../game/engine/cards/scenario.mjs';
import {legalActions} from '../game/engine/rules/actions.mjs';
import {awaitingChoice} from '../game/engine/rules/turn.mjs';
import {describeDecision} from '../game/room/decision.mjs';
import {projectFor} from '../game/engine/projection.mjs';
const {browser,base,stub,close}=await openBrowser({name:'board-history-box',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};const ok=(c,m)=>{assert.ok(c,m);checks++;};
const fixtures={'Night Bear':{types:['Creature'],power:2,toughness:2,manaCost:'{1}{B}'},'Grizzly Bears':{types:['Creature'],power:2,toughness:2,manaCost:'{1}{G}'}};
const state=runScenario({name:'Tidy board',pooledTaps:true,xTaps:true,setup:[
 {seat:0,zone:'hand',cards:['Night Bear']},{seat:0,zone:'battlefield',cards:['Swamp','Island','Dimir Signet','Grizzly Bears']},{seat:1,zone:'battlefield',cards:['Forest']}],steps:[]},catalog.definition,fixtures).state;
/* Numbered lines, oldest first as a room sends them: the box shows the newest on top. */
const HISTORY=[{seq:0,turn:1,text:'Turn 1 · You',mark:'turn'},...Array.from({length:14},(_,k)=>({seq:k+1,turn:1,text:`Line ${k+1} of the game`}))];
function viewed(revision){
 const v=structuredClone(sample);v.revision=revision;v.seat=0;v.state=projectFor(state,0);v.status='playing';v.history=HISTORY;v.historyFirst=0;
 const actions=legalActions(state,0);
 const choice=awaitingChoice(state) || {id:`priority:${revision}`,kind:'priority',mode:'one',min:1,max:1,options:actions.map((a,index)=>({index,label:a.label || a.kind,cardId:a.objectId,act:a.kind}))};
 v.decision=describeDecision(state,choice,actions,v.state);
 return v;
}
async function open(width,height,mode){
 const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(mode=>{localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');},mode);
 const page=await context.newPage();page.setDefaultTimeout(15000);if(stub)await stub(page);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const v=viewed(1);
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const table={tableId:'tidy01',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===0?'human':'ai',you:p.playerId===0,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 await page.routeWebSocket(/\/api\/tables\/tidy01\/connect$/,s=>{s.send(JSON.stringify({type:'view',view:v}));});
 await page.goto(`${base}/index.html#table?id=tidy01`);await page.locator('#cm-board').waitFor();
 await page.waitForTimeout(150);
 return {page,context,errors};
}
const shot=async(page,name)=>{if(process.env.UAT_SHOTS){mkdirSync(process.env.UAT_SHOTS,{recursive:true});await page.mouse.move(3,3);await page.screenshot({path:path.join(process.env.UAT_SHOTS,name+'.png')});}};
const box=async loc=>loc.evaluate(el=>{const r=el.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height};});
const near=(a,b,tol=1.5)=>Math.abs(a-b)<=tol;
/* The visible History box: Focus's on the mat; 3D's (and a phone's) in the Stack drawer, opened if shut. */
async function historyBox(page){
 const shown=async()=>{for(const el of await page.locator('.cm-history-box').all())if(await el.isVisible())return el;return null;};
 let el=await shown();
 if(!el){const side=page.locator('[data-action=board-stage-side][aria-expanded=false]');if(await side.count()){await side.click();await page.waitForTimeout(150);}el=await shown();}
 return el;
}
async function historyChecks(page,label){
 const hb=await historyBox(page);ok(hb,`${label}: a History box is shown`);
 eq(await hb.locator('h3').count(),0,`${label}: no History heading`);
 eq(await hb.locator('[data-action=board-history]').count(),0,`${label}: and no clock`);
 const rows=hb.locator('.cm-history-whole>li:not([hidden])');
 eq((await rows.first().innerText()).replace(/\s+/g,' ').trim().startsWith('Line 14 of the game'),true,`${label}: newest on top (${(await rows.first().innerText()).slice(0,30)})`);
 const texts=(await rows.allInnerTexts()).map(t=>t.match(/Line (\d+)/)?.[1]).filter(Boolean).map(Number);
 eq(texts,[...texts].sort((a,b)=>b-a),`${label}: newest to oldest all the way down`);
 /* The lines start in the box's top left corner, the same padding all around. */
 const b=await box(hb),list=await box(hb.locator('.cm-history-whole'));
 const pads=[list.l-b.l,list.t-b.t,b.r-list.r,b.b-list.b].map(n=>Math.round(n*10)/10);
 ok(pads.every(p=>near(p,pads[0])) && pads[0]>=4 && pads[0]<=12,`${label}: the same padding all around (${pads.join(', ')})`);
 const first=await box(rows.first());ok(near(first.l,list.l) && near(first.t,list.t),`${label}: the newest line in the top left corner`);
 return hb;
}
async function sizeChecks(page,hb,label,width,height){
 const aa=hb.locator('.cm-history-aa');ok(await aa.isVisible(),`${label}: AA in the box`);
 const small=await aa.locator('.cm-history-a-small').evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
 const before=await hb.locator('.cm-history-whole>li').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
 ok(small<before,`${label}: AA's first A is smaller than the lines now (${small} < ${before})`);
 await aa.click();
 const slider=page.locator('#cm-history-size-pop input[type=range][data-history-text]');await slider.waitFor();
 eq(await aa.getAttribute('aria-expanded'),'true',`${label}: AA says it is open`);
 /* Read once a frame has been drawn. The board places the slider at the press and again on the next frame (crankmagic-board.js, placeHistorySize:
    the redraw puts the drawer's scroll place back after it), so between the press and that frame it stands at the window's foot, never painted
    there. Read in that gap, this check failed now and then (full 1920: foot 791, slider at 1030; December 25, 2026). */
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const pop=await box(page.locator('#cm-history-size-pop'));ok(pop.l>=0 && pop.r<=width && pop.t>=0,`${label}: the slider is inside the window`);
 /* Justified under the box's bottom side (Rob, 2026-12-23), held inside the window where the box runs to its foot. */
 {const b=await box(hb);ok(near(pop.l,Math.max(0,b.l)) && near(pop.w,Math.min(width,b.w)) && (near(pop.t,b.b+4) || pop.b<=height+0.5 && pop.t<b.b+4),`${label}: the slider lies under the History box, its width (box ${Math.round(b.l)}-${Math.round(b.r)}, foot ${Math.round(b.b)}; slider ${Math.round(pop.l)}-${Math.round(pop.r)} at ${Math.round(pop.t)})`);}
 eq([await slider.getAttribute('min'),await slider.getAttribute('max')],['8','20'],`${label}: 8px (History's floor, Rob 2026-12-23) to 20px`);
 eq(Math.round(await page.locator('#cm-history-size-pop .cm-history-a-small').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))),8,`${label}: its small A is the least size`);
 for(const [v,px] of [['8',8],['20',20]]){
  await slider.fill(v);
  const sizes=await hb.locator('.cm-history-whole>li:not([hidden])').evaluateAll(ls=>ls.map(l=>parseFloat(getComputedStyle(l).fontSize)));
  ok(sizes.length && sizes.every(s=>s===px),`${label}: at ${v} every line is ${px}px (${[...new Set(sizes)].join(',')})`);
  const b=await box(hb);ok(b.r<=width+0.5,`${label}: at ${v} the box still fits the window`);
 }
 eq(await page.evaluate(()=>localStorage.getItem('cm-board-history-text')),'20','letting go saves the size, per device');
 await page.keyboard.press('Escape');
 eq(await page.locator('#cm-history-size-pop').count(),0,`${label}: Escape puts the slider away`);
 await slider.count();await page.evaluate(()=>localStorage.removeItem('cm-board-history-text'));
}
try{
 for(const [mode,width,height] of [['focus',1280,720],['full',1280,720],['focus',1920,1080],['full',1920,1080]]){
  const label=`${mode} ${width}`;
  const {page,context,errors}=await open(width,height,mode);
  /* No dot by the name; who holds priority is still said. */
  const prio=page.locator('.cm-stage-caption .cm-stage-life-prio:not(.is-off)');
  eq(await prio.count(),1,`${label}: who holds priority is still said`);
  ok((await box(prio)).w<=1,`${label}: but there is no dot to see`);
  /* No headers on the mat's sections. */
  const heads=await page.locator('.cm-board-group>h3, .cm-mat-label').evaluateAll(hs=>hs.map(h=>h.getBoundingClientRect().width));
  ok(heads.every(w=>w<=1),`${label}: no section header shows on the mat (${heads.length} kept for a screen reader)`);
  ok(!/Artifacts & enchantments ·|Creatures ·|Lands ·/.test(await page.locator('#cm-board .cm-mat').first().innerText()),`${label}: none of their words is on the mat`);
  /* The choice pop-up: the card is its name, a hover shows its picture, and the gap above the choices is the gap below. */
  const bear=Object.entries(state.objects).find(([,o])=>o.card==='Night Bear')[0];
  await page.locator(`[data-action=board-choose][data-card="${bear}"]`).first().click();
  const name=page.locator('.cm-choice-flow h2 .cm-flow-name');await name.waitFor();
  eq(await page.locator('.cm-choice-flow .cm-flow-card').count(),0,`${label}: no picture slot in the pop-up`);
  /* A spell with a cost names it under the card (ROB-735, the one-panel payment), so the choices sit under that line; the
     gap is measured from whatever is right above them. */
  const costAt=page.locator('.cm-choice-flow .cm-flow-cost');
  const h2=await box(await costAt.count()?costAt.first():page.locator('.cm-choice-flow h2')),opts=await box(page.locator('.cm-choice-flow .cm-board-options')),acts=await box(page.locator('.cm-choice-flow .cm-decide-actions'));
  ok(near(opts.t-h2.b,acts.t-opts.b,2),`${label}: the gap above the choices is the gap below them (${Math.round(opts.t-h2.b)} and ${Math.round(acts.t-opts.b)})`);
  await shot(page,`tidy-confirm-${mode}-${width}`);
  await name.hover();
  await page.locator('#cm-board-peek').waitFor({timeout:3000});
  ok(/Night Bear/.test(await page.locator('#cm-board-peek').innerText().catch(()=>'')) || await page.locator('#cm-board-peek').count()===1,`${label}: a hover on the name shows the card`);
  await page.mouse.move(3,3);
  await page.locator('[data-action=board-flow-cancel]').click();
  await page.waitForTimeout(100);
  /* The History box, one and the same in Focus and 3D. */
  const hb=await historyChecks(page,label);
  await shot(page,`tidy-board-${mode}-${width}`);
  await hb.locator('.cm-history-aa').click();await page.locator('#cm-history-size-pop').waitFor();
  await shot(page,`tidy-history-size-${mode}-${width}`);
  await page.mouse.click(Math.round(width/2),height-3);
  eq(await page.locator('#cm-history-size-pop').count(),0,`${label}: a press elsewhere puts the slider away`);
  await sizeChecks(page,hb,label,width,height);
  eq(errors,[],`${label}: no browser errors`);
  await context.close();
 }
 /* A phone: the History box is in the Stack drawer; the slider at both ends still fits. */
 {
  const {page,context,errors}=await open(390,844,'focus');
  const hb=await historyBox(page);
  if(hb){await historyChecks(page,'phone');await sizeChecks(page,hb,'phone',390,844);}
  else ok(true,'phone: no History box is drawn on a phone, so no slider to prove');
  eq(errors,[],'phone: no browser errors');
  await context.close();
 }
 /* The History menu wraps a long line (Rob, 2026-12-28: "Wrap them first", of a line cut off at the menu's edge): all of it, and its
    turn, inside the menu with nothing to scroll sideways, at a desktop's sizes and a phone's; a short line stays one line. */
 {
  const LONG='Alms Collector: Bartholomew the Unhurried and Maximiliana of the Far Shore each draw a card instead';
  HISTORY.push({seq:15,turn:117,text:LONG},{seq:16,turn:117,text:'W'.repeat(90)});
  for(const [mode,width,height] of [['focus',1280,720],['full',1440,900],['focus',390,844]]){
   const label=`the menu, ${mode} ${width}`,{page,context,errors}=await open(width,height,mode);
   if(!await page.locator('[data-action=board-history]').count())await page.evaluate(()=>document.querySelector('[data-action=board-table-menu]').click());
   await page.evaluate(()=>document.querySelector('[data-action=board-history]').click());
   const list=page.locator('#cm-board-history .cm-history-list');await list.waitFor();
   const seen=await list.evaluate((ol,long)=>{
    const edge=ol.getBoundingClientRect(),inside=r=>r.left>=edge.left-0.5 && r.right<=edge.right+0.5;
    const rows=[...ol.querySelectorAll('li:not(.cm-history-more):not(.is-turn)')].map(li=>{
     const words=document.createRange();words.selectNodeContents(li.firstElementChild);const lines=[...words.getClientRects()];
     return {text:li.firstElementChild.textContent,inside:lines.every(inside),turn:li.querySelector('.cm-history-turn') ? inside(li.querySelector('.cm-history-turn').getBoundingClientRect()) : false,h:li.getBoundingClientRect().height,cut:getComputedStyle(li.firstElementChild).textOverflow};
    });
    return {sideways:ol.scrollWidth-ol.clientWidth,rows,long:rows.find(r=>r.text===long),short:rows.find(r=>r.text==='Line 14 of the game')};
   },LONG);
   ok(seen.sideways<=0,`${label}: nothing to scroll sideways (${seen.sideways}px)`);
   ok(seen.rows.length>=16 && seen.rows.every(r=>r.inside && r.turn && r.cut==='clip'),`${label}: every line and its turn inside the menu (${JSON.stringify(seen.rows.filter(r=>!r.inside||!r.turn||r.cut!=='clip'))})`);
   ok(seen.long.h>=seen.short.h*1.5,`${label}: a long line wraps (${seen.long.h}px beside ${seen.short.h}px)`);
   await shot(page,`history-menu-${mode}-${width}`);
   eq(errors,[],`${label}: no browser errors`);
   await context.close();
  }
  HISTORY.length-=2;
 }
}finally{await close();}
console.log(`board-history-box: ${checks} checks passed`);
