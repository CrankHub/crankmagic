/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* BOARD MAT MAXIMIZE: MAX MODE (ROB-697; Rob, 2026-12-25: "two modes, standard and max. Max should be like a maximized window icon, which is an industry standard
   image. Use that in the table dropdown ... your board container that also contains the other three boards along the top ... You don't switch back and forth
   between the top and the side ... default to the top. Then the container of the player's board plus the other three at the top and small, and maximizes the
   entire physical screen and takes the browser to full screen mode"). It replaces ROB-675's button on the mat and its one-mat state: every board stays drawn,
   so nothing points at a mat that is not there, and the life list is as it was.

   Proven here, from clean storage, in a real Chromium that goes into full screen and comes out of it:
     * the Table menu's first item: a real button, the window symbol and the word Maximize, in a mouse's reach, in Focus and in 3D; none on a phone;
     * pressed in Focus: the browser is in full screen, your mat is its whole room (margin to margin, from under the others' row down to the hand), the other
       three are in their row along the top, small, where they were; no handles, no outline, no Width or Height; the zoom is 100% while it lasts and the kept
       zoom and rectangle are not touched; the item now says Restore, with two windows;
     * a drawer that opens moves nothing; the mat follows the screen as its size changes; a change of view keeps Max, and coming back to Focus it is the room;
     * Restore gives back the mat to the pixel, the zoom, the handles, and leaves the full screen; so does the browser leaving the full screen by itself
       (Escape is the browser's own: here the page's exitFullscreen stands in for it, the same event); a reload does not start in Max;
     * 3D: the full screen and nothing else, every board drawn, and back.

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
const RECT='cm-board-mat-rect-v1',ZOOM='cm-board-zoom-v2',LIFE='cm-board-life-shut';
const {browser,base,stub,close}=await openBrowser({name:'board-mat-maximize',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const creature=(manaCost,power=2,toughness=2)=>({types:['Creature'],power,toughness,manaCost});
const fixtures={'Grizzly Bears':creature('{1}{G}'),'Hill Giant':creature('{3}{R}',3,3)};
const game=()=>runScenario({name:'Mat maximize',seats:4,pooledTaps:true,setup:[
 {seat:0,zone:'hand',cards:['Lightning Bolt','Mountain','Hill Giant']},
 {seat:0,zone:'battlefield',cards:['Grizzly Bears','Hill Giant','Grizzly Bears','Mountain','Mountain','Mountain','Forest']},
 {seat:1,zone:'battlefield',cards:['Hill Giant','Forest']},{seat:2,zone:'battlefield',cards:['Grizzly Bears','Mountain']},{seat:3,zone:'battlefield',cards:['Forest']}],steps:[]},catalog.definition,fixtures).state;
function viewed(state,revision){
 const v=structuredClone(sample);v.revision=revision;v.seat=0;v.state=projectFor(state,0);v.status='playing';
 const actions=state.awaiting?null:legalActions(state,0);
 const choice=awaitingChoice(state) || {id:`priority:${revision}`,kind:'priority',mode:'one',min:1,max:1,options:actions.map((a,index)=>({index,label:a.label || a.kind,cardId:a.objectId,act:a.kind}))};
 v.decision=describeDecision(state,choice,actions,v.state);
 return {v,actions};
}
async function open(v,{width=1440,height=900,mode='focus',keep={},phone=false,noFull=false}={}){
 const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block',...(phone?{hasTouch:true,isMobile:true}:{})});
 await context.addInitScript(([mode,keep])=>{if(sessionStorage.getItem('mat-seeded'))return;sessionStorage.setItem('mat-seeded','1');localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');localStorage.setItem('cm-stage-rail','shut');for(const [k,x] of Object.entries(keep))localStorage.setItem(k,x);},[mode,keep]);
 /* a browser that has no full screen to give says so beforehand, as a page embedded without leave to does */
 if(noFull)await context.addInitScript(()=>Object.defineProperty(Document.prototype,'fullscreenEnabled',{get:()=>false}));
 const page=await context.newPage();page.setDefaultTimeout(60000);if(stub)await stub(page);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const table={tableId:'max01',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===0?'human':'ai',you:p.playerId===0,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 await page.routeWebSocket(/\/api\/tables\/max01\/connect$/,s=>{s.onMessage(()=>{});s.send(JSON.stringify({type:'view',view:v}));});
 const settle=async(ms=200)=>{await page.waitForTimeout(ms);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
 const tuck=async()=>{if(phone)return;await page.evaluate(()=>{for(const sel of ['[data-action="board-stage-rail"][aria-expanded="true"]','[data-action="board-stage-side"][aria-expanded="true"]'])document.querySelector(sel)?.click();});await settle();};
 const ready=async()=>{await page.locator(phone?'#cm-board .cm-phone-rail':'#cm-board .cm-mat.is-you [data-arrange-card]').first().waitFor();if(mode==='full' && !phone)await page.locator('[data-engine=babylon][data-renderer=webgl]').waitFor();await settle(500);await tuck();};
 await page.goto(`${base}/index.html#table?id=max01`);await ready();
 return {page,context,errors,settle,tuck,reload:async()=>{await page.reload();await ready();}};
}
const shot=async(page,name)=>{if(process.env.MAT_SHOTS){mkdirSync(process.env.MAT_SHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.MAT_SHOTS,name+'.png')});}};
const BIG='#cm-board .cm-stage-big .cm-mat',FRONT='#cm-board .cm-stage-front .cm-mat',ITEM='#cm-table-menu [data-action="board-max"]',TABLE='#cm-board [data-action="board-table-menu"]';
const rect=(page,sel=BIG)=>page.evaluate(sel=>{const el=document.querySelector(sel);if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x,y:r.y,r:r.right,b:r.bottom,w:r.width,h:r.height,scale:el.offsetWidth?r.width/el.offsetWidth:1};},sel);
const kept=(page,key)=>page.evaluate(k=>localStorage.getItem(k),key);
/* a card of the hand under a real mouse */
const handHit=page=>page.evaluate(()=>{const cards=[...document.querySelectorAll('#cm-board .cm-stage-fan .cm-bcard[data-card]')];return cards.map(el=>{const r=el.getBoundingClientRect();for(let x=.1;x<.95;x+=.1)for(let y=.1;y<.95;y+=.1)if(el.contains(document.elementFromPoint(r.x+r.width*x,r.y+r.height*y)))return true;return false;});});
const life=page=>page.evaluate(()=>{const t=document.querySelector('#cm-board [data-action="board-life-toggle"]');return {open:t?.getAttribute('aria-expanded'),rows:[...document.querySelectorAll('#cm-board .cm-stage-life')].map(el=>el.tagName)};});
/* the board's mode as it says it, and as the browser has it */
const state=page=>page.evaluate(()=>({max:document.getElementById('cm-board').hasAttribute('data-max'),full:document.fullscreenElement===document.documentElement,any:!!document.fullscreenElement}));
/* what stands around the mat */
const bounds=page=>page.evaluate(()=>{const box=sel=>[...document.querySelectorAll(sel)].map(el=>el.getBoundingClientRect()).filter(r=>r.width && r.height);
 const rear=box('#cm-board .cm-stage-rear'),hand=box('#cm-board .cm-stage-hand')[0];
 return {rear:rear.map(r=>({x:r.x,y:r.y,r:r.right,b:r.bottom,w:r.width,h:r.height})),rearBottom:Math.max(0,...rear.map(r=>r.bottom)),handles:document.querySelectorAll('#cm-board .cm-mat-handle').length,outline:document.querySelectorAll('#cm-board .cm-mat-outline').length,handTop:hand?hand.top:innerHeight,w:innerWidth,h:innerHeight,
  scroll:[document.scrollingElement.scrollTop,document.scrollingElement.scrollLeft,document.getElementById('cm-board').scrollTop,document.querySelector('.cm-stage-region').scrollLeft]};});
/* the Table menu's item, as a reader and a mouse find it: the menu opened if it is shut */
const item=async page=>{if(!await page.locator('#cm-table-menu').count()){await page.locator(TABLE).click();await page.locator('#cm-table-menu').waitFor();}
 return page.evaluate(sel=>{const all=document.querySelectorAll('#cm-board [data-action="board-max"]'),el=document.querySelector(sel);if(!el)return {count:all.length};const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,svg=el.querySelector('svg');
  return {count:all.length,tag:el.tagName,type:el.type,text:el.textContent.trim(),title:el.title,first:el.parentElement.firstElementChild===el,hit:el.contains(document.elementFromPoint(x,y)),x,y,w:r.width,h:r.height,
   svg:svg?{hidden:svg.getAttribute('aria-hidden'),w:svg.getBoundingClientRect().width,shapes:[...svg.children].map(c=>c.tagName.toLowerCase()),d:svg.innerHTML}:null,left:svg?svg.getBoundingClientRect().right<=[...el.childNodes].filter(n=>n.nodeType===3).map(n=>{const g=document.createRange();g.selectNodeContents(n);return g.getBoundingClientRect().left;})[0]+1:false};},ITEM);};
/* pressed with a real mouse: the full screen is asked for from the press itself */
const press=async(page,settle,on)=>{const b=await item(page);await page.mouse.click(b.x,b.y);await page.waitForFunction(v=>!!document.fullscreenElement===v && document.getElementById('cm-board').hasAttribute('data-max')===v,on,{timeout:15000});await settle(450);};
/* the mat is its whole room: margin to margin, from the others' row to the hand */
const isRoom=async(page,m,bb,at)=>{near(m.x,10,1,`${at}: the mat starts a margin from the screen's left edge`);near(m.r,bb.w-10,1,`${at}: and ends a margin from its right`);
 ok(m.y>=bb.rearBottom && m.y-bb.rearBottom<=40,`${at}: it starts just under the others' row (${m.y} against ${bb.rearBottom})`);
 ok(m.b<=bb.handTop+1 && bb.handTop-m.b<=40,`${at}: and runs down to the hand (${m.b} against ${bb.handTop})`);near(m.scale,1,.001,`${at}: drawn at 100%`);};

try{
 const {v}=viewed(game(),1);
 /* ================================================================== Focus */
 {
  const {page,context,errors,settle,tuck}=await open(v);
  const r0=await rect(page),b0=await bounds(page),life0=await life(page);
  /* ---- the item ---- */
  let b=await item(page);
  eq([b.count,b.tag,b.type,b.text,b.first],[1,'BUTTON','button','Maximize',true],'the Table menu\'s first item is one real button that says Maximize');
  ok(b.hit,'a mouse at its middle presses it');ok(b.h>=24 && b.w>=80,`it is a menu item's size (${b.w} by ${b.h})`);
  ok(b.svg && b.svg.hidden==='true' && b.svg.w>=12 && b.left,`the window symbol stands before the word, for the eye only (${JSON.stringify(b.svg)})`);
  eq(b.svg.shapes,['rect','path'],'one window: a frame and its title bar');
  ok(/whole screen/.test(b.title),`its tip says what it does (${b.title})`);
  await shot(page,'max-menu');
  eq([b0.rear.length,b0.handles,b0.outline],[3,8,1],'before: three other boards, eight handles and the outline they show');
  eq([await kept(page,RECT),await kept(page,ZOOM),await kept(page,LIFE),await state(page)],[null,null,null,{max:false,full:false,any:false}],'before: nothing kept, a window');
  /* ---- on ---- */
  await press(page,settle,true);
  eq(await state(page),{max:true,full:true,any:true},'pressed: the board is in Max, and the page is the browser\'s full screen');
  eq([await page.locator('#cm-table-menu').count(),await page.evaluate(sel=>document.activeElement===document.querySelector(sel),TABLE)],[0,true],'the menu has shut and the Table button keeps the keyboard');
  const m=await rect(page),bm=await bounds(page);await shot(page,'max-focus');
  await isRoom(page,m,bm,'Max');
  ok(m.w>r0.w*1.5,`the mat is far wider than the one it was (${m.w} against ${r0.w})`);
  eq(bm.rear.length,3,'Max: the other three boards are drawn');
  ok(bm.rear.every((r,i)=>Math.abs(r.x-b0.rear[i].x)<1 && Math.abs(r.y-b0.rear[i].y)<1 && Math.abs(r.w-b0.rear[i].w)<1),'in their row along the top, where they were');
  ok(bm.rear.every(r=>r.b<=m.y && r.h<=150 && r.w<=m.w/3),`small, and over your mat (${JSON.stringify(bm.rear.map(r=>[Math.round(r.w),Math.round(r.h)]))})`);
  eq([bm.handles,bm.outline],[0,0],'Max: the mat has no handles and no outline: its size is the screen\'s');
  ok((await handHit(page)).every(Boolean),'Max: every card of the hand is in a mouse\'s reach');
  eq(bm.scroll,[0,0,0,0],'Max: nothing scrolls');
  eq(await life(page),life0,'Max: the life list is as it was');
  eq([await kept(page,RECT),await kept(page,ZOOM),await kept(page,LIFE)],[null,null,null],'Max keeps nothing of its own');
  /* ---- the item says Restore ---- */
  b=await item(page);
  eq([b.count,b.text,b.first],[1,'Restore',true],'in Max the item says Restore');
  ok(b.hit && b.svg && b.svg.shapes.length===2 && /V/.test(b.svg.d),'with two windows, one behind the other');
  ok(/size you set/.test(b.title),`its tip says what comes back (${b.title})`);
  await shot(page,'max-menu-restore');
  await page.locator(TABLE).click();await settle(120);
  /* ---- a drawer that opens moves nothing ---- */
  await page.locator('.cm-stage-handle[data-action=board-stage-rail]').click();await settle(400);
  await page.locator('.cm-stage-handle[data-action=board-stage-side]').click();await settle(400);
  ok(await page.locator('#cm-actions-drawer.is-open').count()===1 && await page.locator('#cm-stack-drawer.is-open').count()===1,'both drawers are open');
  {const mm=await rect(page);for(const k of ['x','y','w','h'])near(mm[k],m[k],.6,`both drawers open: the mat's ${k} is what it was`);}
  await shot(page,'max-focus-drawers');await tuck();
  /* ---- the mat follows the screen ---- */
  for(const [w,h] of [[1920,1080],[1280,720]]){
   await page.setViewportSize({width:w,height:h});await settle(500);
   await isRoom(page,await rect(page),await bounds(page),`Max at ${w} by ${h}`);
   eq([(await bounds(page)).rear.length,await state(page)],[3,{max:true,full:true,any:true}],`Max at ${w} by ${h}: three other boards, still Max`);
  }
  await page.setViewportSize({width:1440,height:900});await settle(500);
  /* ---- a change of view keeps it ---- */
  await page.locator('#cm-board [data-action=board-camera]').click();await settle(150);
  eq(await page.locator('#cm-board [data-mat-size]').count(),0,'Max: Camera has no Width or Height');
  await page.locator('#cm-board .cm-stage-camera [data-action=board-view][data-view="full"]').click();
  await page.locator('[data-engine=babylon][data-renderer=webgl]').waitFor();await settle(600);
  eq([await state(page),(await bounds(page)).rear.length],[{max:true,full:true,any:true},3],'in 3D after a change of view: still Max, in full screen, every board drawn');
  if(!await page.locator('#cm-board .cm-stage-camera>div').count())await page.locator('#cm-board [data-action=board-camera]').click();
  await page.locator('#cm-board .cm-stage-camera [data-action=board-view][data-view="focus"]').click();await settle(600);
  if(await page.locator('#cm-board .cm-stage-camera>div').count())await page.locator('#cm-board [data-action=board-camera]').click();
  await tuck();
  {const mm=await rect(page);for(const k of ['x','y','w','h'])near(mm[k],m[k],1,`back in Focus: the Max mat's ${k} is what it was`);}
  /* ---- off: everything as it was ---- */
  await press(page,settle,false);
  eq(await state(page),{max:false,full:false,any:false},'Restore pressed: Standard again, and the full screen is left');
  ok(await page.evaluate(sel=>document.activeElement===document.querySelector(sel),TABLE),'the Table button keeps the keyboard');
  {const r=await rect(page),bb=await bounds(page);
   for(const k of ['x','y','w','h'])near(r[k],r0[k],1,`restored: the mat's ${k} is what it was`);
   eq([bb.rear.length,bb.handles,bb.outline],[3,8,1],'restored: the handles and their outline are back');
   eq([await kept(page,RECT),await kept(page,ZOOM),await kept(page,LIFE)],[null,null,null],'restored: Max kept nothing');}
  b=await item(page);eq(b.text,'Maximize','and the item says Maximize again');await page.locator(TABLE).click();await settle(120);
  /* ---- the browser leaves the full screen by itself ---- */
  await press(page,settle,true);
  await page.evaluate(()=>document.exitFullscreen());
  await page.waitForFunction(()=>!document.fullscreenElement && !document.getElementById('cm-board').hasAttribute('data-max'),null,{timeout:15000});await settle(450);
  {const r=await rect(page),bb=await bounds(page);
   for(const k of ['x','y','w','h'])near(r[k],r0[k],1,`the full screen left by the browser: Max ends with it, and the mat's ${k} is what it was`);
   eq([bb.handles,(await item(page)).text],[8,'Maximize'],'the handles are back and the item says Maximize');}
  eq(errors,[],'Focus: no browser errors');await context.close();
 }
 /* ================================================================== Focus: the zoom and a kept rectangle come back */
 {
  const box0=JSON.stringify({x:-500,y:20,w:1100,h:430,c:700});
  const {page,context,errors,settle,reload}=await open(v,{keep:{[ZOOM]:'130',[RECT]:box0,[LIFE]:'1'}});
  const r0=await rect(page);
  near(r0.scale,1.3,.01,'before: the mat is drawn at the kept 130%');near(r0.w/r0.scale,1100,1,'before: at the kept width');near(r0.h/r0.scale,430,1,'and height');
  eq((await life(page)).open,'false','before: the life list is shut, as kept');
  await press(page,settle,true);
  await isRoom(page,await rect(page),await bounds(page),'Max from a kept rectangle and a kept zoom');
  eq([await kept(page,ZOOM),await kept(page,RECT),await kept(page,LIFE),(await life(page)).open],['130',box0,'1','false'],'Max: the kept zoom, rectangle and life list are not touched');
  /* the zoom moved while in Max is not kept either */
  await page.locator('[data-action="board-camera"]').click();await settle();
  const zoom=page.locator('#cm-board [data-stage-camera="zoom"]');
  eq(await zoom.count(),1,'Max: Camera still has its Zoom');
  await zoom.focus();await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');await settle(450);
  ok((await rect(page)).scale>1.005,'the zoom moves the Max board for now');eq(await kept(page,ZOOM),'130','and a zoom changed in Max is not kept');
  await page.locator('[data-action="board-camera"]').click();await settle(120);
  await press(page,settle,false);
  const r1=await rect(page);
  for(const k of ['x','y','w','h'])near(r1[k],r0[k],1,`restored: the kept rectangle's ${k}, at the kept zoom`);
  near(r1.scale,1.3,.01,'restored: 130% again');
  eq([await kept(page,ZOOM),await kept(page,RECT),await kept(page,LIFE),(await life(page)).open],['130',box0,'1','false'],'restored: everything kept is as it was');
  /* a reload does not start in Max */
  await press(page,settle,true);await reload();
  eq(await state(page),{max:false,full:false,any:false},'a reload in Max: the board opens in Standard, in a window');
  {const r=await rect(page);for(const k of ['x','y','w','h'])near(r[k],r0[k],1,`and the mat's ${k} is the kept one`);}
  eq(errors,[],'kept: no browser errors');await context.close();
 }
 /* ================================================================== a browser with no full screen to give */
 {
  const {page,context,errors,settle}=await open(v,{noFull:true});
  const r0=await rect(page),b0=await bounds(page);
  let b=await item(page);
  eq([b.count,b.text,b.hit],[1,'Maximize',true],'no full screen to give: the item is there all the same');
  await page.mouse.click(b.x,b.y);await page.locator('#cm-board[data-max]').waitFor();await settle(450);
  eq(await state(page),{max:true,full:false,any:false},'no full screen to give: the board is in Max in its window, and the browser was not asked for one');
  const m=await rect(page),bm=await bounds(page);
  await isRoom(page,m,bm,'Max in a window');
  ok(m.w>r0.w*1.5 && bm.rear.length===3,'Max in a window: the mat is the whole room and every board is drawn');
  b=await item(page);eq(b.text,'Restore','Max in a window: the item says Restore');
  await page.mouse.click(b.x,b.y);await page.waitForFunction(()=>!document.getElementById('cm-board').hasAttribute('data-max'));await settle(450);
  const r2=await rect(page);
  eq(await state(page),{max:false,full:false,any:false},'Max in a window, restored: Standard again');
  for(const k of ['x','y','w','h'])near(r2[k],r0[k],1,`Max in a window, restored: the mat's ${k} is what it was`);
  eq(errors,[],'no full screen to give: no browser errors');await context.close();
 }
 /* ================================================================== 3D */
 {
  const {page,context,errors,settle}=await open(v,{mode:'full'});
  const f0=await rect(page,FRONT),b0=await bounds(page);
  let b=await item(page);
  eq([b.count,b.text,b.first],[1,'Maximize',true],'3D: the same item, first in the Table menu');
  ok(b.hit,'3D: a mouse at its middle presses it');
  eq(b0.rear.length,3,'3D before: three other boards');
  await press(page,settle,true);await settle(400);
  eq(await state(page),{max:true,full:true,any:true},'3D pressed: Max, in the browser\'s full screen');
  eq((await bounds(page)).rear.length,3,'3D in Max: every board is drawn: the table already fills the screen');
  ok((await handHit(page)).every(Boolean),'3D in Max: every card of the hand is in a mouse\'s reach');
  eq((await item(page)).text,'Restore','3D in Max: the item says Restore');await shot(page,'max-3d');
  await press(page,settle,false);await settle(400);
  const f2=await rect(page,FRONT);
  eq([await state(page),(await bounds(page)).rear.length],[{max:false,full:false,any:false},3],'3D restored: a window again, every board drawn');
  for(const k of ['x','y','w','h'])near(f2[k],f0[k],1.5,`3D restored: your board's ${k} is what it was`);
  eq(errors,[],'3D: no browser errors');await context.close();
 }
 /* ================================================================== a phone has no such item */
 {
  const {page,context,errors}=await open(v,{width:390,height:844,phone:true});
  await page.locator(TABLE).first().click();await page.locator('#cm-table-menu [data-action="board-history"]').waitFor();
  ok(await page.locator('#cm-table-menu button').count()>=3,'the phone board\'s Table menu is open');
  eq([await page.locator('#cm-board [data-action="board-max"]').count(),await page.locator('#cm-board .cm-mat-handle').count(),await page.locator('#cm-board .cm-mat-outline').count(),await page.locator('#cm-board [data-drag="matside"]').count()],[0,0,0,0],'the phone board has no Maximize item, no handles, no outline and no divider');
  eq(errors,[],'phone: no browser errors');await context.close();
 }
}finally{await close();}
console.log(`board-mat-maximize: ${checks} checks passed`);
