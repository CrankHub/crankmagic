/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD'S OWN WORDS FOR WHAT IS ASKED (ROB-734, the playtest of December 28, 2026, B8): Brainstorm's put-back was titled
 * "Search your hand", as was Chulane's land and Augusta's exile ("Search your graveyard"), and Ashling's transform "pay {U}?".
 * Presentation only, for a view: nothing here is taped, compared or answered with. The words are the resolving ability's, never
 * made up: where they cannot be found, or do not plainly hold the clause, there is no instruction and the title stands. */
import {abilitiesOf} from "../engine/rules/layers.mjs";

/* "(Reminder text.)" is no instruction; an ability word ("Landfall -- ") names nothing to do. */
const bare = (text) => String(text ?? "").replace(/\s*\([^)]*\)/g, "").replace(/^[A-Z][\w' ]{2,30} — /, "").trim();
/* Whether a seat may read an object's abilities at all: a face-down one has none (CR 708.2a). */
const readable = (object) => object && object.faceDown !== true;

function abilityOf(state, id, abilityId) {
  const object = state.objects[id];
  if (!readable(object)) return null;
  let now = [];
  if (object.zone === "battlefield") try {now = abilitiesOf(state, id);} catch { /* the printed ones, then */ }
  return now.find((a) => a.id === abilityId) ?? (object.abilities ?? []).find((a) => a.id === abilityId) ?? null;
}
/** What an offered activation does, in its card's words, its reminder text left out: "{T}: Add {W} or {B}. ..." */
export function abilityWords(state, action) {
  if (action?.abilityId === undefined) return "";
  return bare(abilityOf(state, action.objectId, action.abilityId)?.text ?? action.text ?? "");
}

/* The words of what is resolving: an ability's, or the spell's. */
function resolvingWords(state, awaiting) {
  const context = state.resolving?.context;
  if (!context) return "";
  const id = context.source ?? awaiting.source ?? null, object = id === null ? null : state.objects[id];
  if (context.ability?.abilityId !== undefined) {
    const own = abilityOf(state, context.ability.cardId ?? id, context.ability.abilityId)
      ?? (context.lastKnown?.abilities ?? []).find((a) => a.id === context.ability.abilityId);
    return bare(own?.text);
  }
  return readable(object) ? bare(object.spell?.text) : "";
}
/* What is left once it has happened: "Whenever Augusta attacks, " gone, and an activation's cost. A comma in the card's own name
   ("When Thalia, Heretic Cathar enters, ...") is not the end of the condition. */
function body(text, name) {
  const hidden = name && name.includes(",") ? text.split(name).join(name.replace(/,/g, "\u0000")) : text;
  return hidden.replace(/^(?:\{[^}]+\}|[^.:"“]*\{T\}[^.:"“]*)[^.:"“]*: |^[+−-]?[0-9X]+: /, "").replace(/^(?:When|Whenever|At)\b[^,.]*, /, "").replace(/\u0000/g, ",");
}
const capital = (text) => {const t = text.trim().replace(/\.$/, ""); return t ? t[0].toUpperCase() + t.slice(1) : "";};
const sentences = (text) => text.split(/(?<=\.)\s+/);

/** The clause of the resolving card that asks this, or "" for the title to stand. */
export function instructionFor(state, awaiting) {
  if (awaiting?.kind !== "effect-choice" || !state.resolving) return "";
  const pays = awaiting.effect === "unlessPays" && !awaiting.paying && !awaiting.choosingPlan && !awaiting.exiling && !awaiting.gaining && !awaiting.sacrificing && !awaiting.joined;
  const chooses = awaiting.effect === "chooseCard" && !awaiting.steps && !awaiting.zones && ["hand", "graveyard", "library"].includes(awaiting.zone);
  if (!pays && !chooses) return "";
  const text = resolvingWords(state, awaiting);
  if (!text || text.includes("•")) return ""; // A modal one's text is every mode's: which is asking is not read off it.
  const said = sentences(body(text, state.objects[state.resolving.context.source]?.card));
  if (pays) {
    /* The price and what follows it: "You may pay {U}. If you do, transform Ashling." */
    const at = said.findIndex((s) => /\bpays?\b|\bunless\b|\byou may\b/i.test(s));
    if (at < 0) return "";
    const then = /^(?:If|When) (?:you|they|that player)\b/.test(said[at + 1] ?? "") ? ` ${said[at + 1]}` : "";
    return capital(`${said[at]}${then}`);
  }
  /* The one clause that names the zone: "then put two cards from your hand on top of your library in any order". Two of them,
     and which is asking is not known: all of it is said. */
  const clauses = said.flatMap((s) => s.split(/,? then (?=[a-z])|;\s+/)), named = clauses.filter((c) => new RegExp(`\\b${awaiting.zone}s?\\b`, "i").test(c));
  if (!named.length) return "";
  return capital(named.length === 1 ? named[0] : said.join(" "));
}
