/* WHAT THE ENGINE SAYS A LOOP ENGINE CAN RESET (Rob, 2026-12-09 walk, ROB-624).
 *
 * The chain canvas joined a copier to any card with a tap ability: Kiki-Jiki to legendary
 * Krenko, to Mind Stone (not a creature), to Splinter Twin (an Aura). Rob: "you can't copy
 * legendary Krenko with copy spells that say nonlegendary", and then "use the engine". The
 * game engine's card scripts (game/engine/cards/, verified by hand and by their scenarios)
 * already say exactly what each ability may target, so this reads them, not the rules text.
 * A card the engine has not scripted gets no fact here: it is loaded into the engine (the
 * card-load program, ROB-629), so Play and the CMD builds gain it too.
 *
 * For every scripted card with an untap, copy or blink effect, this writes the targets the
 * effect may reach, as the engine's own selectors:
 *
 *   {target: i}            the ability's i-th target (Kiki-Jiki: a nonlegendary creature you control)
 *   a selector             untapAll and copies of exiled cards (Aggravated Assault, Mimic Vat)
 *   "self" in an ability   the card itself, which joins it to no other card
 *   "self" in a granted    the permanent it is granted to: an Aura's enchanted creature (Splinter
 *   ability, "enchanted",  Twin), an Equipment's equipped creature (Thornbite Staff, Helm of the
 *   "equipped"             Host), a soulbond pair (Deadeye Navigator)
 *   "remembered"           what an earlier effect of the same ability chose (Cloud of Faeries)
 *   "that card"            what the trigger names; in the graveyard, the card itself (Embalm)
 *
 * A copy made "except it isn't legendary" carries legendOk (Helm of the Host); every other
 * copy of a legendary permanent meets the legend rule at once, so crankmagic-graph.js never
 * joins it. An effect whose target this cannot resolve is written with `sel: null` and
 * counted, so no line is drawn on a guess.
 *
 * Also written: `scripted`, the folded names of the graph's loop engines (roles untap, copy,
 * blink in data/graph.json) that the engine plays, so the graph can tell "the engine says
 * this card resets nothing" from "the engine has not scripted it yet". Kept to those cards so
 * the file stays small; every other scripted card is either in `cards` or never a loop engine.
 *
 *   node tools/build-chain-engine.mjs          write crankmagic-chain-engine.js
 *   node tools/build-chain-engine.mjs --check  exit 1 if the written file is stale
 *
 * Deterministic: the same card directory gives the same file, byte for byte. No network. */
import {readFile, writeFile} from "node:fs/promises";

const OUT = new URL("../crankmagic-chain-engine.js", import.meta.url);
const {DEFINITIONS} = await import(new URL("../game/engine/cards/definitions.mjs", import.meta.url));
const check = process.argv.includes("--check");

const VERB = (e) => e.effect === "untap" || e.effect === "untapAll" ? "untap"
  : e.effect === "copyPermanent" ? "copy"
  : e.effect === "moveZone" && e.to === "exile" && e.andReturn ? "blink" : null;

/* Only the selector words the graph can hold a card's type line to; the rest (tapped,
   counters, power...) depend on the game state and are left out, which can only widen. */
const KEEP = ["what", "types", "subtypes", "supertypes", "nonTypes", "nonSubtypes", "nonSupertypes", "token", "anyOf", "zone"];
function slim(sel) {
  if (!sel || typeof sel !== "object") return null;
  const out = {};
  for (const k of KEEP) if (sel[k] !== undefined) out[k] = k === "anyOf" ? sel.anyOf.map(slim).filter(Boolean) : sel[k];
  return out;
}

