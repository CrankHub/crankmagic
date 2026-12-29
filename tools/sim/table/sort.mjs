/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* HOW A CAPTURED ANSWER IS SORTED, AND WHETHER THE PILOT'S MATCHES ROB'S (ROB-738, phases 1 and 2). Pure: a line of
   decisions.jsonl in, what kind of decision it is and whether the two agree out. The rules the plan sets: forced answers
   and pure ordering of identical things are left out, and so are the mechanics of paying -- which land to tap for a cast
   already chosen -- because the board asks a person that and a pilot's payment is automatic. */
import {mod} from "./lib.mjs";

const {tableDefinition} = await mod("game/engine/cards/definitions.mjs");

/* The offers that are not a choice of what to do: a tap, a thing taken back, a run let resolve. */
const MECHANICAL = new Set(["activate-mana", "undo-mana", "undo-land", "undo-play", "resolve-all"]);

/* A counter or a protection spell, by what its own definition says it does: held until something is worth it. */
const GUARD = /"counterSpell"|hexproof|indestructible|protection from|phaseOut|"phase/i;
const guardCache = new Map();
export function isGuard(name) {
  if (!guardCache.has(name)) {
    const d = name ? tableDefinition(name) : null;
    const instant = d && (d.types?.includes("Instant") || d.keywords?.includes("Flash"));
    guardCache.set(name, Boolean(instant && GUARD.test(JSON.stringify(d))));
  }
  return guardCache.get(name);
}

