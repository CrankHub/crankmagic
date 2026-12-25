/* TRIAL ONLY (ROB-671). Runs first on the page: reads which ground to draw from the address, sets the view this device
   opens in, and puts a small speed readout on screen.
     ?ground=engine|page|today   &tilt=52   &reach=.5   &hud=0 (no readout)   &paused=1 (motion held, for stills) */
(() => {
  const q = new URLSearchParams(location.search), mode = ["engine", "page", "today"].includes(q.get("ground")) ? q.get("ground") : "engine";
  const tilt = q.get("tilt") || "52", reach = q.get("reach") || ".5";
  try {
    localStorage.setItem("cm-board-view", "full"); localStorage.setItem("crankmagic-audio-muted", "true"); localStorage.setItem("cm-stage-reach-v1", reach);
    for (const key of ["cm-board-tilt-v4", "cm-board-tilt-v5"]) localStorage.setItem(key, tilt);
    if (q.get("res")) localStorage.setItem("cm-stage-resolution", q.get("res")); else localStorage.removeItem("cm-stage-resolution");   /* the Graphics resolution setting: unset is the board's default, 150% on a graphics card */
  } catch {/* no storage: the board's own defaults */}
  globalThis.__T = mode === "today" ? null : {mode, sy: .355, rear: .19, margin: 150, stream: 90, sw: 54, gx: 700, gy: 520, gy2: 520};
  globalThis.__trialMode = mode;
  /* no offline cache for the trial: the page's registration is left pending, so nothing is cached and nothing is reported */
  try {if (globalThis.ServiceWorkerContainer) ServiceWorkerContainer.prototype.register = () => new Promise(() => {});} catch {/* as the browser has it */}
  globalThis.__trialPaused = q.get("paused") === "1";
  document.documentElement.classList.add("trial", `trial-${mode}`);

  /* what draws the 3D canvas here: the graphics card's name, or a software renderer's */
  const renderer = (() => {
    try {
      const c = document.createElement("canvas"), gl = c.getContext("webgl2") || c.getContext("webgl"), x = gl && gl.getExtension("WEBGL_debug_renderer_info");
      const name = gl ? String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "none";
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      return name;
    } catch {return "unknown";}
  })();
  const software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
  globalThis.__trialRenderer = {name: renderer, software};

  /* frame pacing: the time between one screen refresh the page was given and the next */
  const recent = [];
  let last = 0;
  const beat = (t) => {if (last) {recent.push(t - last); if (recent.length > 180) recent.shift();} last = t; requestAnimationFrame(beat);};
  requestAnimationFrame(beat);
  const stats = (list) => {const d = [...list].sort((a, b) => a - b), at = (k) => Math.round(d[Math.min(d.length - 1, Math.floor(d.length * k))] * 10) / 10; return {frames: d.length, median: at(.5), p95: at(.95), worst: at(1)};};
  /** Measure `count` frames from now: median, 95th percentile and worst frame time in ms, long tasks, and what drew them. */
  globalThis.__trialPerf = async (count = 300) => {
    const longs = [], obs = new PerformanceObserver((l) => longs.push(...l.getEntries().map((e) => Math.round(e.duration))));
    try {obs.observe({entryTypes: ["longtask"]});} catch {/* not supported: none reported */}
    const d = []; let prev = 0;
    await new Promise((done) => {const f = (t) => {if (prev) d.push(t - prev); prev = t; if (d.length < count) requestAnimationFrame(f); else done();}; requestAnimationFrame(f);});
    obs.disconnect();
    const s = stats(d), g = globalThis.CrankStage?.diagnostics?.()?.graphics, engine = performance.getEntriesByType("resource").find((e) => e.name.includes("vendor/babylon.js"));
    return {mode, ...s, fps: Math.round(10000 / s.median) / 10, longTasks: longs, renderer, software, canvas: g?.canvas ?? null, resolution: g?.resolution ?? null, pixelRatio: devicePixelRatio,
      window: [innerWidth, innerHeight], domNodes: document.querySelectorAll("*").length, engineFileMs: engine ? Math.round(engine.duration) : null, land: globalThis.__trialInfo?.() ?? null};
  };

  if (q.get("hud") === "0") return;
  addEventListener("DOMContentLoaded", () => {
    const hud = document.createElement("div"); hud.id = "trial-hud";
    const names = {engine: "Engine landscape", page: "Page-element landscape", today: "Today's board"};
    hud.innerHTML = `<b></b><span></span><i>${software ? "no graphics card in use" : renderer.replace(/^ANGLE \(|\)$/g, "").split(",").slice(0, 2).join(",").slice(0, 64)}</i><nav>${Object.keys(names).map((k) => `<a data-ground="${k}"${k === mode ? ' aria-current="true"' : ""} href="#">${names[k]}</a>`).join("")}</nav>`;
    hud.querySelector("b").textContent = `Trial: ${names[mode]}`;
    hud.addEventListener("click", (ev) => {
      const a = ev.target.closest("a[data-ground]"); if (!a) return;
      ev.preventDefault();
      const next = new URLSearchParams(location.search), now = document.querySelector('[data-stage-camera="tilt"]')?.value;
      next.set("ground", a.dataset.ground); if (now) next.set("tilt", now);
      location.href = `${location.pathname}?${next}${location.hash}`;
    });
    document.body.append(hud);
    const out = hud.querySelector("span");
    setInterval(() => {if (recent.length < 20) return; const s = stats(recent.slice(-120)); out.textContent = `${Math.round(1000 / s.median)} frames a second · slowest frame ${Math.round(s.worst)} ms`;}, 500);
  });
})();
