/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* "THE CHOSEN TYPE" ("$chosen"). What a permanent's controller chose as it entered ("as this artifact enters, choose a
 * creature type", rules/entering.mjs, kept as the permanent's `chosen`), or what a chooseType chose earlier in a
 * resolution (script/resolution.mjs, the context's `chosen`) -- named in an ability wherever the ability reads it: a
 * selector's subtypes, a type it adds, a count, a cost. Replaced by the choice before the ability is read; before anything
 * is chosen, by a name no card has, so it matches nothing. One place, so the layers, the rules statics, the triggers,
 * the costs and the replacements all read it the same way.
 */

export const NONE_CHOSEN = "(none chosen)";

/* A color chosen as a permanent entered ("as this Aura enters, choose a color"), as its mana symbol (CR 105.1). */
export const CHOSEN_COLOR_LETTER = Object.freeze({White: "W", Blue: "U", Black: "B", Red: "R", Green: "G"});

/* Asked of the same ability many times a step (every derivation, every offer, every trigger check), so the answer is
   kept per object: an ability is not changed in place once it is on a card -- `withChosen` makes a new one. */
const named = new WeakMap();

/** Whether an ability, effect or selector names the choice at all. */
export function namesChosen(value) {
  if (!value || typeof value !== "object") return value === "$chosen";
  let known = named.get(value);
  if (known === undefined) { known = JSON.stringify(value).includes('"$chosen"'); named.set(value, known); }
  return known;
}

/** The value with every "$chosen" replaced by the choice (or NONE_CHOSEN). */
export function withChosen(value, chosen) {
  const choice = chosen ?? NONE_CHOSEN;
  const walk = (v) => (Array.isArray(v) ? v.map(walk)
    : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
    : v === "$chosen" ? choice : v);
  return walk(value);
}

/** A permanent's ability, read with that permanent's own choice. Unchanged when it names none. */
export const chosenFor = (ability, holder) => (namesChosen(ability) ? withChosen(ability, holder?.chosen) : ability);

/* "THAT COLOR" ("$chosenColor"): the color a chooseColor chose earlier in the same resolution (effects/asking.mjs;
   script/resolution.mjs, the context's `chosenColor`) -- "choose a color. Another target creature you control gains ...
   hexproof from that color" (Skrelv, Defector Mite). Its own name, so a permanent's entering choice ("$chosen", read as its
   abilities are) never takes its place; before anything is chosen, NONE_CHOSEN, a color nothing has. */
const namedColor = new WeakMap();
/** Whether an effect names the color chosen as it resolves. */
export function namesChosenColor(value) {
  if (!value || typeof value !== "object") return false;
  let known = namedColor.get(value);
  if (known === undefined) { known = JSON.stringify(value).includes('"$chosenColor"'); namedColor.set(value, known); }
  return known;
}
/** The value with every "$chosenColor" replaced by that color's letter (or NONE_CHOSEN). */
export function withChosenColor(value, color) {
  const choice = color ?? NONE_CHOSEN;
  const walk = (v) => (Array.isArray(v) ? v.map(walk) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v === "$chosenColor" ? choice : v);
  return walk(value);
}

/* "THE CHOSEN NAME" ("$chosenName"; ROB-586, CR 201.3): the card name a chooseCardName chose earlier in the same resolution
   (effects/asking.mjs; script/resolution.mjs, the context's `chosenName`) -- "put all cards with the chosen name from among them
   into your hand" (Tamiyo, Collector of Tales; a selector's `named`). Before anything is chosen, NONE_CHOSEN, a name no card has. */
const namedName = new WeakMap();
/** Whether an effect names the card name chosen as it resolves. */
export function namesChosenName(value) {
  if (!value || typeof value !== "object") return false;
  let known = namedName.get(value);
  if (known === undefined) { known = JSON.stringify(value).includes('"$chosenName"'); namedName.set(value, known); }
  return known;
}
/** The value with every "$chosenName" replaced by that name (or NONE_CHOSEN). */
export function withChosenName(value, name) {
  const choice = name ?? NONE_CHOSEN;
  const walk = (v) => (Array.isArray(v) ? v.map(walk) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v === "$chosenName" ? choice : v);
  return walk(value);
}
