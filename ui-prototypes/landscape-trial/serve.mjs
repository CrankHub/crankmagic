/* TRIAL ONLY (ROB-671, the landscape idea). A local server that plays one sample game position on the Play board's 3D
   view without the test harness, so the trial runs in any browser on this PC, with the graphics card.

     node ui-prototypes/landscape-trial/serve.mjs [--port 4317] [--index 30] [--repo <another checkout>]

   Open  http://crankmagic.localhost:<port>/index.html?ground=engine#table?id=landscape01
     ground=engine   the 3D engine draws the land, the stream and the trees (this trial)
     ground=page     the first trial: the land as page elements
     ground=today    the board as it is today (table and room video)
   Nothing in the repository is changed: the stage script is patched as it is served, and every patch is gated on
   globalThis.__T, which ground=today leaves unset. The game is a still position: nothing answers a move. */
import {createServer} from "node:http";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {readFile} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";

const args = process.argv.slice(2), opt = (name, fallback = "") => {const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1] ?? fallback;};
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = opt("repo") ? path.resolve(opt("repo")) : path.resolve(HERE, "..", ".."), PORT = Number(opt("port", "4317"));
const TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".webm": "video/webm", ".mp3": "audio/mpeg", ".ico": "image/x-icon"};

/* the stage script, patched; each anchor must be found exactly as many times as expected */
function stageScript() {
  let stage = readFileSync(path.join(ROOT, "crankmagic-stage.js"), "utf8");
  const swap = (from, to, count = 1) => {const n = stage.split(from).length - 1; if (n !== count) throw new Error(`patch anchor "${from}" found ${n} times, expected ${count}`); stage = stage.split(from).join(to);};
  const T = "globalThis.__T";
  swap("screenY=h*.43", `screenY=h*(${T}?${T}.sy:.43)`);
  swap("const margin=22,gap=20,", `const margin=${T}?${T}.margin:22,gap=20,`);
  swap("base*.24", `base*(${T}?${T}.rear:.24)`, 2);
  swap("frontY=rearY+rearH+22,", `frontY=rearY+rearH+22+(${T}?${T}.stream:0),`);
  swap("return {width:w,height:h,planeHeight,base,", `const TT=${T},ground=TT?surface({x:-TT.gx,y:-TT.gy,width:w+2*TT.gx,height:planeHeight+TT.gy+TT.gy2}):null,
      trial=TT?{w,ph:planeHeight,cy,gx:TT.gx,gy:TT.gy,gy2:TT.gy2,margin,sw:TT.sw,streamY:rearY+rearH+11+TT.stream/2,rear:rear.map(r=>[r.x,r.y,r.width,r.height]),front:[front.x,front.y,front.width,front.height]}:null;
    return {ground,trial,width:w,height:h,planeHeight,base,`);
  swap("position(s.host.querySelector('.cm-stage-front'),g.front);", `position(s.host.querySelector('.cm-stage-front'),g.front);globalThis.__trialPlace&&globalThis.__trialPlace(s,g);`);
  swap("if(s.opts.flat){s.environment?.remove();s.video?.pause();return;}", `if(s.opts.flat||${T}){s.environment?.remove();s.video?.pause();return;}`);
  swap("projection.m[9]=.14;", `projection.m[9]=${T}?2*(.5-${T}.sy):.14;`);
  swap("s.camera.freezeProjectionMatrix(projection);s.scene.render();", `s.camera.freezeProjectionMatrix(projection);globalThis.__trialPaint&&globalThis.__trialPaint(B,s,g);s.scene.render();`);
  return stage;
}
stageScript();   /* fail at start, not at the first request, if an anchor has moved */

const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[Number(opt("index", "30"))];
const table = {tableId: "landscape01", phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true}))};
const page = () => readFileSync(path.join(ROOT, "index.html"), "utf8")
  .replace("<head>", '<head><script src="/__trial/boot.js"></script><script src="/__trial/page-ground.js"></script><script src="/__trial/engine-ground.js"></script>')
  .replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"><link rel="stylesheet" href="/__trial/trial.css"></head>');
const json = (res, body, code = 200) => res.writeHead(code, {"content-type": "application/json; charset=utf-8", "cache-control": "no-store"}).end(JSON.stringify(body));

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost"), rel = decodeURIComponent(url.pathname).replace(/^\/+/, "") || "index.html";
    if (rel === "api/me") return json(res, {email: "shots@example.com"});
    if (rel.startsWith("api/library")) return json(res, {head: null});
    if (rel.startsWith("api/tables")) return json(res, {table, now: Date.now()});
    if (rel.startsWith("api/")) return json(res, {error: "not in the trial"}, 404);
    if (rel === "index.html") return res.writeHead(200, {"content-type": TYPES[".html"], "cache-control": "no-store"}).end(page());
    if (rel === "crankmagic-stage.js") return res.writeHead(200, {"content-type": TYPES[".js"], "cache-control": "no-store"}).end(stageScript());
    if (rel === "crankmagic-sw.js") return res.writeHead(200, {"content-type": TYPES[".js"], "cache-control": "no-store"}).end("self.addEventListener('install',()=>self.skipWaiting());");
    const trial = rel.startsWith("__trial/"), base = trial ? HERE : ROOT, full = path.resolve(base, trial ? rel.slice(8) : rel);
    if (!full.startsWith(base + path.sep)) {res.writeHead(403).end(); return;}
    const body = await readFile(full);
    res.writeHead(200, {"content-type": TYPES[path.extname(full)] || "application/octet-stream", ...(trial ? {"cache-control": "no-store"} : {})}).end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
});

/* the table's socket: one frame, the sample view, then silence (nothing answers a move) */
function frame(text) {
  const body = Buffer.from(text, "utf8"), n = body.length;
  const head = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255]) : (() => {const b = Buffer.alloc(10); b[0] = 0x81; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b;})();
  return Buffer.concat([head, body]);
}
server.on("upgrade", (req, socket) => {
  const key = req.headers["sec-websocket-key"];
  if (!/^\/api\/tables\/[^/]+\/connect/.test(req.url) || !key) {socket.destroy(); return;}
  const accept = createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  socket.write(frame(JSON.stringify({type: "view", view: sample})));
  socket.on("data", (buf) => {if ((buf[0] & 0x0f) === 8) socket.end();});
  socket.on("error", () => {});
});
server.listen(PORT, "127.0.0.1", () => console.log(`trial server: http://crankmagic.localhost:${PORT}/index.html?ground=engine#table?id=landscape01`));
