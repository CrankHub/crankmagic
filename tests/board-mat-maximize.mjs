/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* BOARD MAT MAXIMIZE (ROB-675; Rob, 2026-12-21: "a maximize button that makes the mat take up the whole screen, minus the hand"). One button at the mat's top
   right, in Focus and in 3D. While it is on the mat looked at is the only one drawn and takes everything between the drawers, under the action pop-up and above
   the hand; the same button puts everything back as it was.

   Proven here, from clean storage, in a browser:
     * the button: its name, its pressed state, where it lies, that a mouse reaches it;
     * Focus maximized: the mat's edges at its bounds, no other board drawn, no handles, the hand in reach, a drawer that opens narrows the mat;
     * the zoom is 100% while it lasts and the kept zoom is not touched; the life list is shut while it lasts and its kept state is not touched;
     * another player's mat is chosen from the life list, and is maximized as the first was;
     * what points at a mat that is not drawn: a spell's target on another mat is chosen in its pop-up, attackers are sent at a player from the pop-up, blocks
       are set in their panel;
     * Restore gives back the mat, the other boards, the zoom and a kept rectangle, to the pixel; a change of view ends it;
     * 3D maximized: no other board, your board from where the others began, the hand in reach, and back.

   MAT_SHOTS=<dir> keeps a picture of each state. */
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

