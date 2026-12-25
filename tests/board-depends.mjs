/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* THE COUNT A CARD TURNS ON, AND WHETHER IT IS A CREATURE NOW (ROB-690; Rob, 2026-12-24: "we should have a counter on things that
   require devotion and similar. For example, Purphoros, God of the Forge. And we should have a small print saying whether it's a
   creature or not"). A real engine game, drawn in Focus and 3D: Purphoros shows his red devotion of the five he needs and that he is
   not a creature; at five he shows that he is, with his power and toughness, and Illusionist's Bracers can go on him; a card that
   counts artifacts shows its count without a symbol; a plain creature shows neither. What is printed fits its card.
   GEOMETRY_REQUIRED=1 refuses a missing browser. UAT_SHOTS=<folder> keeps pictures. */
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
const {browser,base,stub,close}=await openBrowser({name:'board-depends',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};const ok=(c,m)=>{assert.ok(c,m);checks++;};
const creature=(manaCost,power=2,toughness=2)=>({types:['Creature'],power,toughness,manaCost});
const fixtures={'Grizzly Bears':creature('{1}{G}'),'Hill Giant':creature('{3}{R}',3,3),'Red Four':{types:['Enchantment'],manaCost:'{R}{R}{R}{R}'}};
const PURPHOROS='Purphoros, God of the Forge',BRACERS="Illusionist's Bracers";
const game=more=>runScenario({name:'What it turns on',pooledTaps:true,setup:[{seat:0,zone:'battlefield',cards:[PURPHOROS,'Ardent Recruit','Grizzly Bears',BRACERS,'Mountain','Mountain','Mountain',...more]},{seat:1,zone:'battlefield',cards:['Forest']}],
 steps:[{tap:'Mountain'},{tap:'Mountain'},{tap:'Mountain'}]},catalog.definition,fixtures).state;
function viewed(state,revision){
 const v=structuredClone(sample);v.revision=revision;v.seat=0;v.state=projectFor(state,0);v.status='playing';
 const actions=state.awaiting?null:legalActions(state,0);
 const choice=awaitingChoice(state) || {id:`priority:${revision}`,kind:'priority',mode:'one',min:1,max:1,options:actions.map((a,index)=>({index,label:a.label || a.kind,cardId:a.objectId,act:a.kind}))};
 v.decision=describeDecision(state,choice,actions,v.state);
 if(state.awaiting)v.decision.cancel={way:'back-out'};
 return {v,actions};
}
async function open(v,mode,{width=1440,height=900}={}){
 const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(mode=>{localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');localStorage.setItem('cm-stage-rail','shut');},mode);
 const page=await context.newPage();page.setDefaultTimeout(60000);if(stub)await stub(page);
 const errors=[],sent=[];let socket,now=v;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const table={tableId:'depends01',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===0?'human':'ai',you:p.playerId===0,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 await page.routeWebSocket(/\/api\/tables\/depends01\/connect$/,s=>{socket=s;s.onMessage(m=>sent.push(JSON.parse(m)));s.send(JSON.stringify({type:'view',view:now}));});
 const settle=async(ms=250)=>{await page.waitForTimeout(ms);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
 const ready=async()=>{await page.locator('#cm-board .cm-mat.is-you [data-arrange-card]').first().waitFor();if(mode==='full')await page.locator('[data-engine=babylon][data-renderer=webgl]').waitFor();await settle(500);};
 await page.goto(`${base}/index.html#table?id=depends01`);await ready();
 return {page,context,errors,sent,settle,feed:async next=>{now=next;socket.send(JSON.stringify({type:'view',view:next}));await settle();},reload:async()=>{await page.reload();await ready();}};
}
const shot=async(page,name)=>{if(process.env.UAT_SHOTS){mkdirSync(process.env.UAT_SHOTS,{recursive:true});const r=await page.locator('#cm-board .cm-mat.is-you .cm-board-field').boundingBox();await page.screenshot({path:path.join(process.env.UAT_SHOTS,name+'.png')});await page.screenshot({path:path.join(process.env.UAT_SHOTS,name+'-near.png'),clip:{x:r.x,y:r.y,width:Math.min(r.width,420),height:Math.min(r.height,240)}});}};
try{
 for(const mode of ['focus','full']){
  const w=mode+': ',few=game([]),id=(state,name)=>Object.values(state.objects).find(o=>o.card===name).id;
  const {page,context,errors,feed}=await open(viewed(few,1).v,mode);
  const card=name=>page.locator(`#cm-board .cm-mat.is-you .cm-bcard[data-card="${id(few,name)}"]`);
  const says=async name=>({gauge:await card(name).locator('.is-gauge').allInnerTexts(),kind:await card(name).locator('.is-kind').allInnerTexts(),pt:await card(name).locator('.cm-bcard-pt').count(),label:await card(name).getAttribute('aria-label')});
  /* What is printed is inside its card and not cut short. */
  const fits=async name=>card(name).evaluate(el=>{const c=el.getBoundingClientRect();return [...el.querySelectorAll('.is-gauge,.is-kind')].every(m=>{const r=m.getBoundingClientRect();return r.width>0 && m.scrollWidth<=m.clientWidth+1 && r.left>=c.left-1 && r.right<=c.right+1 && r.top>=c.top-1 && r.bottom<=c.bottom+1;});});
  let p=await says(PURPHOROS);
  eq([p.gauge.map(t=>t.trim()),p.kind,p.pt],[['1 of 5'],['Not a creature'],0],w+'Purphoros at one red devotion shows 1 of 5, that he is not a creature, and no power and toughness');
  ok(await card(PURPHOROS).locator('.is-gauge .cm-mana').count()===1,w+'with the red mana symbol');
  ok(/devotion to red 1 of 5, not a creature now/.test(p.label),w+`and his name says both (${p.label})`);
  const a=await says('Ardent Recruit');eq([a.gauge.map(t=>t.trim()),a.kind],[['1 of 3'],[]],w+'Ardent Recruit shows the artifacts it counts, and needs no word on being a creature');
  const b=await says('Grizzly Bears');eq([b.gauge,b.kind],[[],[]],w+'a plain creature shows neither');
  await shot(page,`depends-few-${mode}`);
  ok(await fits(PURPHOROS) && await fits('Ardent Recruit'),w+'what is printed is inside the card, whole');
  const many=game(['Red Four']);eq(id(many,PURPHOROS),id(few,PURPHOROS),'the same Purphoros');
  const next=viewed(many,2);await feed(next.v);
  p=await says(PURPHOROS);
  eq([p.gauge.map(t=>t.trim()),p.kind,p.pt],[['5 of 5'],['Creature'],1],w+'at five he shows 5 of 5, that he is a creature, and his power and toughness');
  eq(await card(PURPHOROS).locator('.is-gauge.is-met').count(),1,w+'and the count is marked as reached');
  ok(await fits(PURPHOROS),w+'still inside the card, whole');
  ok(next.actions.some(x=>x.objectId===id(many,BRACERS) && x.targets?.[0]?.id===id(many,PURPHOROS)),w+"and Illusionist's Bracers can be attached to him");
  ok(!viewed(few,1).actions.some(x=>x.objectId===id(few,BRACERS) && x.targets?.[0]?.id===id(few,PURPHOROS)),w+'which they could not before');
  await shot(page,`depends-many-${mode}`);
  eq(errors,[],w+'no page errors');await context.close();
 }
 console.log(`board-depends: ${checks} checks passed -- in Focus and 3D a card that turns on a count shows how many it has of how many it needs, and one that is a creature only part of the time says which it is now.`);
}finally{await close();}
