/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* BOARD MAT RESIZE: FOCUS'S STANDARD MODE (ROB-697; Rob, 2026-12-25: "When in standard view ... the player's map should not be responsive to the screen size.
   Instead, the user can adjust their map size by dragging the left and right, top and bottom of their map. We do not maintain the aspect ratio ... The blue
   border around the player's map appears when their cursor goes to the side ... I want to double whatever that currently is. Meaning a user could have their
   board much bigger than the visible size. They should then be able to zoom out until as far as they want"). It replaces ROB-675's rectangle kept as shares
   of a room between the drawers. The divider beside the piles and History (ROB-675) is as it was and is proven here still.

   1. The layout, without a browser (crankmagic-stage.js, flatGeometry): a kept rectangle is laid out as it is, in pixels, whatever the window; the most is
      twice the mat's room each way; the cards are sized from the width the mat was fitted at; the others' row is never under the mat.
   2. Focus in a browser, from clean storage: the blue outline (hidden until the pointer is at an edge), the eight handles (each moves its own edges and no
      other, the pointer's travel, at any zoom), what is kept and what gives it back, that the window and the drawers size and move nothing, the limits (twice
      the room, past the window's edges, nothing scrolling), the zoom down to 10% and back, the view moved to a far edge, the cards (as large as before, more of
      them on a larger mat), Camera's Width and Height, a card let go at the mat's edge, and the divider.

   Every control here is hit-tested by hand (document.elementFromPoint): a Playwright click scrolls and forces its way to things a mouse cannot reach.
   MAT_SHOTS=<dir> keeps a picture of each state. */
import assert from 'node:assert/strict';
import vm from 'node:vm';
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
const RECT='cm-board-mat-rect-v1',SIDE='cm-board-mat-side-v1',ZOOM='cm-board-zoom-v2';

/* ------------------------------------------------------------------ 1: the layout, without a browser */
const sandbox={performance,setTimeout,clearTimeout};sandbox.globalThis=sandbox;vm.createContext(sandbox);
vm.runInContext(readFileSync(path.join(ROOT,'crankmagic-stage.js'),'utf8'),sandbox);
const Stage=sandbox.CrankStage;
const WINDOWS=[[1920,1080],[1440,900],[1280,720],[2560,1080],[1024,700]];
const flat=(w,h,o={})=>Stage.flatGeometry(w,h,{seats:4,reserve:Math.round(h*.26),top:Math.round(h*.13),labelH:20,...o});
const right=r=>r.x+r.width,bottom=r=>r.y+r.height;
eq([[...Stage.MAT_MIN],Stage.MAT_MOST,[...Stage.FLAT_ZOOM]],[[420,300],2,[10,200]],'the smallest mat is 420 by 300, the largest twice its room, and Focus zooms from 10% to 200%');
for(const [w,h] of WINDOWS){
 const at=`${w}x${h}: `,none=flat(w,h),f=none.front,room=none.room;
 ok(!none.shaped && !none.max,at+'with nothing kept the layout says so');
 near(f.width/f.height,16/9,.01,at+'with nothing kept the mat is 16:9');
 near(f.x+f.width/2,w/2,1,at+'in the middle of the stage: no drawer has a say');
 ok(f.x>=room.x && right(f)<=right(room)+1 && f.y>=room.y && bottom(f)<=bottom(room)+1,at+'inside its room, under the others and above the hand');
 near(none.fit,f.width,1,at+'and its cards are sized from its own width');
 eq([...none.most],[Math.round(room.width*2),Math.round(room.height*2)],at+'the most is twice the room each way');
 const rect={x:-333,y:17,w:911,h:377,c:640},kept=flat(w,h,{rect});
 ok(kept.shaped,at+'a kept rectangle is said to be kept');
 eq([kept.front.x,kept.front.y,kept.front.width,kept.front.height],[Math.round(w/2)-333,room.y+17,911,377],at+'and is laid out as it is: its left from the stage\'s middle, its top from its room\'s');
 eq(kept.fit,640,at+'its cards are sized from the width it was fitted at');
 eq(flat(w,h,{rect:{...rect,c:5000}}).fit,Math.round(Math.min(911,377*16/9)),at+'never from more than the largest 16:9 inside it');
 eq(flat(w,h,{rect:{x:-333,y:17,w:911,h:377}}).fit,Math.round(Math.min(911,377*16/9)),at+'and from that 16:9 where no width is kept with it');
 const big=flat(w,h,{rect:{x:-room.width,y:0,w:none.most[0],h:none.most[1],c:f.width}});
 eq([big.front.width,big.front.height,big.fit],[none.most[0],none.most[1],f.width],at+'a mat at its most is laid out whole, its cards as large as on the fitted mat');
 ok(right(big.front)>w && bottom(big.front)>h,at+'past the window\'s right and its foot');
 eq(big.rear.length,3,at+'the other three boards are laid out');
 ok(big.rear.every(r=>bottom(r)<=big.front.y),at+'in their row over the mat, never under it');
 ok(big.rear.every(r=>r.y===big.rear[0].y && r.x>=0 && right(r)<=w),at+'one row, inside the window');
 for(const bad of [{x:NaN,y:-30,w:'x',h:null},{x:0,y:0,w:0,h:0}]){const g=flat(w,h,{rect:bad});ok([g.front.x,g.front.y,g.front.width,g.front.height].every(Number.isFinite) && g.front.width>=1 && g.front.height>=1 && g.front.y>=room.y,at+`a rectangle that is no rectangle (${JSON.stringify(bad)}) still lays a mat, under the others' row`);}
}
/* the same rectangle in a smaller and a larger window: the same mat */
{const rect={x:-400,y:0,w:1000,h:520,c:700},a=flat(1920,1080,{rect}),b=flat(1280,720,{rect}),c=flat(2560,1440,{rect});
 eq([[a.front.width,a.front.height,a.fit],[b.front.width,b.front.height,b.fit]],[[1000,520,700],[1000,520,700]],'a kept rectangle is as wide and as tall in a smaller window, and its cards as large');
 eq([c.front.width,c.front.height,c.fit],[1000,520,700],'and in a larger one');
 eq([a.front.x-1920/2,b.front.x-1280/2,c.front.x-2560/2],[-400,-400,-400],'and hangs from the stage\'s middle in each');}
/* a window so low that its room is under the smallest mat: the fitted mat is as tall as the room, and that is the least a handle stops at there */
{const tiny=flat(700,420,{reserve:150,top:80});
 ok(tiny.room.height<300,'a window where the room is under the smallest mat');
 near(tiny.front.height,tiny.room.height,1,'there the mat is the room, and no taller');
 eq(tiny.least[1],tiny.room.height,'and the least a mat may be drawn down to is the room\'s height');}

