/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* DRAG AND DROP ON THE BOARD (ROB-689; Rob, 2026-12-24: "I should be able to drag and drop cards to cause actions. These include:
   Dragging an equip card onto another card to trigger the attachment cost, if any. Reorganizing cards in my hand. The location of
   a card on the battlefield. But not limited to these"). A real engine game behind the board, a real mouse, in Focus and 3D:
     * An Equipment dropped on a creature opens its equip with that creature picked, and Confirm sends that very equip; the drop
       sends nothing. Every creature it can go on is ringed while it is held. Attached, it is dragged from one creature to another.
     * On a card that is not a creature now (Purphoros below five red devotion) it says so and asks nothing.
     * A spell dropped on what it can target is cast at it; on a player's mat, at that player.
     * A card of the hand moves along the hand, by drag and by keyboard, and stays there through the next view and a reload.
     * A card of the battlefield stands where it is let go, through the next view and a reload; dropped beside a row's card it
       joins the row; Line up puts every card back. No card of a row is left lying under a placed one.
     * Declaring attackers, a creature dropped on an opponent attacks them and dropped on your own mat stays home; declaring
       blockers, dropped on an attacker it blocks it. Picks only.
     * In Focus the Declare attackers pop-up stands under the creatures that may attack (ROB-697), at 1280x640, 1280x720,
       1440x900 and 1920x1080: each of them is whole and on top where a mouse presses it, the pop-up ends inside the window, and it is still
       under them once an attacker is named and it has grown. In 3D, and in a window too low to hold it under them, it is in
       the middle of the window as it always was.
   GEOMETRY_REQUIRED=1 refuses a missing browser. UAT_SHOTS=<folder> keeps pictures. DRAG_PART=focus|full|touch runs one part. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {openBrowser,ROOT} from './uat/browser-runner.mjs';
import {loadCardIndex} from '../game/tools/engine-cards.mjs';
import {runScenario} from '../game/engine/cards/scenario.mjs';
import {legalActions,applyAction} from '../game/engine/rules/actions.mjs';
import {awaitingChoice} from '../game/engine/rules/turn.mjs';
import {describeDecision} from '../game/room/decision.mjs';
import {projectFor} from '../game/engine/projection.mjs';
const {browser,base,stub,close}=await openBrowser({name:'board-drag-drop',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};const ok=(c,m)=>{assert.ok(c,m);checks++;};
const creature=(manaCost,power=2,toughness=2)=>({types:['Creature'],power,toughness,manaCost});
const fixtures={'Grizzly Bears':creature('{1}{G}'),'Hill Giant':creature('{3}{R}',3,3)};
const PURPHOROS='Purphoros, God of the Forge',BRACERS="Illusionist's Bracers",BOLT='Lightning Bolt';
const game=()=>runScenario({name:'Drag and drop',pooledTaps:true,setup:[
 {seat:0,zone:'hand',cards:[BOLT,'Hill Giant','Mountain','Grizzly Bears']},
 {seat:0,zone:'battlefield',cards:[PURPHOROS,'Grizzly Bears','Hill Giant',BRACERS,'Mountain','Mountain','Mountain','Mountain']},
 {seat:1,zone:'battlefield',cards:['Hill Giant','Forest']}],steps:[{tap:'Mountain'},{tap:'Mountain'},{tap:'Mountain'}]},catalog.definition,fixtures).state;
function viewed(state,revision){
 const v=structuredClone(sample);v.revision=revision;v.seat=0;v.state=projectFor(state,0);v.status='playing';
 const actions=state.awaiting?null:legalActions(state,0);
 const choice=awaitingChoice(state) || {id:`priority:${revision}`,kind:'priority',mode:'one',min:1,max:1,options:actions.map((a,index)=>({index,label:a.label || a.kind,cardId:a.objectId,act:a.kind}))};
 v.decision=describeDecision(state,choice,actions,v.state);
 if(state.awaiting)v.decision.cancel={way:'back-out'};
 return {v,actions};
}
async function open(v,mode,{width=1440,height=900,phone=false}={}){
 const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block',...(phone?{hasTouch:true}:{})});
 await context.addInitScript(mode=>{localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');localStorage.setItem('cm-stage-rail','shut');},mode);
 const page=await context.newPage();page.setDefaultTimeout(60000);if(stub)await stub(page);
 const errors=[],sent=[];let socket,now=v;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const table={tableId:'drag01',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===0?'human':'ai',you:p.playerId===0,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 await page.routeWebSocket(/\/api\/tables\/drag01\/connect$/,s=>{socket=s;s.onMessage(m=>{const f=JSON.parse(m);sent.push(f);if(f.type==='check')s.send(JSON.stringify({type:'checked',choiceId:f.choiceId,ok:true,open:true,reasons:[],byAttacker:[]}));});s.send(JSON.stringify({type:'view',view:now}));});
 const settle=async(ms=250)=>{await page.waitForTimeout(ms);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
 const ready=async()=>{await page.locator('#cm-board .cm-mat.is-you [data-arrange-card]').first().waitFor();if(mode==='full' && !phone)await page.locator('[data-engine=babylon][data-renderer=webgl]').waitFor();await settle(500);};
 await page.goto(`${base}/index.html#table?id=drag01`);await ready();
 /* The Actions drawer lies over the left of the mat, where the rows begin: a player who drags there tucks it away. */
 const tuck=async()=>{if(!phone && await page.locator('#cm-actions-drawer.is-open').count()){await page.locator('.cm-stage-handle[data-action=board-stage-rail]').click();await settle();}};await tuck();
 return {page,context,errors,sent,settle,feed:async next=>{now=next;socket.send(JSON.stringify({type:'view',view:next}));await settle();},reload:async()=>{await page.reload();await ready();await tuck();}};
}
const shot=async(page,name)=>{if(process.env.UAT_SHOTS){mkdirSync(process.env.UAT_SHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.UAT_SHOTS,name+'.png')});}};
const acts=sent=>sent.filter(s=>s.type==='act');
const nextAct=async(sent,n)=>{for(let i=0;i<100 && acts(sent).length<n;i++)await new Promise(r=>setTimeout(r,20));return acts(sent)[n-1];};
const FIELD=id=>`#cm-board .cm-mat .cm-bcard[data-card="${id}"]`,HAND=id=>`#cm-board .cm-stage-fan .cm-bcard[data-card="${id}"]`;
/* A point where the card is really on top, nearest to the share asked for: a real mouse can press nothing else. */
const pointOn=async(page,sel,[wx,wy]=[.5,.5])=>{
 const at=await page.evaluate(([sel,wx,wy])=>{const el=document.querySelector(sel);if(!el)return null;const r=el.getBoundingClientRect(),all=[];
  for(let x=.06;x<.96;x+=.06)for(let y=.06;y<.96;y+=.06)all.push([x,y]);
  all.sort((a,b)=>Math.hypot(a[0]-wx,a[1]-wy)-Math.hypot(b[0]-wx,b[1]-wy));
  for(const [x,y] of all){const px=r.x+r.width*x,py=r.y+r.height*y;if(el.contains(document.elementFromPoint(px,py)))return {x:px,y:py};}return null;},[sel,wx,wy]);
 assert.ok(at,`a point on ${sel}`);return at;
};
const ghost=page=>page.evaluate(()=>{const g=document.querySelector('.cm-hand-ghost');return g?{landing:g.dataset.landing,refused:g.classList.contains('is-refused'),tag:g.querySelector('.cm-hand-ghost-tag').textContent}:null;});
const hold=async(page,from,to)=>{await page.mouse.move(from.x,from.y);await page.mouse.down();await page.mouse.move(from.x+9,from.y-7,{steps:3});await page.mouse.move(to.x,to.y,{steps:12});await page.waitForTimeout(60);return ghost(page);};
const drop=async page=>{await page.mouse.up();await page.waitForTimeout(250);};
/* Bare battlefield of your own, at a share of it, nothing on top; nearest to the share asked for. */
const bare=(page,[wx,wy])=>page.evaluate(([wx,wy])=>{const f=document.querySelector('#cm-board .cm-mat.is-you .cm-board-field'),r=f.getBoundingClientRect(),cards=[...document.querySelectorAll('#cm-board .cm-mat.is-you .cm-board-field [data-arrange-card]')].map(c=>c.getBoundingClientRect()),all=[];
 for(let x=.04;x<.97;x+=.03)for(let y=.06;y<.95;y+=.05)all.push([x,y]);all.sort((a,b)=>Math.hypot(a[0]-wx,a[1]-wy)-Math.hypot(b[0]-wx,b[1]-wy));
 for(const [x,y] of all){const px=r.x+r.width*x,py=r.y+r.height*y,hit=document.elementFromPoint(px,py);if(hit && hit.closest('.cm-board-field')===f && !hit.closest('.cm-bcard,button') && cards.every(c=>px<c.left-c.width*.7||px>c.right+c.width*.7||py<c.top-c.height*.2||py>c.bottom+c.height*.2))return {x:px,y:py};}return null;},[wx,wy]);
const middle=(page,sel)=>page.evaluate(sel=>{const r=document.querySelector(sel)?.getBoundingClientRect();return r?{x:r.x+r.width/2,y:r.y+r.height/2,w:r.width}:null;},sel);
const handOrder=page=>page.locator('#cm-board .cm-stage-fan .cm-bcard[data-card]').evaluateAll(els=>els.map(e=>Number(e.dataset.card)));
const sectionOf=(page,id)=>page.evaluate(sel=>document.querySelector(sel)?.closest('[data-card-section]')?.dataset.cardSection.split(':')[1] || null,FIELD(id));
const asked=page=>page.locator('.cm-required-popup, #cm-card-menu').count();
/* The Declare attackers pop-up against your creatures that may attack: where it starts and ends, the lowest of them, and whether each is on top at its middle. */
const asks=(page,ids)=>page.evaluate(ids=>{const slot=document.querySelector('.cm-required-popup'),p=slot.getBoundingClientRect(),cards=ids.map(id=>document.querySelector(`#cm-board .cm-mat.is-you .cm-bcard[data-card="${id}"]`)),boxes=cards.map(c=>c.getBoundingClientRect());
 return {under:slot.hasAttribute('data-under'),top:Math.round(p.top),bottom:Math.round(p.bottom),mid:p.top+p.height/2,low:Math.round(Math.max(...boxes.map(b=>b.bottom))),win:innerHeight,onTop:cards.map((c,i)=>c.contains(document.elementFromPoint(boxes[i].x+boxes[i].width/2,boxes[i].y+boxes[i].height/2)))};},ids);
const part=name=>!process.env.DRAG_PART || process.env.DRAG_PART===name;
try{
 for(const mode of ['focus','full'].filter(part)){
  const state=game(),ids=(name,zone,seat=0)=>Object.values(state.objects).filter(o=>o.card===name && o.zone===zone && o.controller===seat).map(o=>o.id);
  const [god]=ids(PURPHOROS,'battlefield'),[bear]=ids('Grizzly Bears','battlefield'),[giant]=ids('Hill Giant','battlefield'),[bracers]=ids(BRACERS,'battlefield'),[bolt]=ids(BOLT,'hand'),[theirs]=ids('Hill Giant','battlefield',1);
  let rev=1,{v,actions}=viewed(state,rev);
  const {page,context,errors,sent,settle,feed,reload}=await open(v,mode),w=`${mode}: `;

  /* ---- an Equipment onto a creature ---- */
  let g=await hold(page,await pointOn(page,FIELD(bracers)),await pointOn(page,FIELD(bear)));
  eq([g.landing,g.refused],['target',false],w+'an Equipment held over a creature aims at it');
  ok(/^Equip → Grizzly Bears$/.test(g.tag),w+`and says so (${g.tag})`);
  eq((await page.locator('#cm-board .cm-mat .is-drop-target').evaluateAll(els=>els.map(e=>Number(e.dataset.card)))).sort((a,b)=>a-b),[bear,giant].sort((a,b)=>a-b),w+'both creatures it can go on are ringed, and nothing else');
  await shot(page,`drag-equip-${mode}`);
  await drop(page);
  eq(acts(sent).length,0,w+'the drop sends nothing');
  eq(await page.locator('[data-flow-status="confirm"]').count(),1,w+'the equip waits on Confirm alone: the creature is already picked');
  ok(/Grizzly Bears/.test(await page.locator('.cm-choice-review').innerText()),w+'and the pop-up names it');
  await page.locator('[data-action=board-flow-back]').click();await settle(100);
  ok(await page.locator('[data-action=board-flow-choice]').count()>=2,w+'Back offers every creature again');
  await page.keyboard.press('Escape');await settle();
  await hold(page,await pointOn(page,FIELD(bracers)),await pointOn(page,FIELD(bear)));await drop(page);
  await page.locator('[data-action=board-flow-confirm]').click();
  const equip=actions[(await nextAct(sent,1)).indices[0]];
  eq([equip.kind,equip.objectId,equip.targets[0].id],['activate',bracers,bear],w+'Confirm sends that equip at that creature');

  /* ---- onto a card that is not a creature now ---- */
  rev+=1;({v,actions}=viewed(state,rev));await feed(v);
  g=await hold(page,await pointOn(page,FIELD(bracers)),await pointOn(page,FIELD(god)));
  eq([g.landing,g.refused],['refused',true],w+'Purphoros below five devotion refuses it');
  ok(/not a creature now/.test(g.tag),w+`and says why (${g.tag})`);
  await shot(page,`drag-equip-refused-${mode}`);
  await drop(page);
  eq([acts(sent).length,await asked(page)],[1,0],w+'letting go there sends and asks nothing');

  /* ---- attached, from one creature to the other ---- */
  state.objects[bracers].attachedTo=bear;state.objects[bear].attachments=[bracers];
  rev+=1;({v,actions}=viewed(state,rev));await feed(v);
  g=await hold(page,await pointOn(page,FIELD(bracers),[.7,.05]),await pointOn(page,FIELD(giant)));
  ok(/^Equip → Hill Giant$/.test(g.tag),w+`attached, it is dragged to the other creature (${g.tag})`);
  await drop(page);await page.locator('[data-action=board-flow-confirm]').click();
  const moved=actions[(await nextAct(sent,2)).indices[0]];eq([moved.objectId,moved.targets[0].id],[bracers,giant],w+'and moves there');
  state.objects[bracers].attachedTo=null;state.objects[bear].attachments=[];
  rev+=1;({v,actions}=viewed(state,rev));await feed(v);

  /* ---- a spell onto what it can target, and onto a player ---- */
  g=await hold(page,await pointOn(page,HAND(bolt)),await pointOn(page,FIELD(theirs)));
  eq([g.landing,g.tag],['target','Cast → Hill Giant'],w+'Lightning Bolt held over their creature is cast at it');
  await drop(page);eq(acts(sent).length,2,w+'nothing sent by the drop');
  let guard=0;while(await page.locator('[data-action=board-flow-choice]').count() && ++guard<8)await page.locator('[data-action=board-flow-choice]').first().click();
  await page.locator('[data-action=board-flow-confirm]').click();
  const cast=actions[(await nextAct(sent,3)).indices[0]];eq([cast.kind,cast.objectId,cast.targets[0].id],['cast',bolt,theirs],w+'Confirm casts it at that creature');
  rev+=1;({v,actions}=viewed(state,rev));await feed(v);
  const their=await page.evaluate(()=>{for(const m of document.querySelectorAll('#cm-board .cm-mat[data-seat="1"]')){const r=m.getBoundingClientRect();for(let x=.1;x<.95;x+=.05)for(let y=.1;y<.95;y+=.05){const px=r.x+r.width*x,py=r.y+r.height*y,h=document.elementFromPoint(px,py);if(h && m.contains(h) && !h.closest('.cm-bcard,button'))return {x:px,y:py};}}return null;});
  ok(their,w+'a point on their mat');
  g=await hold(page,await pointOn(page,HAND(bolt)),their);
  eq(g.tag,`Cast → ${v.state.players[1].name}`,w+'over their mat it is cast at the player');
  await drop(page);guard=0;while(await page.locator('[data-action=board-flow-choice]').count() && ++guard<8)await page.locator('[data-action=board-flow-choice]').first().click();
  await page.locator('[data-action=board-flow-confirm]').click();
  const face=actions[(await nextAct(sent,4)).indices[0]];eq([face.kind,face.targets[0].kind,face.targets[0].id],['cast','player',1],w+'and Confirm sends that');
  rev+=1;({v,actions}=viewed(state,rev));await feed(v);

  /* ---- the hand's order ---- */
  const before=await handOrder(page);eq(before.length,4,w+'four cards in hand');
  const last=await middle(page,HAND(before[3]));
  g=await hold(page,await pointOn(page,HAND(before[0])),{x:last.x+last.w*.3,y:last.y});
  eq(g.landing,'hand',w+'a card held over the hand is placed in it');
  await shot(page,`drag-hand-${mode}`);
  await drop(page);
  const after=[before[1],before[2],before[3],before[0]];
  eq(await handOrder(page),after,w+'the first card is now the last');
  eq([acts(sent).length,await asked(page)],[4,0],w+'and nothing is sent or asked');
  rev+=1;({v,actions}=viewed(state,rev));await feed(v);eq(await handOrder(page),after,w+'through the next view');
  await reload();eq(await handOrder(page),after,w+'and a reload');
  await page.locator(HAND(before[0])).focus();await page.keyboard.press('Shift+Alt+ArrowLeft');await settle(100);
  eq(await handOrder(page),[before[1],before[2],before[0],before[3]],w+'Shift + Alt + Left moves it one place');
  eq(await page.evaluate(()=>Number(document.activeElement?.dataset?.card)),before[0],w+'and keeps the focus on it');

  /* ---- where a card stands ---- */
  const spot=await bare(page,[.8,.7]);ok(spot,w+'bare battlefield to drop on');
  g=await hold(page,await pointOn(page,FIELD(giant)),spot);
  eq(g.landing,'spot',w+'a creature held over bare battlefield stands there');
  eq(await page.locator('.cm-spot-here').count(),1,w+'and its place is drawn');
  const drawn=await middle(page,'.cm-spot-here');await shot(page,`drag-place-${mode}`);
  await drop(page);
  eq(await sectionOf(page,giant),'placed',w+'let go, it stands on its own');
  const stood=await middle(page,FIELD(giant));
  ok(Math.hypot(stood.x-drawn.x,stood.y-drawn.y)<=6,w+`where it was drawn (${JSON.stringify([drawn,stood])})`);
  ok(Math.hypot(stood.x-spot.x,stood.y-spot.y)<=stood.w*.6,w+`under the pointer (${JSON.stringify([spot,stood])})`);
  await shot(page,`placed-${mode}`);
  rev+=1;({v,actions}=viewed(state,rev));await feed(v);await reload();
  const again=await middle(page,FIELD(giant));ok(Math.hypot(again.x-stood.x,again.y-stood.y)<=3,w+'through the next view and a reload');
  g=await hold(page,await pointOn(page,FIELD(bracers)),await pointOn(page,FIELD(giant)));
  ok(/^Equip → Hill Giant$/.test(g.tag),w+`a placed creature can be equipped (${JSON.stringify(g)})`);await page.keyboard.press('Escape');await page.mouse.up();await settle(100);
  /* over the first card of the row: the row steps past it */
  await hold(page,await pointOn(page,FIELD(giant)),await pointOn(page,FIELD(bear),[.95,.9]));await page.keyboard.press('Escape');await page.mouse.up();
  const first=await middle(page,FIELD(bear));
  await page.locator(FIELD(giant)).focus();
  for(let i=0;i<40;i++){const at=await middle(page,FIELD(giant)),dx=first.x-at.x,dy=first.y-at.y;if(Math.abs(dx)<first.w*.35 && Math.abs(dy)<first.w*.35)break;await page.keyboard.press(`Shift+Alt+${Math.abs(dx)>Math.abs(dy)?(dx<0?'ArrowLeft':'ArrowRight'):(dy<0?'ArrowUp':'ArrowDown')}`);}
  await settle();
  const pair=await page.evaluate(([a,b])=>{const [p,q]=[a,b].map(s=>document.querySelector(s).getBoundingClientRect()),w=Math.max(0,Math.min(p.right,q.right)-Math.max(p.left,q.left)),h=Math.max(0,Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top));return w*h/(q.width*q.height);},[FIELD(giant),FIELD(bear)]);
  ok(pair<.45,w+`the keyboard moves a placed card over the row's first, and the row steps past it (${pair.toFixed(2)} covered)`);
  /* beside a card of the row: it joins it */
  const beside=await pointOn(page,FIELD(bear),[.94,.5]);
  g=await hold(page,await pointOn(page,FIELD(giant)),beside);eq(g.landing,'row',w+'at a row card\'s side it joins the row');
  await drop(page);eq(await sectionOf(page,giant),await sectionOf(page,bear),w+'and stands in it');
  /* Line up */
  await hold(page,await pointOn(page,FIELD(bear)),await bare(page,[.8,.7]));await drop(page);eq(await sectionOf(page,bear),'placed',w+'another one placed');
  const up=page.locator('[data-action=board-line-up]');ok(/^Line up/.test(await up.getAttribute('aria-label')),w+'one control lines them up');
  await up.click();await settle(100);
  eq([await sectionOf(page,bear),await page.locator('.cm-board-placed').count()],['creatures',0],w+'and every card is back in its row');
  eq(acts(sent).length,4,w+'none of it sends anything');

  /* ---- a press is still a press ---- */
  const press=await pointOn(page,FIELD(bracers));await page.mouse.click(press.x,press.y);await settle(100);
  ok(await page.locator('#cm-card-menu').count(),w+'a press on a card still opens its menu');await page.keyboard.press('Escape');await settle(100);

  /* ---- attackers ---- */
  const fight=structuredClone(v);rev+=1;fight.revision=rev;fight.state.phase='COMBAT_DECLARE_ATTACKERS';
  fight.decision={id:`declare-attackers:${rev}`,kind:'attackers',mode:'many',title:'Declare attackers',min:0,max:2,options:[bear,giant].map((cardId,index)=>({index,label:'Attack',cardId,defenderId:1}))};
  await feed(fight);
  let ask=await asks(page,[bear,giant]);
  if(mode==='focus'){
   ok(ask.under && ask.top>=ask.low,w+`the Declare attackers pop-up starts under the creatures that may attack (${ask.top} under ${ask.low})`);
   eq(ask.onTop,[true,true],w+'so each of them is on top at its middle, where a mouse presses it');
   ok(ask.bottom<=ask.win-8,w+`and the pop-up ends inside the window (${ask.bottom} of ${ask.win})`);
  }else{
   eq(ask.under,false,w+'the Declare attackers pop-up is not moved for the board in 3D');
   ok(Math.abs(ask.mid-ask.win/2)<=1,w+`it is in the middle of the window (${ask.mid} of ${ask.win})`);
  }
  const target=await page.evaluate(()=>{for(const m of document.querySelectorAll('#cm-board .cm-mat[data-seat="1"]')){const r=m.getBoundingClientRect();for(let x=.05;x<.98;x+=.03)for(let y=.05;y<.98;y+=.04){const px=r.x+r.width*x,py=r.y+r.height*y,h=document.elementFromPoint(px,py);if(h && m.contains(h) && !h.closest('.cm-bcard'))return {x:px,y:py};}}return null;})
   || await middle(page,'[data-action=board-attack-target][data-target="1:"]');
  g=await hold(page,await pointOn(page,FIELD(bear)),target);eq([g.landing,g.tag],['attack',`⚔ ${v.state.players[1].name}`],w+'a creature held over an opponent attacks them');
  await drop(page);eq(await page.locator(`[data-action=board-attack-back][data-card="${bear}"]`).count()>0,true,w+'let go, it is sent there');
  if(mode==='focus'){const named=await asks(page,[bear,giant]);ok(named.bottom>ask.bottom && named.top>=named.low && named.bottom<=named.win-8,w+`an attacker named, the pop-up has grown and is still under the creatures, inside the window (${named.top} to ${named.bottom}, the lowest creature ${named.low})`);eq(named.onTop,[true,true],w+'and each creature is still on top at its middle');}
  const home=await bare(page,[.8,.8]);g=await hold(page,await pointOn(page,FIELD(bear)),home);eq(g.landing,'home',w+'held over your own mat it stays home');
  await drop(page);eq(await page.locator(`[data-action=board-attack-back][data-card="${bear}"]`).count(),0,w+'and is taken back');
  eq(acts(sent).length,4,w+'picks only: nothing is sent before Confirm');

  /* ---- blockers: in 3D, where the mats stay in reach. Focus asks for blocks in a panel over the mats, with the attackers and the creatures side by side. ---- */
  if(mode==='full'){
  const block=structuredClone(v);rev+=1;block.revision=rev;block.state.phase='COMBAT_DECLARE_BLOCKERS';
  block.state.combat={attacks:[{attacker:theirs,defender:0,blockers:[],blocked:false}]};
  block.decision={id:`declare-blockers:${rev}`,kind:'blockers',mode:'many',title:'Declare blockers',min:0,max:2,exclusiveBy:'cardId',options:[bear,giant].map((cardId,index)=>({index,label:'Block',cardId,attackerId:theirs})),legalBlocks:[bear,giant].map(blocker=>({blocker,attackers:[theirs]}))};
  await feed(block);
  const attackerAt=await page.evaluate(id=>{for(const el of document.querySelectorAll(`#cm-board .cm-bcard[data-card="${id}"]`)){const r=el.getBoundingClientRect();for(let x=.1;x<.95;x+=.1)for(let y=.1;y<.95;y+=.1){const px=r.x+r.width*x,py=r.y+r.height*y;if(el.contains(document.elementFromPoint(px,py)))return {x:px,y:py};}}return null;},theirs);
  ok(attackerAt,w+'the attacker is there to drop on');
  g=await hold(page,await pointOn(page,FIELD(bear)),attackerAt);eq(g.landing,'block',w+'a creature held over an attacker blocks it');
  await drop(page);
  for(let i=0;i<50 && !sent.some(s=>s.type==='check' && s.indices.length);i++)await page.waitForTimeout(20);
  eq(sent.filter(s=>s.type==='check').at(-1)?.indices,[0],w+'let go, the block is drafted and checked');
  eq(acts(sent).length,4,w+'and not sent');
  }
  eq(errors,[],w+'no page errors');
  await context.close();
 }

 /* ---- the Declare attackers pop-up and your creatures in Focus, at the other window sizes (ROB-697) ---- */
 if(part('focus'))for(const [width,height,fits] of [[1280,720,true],[1920,1080,true],[1280,640,true],[1280,540,false]]){   /* at 1280x640 the window, not the list, ends the pop-up */
  const state=game(),ids=name=>Object.values(state.objects).filter(o=>o.card===name && o.zone==='battlefield' && o.controller===0).map(o=>o.id);
  const [bear]=ids('Grizzly Bears'),[giant]=ids('Hill Giant'),{v}=viewed(state,1);
  const {page,context,errors,sent,feed}=await open(v,'focus',{width,height}),w=`focus ${width}x${height}: `;
  const fight=structuredClone(v);fight.revision=2;fight.state.phase='COMBAT_DECLARE_ATTACKERS';
  fight.decision={id:'declare-attackers:2',kind:'attackers',mode:'many',title:'Declare attackers',min:0,max:2,options:[bear,giant].map((cardId,index)=>({index,label:'Attack',cardId,defenderId:1}))};
  await feed(fight);
  let ask=await asks(page,[bear,giant]);
  if(fits){
   ok(ask.top>=ask.low,w+`the Declare attackers pop-up starts under the creatures that may attack (${ask.top} under ${ask.low})`);
   eq(ask.onTop,[true,true],w+'each of them is on top at its middle');
   ok(ask.bottom<=ask.win-8,w+`the pop-up ends inside the window (${ask.bottom} of ${ask.win})`);
   const target=await page.evaluate(()=>{for(const m of document.querySelectorAll('#cm-board .cm-mat[data-seat="1"]')){const r=m.getBoundingClientRect();for(let x=.05;x<.98;x+=.03)for(let y=.05;y<.98;y+=.04){const px=r.x+r.width*x,py=r.y+r.height*y,h=document.elementFromPoint(px,py);if(h && m.contains(h) && !h.closest('.cm-bcard'))return {x:px,y:py};}}return null;})
    || await middle(page,'[data-action=board-attack-target][data-target="1:"]');
   const g=await hold(page,await pointOn(page,FIELD(bear)),target);eq(g.landing,'attack',w+'a creature is held from the board and over an opponent attacks them');
   await drop(page);eq(await page.locator(`[data-action=board-attack-back][data-card="${bear}"]`).count()>0,true,w+'let go, it is sent there');
   ask=await asks(page,[bear,giant]);
   ok(ask.top>=ask.low && ask.bottom<=ask.win-8,w+`an attacker named, the pop-up is still under the creatures and inside the window (${ask.top} to ${ask.bottom}, the lowest creature ${ask.low})`);
   eq(ask.onTop,[true,true],w+'and each creature is still on top at its middle');
  }else{
   ok(ask.win-12-(ask.low+8)<260,w+`a window too low to hold the pop-up under the creatures (${ask.win-12-(ask.low+8)}px under them)`);
   eq(ask.under,false,w+'leaves it where it was');
   ok(Math.abs(ask.mid-ask.win/2)<=1,w+`in the middle of the window (${ask.mid} of ${ask.win})`);
  }
  eq(acts(sent).length,0,w+'nothing is sent');
  eq(errors,[],w+'no page errors');
  await context.close();
 }

 /* ---- a finger: held, it lifts and places; held still, it reads the card ---- */
 if(part('touch')){
  const state=game(),{v}=viewed(state,1),{page,context,errors,settle}=await open(v,'focus');
  const giant=Object.values(state.objects).find(o=>o.card==='Hill Giant' && o.zone==='battlefield' && o.controller===0).id;
  const cdp=await context.newCDPSession(page),touch=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{x:p.x,y:p.y,id:1}]:[]});
  const from=await pointOn(page,FIELD(giant)),to=await bare(page,[.8,.7]);
  await touch('touchStart',from);await page.waitForTimeout(420);eq(await page.locator('.cm-hand-ghost').count(),1,'a finger held on a battlefield card lifts it');
  await touch('touchMove',{x:(from.x+to.x)/2,y:(from.y+to.y)/2});await touch('touchMove',to);await page.waitForTimeout(700);
  eq(await page.locator('#cm-card-inspector').count(),0,'a finger that is dragging reads no card');
  await touch('touchEnd');await settle();eq(await sectionOf(page,giant),'placed','and let go it stands there');
  const still=await pointOn(page,FIELD(giant));await touch('touchStart',still);await page.locator('#cm-card-inspector').waitFor({timeout:3000});await touch('touchEnd');
  ok(true,'held still, it opens the card to read');eq(await page.locator('.cm-hand-ghost').count(),0,'and nothing stays lifted');
  eq(errors,[],'touch: no page errors');await context.close();
 }
 console.log(`board-drag-drop: ${checks} checks passed -- in Focus and 3D an Equipment is dropped on a creature (and moved between two), a spell on its target or a player, a hand card along the hand, a battlefield card where you want it, attackers on a player and, in 3D, blockers on an attacker; each opens or drafts what it says, and no drop sends anything.`);
}finally{await close();}
