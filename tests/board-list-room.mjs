/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* THE GRAVEYARD'S LIST AND WHAT STANDS BY IT (ROB-771, found on staging, December 29, 2026): the list never lies over the question the game is
   waiting on, on a phone either, whichever of the two came first, and both can be read and pressed; the list's button stays over a top card
   that is pointed at; a double click on the pile opens the list while a question is up; and the list is clear of the action bar, which drops
   in as it opens. A real engine game behind the real board, every press a real pointer event after a hit test.

   UAT_SHOTS=<dir> writes the pictures; ROOM_PART=1 to 4 runs one part of four (they share nothing). */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {openBrowser,ROOT} from './uat/browser-runner.mjs';
import {loadCardIndex} from '../game/tools/engine-cards.mjs';
import {runScenario} from '../game/engine/cards/scenario.mjs';
import {legalActions,applyAction,manaSources} from '../game/engine/rules/actions.mjs';
import {explainGraveyard} from '../game/engine/rules/from-graveyard.mjs';
import {awaitingChoice,resolveAwaiting,cancelAwaiting,cancelWay} from '../game/engine/rules/turn.mjs';
import {describeDecision} from '../game/room/decision.mjs';
import {offerDetails} from '../game/room/room.mjs';
import {projectFor} from '../game/engine/projection.mjs';
import {passPriority} from '../game/engine/rules/priority.mjs';
const {browser,base,stub,close}=await openBrowser({name:'board-list-room',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};const ok=(c,m)=>{assert.ok(c,m);checks++;};
/* What a new match turns on (game/room/table.mjs), so untapped lands pay for a cast from the graveyard. */
const NEW_MATCH={pooledTaps:true,xTaps:true,abilityTaps:true,abilityManaTaps:true,permittedTaps:true,flashbackTaps:true,escapeTaps:true,pricedTaps:true,hybridTaps:true,phyrexianTaps:true,alternativeTaps:true,convokeTaps:true};
const RW=['Mountain','Mountain','Mountain','Plains','Plains','Plains'],PILE=['Squee, the Immortal','Faithless Looting',"Sevinne's Reclamation",'Salvation Colossus','Selfless Spirit'];
const game=({lands=RW,grave=PILE,theirs=['Lightning Bolt','Forest'],hand=[],steps=[],more={}}={})=>runScenario({name:'Graveyard list',...NEW_MATCH,...more,setup:[
 {seat:0,zone:'battlefield',cards:lands},{seat:0,zone:'graveyard',cards:grave},{seat:0,zone:'hand',cards:hand},{seat:1,zone:'battlefield',cards:['Forest']},{seat:1,zone:'graveyard',cards:theirs}],steps},catalog.definition,{}).state;
/* The room's view of this state for seat 0: its offers in the room's words, why a graveyard card can't be used, or the question asked. */
function viewed(state,revision){
 const v=structuredClone(sample);v.revision=revision;v.seat=0;v.state=projectFor(state,0);v.status='playing';v.manaSources=manaSources(state,0);
 const mine=!state.awaiting && state.priorityPlayer===0,actions=mine?legalActions(state,0):null,details=actions?offerDetails(state,0,actions):[];
 if(actions)explainGraveyard(state,v.state,0,actions);
 const choice=awaitingChoice(state) || (mine?{id:`priority:${revision}`,title:'Your priority',kind:'priority',mode:'one',min:1,max:1,options:actions.map((a,index)=>({index,label:a.label || a.kind,cardId:a.objectId,act:a.kind,...(details[index]?{detail:details[index]}:{})}))}:null);
 v.decision=describeDecision(state,choice,actions,v.state);
 if(v.decision){const how=cancelWay(state);if(how)v.decision.cancel=how.way?{way:how.way,...(how.ends?{ends:how.ends}:{})}:{way:null,why:how.why};}
 return {v,actions};
}
async function sit(state,{mode='focus',width=1440,height=900,motion='reduce',touch=width<500 || height<500}={}){
 const context=await browser.newContext({viewport:{width,height},...(touch?{isMobile:true,hasTouch:true}:{}),reducedMotion:motion,serviceWorkers:'block'});
 await context.addInitScript(mode=>{localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');},mode);
 const page=await context.newPage();page.setDefaultTimeout(45000);if(stub && process.env.UAT_ART!=='live')await stub(page);
 const errors=[],sent=[];let revision=1,now=viewed(state,revision),failed=null,wire=null;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const v=now.v,table={tableId:'listroom1',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===0?'human':'ai',you:p.playerId===0,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 const show=()=>{now=viewed(state,++revision);wire.send(JSON.stringify({type:'view',view:now.v}));};
 await page.routeWebSocket(/\/api\/tables\/listroom1\/connect$/,s=>{wire=s;
  s.onMessage(m=>{const said=JSON.parse(m);if(!['act','cancel'].includes(said.type))return;sent.push(said);
   try{if(said.type==='cancel')cancelAwaiting(state);else if(state.awaiting)resolveAwaiting(state,said.indices);else applyAction(state,0,now.actions[said.indices[0]]);}catch(error){failed=error;return;}
   show();});
  s.send(JSON.stringify({type:'view',view:now.v}));});
 await page.goto(`${base}/index.html#table?id=listroom1`);await page.locator('#cm-board').waitFor();await page.waitForTimeout(400);
 /* Where a pointer finds it: a hit test first, since Playwright's own click scrolls a clipped control into reach. */
 const spot=async at=>{const el=(typeof at==='string'?page.locator(at):at).first();await el.waitFor();await el.evaluate(n=>{const list=n.closest('.cm-board-options'),mid=x=>{const r=x.getBoundingClientRect();return r.top+r.height/2;};if(list)list.scrollTop+=mid(n)-mid(list);else n.scrollIntoView({block:'nearest'});});
  return el.evaluate(n=>{const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,on=document.elementFromPoint(x,y);return {x,y,hit:n===on || n.contains(on),what:n.getAttribute('aria-label') || n.innerText};});};
 const press=async(at,{twice=false}={})=>{const p=await spot(at);ok(p.hit,`${mode} ${width}: "${p.what}" is on top where it is pressed`);
  if(touch)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y,twice?{clickCount:2,delay:20}:{});
  await page.waitForTimeout(150);if(failed)throw failed;};
 return {page,context,errors,sent,press,spot,show};
}
const shot=async(page,name)=>{if(process.env.UAT_SHOTS){mkdirSync(process.env.UAT_SHOTS,{recursive:true});await page.waitForTimeout(500);await page.screenshot({path:path.join(process.env.UAT_SHOTS,name+'.png')});}};
const LIST='#cm-pile-list',pileOf=seat=>`.cm-mat[data-seat="${seat}"] .cm-board-pile[data-zone=graveyard]`,topOf=seat=>`${pileOf(seat)} .cm-bcard[data-card]`,OPEN=`${pileOf(0)} .cm-pile-open`;
const isOpen=t=>t.page.locator(LIST).count();
const ASK='#cm-board .cm-required-popup';
/* Two boxes that share any ground, or null: neither lies over the other, and both are whole inside the window. */
const apart=(t,a,b)=>t.page.evaluate(([a,b])=>{const [x,y]=[a,b].map(s=>document.querySelector(s)?.getBoundingClientRect()),out=[];if(!x || !y)return ['one of them is not there'];
 if(Math.min(x.right,y.right)-Math.max(x.left,y.left)>0 && Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>0)out.push('one lies over the other');
 for(const [n,r] of [[a,x],[b,y]])if(r.left<0 || r.top<0 || r.right>innerWidth || r.bottom>innerHeight)out.push(`${n} leaves the window: ${[r.left,r.top,r.right,r.bottom].map(Math.round)}`);
 return out;},[a,b]);
const where=(t,sel)=>t.page.locator(sel).first().evaluate(n=>{const r=n.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(Math.round);});
const HAND=['Faithless Looting','Forest','Island','Swamp','Plains','Selfless Spirit','Lightning Bolt'];
const looting=(grave=PILE)=>game({lands:['Mountain','Mountain','Mountain'],hand:HAND,grave});
/* Faithless Looting resolves: "Discard 2 cards", as the tester had it. */
const discard=state=>{applyAction(state,0,legalActions(state,0).find(a=>a.kind==='cast' && /Faithless Looting/.test(a.label)));for(let n=0;n<8 && !state.awaiting;n++)passPriority(state,null);return state;};
const forty=[...Array(39).fill(0).map((_,i)=>['Forest','Selfless Spirit','Island','Swamp'][i%4]),'Squee, the Immortal'];

/* Both orders, one card and forty, at one size: the list and the question apart, both to be read, and the question answered beside it. */
async function together(mode,width,height){
 /* The two orders side by side: each has its own game and its own window. */
 await Promise.all(['the list','the question'].map(async first=>{for(const n of [1,40]){
  const at=`${mode} ${width}x${height}, ${n}, ${first} first`,state=looting(n===1?['Squee, the Immortal']:forty);if(first==='the question')discard(state);
  const t=await sit(state,{mode,width,height}),{page,press}=t;let alone=null;
  if(first==='the list'){await press(topOf(0),{twice:true});discard(state);t.show();await page.locator(ASK).waitFor();}
  /* The question covers the pile on a phone: opened by its control from the keyboard, as one with a keyboard can. */
  else{await page.locator(ASK).waitFor();alone=await where(t,ASK);await page.locator(OPEN).focus();await page.keyboard.press('Enter');}
  await page.waitForTimeout(400);eq(await isOpen(t),1,`${at}: the list is open`);
  eq(await apart(t,LIST,ASK),[],`${at}: neither lies over the other`);await shot(page,`room-${mode}-${width}-${n}-${first.replace(' ','-')}`);
  if(width<500)eq(await apart(t,ASK,'#cm-board .cm-stage-handle.cm-stage-right'),[],`${at}: the Stack tab is not over the question`);
  const [,ut,,ub]=await where(t,`${LIST}>ul`);ok(ub-ut>=68,`${at}: a whole card of the list is in sight`);
  ok((await t.spot(`${LIST} .cm-pile-row:last-child .cm-pile-card`)).hit,`${at}: the list scrolls to its last card`);
  for(const b of await page.locator(`${ASK} button:visible:not([disabled])`).all())ok((await t.spot(b)).hit,`${at}: ${await b.innerText()} is within reach`);
  eq(await apart(t,LIST,ASK),[],`${at}: and still apart`);
  if(alone){await press(`${LIST} [data-action=board-pile-close]`);await page.waitForTimeout(150);eq(await where(t,ASK),alone,`${at}: the list closed, the question is back where it was`);}
  else{for(const name of ['Island','Swamp'])await press(page.locator(`${ASK} button`,{hasText:name}));eq(await isOpen(t),1,`${at}: answering leaves the list open`);
   await press(page.locator(`${ASK} button`,{hasText:'Confirm'}));eq(state.zones.graveyard[0].map(id=>state.objects[id].card).filter(c=>['Island','Swamp'].includes(c)).length>=2,true,`${at}: the two are discarded`);}
  eq(t.errors,[],`${at}: no page errors`);await t.context.close();}}));
}
const PARTS=[
 async()=>{for(const mode of ['focus','full'])await together(mode,390,844);await together('focus',360,640);},
 async()=>{for(const mode of ['focus','full'])await together(mode,844,390);await together('focus',700,900);},
 async()=>{                                                          /* down from a card that can be cast onto the list's button */
  for(const [mode,width,height] of [['focus',1440,900],['focus',1920,1080],['full',1440,900]]){
   const at=`${mode} ${width}`,t=await sit(game({grave:['Faithless Looting','Squee, the Immortal']}),{mode,width,height}),{page}=t;
   const card=await t.spot(topOf(0)),b=await page.locator(OPEN).boundingBox();ok(card.hit,`${at}: the card is there to point at`);
   for(const [side,x] of [['left',b.x+6],['middle',b.x+b.width/2],['right',b.x+b.width*.8]]){
    await page.mouse.move(card.x,card.y);await page.waitForTimeout(350);
    /* While the card is pointed at, before the pointer has left it. */
    eq(await page.evaluate(([x,y])=>!!document.elementFromPoint(x,y)?.closest('.cm-pile-open'),[x,b.y+b.height/2]),true,`${at}: the ${side} of its button is not under the card pointed at`);
    eq(await page.locator(pileOf(0)).evaluate(n=>{const z=s=>Number(getComputedStyle(n.querySelector(s)).zIndex) || 0;return z('figcaption')>=z('.cm-card-slot');}),true,`${at}: nor the count`);
    if(side==='middle')await shot(page,`room-hover-${mode}-${width}`);
    await page.mouse.move(x,b.y+b.height/2,{steps:10});await page.mouse.down();await page.mouse.up();await page.waitForTimeout(200);
    eq([await isOpen(t),await page.locator('#cm-card-menu').count(),t.sent.length],[1,0,0],`${at}: pressed there, the list opens and no menu`);
    await page.keyboard.press('Escape');await page.mouse.move(5,height-5);}
   /* And the card's own quick tab is still there to press. */
   await page.mouse.move(card.x,card.y);await page.waitForTimeout(350);
   eq(await page.locator(`${pileOf(0)} .cm-quick-do`).evaluate(n=>{const r=n.getBoundingClientRect();return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+4));}),true,`${at}: the card's quick tab is not under the button`);
   eq(t.errors,[],`${at}: no page errors`);await t.context.close();}
 },
 async()=>{                                                          /* a double click with a question up, and the bar that drops in */
  const t=await sit(discard(looting())),{page,press}=t;await page.locator(ASK).waitFor();
  const p=await t.spot(topOf(0));ok(p.hit,'the pile is beside the question');
  await page.mouse.click(p.x,p.y);await page.waitForTimeout(700);eq([await isOpen(t),await page.locator('#cm-dialog[open] .cm-board-zoom').count()],[0,1],'one click shows the top card large');
  await page.mouse.click(p.x,p.y);await page.waitForTimeout(200);eq(await isOpen(t),0,'a second click long after is the card view\'s own');
  if(await page.locator('#cm-dialog[open]').count())await page.keyboard.press('Escape');await page.waitForTimeout(700);
  await press(topOf(0),{twice:true});await page.waitForTimeout(200);eq([await isOpen(t),await page.locator('#cm-dialog[open]').count(),t.sent.length],[1,0,0],'a double click opens the list, no card over it, and answers nothing');
  eq(await apart(t,LIST,ASK),[],'beside the question');eq(t.errors,[],'no page errors');await t.context.close();
  for(const [width,height] of [[1440,900],[1366,640]]){
   const q=await sit(game({grave:forty}),{width,height,motion:'no-preference'});await q.press(topOf(0),{twice:true});
   /* The next offer's bar drops in with the list open. */
   q.show();await q.page.locator('.cm-stage-actions.is-rising').waitFor();await q.page.waitForTimeout(900);
   eq(await apart(q,LIST,'#cm-board .cm-stage-actions'),[],`${width}: the list is clear of the action bar at rest`);eq(q.errors,[],'no page errors');await q.context.close();}
 }];
try{
 const only=Number(process.env.ROOM_PART) || 0;
 for(const [i,part] of PARTS.entries())if(!only || only===i+1)await part();
 console.log(`board-list-room: ${checks} checks passed`);
}finally{await close();}
