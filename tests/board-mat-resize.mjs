/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* BOARD MAT RESIZE (ROB-675; Rob, 2026-12-21: "let me resize the mat with a click on any corner or side of the mat in focus view... as I stretch the mat width, I want
   to be able to resize the divider between the right side of the 4 stacks in the history pane and the left side of the battlefield and lands").

   1. The layout, without a browser (crankmagic-stage.js, flatGeometry): a kept rectangle is four insets of the mat's room, each a fraction of it; with none kept
      the mat is the 16:9 fit it always was; the smallest is MAT_MIN or the room; nothing leaves the room; the other boards never lie under the mat.
   2. Focus in a browser, from clean storage: the eight handles (each moves its own edges and no other, the pointer's travel, at any zoom), the limits, the cards
      (as large as before, more of them to a row on a wider mat), what is kept and what gives it back, Camera's Width and Height, a card let go at the mat's
      edge, and the divider beside the piles and History (drag, arrows, Home, double click; the piles stay a card wide).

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
const BOX='cm-board-focus-box-v1',SIDE='cm-board-mat-side-v1';

/* ------------------------------------------------------------------ 1: the layout, without a browser */
const sandbox={performance,setTimeout,clearTimeout};sandbox.globalThis=sandbox;vm.createContext(sandbox);
vm.runInContext(readFileSync(path.join(ROOT,'crankmagic-stage.js'),'utf8'),sandbox);
const Stage=sandbox.CrankStage;
const WINDOWS=[[1920,1080],[1440,900],[1280,720],[2560,1080],[1024,700]];
const flat=(w,h,o={})=>Stage.flatGeometry(w,h,{mode:'focus',seats:4,reserve:Math.round(h*.26),top:Math.round(h*.13),labelH:20,inL:320,inR:320,outL:40,outR:40,...o});
const right=r=>r.x+r.width,bottom=r=>r.y+r.height;
const inside=(r,room,tol=1)=>r.x>=room.x-tol && r.y>=room.y-tol && right(r)<=right(room)+tol && bottom(r)<=bottom(room)+tol;
const apart=(a,b)=>right(a)<=b.x || right(b)<=a.x || bottom(a)<=b.y || bottom(b)<=a.y;
eq([...Stage.MAT_MIN],[420,300],'the smallest mat is 420 by 300');
for(const [w,h] of WINDOWS){
 const at=`${w}x${h}: `,none=flat(w,h),f=none.front,room=none.room;
 ok(!none.boxed && !none.solo,at+'with nothing kept the layout says so');
 near(f.width/f.height,16/9,.01,at+'with nothing kept the mat is 16:9');
 ok(f.x>=320+10 && right(f)<=w-320-10,at+'and keeps clear of where the drawers open, as it always did');
 ok(inside(f,room),at+'the fitted mat lies in the room a kept one may fill');
 ok(room.x<=40+10+1 || none.column,at+'that room starts at the Actions tab');
 const whole=flat(w,h,{box:{l:0,t:0,r:0,b:0}});
 ok(whole.boxed,at+'a kept rectangle is said to be kept');
 near(whole.front.x,whole.room.x,1,at+'no insets: the mat starts where its room does');
 near(whole.front.width,whole.room.width,1,at+'and is as wide');near(whole.front.height,whole.room.height,1,at+'and as tall');
 const b={l:.2,t:.1,r:.3,b:.15},part=flat(w,h,{box:b}),pr=part.room;
 if(pr.width*.5>=420 && pr.height*.75>=300){
  near(part.front.x,pr.x+pr.width*.2,1,at+'the left inset is a fifth of the room');near(right(part.front),right(pr)-pr.width*.3,1,at+'the right inset three tenths');
  near(part.front.y,pr.y+pr.height*.1,1,at+'the top inset a tenth');near(bottom(part.front),bottom(pr)-pr.height*.15,1,at+'the foot inset fifteen hundredths');
 }
 for(const box of [b,{l:0,t:0,r:0,b:0},{l:.49,t:.49,r:.49,b:.49},{l:.9,t:0,r:.9,b:.9},{l:NaN,t:-3,r:7,b:'x'}]){
  const g=flat(w,h,{box}),m=g.front,name=at+`kept ${JSON.stringify(box)}: `;
  ok([m.x,m.y,m.width,m.height].every(Number.isFinite),name+'the mat has a place');
  ok(inside(m,g.room),name+'the mat stays in its room');
  ok(m.width>=Math.min(420,Math.floor(g.room.width))-1 && m.height>=Math.min(300,Math.floor(g.room.height))-1,name+`the mat is never under the smallest (${m.width} by ${m.height})`);
  eq(g.rear.length,3,name+'the other three boards are laid out');
  ok(g.rear.every(r=>apart(r,m)),name+'and none lies under the mat');
  ok(bottom(m)<=h-Math.round(h*.26)+1,name+'the mat ends above the hand');
 }
 const small=flat(w,h,{box:{l:.5,t:.5,r:.5,b:.5}});
 near(small.front.width,Math.min(420,small.room.width),1,at+'insets that leave nothing give the smallest width');
 near(small.front.height,Math.min(300,small.room.height),1,at+'and the smallest height');
 const solo=flat(w,h,{solo:true,box:b});
 ok(solo.solo && solo.rear.length===0,at+'maximized: no other board is laid out');
 near(solo.front.x,40+6,1,at+'maximized: the mat starts at the Actions tab');near(right(solo.front),w-40-6,1,at+'and ends at the Stack tab');
 near(solo.front.y,Math.round(h*.13)+6,1,at+'under the action pop-up');near(bottom(solo.front),h-Math.round(h*.26)-6,1,at+'down to the hand, whatever rectangle is kept');
 const drawer=flat(w,h,{solo:true,outL:380});
 near(drawer.front.x,380+6,1,at+'maximized with the Actions drawer open: the mat starts at the drawer');
}
{const tiny=flat(700,420,{reserve:150,top:80,inL:0,inR:0,box:{l:0,t:0,r:0,b:0}});
 ok(tiny.room.height<300,'a window where the room is under the smallest mat');
 near(tiny.front.height,tiny.room.height,1,'there the mat is the room, and no taller');}
/* the same fractions in a smaller window: the mat shrinks with its room */
{const b={l:.1,t:.2,r:.4,b:.1},big=flat(1920,1080,{box:b}),less=flat(1280,720,{box:b});
 near((big.front.x-big.room.x)/big.room.width,(less.front.x-less.room.x)/less.room.width,.01,'a kept rectangle holds its share of the room in a smaller window: left');
 near(big.front.width/big.room.width,less.front.width/less.room.width,.01,'and its width');}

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
 /* both drawers shut: the mat's room is then the same in every run */
 const tuck=async()=>{await page.evaluate(()=>{for(const sel of ['[data-action="board-stage-rail"][aria-expanded="true"]','[data-action="board-stage-side"][aria-expanded="true"]'])document.querySelector(sel)?.click();});await settle();};
 const ready=async()=>{await page.locator('#cm-board .cm-mat.is-you [data-arrange-card]').first().waitFor();await settle(500);await tuck();};
 await page.goto(`${base}/index.html#table?id=mat01`);await ready();
 return {page,context,errors,sent,settle,reload:async()=>{await page.reload();await ready();}};
}
const shot=async(page,name)=>{if(process.env.MAT_SHOTS){mkdirSync(process.env.MAT_SHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.MAT_SHOTS,name+'.png')});}};
const MAT='#cm-board .cm-stage-big .cm-mat';
const rect=(page,sel=MAT)=>page.evaluate(sel=>{const r=document.querySelector(sel).getBoundingClientRect();return {x:r.x,y:r.y,r:r.right,b:r.bottom,w:r.width,h:r.height};},sel);
const kept=(page,key)=>page.evaluate(k=>localStorage.getItem(k),key);
/* a handle's middle, and what a mouse there would press */
const handle=(page,edge)=>page.evaluate(edge=>{const el=document.querySelector(`#cm-board .cm-mat-handle[data-edge="${edge}"]`),r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);return {x,y,w:r.width,h:r.height,hit:hit===el,over:hit?.className?.toString?.().slice(0,60) ?? null,cursor:getComputedStyle(el).cursor};},edge);
const drag=async(page,from,dx,dy)=>{await page.mouse.move(from.x,from.y);await page.mouse.down();await page.mouse.move(from.x+dx/2,from.y+dy/2,{steps:4});await page.mouse.move(from.x+dx,from.y+dy,{steps:4});await page.mouse.up();await page.waitForTimeout(120);};
const fitted=async page=>{const h=await handle(page,'n');await page.mouse.dblclick(h.x,h.y);await page.waitForTimeout(150);};
/* where the page, the board and the stage are scrolled to: a mat that left its room would move one of them */
const scrolls=page=>page.evaluate(()=>{const s=document.scrollingElement,b=document.getElementById('cm-board'),g=document.querySelector('.cm-stage-region');return [s.scrollLeft,s.scrollTop,b.scrollLeft,b.scrollTop,g.scrollLeft,g.scrollTop];});
/* the mat's bounds as a player sees them: the drawers' tabs, the other boards, the hand */
const bounds=page=>page.evaluate(()=>{const box=sel=>[...document.querySelectorAll(sel)].map(el=>el.getBoundingClientRect()).filter(r=>r.width && r.height);
 const rear=box('#cm-board .cm-stage-rear'),hand=box('#cm-board .cm-stage-hand')[0],tabs=box('#cm-board .cm-stage-handle');
 return {rearBottom:Math.max(0,...rear.map(r=>r.bottom)),rear:rear.map(r=>({x:r.x,y:r.y,r:r.right,b:r.bottom})),handTop:hand?hand.top:innerHeight,leftTab:Math.max(0,...tabs.filter(r=>r.x<innerWidth/2).map(r=>r.right)),rightTab:Math.min(innerWidth,...tabs.filter(r=>r.x>innerWidth/2).map(r=>r.left)),w:innerWidth,h:innerHeight};});
