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
  /* ADD-4: where candidates come from. Color identity always fits the commander. */
  const SCOPES = [["deck", "In this deck"], ["owned", "Owned, not in deck"], ["unowned", "Not owned"]];
  const LIST_MAX = 60;
  const csvCell = (v) => { const s = String(v == null ? "" : v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const fileSafe = (s) => String(s || "chain").replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "");

  /* mount(host, options)
       chains     the deck's chains from CrankChains.find
       describe   id -> {cardId, image, cost, type, purpose, owned, status}
       rebuild    (chain, addedIds, hiddenIds) -> the chain redrawn for the cards now shown (ADD-9)
       candidates (chain, {after: id} | {between: [a, b]}, scope) -> rows for the list (ADD-2 to ADD-6)
       save       (ids, chain) -> opens the existing Add to group dialog (OUT-1)
       download   (name, content, type) (OUT-2)
       deckName   for the export
       state      {chain, scope, edits: {chainId: {added, hidden}}} from the last visit (OUT-3)
       onState    (state) after every change */
  function mount(host, options) {
    const esc = options.esc || ((s) => String(s).replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[c])));
    const chains = options.chains || [];
    const describe = options.describe || (() => ({}));
    const saved = options.state || {};
    /* Per chain, what the reader changed: cards added, cards hidden, and the steps back. The
       deck itself is never touched (ADD-8). */
    const edits = new Map();
    for (const [id, ed] of Object.entries(saved.edits || {})) {
      if (ed && chains.some((c) => c.id === id)) edits.set(id, {added: [...(ed.added || [])], hidden: [...(ed.hidden || [])], past: []});
    }
    let scope = SCOPES.some(([k]) => k === saved.scope) ? saved.scope : "owned";
    let base = null;      /* the chain as the model found it */
    let current = null;   /* the chain as drawn, the reader's changes applied */
    let L = null;         /* its layout */
    let expanded = new Set();
    let picked = null;    /* {node: id} or {edge: [from, to]} */
    let panel = null;     /* {target} while the candidate list is open */
    const found = new Map();
    let view = {s: 1, x: 0, y: 0};
    let size = {w: 0, h: 0};
    const pickId = "cm-chain-pick-" + Math.random().toString(36).slice(2, 8);
    const btn = (what, text, extra = "") => `<button type="button" class="v-button compact" data-chain-do="${what}"${extra}>${text}</button>`;

    host.innerHTML = `<div class="cm-chains">
      <div class="cm-chains-bar">
        <label for="${pickId}" class="cm-visually-hidden">Chain</label>
        <select id="${pickId}" class="cm-chains-pick" aria-label="Chain">
          <option value="">${chains.length ? "No chain" : "No chains in this deck"}</option>
          ${chains.map((c) => `<option value="${esc(c.id)}">${esc(c.label)} (${c.size} cards)</option>`).join("")}
        </select>
        <div class="cm-chains-acts">${btn("undo", "Undo")}${btn("reset", "Reset")}${btn("save", "Save to group…")}
        <details class="cm-inline-menu cm-chains-export"><summary class="v-button compact">Export</summary><div class="cm-menu cm-inline-menu-body">${btn("export-text", "Card list (.txt)")}${btn("export-csv", "Table (.csv)")}</div></details></div>
      </div>
      <div class="cm-chains-view" tabindex="0" role="img" aria-label="Chain canvas. Drag to pan. Pinch or mouse wheel to zoom. Arrow keys pan, plus and minus zoom, zero fits the chain. Tap a card or a line to pick it.">
        <div class="cm-chains-world"></div>
      </div>
      <aside class="cm-chains-panel" hidden aria-label="Cards that extend the chain"></aside>
      <p class="cm-chains-note">Typed from card text, not simulated</p>
      <div class="cm-chains-legend" aria-label="Legend">${LEGEND.map(([k, t]) => `<span><svg width="34" height="10" aria-hidden="true"><path class="cm-chains-edge k-${k}" d="M2,5 L32,5"/>${k === "multiplies" ? `<path class="cm-chains-inner" d="M2,5 L32,5"/>` : ""}</svg>${esc(t)}</span>`).join("")}<span><svg width="34" height="10" aria-hidden="true"><path class="cm-chains-return" d="M2,5 L32,5"/></svg>loop back</span><span><i class="cm-chains-cap" aria-hidden="true"></i>dead end</span><span><i class="cm-chains-own" aria-hidden="true"></i>owned</span><span><i class="cm-chains-added" aria-hidden="true"></i>added</span></div>
    </div>`;
    const root = host.querySelector(".cm-chains");
    const bar = host.querySelector(".cm-chains-bar");
    const select = host.querySelector(".cm-chains-pick");
    const viewport = host.querySelector(".cm-chains-view");
    const world = host.querySelector(".cm-chains-world");
    const aside = host.querySelector(".cm-chains-panel");

    const apply = () => { world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.s})`; };
    const clampS = (s) => Math.min(2.5, Math.max(0.2, s));
    /* The bar on top and the note and legend below sit over the viewport; fit to what is left. */
    const insets = () => ({top: 104, bottom: 44, side: 16});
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

    /* THE READER'S CHANGES (ADD-7, ADD-8). Every add, hide, remove and reset is one step back. */
    const editOf = () => (base && edits.get(base.id)) || null;
    function shown() {
      const ed = editOf();
      if (!base || !ed || (!ed.added.length && !ed.hidden.length) || !options.rebuild) return base;
      return options.rebuild(base, ed.added.slice(), ed.hidden.slice());
    }
    function change(fn) {
      if (!base) return;
      const ed = edits.get(base.id) || {added: [], hidden: [], past: []};
      ed.past.push({added: ed.added.slice(), hidden: ed.hidden.slice()});
      fn(ed);
      edits.set(base.id, ed);
      settle();
    }
    function settle() {
      current = shown();
      found.clear();
      if (picked && picked.node && !current.nodes.some((n) => n.id === picked.node)) picked = null;
      if (picked && picked.edge && !current.nodes.some((n) => n.id === picked.edge[0])) picked = null;
      draw(false);
      persist();
    }
    function persist() {
      const ed = {};
      for (const [id, e] of edits) if (e.added.length || e.hidden.length) ed[id] = {added: e.added.slice(), hidden: e.hidden.slice()};
      if (options.onState) options.onState({chain: base ? base.id : "", scope, edits: ed});
    }
    function syncBar() {
      const ed = editOf();
      bar.querySelector("[data-chain-do=undo]").disabled = !(ed && ed.past.length);
      bar.querySelector("[data-chain-do=reset]").disabled = !(ed && (ed.added.length || ed.hidden.length));
      for (const what of ["save", "export-text", "export-csv"]) bar.querySelector(`[data-chain-do="${what}"]`).disabled = !current;
    }

    /* Candidates, once per target and scope until the canvas changes. */
    function candidatesIn(target, k) {
      if (!current || !options.candidates) return [];
      const key = JSON.stringify([target, k]);
      if (!found.has(key)) found.set(key, options.candidates(current, target, k) || []);
      return found.get(key);
    }
    const candidatesFor = (target) => candidatesIn(target, scope);
    /* ADD-1: the plus shows when a card in any scope fits there; the list opens on the reader's
       scope when it has one, else on the first scope that does, its button pressed. */
    const scopeWith = (target) => [scope, ...SCOPES.map(([k]) => k).filter((k) => k !== scope)].find((k) => (candidatesIn(target, k)).length > 0) || "";
    const nameOf = (id) => { const n = current && current.nodes.find((x) => x.id === id); return n ? n.name : ""; };

    function tileHtml(t) {
      if (t.more) return `<button type="button" class="cm-chains-tile cm-chains-more" data-chain-more="${esc(t.lane)}" data-chain-node="${esc(t.id)}" style="left:${t.x}px;top:${t.y}px;width:${t.w}px;height:${t.h}px"><b>+${t.more} more</b></button>`;
      const n = t.node, d = describe(n.id) || {};
      const on = picked && picked.node === n.id;
      const cls = ["cm-chains-tile", d.owned ? "is-owned" : "", t.dead ? "is-dead" : "", n.commander ? "is-commander" : "", n.added ? "is-added" : "", on ? "is-picked" : ""].filter(Boolean).join(" ");
      const tag = n.commander ? "Commander" : n.blinkTarget ? "Blink target" : "";
      const status = d.status || (d.owned ? "Owned" : "Not owned");
      return `<button type="button" class="${cls}" data-chain-node="${esc(n.id)}" aria-pressed="${on}" style="left:${t.x}px;top:${t.y}px;width:${t.w}px;height:${t.h}px" aria-label="${esc(n.name)}${tag ? ", " + tag.toLowerCase() : ""}, ${esc(status.toLowerCase())}${n.added ? ", added" : ""}">
        <span class="cm-chains-art">${d.image ? `<img src="${esc(artCrop(d.image))}" alt="" loading="lazy" draggable="false">` : ""}${tag ? `<em>${esc(tag)}</em>` : ""}</span>
        <span class="cm-chains-name">${esc(n.name)}</span>
        <span class="cm-chains-meta"><span class="cm-chains-cost">${d.cost || ""}</span><span class="cm-chains-type">${esc(d.type || "")}</span></span>
        <span class="cm-chains-foot">${d.purpose ? `<span class="cm-chains-purpose">${esc(d.purpose)}</span>` : ""}<span class="cm-chains-mark">${esc(status)}</span></span>
      </button>`;
    }

    function draw(refit) {
      syncBar();
      if (!current) { L = null; world.innerHTML = ""; world.style.width = world.style.height = "0px"; root.classList.add("is-empty"); return; }
      root.classList.remove("is-empty");
      L = layout(current, {expanded});
      size = {w: L.width, h: L.height};
      const marker = (id, cls) => `<marker id="${id}" class="${cls}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z"/></marker>`;
      const mid = pickId + "-a", rid = pickId + "-r";
      const real = (d) => !String(d.from).startsWith("more:") && !String(d.to).startsWith("more:");
      world.style.width = L.width + "px"; world.style.height = L.height + "px";
      world.innerHTML = `${L.lanes.map((l) => `<div class="cm-chains-lane" style="left:${l.x}px;width:${l.w}px"><h3>${esc(l.name)}</h3><small>${l.count}</small></div>`).join("")}
        <svg class="cm-chains-svg" width="${L.width}" height="${L.height}" aria-hidden="true"><defs>${marker(mid, "cm-chains-head")}${marker(rid, "cm-chains-head is-return")}</defs>
          ${L.edges.map((d) => { const ends = `data-from="${esc(d.from)}" data-to="${esc(d.to)}"`; return `<path class="cm-chains-edge k-${d.kind} r-${d.route}" ${ends} d="${d.path}" marker-end="url(#${mid})"/>${d.kind === "multiplies" ? `<path class="cm-chains-inner" ${ends} d="${d.path}"/>` : ""}`; }).join("")}
          ${[...L.arcs, ...L.hooks].map((a) => `<path class="cm-chains-return${a.closed ? " is-closed" : ""}${a.track === undefined ? "" : " is-hook"}" data-from="${esc(a.from)}" data-to="${esc(a.to)}" d="${a.path}" marker-end="url(#${rid})"/>`).join("")}
          ${[...L.edges, ...L.arcs, ...L.hooks].filter(real).map((d) => `<path class="cm-chains-hit" data-edge-from="${esc(d.from)}" data-edge-to="${esc(d.to)}" d="${d.path}"/>`).join("")}
        </svg>
        ${L.labels.map((l) => `<span class="cm-chains-label k-${l.kind}" data-from="${esc(l.from)}" style="left:${l.x}px;top:${l.y}px">${esc(l.text)}</span>`).join("")}
        ${[...L.arcs.map((a) => ({...a.label, from: a.from, to: a.to})), ...L.hookLabels].map((l) => `<span class="cm-chains-label is-return${l.end ? " is-end" : ""}" data-from="${esc(l.from)}" data-to="${esc(l.to)}" style="left:${l.x}px;top:${l.y}px">${esc(l.text)}</span>`).join("")}
        ${L.tiles.map(tileHtml).join("")}`;
      if (refit) fit(); else apply();
      showPick();
      if (panel) drawPanel();
    }

    /* WHAT IS PICKED. A card shows what can be done with it beside it: a plus when a card could
       follow it (ADD-1), Open for the card inspector (CAN-4), Hide or Remove (ADD-8). A line
       shows a plus at its middle when a card could go between its two ends (ADD-3). */
    function showPick() {
      for (const el of world.querySelectorAll(".cm-chains-tools,.cm-chains-plus")) el.remove();
      for (const el of world.querySelectorAll(".is-picked")) { el.classList.remove("is-picked"); if (el.hasAttribute("aria-pressed")) el.setAttribute("aria-pressed", "false"); }
      if (!picked || !L) { light(""); return; }
      if (picked.node) {
        const t = L.tiles.find((x) => x.id === picked.node);
        const tile = world.querySelector(`[data-chain-node="${cssId(picked.node)}"]`);
        if (!t || !tile) return;
        tile.classList.add("is-picked"); tile.setAttribute("aria-pressed", "true");
        const n = t.node, d = describe(n.id) || {};
        const can = Boolean(scopeWith({after: n.id}));
        const tools = document.createElement("div");
        tools.className = "cm-chains-tools";
        tools.style.cssText = `left:${t.x + 6}px;top:${t.y + 6}px;width:${t.w - 12}px`;
        tools.innerHTML = `${can ? `<button type="button" class="cm-chains-tool is-plus" data-chain-do="plus" aria-label="Add a card after ${esc(n.name)}" title="Add a card after this one">+</button>` : ""}${d.cardId ? `<button type="button" class="cm-chains-tool" data-action="card" data-card="${esc(d.cardId)}" title="Open the card">Open</button>` : ""}<button type="button" class="cm-chains-tool" data-chain-do="${n.added ? "remove" : "hide"}" title="${n.added ? "Take this card off the canvas" : "Hide this card on the canvas; the deck keeps it"}">${n.added ? "Remove" : "Hide"}</button>`;
        world.appendChild(tools);
        light(n.id);
      } else if (picked.edge) {
        const [a, b] = picked.edge;
        for (const el of world.querySelectorAll("[data-from]")) if (el.dataset.from === a && el.dataset.to === b) el.classList.add("is-picked");
        const hit = [...world.querySelectorAll(".cm-chains-hit")].find((p) => p.dataset.edgeFrom === a && p.dataset.edgeTo === b);
        if (!hit || !scopeWith({between: [a, b]})) return;
        let at = {x: 0, y: 0};
        try { const len = hit.getTotalLength(); at = hit.getPointAtLength(len / 2); } catch { /* no geometry outside a browser */ }
        const plus = document.createElement("button");
        plus.type = "button";
        plus.className = "cm-chains-tool is-plus cm-chains-plus";
        plus.dataset.chainDo = "plus";
        plus.style.cssText = `left:${Math.round(at.x)}px;top:${Math.round(at.y)}px`;
        plus.setAttribute("aria-label", `Insert a card between ${nameOf(a)} and ${nameOf(b)}`);
        plus.title = "Insert a card between these two";
        plus.textContent = "+";
        world.appendChild(plus);
      }
    }
    const cssId = (id) => (typeof CSS !== "undefined" && CSS.escape ? CSS.escape(id) : String(id).replace(/["\\]/g, "\\$&"));
    function pick(p) {
      picked = p;
      if (panel && !(p && JSON.stringify(panel.target) === JSON.stringify(p.node ? {after: p.node} : {between: p.edge}))) closePanel();
      showPick();
    }

    /* THE LIST (ADD-4 to ADD-7): scope, then a row per card. Tapping a row opens the card in the
       inspector; Add places it. */
    function openPanel(target) { const k = scopeWith(target); if (k && k !== scope) { scope = k; persist(); } panel = {target}; drawPanel(); aside.hidden = false; const first = aside.querySelector("[data-chain-scope]"); if (first) first.focus(); }
    function closePanel() { panel = null; aside.hidden = true; aside.innerHTML = ""; }
    function drawPanel() {
      if (!panel || !current) return closePanel();
      const t = panel.target;
      const title = t.after ? `Add after ${esc(nameOf(t.after))}` : `Insert between ${esc(nameOf(t.between[0]))} and ${esc(nameOf(t.between[1]))}`;
      const list = candidatesFor(t);
      aside.innerHTML = `<header><h4>${title}</h4><button type="button" class="cm-chains-close" data-chain-do="close" aria-label="Close the list">×</button></header>
        <div class="cm-chains-scope" role="group" aria-label="Where cards come from">${SCOPES.map(([k, label]) => `<button type="button" class="v-button compact${scope === k ? " is-on" : ""}" data-chain-scope="${k}" aria-pressed="${scope === k}">${label}</button>`).join("")}</div>
        <ol class="cm-chains-cands">${list.slice(0, LIST_MAX).map((c) => `<li class="cm-chains-cand">
          <button type="button" class="cm-chains-cand-card"${c.cardId ? ` data-action="card" data-card="${esc(c.cardId)}"` : ""} aria-label="Open ${esc(c.name)}">
            <span class="cm-chains-cand-art">${c.image ? `<img src="${esc(artCrop(c.image))}" alt="" loading="lazy">` : ""}</span>
            <span class="cm-chains-cand-text"><b>${esc(c.name)}</b>${c.purpose ? `<span class="cm-chains-purpose">${esc(c.purpose)}</span>` : ""}<small>${esc(c.sentence || "")}</small><span class="cm-chains-cand-own${c.owned ? " is-owned" : ""}">${esc(c.status || (c.owned ? "Owned" : "Not owned"))}${!c.owned && Number.isFinite(c.price) ? ` · ${esc(c.money ? c.money : "$" + c.price.toFixed(2))}` : ""}</span></span>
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
      if (el.dataset.chainAdd) {
        const id = el.dataset.chainAdd;
        change((ed) => {
          if (ed.hidden.includes(id)) ed.hidden = ed.hidden.filter((x) => x !== id);
          else if (!ed.added.includes(id)) ed.added.push(id);
        });
        closePanel();
        pick({node: id});
      }
    });

    /* The bar: undo, reset, save, export. */
    function rowsOut() {
      return (current ? current.nodes : []).map((n) => { const d = describe(n.id) || {}; return {name: n.name, lane: n.lane, owned: Boolean(d.owned), purpose: d.purpose || ""}; });
    }
    bar.addEventListener("click", (ev) => {
      const el = ev.target.closest && ev.target.closest("[data-chain-do]");
      if (!el || el.disabled) return;
      const what = el.dataset.chainDo;
      const ed = editOf();
      if (what === "undo" && ed && ed.past.length) { const back = ed.past.pop(); ed.added = back.added; ed.hidden = back.hidden; settle(); }
      else if (what === "reset" && ed && (ed.added.length || ed.hidden.length)) change((e2) => { e2.added = []; e2.hidden = []; });
      else if (what === "save" && current && options.save) options.save(current.nodes.map((n) => n.id), current);
      else if ((what === "export-text" || what === "export-csv") && current && options.download) {
        const stem = `CrankMagic-${fileSafe(options.deckName)}-${fileSafe(current.label)}`;
        /* OUT-2: a plain list any deck site takes, and a table that says where each card sat. */
        if (what === "export-text") options.download(stem + ".txt", rowsOut().map((r) => `1 ${r.name}`).join("\n") + "\n", "text/plain");
        else options.download(stem + ".csv", [["deck", "chain", "lane", "card", "owned", "purpose"].join(","), ...rowsOut().map((r) => [options.deckName || "", current.label, r.lane, r.name, r.owned ? "yes" : "no", r.purpose].map(csvCell).join(","))].join("\n") + "\n", "text/csv");
        const menu = el.closest("details"); if (menu) menu.open = false;
      }
    });

    function choose(id, quiet) {
      base = chains.find((c) => c.id === id) || null;
      current = shown();
      expanded = new Set();
      picked = null;
      closePanel();
      found.clear();
      select.value = base ? base.id : "";
      draw(true);
      if (!quiet) persist();
      if (!quiet && options.onChange) options.onChange(base ? base.id : "");
    }
    select.addEventListener("change", () => {
      choose(select.value);
      /* CAN-2: clearing leaves an empty canvas with the picker open for the next choice. */
      if (!select.value) { try { select.showPicker && select.showPicker(); } catch { select.focus(); } }
    });

    /* Pan and zoom, the radial graph's gestures (CAN-8): wheel zooms about the cursor, a drag
       of more than five pixels pans, two fingers pinch, a double tap on touch fits the chain,
       arrows pan, plus and minus zoom, zero fits. A drag never picks the card it ended on. */
    /* A card under the pointer, or focused, lights its own lines and labels and dims the rest:
       in a 26-card chain the lines into one card are otherwise lost among the others. With
       nothing under the pointer, the picked card stays lit. */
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
    /* A tap picks: a card, a line, or nothing (tap the empty canvas). Open is the one control
       that leaves the canvas, through the app's own card inspector. */
    viewport.addEventListener("click", (ev) => {
      if (swallow) { swallow = false; ev.stopPropagation(); ev.preventDefault(); return; }
      const at = (sel) => ev.target.closest && ev.target.closest(sel);
      const more = at("[data-chain-more]");
      if (more) { ev.stopPropagation(); ev.preventDefault(); expanded.add(more.dataset.chainMore); draw(false); return; }
      if (at("[data-action=card]")) return;
      const tool = at("[data-chain-do]");
      if (tool) {
        ev.stopPropagation(); ev.preventDefault();
        const what = tool.dataset.chainDo;
        if (what === "plus" && picked) openPanel(picked.node ? {after: picked.node} : {between: picked.edge.slice()});
        else if (what === "hide" && picked && picked.node) { const id = picked.node; picked = null; change((ed) => { if (!ed.hidden.includes(id)) ed.hidden.push(id); }); }
        else if (what === "remove" && picked && picked.node) { const id = picked.node; picked = null; change((ed) => { ed.added = ed.added.filter((x) => x !== id); }); }
        return;
      }
      const tile = at("[data-chain-node]");
      if (tile) { ev.stopPropagation(); ev.preventDefault(); pick(picked && picked.node === tile.dataset.chainNode ? null : {node: tile.dataset.chainNode}); return; }
      const hit = at(".cm-chains-hit");
      if (hit) { ev.stopPropagation(); ev.preventDefault(); pick({edge: [hit.dataset.edgeFrom, hit.dataset.edgeTo]}); return; }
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
    let lastSize = "";
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(() => { const r = viewport.getBoundingClientRect(), k = Math.round(r.width) + "x" + Math.round(r.height); if (k !== lastSize && r.width > 0) { lastSize = k; fit(); } }) : null;
    if (observer) observer.observe(viewport);

    const want = saved.chain !== undefined ? saved.chain : options.chainId;
    const first = want && chains.some((c) => c.id === want) ? want : want === "" ? "" : (chains[0] ? chains[0].id : "");
    choose(first, true);
    return {
      select: (id) => choose(id, true),
      current: () => (base ? base.id : ""),
      chain: () => current,
      fit: () => fit(true),
      view: () => ({...view}),
      destroy() { if (observer) observer.disconnect(); host.innerHTML = ""; }
    };
  }

  return {layout, mount, artCrop, LANES, KINDS, SCOPES, CAP, TILE_W, TILE_H};
});