const norm = (label) => String(label ?? "").replace(/ #\d+$/, "");
const bag = (labels) => labels.map(norm).sort().join(" | ");

/* What a priority answer does: pass, land, cast, activate, or a mechanical step. */
export function deed(row, answer) {
  const option = row.options[answer?.indices?.[0]];
  if (!option) return {act: "none", card: null};
  if (option.act === "resolve-all") return {act: "pass", card: null};
  if (option.act === "play-land") return {act: "land", card: option.label};
  if (option.act === "cast") return {act: "cast", card: option.label, from: option.from ?? null};
  if (option.act === "activate") return {act: "activate", card: option.label};
  if (option.act === "pass") return {act: "pass", card: null};
  if (option.act === "activate-mana") return {act: "tap", card: option.label};
  return {act: option.act ?? "other", card: option.label};
}
const same = (a, b) => a.act === b.act && a.card === b.card;

/**
 * `{kind, agree, rob, pilot}`, or `{skip: why}` for an answer the plan leaves out. `commander` names the seat's commander.
 * A priority decision where a cast of the commander is on offer also carries `commanderTiming: {rob, pilot}`, a yes or
 * no each, and one with a counter or protection spell on offer carries `guard: {rob, pilot}`.
 */
export function sort(row, commander) {
  const id = row.choiceId.split(":")[0];
  const rob = row.rob, pilot = row.pilot;
  if (!pilot) return {skip: "pilot error"};
  if (id === "draw") return {skip: "draw: one answer"};
  if (id === "choose-cost" || id === "unless-mana") return {skip: "payment: which mana to tap"};
  if (id === "priority") {
    const r = deed(row, rob), p = deed(row, pilot);
    if (r.act === "tap") return {skip: "payment: a land tapped by hand"};
    if (["undo-mana", "undo-land", "undo-play"].includes(r.act)) return {skip: "a play taken back"};
    const real = row.options.filter((o) => !MECHANICAL.has(o.act) && o.act !== "pass");
    /* A pilot paying by hand answered with a tap: `after` is what the taps were for. */
    const pilotDeed = p.act !== "tap" ? p : pilot.after ? {act: pilot.after.act, card: pilot.after.act === "pass" ? null : pilot.after.label} : {act: "cast", card: "(paid by hand)"};
    if (!real.length && pilotDeed.act === "pass") return {skip: "nothing to do but pass"};
    const casts = real.filter((o) => o.act === "cast");
    const commanderOffered = casts.some((o) => commander.includes(o.label)) && row.ownTurn && ["MAIN1", "MAIN2"].includes(row.phase);
    const guardsOffered = casts.filter((o) => isGuard(o.label)).map((o) => o.label);
    const extra = {
      ...(commanderOffered ? {commanderTiming: {rob: r.act === "cast" && commander.includes(r.card), pilot: pilotDeed.act === "cast" && commander.includes(pilotDeed.card)}} : {}),
      ...(guardsOffered.length ? {guard: {rob: r.act === "cast" && isGuard(r.card) ? r.card : null, pilot: pilotDeed.act === "cast" && isGuard(pilotDeed.card) ? pilotDeed.card : null}} : {}),
    };
    let kind;
    if (r.act === "land" || pilotDeed.act === "land") kind = "land";
    else if ((r.act === "cast" && commander.includes(r.card)) || (pilotDeed.act === "cast" && commander.includes(pilotDeed.card))) kind = "commander";
    else if ((r.act === "cast" && isGuard(r.card)) || (pilotDeed.act === "cast" && isGuard(pilotDeed.card))) kind = "protection";
    else if (r.act === "cast" || pilotDeed.act === "cast") kind = "cast";
    else if (r.act === "activate" || pilotDeed.act === "activate") kind = "activate";
    else kind = guardsOffered.length && (!row.ownTurn || row.state.stack.length) ? "protection" : "pass";
    return {kind, agree: same(r, pilotDeed), rob: describe(r), pilot: describe(pilotDeed), ...extra};
  }
  const options = row.options;
  if (id === "dig-look") return {skip: "one answer"};
  if (id === "manaColors") return {skip: "payment: which mana to tap"};
  /* Which of two of one's own effects applies first (CR 616.1). One order is plainly better, and in the records it is
     asked hundreds of times in a turn and answered with the first option (ROB-738's finding). A pilot that copied that
     would play worse than Rob means to, so it is kept apart: shown, not counted in the headline. */
  if (id === "order-counters" || id === "order-tokens") return {skip: `${id}: shown apart`, apart: {agree: rob.indices[0] === pilot.indices[0]}};
  /* One answer possible, or ordering things that read the same: no choice. */
  if (id === "order-triggers") {
    if (new Set(options.map((o) => o.label)).size <= 1) return {skip: "ordering identical triggers"};
    return {kind: "order", agree: rob.indices.map((i) => options[i].label).join("|") === pilot.indices.map((i) => options[i].label).join("|"), rob: rob.indices.map((i) => options[i].label).join(" > "), pilot: pilot.indices.map((i) => options[i].label).join(" > ")};
  }
  if (options.length === 0 || (row.min === options.length && row.max === options.length) || (row.max === 1 && options.length === 1 && row.min === 1)) return {skip: "one answer"};
  if (row.mode === "one" && options.length <= 1) return {skip: "one answer"};
  const labels = (a) => (a.indices ?? []).map((i) => options[i]?.label);
  const out = (kind) => ({kind, agree: bag(labels(rob)) === bag(labels(pilot)) && JSON.stringify(rob.amounts ?? null) === JSON.stringify(pilot.amounts ?? null) && (rob.value ?? null) === (pilot.value ?? null), rob: bag(labels(rob)) || "(none)", pilot: bag(labels(pilot)) || "(none)"});
  if (id === "mulligan") return out("mulligan");
  if (id === "declare-attackers") {
    const r = new Set(labels(rob).map(norm)), p = new Set(labels(pilot).map(norm));
    const union = new Set([...r, ...p]);
    const attackers = (s) => bag([...s].map((x) => x.split(" → ")[0]));
    return {...out("attack"), attackOrNot: (r.size > 0) === (p.size > 0), sameAttackers: attackers(r) === attackers(p), overlap: union.size ? [...union].filter((x) => r.has(x) && p.has(x)).length / union.size : 1};
  }
  if (id === "declare-blockers") return out("block");
  if (id === "trigger-targets" || id === "choose-targets") return out("targets");
  if (["unless", "modal", "commander-zone", "entering", "choose-mode", "may", "join-forces"].includes(id)) return out("pay or decline");
  if (["chooseCard", "dig", "discard", "cleanup-discard", "sacrifice", "scry", "proliferate", "chooseColor", "ring-bearer"].includes(id)) return out("choose cards");
  return out(`other: ${id}`);
}
const describe = (d) => (d.card ? `${d.act} ${d.card}` : d.act);