/* What a granted ability's "self" is: the permanent the static hands it to. */
function wearerOf(face, affects) {
  if (affects && affects.pairedWithSource) return {what: "permanent", types: ["Creature"]};
  if (face.enchant) return slim(face.enchant);
  const abilities = face.abilities || [];
  const enchant = abilities.find((a) => a.kind === "keyword" && a.keyword === "enchant" && a.target);
  if (enchant) return slim(enchant.target);
  const equip = abilities.find((a) => a.kind === "activated" && /^Equip\b/.test(a.text || "") && a.targets && a.targets[0]);
  if (equip) return slim(equip.targets[0]);
  if (affects && affects.attachedBy) return {what: "permanent", types: ["Creature"]};
  return null;
}

/* Every face a definition holds: the card itself, an MDFC's or transform card's two faces,
   a split card's halves, an adventurer's two parts, a prepared spell. A face has abilities
   and may have a spell (an instant's or sorcery's resolution: Ephemerate, Vitalize). A
   token's abilities (under createToken) are the token's, not the card's, and are skipped. */
function facesOf(d) {
  const out = [];
  const take = (x) => { if (x && typeof x === "object" && (Array.isArray(x.abilities) || x.spell)) out.push(x); };
  take(d);
  if (d.mdfc) { take(d.mdfc.front); take(d.mdfc.back); }
  if (d.split) { take(d.split.left); take(d.split.right); }
  if (d.adventurer) for (const v of Object.values(d.adventurer)) take(v);
  take(d.preparation);
  return out;
}

function factsOf(d) {
  const out = [], unresolved = [];
  /* An ability, a spell or a mode: the nearest one with a targets list is what {target: i} counts in. */
  const ability = (a, face, granted, outer) => {
    if (!a || typeof a !== "object") return;
    if (a.kind === "static" && a.apply && Array.isArray(a.apply.addAbilities)) for (const g of a.apply.addAbilities) ability(g, face, a.affects || {}, null);
    /* Seedborn Muse, Drumbellower: a rule, not an effect -- what it affects untaps in each
       other player's untap step, so it gives another go once per opponent's turn. */
    if (a.kind === "static" && a.rule === "untap-during-others") out.push({verb: "untap", sel: {what: "permanent", ...slim(a.affects || {})}, when: "others-untap-step"});
    const targets = Array.isArray(a.targets) ? a.targets : outer || [];
    let chosen = null;
    const visit = (effects, ctx) => {
      for (const e of effects || []) {
        if (!e || typeof e !== "object") continue;
        /* What an effect remembers -- a chosen card, a destroyed or exiled target -- is what a later
           "remembered" or "of: moved" copy reaches (Cloud of Faeries, The Scarab God, Saw in Half). */
        if (e.remember) chosen = e.selector ? slim(e.selector) : e.targets && Number.isInteger(e.targets.target) ? slim(ctx[e.targets.target]) : null;
        const verb = VERB(e);
        if (verb) {
          const t = e.targets;
          const pick = (x) => x && typeof x === "object" && Number.isInteger(x.target) ? slim(ctx[x.target]) : null;
          let sel;
          if (Array.isArray(t)) { const all = t.map(pick); sel = all.every(Boolean) ? {anyOf: all} : null; }
          else if (t && typeof t === "object" && Number.isInteger(t.target)) sel = pick(t);
          else if (t && typeof t === "object") sel = null;
          else if (e.selector) sel = slim(e.selector);
          else if (t === "self") sel = granted ? wearerOf(face, granted) : "self";
          else if (t === "enchanted" || t === "equipped") sel = wearerOf(face, {attachedBy: "self"});
          else if (t === "remembered" || t === "those cards" || e.of === "moved" || e.of === "remembered") sel = chosen;
          else if (t === "that card" || t === "it") sel = a.zone === "graveyard" ? "self" : a.trigger && a.trigger.filter ? slim(a.trigger.filter) : null;
          else sel = null;
          const fact = {verb, sel};
          if (verb === "copy" && e.except && e.except.nonLegendary) fact.legendOk = true;
          out.push(fact);
          if (sel === null) unresolved.push(`${verb} ${JSON.stringify(t)}`);
        }
        for (const k of ["effects", "then", "else"]) if (Array.isArray(e[k])) visit(e[k], ctx);
        for (const k of ["options", "modes", "choices"]) if (Array.isArray(e[k])) for (const o of e[k]) {
          if (o && Array.isArray(o.effects)) visit(o.effects, Array.isArray(o.targets) ? o.targets : ctx);
          else visit([o], ctx);
        }
      }
    };
    visit(a.effects, targets);
    if (a.modal && Array.isArray(a.modal.modes)) for (const m of a.modal.modes) ability({...m, trigger: a.trigger, zone: a.zone}, face, granted, targets);
  };
  for (const face of facesOf(d)) {
    for (const a of face.abilities || []) ability(a, face, null, null);
    for (const s of [].concat(face.spell || [])) ability(s, face, null, null);
  }
  return {out, unresolved};
}

