/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* THE QUICK CAST UNDER YOUR OWN PILE'S CARD IS REACHED BY THE MOUSE (ROB-780; found in a game on staging, December 29, 2026). In the Playmat
   view the quick tab hangs under its card (Rob: "under each of the user's mat cards"). Under a pile's card it was cut off by the pile until
   the card had been clicked, it went as the pointer crossed the pile's foot (the count and the list's button), and the mat's edge lay over
   it. A real engine game behind the real board; the pointer walks from the card to the button a few px at a time, with nothing clicked
   before, along paths from the card's left, middle and right.

   UAT_SHOTS=<dir> writes the pictures; REACH_PART=1 to 4 runs one part of four (they share nothing). */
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
const {browser,base,stub,close}=await openBrowser({name:'board-cast-in-reach',flag:'GEOMETRY_REQUIRED'});
const catalog=loadCardIndex();
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};const ok=(c,m)=>{assert.ok(c,m);checks++;};
/* What a new match turns on (game/room/table.mjs), so untapped lands pay for a cast from the graveyard. */
const NEW_MATCH={pooledTaps:true,xTaps:true,abilityTaps:true,abilityManaTaps:true,permittedTaps:true,flashbackTaps:true,escapeTaps:true,pricedTaps:true,hybridTaps:true,phyrexianTaps:true,alternativeTaps:true,convokeTaps:true};
/* Your turn with four lands, and Squee, the Immortal on top of the pile ("You may cast this card from your graveyard or from exile."), or your commander. */
const game=zone=>runScenario({name:'Cast in reach',seats:4,...NEW_MATCH,setup:[{seat:0,zone:'battlefield',cards:['Mountain','Mountain','Mountain','Mountain']},{seat:0,zone,cards:[...(zone==='command'?[]:['Forest']),'Squee, the Immortal']}],steps:[]},catalog.definition,{}).state;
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
async function sit(state,{mode='focus',width=1440,height=900,foes=null}={}){
 const context=await browser.newContext({viewport:{width,height},...(width<500?{isMobile:true,hasTouch:true}:{}),reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(([mode,foes])=>{localStorage.setItem('cm-board-view',mode);localStorage.setItem('crankmagic-audio-muted','true');if(foes)for(const k of ['cm-board-opponents-v1','cm-board-opponent-cards-v1'])localStorage.setItem(k,foes);},[mode,foes]);
 const page=await context.newPage();page.setDefaultTimeout(45000);if(stub && process.env.UAT_ART!=='live')await stub(page);
 const errors=[],sent=[];let revision=1,now=viewed(state,revision),failed=null,wire=null;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 const v=now.v,table={tableId:'castreach1',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===0?'human':'ai',you:p.playerId===0,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 const show=()=>{now=viewed(state,++revision);wire.send(JSON.stringify({type:'view',view:now.v}));};
 await page.routeWebSocket(/\/api\/tables\/castreach1\/connect$/,s=>{wire=s;
  s.onMessage(m=>{const said=JSON.parse(m);if(!['act','cancel'].includes(said.type))return;sent.push(said);
   try{if(said.type==='cancel')cancelAwaiting(state);else if(state.awaiting)resolveAwaiting(state,said.indices);else applyAction(state,0,now.actions[said.indices[0]]);}catch(error){failed=error;return;}
   show();});
  s.send(JSON.stringify({type:'view',view:now.v}));});
 await page.goto(`${base}/index.html#table?id=castreach1`);await page.locator('#cm-board').waitFor();await page.waitForTimeout(400);
 /* Where a pointer finds it: a hit test first, since Playwright's own click scrolls a clipped control into reach. */
 const spot=async at=>{const el=(typeof at==='string'?page.locator(at):at).first();await el.waitFor();await el.evaluate(n=>n.scrollIntoView({block:'nearest'}));
  return el.evaluate(n=>{const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,on=document.elementFromPoint(x,y);return {x,y,hit:n===on || n.contains(on),what:n.getAttribute('aria-label') || n.innerText};});};
 const press=async(at,{twice=false}={})=>{const p=await spot(at);ok(p.hit,`${mode} ${width}: "${p.what}" is on top where it is pressed`);
  if(width<500)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y,twice?{clickCount:2,delay:20}:{});
  await page.waitForTimeout(150);if(failed)throw failed;};
 return {page,context,errors,sent,press,spot,show};
}
const shot=async(page,name)=>{if(process.env.UAT_SHOTS){mkdirSync(process.env.UAT_SHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.UAT_SHOTS,name+'.png')});}};
const LIST='#cm-pile-list',pileOf=zone=>`#cm-board .cm-mat[data-seat="0"] .cm-board-pile[data-zone=${zone}]`,onStack=state=>state.stack.map(x=>state.objects[x.cardId]?.card);
const box=(t,sel)=>t.page.locator(sel).first().evaluate(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};});
/* What a press at this point would land on, and whether it can be seen. */
const under=(t,[x,y])=>t.page.evaluate(([x,y])=>{const n=document.elementFromPoint(x,y),tab=n?.closest('.cm-quick-drawer');
 return n?.closest('.cm-quick-do')?(Number(getComputedStyle(tab).opacity)>.9?'Cast':'Cast, unseen'):n?.closest('.cm-pile-open')?'the list button':n?.closest('.cm-bcard')?'the card':n?.className || n?.tagName;},[x,y]);