/* the cards of the first battlefield row with cards in it: how wide one is, and how many share the first line */
const row=page=>page.evaluate(()=>{const s=[...document.querySelectorAll('#cm-board .cm-stage-big .cm-mat .cm-board-field [data-card-section]')].sort((a,b)=>b.children.length-a.children.length)[0],cards=[...s.children],top=Math.min(...cards.map(c=>c.offsetTop));
 return {cards:cards.length,first:cards.filter(c=>Math.abs(c.offsetTop-top)<2).length,width:cards[0].offsetWidth,lines:new Set(cards.map(c=>Math.round(c.offsetTop))).size};});
/* Text a player cannot read: anything in the mat drawn under 10px, the History under 8 (AGENTS.md). What is asked of a resized mat is that nothing under the
   floor is smaller than the fitted mat draws it. `sizes` is the smallest size of each kind of text; `faint` lists what a resized mat made worse.
   A battlefield card's printed name stands in for a picture that has not loaded (these fixture cards have none) and is a share of the card's width: under 10px
   on the fitted mat too. It is read here like any other text, so a mat whose cards shrank would fail on it; the smallest mat keeps the fitted mat's card. */
const sizes=page=>page.evaluate(()=>{const mat=document.querySelector('#cm-board .cm-stage-big .cm-mat'),k=mat.getBoundingClientRect().width/mat.offsetWidth,out={};
 for(const el of mat.querySelectorAll('*')){if(![...el.childNodes].some(n=>n.nodeType===3 && n.textContent.trim()))continue;const css=getComputedStyle(el);if(css.visibility==='hidden' || css.display==='none' || !el.getClientRects().length)continue;
  if(el.closest('.cm-sr-only,[aria-hidden=true]'))continue;const px=parseFloat(css.fontSize)*k,name=`${el.closest('.cm-board-band')?'history ':''}${(el.className && el.className.toString().split(' ')[0]) || el.tagName}`;out[name]=Math.min(out[name] ?? 999,Math.round(px*10)/10);}
 return out;});
