/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* A GRAVEYARD OPENS AS A LIST, AND A CARD IN IT IS CAST FROM THERE (ROB-771; Rob, December 28, 2026: "I should be able to double-click
   the stack and see a pop-up list of what's in there. This is the screen where, if a card can be cast from the graveyard, I'd be given
   the Call-to-Action for that card here"). A real engine game behind the real board, every press a real pointer event where the control
   really is, after a hit test. The goblin is Squee, the Immortal, under other cards of the pile: "You may cast this card from your
   graveyard or from exile."

   UAT_SHOTS=<dir> writes the pictures; GRAVE_PART=1 to 5 runs one part of five (they share nothing). */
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
import {moveObject} from '../game/engine/state/index.mjs';
import {passPriority} from '../game/engine/rules/priority.mjs';
const {browser,base,stub,close}=await openBrowser({name:'board-graveyard-list',flag:'GEOMETRY_REQUIRED'});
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
async function sit(state,{mode='focus',width=1440,height=900}={}){
 const context=await browser.newContext({viewport:{width,height},...(width<500?{isMobile:true,hasTouch:true}:{}),reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(mode=>{localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');},mode);
 const page=await context.newPage();page.setDefaultTimeout(45000);if(stub && process.env.UAT_ART!=='live')await stub(page);
 const errors=[],sent=[];let revision=1,now=viewed(state,revision),failed=null,wire=null;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const v=now.v,table={tableId:'gravelist1',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===0?'human':'ai',you:p.playerId===0,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 const show=()=>{now=viewed(state,++revision);wire.send(JSON.stringify({type:'view',view:now.v}));};
 await page.routeWebSocket(/\/api\/tables\/gravelist1\/connect$/,s=>{wire=s;
  s.onMessage(m=>{const said=JSON.parse(m);if(!['act','cancel'].includes(said.type))return;sent.push(said);
   try{if(said.type==='cancel')cancelAwaiting(state);else if(state.awaiting)resolveAwaiting(state,said.indices);else applyAction(state,0,now.actions[said.indices[0]]);}catch(error){failed=error;return;}
   show();});
  s.send(JSON.stringify({type:'view',view:now.v}));});
 await page.goto(`${base}/index.html#table?id=gravelist1`);await page.locator('#cm-board').waitFor();await page.waitForTimeout(400);
 /* Where a pointer finds it: a hit test first, since Playwright's own click scrolls a clipped control into reach. */
 const spot=async at=>{const el=(typeof at==='string'?page.locator(at):at).first();await el.waitFor();await el.evaluate(n=>n.scrollIntoView({block:'nearest'}));
  return el.evaluate(n=>{const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,on=document.elementFromPoint(x,y);return {x,y,hit:n===on || n.contains(on),what:n.getAttribute('aria-label') || n.innerText};});};
 const press=async(at,{twice=false}={})=>{const p=await spot(at);ok(p.hit,`${mode} ${width}: "${p.what}" is on top where it is pressed`);
  if(width<500)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y,twice?{clickCount:2,delay:20}:{});
  await page.waitForTimeout(150);if(failed)throw failed;};
 return {page,context,errors,sent,press,spot,show};
}
const shot=async(page,name)=>{if(process.env.UAT_SHOTS){mkdirSync(process.env.UAT_SHOTS,{recursive:true});await page.waitForTimeout(500);await page.screenshot({path:path.join(process.env.UAT_SHOTS,name+'.png')});}};
const LIST='#cm-pile-list',pileOf=seat=>`.cm-mat[data-seat="${seat}"] .cm-board-pile[data-zone=graveyard]`,topOf=seat=>`${pileOf(seat)} .cm-bcard[data-card]`,OPEN=`${pileOf(0)} .cm-pile-open`;
const names=t=>t.page.locator(`${LIST} .cm-pile-card span`).allInnerTexts(),isOpen=t=>t.page.locator(LIST).count();
const rowOf=name=>`${LIST} .cm-pile-row:has(.cm-pile-card[aria-label="Read ${name}"])`,useOf=(name,verb)=>`${rowOf(name)} .cm-pile-use[aria-label^="${verb}: "]`;
const uses=t=>t.page.locator(`${LIST} .cm-pile-use`).evaluateAll(all=>all.map(n=>n.getAttribute('aria-label')));
const onStack=state=>state.stack.map(x=>state.objects[x.cardId]?.card),find=(state,name)=>Number(Object.entries(state.objects).find(([,o])=>o.card===name)[0]);
const focused=t=>t.page.evaluate(()=>{const a=document.activeElement;return a?.classList.contains('cm-pile-open')?`pile ${a.dataset.seat}`:a?.closest('#cm-pile-list')?'list':a?.tagName;});
/* What the list must be wherever it opens: whole inside the window, over neither the action bar nor a question, scrolling only in itself. */
const placed=async(t,what)=>eq(await t.page.evaluate(()=>{const out=[],r=document.querySelector('#cm-pile-list').getBoundingClientRect(),ul=document.querySelector('#cm-pile-list>ul');
 if(r.left<0 || r.top<0 || r.right>innerWidth || r.bottom>innerHeight)out.push(`outside the window: ${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)}`);
 for(const sel of ['#cm-board .cm-stage-actions','#cm-board .cm-required-popup','#cm-board .cm-phone-pill'])for(const n of document.querySelectorAll(sel)){const b=n.getBoundingClientRect();
  if(b.width && Math.min(b.right,r.right)-Math.max(b.left,r.left)>1 && Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top)>1)out.push(`over ${sel}`);}
 if(ul.scrollWidth>ul.clientWidth+1)out.push('scrolls sideways');
 const tall=()=>document.documentElement.scrollHeight,box=document.querySelector('#cm-pile-list'),is=tall();box.style.display='none';if(is>tall())out.push(`makes the page ${is-tall()}px taller`);box.style.display='';
 for(const n of document.querySelectorAll('#cm-pile-list button')){const b=n.getBoundingClientRect();if(b.width<24 || b.height<(Math.min(innerWidth,innerHeight)<=500?44:24))out.push(`small: ${n.getAttribute('aria-label')} ${b.width}x${b.height}`);}
 return out;}),[],`${what}: the list is placed`);
const fill=n=>[...Array(Math.max(0,n-1)).fill(0).map((_,i)=>['Forest','Selfless Spirit','Island','Swamp'][i%4]),'Squee, the Immortal'].reverse();   /* Squee at the bottom of the pile */

const PARTS=[
 async()=>{                                                          /* what it shows, every way in, and the cast */
  const state=game(),t=await sit(state),{page,press}=t;
  await press(topOf(0));eq(await isOpen(t),0,'one click keeps its menu');ok((await t.spot(topOf(0))).hit,'the menu is not over the card it is of');const row=page.locator('#cm-card-menu [data-action=board-pile-list]');
  eq(await row.getAttribute('aria-label'),'List your graveyard, 5','the menu names the list');await press(row);eq(await isOpen(t),1,'and opens it');
  await page.keyboard.press('Escape');eq(await isOpen(t),0,'Escape closes it');eq(await focused(t),'pile 0','and the focus is on the pile');
  await page.keyboard.press('Enter');eq(await isOpen(t),1,'Enter on the pile opens it');eq(await focused(t),'list','and the focus is in it');await page.keyboard.press('Escape');
  await press(OPEN);eq(await isOpen(t),1,'its control opens it');await press(`${LIST} [data-action=board-pile-close]`);eq(await isOpen(t),0,'Close closes it');eq(await focused(t),'pile 0','focus back on the pile');
  await press(OPEN,{twice:true});eq(await isOpen(t),1,'a double click on its control opens it too');await page.keyboard.press('Escape');
  await press(topOf(0),{twice:true});eq(await isOpen(t),1,'a double click opens it');eq(t.sent.length,0,'and plays nothing');
  eq(await names(t),["Sevinne's Reclamation",'Faithless Looting','Squee, the Immortal','Selfless Spirit','Salvation Colossus'],'cards to use now first, then the rest, each newest first');
  eq(await page.locator(`${LIST} h2 b`).innerText(),'5','the count');
  eq(await uses(t),["Cast with flashback: Sevinne's Reclamation, 4 mana, white mana",'Cast with flashback: Faithless Looting, 2 mana, red mana','Cast: Squee, the Immortal, 1 mana, red mana, red mana'],'each button says what it does and costs');
  eq(await page.locator(`${rowOf('Salvation Colossus')} .cm-pile-why`).innerText(),'It costs 8 energy, and you have 0.','one that could be used later says why not now');
  eq(await page.locator(`${rowOf('Selfless Spirit')} .cm-pile-why`).count(),0,'one that never could says nothing');
  const at=await t.spot(`${rowOf('Squee, the Immortal')} .cm-pile-card`);await page.mouse.move(at.x,at.y);await page.waitForTimeout(700);
  ok(/Squee/.test(await page.locator('#cm-board-peek .cm-bcard').getAttribute('aria-label') || ''),'hover reads the whole card');
  const [p,l]=await Promise.all(['#cm-board-peek .cm-bcard',LIST].map(x=>page.locator(x).boundingBox()));ok(p.x+p.width<=l.x+1 || p.x>=l.x+l.width-1,'beside the list, not over it');
  await shot(page,'grave-hover');
  await press(useOf('Faithless Looting','Cast with flashback'));eq(await isOpen(t),0,'the cast takes over');await page.locator('.cm-required-popup').waitFor();
  await shot(page,'grave-cast');await press(page.locator('.cm-required-popup button',{hasText:'Cancel'}));
  eq([onStack(state),state.objects[find(state,'Faithless Looting')].zone],[[],'graveyard'],'Cancel leaves it in the graveyard');eq(await focused(t),'pile 0','and gives the focus back to the pile');
  await press(OPEN);await press(useOf('Squee, the Immortal','Cast'));
  const go=page.locator('.cm-required-popup .v-button.primary');if(await go.count())await press(go);
  eq(onStack(state),['Squee, the Immortal'],'Squee is cast from the graveyard');eq(state.zones.battlefield.filter(id=>state.objects[id].tapped).length,3,'with three lands tapped');ok(await focused(t)!=='pile 0','and a cast that went through leaves the focus off the pile');
  eq(t.errors,[],'no page errors');await t.context.close();
  /* One whose other cost exiles four cards (ROB-762): its button asks which, then casts it. */
  const mstate=game({lands:Array(4).fill('Mountain'),grave:['Squee, Dubious Monarch','Forest','Island','Swamp','Plains','Forest']}),q=await sit(mstate);
  await q.press(OPEN);eq(await uses(q),['Cast: Squee, Dubious Monarch, 3 mana, red mana, exile four other cards'],'its other cost is on its button');
  await q.press(useOf('Squee, Dubious Monarch','Cast'));for(const name of ['Forest (1)','Island','Swamp','Plains'])await q.press(q.page.locator('.cm-required-popup button',{hasText:name}));
  await q.press(q.page.locator('.cm-required-popup .v-button.primary'));
  eq([onStack(mstate),mstate.zones.graveyard[0].map(id=>mstate.objects[id].card),mstate.zones.exile.length],[['Squee, Dubious Monarch'],['Forest'],4],'cast, with the four chosen exiled');eq(q.errors,[],'no page errors');await q.context.close();
  /* Realm, where the pile is near the window's right edge: its menu stands beside it, so a second press lands on the pile and not on the menu's Cast. */
  const far=await sit(game({grave:['Squee, the Immortal']}),{mode:'full'});await far.press(topOf(0));await far.page.locator('#cm-card-menu').waitFor();
  ok((await far.spot(topOf(0))).hit,'in Realm the menu is not over the card it is of');eq(far.errors,[],'no page errors');await far.context.close();
  /* Two ways to use one card are two buttons, and each starts its own. */
  const two=game({lands:['Mountain','Mountain','Mountain','Underworld Breach'],grave:['Squee, the Immortal','Forest','Forest','Forest']}),u=await sit(two);
  await u.press(OPEN);eq(await uses(u),['Cast: Squee, the Immortal, 1 mana, red mana, red mana','Cast with escape: Squee, the Immortal, 1 mana, red mana, red mana, exile three other cards'],'the plain cast and escape');
  await u.press(useOf('Squee, the Immortal','Cast with escape'));const yes=u.page.locator('.cm-required-popup .v-button.primary');
  for(let n=0;n<4 && !two.stack.length && await yes.count();n++)await u.press(yes);
  eq([onStack(two),two.zones.graveyard[0].length],[['Squee, the Immortal'],0],'escape exiled the three others');await u.context.close();
 },
 async()=>{                                                          /* the other pile, a live list, a question, a press outside */
  const state=game({lands:['Plains','Plains','Mountain']}),t=await sit(state,{mode:'full',width:1280,height:720}),{page,press}=t;
  await press(OPEN);eq(await page.locator(`${rowOf('Squee, the Immortal')} .cm-pile-why`).innerText().then(x=>x.replace(/\s+/g,' ')),'It needs , and you can make only now.','too little red: the reason, its mana as symbols');
  moveObject(state,find(state,'Selfless Spirit'),'exile');moveObject(state,state.zones.battlefield.find(id=>state.objects[id].card==='Forest'),'graveyard',1);
  t.show();await page.waitForTimeout(300);eq([await isOpen(t),await page.locator(`${LIST} h2 b`).innerText(),(await names(t)).includes('Selfless Spirit')],[1,'4',false],'a card that leaves leaves the open list');
  const plains=state.zones.battlefield.find(id=>state.objects[id].card==='Plains');moveObject(state,plains,'graveyard',0);t.show();await page.waitForTimeout(300);
  eq((await names(t))[0],'Plains','a card that arrives is first');eq(await focused(t),'list','and the focus stays in the list');
  const bar=await t.spot('#cm-board .cm-stage-region');await page.mouse.click(700,Math.round(bar.y));await page.waitForTimeout(150);eq(await isOpen(t),0,'a press outside closes it');
  await press(topOf(1),{twice:true});eq([await isOpen(t),await page.locator(`${LIST} h2`).innerText(),await page.locator(`${LIST} .cm-pile-use`).count()],[1,'Maya\'s graveyard 3',0],"an opponent's pile: the same list, and nothing to press");
  await page.keyboard.press('Escape');ok(await page.evaluate(s=>document.activeElement===document.querySelector(s),topOf(1)),'the focus goes back to that pile, whose small mat has no control of its own');
  eq(t.errors,[],'no page errors');await t.context.close();
  /* A question asks for a card in the graveyard: both can be read and pressed. */
  for(const mode of ['focus','full']){
   const asked=game({lands:['Forest','Forest','Forest'],hand:['Eternal Witness'],grave:PILE});
   applyAction(asked,0,legalActions(asked,0).find(a=>a.kind==='cast' && a.label==='Eternal Witness'));for(let n=0;n<8 && !asked.awaiting;n++)passPriority(asked,null);
   if(asked.awaiting?.kind==='may' || asked.awaiting?.optional)resolveAwaiting(asked,[0]);
   const q=await sit(asked,{mode});await q.page.locator('.cm-required-popup').waitFor();
   await q.press(OPEN);eq(await isOpen(q),1,`${mode}: it opens beside a question`);await placed(q,`${mode}, a question`);await shot(q.page,`grave-question-${mode}`);
   await q.page.setViewportSize({width:1024,height:768});await q.page.waitForTimeout(400);await placed(q,`${mode}, a question at 1024`);await q.page.setViewportSize({width:1440,height:900});await q.page.waitForTimeout(400);
   eq(await q.page.locator(`${LIST} .cm-pile-use`).count(),0,`${mode}: and offers nothing while the question waits`);
   await q.page.keyboard.press('Escape');eq([await isOpen(q),await q.page.locator('.cm-required-popup').count(),q.sent.length],[0,1,0],`${mode}: Escape closes the list alone`);
   await q.press(OPEN);const pick=q.page.locator('.cm-required-popup [data-action^=board]:not([disabled])',{hasText:'Squee'}).first();await q.press(pick);
   eq(await isOpen(q),1,`${mode}: the question is answered with the list open`);await q.press(q.page.locator('.cm-required-popup .v-button.primary'));eq(q.sent.length,1,`${mode}: and sent`);
   eq(q.errors,[],`${mode}: no page errors`);await q.context.close();}
 },
 ()=>sized('focus',[[1440,900],[1280,720],[1366,640]]),
 ()=>sized('full',[[1440,900],[1280,720],[1366,640]]),
 async()=>{for(const mode of ['focus','full'])await sized(mode,[[390,844],[844,390]]);}];
/* With one card and with forty, at each size: opened by the double click (a tap on a phone), and Squee cast from it at the last. */
async function sized(mode,sizes){
 for(const n of [1,40]){
  const state=game({grave:fill(n)}),t=await sit(state,{mode,width:sizes[0][0],height:sizes[0][1]});
  for(const [i,[width,height]] of sizes.entries()){
   if(i){await t.page.setViewportSize({width,height});await t.page.waitForTimeout(500);}
   const at=`${mode} ${width}x${height}, ${n}`;
   await t.press(topOf(0),{twice:true});eq([await isOpen(t),await t.page.locator(`${LIST} .cm-pile-row`).count(),t.sent.length],[1,n,0],`${at}: every card is in it, and nothing is played`);
   await placed(t,at);eq((await names(t))[0],'Squee, the Immortal',`${at}: the one to cast is first, though it is the oldest`);await shot(t.page,`grave-${mode}-${width}-${n}`);
   if(n>1){ok(await t.page.locator(`${LIST}>ul`).evaluate(ul=>ul.scrollHeight>ul.clientHeight+20),`${at}: a full one scrolls in itself`);
    ok((await t.spot(`${LIST} .cm-pile-row:last-child .cm-pile-card`)).hit,`${at}: down to its last card`);}
   if(i<sizes.length-1){await t.press(`${LIST} [data-action=board-pile-close]`);continue;}
   await t.press(useOf('Squee, the Immortal','Cast'));const go=t.page.locator('.cm-required-popup .v-button.primary');if(await go.count())await t.press(go);
   eq(onStack(state),['Squee, the Immortal'],`${at}: cast from here`);}
  eq(t.errors,[],`${mode}, ${n}: no page errors`);await t.context.close();}
}
try{
 const only=Number(process.env.GRAVE_PART) || 0;
 for(const [i,part] of PARTS.entries())if(!only || only===i+1)await part();
 console.log(`board-graveyard-list: ${checks} checks passed`);
}finally{await close();}
