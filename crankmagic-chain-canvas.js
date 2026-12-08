/* The chain canvas: one of a deck's chains, read left to right (Linear ROB-622, chain canvas
 * phase 2; Rob's requirements CAN-1 to CAN-8 and CAN-10, 2026-12-08).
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
    const arcZone = overs.length ? 22 + overs.length * RETURN_STEP : 0;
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
    return {width, height, top, lanes, tiles, edges: drawn, labels, arcs, hooks: hooks.map(({from, to, kind, says, closed, path, track, ids}) => ({from, to, kind, says, closed, path, track, ids})), hookLabels};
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

  function mount(host, options) {
    const esc = options.esc || ((s) => String(s).replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[c])));
    const chains = options.chains || [];
    const describe = options.describe || (() => ({}));
    let current = null;
    let expanded = new Set();
    let view = {s: 1, x: 0, y: 0};
    let size = {w: 0, h: 0};
    const pickId = "cm-chain-pick-" + Math.random().toString(36).slice(2, 8);

    host.innerHTML = `<div class="cm-chains">
      <div class="cm-chains-bar">
        <label for="${pickId}" class="cm-visually-hidden">Chain</label>
        <select id="${pickId}" class="cm-chains-pick" aria-label="Chain">
          <option value="">${chains.length ? "No chain" : "No chains in this deck"}</option>
          ${chains.map((c) => `<option value="${esc(c.id)}">${esc(c.label)} (${c.size} cards)</option>`).join("")}
        </select>
      </div>
      <div class="cm-chains-view" tabindex="0" role="img" aria-label="Chain canvas. Drag to pan. Pinch or mouse wheel to zoom. Arrow keys pan, plus and minus zoom, zero fits the chain.">
        <div class="cm-chains-world"></div>
      </div>
      <p class="cm-chains-note">Typed from card text, not simulated</p>
      <div class="cm-chains-legend" aria-label="Legend">${LEGEND.map(([k, t]) => `<span><svg width="34" height="10" aria-hidden="true"><path class="cm-chains-edge k-${k}" d="M2,5 L32,5"/>${k === "multiplies" ? `<path class="cm-chains-inner" d="M2,5 L32,5"/>` : ""}</svg>${esc(t)}</span>`).join("")}<span><svg width="34" height="10" aria-hidden="true"><path class="cm-chains-return" d="M2,5 L32,5"/></svg>loop back</span><span><i class="cm-chains-cap" aria-hidden="true"></i>dead end</span><span><i class="cm-chains-own" aria-hidden="true"></i>owned</span></div>
    </div>`;
    const select = host.querySelector(".cm-chains-pick");
    const viewport = host.querySelector(".cm-chains-view");
    const world = host.querySelector(".cm-chains-world");

    const apply = () => { world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.s})`; };
    const clampS = (s) => Math.min(2.5, Math.max(0.2, s));
    /* The bar on top and the note and legend below sit over the viewport; fit to what is left. */
    const insets = () => ({top: 58, bottom: 44, side: 16});
    function fit(whole) {
      if (!current) { view = {s: 1, x: 0, y: 0}; apply(); return; }
      const r = viewport.getBoundingClientRect(), i = insets();
      const w = Math.max(80, r.width - 2 * i.side), h = Math.max(80, r.height - i.top - i.bottom);
      /* Fit the chain when it fits at a size that can be read; a bigger chain opens at that
         size on its Starter lane, top left, where reading starts, and the reader pans on.
         Zero and a double tap fit the whole chain at any size. */
      const all = clampS(Math.min(1.1, w / size.w, h / size.h)), s = whole ? all : Math.max(READABLE, all);
      const x = size.w * s <= w ? i.side + (w - size.w * s) / 2 : i.side;
      const y = size.h * s <= h ? i.top + (h - size.h * s) / 2 : i.top;
      view = {s, x: Math.round(x), y: Math.round(y)};
      apply();
    }
    const zoomAt = (cx, cy, s2) => { s2 = clampS(s2); view.x = cx - (cx - view.x) * (s2 / view.s); view.y = cy - (cy - view.y) * (s2 / view.s); view.s = s2; apply(); };

    function tileHtml(t) {
      if (t.more) return `<button type="button" class="cm-chains-tile cm-chains-more" data-chain-more="${esc(t.lane)}" data-chain-node="${esc(t.id)}" style="left:${t.x}px;top:${t.y}px;width:${t.w}px;height:${t.h}px"><b>+${t.more} more</b></button>`;
      const n = t.node, d = describe(n.id) || {};
      const cls = ["cm-chains-tile", d.owned ? "is-owned" : "", t.dead ? "is-dead" : "", n.commander ? "is-commander" : ""].filter(Boolean).join(" ");
      const tag = n.commander ? "Commander" : n.blinkTarget ? "Blink target" : "";
      const act = d.cardId ? ` data-action="card" data-card="${esc(d.cardId)}"` : "";
      return `<button type="button" class="${cls}"${act} data-chain-node="${esc(n.id)}" style="left:${t.x}px;top:${t.y}px;width:${t.w}px;height:${t.h}px" aria-label="${esc(n.name)}${tag ? ", " + tag.toLowerCase() : ""}${d.owned ? ", owned" : ", not owned"}">
        <span class="cm-chains-art">${d.image ? `<img src="${esc(artCrop(d.image))}" alt="" loading="lazy" draggable="false">` : ""}${tag ? `<em>${esc(tag)}</em>` : ""}</span>
        <span class="cm-chains-name">${esc(n.name)}</span>
        <span class="cm-chains-meta"><span class="cm-chains-cost">${d.cost || ""}</span><span class="cm-chains-type">${esc(d.type || "")}</span></span>
        <span class="cm-chains-foot">${d.purpose ? `<span class="cm-chains-purpose">${esc(d.purpose)}</span>` : ""}<span class="cm-chains-mark">In deck</span></span>
      </button>`;
    }

    function draw(refit) {
      if (!current) { world.innerHTML = ""; world.style.width = world.style.height = "0px"; host.querySelector(".cm-chains").classList.add("is-empty"); return; }
      host.querySelector(".cm-chains").classList.remove("is-empty");
      const L = layout(current, {expanded});
      size = {w: L.width, h: L.height};
      const marker = (id, cls) => `<marker id="${id}" class="${cls}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z"/></marker>`;
      const mid = pickId + "-a", rid = pickId + "-r";
      world.style.width = L.width + "px"; world.style.height = L.height + "px";
      world.innerHTML = `${L.lanes.map((l) => `<div class="cm-chains-lane" style="left:${l.x}px;width:${l.w}px"><h3>${esc(l.name)}</h3><small>${l.count}</small></div>`).join("")}
        <svg class="cm-chains-svg" width="${L.width}" height="${L.height}" aria-hidden="true"><defs>${marker(mid, "cm-chains-head")}${marker(rid, "cm-chains-head is-return")}</defs>
          ${L.edges.map((d) => { const ends = `data-from="${esc(d.from)}" data-to="${esc(d.to)}"`; return `<path class="cm-chains-edge k-${d.kind} r-${d.route}" ${ends} d="${d.path}" marker-end="url(#${mid})"/>${d.kind === "multiplies" ? `<path class="cm-chains-inner" ${ends} d="${d.path}"/>` : ""}`; }).join("")}
          ${[...L.arcs, ...L.hooks].map((a) => `<path class="cm-chains-return${a.closed ? " is-closed" : ""}${a.track === undefined ? "" : " is-hook"}" data-from="${esc(a.from)}" data-to="${esc(a.to)}" d="${a.path}" marker-end="url(#${rid})"/>`).join("")}
        </svg>
        ${L.labels.map((l) => `<span class="cm-chains-label k-${l.kind}" data-from="${esc(l.from)}" style="left:${l.x}px;top:${l.y}px">${esc(l.text)}</span>`).join("")}
        ${[...L.arcs.map((a) => ({...a.label, from: a.from, to: a.to})), ...L.hookLabels].map((l) => `<span class="cm-chains-label is-return${l.end ? " is-end" : ""}" data-from="${esc(l.from)}" data-to="${esc(l.to)}" style="left:${l.x}px;top:${l.y}px">${esc(l.text)}</span>`).join("")}
        ${L.tiles.map(tileHtml).join("")}`;
      if (refit) fit(); else apply();
    }

    function choose(id, quiet) {
      current = chains.find((c) => c.id === id) || null;
      expanded = new Set();
      select.value = current ? current.id : "";
      draw(true);
      if (!quiet && options.onChange) options.onChange(current ? current.id : "");
    }
    select.addEventListener("change", () => {
      choose(select.value);
      /* CAN-2: clearing leaves an empty canvas with the picker open for the next choice. */
      if (!select.value) { try { select.showPicker && select.showPicker(); } catch { select.focus(); } }
    });

    /* Pan and zoom, the radial graph's gestures (CAN-8): wheel zooms about the cursor, a drag
       of more than five pixels pans, two fingers pinch, a double tap on touch fits the chain,
       arrows pan, plus and minus zoom, zero fits. A drag never opens the card it ended on. */
    /* A card under the pointer, or focused, lights its own lines and labels and dims the rest:
       in a 26-card chain the lines into one card are otherwise lost among the others. */
    function light(id) {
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
    viewport.addEventListener("click", (ev) => {
      if (swallow) { swallow = false; ev.stopPropagation(); ev.preventDefault(); return; }
      const more = ev.target.closest && ev.target.closest("[data-chain-more]");
      if (more) { ev.stopPropagation(); ev.preventDefault(); expanded.add(more.dataset.chainMore); draw(false); }
    }, true);
    viewport.addEventListener("wheel", (ev) => { ev.preventDefault(); const p = local(ev); zoomAt(p.x, p.y, view.s * Math.exp(-ev.deltaY * 0.001)); }, {passive: false});
    viewport.addEventListener("keydown", (ev) => {
      const pan = {ArrowLeft: [25, 0], ArrowRight: [-25, 0], ArrowUp: [0, 25], ArrowDown: [0, -25]}[ev.key];
      const r = viewport.getBoundingClientRect();
      if (pan) { view.x += pan[0]; view.y += pan[1]; apply(); }
      else if (ev.key === "+" || ev.key === "=") zoomAt(r.width / 2, r.height / 2, view.s * 1.2);
      else if (ev.key === "-" || ev.key === "_") zoomAt(r.width / 2, r.height / 2, view.s / 1.2);
      else if (ev.key === "0") fit(true);
      else return;
      ev.preventDefault();
    });
    let lastSize = "";
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(() => { const r = viewport.getBoundingClientRect(), k = Math.round(r.width) + "x" + Math.round(r.height); if (k !== lastSize && r.width > 0) { lastSize = k; fit(); } }) : null;
    if (observer) observer.observe(viewport);

    const first = options.chainId && chains.some((c) => c.id === options.chainId) ? options.chainId : options.chainId === "" ? "" : (chains[0] ? chains[0].id : "");
    choose(first, true);
    return {
      select: (id) => choose(id, true),
      current: () => (current ? current.id : ""),
      fit: () => fit(true),
      view: () => ({...view}),
      destroy() { if (observer) observer.disconnect(); host.innerHTML = ""; }
    };
  }

  return {layout, mount, artCrop, LANES, KINDS, CAP, TILE_W, TILE_H};
});