/* ------------------------------------------------------------------ 2: Focus in a browser */
const {browser,base,stub,close}=await openBrowser({name:'board-mat-resize',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const creature=(manaCost,power=2,toughness=2)=>({types:['Creature'],power,toughness,manaCost});
const fixtures={'Grizzly Bears':creature('{1}{G}'),'Hill Giant':creature('{3}{R}',3,3)};
const game=()=>runScenario({name:'Mat resize',seats:4,pooledTaps:true,setup:[
 {seat:0,zone:'hand',cards:['Mountain','Hill Giant','Grizzly Bears']},
 {seat:0,zone:'battlefield',cards:[...Array(9).fill('Grizzly Bears'),...Array(7).fill('Hill Giant'),'Mountain','Mountain','Forest']},
 {seat:1,zone:'battlefield',cards:['Hill Giant','Forest']},{seat:2,zone:'battlefield',cards:['Grizzly Bears','Mountain']},{seat:3,zone:'battlefield',cards:['Forest']}],steps:[]},catalog.definition,fixtures).state;
function viewed(state,revision){
 const v=structuredClone(sample);v.revision=revision;v.seat=0;v.state=projectFor(state,0);v.status='playing';
 const actions=state.awaiting?null:legalActions(state,0);
 const choice=awaitingChoice(state) || {id:`priority:${revision}`,kind:'priority',mode:'one',min:1,max:1,options:actions.map((a,index)=>({index,label:a.label || a.kind,cardId:a.objectId,act:a.kind}))};
 v.decision=describeDecision(state,choice,actions,v.state);
 return {v,actions};
}
async function open(v,{width=1440,height=900,mode='focus',keep={}}={}){
 const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
 /* kept once, before the first load: a reload reads what the board itself kept */
 await context.addInitScript(([mode,keep])=>{if(sessionStorage.getItem('mat-seeded'))return;sessionStorage.setItem('mat-seeded','1');localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');localStorage.setItem('cm-stage-rail','shut');for(const [k,x] of Object.entries(keep))localStorage.setItem(k,x);},[mode,keep]);
 const page=await context.newPage();page.setDefaultTimeout(60000);if(stub)await stub(page);
 const errors=[],sent=[];let socket;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const table={tableId:'mat01',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===0?'human':'ai',you:p.playerId===0,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 await page.routeWebSocket(/\/api\/tables\/mat01\/connect$/,s=>{socket=s;s.onMessage(m=>sent.push(JSON.parse(m)));s.send(JSON.stringify({type:'view',view:v}));});
 const settle=async(ms=200)=>{await page.waitForTimeout(ms);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
 /* both drawers shut, as every run starts */
 const tuck=async()=>{await page.evaluate(()=>{for(const sel of ['[data-action="board-stage-rail"][aria-expanded="true"]','[data-action="board-stage-side"][aria-expanded="true"]'])document.querySelector(sel)?.click();});await settle();};
 const ready=async()=>{await page.locator('#cm-board .cm-mat.is-you [data-arrange-card]').first().waitFor();await settle(500);await tuck();};
 await page.goto(`${base}/index.html#table?id=mat01`);await ready();
 return {page,context,errors,sent,settle,tuck,reload:async()=>{await page.reload();await ready();}};
}
const shot=async(page,name)=>{if(process.env.MAT_SHOTS){mkdirSync(process.env.MAT_SHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.MAT_SHOTS,name+'.png')});}};
const MAT='#cm-board .cm-stage-big .cm-mat';
const rect=(page,sel=MAT)=>page.evaluate(sel=>{const el=document.querySelector(sel),r=el.getBoundingClientRect();return {x:r.x,y:r.y,r:r.right,b:r.bottom,w:r.width,h:r.height,scale:el.offsetWidth?r.width/el.offsetWidth:1};},sel);
const kept=(page,key)=>page.evaluate(k=>localStorage.getItem(k),key);
const away=async page=>{await page.mouse.move(3,70);await page.waitForTimeout(60);};
/* a handle's middle, and what a mouse there would press */
const handle=(page,edge)=>page.evaluate(edge=>{const el=document.querySelector(`#cm-board .cm-mat-handle[data-edge="${edge}"]`),r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);return {x,y,w:r.width,h:r.height,hit:hit===el,over:hit?.className?.toString?.().slice(0,60) ?? null,cursor:getComputedStyle(el).cursor};},edge);
const drag=async(page,from,dx,dy)=>{await page.mouse.move(from.x,from.y);await page.mouse.down();await page.mouse.move(from.x+dx/2,from.y+dy/2,{steps:4});await page.mouse.move(from.x+dx,from.y+dy,{steps:4});await page.mouse.up();await page.waitForTimeout(120);};
const fitted=async page=>{const h=await handle(page,'n');await page.mouse.dblclick(h.x,h.y);await page.waitForTimeout(150);};
/* the blue outline: whether it is seen, where it lies, and the ring a mat of yours wears everywhere else */
const outline=page=>page.evaluate(sel=>{const o=document.querySelector('#cm-board .cm-mat-outline'),m=document.querySelector(sel);if(!o)return null;const r=o.getBoundingClientRect(),css=getComputedStyle(o);
 return {seen:Number(css.opacity),x:r.x,y:r.y,r:r.right,b:r.bottom,border:parseFloat(css.borderTopWidth),color:css.borderTopColor,pointer:css.pointerEvents,hidden:o.getAttribute('aria-hidden'),ring:getComputedStyle(m).boxShadow,you:m.classList.contains('is-you')};},MAT);
/* where the page, the board and the stage are scrolled to: a mat past the window's edge would move one of them */
const scrolls=page=>page.evaluate(()=>{const s=document.scrollingElement,b=document.getElementById('cm-board'),g=document.querySelector('.cm-stage-region');return [s.scrollLeft,s.scrollTop,b.scrollLeft,b.scrollTop,g.scrollLeft,g.scrollTop];});
/* what stands around the mat: the other boards, the hand, the window */
const bounds=page=>page.evaluate(()=>{const box=sel=>[...document.querySelectorAll(sel)].map(el=>el.getBoundingClientRect()).filter(r=>r.width && r.height);
 const rear=box('#cm-board .cm-stage-rear'),hand=box('#cm-board .cm-stage-hand')[0];
 return {rearBottom:Math.max(0,...rear.map(r=>r.bottom)),rear:rear.map(r=>({x:r.x,y:r.y,r:r.right,b:r.bottom})),handTop:hand?hand.top:innerHeight,w:innerWidth,h:innerHeight};});
/* the cards of the first battlefield row with cards in it: how wide one is, and how many share the first line */
const row=page=>page.evaluate(()=>{const s=[...document.querySelectorAll('#cm-board .cm-stage-big .cm-mat .cm-board-field [data-card-section]')].sort((a,b)=>b.children.length-a.children.length)[0],cards=[...s.children],top=Math.min(...cards.map(c=>c.offsetTop));
 return {cards:cards.length,first:cards.filter(c=>Math.abs(c.offsetTop-top)<2).length,width:cards[0].offsetWidth,lines:new Set(cards.map(c=>Math.round(c.offsetTop))).size};});
/* Text a player cannot read: anything in the mat drawn under 10px, the History under 8 (AGENTS.md). What is asked of a resized mat is that nothing under the
   floor is smaller than the fitted mat draws it. A battlefield card's printed name stands in for a picture that has not loaded (these fixture cards have none)
   and is a share of the card's width: under 10px on the fitted mat too, and read here like any other text, so a mat whose cards shrank would fail on it. */
const sizes=page=>page.evaluate(()=>{const mat=document.querySelector('#cm-board .cm-stage-big .cm-mat'),k=mat.getBoundingClientRect().width/mat.offsetWidth,out={};
 for(const el of mat.querySelectorAll('*')){if(![...el.childNodes].some(n=>n.nodeType===3 && n.textContent.trim()))continue;const css=getComputedStyle(el);if(css.visibility==='hidden' || css.display==='none' || !el.getClientRects().length)continue;
  if(el.closest('.cm-sr-only,[aria-hidden=true]'))continue;const px=parseFloat(css.fontSize)*k,name=`${el.closest('.cm-board-band')?'history ':''}${(el.className && el.className.toString().split(' ')[0]) || el.tagName}`;out[name]=Math.min(out[name] ?? 999,Math.round(px*10)/10);}
 return out;});
let fittedSizes=null;
const faint=async page=>{const now=await sizes(page);return Object.entries(now).filter(([name,px])=>px<(name.startsWith('history ')?8:10)-.05 && px<(fittedSizes?.[name] ?? 999)-.05).map(([name,px])=>`${name} ${px}px (fitted: ${fittedSizes?.[name] ?? 'not drawn'})`);};
const EDGES=['nw','n','ne','e','se','s','sw','w'];
/* Camera's sliders: the menu opened if it is shut, one slider set as a keyboard or a pointer sets it */
const camera=async page=>{if(!await page.locator('#cm-board .cm-stage-camera>div').count())await page.locator('[data-action="board-camera"]').click();await page.locator('#cm-board .cm-stage-camera>div').waitFor();};
const shutCamera=async page=>{if(await page.locator('#cm-board .cm-stage-camera>div').count())await page.locator('[data-action="board-camera"]').click();await page.waitForTimeout(80);};
const slide=async(page,sel,value)=>{await camera(page);await page.locator(sel).fill(String(value));await page.waitForTimeout(350);};
const ZOOMER='#cm-board [data-stage-camera="zoom"]';

try{
 const state=game(),{v,actions}=viewed(state,1),ids=(name,zone,seat=0)=>Object.values(state.objects).filter(o=>o.card===name && o.zone===zone && o.controller===seat).map(o=>o.id);
 const [mountain]=ids('Mountain','hand');
 {
  const {page,context,errors,sent,settle,reload}=await open(v);
  /* ---- nothing kept: the mat as it opens ---- */
  await away(page);
  const r0=await rect(page),b0=await bounds(page),row0=await row(page);
  near(r0.w/r0.h,16/9,.02,'nothing kept: the mat is 16:9');
  near(r0.x+r0.w/2,b0.w/2,1,'nothing kept: in the middle of the window');
  ok(r0.y>=b0.rearBottom && r0.b<=b0.handTop+1,`nothing kept: under the other boards and above the hand (${r0.y}..${r0.b} in ${b0.rearBottom}..${b0.handTop})`);
  eq([await kept(page,RECT),await kept(page,SIDE),await kept(page,'cm-board-focus-box-v1')],[null,null,null],'nothing kept: no key is on the device');
  fittedSizes=await sizes(page);
  ok(Object.keys(fittedSizes).length>=4,`the fitted mat's text is measured (${JSON.stringify(fittedSizes)})`);
  eq(b0.rear.length,3,'the other three boards are drawn');
  ok(b0.rear.every(r=>Math.abs(r.y-b0.rear[0].y)<1),'in one row across the top');
  ok(row0.cards>=16,`the battlefield row under test holds the sixteen creatures (${row0.cards})`);
  /* ---- the blue outline: only with the pointer at an edge ---- */
  let o=await outline(page);
  ok(o && o.you,'your mat is the one looked at, and it has an outline to show');
  eq([o.seen,o.ring,o.pointer,o.hidden],[0,'none','none','true'],'at rest no blue line is drawn around the mat: the outline is not seen, your mat wears no ring, and neither takes the pointer or a reader');
  await shot(page,'standard-at-rest');
  for(const edge of EDGES){
   const h=await handle(page,edge);await page.mouse.move(h.x,h.y);await page.waitForTimeout(60);o=await outline(page);
   eq(o.seen,1,`${edge}: with the pointer at the mat's edge the outline is seen`);
   if(edge==='e'){
    const m=await rect(page);
    for(const [k,a,b] of [['left',o.x,m.x],['top',o.y,m.y],['right',o.r,m.r],['foot',o.b,m.b]])near(a,b,3,`the outline's ${k} lies on the mat's`);
    ok(o.border>=2 && /^rgb/.test(o.color) && o.color!=='rgba(0, 0, 0, 0)',`it is a line of 2px or more in the board's blue (${o.border}px ${o.color})`);
    await shot(page,'standard-edge');
   }
  }
  for(const [name,x,y] of [['20px inside its right edge',r0.r-20,r0.y+r0.h/2],['in its middle',r0.x+r0.w/2,r0.y+r0.h/2],['40px outside it',r0.r+40,r0.y+r0.h/2]]){
   await page.mouse.move(x,y);await page.waitForTimeout(60);eq((await outline(page)).seen,0,`with the pointer ${name} the outline is not seen`);
  }
  await away(page);
  /* ---- the eight handles ---- */
  eq(await page.locator('#cm-board .cm-mat-handle').evaluateAll(els=>els.map(e=>e.dataset.edge)),EDGES,'eight handles: four sides and four corners');
  eq(await page.locator('#cm-board .cm-mat-handle[aria-hidden=true]').count(),8,'the handles are a mouse\'s; Camera\'s Width and Height are the keyboard\'s');
  eq(await page.locator('#cm-board .cm-mat-handle').evaluateAll(els=>els.map(e=>getComputedStyle(e,'::after').content).filter(c=>c!=='none' && c!=='normal')),[],'no handle draws a mark of its own: at rest the mat\'s edge is bare');
  const cursors={n:'ns-resize',s:'ns-resize',e:'ew-resize',w:'ew-resize',nw:'nwse-resize',se:'nwse-resize',ne:'nesw-resize',sw:'nesw-resize'};
  for(const edge of EDGES){
   const h=await handle(page,edge);
   ok(h.hit,`${edge}: a mouse at the handle's middle presses the handle (it is under ${h.over})`);
   eq(h.cursor,cursors[edge],`${edge}: the pointer shows which way it moves`);
   ok(Math.min(h.w,h.h)>=10,`${edge}: the handle is at least 10px across (${h.w} by ${h.h})`);
   near(edge.includes('w')?h.x:edge.includes('e')?h.x:r0.x+r0.w/2,edge.includes('w')?r0.x:edge.includes('e')?r0.r:r0.x+r0.w/2,2,`${edge}: the handle lies on the mat's edge, across`);
   near(edge.includes('n')?h.y:edge.includes('s')?h.y:r0.y+r0.h/2,edge.includes('n')?r0.y:edge.includes('s')?r0.b:r0.y+r0.h/2,2,`${edge}: and down`);
  }
  /* ---- and 20px inside each edge a mouse presses the mat, not a handle ---- */
  for(const [name,x,y] of [['top',r0.x+r0.w/2,r0.y+20],['right',r0.r-20,r0.y+r0.h/2],['foot',r0.x+r0.w/2,r0.b-20],['left',r0.x+20,r0.y+r0.h/2],['top left corner',r0.x+20,r0.y+20],['foot right corner',r0.r-20,r0.b-20]]){
   const hit=await page.evaluate(([x,y])=>{const el=document.elementFromPoint(x,y);return {handle:!!el?.closest?.('.cm-mat-handle'),mat:!!el?.closest?.('.cm-stage-big .cm-mat')};},[x,y]);
   eq([hit.handle,hit.mat],[false,true],`20px inside the mat's ${name}, a mouse presses the mat and what lies on it`);
  }
  /* ---- a press on a handle is a press like any other: what was open over the board shuts, and the mat stays ---- */
  await page.locator('[data-action="board-camera"]').click();await page.locator('#cm-board .cm-stage-camera>div').waitFor();
  {const h=await handle(page,'nw');await page.mouse.click(h.x,h.y);await settle(200);}
  eq(await page.locator('#cm-board .cm-stage-camera>div').count(),0,"a press on a handle shuts Camera's menu, as a press anywhere outside it does");
  await page.locator('[data-action="board-table-menu"]').click();await page.locator('#cm-table-menu [data-action="board-history"]').click();await page.locator('#cm-board-history').waitFor();
  {const h=await handle(page,'sw');await page.mouse.click(h.x,h.y);await settle(200);}
  eq(await page.locator('#cm-board-history').count(),0,'and History, which hears a press last of all');
  {const r=await rect(page);near(r.w,r0.w,1,'and a press with no travel leaves the mat as wide');near(r.h,r0.h,1,'and as tall');eq(await kept(page,RECT),null,'with nothing kept');}
  /* ---- each moves its own edges, the pointer's travel, and no other; the ratio is free ---- */
  for(const edge of EDGES){
   await fitted(page);const a=await rect(page),h=await handle(page,edge);
   near(a.w,r0.w,1,`${edge}: a double click on a handle gave the fitted mat back first`);
   const dx=edge.includes('w')?44:edge.includes('e')?-36:25,dy=edge.includes('n')?28:edge.includes('s')?-32:19;
   await page.mouse.move(h.x,h.y);await page.mouse.down();await page.mouse.move(h.x+dx/2,h.y+dy/2,{steps:4});
   if(edge==='se'){eq(await page.locator('#cm-board .cm-stage-region.is-resizing').count(),1,'while an edge is held the board says it is being resized');eq((await outline(page)).seen,1,'and the outline stays seen though the pointer has left the handle');}
   await page.mouse.move(h.x+dx,h.y+dy,{steps:4});await page.mouse.up();await page.waitForTimeout(120);
   const b=await rect(page);
   near(b.x,a.x+(edge.includes('w')?dx:0),2,`${edge}: the left edge ${edge.includes('w')?'follows the pointer':'stays'}`);
   near(b.r,a.r+(edge.includes('e')?dx:0),2,`${edge}: the right edge ${edge.includes('e')?'follows the pointer':'stays'}`);
   near(b.y,a.y+(edge.includes('n')?dy:0),2,`${edge}: the top edge ${edge.includes('n')?'follows the pointer':'stays'}`);
   near(b.b,a.b+(edge.includes('s')?dy:0),2,`${edge}: the foot ${edge.includes('s')?'follows the pointer':'stays'}`);
   if(edge.length===1)ok(Math.abs(b.w/b.h-16/9)>.02,`${edge}: the mat is no longer 16:9 (${(b.w/b.h).toFixed(3)}): one edge moves alone`);
   const box=JSON.parse(await kept(page,RECT));
   ok(box && ['x','y','w','h','c'].every(k=>Number.isFinite(box[k])),`${edge}: let go, the rectangle is kept in pixels (${JSON.stringify(box)})`);
   near(box.w,b.w,1,`${edge}: as wide as the mat is`);near(box.h,b.h,1,`${edge}: and as tall`);near(box.c,r0.w,1,`${edge}: with the width its cards were sized from`);
   eq(await scrolls(page),[0,0,0,0,0,0],`${edge}: nothing scrolls`);
  }
  eq(await page.locator('#cm-board .cm-stage-region.is-resizing').count(),0,'let go, the board is no longer being resized');
  /* ---- kept across a reload ---- */
  const before=await rect(page);await reload();const after=await rect(page);
  for(const k of ['x','y','w','h'])near(after[k],before[k],1,`a reload keeps the mat's ${k}`);
  /* ---- the window does not size it, and the drawers do not move it ---- */
  for(const [w,h] of [[1280,720],[1920,1080],[1024,768]]){
   await page.setViewportSize({width:w,height:h});await settle(450);const r=await rect(page);
   near(r.w,before.w,1,`the window made ${w} by ${h}: the mat is as wide as it was set`);near(r.h,before.h,1,`${w} by ${h}: and as tall`);
   near(r.x-w/2,before.x-1440/2,1,`${w} by ${h}: it hangs from the window's middle as it did`);
   ok(r.y>=(await bounds(page)).rearBottom,`${w} by ${h}: under the other boards`);
   eq(await scrolls(page),[0,0,0,0,0,0],`${w} by ${h}: nothing scrolls`);
  }
  await page.setViewportSize({width:1440,height:900});await settle(450);
  {const r=await rect(page);for(const k of ['x','y','w','h'])near(r[k],before[k],1,`the window as it was: the mat's ${k} is what it was`);}
  await page.locator('.cm-stage-handle[data-action=board-stage-rail]').click();await settle(400);
  ok(await page.locator('#cm-actions-drawer.is-open').count()===1,'the Actions drawer is open');
  {const r=await rect(page);for(const k of ['x','y','w','h'])near(r[k],before[k],.6,`the Actions drawer open: the mat's ${k} is what it was`);}
  await page.locator('.cm-stage-handle[data-action=board-stage-side]').click();await settle(400);
  ok(await page.locator('#cm-stack-drawer.is-open').count()===1,'the Stack drawer is open too');
  {const r=await rect(page),bb=await bounds(page);for(const k of ['x','y','w','h'])near(r[k],before[k],.6,`both drawers open: the mat's ${k} is what it was`);
   eq(bb.rear.length,3,'both drawers open: the other three boards are drawn');for(const [i,q] of bb.rear.entries())near(q.x,b0.rear[i].x,.6,`both drawers open: board ${i+1} of the others' row is where it was`);}
  await shot(page,'standard-drawers-open');
  await page.evaluate(()=>{for(const sel of ['[data-action="board-stage-rail"][aria-expanded="true"]','[data-action="board-stage-side"][aria-expanded="true"]'])document.querySelector(sel)?.click();});await settle(300);
  /* ---- the least ---- */
  await fitted(page);
  await drag(page,await handle(page,'e'),-3000,0);
  const narrow=await rect(page),narrowRow=await row(page);
  near(narrow.w,420,1,'pushed in, the mat is 420 wide and no narrower');near(narrow.x,r0.x,2,'pushed in from the right: the left edge stayed');
  eq(narrowRow.width,row0.width,'on the narrowest mat a card is as wide as on the fitted mat');
  ok(narrowRow.first<row0.first,`and fewer share a line (${narrowRow.first} against ${row0.first})`);
  eq(await faint(page),[],'narrowest: no text under 10px (History 8) is smaller than the fitted mat draws it');
  await drag(page,await handle(page,'s'),0,-3000);
  const low=await rect(page);
  near(low.h,300,1,'pushed up, the mat is 300 tall and no lower');near(low.y,r0.y,2,'pushed up from the foot: the top edge stayed');
  for(const edge of EDGES)ok((await handle(page,edge)).hit,`smallest: the ${edge} handle can still be pressed`);
  eq(await faint(page),[],'smallest: no text under 10px (History 8) is smaller than the fitted mat draws it');
  eq((await row(page)).width,row0.width,'on the smallest mat a card is as wide as on the fitted mat');
  ok((await rect(page,`${MAT} .cm-board-band`)).w>=(await rect(page,`${MAT} .cm-board-pile`)).w*2,'and the History is two piles wide or more, as on the fitted mat');
  await shot(page,'standard-smallest');
  /* the top edge does not go above its room: the others' row is never under the mat */
  await drag(page,await handle(page,'n'),0,-3000);
  {const r=await rect(page),bb=await bounds(page);ok(r.y>=bb.rearBottom,`the top edge drawn far up stops under the other boards (${r.y} against ${bb.rearBottom})`);near(r.b,low.b,2,'and the foot stayed');}
  /* ---- a card let go at the mat's edge lands on the mat ---- */
  await fitted(page);await drag(page,await handle(page,'se'),-40,-30);
  const m=await rect(page),from=await page.evaluate(sel=>{const r=document.querySelector(sel).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height*.3};},`#cm-board .cm-stage-fan .cm-bcard[data-card="${mountain}"]`);
  const spots={top:{x:m.x+m.w/2,y:m.y+5},right:{x:m.r-5,y:m.y+m.h/2},foot:{x:m.x+m.w/2,y:m.b-5},left:{x:m.x+5,y:m.y+m.h/2},corner:{x:m.r-5,y:m.b-5}};
  for(const [name,to] of Object.entries(spots)){
   await page.mouse.move(from.x,from.y);await page.mouse.down();await page.mouse.move(from.x+9,from.y-9,{steps:3});await page.mouse.move(to.x,to.y,{steps:10});await page.waitForTimeout(60);
   const g=await page.evaluate(([x,y])=>{const g=document.querySelector('.cm-hand-ghost'),hit=document.elementFromPoint(x,y);return {landing:g?.dataset.landing ?? null,refused:!!g?.classList.contains('is-refused'),mat:!!hit?.closest?.('.cm-stage-big .cm-mat'),handle:!!hit?.closest?.('.cm-mat-handle')};},[to.x,to.y]);
   eq([g.landing,g.refused,g.mat,g.handle],['lands',false,true,false],`a land held 5px inside the mat's ${name} would be played to the lands: the handle stands aside`);
   if(name!=='corner'){await page.keyboard.press('Escape');await page.mouse.up();await settle(80);}
  }
  await page.mouse.up();await settle(200);
  /* a drop takes the path a press on the card takes: its menu, with Play */
  ok(/Mountain[\s\S]*Play/.test(await page.locator('#cm-card-menu').innerText()),'let go there, the land\'s own menu offers Play, as a press on it does');
  await page.locator('#cm-card-menu [data-act="play-land"]').click();
  for(let i=0;i<100 && !sent.some(s=>s.type==='act');i++)await page.waitForTimeout(20);
  const played=sent.filter(s=>s.type==='act');
  eq([played.length,actions[played[0]?.indices?.[0]]?.kind,actions[played[0]?.indices?.[0]]?.objectId],[1,'play-land',mountain],'and Play sends that land');
  ok((await handle(page,'se')).hit,'and the handles can be pressed again');
  /* ---- a double click gives the fitted mat back ---- */
  await fitted(page);const back=await rect(page);
  for(const k of ['x','y','w','h'])near(back[k],r0[k],1,`a double click on a handle gives back the fitted ${k}`);
  eq(await kept(page,RECT),null,'and nothing is kept');
  eq(errors,[],'no browser errors');await context.close();
 }
 /* ---- the limits: twice the room, past the window; the zoom down to 10% and back; the view moved to a far edge ---- */
 {
  const {page,context,errors,settle}=await open(v);
  const r0=await rect(page),b0=await bounds(page),row0=await row(page);
  /* the room, by Camera's own sliders: 100% is the room */
  await slide(page,'#cm-board [data-mat-size="width"]',100);await slide(page,'#cm-board [data-mat-size="height"]',100);await shutCamera(page);
  const room=await rect(page);
  near(room.w,b0.w-20,1,'at 100% the mat is as wide as its room: the window less a margin each side');
  near(room.y,r0.y,1,'its top where the fitted mat\'s is');ok(room.b<=b0.handTop+1 && b0.handTop-room.b<=30,`and it runs down to the hand (${room.b} against ${b0.handTop})`);
  await fitted(page);
  await drag(page,await handle(page,'se'),3600,3600);
  const most=await rect(page),bm=await bounds(page);await shot(page,'standard-drawn-out');
  near(most.w,room.w*2,2,'drawn out by its corner, the mat is twice its room wide');near(most.h,room.h*2,2,'and twice its room tall');
  near(most.x,r0.x,1,'its left edge stayed');near(most.y,r0.y,1,'and its top');
  ok(most.r>bm.w+500 && most.b>bm.h+100,`it runs far past the window's right and its foot (${most.r} and ${most.b} in ${bm.w} by ${bm.h})`);
  eq(await scrolls(page),[0,0,0,0,0,0],'drawn out: nothing scrolls');
  eq(bm.rear.length,3,'drawn out: the other three boards are still drawn');
  ok(bm.rear.every((r,i)=>Math.abs(r.x-b0.rear[i].x)<1 && Math.abs(r.y-b0.rear[i].y)<1 && r.b<=most.y),'where they were, over the mat and not under it');
  {const box=JSON.parse(await kept(page,RECT));near(box.w,room.w*2,2,'kept at twice the room');near(box.c,r0.w,1,'with the fitted mat\'s width for its cards');}
  /* the cards: as large as before, more of them */
  const bigRow=await row(page);
  eq(bigRow.width,row0.width,'on the largest mat a card is as wide as on the fitted mat');
  ok(bigRow.first>row0.first && bigRow.lines<=row0.lines,`and more share a line (${bigRow.first} against ${row0.first}; ${bigRow.lines} lines against ${row0.lines})`);
  near(parseFloat(await page.evaluate(()=>document.querySelector('#cm-board .cm-stage-big').style.getPropertyValue('--mat-fit-w'))),r0.w,1,'its cards are sized from the fitted mat\'s width');
  eq(await faint(page),[],'drawn out: no text under 10px (History 8) is smaller than the fitted mat draws it');
  /* ---- the zoom: down to 10%, the whole mat then small in the window ---- */
  await camera(page);
  eq([await page.locator(ZOOMER).getAttribute('min'),await page.locator(ZOOMER).getAttribute('max')],['10','200'],'Camera\'s Zoom runs from 10% to 200% in Focus');
  await slide(page,ZOOMER,10);
  const tiny=await rect(page);
  near(tiny.scale,.1,.002,'at 10% the mat is drawn a tenth of its size');
  ok(tiny.x>=0 && tiny.y>=0 && tiny.r<=bm.w && tiny.b<=bm.h,`and the mat at its most is whole inside the window (${Math.round(tiny.x)},${Math.round(tiny.y)} to ${Math.round(tiny.r)},${Math.round(tiny.b)})`);
  ok(tiny.w<=bm.w*.25 && tiny.h<=bm.h*.25,`very small (${Math.round(tiny.w)} by ${Math.round(tiny.h)})`);
  await page.waitForTimeout(400);eq(await kept(page,ZOOM),'10','and the zoom is kept as any other is');
  await shot(page,'standard-zoomed-out');await shutCamera(page);
  /* at a zoom where its edges are in the window, an edge is still drawn by the pointer's travel */
  await slide(page,ZOOMER,25);await shutCamera(page);
  for(const edge of EDGES)ok((await handle(page,edge)).hit,`at 25% with the mat at its most: the ${edge} handle is in the window and can be pressed`);
  {const a=await rect(page),h=await handle(page,'e');await drag(page,h,-100,0);const b=await rect(page);
   near(b.r,a.r-100,3,'at 25%: the right edge follows the pointer, 100px on the screen');near(b.x,a.x,3,'at 25%: and the left stays');near(b.w/b.scale,a.w/a.scale-400,8,'which is 400px of the mat');}
  /* ---- at 100% the view is moved to the mat's far edge ---- */
  await slide(page,ZOOMER,100);await shutCamera(page);
  const wide=await rect(page);
  ok(wide.r>bm.w+500,'at 100% again the mat runs past the window');
  const free=()=>page.evaluate(sel=>{const mat=document.querySelector(sel),r=mat.getBoundingClientRect();
   for(let y=Math.max(r.top,80)+6;y<Math.min(r.bottom,innerHeight-260);y+=9)for(let x=Math.min(r.right,innerWidth)-12;x>Math.max(r.left,0)+12;x-=11){const el=document.elementFromPoint(x,y);
    if(el && mat.contains(el) && !el.closest('.cm-bcard, button, a, [role=button], [data-zone-scroll], [data-drag], [draggable=true], .cm-mat-handle'))return {x,y};}
   return null;},MAT);
  let moved=0;
  for(let i=0;i<8 && (await rect(page)).r>bm.w-40;i++){const p=await free();ok(p,`a place on the mat that is no card and no control, to hold the board by (pass ${i+1})`);const a=await rect(page);
   await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(p.x-200,p.y,{steps:5});await page.mouse.move(Math.max(40,p.x-700),p.y,{steps:8});await page.mouse.up();await page.waitForTimeout(120);moved+=a.x-(await rect(page)).x;}
  const far=await rect(page);
  ok(moved>600,`held by its cloth and drawn left, the board moves with the pointer (${Math.round(moved)}px)`);
  ok(far.r<=bm.w,`until the mat's far right edge is in the window (${Math.round(far.r)} in ${bm.w})`);
  near(far.w,wide.w,1,'and it is as wide as it was: moved, not sized');
  ok((await handle(page,'e')).hit,'there its right edge can be taken hold of');
  eq(await scrolls(page),[0,0,0,0,0,0],'moved: nothing scrolls');
  await shot(page,'standard-far-edge');
  /* the wheel goes no further out, and comes back in */
  /* over a row of cards that scrolls, the wheel scrolls the row (R3); it zooms over the mat's cloth and over the stage around the boards */
  const ground=()=>page.evaluate(()=>{for(let y=innerHeight-300;y>90;y-=13)for(let x=innerWidth-90;x>90;x-=17){const el=document.elementFromPoint(x,y);
   if(el && el.closest('#cm-board .cm-stage-region') && !el.closest('.cm-bcard, button, a, input, select, [role=button], [data-zone-scroll], [data-drag], .cm-mat-handle, .cm-stage-camera, .cm-board-ask, .cm-stage-actions, .cm-stage-hand, .cm-stage-caption, #cm-card-menu'))return {x,y};}return null;});
  const turn=async by=>{const p=await ground();ok(p,'a place on the stage to turn the wheel over');await page.mouse.move(p.x,p.y);await page.mouse.wheel(0,by);await page.waitForTimeout(40);};
  for(let i=0;i<40 && (await rect(page)).scale>.1001;i++)await turn(240);
  near((await rect(page)).scale,.1,.002,'the wheel turned out takes the board down to 10%');
  for(let i=0;i<4;i++)await turn(240);
  near((await rect(page)).scale,.1,.002,'and turned further stops there');
  for(let i=0;i<60 && (await rect(page)).scale<.5;i++)await turn(-240);
  {const r=await rect(page);ok(r.scale>=.5 && r.scale<=2,`the wheel turned back zooms in again (${r.scale.toFixed(2)})`);}
  eq(errors,[],'limits: no browser errors');await context.close();
 }
 /* ---- at 150% and at 50%: the edge still follows the pointer ---- */
 for(const zoom of [150,50]){
  const {page,context,errors}=await open(v,{keep:{[ZOOM]:String(zoom)}});
  near((await rect(page)).scale,zoom/100,.01,`${zoom}%: the mat is drawn at the kept zoom`);
  for(const edge of ['w','e']){
   const a=await rect(page),h=await handle(page,edge);
   ok(h.hit,`${zoom}%: the ${edge} handle can be pressed`);
   const dx=edge==='w'?60:-45;await drag(page,h,dx,0);const b=await rect(page);
   near(edge==='w'?b.x:b.r,(edge==='w'?a.x:a.r)+dx,3,`${zoom}%: the ${edge} edge follows the pointer, ${dx}px on the screen`);
   near(edge==='w'?b.r:b.x,edge==='w'?a.r:a.x,3,`${zoom}%: and the other side stays`);
   near(b.y,a.y,3,`${zoom}%: the top stays`);near(b.h,a.h,3,`${zoom}%: the height stays`);
  }
  eq(errors,[],`${zoom}%: no browser errors`);await context.close();
 }
 /* ---- nothing kept: the mat as it opens fits every window, is held from then on, and is not kept ---- */
 for(const [w,h] of [[1280,720],[1920,1080],[1024,768]]){
  const {page,context,errors}=await open(v,{width:w,height:h});
  const r=await rect(page),bb=await bounds(page);
  near(r.w/r.h,16/9,.02,`${w} by ${h}, nothing kept: the mat is 16:9`);near(r.x+r.w/2,w/2,1,`${w} by ${h}: in the middle of the window`);
  ok(r.x>=0 && r.r<=w && r.y>=bb.rearBottom && r.b<=bb.handTop+1,`${w} by ${h}: inside the window, under the other boards and above the hand (${r.y}..${r.b} in ${bb.rearBottom}..${bb.handTop})`);
  eq(errors,[],`${w} by ${h}: no browser errors`);await context.close();
 }
 {
  const {page,context,errors,settle,reload}=await open(v);
  const r0=await rect(page);
  for(const [w,h] of [[1920,1080],[1280,720]]){
   await page.setViewportSize({width:w,height:h});await settle(450);const r=await rect(page);
   near(r.w,r0.w,1,`nothing kept, the window made ${w} by ${h}: the mat is as wide as it opened`);near(r.h,r0.h,1,`${w} by ${h}: and as tall`);near(r.x+r.w/2,w/2,1,`${w} by ${h}: still in the middle`);
  }
  eq(await kept(page,RECT),null,'and the size it opened at is held for now only: nothing is kept on the device');
  await page.setViewportSize({width:1920,height:1080});await settle(300);await reload();
  {const r=await rect(page);ok(r.w>r0.w+60,`so a board opened in a larger window is fitted to that window (${r.w} against ${r0.w})`);near(r.w/r.h,16/9,.02,'at 16:9');}
  eq(errors,[],'held: no browser errors');await context.close();
 }
 /* ---- Camera's Width and Height, at 1400 wide ---- */
 {
  const {page,context,errors,settle}=await open(v,{width:1400,height:900});
  const r0=await rect(page);
  await page.locator('[data-action="board-camera"]').click();await settle();
  const sliders=await page.locator('#cm-board [data-mat-size]').evaluateAll(els=>els.map(e=>[e.dataset.matSize,e.getAttribute('aria-label'),e.type,Number(e.min),Number(e.max),e.closest('label').querySelector('span:not([aria-hidden])').textContent]));
  eq(sliders.map(s=>s.slice(0,3)),[['width','Mat width','range'],['height','Mat height','range']],'Camera has a Width and a Height for the mat, each named in whole words');
  eq(sliders.map(s=>s[5]),['Mat width','Mat height'],'and labeled so');
  ok(sliders.every(s=>s[3]>=20 && s[3]<=100 && s[4]===200),`each runs from the smallest mat to twice the room (${JSON.stringify(sliders.map(s=>s.slice(3,5)))})`);
  const set=async(axis,key)=>{const el=page.locator(`#cm-board [data-mat-size="${axis}"]`);await el.focus();await page.keyboard.press(key);await settle(150);return {value:Number(await el.inputValue()),text:await el.getAttribute('aria-valuetext'),out:await el.evaluate(e=>e.parentElement.querySelector('output').textContent)};};
  const wMost=await set('width','End'),a=await rect(page);
  eq([wMost.value,wMost.text,wMost.out],[200,'200%','200%'],'Width at its most reads 200%');
  near(a.w,(1400-20)*2,2,'Width at its most: twice the room');near(a.x+a.w/2,r0.x+r0.w/2,2,'a slider widens the mat about its middle');
  near(a.h,r0.h,1,'Width alone leaves the height');near(a.y,r0.y,1,'and the top');
  {const box=JSON.parse(await kept(page,RECT));ok(box && Math.abs(box.w-a.w)<=1,'a slider\'s change is kept');}
  const hMost=await set('height','End'),b=await rect(page);
  eq(hMost.value,200,'Height at its most reads 200%');
  near(b.y,r0.y,1,'Height grows the mat downward: its top stays under the other boards');ok(b.h>r0.h*1.9,`to twice its room (${b.h} against the fitted ${r0.h})`);
  eq(await faint(page),[],'largest by the sliders: no text under 10px (History 8) is smaller than the fitted mat draws it');
  eq(await scrolls(page),[0,0,0,0,0,0],'largest by the sliders: nothing scrolls');
  await shot(page,'sliders-largest');
  const wLeast=await set('width','Home'),hLeast=await set('height','Home'),c=await rect(page);
  near(c.w,Math.max(420,(1400-20)*sliders[0][3]/100),2,`Width at its least: the smallest mat, to the slider's whole percent (${c.w})`);near(c.h,Math.max(300,b.h/2*sliders[1][3]/100),2,`Height at its least: the smallest mat (${c.h})`);
  ok(c.w<420+15 && c.h<300+6,'which is the 420 by 300 a handle stops at, within a percent of the room');
  eq([wLeast.text,hLeast.text],[`${wLeast.value}%`,`${hLeast.value}%`],'each says its share');
  near(c.x+c.w/2,b.x+b.w/2,2,'narrowed about its middle');
  eq(await faint(page),[],'smallest by the sliders: no text under 10px (History 8) is smaller than the fitted mat draws it');
  ok((await row(page)).width>=60,'smallest by the sliders: a card is Focus\'s smallest card or larger (60px)');
  await shot(page,'sliders-smallest');
  /* ---- Reset gives everything back ---- */
  await page.evaluate(k=>localStorage.setItem(k,'0.3'),SIDE);
  await page.locator('[data-action="board-camera-reset"]').click();await settle(250);
  const d=await rect(page);
  for(const k of ['x','y','w','h'])near(d[k],r0[k],1,`Camera's Reset gives back the fitted ${k}`);
  eq([await kept(page,RECT),await kept(page,SIDE)],[null,null],'and forgets both the rectangle and the divider');
  eq(errors,[],'sliders: no browser errors');await context.close();
 }
 /* ---- the divider beside the piles and History ---- */
 {
  const {page,context,errors,settle,reload}=await open(v);
  const GRIP='#cm-board [data-drag="matside"]',BAND=`${MAT} .cm-board-band`,PILE=`${MAT} .cm-board-pile`;
  eq(await page.locator(GRIP).count(),1,'one divider, on the mat looked at');
  const g=await page.evaluate(sel=>{const el=document.querySelector(sel),r=el.getBoundingClientRect(),grid=el.closest('.cm-mat-grid').getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   return {role:el.getAttribute('role'),label:el.getAttribute('aria-label'),tab:el.tabIndex,orient:el.getAttribute('aria-orientation'),w:r.width,h:r.height,grid:grid.height,hit:document.elementFromPoint(x,y)===el,cursor:getComputedStyle(el).cursor,x,y};},GRIP);
  eq([g.role,g.orient,g.tab,g.cursor],['separator','vertical',0,'col-resize'],'it is a separator that stands upright, in the tab order, with the pointer of a column\'s edge');
  ok(/^Piles and History width/.test(g.label),`it is named in whole words (${g.label})`);
  near(g.w,8,.5,'it is 8px wide');near(g.h,g.grid,12,'and as tall as the mat\'s zones, from the first to the last (the mat less its own padding)');
  ok(g.hit,'a mouse at its middle presses it, over whatever card lies there');
  const band0=await rect(page,BAND),mat0=await rect(page);
  const piles=()=>page.locator(PILE).evaluateAll(els=>els.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,w:r.width,r:r.right};}));
  const p0=await piles();
  eq(p0.length,4,'four piles beside the History');
  /* drag */
  await drag(page,g,-120,0);
  const band1=await rect(page,BAND),p1=await piles();
  near(band1.w,band0.w+120,2,'dragged 120px left, the History is 120px wider');
  near(band1.r,band0.r,1,'and still ends at the mat\'s right');
  ok(p1.every((p,i)=>Math.abs(p.w-p0[i].w)<=1),'the piles are as wide as a card, as before');
  near((p1[0].x+p1[0].r)/2,band1.x+band1.w/4,3,'each pile stands in the middle of its half: the left');near((p1[1].x+p1[1].r)/2,band1.x+band1.w*3/4,3,'and the right');
  near(Number(await kept(page,SIDE)),(band0.w+120)/mat0.w,.02,'the width is kept as a share of the mat');
  eq(await kept(page,RECT),null,'and is not the mat\'s rectangle');
  const now=()=>page.locator(GRIP).evaluate(el=>[Number(el.getAttribute('aria-valuemin')),Number(el.getAttribute('aria-valuenow')),Number(el.getAttribute('aria-valuemax'))]);
  {const [lo,at,hi]=await now();ok(lo<at && at<hi && hi===50,`it says where it stands between its limits (${lo}, ${at}, ${hi})`);}
  await shot(page,'divider-wide');
  /* kept */
  await reload();near((await rect(page,BAND)).w,band1.w,1,'a reload keeps the History\'s width');
  /* the limits */
  const at=()=>page.evaluate(sel=>{const r=document.querySelector(sel).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};},GRIP);
  await drag(page,await at(),-1500,0);
  near((await rect(page,BAND)).w,mat0.w/2,8,'dragged far left, the piles and History take half the mat and no more');
  ok((await row(page)).first>=1,'and the battlefield still holds a card on a line');
  await drag(page,await at(),1500,0);
  near((await rect(page,BAND)).w,band0.w,1,'dragged far right, the History is the two cards wide it always was');
  /* the keys */
  await page.locator(GRIP).focus();await page.keyboard.press('ArrowLeft');await page.keyboard.press('ArrowLeft');await settle(100);
  near((await rect(page,BAND)).w,band0.w+32,2,'the left arrow widens it, 16px a press');
  await page.keyboard.press('ArrowRight');await settle(100);
  near((await rect(page,BAND)).w,band0.w+16,2,'the right arrow narrows it');
  ok(await page.evaluate(sel=>document.activeElement===document.querySelector(sel),GRIP),'the divider keeps the keyboard');
  await page.keyboard.press('Home');await settle(100);
  near((await rect(page,BAND)).w,band0.w,1,'Home gives back the two cards\' width');
  eq(await kept(page,SIDE),null,'and nothing is kept');
  /* a double click */
  await drag(page,await at(),-90,0);ok((await rect(page,BAND)).w>band0.w+80,'widened again');
  {const p=await at();await page.mouse.dblclick(p.x,p.y);await settle(150);}
  near((await rect(page,BAND)).w,band0.w,1,'a double click gives back the two cards\' width');
  eq(await kept(page,SIDE),null,'and forgets what was kept');
  /* with the mat: the History keeps its share as the mat is drawn out */
  await drag(page,await at(),-100,0);const share=Number(await kept(page,SIDE));
  await drag(page,await handle(page,'e'),300,0);
  const wideMat=await rect(page),wideBand=await rect(page,BAND);
  near(wideBand.w/wideMat.w,share,.02,'the mat drawn wider, the piles and History keep their share of it');
  eq(await faint(page),[],'no text under 10px (History 8) is smaller than the fitted mat draws it');
  eq(await scrolls(page),[0,0,0,0,0,0],'nothing scrolls');
  eq(errors,[],'divider: no browser errors');await context.close();
 }
 /* ---- only Focus has them ---- */
 {
  const {page,context,errors}=await open(v,{mode:'full',keep:{[RECT]:JSON.stringify({x:-300,y:0,w:900,h:500,c:700}),[SIDE]:'0.4'}});
  eq([await page.locator('#cm-board .cm-mat-handle').count(),await page.locator('#cm-board .cm-mat-outline').count(),await page.locator('#cm-board [data-drag="matside"]').count(),await page.locator('#cm-board [data-mat-size]').count()],[0,0,0,0],'3D has no handles, no outline, no divider and no Width or Height, whatever Focus kept');
  eq(errors,[],'3D: no browser errors');await context.close();
 }
}finally{await close();}
console.log(`board-mat-resize: ${checks} checks passed`);
