/* THE TABLE'S GRAPHICS (Rob, 2026-10-25): "I also want to increase the game's resolution dramatically. I'd like this to be
   an option in settings. The lava background shouldn't be so zoomed in by default either ... the table material/skin looks
   like an 8-bit graphic. I want 32-bit graphics in this game as a minimum" and "the skin on the tables should have much
   more detail to them; look like a more realistic cartoon."

     1. Resolution: 150% of the screen's pixels by default where a graphics card draws (100% where the browser draws WebGL
        in software, as here), the canvas really drawn at that many pixels (it had been drawn at 1x whatever the scaling
        said); dithered.
     2. The setting, in the table's Settings window: 50% to 200%, previewed as it moves, put back by Cancel, kept by its
        change and Save, and still there after a reload; and in Settings › Play, with the same value.
     The backdrop video (3), and every table design's skins painted off the page (4, 5), went with the rooms and the
     table designs (ROB-705; Rob, 2026-12-26: remove them). The resolution is now drawn over a landscape, the engine
     drawing it as a graphics card would (cm-stage-land-draw). */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, openSettings,ROOT} from "./uat/browser-runner.mjs";
const {browser,base,stub,close}=await openBrowser({name:"board-graphics",flag:"GEOMETRY_REQUIRED"});
const sample=JSON.parse(readFileSync(path.join(ROOT,"docs/reference/replit-sample-views.json"),"utf8")).views[13];
const html=readFileSync(path.join(ROOT,"index.html"),"utf8").replace("</head>",'<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const table={tableId:"gfxfixture01",phase:"playing",matchId:sample.matchId,away:[],blockers:[],rules:{},seats:sample.state.players.map(p=>({seatId:p.playerId,name:p.name,kind:p.playerId===sample.seat?"human":"ai",you:p.playerId===sample.seat,occupied:true}))};
let checks=0;
const ok=(c,m)=>{assert.ok(c,m);checks++};
const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++};
const context=await browser.newContext({viewport:{width:1830,height:830},reducedMotion:"reduce",serviceWorkers:"block"});
/* 3D on the default landscape, drawn by the engine (this browser draws in software, where it would otherwise be its still). */
await context.addInitScript(()=>{if(location.protocol!=="about:"&&!sessionStorage.getItem("gfx-started")){sessionStorage.setItem("gfx-started","1");localStorage.setItem("cm-board-view","full");localStorage.setItem("crankmagic-audio-muted","true");localStorage.setItem("cm-stage-land-draw","engine");}});
const page=await context.newPage();if(stub)await stub(page);
const errors=[];page.on("pageerror",x=>errors.push(x.message));
await page.route(`${base}/index.html*`,r=>r.fulfill({contentType:"text/html",body:html}));
await page.route(`${base}/api/me`,r=>r.fulfill({json:{email:"gfx@example.com"}}));
await page.route(`${base}/api/library**`,r=>r.fulfill({json:{head:null}}));
await page.route(`${base}/api/tables**`,r=>r.fulfill({json:{table,now:Date.now()}}));
await page.routeWebSocket(/\/api\/tables\/gfxfixture01\/connect$/,ws=>{ws.send(JSON.stringify({type:"view",view:sample}));});
/* A fresh page each time (the same address with only its hash would not load again). */
const open=async()=>{await page.goto("about:blank");await page.goto(`${base}/index.html#table?id=gfxfixture01`);await page.locator('.cm-stage-region[data-renderer="webgl"]').waitFor({timeout:60000});};
const gfx=()=>page.evaluate(()=>CrankStage.diagnostics().graphics);
const ratioNow=async()=>{const g=await gfx();return Math.round(g.canvas[0]/g.css[0]*100)/100;};
/* The ratio once it has settled (a window's close event, a redraw), up to two seconds. */
const ratio=async(want)=>{let r=await ratioNow();for(let i=0;want!==undefined&&r!==want&&i<20;i++){await page.waitForTimeout(100);r=await ratioNow();}return r;};
try{
  /* 1. The default. */
  await open();
  let g=await gfx();
  ok(!!(await page.evaluate(()=>CrankStage.diagnostics().land)),"3D draws the landscape: no table to build");
  if(process.env.UAT_SHOTS) {await page.mouse.move(3,3);await page.waitForTimeout(350);await page.screenshot({path:path.join(process.env.UAT_SHOTS,"r4-study-babylon-1830.png")});}
  eq(g.resolution,g.software?100:150,`the default resolution is 150% of the screen's pixels where a graphics card draws, 100% where the browser draws in software (here: ${g.software?"software":"a graphics card"}, ${g.resolution}%)`);
  /* The rest at 150%, the default a graphics card gets. */
  await page.evaluate(()=>localStorage.setItem("cm-stage-resolution","150"));await open();g=await gfx();
  eq(await ratio(1.5),1.5,`and the canvas is drawn at it: ${g.canvas.join("×")} for a ${g.css.join("×")} stage`);
  ok(g.dither,"dithered, so smooth light does not band");

  /* 2. The table's Settings window. */
  /* Settings' sections run down its left (Rob, 2026-10-26): Graphics resolution is under Video. */
  const video=()=>page.locator("#cm-dialog [role=tab][data-tab=video]").click();
  await page.locator("[data-action=board-table-menu]").click();await page.locator("#cm-table-menu [data-action=board-tools]").click();await video();
  const slider=page.locator("#cm-board-tools [data-stage-resolution]");
  await slider.waitFor();
  eq([await slider.getAttribute("min"),await slider.getAttribute("max"),await slider.inputValue()],["50","200","150"],"Settings has Graphics resolution, 50% to 200%, at 150%");
  await slider.evaluate(el=>{el.value="200";el.dispatchEvent(new Event("input",{bubbles:true}));});
  eq(await ratio(2),2,"dragged to 200%, the table is drawn at twice the screen's pixels at once");
  eq(await page.evaluate(()=>localStorage.getItem("cm-stage-resolution")),"150","a preview is not kept");
  await page.locator(".cm-play-settings-foot [data-action=close]").click();
  eq(await ratio(1.5),1.5,"Cancel puts it back");
  await page.locator("[data-action=board-table-menu]").click();await page.locator("#cm-table-menu [data-action=board-tools]").click();await video();
  await slider.evaluate(el=>{el.value="50";el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));});
  eq(await ratio(.5),.5,"at its least, 50%: half the screen's pixels");
  await slider.evaluate(el=>{el.value="100";el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));});
  eq((await page.locator("#cm-board-tools [data-stage-resolution] + output").innerText()).trim(),"100%","its reading follows it");
  await page.locator("[data-action=board-settings-save]").click();
  eq([await ratio(1),await page.evaluate(()=>localStorage.getItem("cm-stage-resolution"))],[1,"100"],"Save keeps 100%, on this device");
  await open();
  eq(await ratio(1),1,"and a reload draws at it");
  await page.goto(`${base}/index.html#decks`);
  await openSettings(page,"gameplay");
  const there=page.locator(".cm-set-dialog [data-stage-resolution]");await there.waitFor({timeout:20000});
  eq(await there.inputValue(),"100","Settings › Play has the same slider, at the kept value");
  await page.evaluate(()=>localStorage.setItem("cm-stage-resolution","150"));

  /* Kept at 200%, a fresh page draws at twice the screen's pixels. */
  await page.evaluate(()=>localStorage.setItem("cm-stage-resolution","200"));
  await open();
  eq(await ratio(2),2,"at 200% the stage is drawn at twice the screen's pixels");
  eq(errors,[],"no page errors");
  console.log(`board-graphics: ${checks} checks passed — the stage drawn at 150% of the screen's pixels by default, 50% to 200% in Settings, previewed, put back and kept, over the landscape.`);
}finally{await context.close();await close();}