const away=async(t,c)=>{await t.page.mouse.move(c.x-250,c.y+c.h*.4);await t.page.waitForTimeout(60);};
/* A few px at a time, each a real pointer event. */
const walk=async(t,a,b,{step=4,wait=0}={})=>{await t.page.mouse.move(...a);await t.page.waitForTimeout(120);const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step);
 for(let k=1;k<=n;k++){await t.page.mouse.move(a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n);if(wait)await t.page.waitForTimeout(wait);}await t.page.waitForTimeout(40);};
async function reached(mode,[width,height],zone){
 const at=`${mode} ${width}x${height}, ${zone}`,state=game(zone),t=await sit(state,{mode,width,height}),{page}=t;
 const c=await box(t,`${pileOf(zone)} .cm-bcard[data-card]`),q=await box(t,`${pileOf(zone)} .cm-quick-do`),from=fx=>[c.x+c.w*fx,c.y+c.h*.35],to=(tx,ty)=>[q.x+q.w*tx,q.y+q.h*ty];
 if(mode==='focus')ok(q.y>=c.y+c.h-1,`${at}: the button hangs under the card, never over it`);
 const got=[];for(const fx of [.15,.5,.85])for(const [tx,ty] of [[.2,.7],[.8,.3]]){await away(t,c);await walk(t,from(fx),to(tx,ty));got.push(await under(t,to(tx,ty)));}
 eq(got,Array(6).fill('Cast'),`${at}: every path from the card reaches Cast, with nothing clicked first`);
 await away(t,c);await walk(t,from(.5),to(.5,.5),{step:2,wait:15});eq(await under(t,to(.5,.5)),'Cast',`${at}: and a slow one`);
 if(zone!=='command'){                                                    /* the list's button on the way is still its own, and after its list the way is the same */
  const o=await box(t,`${pileOf(zone)} .cm-pile-open`),mid=[o.x+o.w/2,o.y+o.h/2];await away(t,c);await walk(t,from(.5),mid);eq(await under(t,mid),'the list button',`${at}: the list's button is there on the way`);
  if(mode==='focus')eq(await page.locator(`${pileOf(zone)} .cm-quick-drawer`).evaluate(n=>[getComputedStyle(n).opacity,getComputedStyle(n).pointerEvents]),['1','auto'],`${at}: with Cast still under it`);
  await page.mouse.down();await page.mouse.up();await page.waitForTimeout(200);eq([await page.locator(LIST).count(),t.sent.length],[1,0],`${at}: and pressed it opens the list`);
  await page.keyboard.press('Escape');await away(t,c);await walk(t,from(.3),to(.7,.5));eq(await under(t,to(.7,.5)),'Cast',`${at}: the list closed, Cast is reached as before`);}
 /* Gone when nothing points at the pile, and the mat's edge is its own again. */
 await page.evaluate(()=>document.activeElement?.blur());await away(t,c);eq(await page.locator(`${pileOf(zone)} .cm-quick-drawer`).evaluate(n=>getComputedStyle(n).opacity),'0',`${at}: pointed at no more, it is gone`);
 if(mode==='focus' && zone==='graveyard')ok(await page.evaluate(()=>{const h=document.querySelector('#cm-board .cm-mat-handle[data-edge=s]');const r=h.getBoundingClientRect();return document.elementFromPoint(r.x+r.width*.9,r.y+r.height/2)===h && getComputedStyle(h).pointerEvents!=='none';}),`${at}: and the mat's edge can be dragged`);
 await walk(t,from(.7),to(.5,.5));await shot(page,`reach-${mode}-${width}-${zone}`);await page.mouse.down();await page.mouse.up();await page.waitForTimeout(400);
 const go=page.locator('.cm-required-popup .v-button.primary');if(await go.count())await t.press(go);
 eq([onStack(state),await page.locator(LIST).count()],[['Squee, the Immortal'],0],`${at}: one click there casts`);eq(t.errors,[],`${at}: no page errors`);await t.context.close();
}
const PARTS=[
 async()=>{for(const zone of ['exile','graveyard'])await reached('focus',[1440,900],zone);},
 async()=>{for(const zone of ['exile','graveyard'])await reached('focus',[1280,720],zone);},
 async()=>{for(const zone of ['exile','graveyard'])await reached('focus',[1920,1080],zone);},
 async()=>{await reached('focus',[1440,900],'command');for(const zone of ['exile','graveyard'])await reached('full',[1440,900],zone);}];
try{
 const only=Number(process.env.REACH_PART) || 0;
 for(const [i,part] of PARTS.entries())if(!only || only===i+1)await part();
}finally{await close();}
console.log(`board-cast-in-reach: ${checks} checks passed`);