let fittedSizes=null;
const faint=async page=>{const now=await sizes(page);return Object.entries(now).filter(([name,px])=>px<(name.startsWith('history ')?8:10)-.05 && px<(fittedSizes?.[name] ?? 999)-.05).map(([name,px])=>`${name} ${px}px (fitted: ${fittedSizes?.[name] ?? 'not drawn'})`);};
const EDGES=['nw','n','ne','e','se','s','sw','w'];

try{
 const state=game(),{v,actions}=viewed(state,1),ids=(name,zone,seat=0)=>Object.values(state.objects).filter(o=>o.card===name && o.zone===zone && o.controller===seat).map(o=>o.id);
 const [mountain]=ids('Mountain','hand');
 {
  const {page,context,errors,sent,settle,reload}=await open(v);
  /* ---- nothing kept: the mat as it always was ---- */
  const r0=await rect(page);
  near(r0.w/r0.h,16/9,.02,'nothing kept: the mat is 16:9');
  eq([await kept(page,BOX),await kept(page,SIDE)],[null,null],'nothing kept: neither key is on the device');
  eq(await page.evaluate(()=>[document.querySelector('#cm-board .cm-stage-big').style.getPropertyValue('--mat-fit-w'),document.querySelector('#cm-board .cm-stage-big .cm-mat-grid').style.getPropertyValue('--side-col')]),['',''],'nothing kept: the card width and the pile columns are the stylesheet\'s own');
  fittedSizes=await sizes(page);
  ok(Object.keys(fittedSizes).length>=4,`the fitted mat's text is measured (${JSON.stringify(fittedSizes)})`);
  const b0=await bounds(page),row0=await row(page);
  eq(b0.rear.length,3,'the other three boards are drawn');
  ok(row0.cards>=16,`the battlefield row under test holds the sixteen creatures (${row0.cards})`);
  /* ---- the eight handles ---- */
  eq(await page.locator('#cm-board .cm-mat-handle').evaluateAll(els=>els.map(e=>e.dataset.edge)),EDGES,'eight handles: four corners and four sides');
  eq(await page.locator('#cm-board .cm-mat-handle[aria-hidden=true]').count(),8,'the handles are a mouse\'s; Camera\'s Width and Height are the keyboard\'s');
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
  {const r=await rect(page);near(r.w,r0.w,1,'and a press with no travel leaves the mat as wide');near(r.h,r0.h,1,'and as tall');eq(await kept(page,'cm-board-focus-box-v1'),null,'with nothing kept');}
  /* ---- each moves its own edges, the pointer's travel, and no other ---- */
  for(const edge of EDGES){
   await fitted(page);const a=await rect(page),h=await handle(page,edge);
   near(a.w,r0.w,1,`${edge}: a double click on a handle gave the fitted mat back first`);
   const dx=edge.includes('w')?44:edge.includes('e')?-36:25,dy=edge.includes('n')?28:edge.includes('s')?-32:19;
   await drag(page,h,dx,dy);const b=await rect(page);
   near(b.x,a.x+(edge.includes('w')?dx:0),2,`${edge}: the left edge ${edge.includes('w')?'follows the pointer':'stays'}`);
   near(b.r,a.r+(edge.includes('e')?dx:0),2,`${edge}: the right edge ${edge.includes('e')?'follows the pointer':'stays'}`);
   near(b.y,a.y+(edge.includes('n')?dy:0),2,`${edge}: the top edge ${edge.includes('n')?'follows the pointer':'stays'}`);
   near(b.b,a.b+(edge.includes('s')?dy:0),2,`${edge}: the foot ${edge.includes('s')?'follows the pointer':'stays'}`);
   const box=JSON.parse(await kept(page,BOX));
   ok(box && ['l','t','r','b'].every(k=>box[k]>=0 && box[k]<=1),`${edge}: let go, the rectangle is kept as four shares of the room (${JSON.stringify(box)})`);
   eq(await scrolls(page),[0,0,0,0,0,0],`${edge}: nothing scrolls`);
  }
  eq(await page.locator('#cm-board .cm-stage-region.is-resizing').count(),0,'let go, the board is no longer being resized');
  /* ---- kept across a reload ---- */
  const before=await rect(page);await reload();const after=await rect(page);
  for(const k of ['x','y','w','h'])near(after[k],before[k],1,`a reload keeps the mat's ${k}`);
  /* ---- the limits: out to the room, never past it ---- */
  await drag(page,await handle(page,'se'),2400,2400);await drag(page,await handle(page,'nw'),-2400,-2400);
  const most=await rect(page),bm=await bounds(page);await shot(page,'resize-largest');
  ok(most.w>r0.w+200,`drawn out, the mat is far wider than the fitted one (${most.w} against ${r0.w})`);
  near(most.x,bm.leftTab,25,'drawn out: the mat reaches the Actions tab');near(most.r,bm.rightTab,25,'and the Stack tab');
  ok(most.x>=bm.leftTab && most.r<=bm.rightTab,`drawn out: and runs under neither (${most.x}..${most.r} in ${bm.leftTab}..${bm.rightTab})`);
  ok(most.y>=bm.rearBottom,`drawn out: the mat stays under the other boards (${most.y} against ${bm.rearBottom})`);
  ok(most.b<=bm.handTop+1,`drawn out: and above the hand (${most.b} against ${bm.handTop})`);
  ok(bm.rear.every(r=>r.b<=most.y || r.r<=most.x || r.x>=most.r),'drawn out: no other board lies under the mat');
  eq(bm.rear.length,3,'drawn out: the other three boards are still drawn');
  eq(await scrolls(page),[0,0,0,0,0,0],'drawn out: nothing scrolls');
  for(const edge of EDGES)ok((await handle(page,edge)).hit,`drawn out: the ${edge} handle can still be pressed`);
  /* ---- the cards: as large as on the fitted mat's height, more to a line on a wider mat ---- */
  const wideRow=await row(page);
  ok(await page.evaluate(()=>!!document.querySelector('#cm-board .cm-stage-big').style.getPropertyValue('--mat-fit-w')),'a kept rectangle sizes its cards from the largest 16:9 inside it');
  eq(await faint(page),[],'drawn out: no text under 10px (History 8) is smaller than the fitted mat draws it');
  await drag(page,await handle(page,'e'),-3000,0);
  const narrow=await rect(page),narrowRow=await row(page);
  near(narrow.w,420,1,'pushed in, the mat is 420 wide and no narrower');
  near(narrow.x,most.x,2,'pushed in from the right: the left edge stayed');
  ok(wideRow.first>narrowRow.first,`a wider mat holds more cards on a line (${wideRow.first} against ${narrowRow.first})`);
  eq(narrowRow.width,row0.width,'on the narrowest mat a card is as wide as on the fitted mat');
  eq(await faint(page),[],'narrowest: no text under 10px (History 8) is smaller than the fitted mat draws it');
  await shot(page,'resize-narrowest');
  await drag(page,await handle(page,'s'),0,-3000);
  const low=await rect(page);
  near(low.h,300,1,'pushed up, the mat is 300 tall and no lower');near(low.y,most.y,2,'pushed up from the foot: the top edge stayed');
  for(const edge of EDGES)ok((await handle(page,edge)).hit,`smallest: the ${edge} handle can still be pressed`);
  eq(await faint(page),[],'smallest: no text under 10px (History 8) is smaller than the fitted mat draws it');
  eq((await row(page)).width,row0.width,'on the smallest mat a card is as wide as on the fitted mat');
  ok((await rect(page,`${MAT} .cm-board-band`)).w>=(await rect(page,`${MAT} .cm-board-pile`)).w*2,'and the History is two piles wide or more, as on the fitted mat');
  await shot(page,'resize-smallest');
  /* ---- a card let go at the mat's edge lands on the mat ---- */
  await drag(page,await handle(page,'se'),260,120);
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
  eq(await kept(page,BOX),null,'and nothing is kept');
  eq(errors,[],'no browser errors');await context.close();
 }
 /* ---- at 150%: the edge still follows the pointer ---- */
 {
  const {page,context,errors}=await open(v,{keep:{'cm-board-zoom-v2':'150'}});
  for(const edge of ['w','e']){
   const a=await rect(page),h=await handle(page,edge);
   ok(h.hit,`150%: the ${edge} handle can be pressed`);
   const dx=edge==='w'?60:-45;await drag(page,h,dx,0);const b=await rect(page);
   near(edge==='w'?b.x:b.r,(edge==='w'?a.x:a.r)+dx,3,`150%: the ${edge} edge follows the pointer, ${dx}px on the screen`);
   near(edge==='w'?b.r:b.x,edge==='w'?a.r:a.x,3,`150%: and the other side stays`);
   near(b.y,a.y,3,'150%: the top stays');near(b.h,a.h,3,'150%: the height stays');
  }
  eq(errors,[],'150%: no browser errors');await context.close();
 }
 /* ---- Camera's Width and Height, at 1400 wide ---- */
 {
  const {page,context,errors,settle}=await open(v,{width:1400,height:900});
  const r0=await rect(page);
  await page.locator('[data-action="board-camera"]').click();await settle();
  const sliders=await page.locator('#cm-board [data-mat-size]').evaluateAll(els=>els.map(e=>[e.dataset.matSize,e.getAttribute('aria-label'),e.type,Number(e.min),Number(e.max),e.closest('label').textContent.trim().split(' ')[0]]));
  eq(sliders.map(s=>s.slice(0,3)),[['width','Mat width','range'],['height','Mat height','range']],'Camera has a Width and a Height for the mat, each named in whole words');
  eq(sliders.map(s=>s[5]),['Width','Height'],'and labeled so');
  ok(sliders.every(s=>s[3]>=30 && s[4]===100),`each runs from the smallest mat to the whole room (${JSON.stringify(sliders.map(s=>s.slice(3,5)))})`);
  const set=async(axis,key)=>{const el=page.locator(`#cm-board [data-mat-size="${axis}"]`);await el.focus();await page.keyboard.press(key);await settle(150);return {value:Number(await el.inputValue()),text:await el.getAttribute('aria-valuetext'),out:await el.evaluate(e=>e.parentElement.querySelector('output').textContent)};};
  const wMost=await set('width','End'),a=await rect(page),ba=await bounds(page);
  eq([wMost.value,wMost.text,wMost.out],[100,'100%','100%'],'Width at its most reads 100%');
  near(a.x,ba.leftTab,25,'Width at its most: the mat reaches the Actions tab');near(a.r,ba.rightTab,25,'and the Stack tab');
  near(a.h,r0.h,1,'Width alone leaves the height');
  ok(JSON.parse(await kept(page,BOX)),'a slider\'s change is kept');
  const hMost=await set('height','End'),b=await rect(page);
  eq(hMost.value,100,'Height at its most reads 100%');
  ok(b.y>=ba.rearBottom && b.b<=ba.handTop+1,`Height at its most: between the other boards and the hand (${b.y}..${b.b} in ${ba.rearBottom}..${ba.handTop})`);
  eq(await faint(page),[],'largest by the sliders: no text under 10px (History 8) is smaller than the fitted mat draws it');
  eq(await scrolls(page),[0,0,0,0,0,0],'largest by the sliders: nothing scrolls');
  await shot(page,'sliders-largest');
  const wLeast=await set('width','Home'),hLeast=await set('height','Home'),c=await rect(page);
  near(c.w,Math.max(420,b.w*sliders[0][3]/100),8,`Width at its least: the smallest mat (${c.w})`);
  near(c.h,Math.max(300,b.h*sliders[1][3]/100),8,`Height at its least: the smallest mat (${c.h})`);
  eq([wLeast.text,hLeast.text],[`${wLeast.value}%`,`${hLeast.value}%`],'each says its share');
  near(c.x+c.w/2,b.x+b.w/2,2,'a slider sizes the mat about its middle');
  eq(await faint(page),[],'smallest by the sliders: no text under 10px (History 8) is smaller than the fitted mat draws it');
  ok((await row(page)).width>=60,'smallest by the sliders: a card is Focus\'s smallest card or larger (60px)');
  await shot(page,'sliders-smallest');
  /* ---- Reset gives everything back ---- */
  await page.evaluate(k=>localStorage.setItem(k,'0.3'),SIDE);
  await page.locator('[data-action="board-camera-reset"]').click();await settle(250);
  const d=await rect(page);
  for(const k of ['x','y','w','h'])near(d[k],r0[k],1,`Camera's Reset gives back the fitted ${k}`);
  eq([await kept(page,BOX),await kept(page,SIDE)],[null,null],'and forgets both the rectangle and the divider');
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
  const band0=await rect(page,BAND),pile0=await rect(page,PILE),mat0=await rect(page);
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
  eq(await kept(page,BOX),null,'and is not the mat\'s rectangle');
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
  /* the drawer's own split is another thing */
  await page.locator('.cm-stage-handle[data-action=board-stage-side]').click();await settle(300);
  const split=page.locator('#cm-stack-drawer [data-drag="side"]');
  if(await split.count()){
   const s0=await page.evaluate(()=>document.getElementById('cm-stack-drawer').style.getPropertyValue('--split')),sp=await split.first().evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};}),sideBefore=await kept(page,SIDE);
   await drag(page,sp,0,70);
   ok(await page.evaluate(()=>document.getElementById('cm-stack-drawer').style.getPropertyValue('--split'))!==s0,'the Stack drawer\'s split still moves by its own grip');
   eq(await kept(page,SIDE),sideBefore,'and the mat\'s divider is not touched by it');
  }
  eq(errors,[],'divider: no browser errors');await context.close();
 }
 /* ---- only Focus has them ---- */
 {
  const {page,context,errors}=await open(v,{mode:'full',keep:{[BOX]:JSON.stringify({l:.2,t:.2,r:.2,b:.2}),[SIDE]:'0.4'}});
  eq([await page.locator('#cm-board .cm-mat-handle').count(),await page.locator('#cm-board [data-drag="matside"]').count(),await page.locator('#cm-board [data-mat-size]').count()],[0,0,0],'3D has no handles, no divider and no Width or Height, whatever Focus kept');
  eq(errors,[],'3D: no browser errors');await context.close();
 }
}finally{await close();}
console.log(`board-mat-resize: ${checks} checks passed`);
