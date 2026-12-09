/* A CHAIN READ START TO END (Rob, 2026-12-09 walk, after phase 4 of the chain canvas).
 *
 * Rob: "We are essentially chaining the build up and resolution of the stack linearly with
 * branching out, but it moves from start of a turn to end of a turn, so it should have a start
 * and end." He approved this shape for every chain: a Start (what must be in place), numbered
 * steps in stack order with each ability's own text under it, the cards that could fill the
 * same step folded into it, one "repeat" arrow when the last step really starts the first one
 * again, and an End that says what a pass leaves and what stops it. A turn step is named only
 * where a card names one (Equip is sorcery speed; Sting untaps "at the beginning of each
 * combat").
 *
 * WHERE THE STEPS COME FROM. Only from the game engine's card scripts, through the acts that
 * tools/build-chain-engine.mjs writes into crankmagic-chain-engine.js: what starts an ability
 * (an activation and its cost, a trigger and what it triggers on, a spell) and what it puts
 * into the game (tokens and cards entering, creatures dying, an untap, mana, a draw). A step
 * follows the one before it only where an output of that step is what the next one costs or
 * triggers on, held to the cards' type lines with the engine's own selectors. Nothing is read
 * from rules text. A card the engine has not scripted is named as such and placed nowhere.
 *
 *   loop   the last step's untap reaches the card whose tap started step 1, or (a first step
 *          that costs only mana) a step makes mana again. The pass can repeat.
 *   pass   no step comes back: the chain runs once and ends where nothing triggers on the last
 *          step's output.
 *   none   the engine links none of the chain's cards step to step.
 *
 * What a pass spends from outside the loop (mana, a card in hand) is named as what stops it.
 * Nothing here counts mana or says how many times a loop runs: a loop with no outside cost says
 * "you choose when to stop" (LOOP-1 to LOOP-4 stay "unknown" until the ledger exists).
 *
 * Pure, UMD and DOM-free like crankmagic-chains.js, so tests hold it in Node. Deterministic:
 * cards are sorted by name then id, every search runs in that order under a work budget, and
 * the same deck gives the same reading every time. No model is consulted anywhere. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.CrankChainSteps = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const engine = () => (typeof globalThis !== "undefined" && globalThis.CrankChainEngine) || null;
  const MAX_STEPS = 4;
  const BUDGET = 200000;
  const SUPER = new Set(["Legendary", "Basic", "Snow", "World", "Ongoing", "Host"]);
  const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

  /* A type line's faces: "Legendary Creature — Goblin Warrior // ..." */
  function facesOf(typeLine) {
    return String(typeLine || "").split(" // ").map((f) => {
      const [left, right = ""] = f.split(/\s+[—-]\s+/);
      const words = left.split(/\s+/).filter(Boolean);
      return {supertypes: words.filter((w) => SUPER.has(w)), types: words.filter((w) => !SUPER.has(w)), subtypes: right.split(/\s+/).filter(Boolean)};
    });
  }

  /* Does a thing (a card's face, or a token as the engine describes it) fit an engine selector?
     Words the selector names must be there; words it rules out must not be. */
  function fits(sel, thing, ctx) {
    if (!sel || typeof sel !== "object") return false;
    if (Array.isArray(sel.anyOf) && sel.anyOf.length && !sel.anyOf.some((s) => fits(s, thing, ctx))) return false;
    if (sel.self && !(ctx && ctx.holder && thing.card === ctx.holder)) return false;
    if (sel.attachedBy) return false;
    const has = (k) => (thing[k] || []);
    if (sel.what === "permanent" && has("types").some((t) => t === "Instant" || t === "Sorcery")) return false;
    for (const [k, not] of [["types", "nonTypes"], ["subtypes", "nonSubtypes"], ["supertypes", "nonSupertypes"]]) {
      if (Array.isArray(sel[k]) && !sel[k].every((t) => has(k).includes(t))) return false;
      if (Array.isArray(sel[not]) && sel[not].some((t) => has(k).includes(t))) return false;
    }
    if (sel.token === true && !thing.token) return false;
    if (sel.token === false && thing.token) return false;
    return true;
  }
  const fitsCard = (sel, card, ctx) => card.faces.some((f) => fits(sel, {...f, card}, ctx));
  /* The face a selector reaches (an Equipment reaches Reflection of Kiki-Jiki, not the Saga),
     and that face's own name. */
  const faceIdx = (card, sel) => Math.max(0, card.faces.findIndex((f) => fits(sel, {...f, card})));
  const faceName = (card, i) => (card.faces.length > 1 && String(card.name).split(" // ")[i || 0]) || card.name;
  const holderName = (u) => faceName(u.holder, u.face);
  const srcName = (u) => (u.how ? u.src.name : faceName(u.src, u.act.f || 0));

  /* The deck's cards, each with its acts; granted acts are placed on every card they could be
     granted to (Thornbite Staff's untap on each creature it could equip). */
  function prepare(rows, commanders) {
    const E = engine();
    const cards = [...rows].sort(byName).map((r) => ({id: r.id, name: r.name, faces: facesOf(r.type), commander: commanders.has(r.id), acts: E ? E.acts[E.fold(r.name)] || null : null, scripted: Boolean(E && (E.known ? E.known.has(E.fold(r.name)) : E.acts[E.fold(r.name)]))}));
    const units = [];
    for (const src of cards) {
      (src.acts || []).forEach((act, i) => {
        if (act.g) {
          for (const w of cards) if (w !== src && fitsCard(act.g, w)) units.push({key: `${src.id}#${i}@${w.id}`, src, holder: w, act, how: act.gv || "equip", face: faceIdx(w, act.g)});
        } else units.push({key: `${src.id}#${i}`, src, holder: src, act, how: null, face: act.f || 0});
      });
      /* The game's own actions a pass can start from: casting the card, or playing it as the
         turn's land. Neither repeats, so neither starts a loop. */
      if (src.faces.some((f) => f.types.includes("Land"))) units.push({key: `${src.id}#play`, src, holder: src, act: {k: "l", x: `Play ${src.name} as your land for the turn.`, o: [{ev: "self-enters"}], sorc: 1}, how: null, face: 0});
      else if (src.scripted) units.push({key: `${src.id}#cast`, src, holder: src, act: {k: "c", x: `Cast ${src.name}.`, o: [{ev: "self-cast"}]}, how: null, face: 0});
    }
    return {cards, units};
  }

  const isLand = (card) => card.faces.some((f) => f.types.includes("Land"));
  const makesMana = (card) => isLand(card) || (card.acts || []).some((a) => a.k === "m" && a.c && a.c.tap);

  /* What a unit puts into the game, made concrete: a copy or blink of a chosen card names that
     card; an untap names the card it reaches (or makes mana, untapping lands and mana rocks). */
  function outputsOf(u, deck, aim) {
    const out = [], choices = [];
    for (const o of u.act.o || []) {
      const concrete = (sel) => sel === "wearer" || sel === "self" ? [u.holder] : sel ? deck.cards.filter((c) => fitsCard(sel, c, {holder: u.holder})) : [];
      const face0 = {...u.holder.faces[0], card: u.holder};
      if (o.ev === "self-cast") { out.push({ev: "cast", card: u.holder, thing: face0}); if (!face0.types.some((t) => t === "Instant" || t === "Sorcery")) out.push({ev: "enters", card: u.holder, face: 0, thing: face0}); }
      else if (o.ev === "self-enters") out.push({ev: "enters", card: u.holder, face: 0, thing: face0});
      else if (o.ev === "enters" && o.sel && o.sel.token) out.push({ev: "enters", thing: {...o.sel, token: true, tok: o.tok}});
      else if (o.ev === "enters") for (const c of concrete(o.sel)) out.push({ev: "enters", card: c, thing: {...c.faces[0], card: c}});
      /* A copy or a blink names one card: each card it could name is its own way on. The copy
         is of the face it can reach (Kiki-Jiki copies the Reflection, not the Saga); a legendary
         copy meets the legend rule at once unless the copy isn't legendary. */
      else if (o.ev === "copy") {
        const ways = [];
        for (const c of concrete(o.sel)) {
          const reach = typeof o.sel === "object" && o.sel ? o.sel : u.act.g || null;
          const face = reach ? c.faces.findIndex((fc) => fits(reach, {...fc, card: c})) : 0;
          if (face < 0 || (c.faces[face].supertypes.includes("Legendary") && !o.legendOk)) continue;
          ways.push([{ev: "enters", card: c, face, copy: true, thing: {...c.faces[face], card: c, token: true}}]);
        }
        choices.push(ways);
      } else if (o.ev === "blink") choices.push(concrete(o.sel).map((c) => [{ev: "leaves", card: c, thing: {...c.faces[0], card: c}}, {ev: "enters", card: c, face: 0, blink: true, thing: {...c.faces[0], card: c}}]));
      else if (o.ev === "dies") out.push({ev: "dies", thing: o.sel && typeof o.sel === "object" ? {...o.sel} : {}});
      else if (o.ev === "untap") {
        const reach = concrete(o.sel);
        if (aim && reach.includes(aim)) out.push({ev: "untap", card: aim});
        else if (!aim && (o.sel === "wearer" || o.sel === "self")) out.push({ev: "untap", card: u.holder});
        if (reach.some(makesMana) || (o.sel && typeof o.sel === "object" && (o.sel.types || []).includes("Land"))) out.push({ev: "mana", via: "untap"});
      } else out.push({ev: o.ev});
    }
    let branches = [out];
    for (const ways of choices) branches = ways.length ? branches.flatMap((b) => ways.map((w) => [...b, ...w])) : branches;
    return branches;
  }
  const flatOut = (u, deck, aim) => outputsOf(u, deck, aim).flat();
  /* A first step's own sacrifice, paid from the board: a creature dies (Jan Jansen's Construct). */
  const firstCost = (u) => { const sac = u.act.c && u.act.c.sac; return sac && sac !== "self" && (sac.types || []).includes("Creature") ? [{ev: "dies", thing: {...sac}}] : []; };

  /* Can unit u go next, given what the step before it put in? Returns what it uses, or null. */
  function takes(u, made) {
    const a = u.act;
    if (a.on) {
      for (const m of made) {
        const ev = a.on.ev;
        const hit = ev === m.ev || (ev === "leaves" && m.ev === "dies");
        if (!hit) continue;
        if (ev === "enters" || ev === "dies" || ev === "leaves") {
          if (a.on.who === "self" && (m.card !== u.holder || (m.face || 0) !== (a.f || 0))) continue;
          if (a.on.who === "another" && m.card === u.holder) continue;
          if (a.on.sel && !fits(a.on.sel, m.thing || {}, {holder: u.holder})) continue;
        }
        return {use: m, trigger: true};
      }
      return null;
    }
    if (a.c && a.c.sac && a.c.sac !== "self") {
      for (const m of made) if (m.ev === "enters" && fits({...a.c.sac, what: undefined}, m.thing || {}, {holder: u.holder})) return {use: m, sac: true};
      return null;
    }
    return null;
  }
  /* A sacrifice is a creature dying when what was sacrificed is a creature. */
  const afterCost = (t) => (t && t.sac && (t.use.thing.types || []).includes("Creature") ? [{ev: "dies", thing: {...t.use.thing}, card: t.use.card}] : []);

  /* LOOPS: from each act that taps its card (or costs only mana), every chain of up to four
     steps, each using what the step before it put in, that comes back to untap that card. */
  function loopsIn(deck, limit) {
    const found = [];
    let work = 0;
    const starts = deck.units.filter((u) => ["a", "m"].includes(u.act.k) && !u.act.on && ((u.act.c && u.act.c.tap) || (u.act.c && u.act.c.mana)) && (u.act.o || []).length);
    for (const s of starts) {
      const aim = s.act.c && s.act.c.tap ? s.holder : null;
      /* A first step that sacrifices something repeats only if a later step makes another. */
      const fodder = s.act.c && s.act.c.sac && s.act.c.sac !== "self" ? s.act.c.sac : null;
      /* Counted: what the pass makes that the first step could sacrifice, less what later steps sacrifice. */
      const refills = (path) => {
        if (!fodder) return true;
        const made = path.flatMap((p) => p.made || []).filter((m) => m.ev === "enters" && fits({...fodder, what: undefined}, m.thing || {}, {holder: s.holder}));
        const spent = new Set(path.filter((p) => p.took && p.took.sac).map((p) => p.took.use));
        return made.some((m) => !spent.has(m));
      };
      const walk = (path, made) => {
        if (++work > limit) return;
        if (path.length > 1 && path.slice(1).some((p) => p.u.holder === path[0].u.holder && p.u.src === path[0].u.src)) return;
        if (((aim && made.some((m) => m.ev === "untap" && m.card === aim)) || (!aim && path.length > 1 && made.some((m) => m.ev === "mana"))) && refills(path)) { found.push(path); return; }
        if (path.length >= MAX_STEPS) return;
        for (const u of deck.units) {
          if (path.some((p) => p.u.src === u.src && p.u.act === u.act)) continue;
          if (u.act.c && u.act.c.tap) continue; /* a second tap in the same pass needs its own untap */
          if (u.act.k === "s") continue;          /* a spell is spent: it is not a step a pass repeats */
          if (u.act.once) continue;               /* once a turn (Oni-Cult Anvil) cannot repeat */
          const t = takes(u, made);
          if (!t) continue;
          for (const branch of outputsOf(u, deck, aim)) {
            const next = [...afterCost(t), ...branch];
            if (next.length) walk([...path, {u, took: t, made: next}], next);
          }
        }
      };
      for (const branch of outputsOf(s, deck, aim)) { const made = [...firstCost(s), ...branch]; walk([{u: s, took: null, made}], made); }
      if (work > limit) break;
    }
    return {found, work, budgetHit: work > limit};
  }

  /* PASSES: the same walk with no way back, from acts that need nothing put in first, kept
     when it runs at least two steps. */
  function passesIn(deck, limit, members) {
    const found = [];
    let work = 0;
    const starts = deck.units.filter((u) => u.act.k === "l" || members.has(u.src.id) || members.has(u.holder.id)).filter((u) => !u.act.on || u.act.on.ev === "phase" || u.act.on.ev === "attack" || u.act.on.ev === "cast");
    for (const s of starts) {
      const walk = (path, made) => {
        if (++work > limit) return;
        let grew = false;
        if (path.length < MAX_STEPS) for (const u of deck.units) {
          if (!members.has(u.src.id) && !members.has(u.holder.id)) continue;
          if (path.some((p) => p.u.src === u.src)) continue;
          if (u.act.k === "s") continue;
          const t = takes(u, made);
          if (!t) continue;
          grew = true;
          for (const branch of outputsOf(u, deck, null)) { const next = [...afterCost(t), ...branch]; walk([...path, {u, took: t, made: next}], next); }
        }
        if (!grew && path.length >= 2) found.push(path);
      };
      for (const branch of outputsOf(s, deck, null)) { const made = [...firstCost(s), ...branch]; walk([{u: s, took: null, made}], made); }
      if (work > limit) break;
    }
    return {found, work, budgetHit: work > limit};
  }

  /* MINIMAL: a reading that only adds steps to a shorter one with the same first and last step
     says nothing new (Pashalik Mons making two more Goblins before the sacrifice). */
  function minimal(paths) {
    const keyOf = (p) => p.map((x) => x.u.key).join(">");
    const all = new Set(paths.map(keyOf));
    return paths.filter((p) => {
      const inner = p.slice(1, -1);
      for (let mask = 1; mask < 1 << inner.length; mask++) {
        const keep = inner.filter((_, i) => !(mask & (1 << i)));
        if (all.has(keyOf([p[0], ...keep, p[p.length - 1]]))) return false;
      }
      return true;
    });
  }

  /* WEARERS: the same Aura or Equipment on another creature is the same reading (Splinter Twin
     and Thornbite Staff on any one of twelve creatures); the commander's, else the first by
     name, is drawn and the rest are named. */
  function byWearer(paths) {
    const agn = (p) => p.map((x) => (x.u.how ? x.u.key.replace(/@.*$/, "@*") : x.u.key)).join(">");
    const groups = new Map();
    for (const p of paths) { const k = agn(p); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
    const rank = (p) => { const w = p.find((x) => x.u.how); return w ? [w.u.holder.commander ? 0 : 1, w.u.holder.name] : [0, ""]; };
    return [...groups.values()].map((list) => {
      list.sort((a, b) => { const ra = rank(a), rb = rank(b); return ra[0] - rb[0] || (ra[1] < rb[1] ? -1 : ra[1] > rb[1] ? 1 : 0); });
      const lead = list[0].map((x) => ({...x}));
      lead.forEach((x, i) => {
        if (!x.u.how) return;
        const all = [...new Set(list.map((p) => p[i].u.holder))];
        if (all.length > 1) x.wearers = all;
      });
      return lead;
    });
  }

  /* FOLD: two readings that differ in one step only become one, that step holding both cards.
     One pass per step position: readings alike everywhere but there share a key, so the work
     grows with the number of readings, not its square. */
  function fold(paths) {
    let groups = byWearer(minimal(paths)).map((p) => p.map((x) => [x]));
    const keyOf = (alts) => alts.map((x) => x.u.key).sort().join("|");
    let changed = true;
    while (changed) {
      changed = false;
      const longest = groups.reduce((n, g) => Math.max(n, g.length), 0);
      for (let k = 0; k < longest; k++) {
        const buckets = new Map(), out = [];
        for (const g of groups) {
          if (g.length <= k) { out.push(g); continue; }
          const sig = g.length + "#" + g.map((alts, i) => (i === k ? "*" : keyOf(alts))).join(">");
          const a = buckets.get(sig);
          if (!a) { buckets.set(sig, g); out.push(g); continue; }
          const keys = new Set(a[k].map((x) => x.u.key));
          const add = g[k].filter((x) => !keys.has(x.u.key));
          if (add.length) a[k] = [...a[k], ...add];
          changed = true;
        }
        groups = out;
      }
    }
    return groups;
  }

  const PHASE = {UPKEEP: "Upkeep", DRAW: "Draw step", MAIN1: "Main phase", COMBAT_BEGIN: "Beginning of combat", COMBAT_END: "End of combat", MAIN2: "Main phase 2", END_OF_TURN: "End step", CLEANUP: "Cleanup"};
  const phaseName = (p) => PHASE[p] || String(p || "").toLowerCase().replace(/_/g, " ");
  const HOW = {equip: "equips", enchant: "enchants", pair: "is paired with"};
  const othersOf = (cards) => (cards.length <= 3 ? cards.map((c) => c.name).join(", ") : `${cards.slice(0, 3).map((c) => c.name).join(", ")} and ${cards.length - 3} more`);
  /* The card a step is drawn with: the commander's, then one that costs no mana (Goblin
     Bombardment before Barrage of Expendables), then by name. */
  const free = (u) => (u.act.k === "c" ? 2 : u.act.c && u.act.c.mana ? 1 : 0);
  const orderAlts = (alts) => [...alts].sort((x, y) => (y.u.holder.commander - x.u.holder.commander) || (y.u.src.commander - x.u.src.commander) || (free(x.u) - free(y.u)) || byName(x.u.src, y.u.src) || byName(x.u.holder, y.u.holder));

  function kindOf(u, took) {
    if (u.act.k === "s" || u.act.k === "c") return {tag: "Cast", note: "from your hand"};
    if (u.act.k === "l") return {tag: "Play a land", note: "main phase"};
    if (took && took.trigger) return {tag: "Trigger", note: "uses the stack"};
    if (took && took.sac) return {tag: u.act.k === "m" ? "Mana ability" : "Cost", note: "paid at once"};
    if (u.act.on && u.act.on.ev === "phase") return {tag: "Trigger", note: phaseName(u.act.on.phase)};
    return {tag: u.act.k === "m" ? "Mana ability" : "Activate", note: u.act.sorc ? "main phase" : "any time"};
  }

  /* One folded group, written as a reading: Start, numbered steps, End. */
  function write(group, deck, kind, deckUnits) {
    const steps = group.map((alts, i) => {
      const ordered = orderAlts(alts);
      const lead = ordered[0];
      return {
        n: i + 1,
        card: lead.u.src.id, name: srcName(lead.u), holder: lead.u.holder.id, holderName: holderName(lead.u),
        text: lead.u.act.x || "", ...kindOf(lead.u, lead.took),
        copies: (lead.made || []).filter((m) => m.copy || m.blink).map((m) => faceName(m.card, m.face)).filter((v, j, arr) => arr.indexOf(v) === j),
        wearers: kind === "loop" ? (lead.wearers || []).filter((w) => w !== lead.u.holder).map((w) => w.name) : [],
        /* Each other card once: casting a card and its ability are the same card here. */
        alts: ordered.slice(1).filter((s, j, all) => !(s.u.src === lead.u.src && s.u.holder === lead.u.holder) && all.findIndex((t) => t.u.src === s.u.src && t.u.holder === s.u.holder) === j)
          .map((s) => ({card: s.u.src.id, name: srcName(s.u), holder: s.u.holder.id, holderName: holderName(s.u), text: s.u.act.x || "", mana: (s.u.act.c && s.u.act.c.mana) || null})),
        uses: lead.took ? lead.took.use.ev : null
      };
    });
    const first = orderAlts(group[0])[0].u;
    const start = [], turn = [];
    const seen = new Set();
    for (const alts of group) for (const s of orderAlts(alts).slice(0, 1)) {
      const u = s.u;
      if (u.how && !seen.has(u.key)) {
        seen.add(u.key);
        const more = kind === "loop" ? (s.wearers || []).filter((w) => w !== u.holder) : [];
        /* Thornbite Staff attaches itself to a Shaman as it enters: no Equip is paid. */
        const free = u.how === "equip" && (u.src.acts || []).find((a) => a.att && fits(a.att, {...u.holder.faces[u.face], card: u.holder}));
        start.push(`${u.src.name} ${HOW[u.how] || "is attached to"} ${holderName(u)}${more.length ? ` (or another: ${othersOf(more)})` : ""}${free ? `, at no cost if it is out first: "${String(free.x).replace(/\.$/, "")}."` : "."}`);
        if (u.how === "equip" && !free) turn.push("MAIN1");
      }
      else if (u.act.k !== "s" && !seen.has(u.src.id)) { seen.add(u.src.id); }
    }
    const leads = group.map((alts) => orderAlts(alts)[0].u);
    const onField = [...new Set(leads.filter((u) => !["s", "c", "l"].includes(u.act.k)).flatMap((u) => [srcName(u), holderName(u)]))];
    start.unshift(`On the battlefield: ${onField.join(", ")}.`);
    /* A back face is there only once the card has transformed (Fable's chapter III). */
    for (const card of [...new Set(leads.flatMap((u) => [u.face > 0 ? u.holder : null, !u.how && (u.act.f || 0) > 0 ? u.src : null]).filter(Boolean))]) {
      start.splice(1, 0, `${faceName(card, 0)} has transformed into ${faceName(card, 1)}.`);
    }
    const spells = group.map((alts) => orderAlts(alts)[0].u).filter((u) => ["s", "c", "l"].includes(u.act.k)).map((u) => u.src.name);
    if (spells.length) start.push(`In hand: ${spells.join(", ")}.`);
    if (first.act.c && first.act.c.tap && first.holder.faces.some((f) => f.types.includes("Creature"))) start.push(`${holderName(first)} untapped, and able to tap: under your control since your turn began, or with haste.`);
    if (first.act.sorc) turn.push("MAIN1");
    if (first.act.c && first.act.c.sac && first.act.c.sac !== "self") start.push(`Something to sacrifice for the first pass (${[...(first.act.c.sac.types || []), ...(first.act.c.sac.subtypes || [])].join(" ") || "a permanent"}${(first.act.c.sac.nonTypes || []).length ? `, not ${first.act.c.sac.nonTypes.join(" or ")}` : ""}).`);
    const costs = [];
    for (const alts of group) { const u = orderAlts(alts)[0].u; if (u.act.c && u.act.c.mana) costs.push(`${u.act.c.mana} for ${u.src.name}`); for (const m of (u.act.c && u.act.c.more) || []) costs.push(`${m.replace(/([A-Z])/g, " $1").toLowerCase()} for ${u.src.name}`); }
    const made = [];
    for (const alts of group) for (const o of orderAlts(alts)[0].u.act.o || []) if (o.ev === "enters" && o.tok) made.push(`${o.tok} tokens`);
    const ends = group.some((alts) => orderAlts(alts)[0].u.act.ends);
    const end = {left: [], stops: []};
    if (made.length) end.left.push(`${kind === "loop" ? "Each pass makes" : "It makes"} ${[...new Set(made)].join(" and ")}${group.some((alts) => orderAlts(alts)[0].took && orderAlts(alts)[0].took.sac) ? " and spends one" : ""}.`);
    if (ends) end.left.push("The copies leave at the next end step.");
    /* A card folded in as "Or" can cost what the drawn one doesn't (Reflection of Kiki-Jiki's {1}). */
    const altCosts = [...new Set(steps.flatMap((st) => st.alts.filter((a) => a.mana).map((a) => `${a.mana} for ${a.name}`)))];
    const altLine = altCosts.length ? `With a card from "Or" in a step instead, ${kind === "loop" ? "each pass also costs" : "it also costs"} ${altCosts.join(", ")}.` : null;
    if (kind === "loop") {
      if (costs.length) end.stops.push(`Each pass costs ${costs.join(", ")}. It stops when you can no longer pay.`);
      else if (!first.act.c || !first.act.c.tap) end.stops.push("Each pass makes mana again; the engine does not count whether it makes enough.");
      else end.stops.push(`You choose when to stop: nothing outside the loop is spent${altLine ? " with the cards drawn here" : ""}.`);
      if (altLine) end.stops.push(altLine);
    } else {
      const last = group[group.length - 1];
      const lastLead = orderAlts(group[group.length - 1])[0];
      const again = (lastLead.made || []).filter((m) => m.ev === "untap" && m.card).map((m) => m.card)[0];
      const tapper = again && group.map((alts) => orderAlts(alts)[0].u).find((u) => u.holder === again && u.act.c && u.act.c.tap);
      if (tapper) {
        const sac = tapper.act.c.sac && tapper.act.c.sac !== "self" ? tapper.act.c.sac : null;
        end.stops.push(`${again.name} untaps and can go again${sac ? `, if you have another ${[...(sac.types || []), ...(sac.subtypes || [])].join(" ").toLowerCase() || "permanent"} to sacrifice: nothing in this chain makes one` : ""}.`);
      } else end.stops.push(`The chain ends here: nothing in the deck starts from what step ${group.length} does.`);
      if (first.act.c && first.act.c.tap && !tapper) end.stops.push(`${holderName(first)} taps, so it runs once a turn unless something untaps it.`);
      if (first.act.k === "c") end.stops.push(`Casting ${first.src.name} spends the card: it runs once.`);
      if (first.act.k === "l") end.stops.push("You play one land a turn: it runs once a turn.");
      if (costs.length) end.stops.push(`It costs ${costs.join(", ")}.`);
      if (altLine) end.stops.push(altLine);
      void last;
    }
    /* What else triggers on a step, off the line (Impact Tremors when the Goblins enter). */
    const used = new Set(group.flat().map((s) => s.u.src.id));
    const also = steps.map(() => []);
    group.forEach((alts, i) => {
      const lead = orderAlts(alts)[0];
      const outs = lead.made || [];
      for (const u of deckUnits) {
        if (used.has(u.src.id) || !u.act.on || (u.act.c && u.act.c.tap)) continue;
        if (takes(u, outs) && !also[i].some((a) => a.card === u.src.id)) also[i].push({card: u.src.id, name: u.src.name, text: u.act.x || ""});
      }
    });
    steps.forEach((s, i) => { s.also = also[i].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)); });
    const phases = new Set(turn);
    for (const alts of group) { const u = orderAlts(alts)[0].u; if (u.act.on && u.act.on.ev === "phase") phases.add(u.act.on.phase); }
    return {kind, start, steps, end, repeat: kind === "loop" ? 1 : null, turn: [...phases].map(phaseName), cards: [...used]};
  }

  /* Once-a-turn untaps that give the first step one more go (Sting at the beginning of combat). */
  function extras(reading, deck) {
    const firstHolder = reading.stepsHolder;
    const out = [];
    for (const u of deck.units) {
      if (!u.act.on || u.act.on.ev !== "phase") continue;
      if ((u.act.o || []).some((o) => o.ev === "untap") && flatOut(u, deck, firstHolder).some((m) => m.ev === "untap" && m.card === firstHolder)) {
        out.push({card: u.src.id, name: u.src.name, when: phaseName(u.act.on.phase), text: u.act.x || "", how: u.how ? `${u.src.name} ${HOW[u.how]} ${holderName(u)}` : null});
      }
    }
    return out;
  }

  /* THE READING OF ONE CHAIN. rows: the deck's cards; chain: a CrankChains chain (members,
     type). The loop readings are kept whose first card and closing card are both members; any
     deck card may fill a step between them (Goblin Bombardment sits between Krenko and the
     Staff). Otherwise the longest pass among the members. */
  function read(chain, rows, options = {}) {
    const commanders = new Set(options.commanders || rows.filter((r) => r.isCommander || r.commander).map((r) => r.id));
    const deck = options.deck || prepare(rows, commanders);
    const members = new Set(chain.nodes.map((n) => n.id));
    const unscripted = deck.cards.filter((c) => members.has(c.id) && !c.scripted).map((c) => c.name);
    const budget = options.budget || BUDGET;
    const loops = options.loops || loopsIn(deck, budget);
    const LOOP_TYPE = {"untap-loop": "untap", "copy-loop": "copy", "blink-loop": "blink"};
    const want = LOOP_TYPE[chain.type] || null;
    const loopKind = (p) => (p[0].made || []).some((m) => m.copy) ? "copy" : (p[0].made || []).some((m) => m.blink) ? "blink" : "untap";
    const ours = want ? loops.found.filter((p) => {
      const first = p[0].u, last = p[p.length - 1].u;
      return (members.has(first.src.id) || members.has(first.holder.id)) && (members.has(last.src.id) || members.has(last.holder.id));
    }) : [];
    const mine = ours.some((p) => loopKind(p) === want) ? ours.filter((p) => loopKind(p) === want) : ours;
    const out = {chain: chain.id, unscripted, budgetHit: loops.budgetHit};
    if (mine.length) {
      const groups = fold(mine).sort((a, b) => {
        const ca = a.flat().filter((s) => members.has(s.u.src.id)).length, cb = b.flat().filter((s) => members.has(s.u.src.id)).length;
        return (orderAlts(b[0])[0].u.holder.commander - orderAlts(a[0])[0].u.holder.commander) || (cb - ca) || (a.length - b.length) || (orderAlts(a[0])[0].u.key < orderAlts(b[0])[0].u.key ? -1 : 1);
      });
      out.readings = groups.map((g) => {
        const r = write(g, deck, "loop", deck.units);
        r.stepsHolder = orderAlts(g[0])[0].u.holder;
        r.extras = extras(r, deck);
        delete r.stepsHolder;
        return r;
      });
    } else {
      const passes = passesIn(deck, budget, members);
      const endsInUntap = (g) => { const lead = orderAlts(g[g.length - 1])[0]; return (lead.made || []).some((m) => m.ev === "untap" && g.some((alts) => orderAlts(alts)[0].u.holder === m.card)) ? 1 : 0; };
      const groups = fold(passes.found).sort((a, b) => {
        const ua = want ? endsInUntap(a) : 0, ub = want ? endsInUntap(b) : 0;
        if (ua !== ub) return ub - ua;
        const ca = new Set(a.flat().map((s) => s.u.src.id)).size, cb = new Set(b.flat().map((s) => s.u.src.id)).size;
        return (orderAlts(b[0])[0].u.holder.commander - orderAlts(a[0])[0].u.holder.commander) || (cb - ca) || (b.length - a.length) || (orderAlts(a[0])[0].u.key < orderAlts(b[0])[0].u.key ? -1 : 1);
      });
      out.readings = groups.slice(0, 3).map((g) => ({...write(g, deck, "pass", deck.units), extras: []}));
      out.budgetHit = out.budgetHit || passes.budgetHit;
    }
    const placed = new Set((out.readings || []).flatMap((r) => r.steps.flatMap((s) => [s.card, s.holder, ...s.alts.flatMap((a) => [a.card, a.holder]), ...s.also.map((a) => a.card)]).concat((r.extras || []).map((x) => x.card))));
    out.kind = out.readings.length ? out.readings[0].kind : "none";
    out.unplaced = deck.cards.filter((c) => members.has(c.id) && !placed.has(c.id) && c.scripted).map((c) => c.name);
    return out;
  }

  return {schema: "CrankChainSteps@1", MAX_STEPS, BUDGET, facesOf, fits, prepare, loopsIn, passesIn, minimal, fold, read, phaseName};
});
