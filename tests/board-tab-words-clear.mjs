/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* NOTHING IS DRAWN OVER A DRAWER TAB'S WORD (ROB-767, December 28, 2026). The drawer buttons were once a small arrow and no word. They
   became tabs named Actions and Stack, and on a phone the old arrow was still drawn, in the middle of the word.

   The real board at three phone sizes and one desktop size, with the drawers shut and with each one open. Each tab's word is made
   see-through and the place where it stood is photographed: it must be one flat color, whatever would have drawn over it.

   UAT_SHOTS=<dir> writes a picture of each tab as a player sees it. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {openBrowser,ROOT} from './uat/browser-runner.mjs';
const {browser,base,stub,close}=await openBrowser({name:'board-tab-words-clear',flag:'GEOMETRY_REQUIRED'});
const sample=JSON.parse(readFileSync(path.join(ROOT,'docs/reference/replit-sample-views.json'),'utf8')).views[13];
const html=readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</head>','<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};const ok=(c,m)=>{assert.ok(c,m);checks++;};
async function sit(width,height){
 const context=await browser.newContext({viewport:{width,height},...(width<1000?{isMobile:true,hasTouch:true}:{}),reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(()=>{localStorage.setItem('cm-board-view','focus');localStorage.setItem('crankmagic-audio-muted','true');});
 const page=await context.newPage();page.setDefaultTimeout(15000);if(stub)await stub(page);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const v=structuredClone(sample);v.status='playing';
 const table={tableId:'tabwords01',phase:'playing',matchId:v.matchId,away:[],blockers:[],youAreHost:true,rules:{},seats:v.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===v.seat?'human':'ai',you:p.playerId===v.seat,occupied:true,ready:true,mat:'felt'}))};
 await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:'rob@example.com'}}));
 await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
 await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
 await page.routeWebSocket(/\/api\/tables\/tabwords01\/connect$/,s=>{s.send(JSON.stringify({type:'view',view:v}));});
 await page.goto(`${base}/index.html#table?id=tabwords01`);await page.locator('#cm-board').waitFor();
 await page.evaluate(()=>document.fonts.ready);
 return {page,context,errors};
}
const TABS=[['Actions','board-stage-rail'],['Stack','board-stage-side']];
/* How many colors are in the picture of this box. */
const colors=async(page,clip)=>{const png=(await page.screenshot({clip})).toString('base64');return page.evaluate(async b64=>{
 const bits=await createImageBitmap(new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],{type:'image/png'})),c=new OffscreenCanvas(bits.width,bits.height).getContext('2d');c.drawImage(bits,0,0);
 const d=c.getImageData(0,0,bits.width,bits.height).data,seen=new Set();for(let i=0;i<d.length;i+=4)seen.add(d.slice(i,i+3).join());return seen.size;},png);};
const clear=async(page,at)=>{for(const [word,action] of TABS){
 const tab=page.locator(`[data-action=${action}].cm-drawer-tab`),label=tab.locator('.cm-tab-label');
 eq(await label.innerText(),word,`${at}: the tab says ${word}`);
 const b=await label.boundingBox(),clip={x:Math.ceil(b.x),y:Math.ceil(b.y),width:Math.floor(b.width)-1,height:Math.floor(b.height)-1};
 ok(clip.width>8 && clip.height>8,`${at}: ${word} has room to be read`);
 if(process.env.UAT_SHOTS){mkdirSync(process.env.UAT_SHOTS,{recursive:true});await tab.screenshot({path:path.join(process.env.UAT_SHOTS,`tab-${at}-${word}.png`.replace(/[^\w.-]+/g,'-'))});}
 ok(await colors(page,clip)>1,`${at}: the picture of ${word} holds the word`);
 await label.evaluate(el=>{el.style.color='transparent';});
 eq(await colors(page,clip),1,`${at}: nothing but ${word} is drawn where ${word} stands`);
 await label.evaluate(el=>{el.style.color='';});}};
try{
 for(const [width,height,phone] of [[320,568,true],[390,844,true],[844,390,true],[1280,800,false]]){
  const {page,context,errors}=await sit(width,height),at=`${width}x${height}`;
  eq(await page.locator('.cm-board').getAttribute('data-phone')!==null,phone,`${at}: ${phone?'a phone':'not a phone'}`);
  const open=()=>page.evaluate(()=>[...document.querySelectorAll('.cm-drawer-tab:not(.cm-stage-chat)')].map(el=>el.getAttribute('aria-expanded')==='true'));
  const set=async want=>{for(let i=0;i<2;i++)if((await open())[i]!==want[i]){await page.locator(`[data-action=${TABS[i][1]}].cm-drawer-tab`).click();await page.waitForTimeout(150);}eq(await open(),want,`${at}: the drawers are as asked`);};
  await set([false,false]);await clear(page,`${at} shut`);
  await set([true,false]);await clear(page,`${at} Actions open`);
  await set([false,true]);await clear(page,`${at} Stack open`);
  eq(errors,[],`${at}: no page errors`);await context.close();}
 console.log(`board-tab-words-clear: ${checks} checks passed`);
}finally{await close();}
