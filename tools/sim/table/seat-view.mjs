/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT A PLAYER AT THE SEAT MAY SEE, AS TEXT (ROB-738). Everything here is read from one seat's view of the room
   (`room.view(seatId)`, the same one the board draws): its own hand, what is on the table, the public history and the
   question being asked. A hidden card is not in that view, so it cannot be written here. */
import {readFileSync} from "node:fs";
import path from "node:path";
import {REPO} from "./lib.mjs";

/* The engine's own oracle file, which has every card a table can play. */
const byName = new Map();
for (const c of JSON.parse(readFileSync(path.join(REPO, "data/engine/oracle.json"), "utf8")).cards) {byName.set(c.name, c); if (c.name.includes(" // ")) byName.set(c.name.split(" // ")[0], c);}

/** The card's printed text, or a line saying there is none on file. */
export function cardText(name) {
  /* A half of a two-faced card, by its own name (an Adventure, a room, a back face). */
  const c = byName.get(name) ?? [...byName.values()].find((x) => x.faces?.some((f) => f.name === name));
  if (!c) return `${name}: no card text on file`;
  const face = (f) => `${f.name ?? c.name} ${f.mana ?? ""} | ${f.type ?? ""}${f.power !== undefined && f.power !== null ? ` | ${f.power}/${f.toughness}` : ""}${f.loyalty ? ` | loyalty ${f.loyalty}` : ""}\n${f.text ?? ""}`;
  return (c.faces?.length ? c.faces : [c]).map(face).join("\n//\n");
}

export const shortCost = (name) => {const c = byName.get(name); return c?.mana || c?.faces?.[0]?.mana || "";};

const counters = (c) => Object.entries(c.counters ?? {}).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`);

function permanent(c, all) {
  const bits = [];
  if (c.types?.includes("Creature")) bits.push(`${c.power}/${c.toughness}`);
  if (c.commander) bits.push("commander");
  if (c.token) bits.push("token");
  if (c.tapped) bits.push("tapped");
  if (c.damage) bits.push(`${c.damage} damage`);
  bits.push(...counters(c));
  if (c.types?.includes("Creature") && c.keywords?.length) bits.push(c.keywords.join(", "));
  const on = c.attachedTo ?? c.attached;
  if (on !== undefined && on !== null && typeof on !== "object") bits.push(`on ${all.get(on) ?? `#${on}`}`);
  return `${c.faceDown ? (c.name ? `${c.name}, face down` : "a face-down card") : c.name} #${c.cardId}${bits.length ? ` [${bits.join("; ")}]` : ""}`;
}

