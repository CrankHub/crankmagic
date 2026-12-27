/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* ONE ACTION, SEVERAL RECIPIENTS: THE WAY ASKED FIRST ONLY WHERE ONE RECIPIENT MAY TAKE THEM ALL (ROB-712; Rob, 2026-12-27: "This
 * approach would apply for each action in a stack where there is more than one recipient and where the recipient can be the same.
 * In instances where you must choose different recipients, then we would skip that initial question and go directly into
 * individual selection").
 *
 * Driven against the real engine: the priority view is the engine's legal casts (game/engine/rules/actions.mjs), what the board
 * sends is the engine's own offer, and a counted target is asked by the engine as the room would ask it. You have Grizzly Bears,
 * Maya an Ironroot Ox, Trey an Ironroot Ox. In Focus and 3D at 1440x900, and Focus at 1280x720:
 * 1. Seeds of Strength ("Target creature gets +1/+1" three times; the same creature may take all three): the two ways first,
 *    "Send all to one ×3" and "Choose each", and no recipient yet.
 * 2. Send all to one: only recipients one offer puts in every slot, under each player's name (yours first), each name a row with a
 *    caret and a count. Maya's row folds her Ox away; its caret brings it back. Trey's Ox, and the review shows it in all three
 *    slots; Back returns to the list (not the ways), Back again to the two ways. Confirm sends the one offer with Trey's Ox in
 *    all three slots.
 *    Where a slot is "target creature you control", Send all to one offers only your creature; Choose each, every creature first.
 * 3. Choose each: one slot at a time ("Recipient 1 of 3" ... "3 of 3"), grouped the same way, a folded name staying folded from
 *    slot to slot; Back steps back a slot, and from the first slot to the two ways. Bears, Maya's Ox, Bears: that offer is sent.
 * 4. A spell whose second target must be another creature: no question, straight to "Recipient 1 of 2", grouped; the creature
 *    picked first is not offered second. No way is ever asked.
 * 5. "Up to two target creatures" (a counted pick, which must be different creatures): the room's question groups them under
 *    each player's name with the same caret row; a folded section keeps its pick.
 */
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
const {browser,base,stub,close}=await openBrowser({name:'board-multi-recipient',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};const ok=(c,m)=>{assert.ok(c,m);checks++;};
const pump=target=>({effect:'pump',targets:{target},power:1,toughness:1});
const fixtures={
 'Grizzly Bears':{types:['Creature'],power:2,toughness:2,manaCost:'{1}{G}'},
 'Ironroot Ox':{types:['Creature'],power:3,toughness:3,manaCost:'{2}{G}'},
 /* "Another target creature": the second must differ from the first (script/bind.mjs, distinctFrom). */
 'Twin Nudge':{types:['Instant'],manaCost:'{G}',spell:{id:'s',text:'Target creature gets +1/+1 until end of turn. Another target creature gets +1/+1 until end of turn.',
  targets:[{what:'permanent',types:['Creature']},{what:'permanent',types:['Creature'],distinctFrom:[0]}],effects:[pump(0),pump(1)]}},
 /* A second slot only your own creature may take: one recipient may fill both, but only yours. */
 'Kin Nudge':{types:['Instant'],manaCost:'{G}',spell:{id:'s',text:'Target creature gets +1/+1 until end of turn. Target creature you control gets +1/+1 until end of turn.',
  targets:[{what:'permanent',types:['Creature']},{what:'permanent',types:['Creature'],controller:'you'}],effects:[pump(0),pump(1)]}},
 /* "Up to two target creatures": a counted pick, asked by the room after the cast is chosen. */
 'Pair Nudge':{types:['Instant'],manaCost:'{G}',spell:{id:'s',text:'Up to two target creatures each get +1/+1 until end of turn.',
  targets:[{what:'permanent',types:['Creature'],count:{min:0,max:2}}],effects:[pump(0)]}},
};
const ROB=0,MAYA=1,TREY=2;
const game=hand=>runScenario({name:'board-multi-recipient',seats:3,setup:[{seat:ROB,zone:'hand',cards:[hand]},{seat:ROB,zone:'battlefield',cards:['Forest','Plains','Grizzly Bears']},
 {seat:MAYA,zone:'battlefield',cards:['Ironroot Ox']},{seat:TREY,zone:'battlefield',cards:['Ironroot Ox']}],steps:[]},catalog.definition,fixtures).state;
const ids=(state,name,seat)=>Object.entries(state.objects).filter(([,o])=>o.card===name && (seat===undefined || o.controller===seat) && o.zone!=='library').map(([id])=>Number(id));
function viewed(state,revision){
 const v=structuredClone(sample);v.revision=revision;v.seat=ROB;v.seatId=ROB;v.state=projectFor(state,ROB);v.status='playing';
 const actions=state.awaiting?null:legalActions(state,ROB);
 const choice=awaitingChoice(state) || {id:`priority:${revision}`,kind:'priority',mode:'one',min:1,max:1,options:actions.map((a,index)=>({index,label:a.label || a.kind,cardId:a.objectId,act:a.kind}))};
 v.decision=describeDecision(state,choice,actions,v.state);
 return {v,actions};
}
async function open(v,mode,width,height){
 const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(mode=>{localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');},mode);
 const page=await context.newPage();page.setDefaultTimeout(15000);if(stub)await stub(page);
 const errors=[],sent=[];let socket;page.on('pageerror',e=>errors.push(e.message));
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const table={tableId:'multirec1',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===ROB?'human':'ai',you:p.playerId===ROB,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 await page.routeWebSocket(/\/api\/tables\/multirec1\/connect$/,s=>{socket=s;s.onMessage(m=>sent.push(JSON.parse(m)));s.send(JSON.stringify({type:'view',view:v}));});
 await page.goto(`${base}/index.html#table?id=multirec1`);await page.locator('#cm-board').waitFor();
 return {page,context,errors,sent,feed:next=>socket.send(JSON.stringify({type:'view',view:next}))};
}
const shot=async(page,name)=>{if(process.env.UAT_SHOTS){mkdirSync(process.env.UAT_SHOTS,{recursive:true});await page.mouse.move(3,3);await page.screenshot({path:path.join(process.env.UAT_SHOTS,name+'.png')});}};
const acts=sent=>sent.filter(s=>s.type==='act');
const nextAct=async(sent,n)=>{for(let i=0;i<150 && acts(sent).length<n;i++)await new Promise(r=>setTimeout(r,20));return acts(sent)[n-1];};
const D='#cm-board-decision';
const text=async loc=>(await loc.innerText()).replace(/\s+/g,' ').trim();
async function reaches(page,loc,tag,what){
 await loc.scrollIntoViewIfNeeded();
 const r=await loc.boundingBox();ok(r && r.width>0 && r.height>0,`${tag}: ${what} is on screen`);
 const hit=await page.evaluate(([x,y,sel])=>{const el=document.elementFromPoint(x,y);return !!el && !!el.closest(sel);},[r.x+r.width/2,r.y+r.height/2,await loc.evaluate(el=>{el.dataset.reachProbe='1';return '[data-reach-probe="1"]';})]);
 await loc.evaluate(el=>delete el.dataset.reachProbe);
 ok(hit,`${tag}: a press on ${what} reaches it`);
}
const groupNames=page=>page.locator(`${D} .cm-flow-group-head .cm-flow-group-name`).allInnerTexts();
const group=(page,name)=>page.locator(`${D} .cm-flow-group`).filter({has:page.locator('.cm-flow-group-name',{hasText:new RegExp(`^${name}$`)})});
const names=async loc=>(await loc.allInnerTexts()).map(x=>x.trim());
const begin=async(page,state,card)=>{await page.locator(`[data-action=board-choose][data-card="${ids(state,card,ROB)[0]}"]`).first().click();};
const note=page=>text(page.locator(`${D} .cm-flow-slot-note`));
const sentTargets=(actions,a)=>actions[a.indices[0]].targets.map(g=>[].concat(g).map(t=>t.id));
try{
 for(const [mode,width,height] of [['focus',1440,900],['full',1440,900],['focus',1280,720]]){
  const tag=`${mode} ${width}x${height}`;
  /* 1 and 2: Seeds of Strength, the two ways, then Send all to one. */
  {
   const state=game('Seeds of Strength'),[bears]=ids(state,'Grizzly Bears',ROB),[treyOx]=ids(state,'Ironroot Ox',TREY);
   const {v,actions}=viewed(state,1);
   const {page,context,errors,sent}=await open(v,mode,width,height);
   await begin(page,state,'Seeds of Strength');
   const paths=page.locator(`${D} .cm-flow-path`);
   await paths.first().waitFor();
   eq(await paths.count(),2,`${tag}: two ways first`);
   eq([await text(paths.nth(0)),await text(paths.nth(1))],['⇉ Send all to one ×3','☰ Choose each'],`${tag}: Send all to one ×3, and Choose each`);
   eq(await page.locator(D).getAttribute('data-slots'),'3',`${tag}: the spell's three slots`);
   eq(await page.locator(`${D} .cm-flow-option`).count(),0,`${tag}: no recipient yet`);
   for(const i of [0,1])await reaches(page,paths.nth(i),tag,`way ${i}`);
   await shot(page,`multi-recipient-ways-${mode}-${width}`);
   await paths.nth(0).click();
   await page.locator(`${D} .cm-flow-group-head`).first().waitFor();
   eq(await groupNames(page),['You','Maya','Trey'],`${tag}: recipients under each player's name, yours first`);
   eq(await page.locator(`${D} .cm-flow-group-head .cm-flow-caret`).allInnerTexts(),['▾','▾','▾'],`${tag}: each name row has its caret, open`);
   eq(await page.locator(`${D} .cm-flow-group-head .cm-flow-group-n`).allInnerTexts(),['1','1','1'],`${tag}: and how many are under it`);
   eq(await names(group(page,'You').locator('.cm-flow-option')),['Grizzly Bears'],`${tag}: yours: your Bears, by name alone`);
   eq(await names(group(page,'Trey').locator('.cm-flow-option')),['Ironroot Ox'],`${tag}: Trey's Ox under Trey`);
   eq(await note(page),'⇉ All to one ×3',`${tag}: the list says all three go to the one picked`);
   eq(await page.locator(`${D} .cm-flow-all`).count(),0,`${tag}: no All remaining here`);
   const mayaHead=group(page,'Maya').locator('.cm-flow-group-head');
   await reaches(page,mayaHead,tag,"Maya's name row");
   await mayaHead.click();
   eq(await mayaHead.getAttribute('aria-expanded'),'false',`${tag}: Maya's row folded`);
   eq(await text(mayaHead.locator('.cm-flow-caret')),'▸',`${tag}: its caret points right`);
   eq(await group(page,'Maya').locator('.cm-flow-option').count(),0,`${tag}: her Ox is put away`);
   await shot(page,`multi-recipient-one-folded-${mode}-${width}`);
   await group(page,'Maya').locator('.cm-flow-caret').click();
   eq(await group(page,'Maya').locator('.cm-flow-option').count(),1,`${tag}: the caret brings it back`);
   await shot(page,`multi-recipient-one-list-${mode}-${width}`);
   const treys=group(page,'Trey').locator('.cm-flow-option');
   await reaches(page,treys.first(),tag,"Trey's Ox");
   await treys.first().click();
   const confirm=page.locator(`${D} [data-action=board-flow-confirm]`);
   await confirm.waitFor();
   const targetRows=page.locator(`${D} .cm-choice-review li[data-kind=target]`);
   eq(await names(targetRows),['Ironroot Ox · Trey','Ironroot Ox · Trey','Ironroot Ox · Trey'],`${tag}: the review shows Trey's Ox in all three slots`);
   await shot(page,`multi-recipient-one-review-${mode}-${width}`);
   await page.locator(`${D} [data-action=board-flow-back]`).click();
   await page.locator(`${D} .cm-flow-group-head`).first().waitFor();
   eq(await note(page),'⇉ All to one ×3',`${tag}: Back from the review: the one list again, not the ways`);
   eq(await page.locator(`${D} .cm-flow-path`).count(),0,`${tag}: no ways on it`);
   await page.locator(`${D} [data-action=board-flow-back]`).click();
   await paths.first().waitFor();
   eq(await paths.count(),2,`${tag}: Back from the list: the two ways`);
   await paths.nth(0).click();
   await group(page,'Trey').locator('.cm-flow-option').first().click();
   await confirm.click();
   const a=await nextAct(sent,1);
   ok(!!a,`${tag}: Confirm sends the cast`);
   eq(acts(sent).length,1,`${tag}: one action, one cast`);
   eq(actions[a.indices[0]].kind,'cast',`${tag}: a cast`);
   eq(sentTargets(actions,a),[[treyOx],[treyOx],[treyOx]],`${tag}: Trey's Ox in all three slots`);
   ok(!sentTargets(actions,a).flat().includes(bears),`${tag}: and not the Bears`);
   eq(errors,[],`${tag}: no page errors`);
   await context.close();
  }
  /* 2b: a slot only your creature may take: Send all to one lists only what can fill every slot. */
  {
   const state=game('Kin Nudge'),[bears]=ids(state,'Grizzly Bears',ROB);
   const {v,actions}=viewed(state,1);
   const {page,context,errors,sent}=await open(v,mode,width,height);
   await begin(page,state,'Kin Nudge');
   const paths=page.locator(`${D} .cm-flow-path`);
   await paths.first().waitFor();
   eq(await text(paths.nth(0)),'⇉ Send all to one ×2',`${tag}: your Bears may take both: the ways are asked`);
   await paths.nth(1).click();
   await page.locator(`${D} .cm-flow-group-head`).first().waitFor();
   eq(await groupNames(page),['You','Maya','Trey'],`${tag}: Choose each: every creature for the first slot`);
   await page.locator(`${D} [data-action=board-flow-back]`).click();
   await paths.nth(0).click();
   await page.locator(`${D} .cm-flow-group-head`).first().waitFor();
   eq(await groupNames(page),['You'],`${tag}: Send all to one: only yours, the one creature that can fill both`);
   eq(await names(page.locator(`${D} .cm-flow-option`)),['Grizzly Bears'],`${tag}: your Bears`);
   await page.locator(`${D} .cm-flow-option`).first().click();
   await page.locator(`${D} [data-action=board-flow-confirm]`).click();
   const a=await nextAct(sent,1);
   eq(sentTargets(actions,a),[[bears],[bears]],`${tag}: the Bears in both slots`);
   eq(errors,[],`${tag}: no page errors`);
   await context.close();
  }
  /* 3: Seeds of Strength, Choose each. */
  {
   const state=game('Seeds of Strength'),[bears]=ids(state,'Grizzly Bears',ROB),[mayaOx]=ids(state,'Ironroot Ox',MAYA);
   const {v,actions}=viewed(state,1);
   const {page,context,errors,sent}=await open(v,mode,width,height);
   await begin(page,state,'Seeds of Strength');
   const paths=page.locator(`${D} .cm-flow-path`);
   await paths.nth(1).click();
   await page.locator(`${D} .cm-flow-group-head`).first().waitFor();
   eq(await note(page),'☰ Recipient 1 of 3',`${tag}: Choose each: the first of three`);
   eq(await groupNames(page),['You','Maya','Trey'],`${tag}: grouped the same way`);
   eq(await page.locator(`${D} .cm-flow-all`).count(),0,`${tag}: no All remaining on one spell's slots`);
   await shot(page,`multi-recipient-each-list-${mode}-${width}`);
   await group(page,'Trey').locator('.cm-flow-group-head').click();
   eq(await group(page,'Trey').locator('.cm-flow-option').count(),0,`${tag}: Trey folded`);
   await group(page,'You').locator('.cm-flow-option').first().click();
   await page.waitForFunction(()=>/2 of 3/.test(document.querySelector('#cm-board-decision .cm-flow-slot-note')?.textContent || ''));
   eq(await note(page),'☰ Recipient 2 of 3',`${tag}: then the second`);
   eq(await group(page,'Trey').locator('.cm-flow-group-head').getAttribute('aria-expanded'),'false',`${tag}: Trey stays folded from slot to slot`);
   eq(await names(group(page,'You').locator('.cm-flow-option')),['Grizzly Bears'],`${tag}: the Bears may take the second too`);
   await page.locator(`${D} [data-action=board-flow-back]`).click();
   await page.waitForFunction(()=>/1 of 3/.test(document.querySelector('#cm-board-decision .cm-flow-slot-note')?.textContent || ''));
   eq(await note(page),'☰ Recipient 1 of 3',`${tag}: Back steps back a slot`);
   await page.locator(`${D} [data-action=board-flow-back]`).click();
   await paths.first().waitFor();
   eq(await paths.count(),2,`${tag}: Back from the first slot: the two ways`);
   await paths.nth(1).click();
   await group(page,'You').locator('.cm-flow-option').first().click();
   await page.waitForFunction(()=>/2 of 3/.test(document.querySelector('#cm-board-decision .cm-flow-slot-note')?.textContent || ''));
   await group(page,'Maya').locator('.cm-flow-option').first().click();
   await page.waitForFunction(()=>/3 of 3/.test(document.querySelector('#cm-board-decision .cm-flow-slot-note')?.textContent || ''));
   eq(await note(page),'☰ Recipient 3 of 3',`${tag}: then the third`);
   await reaches(page,group(page,'You').locator('.cm-flow-option').first(),tag,'your Bears for the third');
   await group(page,'You').locator('.cm-flow-option').first().click();
   const confirm=page.locator(`${D} [data-action=board-flow-confirm]`);
   await confirm.waitFor();
   eq(await names(page.locator(`${D} .cm-choice-review li[data-kind=target]`)),['Grizzly Bears · Rob','Ironroot Ox · Maya','Grizzly Bears · Rob'],`${tag}: the review, slot by slot`);
   await confirm.click();
   const a=await nextAct(sent,1);
   eq(sentTargets(actions,a),[[bears],[mayaOx],[bears]],`${tag}: Bears, Maya's Ox, Bears`);
   eq(errors,[],`${tag}: no page errors`);
   await context.close();
  }
  /* 4: another target creature: no question, straight to each. */
  {
   const state=game('Twin Nudge'),[bears]=ids(state,'Grizzly Bears',ROB),[treyOx]=ids(state,'Ironroot Ox',TREY);
   const {v,actions}=viewed(state,1);
   const {page,context,errors,sent}=await open(v,mode,width,height);
   await begin(page,state,'Twin Nudge');
   await page.locator(`${D} .cm-flow-group-head`).first().waitFor();
   eq(await page.locator(`${D} .cm-flow-path`).count(),0,`${tag}: different recipients required: no question`);
   eq(await note(page),'☰ Recipient 1 of 2',`${tag}: straight to the first of two`);
   eq(await groupNames(page),['You','Maya','Trey'],`${tag}: grouped under each player's name`);
   eq(await page.locator(`${D} .cm-flow-group-head .cm-flow-caret`).allInnerTexts(),['▾','▾','▾'],`${tag}: with the caret row`);
   await group(page,'Maya').locator('.cm-flow-group-head').click();
   eq(await group(page,'Maya').locator('.cm-flow-option').count(),0,`${tag}: Maya's row folds`);
   await group(page,'Maya').locator('.cm-flow-caret').click();
   eq(await group(page,'Maya').locator('.cm-flow-option').count(),1,`${tag}: and opens`);
   await shot(page,`multi-recipient-differ-list-${mode}-${width}`);
   await group(page,'You').locator('.cm-flow-option').first().click();
   await page.waitForFunction(()=>/2 of 2/.test(document.querySelector('#cm-board-decision .cm-flow-slot-note')?.textContent || ''));
   eq(await page.locator(`${D} .cm-flow-path`).count(),0,`${tag}: still no question`);
   eq(await group(page,'You').count(),0,`${tag}: the Bears, picked first, are not offered second`);
   eq(await groupNames(page),['Maya','Trey'],`${tag}: Maya's and Trey's left`);
   await group(page,'Trey').locator('.cm-flow-option').first().click();
   const confirm=page.locator(`${D} [data-action=board-flow-confirm]`);
   await confirm.waitFor();
   await confirm.click();
   const a=await nextAct(sent,1);
   eq(sentTargets(actions,a),[[bears],[treyOx]],`${tag}: the Bears, then Trey's Ox`);
   eq(errors,[],`${tag}: no page errors`);
   await context.close();
  }
  /* 5: up to two target creatures: the room's counted question, grouped with the caret row. */
  {
   const state=game('Pair Nudge');
   let {v,actions}=viewed(state,1);
   const {page,context,errors,sent,feed}=await open(v,mode,width,height);
   await begin(page,state,'Pair Nudge');
   await page.locator(`${D} [data-action=board-flow-confirm]`).click();
   const cast=actions[(await nextAct(sent,1)).indices[0]];
   applyAction(state,ROB,cast);
   eq(state.awaiting?.kind,'choose-targets',`${tag}: the room asks the counted targets`);
   ({v}=viewed(state,2));feed(v);
   const sections=page.locator('.cm-target-options .cm-target-group');
   await sections.first().waitFor();
   const heads=page.locator('.cm-target-group .cm-flow-group-head');
   eq((await names(heads.locator('.cm-flow-group-name'))).sort(),['Maya','Trey','You'],`${tag}: under each player's name`);
   eq(await heads.locator('.cm-flow-caret').allInnerTexts(),['▾','▾','▾'],`${tag}: each with its caret`);
   eq(await heads.locator('.cm-flow-group-n').allInnerTexts(),['1','1','1'],`${tag}: and its count`);
   const maya=sections.filter({has:page.locator('.cm-flow-group-name',{hasText:/^Maya$/})});
   const pick=maya.locator('button[data-action^=board-option]').first();
   await reaches(page,pick,tag,"Maya's Ox");
   await pick.click();
   await page.waitForFunction(()=>[...document.querySelectorAll('.cm-target-group')].some(s=>s.querySelector('.cm-flow-group-name')?.textContent==='Maya' && s.querySelector('[aria-pressed=true]')));
   await maya.locator('.cm-flow-group-head').click();
   eq(await maya.locator('.cm-flow-group-head').getAttribute('aria-expanded'),'false',`${tag}: Maya's row folds`);
   eq(await maya.locator('button[data-action^=board-option]').count(),0,`${tag}: her Ox put away`);
   await shot(page,`multi-recipient-counted-folded-${mode}-${width}`);
   await maya.locator('.cm-flow-caret').click();
   eq(await maya.locator('[aria-pressed=true]').count(),1,`${tag}: a folded section keeps its pick`);
   eq(errors,[],`${tag}: no page errors`);
   await context.close();
  }
 }
 console.log(`PASS board-multi-recipient: ${checks} checks`);
}finally{await close();}
