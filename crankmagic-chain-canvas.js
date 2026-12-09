/* The chain canvas: one of a deck's chains, read left to right (Linear ROB-622, chain canvas
 * phase 2; Rob's requirements CAN-1 to CAN-11, 2026-12-08).
 *
 * Rob asked for "something similar to an Alteryx workflow visual": each card a node with the
 * card's own properties, joined to the next card by what one does for the other. The chains
 * come from crankmagic-chains.js (the model, ROB-621); this file only draws them.
 *
 *   layout(chain, options)  pure: where every tile, edge and label goes. No DOM, so the
 *                           suite checks the geometry in Node (tests/crankmagic-chain-canvas.mjs).
 *   mount(host, options)    the DOM: a chain picker, four lane headers, card tiles, SVG
 *                           edges with a legend, and pan and zoom like the radial graph.
 *
 * WHAT THE PICTURE PROMISES. Lanes run Starter, Engine, Multiplier, Payoff, and the model puts
 * each card in one by its edges (CAN-3). An edge runs left to right, or down a lane between two
 * cards of the same lane. A loop back is a gold line (CAN-7): between two cards of one lane it
 * is a hook on the lane's left side, between lanes it goes over the top of the chain (Rob,
 * 2026-12-08: over the top, a lane's loop backs stacked into a wall). The lane rule lets a
 * multiplier point back into an engine (8 of 1,269 edges over D1 to D9); those run under the
 * chain, never across tiles (Rob's answer on ROB-622, 2026-12-08).
 *
 * WHAT IT NEVER SAYS: whether a loop runs forever or stops (LOOP-3). A closed cycle is "closed loop, not
 * verified", any other return is "loop back". The words are typed from card text, not
 * simulated, and the canvas says so where it stays visible (risk 1).
 *
 * HAIRBALLS (risk 2). A lane shows at most eight tiles; the rest fold into a "+N more" tile
 * that opens the lane in place. Edges to folded cards land on that tile, once per label.
 *
 * SEVERAL CHAINS (ROB-624, phase 4: CAN-9, CAN-11, MUL-1 to MUL-3). The picker shows up to
 * four chains, two on a phone; each is a band in its own color, stacked top to bottom. The
 * commander is drawn once on the left, as tall as its bands, its lines fanning into each. A
 * card in two bands is linked to its copy; a badge in another band's color marks a card that a
 * card of that band triggers, and opens the lines between them. stack() places it all, in Node too.
 *
 * EXTENDING AND SAVING (ROB-623, phase 3: ADD-1 to ADD-9, OUT-1 to OUT-4). A tap picks a card
 * or a line (ROB-623 Q1: CAN-4's "tap opens the inspector" moved to the picked card's Open).
 * A picked card shows a plus when some card could follow it, in any scope; a picked line shows
 * one at its middle when some card could go between its ends. The plus opens a list (scope,
 * then a row per card, strongest first); a row opens the card, Add places it. The reader adds,
 * hides and removes cards, never lines: after every change the chain is laid out again from
 * the model's joins among exactly the cards shown (rebuild, supplied by the page). Undo steps
 * back one change; Reset returns to the computed chain, and is itself one step. The deck is
 * never touched. Save to group goes through the page's existing Add to group dialog; Export
 * gives a "1 Card Name" list and a CSV with the chain and lane, which a group does not keep.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.CrankChainCanvas = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const LANES = ["Starter", "Engine", "Multiplier", "Payoff"];
  const KINDS = ["resets", "multiplies", "feeds", "fires"];
  const CAP = 8;
  const TILE_W = 172, TILE_H = 150, EMPTY_W = 120, ROW_GAP = 18, COL_GAP = 180, PAD = 28, HEAD_H = 40;
  const READABLE = 0.72;
  const LABEL_STEP = 20, RETURN_STEP = 22, UNDER_STEP = 18, HOOK_STEP = 8, HOOK_SLOT = 14;

  /* Where everything goes. `expanded` holds the lanes the reader opened past the cap. */
  function layout(chain, options = {}) {
    const cap = options.cap > 0 ? options.cap : CAP;
    const expanded = options.expanded || new Set();
    const byLane = new Map(LANES.map((l) => [l, chain.nodes.filter((n) => n.lane === l)]));
    const shownOf = new Map(); /* node id -> tile id it is drawn as */
    const columns = [];
    for (const lane of LANES) {
      const nodes = byLane.get(lane);
      const open = expanded.has(lane) || nodes.length <= cap;
      const visible = open ? nodes : nodes.slice(0, cap - 1);
      const folded = open ? [] : nodes.slice(cap - 1);
      const column = [];
      for (const n of visible) { column.push({id: n.id, node: n}); shownOf.set(n.id, n.id); }
      if (folded.length) { const id = "more:" + lane; column.push({id, more: folded.length, lane}); for (const n of folded) shownOf.set(n.id, id); }
      columns.push({lane, w: nodes.length ? TILE_W : EMPTY_W, column, count: nodes.length, folded: folded.length});
    }
    const laneOf = new Map(), rowOf = new Map();
    for (const c of columns) c.column.forEach((t, i) => { laneOf.set(t.id, c.lane); rowOf.set(t.id, i); });

    /* Loop backs, folded onto the tiles they are drawn as, once per (from, to, wording). One
       between two cards of the same lane is a hook on the lane's left side (Rob, 2026-12-08:
       over the top they stacked into a wall); one between lanes goes over the top. */
    const seenReturn = new Set();
    const hooks = [], overs = [];
    for (const r of chain.returns || []) {
      const from = shownOf.get(r.from), to = shownOf.get(r.to);
      if (!from || !to || (from === to && r.from !== r.to)) continue;
      const closed = r.closed === true;
      const key = [from, to, r.says, closed].join("|");
      if (seenReturn.has(key)) continue;
      seenReturn.add(key);
      const text = `${r.says} · ${closed ? "closed loop, not verified" : "loop back"}`;
      const item = {from, to, kind: r.kind, says: r.says, closed, text, ids: [r.from, r.to]};
      (laneOf.get(from) === laneOf.get(to) ? hooks : overs).push(item);
    }

    /* Rows first: the over-the-top zone sits between the lane heads and the tiles. */
    /* `reserve` keeps rows for lines the caller adds over the top (the commander's, ROB-624). */
    const reserve = options.reserve > 0 ? options.reserve : 0;
    const arcZone = overs.length + reserve ? 22 + (overs.length + reserve) * RETURN_STEP : 0;
    const top = PAD + HEAD_H + arcZone;
    const tallest = Math.max(1, ...columns.map((c) => c.column.length));
    const bodyH = tallest * TILE_H + (tallest - 1) * ROW_GAP;
    const yOf = new Map();
    for (const c of columns) {
      const h = c.column.length * TILE_H + Math.max(0, c.column.length - 1) * ROW_GAP;
      c.column.forEach((t, i) => yOf.set(t.id, top + Math.round((bodyH - h) / 2) + i * (TILE_H + ROW_GAP)));
    }

    /* Hooks: where each meets its cards, and which track it runs down. On a card's left edge,
       hooks to cards above sit on top, the shortest highest; hooks to cards below sit under
       them, the longest highest. The shortest hooks take the tracks nearest the cards. Nested
       that way, a hook's short legs never cross another hook's track. */
    const endsAt = new Map();
    const end = (id, e) => { if (!endsAt.has(id)) endsAt.set(id, []); endsAt.get(id).push(e); };
    for (const h of hooks) {
      const span = rowOf.get(h.from) - rowOf.get(h.to);
      h.span = Math.abs(span);
      if (h.from === h.to) { end(h.from, {h, side: "out", group: 2, order: 0}); end(h.to, {h, side: "in", group: 2, order: 1}); continue; }
      end(h.from, {h, side: "out", group: span > 0 ? 0 : 1, order: span > 0 ? h.span : -h.span});
      end(h.to, {h, side: "in", group: span > 0 ? 1 : 0, order: span > 0 ? -h.span : h.span});
    }
    for (const [id, list] of endsAt) {
      /* Two hooks between the same two rows: the one on top at its upper card is under at its
         lower card, so one lies inside the other instead of crossing it. */
      const key = (h) => h.says + "|" + h.from + "|" + h.to;
      list.sort((a, b) => a.group - b.group || a.order - b.order || (a.group === 1 ? -1 : 1) * key(a.h).localeCompare(key(b.h)));
      const y0 = yOf.get(id), room = TILE_H - 36;
      const step = list.length > 1 ? Math.min(HOOK_SLOT, room / (list.length - 1)) : 0;
      const first = y0 + TILE_H / 2 - (step * (list.length - 1)) / 2;
      list.forEach((e, i) => { e.h[e.side === "out" ? "sy" : "ty"] = Math.round(first + i * step); });
    }
    const tracksOf = new Map(LANES.map((l) => [l, []]));
    for (const h of [...hooks].sort((a, b) => Math.abs(a.sy - a.ty) - Math.abs(b.sy - b.ty) || a.sy - b.sy)) {
      const lo = Math.min(h.sy, h.ty) - 6, hi = Math.max(h.sy, h.ty) + 6;
      const tracks = tracksOf.get(laneOf.get(h.from));
      let k = tracks.findIndex((spans) => spans.every(([a, b]) => hi < a || b < lo));
      if (k < 0) { k = tracks.length; tracks.push([]); }
      tracks[k].push([lo, hi]);
      h.track = k;
    }
    /* One label per card and wording, left of the lane's tracks. */
    const hookLabels = [];
    const hookGroups = new Map();
    for (const h of hooks) { const k = [h.from, h.says, h.closed].join("|"); if (!hookGroups.has(k)) hookGroups.set(k, []); hookGroups.get(k).push(h); }
    const landing = new Map(LANES.map((l) => [l, 0]));
    for (const o of overs) landing.set(laneOf.get(o.to), landing.get(laneOf.get(o.to)) + 1);
    const labelW = (s) => Math.round(s.length * 6.2) + 18;
    const gutter = new Map(LANES.map((l) => [l, 0]));
    for (const list of hookGroups.values()) {
      const l = laneOf.get(list[0].from);
      gutter.set(l, Math.max(gutter.get(l), 14 + tracksOf.get(l).length * HOOK_STEP + landing.get(l) * 6 + 8 + labelW(list[0].text)));
    }

    /* Columns, left to right; a lane with hooks keeps room for them on its left. */
    const tiles = [];
    const lanes = [];
    let x = PAD;
    for (const c of columns) {
      x += gutter.get(c.lane);
      c.x = x;
      for (const t of c.column) tiles.push({...t, lane: c.lane, x, y: yOf.get(t.id), w: TILE_W, h: TILE_H});
      lanes.push({name: c.lane, x, w: c.w, count: c.count, folded: c.folded});
      x += c.w + COL_GAP;
    }
    const width = x - COL_GAP + PAD;
    const tileOf = new Map(tiles.map((t) => [t.id, t]));
    const laneAt = (id) => LANES.indexOf(tileOf.get(id).lane);
    const bottom = top + bodyH;

    /* Forward edges, folded onto the tiles they are drawn as, once per (from, to, kind, says). */
    const seen = new Set();
    const drawn = [];
    for (const e of chain.edges) {
      const from = shownOf.get(e.from), to = shownOf.get(e.to);
      if (!from || !to || from === to) continue;
      const key = [from, to, e.kind, e.says].join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      const route = laneAt(to) > laneAt(from) ? "across" : laneAt(to) === laneAt(from) ? "down" : "under";
      drawn.push({from, to, kind: e.kind, says: e.says, route, ids: [e.from, e.to]});
    }
    /* One label per source and wording, stacked on the source's right edge; every edge in the
       group leaves from its label's row, so a label names every line that starts beside it. */
    const groups = new Map();
    for (const d of drawn) { const k = d.from + "|" + d.says; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(d); }
    const labels = [];
    const bySource = new Map();
    for (const [k, list] of groups) { const from = list[0].from; if (!bySource.has(from)) bySource.set(from, []); bySource.get(from).push({k, list}); }
    let under = 0;
    for (const [from, gs] of bySource) {
      const t = tileOf.get(from);
      const cy = t.y + t.h / 2;
      gs.forEach((g, i) => {
        const y = Math.round(cy - ((gs.length - 1) * LABEL_STEP) / 2 + i * LABEL_STEP);
        labels.push({x: t.x + t.w + 8, y, text: g.list[0].says, kind: g.list[0].kind, from});
        for (const d of g.list) {
          const s = {x: t.x + t.w, y};
          const target = tileOf.get(d.to);
          const ty = target.y + target.h / 2;
          if (d.route === "across") {
            const dx = Math.max(40, (target.x - s.x) / 2);
            d.path = `M${s.x},${s.y} C${s.x + dx},${s.y} ${target.x - dx},${ty} ${target.x},${ty}`;
          } else if (d.route === "down") {
            const bx = t.x + t.w + 70;
            d.path = `M${s.x},${s.y} C${bx},${s.y} ${bx},${ty} ${target.x + target.w},${ty}`;
          } else {
            const yb = bottom + 26 + under++ * UNDER_STEP, gx = s.x + 24, tx = target.x - 18;
            d.path = `M${s.x},${s.y} L${gx - 8},${s.y} Q${gx},${s.y} ${gx},${s.y + 8} L${gx},${yb - 8} Q${gx},${yb} ${gx - 8},${yb} L${tx + 8},${yb} Q${tx},${yb} ${tx},${yb - 8} L${tx},${ty + 8} Q${tx},${ty} ${tx + 8},${ty} L${target.x},${ty}`;
          }
        }
      });
    }

    /* Hooks: out of the card's left edge, along its track, into the other card's left edge. */
    for (const h of hooks) {
      const lx = tileOf.get(h.from).x, gx = lx - 14 - h.track * HOOK_STEP;
      const dy = h.ty - h.sy, r = Math.min(8, Math.abs(dy) / 2), sgn = dy < 0 ? -1 : 1;
      h.path = `M${lx},${h.sy} L${gx + r},${h.sy} Q${gx},${h.sy} ${gx},${h.sy + sgn * r} L${gx},${h.ty - sgn * r} Q${gx},${h.ty} ${gx + r},${h.ty} L${lx},${h.ty}`;
    }
    for (const list of hookGroups.values()) {
      const t = tileOf.get(list[0].from);
      const x0 = t.x - 14 - tracksOf.get(t.lane).length * HOOK_STEP - landing.get(t.lane) * 6 - 6;
      hookLabels.push({from: t.id, to: list.length === 1 ? list[0].to : "", x: x0, end: true, y: Math.round(list.reduce((s, h) => s + h.sy, 0) / list.length), text: list[0].text, closed: list[0].closed});
    }
    /* Labels beside one card never sit on top of each other. */
    const byTile = new Map();
    for (const l of hookLabels) { if (!byTile.has(l.from)) byTile.set(l.from, []); byTile.get(l.from).push(l); }
    for (const list of byTile.values()) {
      list.sort((a, b) => a.y - b.y || a.text.localeCompare(b.text));
      for (let i = 1; i < list.length; i++) list[i].y = Math.max(list[i].y, list[i - 1].y + LABEL_STEP);
    }

    /* Loop backs between lanes: up the source's right gutter, over the top, down the target's left gutter. */
    const arcs = [];
    const outs = new Map(), ins = new Map();
    overs.forEach((o, i) => {
      const a = tileOf.get(o.from), b = tileOf.get(o.to);
      /* Several loop backs leaving one card, or landing on one, get their own gutter lines. */
      const k = outs.get(o.from) || 0, m = ins.get(o.to) || 0;
      outs.set(o.from, k + 1); ins.set(o.to, m + 1);
      const ya = PAD + HEAD_H + 12 + i * RETURN_STEP;
      /* Over the top, a line lands left of its target's hooks. */
      const sx = a.x + a.w, sy = a.y + 22 + k * 6, gx = sx + 14 + k * 6, tx = b.x - 14 - tracksOf.get(b.lane).length * HOOK_STEP - m * 6, ty = b.y + 22 + m * 6;
      const path = `M${sx},${sy} L${gx - 8},${sy} Q${gx},${sy} ${gx},${sy - 8} L${gx},${ya + 8} Q${gx},${ya} ${gx - 8},${ya} L${tx + 8},${ya} Q${tx},${ya} ${tx},${ya + 8} L${tx},${ty - 8} Q${tx},${ty} ${tx + 8},${ty} L${b.x},${ty}`;
      arcs.push({from: o.from, to: o.to, kind: o.kind, says: o.says, closed: o.closed, path,
        /* The label sits on the line where it leaves its card, running along the line. */
        label: {x: tx < gx ? gx - 6 : gx + 6, end: tx < gx, y: ya, text: o.text}});
    });
    const height = bottom + (under ? 26 + under * UNDER_STEP : 0) + PAD;
    const dead = new Set(chain.deadEnds || []);
    for (const t of tiles) if (t.node) t.dead = dead.has(t.id);
    return {width, height, top, lanes, tiles, edges: drawn, labels, arcs, hooks: hooks.map(({from, to, kind, says, closed, path, track, ids}) => ({from, to, kind, says, closed, path, track, ids})), hookLabels, fold: Object.fromEntries(shownOf)};
  }

  /* SEVERAL CHAINS (ROB-624: CAN-9, CAN-11, MUL-1 to MUL-3). Each chain shown is a band,
     stacked top to bottom, each laid out by layout() alone. With two or more, the commander
     leaves the bands and is drawn once on the left, as tall as the bands it belongs to, its
     lines fanning into each (CAN-11); in a blink chain where it is a blink target (CHN-9) it
     also stays in that band, linked to the tall tile as the same card. A card in two bands is
     drawn in each, and its copies are linked (MUL-3). A card that a card of another band
     triggers (one not in the card's own band; Rob 2026-12-08) carries a badge in that band's
     color, even when it is in that band too (MUL-1); an open badge draws those joins between
     the bands, each named (MUL-2).
       list     the chains, in the order picked
       options  {expanded: Map chain id -> Set of lanes, bridges: CrankChains.bridges(...),
                open: Set of badge keys} */
  const BAND_HEAD = 34, BAND_GAP = 24, FAN = 210, BRIDGE_STEP = 10;
  const MAX_SHOWN = 4, PHONE_MAX = 2, PHONE_W = 700;
  const round2 = (v) => Math.round(v * 100) / 100;
  const shiftPath = (d, dx, dy) => String(d).replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (m, a, b) => `${round2(+a + dx)},${round2(+b + dy)}`);
  /* A line from tile a to tile b that never runs through a tile: out of a side and into a
     side. Two tiles in one column (a card and its copy, or a bridge down a lane) join by their
     right edges, the line bulging into the gap beside the lane; otherwise the facing sides. Its
     middle is where its label goes. */
  function connect(a, b, off) {
    off = off || 0;
    const cy = (t, want) => Math.round(Math.min(t.y + t.h - 14, Math.max(t.y + 14, want)));
    const ac = a.x + a.w / 2, bc = b.x + b.w / 2;
    const sy = cy(a, (a.h > TILE_H ? b.y + b.h / 2 : a.y + a.h / 2) + off), ty = cy(b, (b.h > TILE_H ? a.y + a.h / 2 : b.y + b.h / 2) + off);
    if (Math.abs(ac - bc) < TILE_W) {
      const sx = a.x + a.w, tx = b.x + b.w, k = Math.round(46 + Math.min(70, Math.abs(ty - sy) / 6) + off);
      return {path: `M${sx},${sy} C${sx + k},${sy} ${tx + k},${ty} ${tx},${ty}`, mx: round2((sx + tx) / 2 + 0.75 * k), my: round2((sy + ty) / 2)};
    }
    const right = bc > ac;
    const sx = right ? a.x + a.w : a.x, tx = right ? b.x : b.x + b.w;
    const h = (tx - sx) / 2;
    return {path: `M${sx},${sy} C${round2(sx + h)},${sy} ${round2(tx - h)},${ty} ${tx},${ty}`, mx: round2((sx + tx) / 2), my: round2((sy + ty) / 2)};
  }
  function stack(list, options = {}) {
    const chains = (list || []).filter(Boolean);
    if (!chains.length) return null;
    const expandedOf = (id) => (options.expanded && options.expanded.get(id)) || new Set();
    if (chains.length === 1) {
      /* One chain is drawn exactly as phase 2 drew it. */
      const chain = chains[0];
      const L = layout(chain, {expanded: expandedOf(chain.id)});
      const tag = (x) => ({...x, band: chain.id});
      return {...L, multi: false, tiles: L.tiles.map((t) => ({...t, band: chain.id, bandIndex: 0, key: "0:" + t.id})), edges: L.edges.map(tag), labels: L.labels.map(tag), arcs: L.arcs.map(tag), hooks: L.hooks.map(tag), hookLabels: L.hookLabels.map(tag),
        lanes: L.lanes.map((l) => ({...l, band: chain.id, y: 28})), bands: [{id: chain.id, label: chain.label, index: 0, x: 0, y: 0, w: L.width, h: L.height}], links: [], badges: [], bridges: [], span: null};
    }
    const bridgesIn = options.bridges || [];
    const open = options.open || new Set();
    let cmdId = "";
    for (const c of chains) { const n = c.nodes.find((x) => x.commander); if (n) { cmdId = n.id; break; } }
    const hasCmd = (c) => Boolean(cmdId) && c.nodes.some((n) => n.id === cmdId);
    /* The commander's bands first, so its tall tile spans bands that sit together. */
    const order = [...chains.filter(hasCmd), ...chains.filter((c) => !hasCmd(c))];
    const x0 = order.some(hasCmd) ? PAD + TILE_W + FAN : PAD, dx = x0 - PAD;
    const out = {multi: true, bands: [], lanes: [], tiles: [], edges: [], labels: [], arcs: [], hooks: [], hookLabels: [], links: [], badges: [], bridges: [], span: null};
    const fold = new Map();
    const pending = [];
    let y = 0, width = x0;
    order.forEach((chain, i) => {
      const cmd = cmdId ? chain.nodes.find((n) => n.id === cmdId) : null;
      const strip = Boolean(cmd) && !cmd.blinkTarget;
      const touch = (e) => e.from === cmdId || e.to === cmdId;
      const lines = strip ? [...chain.edges.filter(touch).map((e) => ({...e, ret: false})), ...(chain.returns || []).filter(touch).map((r) => ({...r, ret: true}))].filter((e) => e.from !== e.to) : [];
      const band = strip ? {...chain, nodes: chain.nodes.filter((n) => n.id !== cmdId), edges: chain.edges.filter((e) => !touch(e)), returns: (chain.returns || []).filter((e) => !touch(e)), deadEnds: (chain.deadEnds || []).filter((id) => id !== cmdId)} : chain;
      const into = new Set(lines.filter((e) => e.to === cmdId).map((e) => [e.from, e.says, e.ret].join("|")));
      const L = layout(band, {expanded: expandedOf(chain.id), reserve: into.size});
      const oy = y + BAND_HEAD;
      fold.set(i, new Map(Object.entries(L.fold)));
      for (const t of L.tiles) out.tiles.push({...t, x: t.x + dx, y: t.y + oy, band: chain.id, bandIndex: i, key: i + ":" + t.id});
      for (const l of L.lanes) out.lanes.push({...l, x: l.x + dx, y: oy + 28, band: chain.id});
      for (const e of L.edges) out.edges.push({...e, path: shiftPath(e.path, dx, oy), band: chain.id});
      for (const l of L.labels) out.labels.push({...l, x: l.x + dx, y: l.y + oy, band: chain.id});
      for (const a of L.arcs) out.arcs.push({...a, path: shiftPath(a.path, dx, oy), label: {...a.label, x: a.label.x + dx, y: a.label.y + oy}, band: chain.id});
      for (const h of L.hooks) out.hooks.push({...h, path: shiftPath(h.path, dx, oy), band: chain.id});
      for (const l of L.hookLabels) out.hookLabels.push({...l, x: l.x + dx, y: l.y + oy, band: chain.id});
      const top = oy + L.top, bottom = Math.max(top + TILE_H, ...L.tiles.map((t) => t.y + oy + t.h));
      out.bands.push({id: chain.id, label: chain.label, index: i, x: x0 - 16, y, w: 0, h: BAND_HEAD + L.height, top, bottom, cmd: Boolean(cmd)});
      pending.push({i, chain, lines, L, oy, top, bottom});
      width = Math.max(width, dx + L.width);
      y += BAND_HEAD + L.height + BAND_GAP;
    });
    for (const b of out.bands) b.w = width - 8 - b.x;
    const tileAt = (i, id) => { const tid = fold.get(i).get(id); return tid ? out.tiles.find((t) => t.key === i + ":" + tid) : null; };

    /* The commander, once, as tall as its bands; its lines fan out of its right edge into each
       band, and lines into it come over the band's top and down beside it. */
    const cmdBands = out.bands.filter((b) => b.cmd);
    if (cmdBands.length) {
      const first = cmdBands[0], last = cmdBands[cmdBands.length - 1];
      const node = order[first.index].nodes.find((n) => n.id === cmdId);
      const S = {id: cmdId, key: "span:" + cmdId, node, band: "span", bands: cmdBands.map((b) => b.id), lane: node.lane, x: PAD, y: first.top, w: TILE_W, h: Math.max(TILE_H, last.bottom - first.top), span: true};
      out.span = S;
      out.tiles.push(S);
      const right = S.x + S.w;
      const clampY = (v) => Math.min(S.y + S.h - 14, Math.max(S.y + 14, v));
      const words = (e) => (e.ret ? `${e.says} · ${e.closed ? "closed loop, not verified" : "loop back"}` : e.says);
      for (const p of pending) {
        if (!p.lines.length) continue;
        const groups = new Map(), seen = new Set();
        for (const e of p.lines) {
          if (e.from !== cmdId) continue;
          const t = tileAt(p.i, e.to); if (!t) continue;
          const k = [t.id, e.kind, e.says, e.ret].join("|"); if (seen.has(k)) continue; seen.add(k);
          const g = e.says + "|" + e.ret; if (!groups.has(g)) groups.set(g, []); groups.get(g).push({e, t});
        }
        const gs = [...groups.values()];
        const yc = clampY((p.top + p.bottom) / 2);
        gs.forEach((g, k) => {
          const ly = Math.round(clampY(yc - ((gs.length - 1) * LABEL_STEP) / 2 + k * LABEL_STEP));
          const label = {x: right + 8, y: ly, text: words(g[0].e)};
          g.forEach(({e, t}, n) => {
            const ty = t.y + t.h / 2, h = Math.max(40, (t.x - right) / 2);
            const rec = {from: cmdId, to: t.id, kind: e.kind, says: e.says, closed: e.closed === true, route: "fan", ids: [cmdId, e.to], band: p.chain.id,
              path: `M${right},${ly} C${right + h},${ly} ${t.x - h},${ty} ${t.x},${ty}`};
            if (e.ret) out.arcs.push({...rec, label: n ? null : label});
            else out.edges.push(rec);
          });
          if (!g[0].e.ret) out.labels.push({...label, kind: g[0].e.kind, from: cmdId, band: p.chain.id});
        });
        const outsFrom = new Map();
        for (const a of p.L.arcs) outsFrom.set(a.from, (outsFrom.get(a.from) || 0) + 1);
        const intoSeen = new Set();
        let j = 0;
        for (const e of p.lines) {
          if (e.to !== cmdId) continue;
          const a = tileAt(p.i, e.from); if (!a) continue;
          const k0 = [a.id, e.says, e.ret].join("|"); if (intoSeen.has(k0)) continue; intoSeen.add(k0);
          const k = outsFrom.get(a.id) || 0; outsFrom.set(a.id, k + 1);
          const ya = p.oy + PAD + HEAD_H + 12 + (p.L.arcs.length + j) * RETURN_STEP;
          const sx = a.x + a.w, sy = a.y + 22 + k * 6, gx = sx + 14 + k * 6;
          const drop = x0 - 34 - j * 6, ty = Math.round(clampY(p.bottom - 26 - j * 10));
          const path = `M${sx},${sy} L${gx - 8},${sy} Q${gx},${sy} ${gx},${sy - 8} L${gx},${ya + 8} Q${gx},${ya} ${gx - 8},${ya} L${drop + 8},${ya} Q${drop},${ya} ${drop},${ya + 8} L${drop},${ty - 8} Q${drop},${ty} ${drop - 8},${ty} L${right},${ty}`;
          const label = {x: gx - 6, end: true, y: ya, text: words(e)};
          const rec = {from: a.id, to: cmdId, kind: e.kind, says: e.says, closed: e.closed === true, route: "into", ids: [e.from, cmdId], band: p.chain.id, path};
          if (e.ret) out.arcs.push({...rec, label});
          else { out.edges.push(rec); out.labels.push({...label, kind: e.kind, from: a.id, band: p.chain.id}); }
          j++;
        }
      }
    }

    /* MUL-3: the copies of one card, linked. */
    const copies = new Map();
    for (const t of out.tiles) if (t.node) { if (!copies.has(t.id)) copies.set(t.id, []); copies.get(t.id).push(t); }
    for (const [id, ts] of copies) {
      if (ts.length < 2) continue;
      ts.sort((a, b) => a.y - b.y || a.x - b.x);
      for (let k = 1; k < ts.length; k++) out.links.push({from: id, to: id, path: connect(ts[k - 1], ts[k]).path});
    }

    /* MUL-1, MUL-2: badges, and the lines of the open ones. */
    const bandIndex = new Map(out.bands.map((b) => [b.id, b.index]));
    const memberOf = new Map(order.map((c) => [c.id, new Set(c.nodes.map((n) => n.id))]));
    const partner = (bandId, nodeId) => {
      const i = bandIndex.get(bandId); if (i == null) return null;
      const t = tileAt(i, nodeId); if (t) return t;
      return out.span && out.span.id === nodeId && out.span.bands.includes(bandId) ? out.span : null;
    };
    for (const t of out.tiles) {
      if (!t.node) continue;
      const mine = t.span ? t.bands : [t.band];
      const by = new Map();
      for (const b of bridgesIn) {
        /* The badge sits on the card triggered, in the color of the band it is triggered from. */
        if (b.to !== t.id || !mine.includes(b.toChain)) continue;
        const other = b.fromChain;
        if (!bandIndex.has(other) || mine.includes(other)) continue;
        /* The tall commander takes badges only from cards in none of its own bands. */
        const partnerId = b.from;
        if (mine.some((m) => memberOf.get(m).has(partnerId))) continue;
        if (!by.has(other)) by.set(other, []);
        by.get(other).push(b);
      }
      [...by.keys()].sort((p, q) => bandIndex.get(p) - bandIndex.get(q)).forEach((o, k) => {
        const key = t.key + ">" + o, on = open.has(key);
        out.badges.push({key, tile: t.key, node: t.id, to: o, toIndex: bandIndex.get(o), x: t.x + t.w - 14 - k * 24, y: t.y, joins: by.get(o).length, on});
        if (!on) return;
        const seen = new Set();
        for (const b of by.get(o)) {
          const from = b.from === t.id ? t : partner(b.fromChain, b.from);
          const to = b.to === t.id ? t : partner(b.toChain, b.to);
          if (!from || !to || from === to) continue;
          const k2 = [from.key, to.key, b.says].join("|"); if (seen.has(k2)) continue;
          seen.add(k2);
          const c = connect(from, to, ((seen.size - 1) % 5 - 2) * BRIDGE_STEP);
          out.bridges.push({from: b.from, to: b.to, kind: b.kind, says: b.says, toIndex: bandIndex.get(o), badge: key, path: c.path, label: {x: c.mx, y: c.my, text: b.says}});
        }
      });
    }
    return {...out, width: width, height: y - BAND_GAP + PAD, top: 0};
  }

  const ART = /(cards\.scryfall\.io\/)(small|normal|large|png|art_crop|border_crop)(\/)/;
  const artCrop = (url) => (url ? String(url).replace(ART, "$1art_crop$3") : "");

  /* The legend's line samples: the same strokes the edges use, so a reader matches them by
     shape and never by color alone (CAN-5). */
  const LEGEND = [
    ["resets", "untaps, copies, blinks"],
    ["multiplies", "doubles"],
    ["feeds", "feeds"],
    ["fires", "fires on"]
  ];
  const BRIDGE_ICON = `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M1 12 Q8 3 15 12 M4.5 8.8 V13 M8 7.2 V13 M11.5 8.8 V13 M1 12 H15"/></svg>`;
  /* ADD-4: where candidates come from. Color identity always fits the commander. */
  const SCOPES = [["deck", "In this deck"], ["owned", "Owned, not in deck"], ["unowned", "Not owned"]];
  const LIST_MAX = 60;
  const csvCell = (v) => { const s = String(v == null ? "" : v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const fileSafe = (s) => String(s || "chain").replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "");
  const shortLabel = (label) => String(label || "").split(" · ")[0];

  /* START TO END (Rob, 2026-12-09: "it should have a start and end"). One chain as it plays:
     a Start, the steps numbered in stack order with each ability's own text, the cards that
     could fill a step folded into it, an End that says what a pass leaves and what stops it,
     and one Repeat arrow when the last step starts the first again. `reading` is
     CrankChainSteps.read's; `others` are the deck's other chains, for "continues in". Pure:
     it returns the HTML, so tests read it in Node. */
  function stepsHtml(chain, reading, options = {}) {
    const esc = options.esc || ((s) => String(s).replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[c])));
    const describe = options.describe || (() => ({}));
    const others = options.others || [];
    const at = Math.max(0, Math.min(options.at || 0, ((reading && reading.readings) || []).length - 1));
    const r = reading && reading.readings && reading.readings[at];
    const names = (list) => list.map((x) => `<b>${esc(x)}</b>`).join(", ");
    const foot = (reading && reading.unscripted.length ? `<p class="cm-steps-gap">Not in the game engine yet, so not placed: ${names(reading.unscripted)}.</p>` : "")
      + (reading && reading.unplaced.length ? `<p class="cm-steps-gap">Also in this chain, with no step-by-step link here: ${names(reading.unplaced)}.</p>` : "");
    const head = `<header class="cm-steps-head"><h3>${esc(chain.label)}</h3>${reading && reading.readings.length > 1 ? `<div class="cm-steps-ways" role="group" aria-label="Ways this chain plays">${reading.readings.map((_, i) => `<button type="button" class="v-button compact${i === at ? " is-on" : ""}" data-chain-reading="${i}" aria-pressed="${i === at}">${i + 1}</button>`).join("")}<span>of ${reading.readings.length} ways</span></div>` : ""}</header>`;
    if (!r) return `<section class="cm-steps is-none" aria-label="${esc(chain.label)}, start to end">${head}<p class="cm-steps-none">The game engine links none of these cards step to step, so there is no start to end to draw.</p>${foot}<p class="cm-steps-proof">Read from the game engine's card scripts</p></section>`;
    const art = (id) => { const d = describe(id) || {}; return d.image ? `<img src="${esc(artCrop(d.image))}" alt="" loading="lazy" draggable="false">` : ""; };
    const continues = (step) => {
      const ids = new Set(step.also.map((a) => a.card));
      const list = others.filter((o) => o.id !== chain.id && o.nodes.some((n) => ids.has(n.id)));
      return list.length ? `<span class="cm-steps-nexts">Continues in ${list.map((o) => `<button type="button" class="cm-steps-next" data-chain-goto="${esc(o.id)}" title="${esc(o.label)}">${esc(shortLabel(o.label))}</button>`).join("")}</span>` : "";
    };
    const stepHtml = (s) => `<li class="cm-steps-step" data-step="${s.n}" data-chain-node="${esc(s.card)}">
        <span class="cm-steps-n" aria-label="Step ${s.n}">${s.n}</span>
        <span class="cm-steps-art">${art(s.card)}</span>
        <span class="cm-steps-body">
          <b class="cm-steps-name">${esc(s.name)}</b>${s.holder !== s.card ? `<span class="cm-steps-on">on ${esc(s.holderName)}${s.wearers && s.wearers.length ? ` (or ${s.wearers.length} other${s.wearers.length > 1 ? "s" : ""})` : ""}</span>` : ""}
          <span class="cm-steps-tag"><b>${esc(s.tag)}</b> · ${esc(s.note)}</span>
          <span class="cm-steps-text">${esc(s.text)}</span>
          ${s.copies && s.copies.length ? `<span class="cm-steps-copies">${esc(s.copies.length === 1 ? s.copies[0] : `${s.copies[0]} and ${s.copies.length - 1} more`)}</span>` : ""}
          ${s.alts.length ? `<span class="cm-steps-or">Or: ${s.alts.map((a) => `<b>${esc(a.name)}</b>${a.holder !== a.card ? ` on ${esc(a.holderName)}` : ""}`).join(", ")}</span>` : ""}
          ${s.also.length ? `<span class="cm-steps-also">Also triggers: ${s.also.map((a) => esc(a.name)).join(", ")}</span>` : ""}
          ${continues(s)}
        </span>
      </li>`;
    const cap = (cls, title, lines) => `<div class="cm-steps-cap ${cls}"><h4>${title}</h4><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul></div>`;
    const loop = r.kind === "loop";
    return `<section class="cm-steps${loop ? " is-loop" : ""}" aria-label="${esc(chain.label)}, start to end">
      ${head}
      ${r.turn.length ? `<p class="cm-steps-turn">Turn steps the cards name: ${r.turn.map((t) => `<b>${esc(t)}</b>`).join(" · ")}</p>` : ""}
      ${cap("is-start", "Start", r.start)}
      <ol class="cm-steps-row">
        ${r.steps.map(stepHtml).join("")}
      </ol>
      ${loop ? `<div class="cm-steps-repeat" aria-label="Repeat: back to step 1"><svg aria-hidden="true"><path/></svg><span>Repeat: back to 1</span></div>` : ""}
      ${cap("is-end", "End", [...r.end.left, ...r.end.stops])}
      ${(r.extras || []).map((x) => `<p class="cm-steps-extra"><b>${esc(x.when)}</b> ${esc(x.name)}: ${esc(x.text)}${x.how ? ` (${esc(x.how)})` : ""}</p>`).join("")}
      ${foot}
      <p class="cm-steps-proof">Read from the game engine's card scripts</p>
    </section>`;
  }

  /* mount(host, options)
       chains     the deck's chains from CrankChains.find
       describe   id -> {cardId, image, cost, type, purpose, owned, status}
       rebuild    (chain, addedIds, hiddenIds) -> the chain redrawn for the cards now shown (ADD-9)
       candidates (chain, {after: id} | {between: [a, b]}, scope, otherChains) -> rows for the
                  list, each with the ids of the other chains it joins (ADD-2 to ADD-6)
       bridges    (chainsShown) -> CrankChains.bridges over them (MUL-1)
       save       (ids, {label}) -> opens the existing Add to group dialog (OUT-1)
       download   (name, content, type) (OUT-2)
       deckName   for the export
       state      {chains, scope, edits: {chainId: {added, hidden}}} from the last visit (OUT-3)
       onState    (state) after every change
       read       chain -> CrankChainSteps.read for it; when given, the chain is drawn start to
                  end by default and "Lanes" brings back the lanes (Rob, 2026-12-09) */
  function mount(host, options) {
    const esc = options.esc || ((s) => String(s).replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[c])));
    const chains = options.chains || [];
    const byId = new Map(chains.map((c) => [c.id, c]));
    const describe = options.describe || (() => ({}));
    const saved = options.state || {};
    /* Per chain, what the reader changed: cards added and cards hidden. Every change is one
       step back, across every chain shown. The deck itself is never touched (ADD-8). */
    const edits = new Map();
    for (const [id, ed] of Object.entries(saved.edits || {})) {
      if (ed && byId.has(id)) edits.set(id, {added: [...(ed.added || [])], hidden: [...(ed.hidden || [])]});
    }
    let past = [];
    let scope = SCOPES.some(([k]) => k === saved.scope) ? saved.scope : "owned";
    let shownIds = [];       /* the chains shown, in the order picked (CAN-9) */
    const cur = new Map();   /* chain id -> the chain as drawn, the reader's changes applied */
    let bridgeList = [];
    let L = null;            /* the stacked layout */
    const expanded = new Map();
    let picked = null;       /* {node, band} or {edge: [from, to], band}; band is a chain id, or "span" for the tall commander */
    let panel = null;        /* {target, chain} while the candidate list is open */
    const openBadges = new Set();
    const found = new Map();
    let view = {s: 1, x: 0, y: 0};
    let mode = options.read && saved.mode !== "lanes" ? "steps" : "lanes";
    let readingAt = 0;
    const readCache = new Map();
    let size = {w: 0, h: 0};
    const pickId = "cm-chain-pick-" + Math.random().toString(36).slice(2, 8);
    const btn = (what, text, extra = "") => `<button type="button" class="v-button compact" data-chain-do="${what}"${extra}>${text}</button>`;
    const maxShown = () => { try { return typeof matchMedia === "function" && matchMedia(`(max-width: ${PHONE_W - 1}px)`).matches ? PHONE_MAX : MAX_SHOWN; } catch { return MAX_SHOWN; } };

    host.innerHTML = `<div class="cm-chains">
      <div class="cm-chains-bar">
        <details class="cm-chains-pickmenu">
          <summary class="cm-chains-pick" id="${pickId}" aria-label="Chains"></summary>
          <fieldset class="cm-chains-picklist"><legend class="cm-visually-hidden">Chains to show</legend>
            ${chains.map((c) => `<label class="cm-chains-option"><input type="checkbox" data-chain-pick value="${esc(c.id)}"><i class="cm-chains-swatch" aria-hidden="true"></i><span>${esc(c.label)} (${c.size} cards)</span></label>`).join("")}
          </fieldset>
        </details>
        ${options.read ? `<div class="cm-chains-modes" role="group" aria-label="How the chain is drawn"><button type="button" class="v-button compact" data-chain-mode="steps">Start to end</button><button type="button" class="v-button compact" data-chain-mode="lanes">Lanes</button></div>` : ""}
        <div class="cm-chains-acts">${btn("undo", "Undo")}${btn("reset", "Reset")}${btn("save", "Save to group…")}
        <details class="cm-inline-menu cm-chains-export"><summary class="v-button compact">Export</summary><div class="cm-menu cm-inline-menu-body">${btn("export-text", "Card list (.txt)")}${btn("export-csv", "Table (.csv)")}</div></details></div>
      </div>
      <div class="cm-chains-view" tabindex="0" role="img" aria-label="Chain canvas. Drag to pan. Pinch or mouse wheel to zoom. Arrow keys pan, plus and minus zoom, zero fits the chain. Tap a card or a line to pick it.">
        <div class="cm-chains-world"></div>
      </div>
      <div class="cm-chains-steps" hidden></div>
      <aside class="cm-chains-panel" hidden aria-label="Cards that extend the chain"></aside>
      <p class="cm-chains-note">Typed from card text, not simulated</p>
      <div class="cm-chains-legend" aria-label="Legend">${LEGEND.map(([k, t]) => `<span><svg width="34" height="10" aria-hidden="true"><path class="cm-chains-edge k-${k}" d="M2,5 L32,5"/>${k === "multiplies" ? `<path class="cm-chains-inner" d="M2,5 L32,5"/>` : ""}</svg>${esc(t)}</span>`).join("")}<span><svg width="34" height="10" aria-hidden="true"><path class="cm-chains-return" d="M2,5 L32,5"/></svg>loop back</span><span><i class="cm-chains-cap" aria-hidden="true"></i>dead end</span><span><i class="cm-chains-own" aria-hidden="true"></i>owned</span><span><i class="cm-chains-added" aria-hidden="true"></i>added</span><span class="cm-chains-legend-multi" hidden><i class="cm-chains-badge-sample" aria-hidden="true">${BRIDGE_ICON}</i>bridge to another chain</span></div>
    </div>`;
    const root = host.querySelector(".cm-chains");
    const bar = host.querySelector(".cm-chains-bar");
    const pickmenu = host.querySelector(".cm-chains-pickmenu");
    const summary = host.querySelector(".cm-chains-pick");
    const viewport = host.querySelector(".cm-chains-view");
    const world = host.querySelector(".cm-chains-world");
    const aside = host.querySelector(".cm-chains-panel");
    const legendMulti = host.querySelector(".cm-chains-legend-multi");
    const stepsHost = host.querySelector(".cm-chains-steps");

    const apply = () => { world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.s})`; };
    const clampS = (s) => Math.min(2.5, Math.max(0.1, s));
    /* The bar on top and the note and legend below sit over the viewport; fit to what is left. */
    const insets = () => ({top: 104, bottom: 44, side: 16});
    function fit(whole) {
      if (!L) { view = {s: 1, x: 0, y: 0}; apply(); return; }
      const r = viewport.getBoundingClientRect(), i = insets();
      const w = Math.max(80, r.width - 2 * i.side), h = Math.max(80, r.height - i.top - i.bottom);
      /* Fit the chain when it fits at a size that can be read; a bigger chain opens at that
         size on its Starter lane, top left, where reading starts, and the reader pans on.
         Zero and a double tap fit the whole canvas at any size. */
      const all = clampS(Math.min(1.1, w / size.w, h / size.h)), s = whole ? all : Math.max(READABLE, all);
      const x = size.w * s <= w ? i.side + (w - size.w * s) / 2 : i.side;
      const y = size.h * s <= h ? i.top + (h - size.h * s) / 2 : i.top;
      view = {s, x: Math.round(x), y: Math.round(y)};
      apply();
    }
    const zoomAt = (cx, cy, s2) => { s2 = clampS(s2); view.x = cx - (cx - view.x) * (s2 / view.s); view.y = cy - (cy - view.y) * (s2 / view.s); view.s = s2; apply(); };

    /* THE READER'S CHANGES (ADD-7, ADD-8). */
    const edited = (id) => { const e = edits.get(id); return Boolean(e && (e.added.length || e.hidden.length)); };
    function shownOf(id) {
      const b = byId.get(id), ed = edits.get(id);
      if (!b || !edited(id) || !options.rebuild) return b;
      return options.rebuild(b, ed.added.slice(), ed.hidden.slice());
    }
    function recompute() {
      cur.clear();
      for (const id of shownIds) cur.set(id, shownOf(id));
      found.clear();
      bridgeList = shownIds.length > 1 && options.bridges ? (options.bridges(shownIds.map((id) => cur.get(id))) || []) : [];
    }
    const snapshot = () => { const o = {}; for (const [id, e] of edits) o[id] = {added: e.added.slice(), hidden: e.hidden.slice()}; return o; };
    const editFor = (id) => { if (!edits.has(id)) edits.set(id, {added: [], hidden: []}); return edits.get(id); };
    function change(fn) {
      if (!shownIds.length) return;
      past.push(snapshot());
      fn(editFor);
      settle();
    }
    function settle() { recompute(); draw(false); persist(); }
    function persist() {
      const ed = {};
      for (const [id, e] of edits) if (e.added.length || e.hidden.length) ed[id] = {added: e.added.slice(), hidden: e.hidden.slice()};
      if (options.onState) options.onState({chains: shownIds.slice(), chain: shownIds[0] || "", scope, edits: ed, mode});
    }
    function syncBar() {
      bar.querySelector("[data-chain-do=undo]").disabled = !past.length;
      bar.querySelector("[data-chain-do=reset]").disabled = !shownIds.some(edited);
      for (const what of ["save", "export-text", "export-csv"]) bar.querySelector(`[data-chain-do="${what}"]`).disabled = !shownIds.length;
    }
    const bandIndex = (id) => { const b = L && L.bands.find((x) => x.id === id); return b ? b.index : null; };
    const labelOf = (id) => (byId.get(id) || {label: ""}).label;
    /* CAN-9: up to four, two on a phone; a fifth pick is refused by the checkbox itself. */
    function syncPicker() {
      const full = shownIds.length >= maxShown();
      for (const box of pickmenu.querySelectorAll("[data-chain-pick]")) {
        const on = shownIds.includes(box.value);
        box.checked = on;
        box.disabled = !on && full;
        const i = on ? bandIndex(box.value) : null;
        const row = box.closest("label");
        if (i == null) row.removeAttribute("data-band-i"); else row.dataset.bandI = String(i);
        row.classList.toggle("is-on", on);
      }
      const shown = shownIds.map((id) => ({id, i: bandIndex(id)})).sort((a, b) => (a.i ?? 0) - (b.i ?? 0));
      summary.innerHTML = shown.length
        ? shown.map(({id, i}) => `<span class="cm-chains-pick-one"${shown.length > 1 ? ` data-band-i="${i}"` : ""}>${shown.length > 1 ? `<i class="cm-chains-swatch" aria-hidden="true"></i>` : ""}${esc(shown.length > 1 ? shortLabel(labelOf(id)) : `${labelOf(id)} (${byId.get(id).size} cards)`)}</span>`).join("")
        : esc(chains.length ? "No chain" : "No chains in this deck");
      summary.setAttribute("aria-label", shown.length ? `Chains: ${shown.map(({id}) => labelOf(id)).join(", ")}` : "Chains: none");
    }

    /* Candidates, once per chain, target and scope until the canvas changes. */
    function candidatesIn(chainId, target, k) {
      const chain = cur.get(chainId);
      if (!chain || !options.candidates) return [];
      const key = JSON.stringify([chainId, target, k]);
      if (!found.has(key)) found.set(key, options.candidates(chain, target, k, shownIds.filter((id) => id !== chainId).map((id) => cur.get(id))) || []);
      return found.get(key);
    }
    /* ADD-1: the plus shows when a card in any scope fits there; the list opens on the reader's
       scope when it has one, else on the first scope that does, its button pressed. */
    const scopeWith = (chainId, target) => [scope, ...SCOPES.map(([k]) => k).filter((k) => k !== scope)].find((k) => candidatesIn(chainId, target, k).length > 0) || "";
    const nameOf = (id) => { for (const c of cur.values()) { const n = c && c.nodes.find((x) => x.id === id); if (n) return n.name; } return ""; };

    function tileHtml(t) {
      if (t.more) return `<button type="button" class="cm-chains-tile cm-chains-more" data-chain-more="${esc(t.band + "|" + t.lane)}" data-chain-node="${esc(t.id)}" data-band="${esc(t.band)}" data-key="${esc(t.key)}" style="left:${t.x}px;top:${t.y}px;width:${t.w}px;height:${t.h}px"><b>+${t.more} more</b></button>`;
      const n = t.node, d = describe(n.id) || {};
      const on = picked && picked.node === n.id && picked.band === t.band;
      const cls = ["cm-chains-tile", d.owned ? "is-owned" : "", t.dead ? "is-dead" : "", n.commander ? "is-commander" : "", n.added ? "is-added" : "", t.span ? "is-span" : "", on ? "is-picked" : ""].filter(Boolean).join(" ");
      const tag = n.commander ? "Commander" : n.blinkTarget ? "Blink target" : "";
      const status = d.status || (d.owned ? "Owned" : "Not owned");
      /* MUL-3: the other bands this card is also drawn in. */
      const also = L.multi ? [...new Set(L.tiles.filter((x) => x !== t && x.node && x.id === n.id && !x.span).map((x) => x.band))] : [];
      const where = t.span ? t.bands : also;
      return `<button type="button" class="${cls}" data-chain-node="${esc(n.id)}" data-band="${esc(t.band)}" data-key="${esc(t.key)}" aria-pressed="${on}" style="left:${t.x}px;top:${t.y}px;width:${t.w}px;height:${t.h}px" aria-label="${esc(n.name)}${tag ? ", " + tag.toLowerCase() : ""}, ${esc(status.toLowerCase())}${n.added ? ", added" : ""}${where.length ? `, ${t.span ? "in" : "also in"} ${esc(where.map(labelOf).join(" and "))}` : ""}">
        <span class="cm-chains-art">${d.image ? `<img src="${esc(artCrop(d.image))}" alt="" loading="lazy" draggable="false">` : ""}${tag ? `<em>${esc(tag)}</em>` : ""}${where.length && L.multi ? `<span class="cm-chains-also" aria-hidden="true">${where.map((b) => `<i data-band-i="${bandIndex(b)}"></i>`).join("")}</span>` : ""}</span>
        <span class="cm-chains-name">${esc(n.name)}</span>
        <span class="cm-chains-meta"><span class="cm-chains-cost">${d.cost || ""}</span><span class="cm-chains-type">${esc(d.type || "")}</span></span>
        <span class="cm-chains-foot">${d.purpose ? `<span class="cm-chains-purpose">${esc(d.purpose)}</span>` : ""}<span class="cm-chains-mark">${esc(status)}</span></span>
      </button>`;
    }

    /* START TO END: the first chain shown, read by the engine's scripts. */
    function readingOf(chain) {
      const key = chain.id + "|" + chain.nodes.map((n) => n.id).join(",");
      if (!readCache.has(key)) { let r = null; try { r = options.read(chain); } catch { r = null; } readCache.set(key, r); }
      return readCache.get(key);
    }
    function drawSteps() {
      for (const b of bar.querySelectorAll("[data-chain-mode]")) { const on = b.dataset.chainMode === mode; b.classList.toggle("is-on", on); b.setAttribute("aria-pressed", String(on)); }
      root.classList.toggle("is-steps", mode === "steps");
      stepsHost.hidden = mode !== "steps";
      if (mode !== "steps") { stepsHost.innerHTML = ""; return; }
      placeSteps();
      const chain = shownIds.length ? cur.get(shownIds[0]) : null;
      if (!chain) { stepsHost.innerHTML = `<p class="cm-steps-none">${esc(chains.length ? "Pick a chain to read it start to end." : "No chains in this deck.")}</p>`; return; }
      stepsHost.innerHTML = stepsHtml(chain, readingOf(chain), {esc, describe, others: chains, at: readingAt});
      repeatArrow();
    }
    /* The reading starts below the bar, however tall a long chain name makes it. */
    function placeSteps() {
      if (!bar.getBoundingClientRect || !root.getBoundingClientRect) return;
      const top = bar.getBoundingClientRect().bottom - root.getBoundingClientRect().top;
      if (top > 0) stepsHost.style.top = `${Math.round(top + 10)}px`;
    }
    /* The Repeat arrow runs under the row from the last step back to step 1. */
    function repeatArrow() {
      const rep = stepsHost.querySelector(".cm-steps-repeat");
      if (!rep) return;
      const steps = stepsHost.querySelectorAll(".cm-steps-step");
      if (!steps.length) return;
      const box = rep.getBoundingClientRect(), a = steps[0].getBoundingClientRect(), b = steps[steps.length - 1].getBoundingClientRect();
      if (!box.width) return;
      const x1 = Math.round(a.left + a.width / 2 - box.left), x2 = Math.round(b.left + b.width / 2 - box.left), h = Math.round(box.height);
      const svg = rep.querySelector("svg"), path = rep.querySelector("path");
      svg.setAttribute("width", String(Math.round(box.width))); svg.setAttribute("height", String(h));
      path.setAttribute("d", `M${x2},0 V${h - 14} Q${x2},${h - 4} ${x2 - 10},${h - 4} H${x1 + 10} Q${x1},${h - 4} ${x1},${h - 14} V4 M${x1 - 6},10 L${x1},2 L${x1 + 6},10`);
      const label = rep.querySelector("span");
      if (label) label.style.left = Math.round((x1 + x2) / 2) + "px";
    }

    function draw(refit) {
      syncBar();
      drawSteps();
      const list = shownIds.map((id) => cur.get(id)).filter(Boolean);
      L = list.length ? stack(list, {expanded, bridges: bridgeList, open: openBadges}) : null;
      syncPicker();
      legendMulti.hidden = !(L && L.multi);
      if (!L) { world.innerHTML = ""; world.style.width = world.style.height = "0px"; root.classList.add("is-empty"); closePanel(); picked = null; return; }
      root.classList.remove("is-empty");
      root.classList.toggle("is-multi", L.multi);
      if (picked && picked.node && !L.tiles.some((t) => t.node && t.id === picked.node && t.band === picked.band)) picked = null;
      if (picked && picked.edge && !(cur.get(picked.band) || {nodes: []}).nodes.some((n) => n.id === picked.edge[0])) picked = null;
      if (panel && !cur.get(panel.chain)) closePanel();
      size = {w: L.width, h: L.height};
      const marker = (id, cls) => `<marker id="${id}" class="${cls}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z"/></marker>`;
      const mid = pickId + "-a", rid = pickId + "-r";
      const real = (d) => !String(d.from).startsWith("more:") && !String(d.to).startsWith("more:");
      const ends = (d) => `data-from="${esc(d.from)}" data-to="${esc(d.to)}"`;
      world.style.width = L.width + "px"; world.style.height = L.height + "px";
      world.innerHTML = `${L.multi ? L.bands.map((b) => `<div class="cm-chains-band" data-band-i="${b.index}" style="left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px"><b>${esc(b.label)}</b></div>`).join("") : ""}
        ${L.lanes.map((l) => `<div class="cm-chains-lane" style="left:${l.x}px;top:${l.y}px;width:${l.w}px"><h3>${esc(l.name)}</h3><small>${l.count}</small></div>`).join("")}
        <svg class="cm-chains-svg" width="${L.width}" height="${L.height}" aria-hidden="true"><defs>${marker(mid, "cm-chains-head")}${marker(rid, "cm-chains-head is-return")}</defs>
          ${L.edges.map((d) => `<path class="cm-chains-edge k-${d.kind} r-${d.route}" ${ends(d)} data-band="${esc(d.band)}" d="${d.path}" marker-end="url(#${mid})"/>${d.kind === "multiplies" ? `<path class="cm-chains-inner" ${ends(d)} d="${d.path}"/>` : ""}`).join("")}
          ${[...L.arcs, ...L.hooks].map((a) => `<path class="cm-chains-return${a.closed ? " is-closed" : ""}${a.track === undefined ? "" : " is-hook"}" ${ends(a)} data-band="${esc(a.band)}" d="${a.path}" marker-end="url(#${rid})"/>`).join("")}
          ${L.links.map((k) => `<path class="cm-chains-link" ${ends(k)} d="${k.path}"/>`).join("")}
          ${L.bridges.map((b) => `<path class="cm-chains-bridge k-${b.kind}" data-band-i="${b.toIndex}" ${ends(b)} data-badge="${esc(b.badge)}" d="${b.path}" marker-end="url(#${mid})"/>`).join("")}
          ${[...L.edges, ...L.arcs, ...L.hooks].filter(real).map((d) => `<path class="cm-chains-hit" data-edge-from="${esc(d.from)}" data-edge-to="${esc(d.to)}" data-band="${esc(d.band)}" d="${d.path}"/>`).join("")}
        </svg>
        ${L.labels.map((l) => `<span class="cm-chains-label k-${l.kind}${l.end ? " is-end" : ""}" data-from="${esc(l.from)}" style="left:${l.x}px;top:${l.y}px">${esc(l.text)}</span>`).join("")}
        ${[...L.arcs.filter((a) => a.label).map((a) => ({...a.label, from: a.from, to: a.to})), ...L.hookLabels].map((l) => `<span class="cm-chains-label is-return${l.end ? " is-end" : ""}" data-from="${esc(l.from)}" data-to="${esc(l.to)}" style="left:${l.x}px;top:${l.y}px">${esc(l.text)}</span>`).join("")}
        ${L.bridges.map((b) => `<span class="cm-chains-label is-bridge" data-band-i="${b.toIndex}" ${ends(b)} style="left:${b.label.x}px;top:${b.label.y}px">${esc(b.label.text)}</span>`).join("")}
        ${L.tiles.map(tileHtml).join("")}
        ${L.badges.map((b) => `<button type="button" class="cm-chains-badge${b.on ? " is-on" : ""}" data-chain-bridge="${esc(b.key)}" data-band-i="${b.toIndex}" aria-pressed="${b.on}" aria-label="${esc(nameOf(b.node))} bridges to ${esc(labelOf(b.to))}, ${b.joins} join${b.joins === 1 ? "" : "s"}" title="Bridges to ${esc(labelOf(b.to))}" style="left:${b.x}px;top:${b.y}px">${BRIDGE_ICON}</button>`).join("")}`;
      if (refit) fit(); else apply();
      showPick();
      if (panel) drawPanel();
    }

    /* WHAT IS PICKED. A card shows what can be done with it beside it: a plus when a card could
       follow it (ADD-1; the tall commander has one per band), Open for the card inspector
       (CAN-4), Hide or Remove (ADD-8). A line shows a plus at its middle when a card could go
       between its two ends (ADD-3). */
    const plusHtml = (chainId, label, title, cls = "") => `<button type="button" class="cm-chains-tool is-plus${cls}" data-chain-do="plus" data-chain-band="${esc(chainId)}"${L.multi ? ` data-band-i="${bandIndex(chainId)}"` : ""} aria-label="${esc(label)}${L.multi ? " in " + esc(labelOf(chainId)) : ""}" title="${esc(title)}">+</button>`;
    function showPick() {
      for (const el of world.querySelectorAll(".cm-chains-tools,.cm-chains-plus")) el.remove();
      for (const el of world.querySelectorAll(".is-picked")) { el.classList.remove("is-picked"); if (el.hasAttribute("aria-pressed")) el.setAttribute("aria-pressed", "false"); }
      if (!picked || !L) { light(""); return; }
      if (picked.node) {
        const t = L.tiles.find((x) => x.node && x.id === picked.node && x.band === picked.band);
        const tile = t && world.querySelector(`[data-key="${cssId(t.key)}"]`);
        if (!t || !tile) return;
        tile.classList.add("is-picked"); tile.setAttribute("aria-pressed", "true");
        const n = t.node, d = describe(n.id) || {};
        const bands = (t.span ? t.bands : [t.band]).filter((b) => scopeWith(b, {after: n.id}));
        const tools = document.createElement("div");
        tools.className = "cm-chains-tools";
        tools.style.cssText = `left:${t.x + 6}px;top:${t.y + 6}px;width:${t.w - 12}px`;
        tools.innerHTML = `${bands.map((b) => plusHtml(b, `Add a card that joins ${n.name}`, "Add a card that joins this one")).join("")}${d.cardId ? `<button type="button" class="cm-chains-tool" data-action="card" data-card="${esc(d.cardId)}" title="Open the card">Open</button>` : ""}<button type="button" class="cm-chains-tool" data-chain-do="${n.added ? "remove" : "hide"}" title="${n.added ? "Take this card off the canvas" : "Hide this card on the canvas; the deck keeps it"}">${n.added ? "Remove" : "Hide"}</button>`;
        world.appendChild(tools);
        light(n.id);
      } else if (picked.edge) {
        const [a, b] = picked.edge;
        for (const el of world.querySelectorAll("[data-from][data-band]")) if (el.dataset.from === a && el.dataset.to === b && el.dataset.band === picked.band) el.classList.add("is-picked");
        const hit = [...world.querySelectorAll(".cm-chains-hit")].find((p) => p.dataset.edgeFrom === a && p.dataset.edgeTo === b && p.dataset.band === picked.band);
        if (!hit) { picked = null; light(""); return; }
        if (!scopeWith(picked.band, {between: [a, b]})) return;
        let at = {x: 0, y: 0};
        try { const len = hit.getTotalLength(); at = hit.getPointAtLength(len / 2); } catch { /* no geometry outside a browser */ }
        const holder = document.createElement("div");
        holder.innerHTML = plusHtml(picked.band, `Insert a card between ${nameOf(a)} and ${nameOf(b)}`, "Insert a card between these two", " cm-chains-plus");
        const plus = holder.firstElementChild;
        plus.style.cssText = `left:${Math.round(at.x)}px;top:${Math.round(at.y)}px`;
        world.appendChild(plus);
      }
    }
    const cssId = (id) => (typeof CSS !== "undefined" && CSS.escape ? CSS.escape(id) : String(id).replace(/["\\]/g, "\\$&"));
    function pick(p) {
      picked = p;
      if (panel && !(p && panel.chain === p.band && JSON.stringify(panel.target) === JSON.stringify(p.node ? {after: p.node} : {between: p.edge}))) closePanel();
      showPick();
    }

    /* THE LIST (ADD-4 to ADD-7): scope, then a row per card, the cards touching the most chains
       shown first, each with a chip per other chain it joins in that chain's color (ADD-5,
       ADD-6). Tapping a row opens the card in the inspector; Add places it. */
    /* A card that could join X either acts on X (it goes before X) or X acts on it (after). */
    function afterTitle(list, x) {
      const into = (c) => (c.via || []).length && c.via.every((v) => v.to === x), out = (c) => (c.via || []).length && c.via.every((v) => v.from === x);
      if (list.length && list.every(into)) return "Add before";
      if (list.length && list.every(out)) return "Add after";
      return "Cards that join";
    }
    /* The list stands over the canvas's right side: keep what it extends in view to its left. */
    function keepInView(target) {
      const el = target.after ? world.querySelector(`.is-picked[data-chain-node]`) : world.querySelector(".cm-chains-plus");
      if (!el || aside.hidden) return;
      const r = el.getBoundingClientRect(), p = aside.getBoundingClientRect(), v = viewport.getBoundingClientRect();
      if (r.right > p.left - 16 && p.left - v.left > 200) { view.x -= r.right - (p.left - 24); apply(); }
    }
    function openPanel(target, chainId) { const k = scopeWith(chainId, target); if (k && k !== scope) { scope = k; persist(); } panel = {target, chain: chainId}; drawPanel(); aside.hidden = false; keepInView(target); const first = aside.querySelector("[data-chain-scope]"); if (first) first.focus(); }
    function closePanel() { panel = null; aside.hidden = true; aside.innerHTML = ""; }
    function drawPanel() {
      if (!panel || !cur.get(panel.chain)) return closePanel();
      const t = panel.target;
      const list = candidatesIn(panel.chain, t, scope);
      const title = t.after ? `${esc(afterTitle(list, t.after))} ${esc(nameOf(t.after))}` : `Insert between ${esc(nameOf(t.between[0]))} and ${esc(nameOf(t.between[1]))}`;
      const chip = (id) => (bandIndex(id) == null ? "" : `<span class="cm-chains-chip" data-band-i="${bandIndex(id)}">${esc(shortLabel(labelOf(id)))}</span>`);
      aside.innerHTML = `<header><div><h4>${title}</h4>${L && L.multi ? `<p class="cm-chains-panel-band" data-band-i="${bandIndex(panel.chain)}"><i class="cm-chains-swatch" aria-hidden="true"></i>${esc(labelOf(panel.chain))}</p>` : ""}</div><button type="button" class="cm-chains-close" data-chain-do="close" aria-label="Close the list">×</button></header>
        <div class="cm-chains-scope" role="group" aria-label="Where cards come from">${SCOPES.map(([k, label]) => `<button type="button" class="v-button compact${scope === k ? " is-on" : ""}" data-chain-scope="${k}" aria-pressed="${scope === k}">${label}</button>`).join("")}</div>
        <ol class="cm-chains-cands">${list.slice(0, LIST_MAX).map((c) => `<li class="cm-chains-cand">
          <button type="button" class="cm-chains-cand-card"${c.cardId ? ` data-action="card" data-card="${esc(c.cardId)}"` : ""} aria-label="Open ${esc(c.name)}">
            <span class="cm-chains-cand-art">${c.image ? `<img src="${esc(artCrop(c.image))}" alt="" loading="lazy">` : ""}</span>
            <span class="cm-chains-cand-text"><b>${esc(c.name)}</b>${c.purpose ? `<span class="cm-chains-purpose">${esc(c.purpose)}</span>` : ""}<small>${esc(c.sentence || "")}</small>${(c.chains || []).length ? `<span class="cm-chains-chips">${c.chains.map(chip).join("")}</span>` : ""}<span class="cm-chains-cand-own${c.owned ? " is-owned" : ""}">${esc(c.status || (c.owned ? "Owned" : "Not owned"))}${!c.owned && Number.isFinite(c.price) ? ` · ${esc(c.money ? c.money : "$" + c.price.toFixed(2))}` : ""}</span></span>
          </button>
          <button type="button" class="v-button compact" data-chain-add="${esc(c.id)}">Add</button>
        </li>`).join("") || `<li class="cm-chains-cand-none">No card in this scope fits here.</li>`}</ol>
        ${list.length > LIST_MAX ? `<p class="cm-chains-cand-more">${LIST_MAX} of ${list.length}, the strongest first</p>` : ""}`;
    }
    aside.addEventListener("click", (ev) => {
      const el = ev.target.closest && ev.target.closest("[data-chain-scope],[data-chain-add],[data-chain-do]");
      if (!el) return;
      if (el.dataset.chainScope) { scope = el.dataset.chainScope; drawPanel(); showPick(); persist(); return; }
      if (el.dataset.chainDo === "close") { closePanel(); viewport.focus(); return; }
      if (el.dataset.chainAdd && panel) {
        const id = el.dataset.chainAdd, chainId = panel.chain;
        change((get) => {
          const ed = get(chainId);
          if (ed.hidden.includes(id)) ed.hidden = ed.hidden.filter((x) => x !== id);
          else if (!ed.added.includes(id)) ed.added.push(id);
        });
        closePanel();
        pick({node: id, band: chainId});
      }
    });

    /* The bar: undo, reset, save, export. With several chains, a card in two of them is saved
       and listed once; the table keeps a row per chain it sits in. */
    function rowsOut() {
      return shownIds.flatMap((id) => { const c = cur.get(id); return c ? c.nodes.map((n) => { const d = describe(n.id) || {}; return {id: n.id, chain: c.label, name: n.name, lane: n.lane, owned: Boolean(d.owned), purpose: d.purpose || ""}; }) : []; });
    }
    const unique = (rows) => [...new Map(rows.map((r) => [r.id, r])).values()];
    const canvasLabel = () => (shownIds.length === 1 ? labelOf(shownIds[0]) : shownIds.map((id) => shortLabel(labelOf(id))).join(" + "));
    bar.addEventListener("click", (ev) => {
      const m = ev.target.closest && ev.target.closest("[data-chain-mode]");
      if (m && m.dataset.chainMode !== mode) { mode = m.dataset.chainMode; choose(shownIds); persist(); return; }
      const el = ev.target.closest && ev.target.closest("[data-chain-do]");
      if (!el || el.disabled) return;
      const what = el.dataset.chainDo;
      if (what === "undo" && past.length) { const back = past.pop(); edits.clear(); for (const [id, e] of Object.entries(back)) edits.set(id, e); settle(); }
      else if (what === "reset" && shownIds.some(edited)) change((get) => { for (const id of shownIds) if (edited(id)) { const e = get(id); e.added = []; e.hidden = []; } });
      else if (what === "save" && shownIds.length && options.save) options.save(unique(rowsOut()).map((r) => r.id), {label: canvasLabel(), chains: shownIds.map((id) => cur.get(id))});
      else if ((what === "export-text" || what === "export-csv") && shownIds.length && options.download) {
        const stem = `CrankMagic-${fileSafe(options.deckName)}-${fileSafe(canvasLabel())}`;
        /* OUT-2: a plain list any deck site takes, and a table that says where each card sat. */
        if (what === "export-text") options.download(stem + ".txt", unique(rowsOut()).map((r) => `1 ${r.name}`).join("\n") + "\n", "text/plain");
        else options.download(stem + ".csv", [["deck", "chain", "lane", "card", "owned", "purpose"].join(","), ...rowsOut().map((r) => [options.deckName || "", r.chain, r.lane, r.name, r.owned ? "yes" : "no", r.purpose].map(csvCell).join(","))].join("\n") + "\n", "text/csv");
        const menu = el.closest("details"); if (menu) menu.open = false;
      }
    });

    function choose(ids, quiet) {
      shownIds = [...new Set(ids || [])].filter((id) => byId.has(id)).slice(0, mode === "steps" ? 1 : maxShown());
      readingAt = 0;
      for (const id of [...expanded.keys()]) if (!shownIds.includes(id)) expanded.delete(id);
      picked = null;
      closePanel();
      openBadges.clear();
      recompute();
      draw(true);
      if (!quiet) persist();
      if (!quiet && options.onChange) options.onChange(shownIds.slice());
    }
    /* CAN-2: unpicking every chain leaves an empty canvas with the picker still open. */
    pickmenu.addEventListener("change", (ev) => {
      const box = ev.target.closest && ev.target.closest("[data-chain-pick]");
      if (!box) return;
      /* Start to end shows one chain at a time: a pick replaces it. */
      if (mode === "steps") { choose(box.checked ? [box.value] : []); pickmenu.open = false; return; }
      const next = shownIds.filter((id) => id !== box.value);
      if (box.checked) { if (next.length >= maxShown()) { box.checked = false; return; } next.push(box.value); }
      choose(next);
      pickmenu.open = true;
    });

    /* Pan and zoom, the radial graph's gestures (CAN-8): wheel zooms about the cursor, a drag
       of more than five pixels pans, two fingers pinch, a double tap on touch fits the chain,
       arrows pan, plus and minus zoom, zero fits. A drag never picks the card it ended on. */
    /* A card under the pointer, or focused, lights its own lines and labels, and every copy of
       it in other bands with the link between them (MUL-3), and dims the rest. With nothing
       under the pointer, the picked card stays lit. */
    function light(id) {
      if (!id && picked && picked.node) id = picked.node;
      world.classList.toggle("is-lit", Boolean(id));
      for (const el of world.querySelectorAll("[data-from]")) el.classList.toggle("is-on", Boolean(id) && (el.dataset.from === id || el.dataset.to === id));
      for (const el of world.querySelectorAll("[data-chain-node]")) el.classList.toggle("is-on", el.dataset.chainNode === id);
    }
    const nodeAt = (ev) => { const t = ev.target.closest && ev.target.closest("[data-chain-node]"); return t ? t.dataset.chainNode : ""; };
    world.addEventListener("pointerover", (ev) => { if (!drag || !drag.moved) light(nodeAt(ev)); });
    world.addEventListener("pointerleave", () => light(""));
    world.addEventListener("focusin", (ev) => light(nodeAt(ev)));
    world.addEventListener("focusout", () => light(""));
    const points = new Map();
    let drag = null, pinch = null, swallow = false, lastTap = null;
    const local = (ev) => { const r = viewport.getBoundingClientRect(); return {x: ev.clientX - r.left, y: ev.clientY - r.top}; };
    viewport.addEventListener("pointerdown", (ev) => {
      if (ev.button) return;
      points.set(ev.pointerId, local(ev));
      if (points.size === 1) { const p = local(ev); drag = {x: p.x, y: p.y, vx: view.x, vy: view.y, moved: false, id: ev.pointerId}; }
      if (points.size === 2) {
        const [a, b] = [...points.values()];
        pinch = {d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: view.s};
        if (drag) drag.moved = true;
      }
    });
    viewport.addEventListener("pointermove", (ev) => {
      if (!points.has(ev.pointerId)) return;
      points.set(ev.pointerId, local(ev));
      if (points.size >= 2 && pinch) {
        const [a, b] = [...points.values()];
        zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch.s * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d));
        return;
      }
      if (!drag) return;
      const p = local(ev);
      if (!drag.moved && Math.hypot(p.x - drag.x, p.y - drag.y) > 5) {
        drag.moved = true;
        try { viewport.setPointerCapture(ev.pointerId); } catch { /* the pointer already left */ }
        viewport.classList.add("is-panning");
      }
      if (drag.moved) { view.x = drag.vx + p.x - drag.x; view.y = drag.vy + p.y - drag.y; apply(); }
    });
    const end = (ev) => {
      if (!points.has(ev.pointerId)) return;
      const p = points.get(ev.pointerId);
      points.delete(ev.pointerId);
      if (points.size < 2) pinch = null;
      if (drag && drag.id === ev.pointerId) {
        if (drag.moved) swallow = true;
        else if (ev.pointerType === "touch") {
          const now = performance.now();
          if (lastTap && now - lastTap.t < 300 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 24) { fit(true); lastTap = null; swallow = true; }
          else lastTap = {t: now, x: p.x, y: p.y};
        }
        drag = null;
        viewport.classList.remove("is-panning");
      }
    };
    viewport.addEventListener("pointerup", end);
    viewport.addEventListener("pointercancel", end);
    /* A tap picks: a card, a line, a bridge badge, or nothing (tap the empty canvas). Open is
       the one control that leaves the canvas, through the app's own card inspector. */
    viewport.addEventListener("click", (ev) => {
      if (swallow) { swallow = false; ev.stopPropagation(); ev.preventDefault(); return; }
      const at = (sel) => ev.target.closest && ev.target.closest(sel);
      const more = at("[data-chain-more]");
      if (more) {
        ev.stopPropagation(); ev.preventDefault();
        const [band, lane] = more.dataset.chainMore.split("|");
        if (!expanded.has(band)) expanded.set(band, new Set());
        expanded.get(band).add(lane);
        draw(false);
        return;
      }
      if (at("[data-action=card]")) return;
      const badge = at("[data-chain-bridge]");
      if (badge) {
        /* MUL-2: a badge draws its bridging lines; tapped again, they go. */
        ev.stopPropagation(); ev.preventDefault();
        const k = badge.dataset.chainBridge;
        if (openBadges.has(k)) openBadges.delete(k); else openBadges.add(k);
        draw(false);
        return;
      }
      const tool = at("[data-chain-do]");
      if (tool) {
        ev.stopPropagation(); ev.preventDefault();
        const what = tool.dataset.chainDo;
        if (what === "plus" && picked) openPanel(picked.node ? {after: picked.node} : {between: picked.edge.slice()}, tool.dataset.chainBand || picked.band);
        else if (what === "hide" && picked && picked.node) {
          const id = picked.node, bands = picked.band === "span" && L.span ? L.span.bands.slice() : [picked.band];
          picked = null;
          change((get) => { for (const b of bands) { const ed = get(b); if (!ed.hidden.includes(id)) ed.hidden.push(id); } });
        } else if (what === "remove" && picked && picked.node) {
          const id = picked.node, band = picked.band;
          picked = null;
          change((get) => { const ed = get(band); ed.added = ed.added.filter((x) => x !== id); });
        }
        return;
      }
      const tile = at("[data-chain-node]");
      if (tile) { ev.stopPropagation(); ev.preventDefault(); const p = {node: tile.dataset.chainNode, band: tile.dataset.band}; pick(picked && picked.node === p.node && picked.band === p.band ? null : p); return; }
      const hit = at(".cm-chains-hit");
      if (hit) { ev.stopPropagation(); ev.preventDefault(); pick({edge: [hit.dataset.edgeFrom, hit.dataset.edgeTo], band: hit.dataset.band}); return; }
      if (picked) pick(null);
    }, true);
    viewport.addEventListener("wheel", (ev) => { ev.preventDefault(); const p = local(ev); zoomAt(p.x, p.y, view.s * Math.exp(-ev.deltaY * 0.001)); }, {passive: false});
    viewport.addEventListener("keydown", (ev) => {
      if (ev.target !== viewport) { if (ev.key === "Escape" && picked) { pick(null); ev.preventDefault(); } return; }
      const pan = {ArrowLeft: [25, 0], ArrowRight: [-25, 0], ArrowUp: [0, 25], ArrowDown: [0, -25]}[ev.key];
      const r = viewport.getBoundingClientRect();
      if (pan) { view.x += pan[0]; view.y += pan[1]; apply(); }
      else if (ev.key === "+" || ev.key === "=") zoomAt(r.width / 2, r.height / 2, view.s * 1.2);
      else if (ev.key === "-" || ev.key === "_") zoomAt(r.width / 2, r.height / 2, view.s / 1.2);
      else if (ev.key === "0") fit(true);
      else if (ev.key === "Escape" && (picked || panel)) { closePanel(); pick(null); }
      else return;
      ev.preventDefault();
    });
    aside.addEventListener("keydown", (ev) => { if (ev.key === "Escape") { closePanel(); viewport.focus(); } });
    pickmenu.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && pickmenu.open) { pickmenu.open = false; summary.focus(); } });
    let lastSize = "";
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(() => {
      const r = viewport.getBoundingClientRect(), k = Math.round(r.width) + "x" + Math.round(r.height);
      if (k === lastSize || r.width <= 0) return;
      lastSize = k;
      /* A phone keeps two chains (CAN-9). */
      if (shownIds.length > maxShown()) choose(shownIds.slice(0, maxShown())); else fit();
    }) : null;
    if (observer) observer.observe(viewport);
    stepsHost.addEventListener("click", (ev) => {
      const way = ev.target.closest && ev.target.closest("[data-chain-reading]");
      if (way) { readingAt = Number(way.dataset.chainReading) || 0; drawSteps(); return; }
      const go = ev.target.closest && ev.target.closest("[data-chain-goto]");
      if (go && byId.has(go.dataset.chainGoto)) choose([go.dataset.chainGoto]);
    });
    const stepsObserver = typeof ResizeObserver === "function" ? new ResizeObserver(() => { if (mode === "steps") placeSteps(); repeatArrow(); }) : null;
    if (stepsObserver) { stepsObserver.observe(stepsHost); stepsObserver.observe(bar); }

    /* The chains from the last visit: `chains` since ROB-624, `chain` before it. */
    let want = Array.isArray(saved.chains) ? saved.chains : saved.chain !== undefined ? (saved.chain ? [saved.chain] : []) : options.chainId ? [options.chainId] : null;
    const asked = want;
    if (want) want = want.filter((id) => byId.has(id));
    if (!want || (asked.length && !want.length)) want = chains[0] ? [chains[0].id] : [];
    choose(want, true);
    return {
      select: (id) => choose(id ? [id] : [], true),
      show: (ids) => choose(ids, true),
      current: () => shownIds[0] || "",
      shown: () => shownIds.slice(),
      chain: () => (shownIds.length ? cur.get(shownIds[0]) : null),
      layout: () => L,
      fit: () => fit(true),
      view: () => ({...view}),
      mode: () => mode,
      reading: () => (shownIds.length && options.read ? readingOf(cur.get(shownIds[0])) : null),
      destroy() { if (observer) observer.disconnect(); if (stepsObserver) stepsObserver.disconnect(); host.innerHTML = ""; }
    };
  }

  return {layout, stack, connect, mount, stepsHtml, artCrop, LANES, KINDS, SCOPES, CAP, TILE_W, TILE_H, MAX_SHOWN, PHONE_MAX, PHONE_W};
});