/* The same land or token many times over is one entry with a count, so a wide board stays readable. */
function grouped(cards, all) {
  const seen = new Map();
  for (const c of cards) {
    const text = permanent(c, all), key = text.replace(/ #\d+/, "");
    if (seen.has(key)) seen.get(key).ids.push(c.cardId);
    else seen.set(key, {text: key, ids: [c.cardId]});
  }
  return [...seen.values()].map((g) => (g.ids.length > 1 ? `${g.ids.length}x ${g.text} (#${g.ids.join(" #")})` : g.text.replace(/^([^[]*?)( \[|$)/, `$1 #${g.ids[0]}$2`)));
}

function nameMap(state) {
  const all = new Map();
  for (const p of state.players) for (const z of Object.values(p.zones)) for (const c of z.cards ?? []) all.set(c.cardId, c.faceDown ? "a face-down card" : c.name);
  return all;
}

function players(view) {
  const state = view.state, me = view.seat, all = nameMap(state);
  return state.players.map((p) => {
    const out = [];
    const z = p.zones, mine = p.playerId === me;
    const head = [`${p.name}${mine ? " (YOU)" : ""}`, p.health?.status !== "active" ? "OUT OF THE GAME" : `life ${p.life}`,
      `hand ${z.Hand.count}`, `library ${z.Library.count}`, ...counters(p),
      ...(p.health?.poison ? [`poison ${p.health.poison}`] : []),
      ...(p.health?.commanderDamageMax ? [`commander damage taken ${p.health.commanderDamageMax}`] : [])];
    out.push(`## ${head.join(" | ")}`);
    /* By who controls it now, not by whose card it is. */
    const field = state.players.flatMap((q) => q.zones.Battlefield.cards.filter((c) => (c.controller ?? q.playerId) === p.playerId));
    const lands = field.filter((c) => c.types?.includes("Land") && !c.types.includes("Creature")), rest = field.filter((c) => !lands.includes(c));
    if (lands.length) out.push(`  lands: ${grouped(lands, all).join(", ")}`);
    if (rest.length) out.push(`  other: ${grouped(rest, all).join(", ")}`);
    const command = (z.Command?.cards ?? []).map((c) => `${c.name}${c.commanderTax ? ` (tax ${c.commanderTax})` : ""}`);
    if (command.length) out.push(`  command zone: ${command.join(", ")}`);
    if (z.Graveyard?.cards?.length) out.push(`  graveyard: ${z.Graveyard.cards.map((c) => c.name).join(", ")}`);
    if (z.Exile?.cards?.length) out.push(`  exile: ${z.Exile.cards.map((c) => (c.faceDown ? "a face-down card" : c.name)).join(", ")}`);
    return {name: p.name, lines: out};
  });
}

function hand(view) {
  const cards = view.state.players[view.seat].zones.Hand.cards;
  return ["## Your hand", ...cards.map((c) => `  ${c.name} ${shortCost(c.name)} #${c.cardId}${c.why ? `  (not now: ${c.why})` : ""}`)];
}

function stack(view) {
  const list = view.state.stack ?? [];
  if (!list.length) return [];
  const all = nameMap(view.state), who = (id) => view.state.players[id]?.name ?? `seat ${id}`;
  const aim = (t) => (t?.kind === "player" ? who(t.id) : all.get(t?.id) ?? (t?.id !== undefined ? `#${t.id}` : ""));
  return ["## The stack (top last)", ...list.map((e) => {
    const targets = (e.targets ?? []).flat().map(aim).filter(Boolean);
    return `  ${e.name ?? all.get(e.cardId) ?? e.kind} (${e.kind}, ${who(e.playerId ?? e.controller)})${targets.length ? ` -> ${targets.join(", ")}` : ""}${e.text ? `: ${e.text}` : ""}`;
  })];
}

function combat(view) {
  const list = view.state.combat?.attacks ?? [];
  if (!list.length) return [];
  const all = nameMap(view.state), who = (id) => (id === view.seat ? "YOU" : view.state.players[id]?.name ?? `seat ${id}`);
  return ["## Attacking now", ...list.map((a) => `  ${all.has(a.attacker) ? `${all.get(a.attacker)} #${a.attacker}` : "an attacker that has left"} -> ${a.planeswalker !== undefined && a.planeswalker !== null ? all.get(a.planeswalker) ?? "a planeswalker" : who(a.defender)}`)];
}

export function question(view) {
  const d = view.decision;
  if (!d) return ["(nothing is being asked of you)"];
  const out = [`## DECISION (q ${view.revision}): ${d.title}`];
  const kind = d.mode === "one" || d.mode === "boolean" || d.mode === "index" || d.mode === "draw" ? "choose one: {\"i\":[n]}"
    : d.mode === "many" || d.mode === "order" ? `choose ${d.min ?? 0} to ${d.max ?? d.options?.length ?? 0}${d.mode === "order" ? " in order" : ""}: {\"i\":[n, ...]}`
    : d.mode === "integer" ? `a whole number from ${d.min ?? 0} to ${d.max}: {"value":n}`
    : d.mode === "damage" ? `divide ${d.total} damage among the options below, in their order: {"amounts":[n, ...]}`
    : d.mode === "amount" ? `divide ${d.total} among the options below, in their order (at least ${d.minEach ?? 0} each): {"amounts":[n, ...]}`
    : d.mode === "text" ? "type an answer: {\"text\":\"...\"}" : "acknowledge: {\"i\":[]}";
  out.push(`(${kind.replace(/\{"/g, `{"q":${view.revision},"`)})`);
  for (const k of ["instruction", "prompt", "description", "text", "note"]) if (typeof d[k] === "string" && d[k] !== d.title) out.push(d[k]);
  if (d.budget) out.push(`budget: the chosen options' ${d.budget.by} may total at most ${d.budget.most}`);
  const line = (o) => `${o.index}: ${o.label}${o.act && !["pass", "activate-mana"].includes(o.act) ? ` <${o.act}>` : ""}${o.detail ? ` -- ${o.detail}` : ""}${o.lean ? ` [${o.lean}]` : ""}${o.lethal !== undefined ? ` (lethal ${o.lethal})` : ""}${o.max !== undefined ? ` (at most ${o.max})` : ""}${(o.affected ?? o.cardId) !== undefined && d.kind !== "priority" ? ` (card #${o.affected ?? o.cardId})` : ""}${o.attackerId !== undefined ? ` (attacker #${o.attackerId})` : ""}${o.endsTurn ? " (ends your turn)" : ""}`;
  /* Tapping for mana by hand is offered beside every cast (a cast pays for itself), so those share one line. */
  const taps = (d.options ?? []).filter((o) => o.act === "activate-mana");
  for (const o of d.options ?? []) if (o.act !== "activate-mana") out.push(`  ${line(o)}`);
  if (taps.length) out.push(`  tap for mana by hand (casting pays by itself) -- ${taps.map(line).join("; ")}`);
  if (d.cancel?.way) out.push("(you may cancel this: POST /cancel)");
  if (view.mayYield) out.push("(you may yield: POST /yield passes for you until your turn; you are still asked when attacked, targeted, or an opponent casts something you could answer)");
  return out;
}

/**
 * The screen: what happened since `since`, the table, your hand, the stack and the question. Given a `memo`, a player's
 * block or the hand that reads as it did last time is said to be unchanged; `full` prints everything (and remembers it).
 */
export function renderView(view, {since = -1, yourTurn = null, memo = {}, full = false} = {}) {
  const changed = (key, lines) => {const text = lines.join("\n"), same = !full && memo[key] === text; memo[key] = text; return !same;};
  const state = view.state;
  const fresh = (view.history ?? []).filter((l) => l.seq > since && l.mark !== "quiet");
  const out = [];
  if (fresh.length) out.push("## Since you last looked", ...fresh.map((l) => `  ${l.text}`));
  out.push(state.turn ? `## Table turn ${state.turn}, ${state.phase}, ${state.turnPlayerId === view.seat ? "YOUR turn" : `${state.players[state.turnPlayerId]?.name}'s turn`}${yourTurn ? ` (your turn number ${yourTurn})` : ""}` : "## Before the first turn (you are choosing your opening hand)");
  for (const p of players(view)) out.push(...(changed(p.name, p.lines) ? p.lines : [`## ${p.name}: unchanged`]));
  const inHand = hand(view);
  out.push(...(changed("hand", inHand) ? inHand : ["## Your hand: unchanged"]), ...combat(view), ...stack(view));
  if (view.manaSources?.length) out.push(`(your untapped mana sources: ${view.manaSources.filter((s) => s.ready).length})`);
  if (view.status === "finished") out.push(`## THE GAME IS OVER: ${view.result?.reason ?? ""}`);
  else out.push(...question(view));
  return out.join("\n");
}