const fold = (name) => String(name ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/[^a-z0-9/ ]+/g, "").replace(/\s+/g, " ").trim();

const Payload = (await import("node:module")).createRequire(import.meta.url)("../graph-payload.js");
const graph = Payload.unpack(JSON.parse(await readFile(new URL("../data/graph.json", import.meta.url), "utf8")));
const engines = new Set(graph.cards.filter((c) => (c.roles || []).some((r) => r === "untap" || r === "copy" || r === "blink")).map((c) => fold(c.name)));
const cards = {}, scripted = [];
let unresolvedCount = 0;
const unresolvedCards = [];
for (const key of Object.keys(DEFINITIONS).sort()) {
  const {name, definition: d} = DEFINITIONS[key];
  if (engines.has(fold(name))) scripted.push(fold(name));
  const f = factsOf(d);
  /* One fact per verb and target: an Aura's two "untap enchanted" effects say one thing. */
  const seen = new Set(), resets = [];
  for (const x of f.out) { const k = JSON.stringify(x); if (!seen.has(k)) { seen.add(k); resets.push(x); } }
  if (resets.length) cards[fold(name)] = resets;
  if (f.unresolved.length) { unresolvedCount += f.unresolved.length; unresolvedCards.push(`${name} (${f.unresolved.join(", ")})`); }
}
scripted.sort();

const body = `/* GENERATED by tools/build-chain-engine.mjs from game/engine/cards/definitions.mjs -- do not edit; run it again.
 *
 * What the game engine's card scripts say each untap, copy and blink effect can reach, and which cards the engine
 * scripts at all. crankmagic-graph.js joins a loop engine to a card only when these say it can (ROB-624). */
(function (root) {
  "use strict";
  const api = {
    schema: "CrankChainEngine@1",
    fold: (name) => String(name == null ? "" : name).normalize("NFKD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase()
      .replace(/[^a-z0-9/ ]+/g, "").replace(/\\s+/g, " ").trim(),
    cards: ${JSON.stringify(cards)},
    scripted: new Set(${JSON.stringify(scripted)})
  };
  root.CrankChainEngine = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(globalThis);
`;

const summary = `${Object.keys(DEFINITIONS).length} scripted cards (${scripted.length} of the graph's ${engines.size} loop engines), ${Object.keys(cards).length} with an untap, copy or blink effect, ${unresolvedCount} effects whose target the engine leaves to the game (no line drawn for those)`;
if (check) {
  const now = await readFile(OUT, "utf8").catch(() => "");
  if (now !== body) { console.error(`crankmagic-chain-engine.js is stale: run node tools/build-chain-engine.mjs (${summary})`); process.exit(1); }
  console.log(`crankmagic-chain-engine.js is current: ${summary}`);
} else {
  await writeFile(OUT, body, "utf8");
  console.log(`wrote crankmagic-chain-engine.js: ${summary}`);
  if (process.argv.includes("--verbose")) unresolvedCards.forEach((c) => console.log("  " + c));
}
