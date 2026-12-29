/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* EXILE OPENS AS A LIST TOO, AND A CARD IN IT IS PLAYED FROM THERE (ROB-780; Rob, December 29, 2026: "build the exile list too"). A real
   engine game behind the real board, every press a real pointer event where the control really is, after a hit test, as in
   tests/board-graveyard-list.mjs. Squee, the Immortal: "You may cast this card from your graveyard or from exile." A card in another
   player's exile that is yours to cast (Hostage Taker) is cast from that player's pile; one face down is named only to who may look.

   UAT_SHOTS=<dir> writes the pictures; EXILE_PART=1 to 6 runs one part of six (they share nothing). */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {openBrowser,ROOT} from './uat/browser-runner.mjs';
import {loadCardIndex} from '../game/tools/engine-cards.mjs';
import {runScenario} from '../game/engine/cards/scenario.mjs';
import {legalActions,applyAction,manaSources} from '../game/engine/rules/actions.mjs';
import {explainGraveyard,explainExile} from '../game/engine/rules/from-graveyard.mjs';
import {awaitingChoice,resolveAwaiting,cancelAwaiting,cancelWay} from '../game/engine/rules/turn.mjs';
import {describeDecision} from '../game/room/decision.mjs';
import {offerDetails} from '../game/room/room.mjs';
import {projectFor} from '../game/engine/projection.mjs';
import {passPriority} from '../game/engine/rules/priority.mjs';
const {browser,base,stub,close}=await openBrowser({name:'board-exile-list',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};const ok=(c,m)=>{assert.ok(c,m);checks++;};
/* What a new match turns on (game/room/table.mjs), so untapped lands pay for a cast from the graveyard. */
const NEW_MATCH={pooledTaps:true,xTaps:true,abilityTaps:true,abilityManaTaps:true,permittedTaps:true,flashbackTaps:true,escapeTaps:true,pricedTaps:true,hybridTaps:true,phyrexianTaps:true,alternativeTaps:true,convokeTaps:true};
const RW=['Mountain','Mountain','Mountain','Plains','Plains','Plains'],OUT=['Squee, the Immortal','Selfless Spirit','Heroes Remembered','Faithless Looting'];
const game=({lands=RW,exile=OUT,grave=['Faithless Looting','Forest'],theirs=['Lightning Bolt','Forest'],field=['Forest'],hand=[],library,steps=[]}={})=>{
 const state=runScenario({name:'Exile list',...NEW_MATCH,...(library?{library}:{}),setup:[{seat:0,zone:'battlefield',cards:lands},{seat:0,zone:'exile',cards:exile},{seat:0,zone:'graveyard',cards:grave},
  {seat:0,zone:'hand',cards:hand},{seat:1,zone:'battlefield',cards:field},{seat:1,zone:'exile',cards:theirs}],steps},catalog.definition,{}).state;
 for(const o of Object.values(state.objects))if(o.card==='Heroes Remembered')Object.assign(o,{suspended:true,counters:{time:3}});
 return state;};
const taps=(...names)=>names.map(tap=>({tap}));
/* The room's view of this state for seat 0: its offers in the room's words, why a graveyard card can't be used, or the question asked. */
function viewed(state,revision){
 const v=structuredClone(sample);v.revision=revision;v.seat=0;v.state=projectFor(state,0);v.status='playing';v.manaSources=manaSources(state,0);
 const mine=!state.awaiting && state.priorityPlayer===0,actions=mine?legalActions(state,0):null,details=actions?offerDetails(state,0,actions):[];
 if(actions){explainGraveyard(state,v.state,0,actions);explainExile(state,v.state,0,actions);}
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
 const v=now.v,table={tableId:'exilelist1',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===0?'human':'ai',you:p.playerId===0,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 const show=()=>{now=viewed(state,++revision);wire.send(JSON.stringify({type:'view',view:now.v}));};
 await page.routeWebSocket(/\/api\/tables\/exilelist1\/connect$/,s=>{wire=s;
  s.onMessage(m=>{const said=JSON.parse(m);if(!['act','cancel'].includes(said.type))return;sent.push(said);
   try{if(said.type==='cancel')cancelAwaiting(state);else if(state.awaiting)resolveAwaiting(state,said.indices);else applyAction(state,0,now.actions[said.indices[0]]);}catch(error){failed=error;return;}
   show();});
  s.send(JSON.stringify({type:'view',view:now.v}));});
 await page.goto(`${base}/index.html#table?id=exilelist1`);await page.locator('#cm-board').waitFor();await page.waitForTimeout(400);
 /* Where a pointer finds it: a hit test first, since Playwright's own click scrolls a clipped control into reach. */
 const spot=async at=>{const el=(typeof at==='string'?page.locator(at):at).first();await el.waitFor();await el.evaluate(n=>n.scrollIntoView({block:'nearest'}));
  return el.evaluate(n=>{const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,on=document.elementFromPoint(x,y);return {x,y,hit:n===on || n.contains(on),what:n.getAttribute('aria-label') || n.innerText};});};
 const press=async(at,{twice=false}={})=>{const p=await spot(at);ok(p.hit,`${mode} ${width}: "${p.what}" is on top where it is pressed`);
  if(width<500)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y,twice?{clickCount:2,delay:20}:{});
  await page.waitForTimeout(150);if(failed)throw failed;};
 return {page,context,errors,sent,press,spot,show};
}
const shot=async(page,name)=>{if(process.env.UAT_SHOTS){mkdirSync(process.env.UAT_SHOTS,{recursive:true});await page.waitForTimeout(500);await page.screenshot({path:path.join(process.env.UAT_SHOTS,name+'.png')});}};
const LIST='#cm-pile-list',pileOf=seat=>`.cm-mat[data-seat="${seat}"] .cm-board-pile[data-zone=exile]`,topOf=seat=>`${pileOf(seat)} .cm-bcard[data-card]`,OPEN=`${pileOf(0)} .cm-pile-open`,GRAVE='.cm-mat[data-seat="0"] .cm-board-pile[data-zone=graveyard] .cm-pile-open';
const names=t=>t.page.locator(`${LIST} .cm-pile-card span`).allInnerTexts(),isOpen=t=>t.page.locator(LIST).count();
const rowOf=name=>`${LIST} .cm-pile-row:has(.cm-pile-card[aria-label="Read ${name}"])`,useOf=(name,verb)=>`${rowOf(name)} .cm-pile-use[aria-label^="${verb}: "]`;
const uses=t=>t.page.locator(`${LIST} .cm-pile-use`).evaluateAll(all=>all.map(n=>n.getAttribute('aria-label')));
const onStack=state=>state.stack.map(x=>state.objects[x.cardId]?.card),find=(state,name)=>Number(Object.entries(state.objects).find(([,o])=>o.card===name)[0]);
const focused=t=>t.page.evaluate(()=>{const a=document.activeElement;return a?.classList.contains('cm-pile-open')?`${a.dataset.pile} ${a.dataset.seat}`:a?.closest('#cm-pile-list')?'list':a?.tagName;});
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

const title=t=>t.page.locator(`${LIST} h2`).innerText(),whyOf=(t,name)=>t.page.locator(`${rowOf(name)} .cm-pile-why`).innerText();
/* Faithless Looting resolves: "Discard 2 cards". */
const ASK='#cm-board .cm-required-popup',LOOT=['Faithless Looting','Forest','Island','Swamp','Plains','Selfless Spirit','Lightning Bolt'];
const discard=state=>{applyAction(state,0,legalActions(state,0).find(a=>a.kind==='cast' && state.objects[a.objectId].zone==='hand' && /Faithless Looting/.test(a.label)));for(let n=0;n<8 && !state.awaiting;n++)passPriority(state,null);return state;};
/* The list and the question, both whole inside the window and neither over the other (on a short phone the list may lie over the turn's strip). */
const apart=async(t,at)=>eq(await t.page.evaluate(ask=>{const all=['#cm-pile-list',ask].map(s=>document.querySelector(s).getBoundingClientRect()),[a,b]=all;
 return [all.every(r=>r.left>=0 && r.top>=0 && r.right<=innerWidth && r.bottom<=innerHeight),Math.min(a.right,b.right)<=Math.max(a.left,b.left) || Math.min(a.bottom,b.bottom)<=Math.max(a.top,b.top)];},ASK),[true,true],`${at}: the list and the question are apart, both inside the window`);
const PARTS=[
 async()=>{                                                          /* what it shows, every way in, the graveyard's list beside it, and the cast */
  const state=game(),t=await sit(state),{page,press}=t;
  await press(topOf(0));eq(await isOpen(t),0,'one click keeps its menu');const row=page.locator('#cm-card-menu [data-action=board-pile-list]');
  eq([await row.getAttribute('aria-label'),await row.innerText().then(x=>x.replace(/\s+/g,' ').trim())],['List your exile, 4','Exile 4'],'the menu names the list');await press(row);eq([await isOpen(t),await title(t)],[1,'Your exile 4'],'and opens it');
  await page.keyboard.press('Escape');eq([await isOpen(t),await focused(t)],[0,'exile 0'],'Escape closes it, and the focus is on the exile pile');
  await page.keyboard.press('Enter');eq([await isOpen(t),await focused(t)],[1,'list'],'Enter on the pile opens it, and the focus is in it');
  await press(GRAVE);eq([await isOpen(t),await title(t)],[1,'Your graveyard 2'],"the graveyard's control changes the list to the graveyard's");
  await press(OPEN);eq([await isOpen(t),await title(t)],[1,'Your exile 4'],'and back');await press(OPEN);eq([await isOpen(t),await focused(t)],[0,'exile 0'],'its own control closes it');
  await press(OPEN);await page.locator(GRAVE).focus();await page.keyboard.press('Enter');eq([await isOpen(t),await title(t)],[1,'Your graveyard 2'],"and from the keyboard the other pile's control changes the list too");await page.keyboard.press('Escape');
  await press(topOf(0),{twice:true});eq([await isOpen(t),t.sent.length],[1,0],'a double click opens it, and plays nothing');
  eq(await names(t),['Squee, the Immortal','Faithless Looting','Heroes Remembered','Selfless Spirit'],'the card to play now first, then the rest, newest first');
  eq(await uses(t),['Cast: Squee, the Immortal, 1 mana, red mana, red mana'],'one button, that says what it does and costs: flashback is no way out of exile');
  eq(await whyOf(t,'Heroes Remembered'),'Suspended: it can be cast when its last time counter is removed, and it has three.','a suspended card says what it waits for');
  eq(await page.locator(`${rowOf('Selfless Spirit')} .cm-pile-why`).count(),0,'one that never could says nothing');
  await placed(t,'focus');await shot(page,'exile-list');
  await press(useOf('Squee, the Immortal','Cast'));const go=page.locator('.cm-required-popup .v-button.primary');
  if(await go.count()){await press(page.locator('.cm-required-popup button',{hasText:'Cancel'}));eq([onStack(state),await focused(t)],[[],'exile 0'],'Cancel leaves it in exile, the focus on that pile');await press(OPEN);await press(useOf('Squee, the Immortal','Cast'));await press(go);}
  eq([onStack(state),state.zones.battlefield.filter(id=>state.objects[id].tapped).length],[['Squee, the Immortal'],3],'Squee is cast from exile, with three lands tapped');
  eq(t.errors,[],'no page errors');await t.context.close();
 },
 async()=>{                                                          /* another player's pile, a face-down card, a land, a question */
  const taker=game({lands:['Island','Swamp','Mountain','Mountain','Mountain','Mountain'],exile:[],theirs:['Forest'],field:['Selfless Spirit'],hand:['Hostage Taker'],
   steps:[...taps('Island','Swamp','Mountain','Mountain'),{cast:'Hostage Taker'},{resolve:true},{choose:['Selfless Spirit']},{resolve:true}]});
  const t=await sit(taker,{mode:'full',width:1280,height:720});
  await t.press(topOf(1),{twice:true});eq([await title(t),await names(t)],["Maya's exile 2",['Selfless Spirit','Forest']],"Maya's exile opens too");
  eq(await whyOf(t,'Selfless Spirit').then(x=>x.replace(/\s+/g,' ')),'It costs 1 : tap your lands for the mana first, then cast it.','a card of hers that is yours to cast says what it needs');
  for(let n=0;n<2;n++)applyAction(taker,0,legalActions(taker,0).find(a=>a.kind==='activate-mana'));t.show();await t.page.waitForTimeout(300);
  eq(await uses(t),['Cast: Selfless Spirit, 1 mana, white mana'],'and with the mana made, its button is there, in the open list');await placed(t,'full, her exile');await shot(t.page,'exile-hers');
  await t.press(useOf('Selfless Spirit','Cast'));const go=t.page.locator('.cm-required-popup .v-button.primary');if(await go.count())await t.press(go);
  eq(onStack(taker),['Selfless Spirit'],'and casts it');eq(t.errors,[],'no page errors');await t.context.close();
  /* Exiled face down (CR 406.3): named to who may look at it, with its button; to anyone else a face-down card and nothing more. */
  const down=()=>game({lands:['Mountain','Mountain','Archivist','Mountain','Plains'],exile:[],hand:["Gandalf, Goblins' Bane // Flameshape"],library:['Selfless Spirit','Forest'],steps:[...taps('Mountain','Mountain'),{cast:'Flameshape'},{resolve:true}]});
  const mine=await sit(down());await mine.press(OPEN);
  eq((await names(mine)).filter(x=>/face down/.test(x)),['Forest, face down','Selfless Spirit, face down'],'your own are named, and said to be face down');
  eq((await uses(mine)).filter(x=>/Forest|Spirit/.test(x)),['Play: Forest','Cast: Selfless Spirit, 1 mana, white mana'],'and each has its button');await shot(mine.page,'exile-face-down');
  const land=mine.page.locator(`${LIST} .cm-pile-use[aria-label="Play: Forest"]`);await mine.press(land);eq(mine.sent.length,1,'the land is played at its press');eq(mine.errors,[],'no page errors');await mine.context.close();
  const other=down();other.effects=(other.effects || []).filter(x=>x.rule!=='may-play');for(const o of Object.values(other.objects)){delete o.lookers;delete o.exiledBy;}
  const blind=await sit(other);await blind.press(OPEN);eq((await names(blind)).filter(x=>x==='A face-down card').length,2,'one you may not look at is a face-down card');
  eq([await blind.page.locator(`${LIST} .cm-pile-row`,{hasText:'face-down'}).locator('.cm-pile-use,.cm-pile-why').count(),/Selfless Spirit/.test(await blind.page.content())],[0,false],'with no button, no reason, and its name nowhere on the page');await blind.context.close();
  /* Beside a question, over neither it nor the bar, and with nothing to press. */
  for(const mode of ['focus','full']){
   const asked=game({lands:['Forest','Forest','Forest'],hand:['Eternal Witness']});
   applyAction(asked,0,legalActions(asked,0).find(a=>a.kind==='cast' && a.label==='Eternal Witness'));for(let n=0;n<8 && !asked.awaiting;n++)passPriority(asked,null);
   if(asked.awaiting?.kind==='may' || asked.awaiting?.optional)resolveAwaiting(asked,[0]);
   const q=await sit(asked,{mode});await q.page.locator('.cm-required-popup').waitFor();await q.press(OPEN);await placed(q,`${mode}, a question`);
   eq([await isOpen(q),await q.page.locator(`${LIST} .cm-pile-use`).count()],[1,0],`${mode}: it opens beside a question, and offers nothing`);
   await q.page.keyboard.press('Escape');eq([await isOpen(q),await q.page.locator('.cm-required-popup').count(),q.sent.length],[0,1,0],`${mode}: Escape closes the list alone`);eq(q.errors,[],`${mode}: no page errors`);await q.context.close();}
 },
 ()=>sized('focus',[[1440,900],[1280,720],[1366,640]]),
 ()=>sized('full',[[1440,900],[1280,720],[1366,640]]),
 async()=>{for(const mode of ['focus','full'])await sized(mode,[[390,844],[844,390]]);},
 async()=>{                                                          /* what stands by it, as by the graveyard's (tests/board-list-room.mjs) */
  await Promise.all([[390,844],[360,640],[844,390]].map(async([width,height])=>{for(const first of ['the list','the question']){
   const at=`${width}x${height}, ${first} first`,state=game({lands:['Mountain','Mountain','Mountain'],hand:LOOT,exile:fill(40)});if(first==='the question')discard(state);
   const t=await sit(state,{width,height}),{page}=t;let alone=null;
   if(first==='the list'){await t.press(topOf(0),{twice:true});discard(state);t.show();await page.locator(ASK).waitFor();}
   else{await page.locator(ASK).waitFor();alone=await page.locator(ASK).boundingBox();await page.locator(OPEN).focus();await page.keyboard.press('Enter');}
   await page.waitForTimeout(400);eq([await isOpen(t),await title(t)],[1,'Your exile 40'],`${at}: exile is open`);await apart(t,at);await shot(page,`exile-room-${width}-${first.replace(' ','-')}`);
   for(const word of ['Island','Confirm','Cancel']){const b=page.locator(`${ASK} button`,{hasText:word}).first();ok(await b.evaluate(n=>{const list=n.closest('.cm-board-options'),mid=x=>{const r=x.getBoundingClientRect();return r.top+r.height/2;};if(list)list.scrollTop+=mid(n)-mid(list);const r=n.getBoundingClientRect(),on=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return n===on || n.contains(on);}),`${at}: ${word} is within reach`);}
   if(alone){await t.press(`${LIST} [data-action=board-pile-close]`);await page.waitForTimeout(150);eq(await page.locator(ASK).boundingBox(),alone,`${at}: closed, the question is back where it was`);}
   eq(t.errors,[],`${at}: no page errors`);await t.context.close();}}));
  /* Down from a card that can be cast onto the list's button. */
  for(const [width,height] of [[1440,900],[1920,1080]]){
   const t=await sit(game({exile:['Selfless Spirit','Squee, the Immortal']}),{width,height}),{page}=t,card=await t.spot(topOf(0)),b=await page.locator(OPEN).boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
   eq(await page.locator(`${pileOf(0)} .cm-card-slot`).count(),1,`${width}: the top card can be cast`);await page.mouse.move(card.x,card.y);await page.waitForTimeout(350);
   ok(await page.evaluate(([x,y])=>!!document.elementFromPoint(x,y)?.closest('.cm-pile-open'),[x,y]),`${width}: its button is not under the card pointed at`);
   await page.mouse.move(x,y,{steps:10});await page.mouse.down();await page.mouse.up();await page.waitForTimeout(200);eq([await isOpen(t),await page.locator('#cm-card-menu').count(),t.sent.length],[1,0,0],`${width}: pressed there, the list opens and no menu`);
   eq(t.errors,[],`${width}: no page errors`);await t.context.close();}
  /* A double click with a question up: exile's list, not the graveyard's, and one click the card alone. */
  const q=await sit(discard(game({lands:['Mountain','Mountain','Mountain'],hand:LOOT}))),{page}=q;await page.locator(ASK).waitFor();
  const p=await q.spot(topOf(0));ok(p.hit,'exile is beside the question');await page.mouse.click(p.x,p.y);await page.waitForTimeout(700);
  eq([await isOpen(q),await page.locator('#cm-dialog[open] .cm-board-zoom').count()],[0,1],'one click shows the top card large');await page.keyboard.press('Escape');await page.waitForTimeout(700);
  await q.press(topOf(0),{twice:true});await page.waitForTimeout(200);eq([await isOpen(q),await title(q),await page.locator('#cm-dialog[open]').count(),q.sent.length],[1,'Your exile 4',0,0],'a double click opens exile, no card over it, and answers nothing');
  await apart(q,'at 1440');eq(q.errors,[],'no page errors');await q.context.close();
 }];
/* With one card and with forty, at each size: opened by the double click (a tap on a phone), and Squee cast from it at the last. */
async function sized(mode,sizes){
 for(const n of [1,40]){
  const state=game({exile:fill(n)}),t=await sit(state,{mode,width:sizes[0][0],height:sizes[0][1]});
  for(const [i,[width,height]] of sizes.entries()){
   if(i){await t.page.setViewportSize({width,height});await t.page.waitForTimeout(500);}
   const at=`${mode} ${width}x${height}, ${n}`;
   await t.press(topOf(0),{twice:true});eq([await isOpen(t),await t.page.locator(`${LIST} .cm-pile-row`).count(),t.sent.length],[1,n,0],`${at}: every card is in it, and nothing is played`);
   await placed(t,at);eq((await names(t))[0],'Squee, the Immortal',`${at}: the one to cast is first, though it is the oldest`);await shot(t.page,`exile-${mode}-${width}-${n}`);
   if(n>1){ok(await t.page.locator(`${LIST}>ul`).evaluate(ul=>ul.scrollHeight>ul.clientHeight+20),`${at}: a full one scrolls in itself`);
    ok((await t.spot(`${LIST} .cm-pile-row:last-child .cm-pile-card`)).hit,`${at}: down to its last card`);}
   if(i<sizes.length-1){await t.press(`${LIST} [data-action=board-pile-close]`);continue;}
   await t.press(useOf('Squee, the Immortal','Cast'));const go=t.page.locator('.cm-required-popup .v-button.primary');if(await go.count())await t.press(go);
   eq(onStack(state),['Squee, the Immortal'],`${at}: cast from here`);}
  eq(t.errors,[],`${mode}, ${n}: no page errors`);await t.context.close();}
}
try{
 const only=Number(process.env.EXILE_PART) || 0;
 for(const [i,part] of PARTS.entries())if(!only || only===i+1)await part();
 console.log(`board-exile-list: ${checks} checks passed`);
}finally{await close();}
