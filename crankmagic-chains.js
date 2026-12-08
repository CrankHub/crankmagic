/* THE CHAINS: a deck's cards read as workflows, one per strategy the deck's joins serve.
 *
 * Phase 1 of the chain canvas (Linear ROB-621; Rob's "CrankMagic Chain Canvas Requirements
 * 2026-12-08", CHN-1 to CHN-9 and LOOP-1 to LOOP-4). Rob, 2026-12-08: each node is a card,
 * and it connects to other cards "that are then affected by or triggered from... another
 * card. And then that defines the edge between the two nodes. And then at some point on the
 * chain, it dead ends when there's no additional chains."
 *
 * HOW A CHAIN IS FOUND
 *
 *   1. Edges. Every ordered pair of cards is scored once with the graph's own relate(a, b),
 *      and only the joins a loop runs on are kept: CrankLoops.edgesOf's three kinds (resets:
 *      untap, copy, blink; feeds: a repeatable supply meets a demand; fires: one causes an
 *      event the other triggers on) plus multiplies (a makes a thing, b makes more of it).
 *   2. Types. Each edge is typed by ITS OWN term, not by the whole pair: the strategy
 *      vocabulary's join(r) is asked about a relation that holds only that edge. (The whole
 *      pair also says "Goblin" on both cards, and a token feed is not a tribal chain.)
 *   3. Chains. For each strategy, the edges that serve it are split into connected pieces;
 *      each piece is one chain (CHN-2). A card may sit in several (CHN-6).
 *   4. Edges drawn. A chain's edges are every loop join among its own cards, whatever
 *      strategy each serves, so the canvas shows how the pieces really meet: Krenko's
 *      untap chain holds Thornbite Staff untapping Krenko AND Krenko's tokens entering under
 *      the Staff, which is the loop back. `serves` says which edges made the chain.
 *   5. Order. A depth-first walk from the commander (if a member), then from the cards
 *      nothing points at, then the rest by name, splits the edges: an edge onto a card still
 *      on the walk's path is a RETURN (a loop back); the rest run forward. Lanes (CAN-3) are
 *      read off the forward edges: a card that multiplies is a Multiplier, one only pointed
 *      at is a Payoff, one only pointing is a Starter, the rest are Engines.
 *
 * THE COMMANDER (CHN-9, Rob 2026-12-08). The commander is a member of every chain it joins,
 * flagged `commander: true` so the canvas draws it once. In a blink chain a commander with an
 * enter trigger is also an ordinary blink target: every blink engine in the deck gets a
 * "blinks" edge onto it. The classifier has no flag for a card's own enter trigger, so the
 * test is that the commander triggers on a creature entering (Inalla does, being a nontoken
 * Wizard herself; Chulane triggers on casting and does not). A commander without one gets no
 * blink edge at all, including the graph's own blink-onto-a-tap-ability edge: a blinked
 * creature returns summoning sick and cannot use that tap ability this turn.
 *
 * LOOP STATE (LOOP-1 to LOOP-4). Every loop back carries `state`, one of "infinite",
 * "finite" or "unknown", plus `limit` (the resource that runs out) and `count` (how many
 * trips). In this work every one is "unknown" with both null: the graph does no mana or cost
 * accounting, so nothing here may claim either. `closed` repeats CrankLoops' rule for the
 * cycle the return closes (a reset on it, or every step an event firing); the canvas says
 * "Closed loop, not verified" for it and never "infinite". Rob's rule for the ledger that
 * comes later, recorded so the shape is right: a loop back that spends a limited resource is
 * finite; one that regenerates what it spends, or spends nothing, is infinite.
 *
 * Pure, UMD and DOM-free like crankmagic-loops.js and crankmagic-trace.js, so
 * tests/crankmagic-chains.mjs holds it in Node. Deterministic: the cards are sorted by name
 * then id before anything is scored, and every list comes out in a fixed order, so the same
 * deck gives byte-identical JSON every run (CHN-8). No model is consulted anywhere (REC-3). */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.CrankChains = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const strategiesModule = () => (typeof globalThis !== "undefined" && globalThis.CrankStrategies) || null;
  const loopsModule = () => (typeof globalThis !== "undefined" && globalThis.CrankLoops) || null;

  /* CHN-4: the short name a chain type goes by in the dropdown ("Proliferate · Evolution
     Sage"). Rob's examples were proliferate, token gen, blink and landfall. A sacrifice supply
     is tokens made repeatably into an outlet, so it is "Token gen". */
  const SHORT = {
    "untap-loop": "Untap", "copy-loop": "Copy", "blink-loop": "Blink", "sacrifice-supply": "Token gen",
    "etb-payoff": "Enter payoff", "death-payoff": "Death payoff", "counters": "Proliferate",
    "team-quality": "Team", "tribal-payoff": "Tribal", "stat-payoff": "Stats", "tutor-chain": "Tutor",
    "recursion-loop": "Recursion", "extra-turns": "Extra turns", "draw-payoff": "Draw payoff",
    "landfall": "Landfall", "spellslinger": "Spells"
  };
  const shortOf = (id) => SHORT[id] || String(id);

  const KINDS = ["resets", "multiplies", "feeds", "fires"];
  const KIND_RANK = new Map(KINDS.map((k, i) => [k, i]));
  const LANES = ["Starter", "Engine", "Multiplier", "Payoff"];
  const STATES = ["infinite", "finite", "unknown"];
  const MAX_CHAINS = 12;
  const MIN_CARDS = 3;
  /* A WORK BUDGET like CrankLoops.BUDGET: pair scoring is n² relate calls and the walks are
     linear, so a hundred-card deck costs about ten thousand steps. Past the budget the work
     stops where it is and the result says `budgetHit`, in the same place every time. */
  const BUDGET = 60000;

  /* CHN-5: an edge reads as English, never as an event id. */
  const EVENT = {"creature-etb": "a creature entering", "creature-dies": "a creature dying", sacrifice: "a sacrifice", "draw-card": "a draw", "life-loss": "life loss", "life-gain": "life gain", "counter-placed": "a counter placed", "graveyard-entry": "a card going to the graveyard", "land-drop": "a land entering", attack: "an attack", "combat-begin": "combat"};
  const RESET = {untap: "untaps", copy: "copies", blink: "blinks"};
  const FEED = {creatures: "feeds tokens", counters: "feeds counters", artifacts: "feeds artifacts", graveyard: "fills the graveyard"};
  const MULT = {token: "doubles tokens", counter: "doubles counters", card: "doubles draws", mana: "doubles mana", treasure: "doubles Treasures", life: "doubles life gain", trigger: "doubles triggers", "life-loss": "doubles damage"};
  function says(kind, term) {
    if (kind === "resets") return RESET[term] || term;
    if (kind === "feeds") return FEED[term] || "feeds " + term;
    if (kind === "fires") return "fires on " + (EVENT[term] || String(term).replace(/-/g, " "));
    if (kind === "multiplies") return MULT[term] || "doubles " + (EVENT[term] || String(term).replace(/-/g, " "));
    return String(term);
  }

  /* The loop joins a → b in one relation, strongest kind first. */
  function joinsOf(r, Loops) {
    if (!r) return [];
    const out = Loops.edgesOf(r).map((e) => ({kind: e.kind, term: e.term}));
    for (const t of r.multiplied || []) out.push({kind: "multiplies", term: t});
    return out.sort((x, y) => KIND_RANK.get(x.kind) - KIND_RANK.get(y.kind));
  }

  /* The strategies ONE join serves: the vocabulary's join(r) asked about a relation that holds
     only that join, every other field empty. */
  const REL_KEYS = ["shared", "feeds", "fed", "fires", "firedBy", "multiplied", "multiplies", "extended", "extendedBy", "tribal", "tribalBy", "statted", "stattedBy", "drives", "drivenBy", "loopFeeds", "loopFed"];
  function servesOf(join, S) {
    const r = {};
    for (const k of REL_KEYS) r[k] = [];
    if (join.kind === "resets") r.drives = [join.term];
    else if (join.kind === "feeds") { r.feeds = [join.term]; r.loopFeeds = [join.term]; }
    else if (join.kind === "fires") r.fires = [join.term];
    else if (join.kind === "multiplies") r.multiplied = [join.term];
    return S.STRATEGIES.filter((s) => { try { return Boolean(s.join(r)); } catch { return false; } }).map((s) => s.id);
  }

  const has = (list, t) => Array.isArray(list) && list.includes(t);
  /* CHN-9: does this commander have an enter trigger a blink would fire? */
  const entersForValue = (c) => has(c && c.triggers, "creature-etb");
  const isBlinkEngine = (c) => has(c && c.roles, "blink");
  const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

  /* EVERY LOOP JOIN AMONG `cards`, the commander rule applied: [{from, to, joins:[{kind, term,
     serves}]}] in a fixed order. The canvas calls this again after every add or remove (ADD-9). */
  function edgesAmong(cards, relate, options = {}) {
    const S = options.S || strategiesModule(), Loops = options.loops || loopsModule();
    if (!S || !Loops) throw new Error("CrankChains needs CrankStrategies and CrankLoops");
    const sorted = [...cards].sort(byName);
    const commanders = commanderSet(sorted, options);
    const budget = options.budget > 0 ? options.budget : BUDGET;
    const work = options.work || {steps: 0, hit: false};
    const out = [];
    for (const a of sorted) {
      for (const b of sorted) {
        if (a === b || a.id === b.id) continue;
        if (++work.steps > budget) { work.hit = true; return finish(out, work); }
        let joins = joinsOf(relate(a, b), Loops);
        /* The commander's blink edges come only from the rule below. */
        if (commanders.has(b.id)) joins = joins.filter((j) => !(j.kind === "resets" && j.term === "blink"));
        if (commanders.has(b.id) && entersForValue(b) && isBlinkEngine(a) && !joins.some((j) => j.kind === "resets" && j.term === "blink")) {
          joins.unshift({kind: "resets", term: "blink", rule: "commander-enters"});
        }
        if (!joins.length) continue;
        out.push({from: a.id, to: b.id, joins: joins.map((j) => ({...j, says: says(j.kind, j.term), serves: servesOf(j, S)}))});
      }
    }
    return finish(out, work);
  }
  function finish(edges, work) { Object.defineProperty(edges, "work", {value: work, enumerable: false}); return edges; }

  function commanderSet(cards, options) {
    const ids = new Set(options.commanders || []);
    for (const c of cards) if (c && c.commander === true) ids.add(c.id);
    return ids;
  }

  /* Connected pieces of an undirected edge list, each as a sorted id list. */
  function pieces(edges) {
    const parent = new Map();
    const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
    for (const e of edges) {
      for (const x of [e.from, e.to]) if (!parent.has(x)) parent.set(x, x);
      const a = find(e.from), b = find(e.to);
      if (a !== b) parent.set(a < b ? b : a, a < b ? a : b);
    }
    const groups = new Map();
    for (const x of [...parent.keys()].sort()) { const r = find(x); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(x); }
    return [...groups.values()];
  }

  /* One chain laid out: its edges, the loop backs, the lanes, the dead ends. `type` picks the
     join an edge shows when a pair is joined several ways: the one that serves the chain first. */
  function layout(memberIds, type, allEdges, cardsById, commanders, work, budget) {
    const members = new Set(memberIds);
    const nodes = [...members].map((id) => cardsById.get(id)).sort(byName);
    const pick = (e) => e.joins.find((j) => j.serves.includes(type)) || e.joins[0];
    const inChain = allEdges.filter((e) => members.has(e.from) && members.has(e.to)).map((e) => {
      const j = pick(e);
      return {from: e.from, to: e.to, kind: j.kind, term: j.term, says: j.says, serves: j.serves.includes(type),
        also: e.joins.filter((x) => x !== j).map((x) => ({kind: x.kind, term: x.term, says: x.says}))};
    });
    const nameOf = (id) => cardsById.get(id).name;
    const out = new Map(nodes.map((n) => [n.id, []]));
    const indeg = new Map(nodes.map((n) => [n.id, 0]));
    for (const e of inChain) { out.get(e.from).push(e); indeg.set(e.to, indeg.get(e.to) + 1); }
    for (const list of out.values()) list.sort((x, y) => KIND_RANK.get(x.kind) - KIND_RANK.get(y.kind) || (nameOf(x.to) < nameOf(y.to) ? -1 : nameOf(x.to) > nameOf(y.to) ? 1 : 0));

    /* The walk: commander first, then the cards nothing points at, then the rest by name. */
    const roots = [
      ...nodes.filter((n) => commanders.has(n.id)),
      ...nodes.filter((n) => !commanders.has(n.id) && indeg.get(n.id) === 0),
      ...nodes.filter((n) => !commanders.has(n.id) && indeg.get(n.id) > 0)
    ];
    const state = new Map(); /* 1 on the path, 2 done */
    const path = [];
    const back = new Set();
    const closedBy = new Map();
    const post = [];
    function walk(id) {
      state.set(id, 1); path.push(id);
      for (const e of out.get(id)) {
        if (++work.steps > budget) { work.hit = true; break; }
        const s = state.get(e.to);
        if (s === 1) {
          back.add(e);
          /* The cycle this return closes: the path from e.to down to id, then e itself. */
          const from = path.indexOf(e.to);
          const steps = path.slice(from).map((x, i, arr) => (i + 1 < arr.length ? inChain.find((f) => f.from === x && f.to === arr[i + 1] && !back.has(f)) || inChain.find((f) => f.from === x && f.to === arr[i + 1]) : e));
          closedBy.set(e, steps.some((st) => st && st.kind === "resets") || steps.every((st) => st && st.kind === "fires"));
        } else if (!s) walk(e.to);
      }
      path.pop(); state.set(id, 2); post.push(id);
    }
    for (const r of roots) if (!state.get(r.id)) walk(r.id);

    const forward = inChain.filter((e) => !back.has(e));
    const returns = inChain.filter((e) => back.has(e)).map((e) => ({...e, state: "unknown", limit: null, count: null, closed: closedBy.get(e) === true}));

    /* Lanes and depth from the forward edges (a DAG once the returns are out). */
    const fin = new Map(nodes.map((n) => [n.id, 0])), fout = new Map(nodes.map((n) => [n.id, 0]));
    const multiplier = new Set();
    for (const e of forward) { fout.set(e.from, fout.get(e.from) + 1); fin.set(e.to, fin.get(e.to) + 1); if (e.kind === "multiplies") multiplier.add(e.to); }
    for (const e of returns) if (e.kind === "multiplies") multiplier.add(e.to);
    const laneOf = (id) => (multiplier.has(id) ? "Multiplier" : fin.get(id) > 0 && fout.get(id) === 0 ? "Payoff" : fout.get(id) > 0 && fin.get(id) === 0 ? "Starter" : "Engine");
    const topo = post.slice().reverse();
    const depth = new Map(nodes.map((n) => [n.id, 0]));
    for (const id of topo) for (const e of forward) if (e.from === id) depth.set(e.to, Math.max(depth.get(e.to), depth.get(id) + 1));
    const order = new Map(topo.map((id, i) => [id, i]));
    const outAll = new Map(nodes.map((n) => [n.id, 0]));
    for (const e of inChain) outAll.set(e.from, outAll.get(e.from) + 1);

    const sortEdges = (list) => list.sort((x, y) => (order.get(x.from) - order.get(y.from)) || (order.get(x.to) - order.get(y.to)));
    const laneIndex = (id) => LANES.indexOf(laneOf(id));
    const placed = nodes.map((n) => ({id: n.id, name: n.name, commander: commanders.has(n.id), lane: laneOf(n.id), depth: depth.get(n.id), order: order.get(n.id)}))
      .sort((a, b) => laneIndex(a.id) - laneIndex(b.id) || Number(b.commander) - Number(a.commander) || a.depth - b.depth || (a.name < b.name ? -1 : a.name > b.name ? 1 : a.order - b.order));
    placed.forEach((p, i) => { p.order = i; });
    return {
      nodes: placed,
      edges: sortEdges(forward),
      returns: sortEdges(returns),
      deadEnds: placed.filter((p) => outAll.get(p.id) === 0).map((p) => p.id),
      degree: new Map(nodes.map((n) => [n.id, inChain.filter((e) => e.from === n.id || e.to === n.id).length]))
    };
  }

  /* THE DECK'S CHAINS.
     cards    the deck's cards as graph rows (id, name, roles, causes, triggers...); a card
              with `commander: true`, or an id in options.commanders, is the commander
     relate   (a, b) => relation | null: CrankGraph.relate or a mount's relation
     options  {S, loops, commanders, budget, maxChains, edges}
       edges: a list from edgesAmong over the same cards, to reuse a cached one (risk 3:
       build the adjacency once per deck and cache it by deck contents).
     Returns {chains, budgetHit, steps, dropped}. */
  function find(cards, relate, options = {}) {
    const S = options.S || strategiesModule(), Loops = options.loops || loopsModule();
    if (!S || !Loops) throw new Error("CrankChains needs CrankStrategies and CrankLoops");
    const budget = options.budget > 0 ? options.budget : BUDGET;
    const work = {steps: 0, hit: false};
    const list = (cards || []).filter((c) => c && c.id != null);
    const cardsById = new Map(list.map((c) => [c.id, c]));
    const commanders = commanderSet(list, options);
    const edges = options.edges || edgesAmong(list, relate, {...options, S, loops: Loops, budget, work});
    if (options.edges && options.edges.work) { work.steps += options.edges.work.steps; work.hit = work.hit || options.edges.work.hit; }

    const found = [];
    for (const type of S.ids()) {
      const serving = edges.filter((e) => e.joins.some((j) => j.serves.includes(type)));
      if (!serving.length) continue;
      for (const ids of pieces(serving)) {
        const hasCommander = ids.some((id) => commanders.has(id));
        if (ids.length < MIN_CARDS && !hasCommander) { found.push({dropped: true}); continue; }
        const laid = layout(ids, type, edges, cardsById, commanders, work, budget);
        /* CHN-4: the anchor is the commander if it is in the chain, else the card with the
           most edges, ties broken by name. */
        const anchorNode = laid.nodes.filter((n) => n.commander).sort((a, b) => (a.name < b.name ? -1 : 1))[0]
          || laid.nodes.slice().sort((a, b) => laid.degree.get(b.id) - laid.degree.get(a.id) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))[0];
        const blinkTarget = type === "blink-loop" ? laid.nodes.filter((n) => n.commander && entersForValue(cardsById.get(n.id))).map((n) => n.id) : [];
        for (const n of laid.nodes) if (blinkTarget.includes(n.id)) n.blinkTarget = true;
        found.push({
          id: type + ":" + anchorNode.id,
          type,
          short: shortOf(type),
          label: shortOf(type) + " · " + anchorNode.name,
          strategy: S.labelOf(type),
          anchor: anchorNode.id,
          size: laid.nodes.length,
          nodes: laid.nodes,
          edges: laid.edges,
          returns: laid.returns,
          deadEnds: laid.deadEnds
        });
      }
    }
    const kept = found.filter((c) => !c.dropped);
    const order = S.ids();
    kept.sort((a, b) => b.size - a.size || order.indexOf(a.type) - order.indexOf(b.type) || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
    const max = options.maxChains > 0 ? options.maxChains : MAX_CHAINS;
    return {
      chains: kept.slice(0, max),
      budgetHit: work.hit,
      steps: work.steps,
      dropped: found.length - kept.length + Math.max(0, kept.length - max)
    };
  }

  return {find, edgesAmong, says, shortOf, SHORT, KINDS, LANES, STATES, BUDGET, MAX_CHAINS, MIN_CARDS, entersForValue};
});
