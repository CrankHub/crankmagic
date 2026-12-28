/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* FOCUS HOLDS STILL (ROB-697; Rob, 2026-12-25: "in this in focus view, make sure that the other session is correctly formatting and sizing that occurs.
   Switching between players when drawers open and close with pop-ups. And resizing, I think my earlier instruction addresses this, but it's a testing to
   ensure it's applied before releasing."). The Focus board is driven as a player drives it, in Standard and in Max, at three real window sizes, and after
   every step the mat's place and size and the other boards' are read back:

   1. THE PLAYER LOOKED AT. Each opponent's board in turn, then your own again, by a double click on a board in the row and by the Boards list in the
      Actions drawer: the board looked at takes the mat's place exactly, the other three stand in the row's three places, every player is on screen once,
      nothing overlaps, nothing is clipped by the window, nothing scrolls.
   2. THE DRAWERS. Actions and Stack, opened and shut, one and both: the mat and the row do not move or change size.
   3. THE POP-UPS. A card's preview under the pointer, a card's menu, the card inspector, the Table menu, the Camera menu, the Settings window and a
      prompt that must be answered: none moves or resizes the mat, and the board is as it was when each is gone.
   4. RESIZING. An edge drawn each of the four ways moves that edge and no other; the mat set by hand then goes through 1, 2 and 3 again and stays as the
      player set it; zoomed out to 10% and back it is where it was; in another window size it is as wide and as tall; a reload brings it back; drawn out
      as far as it goes it is twice its room each way. tests/board-mat-resize.mjs proves the handles, the limits and the zoom at length.
   5. A BOARD THAT OPENS ON A PROMPT is where it stays when the prompt is answered and the action pop-up comes back over the boards.

   What it found when it was written: the boards started under the action pop-up, measured at every layout, so a prompt that took the pop-up away raised
   every board 3px until it was answered (crankmagic-board.js, fitStage: the top now holds).

   Views used: focus. (Max in 3D is tests/board-mat-maximize.mjs.) Every press is a real mouse at a point hit-tested by hand (document.elementFromPoint):
   a Playwright click scrolls and forces its way to things a mouse cannot reach. STEADY_SHOTS=<dir> keeps a picture of each state. */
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
const RECT='cm-board-mat-rect-v1';
const {browser,base,stub,close}=await openBrowser({name:'board-focus-steady',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const creature=(manaCost,power=2,toughness=2)=>({types:['Creature'],power,toughness,manaCost});
const fixtures={'Grizzly Bears':creature('{1}{G}'),'Hill Giant':creature('{3}{R}',3,3)};
/* every player has cards of their own on the battlefield, so the board looked at can be told by whose cards lie on it */
const FIELD=[['Grizzly Bears','Hill Giant','Grizzly Bears','Hill Giant','Mountain','Mountain','Forest'],['Hill Giant','Forest'],['Grizzly Bears','Hill Giant','Mountain'],['Forest']];
const STATE=runScenario({name:'Focus steady',seats:4,pooledTaps:true,setup:[
 {seat:0,zone:'hand',cards:['Mountain','Hill Giant','Grizzly Bears']},
 ...FIELD.map((cards,seat)=>({seat,zone:'battlefield',cards}))],steps:[]},catalog.definition,fixtures).state;
/* whose cards lie on the mat: the seats that control the cards drawn on it */
const whose=l=>[...new Set(l.cards.map(id=>STATE.objects[id]?.controller))].sort();
function viewed(state,revision){
 const v=structuredClone(sample);v.revision=revision;v.seat=0;v.state=projectFor(state,0);v.status='playing';
 const actions=legalActions(state,0);
 const choice=awaitingChoice(state) || {id:`priority:${revision}`,kind:'priority',mode:'one',min:1,max:1,options:actions.map((a,index)=>({index,label:a.label || a.kind,cardId:a.objectId,act:a.kind}))};
 v.decision=describeDecision(state,choice,actions,v.state);
 return v;
}
/* a prompt that must be answered: Discard 1 card, asked of you */
function asked(v,revision){
 const a=structuredClone(v);a.revision=revision;
 const hand=a.state.players[0].zones.Hand.cards.filter(c=>c.name).slice(0,3);
 a.decision={id:`choose-discard:${revision}`,title:'Discard 1 card',kind:'choose',mode:'one',min:1,max:1,options:hand.map((c,index)=>({index,label:c.name,cardId:c.cardId}))};
 return a;
}
async function open(v,{width=1440,height=900,keep={}}={}){
 const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(keep=>{if(sessionStorage.getItem('steady-seeded'))return;sessionStorage.setItem('steady-seeded','1');localStorage.setItem('cm-board-view','focus');localStorage.setItem('crankmagic-audio-muted','true');localStorage.setItem('cm-stage-rail','shut');for(const [k,x] of Object.entries(keep))localStorage.setItem(k,x);},keep);
 const page=await context.newPage();page.setDefaultTimeout(60000);if(stub)await stub(page);
 const errors=[];let socket;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const table={tableId:'steady01',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===0?'human':'ai',you:p.playerId===0,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 await page.routeWebSocket(/\/api\/tables\/steady01\/connect$/,s=>{socket=s;s.onMessage(()=>{});s.send(JSON.stringify({type:'view',view:v}));});
 const settle=async(ms=200)=>{await page.waitForTimeout(ms);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
 const tuck=async()=>{await page.evaluate(()=>{for(const sel of ['.cm-drawer-tab[data-action="board-stage-rail"][aria-expanded="true"]','.cm-drawer-tab[data-action="board-stage-side"][aria-expanded="true"]'])document.querySelector(sel)?.click();});await settle();};
 const ready=async()=>{await page.locator('#cm-board .cm-mat.is-you [data-arrange-card]').first().waitFor();await settle(500);await tuck();};
 await page.goto(`${base}/index.html#table?id=steady01`);await ready();
 return {page,context,errors,settle,send:view=>socket.send(JSON.stringify({type:'view',view})),reload:async()=>{await page.reload();await ready();}};
}
const shot=async(page,name)=>{if(process.env.STEADY_SHOTS){mkdirSync(process.env.STEADY_SHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.STEADY_SHOTS,name+'.png')});}};
const away=async page=>{await page.mouse.move(3,70);await page.waitForTimeout(60);};

/* THE BOARD AS IT STANDS: the mat looked at, the row of the other three, the hand, and where everything is scrolled to. */
const lay=page=>page.evaluate(()=>{const r=el=>{const b=el.getBoundingClientRect();return {x:b.left,y:b.top,w:b.width,h:b.height,r:b.right,b:b.bottom};};
 const board=document.getElementById('cm-board'),big=board.querySelector('.cm-stage-big'),mat=big.querySelector('.cm-mat'),hand=board.querySelector('.cm-stage-hand'),region=board.querySelector('.cm-stage-region');
 return {max:board.hasAttribute('data-max'),full:!!document.fullscreenElement,seat:Number(big.dataset.seat),you:big.classList.contains('is-you'),mat:r(mat),scale:mat.offsetWidth?mat.getBoundingClientRect().width/mat.offsetWidth:1,
  cards:[...mat.querySelectorAll('.cm-bcard[data-card]')].map(el=>Number(el.dataset.card)),
  rear:[...board.querySelectorAll('.cm-stage-rear')].map(el=>({seat:Number(el.dataset.seat),...r(el)})),handTop:hand?hand.getBoundingClientRect().top:innerHeight,
  handles:board.querySelectorAll('.cm-mat-handle').length,w:innerWidth,h:innerHeight,
  scroll:[document.scrollingElement.scrollLeft,document.scrollingElement.scrollTop,board.scrollLeft,board.scrollTop,region.scrollLeft,region.scrollTop]};});
const box=m=>[m.x,m.y,m.w,m.h].map(n=>Math.round(n*2)/2);
/* the mat and the row are where they were, to half a pixel, and nothing has scrolled */
async function steady(page,was,at){
 const now=await lay(page);
 eq(box(now.mat),box(was.mat),`${at}: the mat is where it was and as large`);
 eq(now.rear.map(box),was.rear.map(box),`${at}: the three places in the row are where they were and as large`);
 eq(now.scroll,[0,0,0,0,0,0],`${at}: nothing has scrolled`);
 eq([now.max,now.handles],[was.max,was.handles],`${at}: the board is in the same mode, with the same handles`);
 return now;
}
/* laid out soundly: every player on screen once, the row one line of three that do not touch, inside the window, over the mat and never under it */
function sound(l,at,{whole=true}={}){
 eq([l.seat,...l.rear.map(r=>r.seat)].sort(),[0,1,2,3],`${at}: every player's board is on screen once`);
 eq(l.rear.map(r=>r.seat),[0,1,2,3].filter(s=>s!==l.seat),`${at}: the other three stand in the row in seat order`);
 ok(l.rear.every(r=>Math.abs(r.y-l.rear[0].y)<.6 && Math.abs(r.h-l.rear[0].h)<.6 && Math.abs(r.w-l.rear[0].w)<.6),`${at}: the row is one line of boards of one size`);
 ok(l.rear.every((r,i)=>i===0 || r.x>=l.rear[i-1].r),`${at}: no board in the row lies over another`);
 ok(l.rear.every(r=>r.x>=0 && r.r<=l.w && r.y>=0),`${at}: the row is whole inside the window`);
 ok(l.rear.every(r=>r.b<=l.mat.y+.6),`${at}: the row is over the mat, never under it (${Math.max(...l.rear.map(r=>r.b))} against ${l.mat.y})`);
 if(whole)ok(l.mat.x>=0 && l.mat.r<=l.w && l.mat.b<=l.handTop+1,`${at}: the mat is whole inside the window, above the hand (${box(l.mat)} in ${l.w} wide, hand at ${l.handTop})`);
}
/* a point a real mouse can press on an element: open cloth for a double click (nothing that would take it), or anywhere on it */
const point=(page,sel,cloth=false)=>page.evaluate(([sel,cloth])=>{const el=document.querySelector(sel);if(!el)return null;const b=el.getBoundingClientRect();
 for(let y=.5;y<.95;y+=.09)for(const x of [.5,.3,.7,.15,.85,.05,.95]){const px=b.left+b.width*x,py=b.top+b.height*y,hit=document.elementFromPoint(px,py);
  if(hit && el.contains(hit) && (!cloth || !hit.closest('.cm-bcard,button,a,input,select,textarea,[role=separator],#cm-card-menu')))return {x:px,y:py};}
 for(let y=.05;y<.5;y+=.09)for(const x of [.5,.3,.7,.15,.85,.05,.95]){const px=b.left+b.width*x,py=b.top+b.height*y,hit=document.elementFromPoint(px,py);
  if(hit && el.contains(hit) && (!cloth || !hit.closest('.cm-bcard,button,a,input,select,textarea,[role=separator],#cm-card-menu')))return {x:px,y:py};}
 return null;},[sel,cloth]);
/* a card on the mat a real mouse can press: the first of them with a point of its own under the pointer */
const cardPoint=page=>page.evaluate(()=>{for(const el of document.querySelectorAll('#cm-board .cm-stage-big .cm-mat .cm-bcard[data-card]')){const b=el.getBoundingClientRect();
  for(const [x,y] of [[.5,.5],[.3,.3],[.7,.3],[.3,.7],[.7,.7]]){const px=b.left+b.width*x,py=b.top+b.height*y;if(el.contains(document.elementFromPoint(px,py)))return {x:px,y:py,id:Number(el.dataset.card)};}}
 return null;});
const press=async(page,sel,at)=>{const p=await point(page,sel);ok(!!p,`${at}: a mouse can reach ${sel}`);await page.mouse.click(p.x,p.y);};
/* what a mouse reaches: each board in the row, the mat, and a card on it */
async function reach(page,l,at,{card=true}={}){
 for(const r of l.rear)ok(!!(await point(page,`#cm-board .cm-stage-rear[data-seat="${r.seat}"]`)),`${at}: a mouse reaches seat ${r.seat}'s board in the row`);
 ok(!!(await point(page,'#cm-board .cm-stage-big .cm-mat')),`${at}: a mouse reaches the mat`);
 if(card && l.cards.length)ok(!!(await cardPoint(page)),`${at}: a mouse reaches a card on the mat`);
}
const looked=(page,seat)=>page.locator(`#cm-board .cm-stage-big[data-seat="${seat}"]`).waitFor();
/* a double click on open cloth of a board in the row looks at it */
async function look(page,seat,settle,at){
 const p=await point(page,`#cm-board .cm-stage-rear[data-seat="${seat}"]`,true);ok(!!p,`${at}: seat ${seat}'s board in the row has open cloth a mouse can double click`);
 await page.mouse.dblclick(p.x,p.y);await looked(page,seat);await settle();await away(page);
}
const drawer=async(page,which,open,settle,at)=>{const sel=`.cm-drawer-tab[data-action="board-stage-${which}"]`;await press(page,sel,at);await page.locator(`${sel}[aria-expanded="${open}"]`).waitFor();await settle(350);await away(page);};

/* a board in the Actions drawer's Boards list, pressed: in a short window the list is under the drawer's fold, and the drawer is scrolled to it first, as a
   wheel over the drawer scrolls it (the drawer's own scroll; the page, the board and the stage are read back by steady) */
const tile=async(page,seat,at)=>{const sel=`#cm-board .cm-board-tile-main[data-seat="${seat}"]`;await page.evaluate(sel=>document.querySelector(sel).scrollIntoView({block:'nearest'}),sel);await page.waitForTimeout(80);await press(page,sel,at);};
/* 1. THE PLAYER LOOKED AT: each opponent's board, then your own */
async function players(page,was,settle,at,tag,opts){
 for(const seat of [1,2,3]){
  await look(page,seat,settle,at);
  const l=await steady(page,was,`${at}, looking at seat ${seat}`);
  eq([l.seat,l.you,whose(l)],[seat,false,[seat]],`${at}: seat ${seat}'s board has the mat's place, with that player's cards on it and no one else's`);
  sound(l,`${at}, looking at seat ${seat}`,opts);await reach(page,l,`${at}, looking at seat ${seat}`);
  await shot(page,`${tag}-player-${seat}`);
 }
 await look(page,0,settle,at);
 const back=await steady(page,was,`${at}, back on your own board`);
 eq([back.seat,back.you,back.cards],[0,true,was.cards],`${at}: your own board has the mat's place again, with the cards it had`);
 sound(back,`${at}, back on your own board`,opts);
}
/* 2. THE DRAWERS: each opened and shut, both open, and a player looked at while one is open */
async function drawers(page,was,settle,at,tag,opts){
 await drawer(page,'rail',true,settle,at);
 let l=await steady(page,was,`${at}, Actions open`);sound(l,`${at}, Actions open`,opts);await shot(page,`${tag}-actions-open`);
 /* the Boards list in the drawer: a board pressed is looked at, pressed again it gives the mat back to yours */
 await tile(page,2,at);await looked(page,2);await settle();await away(page);
 l=await steady(page,was,`${at}, Actions open, seat 2 chosen in its Boards list`);eq([l.seat,whose(l)],[2,[2]],`${at}: the Boards list put seat 2's board on the mat's place`);sound(l,`${at}, Actions open, looking at seat 2`,opts);
 await shot(page,`${tag}-actions-open-player-2`);
 await tile(page,2,at);await looked(page,0);await settle();await away(page);
 l=await steady(page,was,`${at}, Actions open, your own board again`);eq(l.seat,0,`${at}: pressed again, the Boards list gave the mat's place back to your board`);
 await drawer(page,'side',true,settle,at);
 l=await steady(page,was,`${at}, both drawers open`);sound(l,`${at}, both drawers open`,opts);await shot(page,`${tag}-both-open`);
 await drawer(page,'rail',false,settle,at);
 l=await steady(page,was,`${at}, Stack open`);sound(l,`${at}, Stack open`,opts);await shot(page,`${tag}-stack-open`);
 await look(page,3,settle,at);
 l=await steady(page,was,`${at}, Stack open, looking at seat 3`);eq([l.seat,whose(l)],[3,[3]],`${at}: with Stack open, seat 3's board took the mat's place`);
 await look(page,0,settle,at);
 await drawer(page,'side',false,settle,at);
 l=await steady(page,was,`${at}, both drawers shut again`);eq(l.seat,0,`${at}: your own board is looked at`);sound(l,`${at}, both drawers shut again`,opts);await reach(page,l,`${at}, both drawers shut again`);
 await shot(page,`${tag}-drawers-shut`);
}
/* 3. THE POP-UPS: each over the board, then gone */
async function popups(page,was,settle,send,v,at,tag){
 const gone=async(sel,what)=>{await page.locator(sel).first().waitFor({state:'detached'});await settle();await away(page);await steady(page,was,`${at}, ${what} gone`);};
 /* a card's preview, under a pointer that rests on it */
 let p=await cardPoint(page);ok(!!p,`${at}: a mouse reaches a card on the mat`);
 await page.mouse.move(p.x-4,p.y-4);await page.mouse.move(p.x,p.y,{steps:4});await page.locator('#cm-board-peek').waitFor();await settle();
 await steady(page,was,`${at}, a card's preview shown`);await shot(page,`${tag}-popup-card-preview`);
 await away(page);await gone('#cm-board-peek','the preview');
 /* a card's menu, by the right button, and the inspector from it */
 p=await cardPoint(page);await page.mouse.click(p.x,p.y,{button:'right'});await page.locator('#cm-card-menu').waitFor();await settle();
 await steady(page,was,`${at}, a card's menu open`);await shot(page,`${tag}-popup-card-menu`);
 await press(page,'#cm-card-menu [data-action="board-card-menu-view"]',at);await page.locator('#cm-card-inspector').waitFor();await settle();
 await steady(page,was,`${at}, the card inspector open`);await shot(page,`${tag}-popup-inspector`);
 await page.keyboard.press('Escape');await gone('#cm-card-inspector','the card inspector');
 eq(await page.locator('#cm-card-menu').count(),0,`${at}: and the card's menu went with it`);
 /* the Table menu and the Camera menu */
 await press(page,'#cm-board [data-action="board-table-menu"]',at);await page.locator('#cm-table-menu').waitFor();await settle();
 await steady(page,was,`${at}, the Table menu open`);await shot(page,`${tag}-popup-table-menu`);
 /* the Settings window, from the header, which shuts the Table menu */
 await press(page,'#cm-board [data-action="board-settings"]',at);await page.locator('#cm-dialog.cm-set-dialog[open]').waitFor();await settle(400);
 await steady(page,was,`${at}, the Settings window open`);await shot(page,`${tag}-popup-settings`);
 await page.keyboard.press('Escape');await gone('dialog[open]','the Settings window');
 eq(await page.locator('#cm-table-menu').count(),0,`${at}: and the Table menu is shut`);
 await press(page,'#cm-board [data-action="board-camera"]',at);await page.locator('#cm-board .cm-stage-camera>div').waitFor();await settle();
 await steady(page,was,`${at}, the Camera menu open`);await shot(page,`${tag}-popup-camera-menu`);
 await press(page,'#cm-board [data-action="board-camera"]',at);await gone('#cm-board .cm-stage-camera>div','the Camera menu');
 /* a prompt that must be answered, and the board when it is answered */
 send(asked(v,v.revision+1));await page.locator('#cm-board .cm-required-popup').waitFor();await settle(400);await away(page);
 const l=await steady(page,was,`${at}, a prompt to answer`);eq(l.seat,0,`${at}: the prompt is asked over your own board`);await shot(page,`${tag}-popup-prompt`);
 const again=structuredClone(v);again.revision=v.revision+2;v.revision=again.revision;
 send(again);await gone('#cm-board .cm-required-popup','the prompt');
 /* another player's turn: the action pop-up is at its usual tallest, Yield this turn with a line of words under it, and on your own turn it is one row again */
 const theirs=structuredClone(v);theirs.revision=v.revision+1;theirs.state.turnPlayerId=1;theirs.mayYield=true;
 send(theirs);await page.locator('#cm-board .cm-stage-actions .cm-board-yield-control small').waitFor();await settle(400);await away(page);
 await steady(page,was,`${at}, another player's turn, the action pop-up at its tallest`);await shot(page,`${tag}-popup-yield`);
 {const g=await page.evaluate(()=>{const b=document.querySelector('#cm-board .cm-stage-actions').getBoundingClientRect(),r=[...document.querySelectorAll('#cm-board .cm-stage-rear')].map(el=>el.getBoundingClientRect().top);return {bar:b.bottom,row:Math.min(...r)};});
  ok(g.row>=g.bar,`${at}: the row of boards starts under the taller pop-up (${g.row} against ${g.bar})`);}
 const mine=structuredClone(v);mine.revision=v.revision+2;v.revision=mine.revision;
 send(mine);await gone('#cm-board .cm-board-yield-control','the taller pop-up');await settle(300);
 await steady(page,was,`${at}, your own turn again, the action pop-up one row`);
 const after=await lay(page);sound(after,`${at}, after the pop-ups`,{whole:false});await reach(page,after,`${at}, after the pop-ups`);
}
const MAX='#cm-table-menu [data-action="board-max"]';
const maximize=async(page,on,settle,at)=>{if(!await page.locator('#cm-table-menu').count()){await press(page,'#cm-board [data-action="board-table-menu"]',at);await page.locator('#cm-table-menu').waitFor();}
 await press(page,MAX,at);await page.waitForFunction(v=>!!document.fullscreenElement===v && document.getElementById('cm-board').hasAttribute('data-max')===v,on,{timeout:15000});await settle(450);await away(page);};
const handle=(page,edge)=>page.evaluate(edge=>{const el=document.querySelector(`#cm-board .cm-mat-handle[data-edge="${edge}"]`),r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:document.elementFromPoint(x,y)===el};},edge);
const drag=async(page,from,dx,dy)=>{await page.mouse.move(from.x,from.y);await page.mouse.down();await page.mouse.move(from.x+dx/2,from.y+dy/2,{steps:4});await page.mouse.move(from.x+dx,from.y+dy,{steps:4});await page.mouse.up();await page.waitForTimeout(120);};
const zoomTo=async(page,value,settle)=>{if(!await page.locator('#cm-board .cm-stage-camera>div').count()){await page.locator('#cm-board [data-action="board-camera"]').click();await page.locator('#cm-board .cm-stage-camera>div').waitFor();}
 await page.locator('#cm-board [data-stage-camera="zoom"]').fill(String(value));await settle(400);await page.locator('#cm-board [data-action="board-camera"]').click();await page.locator('#cm-board .cm-stage-camera>div').waitFor({state:'detached'});await settle();await away(page);};

try{
 const v=viewed(STATE,1);
 for(const [width,height] of [[1440,900],[1920,1080],[1280,720]]){
  const size=`${width}x${height}`,{page,context,errors,settle,send,reload}=await open(v,{width,height});
  await away(page);

  /* ---------------------------------------------------------------- STANDARD, as the board opens */
  {
   const at=`${size}, Standard as it opens`,tag=`${size}-standard`,was=await lay(page);
   eq([was.max,was.full,was.seat,was.you,was.handles,whose(was)],[false,false,0,true,8,[0]],`${at}: Standard, your own board looked at, its eight handles, your cards on it`);
   near(was.scale,1,.001,`${at}: drawn at 100%`);
   sound(was,at);await reach(page,was,at);await shot(page,`${tag}-at-rest`);
   await players(page,was,settle,at,tag);
   await drawers(page,was,settle,at,tag);
   await popups(page,was,settle,send,v,at,tag);
  }

  /* ---------------------------------------------------------------- 4. RESIZING: an edge drawn each of the four ways */
  let set;
  {
   const at=`${size}, an edge drawn`;
   let m=(await lay(page)).mat;
   for(const [edge,dx,dy,moved] of [['e',150,0,{r:150}],['s',0,40,{b:40}],['w',-120,0,{x:-120}],['n',0,26,{y:26}]]){
    const h=await handle(page,edge);ok(h.hit,`${at}: the ${edge} handle is under the mouse`);
    await drag(page,h,dx,dy);await away(page);
    const now=(await lay(page)).mat,want={x:m.x,y:m.y,r:m.r,b:m.b,...Object.fromEntries(Object.entries(moved).map(([k,d])=>[k,m[k]+d]))};
    eq([now.x,now.y,now.r,now.b].map(Math.round),[want.x,want.y,want.r,want.b].map(Math.round),`${at}: the ${edge} edge drawn ${dx || dy}px moved that edge by as much and no other`);
    m=now;
   }
   set=await lay(page);
   ok(Math.abs(set.mat.w/set.mat.h-16/9)>.2,`${at}: the mat set by hand is no longer 16:9 (${Math.round(set.mat.w)} by ${Math.round(set.mat.h)})`);
   ok(!!JSON.parse(await page.evaluate(k=>localStorage.getItem(k),RECT)),`${at}: and is kept on this device`);
   sound(set,`${size}, Standard set by hand`,{whole:false});await reach(page,set,`${size}, Standard set by hand`);await shot(page,`${size}-standard-set-by-hand`);
  }

  /* ---------------------------------------------------------------- STANDARD, as the player set it */
  {
   const at=`${size}, Standard set by hand`,tag=`${size}-set`;
   await players(page,set,settle,at,tag,{whole:false});
   await drawers(page,set,settle,at,tag,{whole:false});
   await popups(page,set,settle,send,v,at,tag);
   /* zoomed out as far as it goes, and back */
   await zoomTo(page,10,settle);
   const far=await lay(page);
   near(far.scale,.1,.002,`${at}: zoomed out as far as it goes, the board is drawn at 10%`);
   near(far.mat.w,set.mat.w*.1,1,`${at}: the mat a tenth as wide`);near(far.mat.h,set.mat.h*.1,1,`${at}: and a tenth as tall`);
   eq(far.scroll,[0,0,0,0,0,0],`${at}: zoomed out, nothing has scrolled`);sound(far,`${at}, at 10%`,{whole:false});await shot(page,`${tag}-zoom-10`);
   /* at 10% a board in the row is a few pixels: the Boards list in the drawer is how another player is looked at */
   await drawer(page,'rail',true,settle,`${at}, at 10%`);
   await tile(page,2,`${at}, at 10%`);await looked(page,2);await settle();await away(page);
   const farOther=await lay(page);eq([farOther.seat,box(farOther.mat),farOther.rear.map(box)],[2,box(far.mat),far.rear.map(box)],`${at}: at 10%, another player looked at takes the same small place, the row where it was`);
   await tile(page,2,`${at}, at 10%`);await looked(page,0);await settle();
   await drawer(page,'rail',false,settle,`${at}, at 10%`);
   await zoomTo(page,100,settle);
   await steady(page,set,`${at}, zoomed back to 100%`);
   /* another window, and the first again */
   const [w2,h2]=width===1920?[1366,768]:[1920,1080];
   await page.setViewportSize({width:w2,height:h2});await settle(500);
   const other=await lay(page);
   near(other.mat.w,set.mat.w,.6,`${at}: in a ${w2}x${h2} window the mat is as wide as the player set it`);near(other.mat.h,set.mat.h,.6,`${at}: and as tall`);
   near(other.mat.x-w2/2,set.mat.x-width/2,1,`${at}: and hangs as far from the stage's middle`);
   eq(other.scroll,[0,0,0,0,0,0],`${at}: in the other window nothing has scrolled`);sound(other,`${at}, in a ${w2}x${h2} window`,{whole:false});
   await shot(page,`${tag}-window-${w2}x${h2}`);
   await page.setViewportSize({width,height});await settle(500);
   await steady(page,set,`${at}, the first window again`);
   await reload();await away(page);
   await steady(page,set,`${at}, after a reload`);
  }

  /* ---------------------------------------------------------------- MAX */
  {
   const at=`${size}, Max`,tag=`${size}-max`;
   await maximize(page,true,settle,at);
   const was=await lay(page);
   eq([was.max,was.full,was.seat,was.handles],[true,true,0,0],`${at}: the board is in Max, the browser in full screen, your own board looked at, no handles`);
   near(was.mat.x,10,1,`${at}: the mat starts a margin from the screen's left edge`);near(was.mat.r,was.w-10,1,`${at}: and ends a margin from its right`);
   near(was.scale,1,.001,`${at}: drawn at 100%`);
   eq(was.rear.map(box),set.rear.map(box),`${at}: the row of the other three is where Standard had it, and as small`);
   sound(was,at);await reach(page,was,at);await shot(page,`${tag}-at-rest`);
   await players(page,was,settle,at,tag);
   await drawers(page,was,settle,at,tag);
   await popups(page,was,settle,send,v,at,tag);
   await maximize(page,false,settle,at);
   await steady(page,set,`${size}, Standard again after Max`);
  }

  /* ---------------------------------------------------------------- 4. RESIZING: as far as it goes */
  {
   const at=`${size}, drawn out as far as it goes`;
   await page.mouse.dblclick((await handle(page,'n')).x,(await handle(page,'n')).y);await settle(300);await away(page);
   const fit=await lay(page);
   near(fit.mat.w/fit.mat.h,16/9,.02,`${at}: a double click on an edge fits the mat again, 16:9`);
   const room=await page.evaluate(()=>{const g=document.querySelector('#cm-board .cm-stage-region').getBoundingClientRect();return {w:g.width-20};});
   const h=await handle(page,'se');ok(h.hit,`${at}: the corner handle is under the mouse`);
   await drag(page,h,6000,4000);await away(page);
   const most=await lay(page);
   near(most.mat.w,room.w*2,2,`${at}: the mat is twice its room wide`);
   near(most.mat.h,(fit.handTop-fit.mat.y)*2,90,`${at}: and about twice its room tall`);
   ok(most.mat.r>most.w && most.mat.b>most.h,`${at}: it runs past the window's right edge and its foot`);
   eq(most.scroll,[0,0,0,0,0,0],`${at}: and nothing scrolls`);
   eq(most.rear.map(box),fit.rear.map(box),`${at}: the row of the other three has not moved`);sound(most,at,{whole:false});
   await shot(page,`${size}-standard-at-its-most`);
   await look(page,1,settle,at);
   const other=await lay(page);eq([other.seat,box(other.mat)],[1,box(most.mat)],`${at}: another player looked at takes the same large place`);
   await look(page,0,settle,at);
   await zoomTo(page,10,settle);
   const tiny=await lay(page);
   ok(tiny.mat.x>=0 && tiny.mat.r<=tiny.w && tiny.mat.y>=0 && tiny.mat.b<=tiny.h,`${at}: zoomed out to 10%, the whole mat is inside the window`);
   await shot(page,`${size}-standard-at-its-most-zoom-10`);
   await zoomTo(page,100,settle);
   await steady(page,most,`${at}, zoomed back to 100%`);
  }
  eq(errors,[],`${size}: no browser errors`);
  await context.close();
 }
 /* ---------------------------------------------------------------- a board that opens on a prompt, then is answered */
 /* the HUD at its largest too: there the pop-up's words make it taller, and the old guess for a board with no pop-up was 70px off */
 for(const [width,height,hud] of [[1440,900,100],[1024,700,100],[1440,900,200]]){
  const size=`${width}x${height}${hud===100?'':`, HUD ${hud}%`}`,{page,context,errors,settle,send}=await open(asked(v,v.revision+1),{width,height,keep:{'cm-play-hud-scale':String(hud)}});
  await page.locator('#cm-board .cm-required-popup').waitFor();await settle(400);await away(page);
  const was=await lay(page);
  eq([was.seat,was.max,await page.locator('#cm-board .cm-stage-actions').count()],[0,false,0],`${size}: the board opened on a prompt to answer, with no action pop-up over the boards`);
  sound(was,`${size}, opened on a prompt`);await shot(page,`${size}-opened-on-a-prompt`);
  const next=structuredClone(v);next.revision=v.revision+2;send(next);
  await page.locator('#cm-board .cm-required-popup').waitFor({state:'detached'});await page.locator('#cm-board .cm-stage-actions').waitFor();await settle(400);await away(page);
  const now=await steady(page,was,`${size}, the prompt answered and the action pop-up back`);sound(now,`${size}, the prompt answered`);await reach(page,now,`${size}, the prompt answered`);
  const bar=await page.evaluate(()=>document.querySelector('#cm-board .cm-stage-actions').getBoundingClientRect().bottom);
  ok(now.rear.every(r=>r.y>=bar),`${size}: and the row of boards starts under the action pop-up (${now.rear[0].y} against ${bar})`);
  eq(await page.locator('#cm-board .cm-stage-actions').count(),1,`${size}: one action pop-up is drawn, the one read unseen is gone`);
  eq(errors,[],`${size}, opened on a prompt: no browser errors`);
  await context.close();
 }
}finally{await close();}
console.log(`board-focus-steady: ${checks} checks passed`);