let checks=0;
const ok=(c,m)=>{assert.ok(c,m);checks++;};
const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};
const near=(a,b,tol,m)=>ok(Math.abs(a-b)<=tol,`${m} (${a} against ${b}, within ${tol})`);
const BOX='cm-board-focus-box-v1',ZOOM='cm-board-zoom-v2',LIFE='cm-board-life-shut';
const {browser,base,stub,close}=await openBrowser({name:'board-mat-maximize',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const creature=(manaCost,power=2,toughness=2)=>({types:['Creature'],power,toughness,manaCost});
const fixtures={'Grizzly Bears':creature('{1}{G}'),'Hill Giant':creature('{3}{R}',3,3)};
const BOLT='Lightning Bolt';
const game=()=>runScenario({name:'Mat maximize',seats:4,pooledTaps:true,setup:[
 {seat:0,zone:'hand',cards:[BOLT,'Mountain','Hill Giant']},
 {seat:0,zone:'battlefield',cards:['Grizzly Bears','Hill Giant','Grizzly Bears','Mountain','Mountain','Mountain','Forest']},
 {seat:1,zone:'battlefield',cards:['Hill Giant','Forest']},{seat:2,zone:'battlefield',cards:['Grizzly Bears','Mountain']},{seat:3,zone:'battlefield',cards:['Forest']}],steps:[]},catalog.definition,fixtures).state;
function viewed(state,revision){
 const v=structuredClone(sample);v.revision=revision;v.seat=0;v.state=projectFor(state,0);v.status='playing';
 const actions=state.awaiting?null:legalActions(state,0);
 const choice=awaitingChoice(state) || {id:`priority:${revision}`,kind:'priority',mode:'one',min:1,max:1,options:actions.map((a,index)=>({index,label:a.label || a.kind,cardId:a.objectId,act:a.kind}))};
 v.decision=describeDecision(state,choice,actions,v.state);
 return {v,actions};
}
async function open(v,{width=1440,height=900,mode='focus',keep={},phone=false}={}){
 const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block',...(phone?{hasTouch:true,isMobile:true}:{})});
 await context.addInitScript(([mode,keep])=>{if(sessionStorage.getItem('mat-seeded'))return;sessionStorage.setItem('mat-seeded','1');localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');localStorage.setItem('cm-stage-rail','shut');for(const [k,x] of Object.entries(keep))localStorage.setItem(k,x);},[mode,keep]);
 const page=await context.newPage();page.setDefaultTimeout(60000);if(stub)await stub(page);
 const errors=[],sent=[];let socket;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const table={tableId:'max01',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===0?'human':'ai',you:p.playerId===0,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 await page.routeWebSocket(/\/api\/tables\/max01\/connect$/,s=>{socket=s;s.onMessage(m=>{const f=JSON.parse(m);sent.push(f);if(f.type==='check')s.send(JSON.stringify({type:'checked',choiceId:f.choiceId,ok:true,open:true,reasons:[],byAttacker:[]}));});s.send(JSON.stringify({type:'view',view:v}));});
 const settle=async(ms=200)=>{await page.waitForTimeout(ms);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
 const tuck=async()=>{if(phone)return;await page.evaluate(()=>{for(const sel of ['[data-action="board-stage-rail"][aria-expanded="true"]','[data-action="board-stage-side"][aria-expanded="true"]'])document.querySelector(sel)?.click();});await settle();};
 await page.goto(`${base}/index.html#table?id=max01`);
 await page.locator(phone?'#cm-board .cm-phone-rail':'#cm-board .cm-mat.is-you [data-arrange-card]').first().waitFor();
 if(mode==='full' && !phone)await page.locator('[data-engine=babylon][data-renderer=webgl]').waitFor();
 await settle(500);await tuck();
 return {page,context,errors,sent,settle,tuck,feed:async next=>{socket.send(JSON.stringify({type:'view',view:next}));await settle();}};
}
const shot=async(page,name)=>{if(process.env.MAT_SHOTS){mkdirSync(process.env.MAT_SHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.MAT_SHOTS,name+'.png')});}};
const BIG='#cm-board .cm-stage-big .cm-mat',FRONT='#cm-board .cm-stage-front .cm-mat',MAX='#cm-board [data-action="board-mat-max"]';
const rect=(page,sel=BIG)=>page.evaluate(sel=>{const el=document.querySelector(sel);if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x,y:r.y,r:r.right,b:r.bottom,w:r.width,h:r.height,scale:el.offsetWidth?r.width/el.offsetWidth:1};},sel);
const kept=(page,key)=>page.evaluate(k=>localStorage.getItem(k),key);
/* the button as a reader and a mouse find it */
const button=page=>page.evaluate(sel=>{const all=document.querySelectorAll(sel),el=all[0];if(!el)return {count:0};const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
 return {count:all.length,tag:el.tagName,type:el.type,name:el.getAttribute('aria-label'),pressed:el.getAttribute('aria-pressed'),hit:el.contains(document.elementFromPoint(x,y)),x:r.x,y:r.y,r:r.right,b:r.bottom,w:r.width,h:r.height,focused:document.activeElement===el};},MAX);
const press=async(page,settle)=>{const b=await button(page);await page.mouse.click(b.x+b.w/2,b.y+b.h/2);await settle(350);};
const bounds=page=>page.evaluate(()=>{const box=sel=>[...document.querySelectorAll(sel)].map(el=>el.getBoundingClientRect()).filter(r=>r.width && r.height);
 const hand=box('#cm-board .cm-stage-hand')[0],tabs=box('#cm-board .cm-stage-handle'),pop=box('#cm-board .cm-stage-actions, #cm-board .cm-required-popup')[0],cap=box('#cm-board .cm-stage-caption')[0];
 const drawer=id=>{const el=document.querySelector(`${id}.is-open`);return el?el.getBoundingClientRect():null;},a=drawer('#cm-actions-drawer'),s=drawer('#cm-stack-drawer');
 return {rear:box('#cm-board .cm-stage-rear').length,handles:document.querySelectorAll('#cm-board .cm-mat-handle').length,handTop:hand?hand.top:innerHeight,popBottom:pop?pop.bottom:0,leftTab:Math.max(0,...tabs.filter(r=>r.x<innerWidth/2).map(r=>r.right)),rightTab:Math.min(innerWidth,...tabs.filter(r=>r.x>innerWidth/2).map(r=>r.left)),
  caption:cap?{x:cap.x,y:cap.y,r:cap.right,b:cap.bottom}:null,actions:a?a.right:null,stack:s?s.left:null,w:innerWidth,h:innerHeight};});
/* a card of the hand under a real mouse */
const handHit=page=>page.evaluate(()=>{const cards=[...document.querySelectorAll('#cm-board .cm-stage-fan .cm-bcard[data-card]')];return cards.map(el=>{const r=el.getBoundingClientRect();for(let x=.1;x<.95;x+=.1)for(let y=.1;y<.95;y+=.1)if(el.contains(document.elementFromPoint(r.x+r.width*x,r.y+r.height*y)))return true;return false;});});
const life=page=>page.evaluate(()=>{const t=document.querySelector('#cm-board [data-action="board-life-toggle"]');return {open:t?.getAttribute('aria-expanded'),rows:[...document.querySelectorAll('#cm-board .cm-stage-life')].map(el=>({tag:el.tagName,seat:Number(el.dataset.seat),name:el.getAttribute('aria-label'),pressed:el.getAttribute('aria-pressed')}))};});
const seatShown=(page,sel=BIG)=>page.evaluate(sel=>Number(document.querySelector(sel)?.dataset.seat),sel);

try{
 const state=game(),{v,actions}=viewed(state,1),ids=(name,zone,seat=0)=>Object.values(state.objects).filter(o=>o.card===name && o.zone===zone && o.controller===seat).map(o=>o.id);
 const [bolt]=ids(BOLT,'hand'),[theirs]=ids('Hill Giant','battlefield',1),[bear]=ids('Grizzly Bears','battlefield'),[giant]=ids('Hill Giant','battlefield');
 /* ================================================================== Focus */
 {
  const {page,context,errors,sent,settle,tuck,feed}=await open(v);
  const r0=await rect(page),b0=await bounds(page),life0=await life(page);
  /* ---- the button ---- */
  let b=await button(page);
  eq([b.count,b.tag,b.type,b.name,b.pressed],[1,'BUTTON','button','Maximize this mat','false'],'one real button, named in whole words, not pressed');
  ok(b.hit,'a mouse at its middle presses it');
  ok(b.w>=24 && b.h>=24,`it is at least 24px each way (${b.w} by ${b.h})`);
  ok(b.b<=r0.y+1 && r0.y-b.b<=8,`it lies just over the mat's top edge, on no card (${b.b} against ${r0.y})`);
  ok(b.r<=r0.r+1 && r0.r-b.r<=8,`at the mat's right (${b.r} against ${r0.r})`);
  eq([b0.rear,b0.handles,life0.open],[3,8,'true'],'before: three other boards, eight handles, the life list open');
  ok(life0.rows.every(r=>r.tag==='SPAN'),'before: the life list\'s rows are text');
  eq([await kept(page,LIFE),await kept(page,ZOOM),await kept(page,BOX)],[null,null,null],'before: nothing kept');
  /* ---- on ---- */
  await press(page,settle);b=await button(page);
  eq([b.count,b.name,b.pressed,b.focused],[1,'Restore this mat','true',true],'pressed: it says Restore, is pressed, and keeps the keyboard');
  ok(b.hit,'pressed: a mouse still reaches it');
  const m=await rect(page),bm=await bounds(page);await shot(page,'max-focus');
  eq([bm.rear,bm.handles],[0,0],'maximized: no other board is drawn, and the mat has no handles');
  near(m.x,40,10,'maximized: the mat starts at the Actions tab\'s gutter');near(m.r,bm.w-40,10,'ends at the Stack tab\'s');
  ok(m.x>=bm.leftTab && m.r<=bm.rightTab,`and runs under neither tab (${m.x}..${m.r} in ${bm.leftTab}..${bm.rightTab})`);
  near(m.y,bm.popBottom,10,'maximized: the mat starts under the action pop-up');near(m.b,bm.handTop,10,'and ends at the hand');
  ok(m.y>=bm.popBottom && m.b<=bm.handTop,`and lies under neither (${m.y}..${m.b} in ${bm.popBottom}..${bm.handTop})`);
  ok(m.w>r0.w*1.5 && m.h>r0.h*1.15,`maximized: the mat is far larger than the fitted one (${m.w} by ${m.h} against ${r0.w} by ${r0.h})`);
  near(m.scale,1,.001,'maximized: the mat is drawn at 100%');
  ok(b.b<=m.y+1 && b.r<=m.r+1,'maximized: the button is still at the mat\'s top right, over no card');
  ok((await handHit(page)).every(Boolean),'maximized: every card of the hand is in a mouse\'s reach');
  eq(await page.evaluate(()=>[document.scrollingElement.scrollTop,document.scrollingElement.scrollLeft]),[0,0],'maximized: nothing scrolls');
  /* ---- the life list: shut while it lasts, and its rows choose a mat ---- */
  let l=await life(page);
  eq([l.open,l.rows.length,await kept(page,LIFE)],['false',0,null],'maximized: the life list is shut, and what is kept about it is not touched');
  await page.locator('#cm-board [data-action="board-life-toggle"]').click();await settle();l=await life(page);
  eq([l.open,await kept(page,LIFE)],['true',null],'opened while maximized: open, and still nothing kept');
  eq(l.rows.map(r=>[r.tag,r.seat,r.pressed]),[['BUTTON',0,'true'],['BUTTON',1,'false'],['BUTTON',2,'false'],['BUTTON',3,'false']],'its rows are buttons now, yours pressed');
  ok(/^View your board, 40 life/.test(l.rows[0].name) && /^View Maya's board, 40 life$/.test(l.rows[1].name),`each named by what it shows (${l.rows[0].name}; ${l.rows[1].name})`);
  {const cap=(await bounds(page)).caption,mm=await rect(page);ok(cap.r<=mm.x || cap.b<=mm.y,`the open life list lies beside the mat, not over it (${JSON.stringify(cap)} against ${mm.x},${mm.y})`);}
  await page.locator('#cm-board button.cm-stage-life[data-seat="1"]').click();await settle(300);
  eq([await seatShown(page),(await button(page)).pressed,(await bounds(page)).rear],[1,'true',0],'a row pressed: that player\'s mat is the one drawn, maximized as the first was');
  ok(await page.evaluate(()=>document.activeElement?.matches('button.cm-stage-life[data-seat="1"]')),'and the row keeps the keyboard');
  eq((await life(page)).rows.map(r=>r.pressed),['false','true','false','false'],'the row of the mat shown is the pressed one');
  await shot(page,'max-focus-other-seat');
  await page.locator('#cm-board button.cm-stage-life[data-seat="0"]').click();await settle(300);
  eq(await seatShown(page),0,'your row pressed: your mat again');
  await page.locator('#cm-board [data-action="board-life-toggle"]').click();await settle();
  /* ---- a drawer that opens narrows the mat ---- */
  await page.locator('.cm-stage-handle[data-action=board-stage-rail]').click();await settle(350);
  {const d=await bounds(page),mm=await rect(page);ok(d.actions>200,'the Actions drawer is open');ok(mm.x>=d.actions,`the Actions drawer open: the mat starts where the drawer ends (${mm.x} against ${d.actions})`);near(mm.x,d.actions,12,'and no further');near(mm.r,m.r,1,'its right edge stays');}
  await page.locator('.cm-stage-handle[data-action=board-stage-side]').click();await settle(350);
  {const d=await bounds(page),mm=await rect(page);ok(d.stack!==null && mm.r<=d.stack,`the Stack drawer open too: the mat ends where it begins (${mm.r} against ${d.stack})`);ok(mm.w>=300,`and is still a mat (${mm.w} wide)`);await shot(page,'max-focus-drawers');}
  await tuck();
  {const mm=await rect(page);for(const k of ['x','y','w','h'])near(mm[k],m[k],1,`both shut again: the maximized mat's ${k} is back`);}
  /* ---- what points at a mat that is not drawn ---- */
  /* a spell's target on another player's mat: chosen in its pop-up */
  await page.locator(`#cm-board .cm-stage-fan .cm-bcard[data-card="${bolt}"]`).click();await settle(250);
  await page.locator('#cm-card-menu [data-act="cast"]').click();await settle(300);
  const reach=sel=>page.evaluate(sel=>{const el=document.querySelector(sel);if(!el)return null;const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));},sel);
  const TARGET=`.cm-required-popup [data-action=board-flow-choice][data-peek-card="${theirs}"]`;
  eq(await reach(TARGET),true,'a spell cast while maximized: the creature on the mat that is not drawn is offered in the pop-up, in a mouse\'s reach');
  ok(/Hill Giant · Maya/.test(await page.locator('.cm-required-popup').innerText()),'and is named with its player, since its mat cannot say whose it is');
  await page.locator(TARGET).click();await settle(250);
  await page.locator('[data-action=board-flow-confirm]').click();
  for(let i=0;i<100 && !sent.some(s=>s.type==='act');i++)await page.waitForTimeout(20);
  {const act=sent.filter(s=>s.type==='act'),a=actions[act[0]?.indices?.[0]];eq([act.length,a?.kind,a?.objectId,a?.targets?.[0]?.id],[1,'cast',bolt,theirs],'chosen and confirmed there, the spell is sent at that creature');}
  eq([(await button(page)).pressed,(await bounds(page)).rear],['true',0],'and the mat is still maximized');
  /* attackers: sent at a player from the pop-up */
  const fight=structuredClone(v);fight.revision=2;fight.state.phase='COMBAT_DECLARE_ATTACKERS';
  fight.decision={id:'declare-attackers:2',kind:'attackers',mode:'many',title:'Declare attackers',min:0,max:2,options:[bear,giant].map((cardId,index)=>({index,label:'Attack',cardId,defenderId:1}))};
  await feed(fight);
  eq(await reach('.cm-required-popup [data-action=board-attack-target][data-target="1:"]'),true,'declaring attackers while maximized: the player to attack is in the pop-up, in a mouse\'s reach');
  {const mm=await rect(page),bb=await bounds(page);eq([(await button(page)).pressed,bb.rear],['true',0],'and the mat stays maximized under it');near(mm.x,m.x,1,'where it was: the question lies over the board, as it does over the fitted one');near(mm.w,m.w,1,'and as wide');}
  await shot(page,'max-focus-attackers');
  /* blockers: set in their panel, the attacker beside your creatures */
  const block=structuredClone(v);block.revision=3;block.state.phase='COMBAT_DECLARE_BLOCKERS';block.state.turnPlayerId=1;
  block.state.combat={attacks:[{attacker:theirs,defender:0,blockers:[],blocked:false}]};
  block.decision={id:'declare-blockers:3',kind:'blockers',mode:'many',title:'Declare blockers',min:0,max:2,exclusiveBy:'cardId',options:[bear,giant].map((cardId,index)=>({index,label:'Block',cardId,attackerId:theirs})),legalBlocks:[bear,giant].map(blocker=>({blocker,attackers:[theirs]}))};
  await feed(block);
  eq(await reach(`.cm-combat [data-action=board-block-attacker][data-attacker="${theirs}"]`),true,'declaring blockers while maximized: the attacker from the mat that is not drawn is in the blocks panel, in a mouse\'s reach');
  eq((await button(page)).pressed,'true','and the mat stays maximized');
  await shot(page,'max-focus-blocks');
  const again=structuredClone(v);again.revision=4;await feed(again);
  /* ---- off: everything as it was ---- */
  await press(page,settle);b=await button(page);
  eq([b.name,b.pressed,b.focused],['Maximize this mat','false',true],'pressed again: it says Maximize, is not pressed, and keeps the keyboard');
  {const r=await rect(page),bb=await bounds(page),ll=await life(page);
   for(const k of ['x','y','w','h'])near(r[k],r0[k],1,`restored: the mat's ${k} is what it was`);
   eq([bb.rear,bb.handles,ll.open],[3,8,'true'],'restored: the other boards, the handles and the open life list are back');
   ok(ll.rows.every(x=>x.tag==='SPAN'),'restored: the life list\'s rows are text again');
   eq([await kept(page,LIFE),await kept(page,ZOOM),await kept(page,BOX)],[null,null,null],'restored: maximize kept nothing of its own');}
  /* ---- a change of view ends it ---- */
  await press(page,settle);eq((await button(page)).pressed,'true','maximized again');
  await page.locator('#cm-board [data-action=board-camera]').click();await settle(150);
  await page.locator('#cm-board .cm-stage-camera [data-action=board-view][data-view="full"]').click();
  await page.locator('[data-engine=babylon][data-renderer=webgl]').waitFor();await settle(500);
  {const bb=await button(page);eq([bb.count,bb.pressed,(await bounds(page)).rear],[1,'false',3],'in 3D after a change of view: the button is there, not pressed, and the other boards are drawn');}
  eq(errors,[],'Focus: no browser errors');await context.close();
 }
 /* ================================================================== Focus: the zoom and a kept rectangle come back */
 {
  const {page,context,errors,settle}=await open(v,{keep:{[ZOOM]:'130',[BOX]:JSON.stringify({l:.1,t:.2,r:.3,b:.05}),[LIFE]:'1'}});
  const r0=await rect(page),box0=await kept(page,BOX);
  near(r0.scale,1.3,.01,'before: the mat is drawn at the kept 130%');
  eq((await life(page)).open,'false','before: the life list is shut, as kept');
  await press(page,settle);
  const m=await rect(page),bm=await bounds(page);
  near(m.scale,1,.001,'maximized: the mat is drawn at 100%, whatever zoom is kept');
  near(m.x,40,10,'maximized from a kept rectangle: the mat still starts at the Actions tab\'s gutter');near(m.r,bm.w-40,10,'and ends at the Stack tab\'s');near(m.b,bm.handTop,10,'and at the hand');
  eq([await kept(page,ZOOM),await kept(page,BOX),await kept(page,LIFE)],['130',box0,'1'],'maximized: the kept zoom, rectangle and life list are not touched');
  /* the zoom moved while maximized is not kept either */
  await page.locator('[data-action="board-camera"]').click();await settle();
  eq(await page.locator('#cm-board [data-mat-size]').count(),0,'maximized: Camera has no Width or Height');
  const zoom=page.locator('#cm-board [data-stage-camera="zoom"]');
  if(await zoom.count()){await zoom.focus();await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');await settle(400);eq(await kept(page,ZOOM),'130','a zoom changed while maximized is not kept');}
  await page.keyboard.press('Escape');await settle();
  await press(page,settle);
  const r1=await rect(page);
  for(const k of ['x','y','w','h'])near(r1[k],r0[k],1,`restored: the kept rectangle's ${k}, at the kept zoom`);
  near(r1.scale,1.3,.01,'restored: 130% again');
  eq([await kept(page,ZOOM),await kept(page,BOX),await kept(page,LIFE),(await life(page)).open],['130',box0,'1','false'],'restored: everything kept is as it was, and the life list is shut as it was');
  eq(errors,[],'kept: no browser errors');await context.close();
 }
 /* ================================================================== 3D */
 {
  const {page,context,errors,settle}=await open(v,{mode:'full'});
  const f0=await rect(page,FRONT),b0=await bounds(page);
  let b=await button(page);
  eq([b.count,b.name,b.pressed],[1,'Maximize this mat','false'],'3D: the same button');
  ok(b.hit,'3D: a mouse at its middle presses it');
  eq(b0.rear,3,'3D before: three other boards');
  await press(page,settle);await settle(400);b=await button(page);
  eq([b.name,b.pressed,b.focused],['Restore this mat','true',true],'3D pressed: it says Restore, is pressed, and keeps the keyboard');
  ok(b.hit,'3D pressed: a mouse still reaches it');
  const f1=await rect(page,FRONT),b1=await bounds(page);await shot(page,'max-3d');
  eq(b1.rear,0,'3D maximized: no other board is drawn');
  ok(f1.y<f0.y-40,`3D maximized: your board starts where the others began (${f1.y} against ${f0.y})`);
  ok(f1.h>f0.h+40,`and is that much deeper (${f1.h} against ${f0.h})`);
  ok((await handHit(page)).every(Boolean),'3D maximized: every card of the hand is in a mouse\'s reach');
  eq((await life(page)).open,'false','3D maximized: the life list is shut');
  await page.locator('#cm-board [data-action="board-life-toggle"]').click();await settle();
  await page.locator('#cm-board button.cm-stage-life[data-seat="2"]').click();await settle(500);
  eq([await seatShown(page,FRONT),(await button(page)).pressed,(await bounds(page)).rear],[2,'true',0],'3D maximized: a life row shows that player\'s board, maximized');
  await page.locator('#cm-board button.cm-stage-life[data-seat="0"]').click();await settle(500);
  await page.locator('#cm-board [data-action="board-life-toggle"]').click();await settle();
  await press(page,settle);await settle(400);
  const f2=await rect(page,FRONT),b2=await bounds(page);
  eq([(await button(page)).pressed,b2.rear,(await life(page)).open],['false',3,'true'],'3D restored: the other boards and the open life list are back');
  for(const k of ['x','y','w','h'])near(f2[k],f0[k],1.5,`3D restored: your board's ${k} is what it was`);
  eq(await kept(page,LIFE),null,'3D: maximize kept nothing about the life list');
  eq(errors,[],'3D: no browser errors');await context.close();
 }
 /* ================================================================== 3D in a low window: the turn box, and the drawers */
 {
  const {page,context,errors,settle}=await open(v,{mode:'full',width:1280,height:720});
  await press(page,settle);await settle(400);
  /* the cards of the board that the turn box lies over */
  const under=()=>page.evaluate(()=>{const cap=document.querySelector('#cm-board .cm-stage-caption').getBoundingClientRect();
   return [...document.querySelectorAll('#cm-board .cm-stage-front .cm-bcard')].filter(el=>{const r=el.getBoundingClientRect();return r.width && r.left<cap.right && r.right>cap.left && r.top<cap.bottom && r.bottom>cap.top;}).length;});
  const f1=await rect(page,FRONT);
  eq(await under(),0,'3D maximized at 1280 by 720, the life list shut: the turn box lies over no card');
  await page.locator('#cm-board [data-action="board-life-toggle"]').click();await settle(450);
  eq((await life(page)).open,'true','the life list opens');
  eq(await under(),0,'and lies over no card: the board gives up its far left corner to it');
  const f2=await rect(page,FRONT);
  ok(f2.x>f1.x+20,`the board starts further right while the list is open (${f2.x} against ${f1.x})`);near(f2.r,f1.r,1.5,'and ends where it did');
  ok(f2.w>f1.w*.6,`and keeps most of its width (${f2.w} of ${f1.w})`);await shot(page,'max-3d-life');
  await page.locator('#cm-board [data-action="board-life-toggle"]').click();await settle(450);
  {const f3=await rect(page,FRONT);for(const k of ['x','w'])near(f3[k],f1[k],1.5,`the list shut again: the board's ${k} is back`);}
  /* a drawer lies over 3D's board: the button keeps clear of it and its tab */
  await page.locator('.cm-stage-handle[data-action=board-stage-side]').click();await settle(400);
  let b=await button(page);const stack=await page.evaluate(()=>document.querySelector('#cm-stack-drawer.is-open')?.getBoundingClientRect().left ?? null);
  ok(stack!==null,'the Stack drawer is open');ok(b.hit,'the Stack drawer open: a mouse still presses the button');ok(b.x+b.w<=stack,`and it stands left of the drawer (${b.x+b.w} against ${stack})`);
  await page.locator('.cm-stage-handle[data-action=board-stage-rail]').click();await settle(400);
  b=await button(page);ok(b.hit,'both drawers open: a mouse still presses the button');await shot(page,'max-3d-drawers');
  await press(page,settle);await settle(400);
  eq([(await button(page)).pressed,(await bounds(page)).rear],['false',3,],'and pressed there it restores the board');
  eq(errors,[],'3D in a low window: no browser errors');await context.close();
 }
 /* ================================================================== a phone has no such button */
 {
  const {page,context,errors}=await open(v,{width:390,height:844,phone:true});
  eq([(await button(page)).count,await page.locator('#cm-board .cm-mat-handle').count(),await page.locator('#cm-board [data-drag="matside"]').count()],[0,0,0],'the phone board has no maximize button, no handles and no divider');
  eq(errors,[],'phone: no browser errors');await context.close();
 }
}finally{await close();}
console.log(`board-mat-maximize: ${checks} checks passed`);
