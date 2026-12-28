/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT AN AI SEAT NAMES FOR A PERMANENT OF ITS OWN (Linear ROB-704; docs/ai-players/GUIDANCE-2026-12-25.md, 4.3): the creature type of
 * Unclaimed Territory or Vanquisher's Banner, the color of Coldsteel Heart. It named the first there was, so a Wizard deck's land made
 * its colors for Advisors. It reads its own list, which its player knows, its hand and its board; never a card by name.
 */
const COLORS = {White: "W", Blue: "U", Black: "B", Red: "R", Green: "G"};
const zone = (p, name) => p?.zones?.[name]?.cards ?? [];

/**
 * The index to answer, or null when this is no such question or nothing of its own speaks for an option.
 *   a creature type   the one most of its creatures are, its commander's before any other
 *   a planeswalker type   the one most of its planeswalkers are (Deification)
 *   a color           the one its cards ask for most, its commander's first, a color its own permanents already make counted for less
 */
export function nameFor(view, seat, choice, deck, facts) {
  if (!/^(entering-choose|chooseType):/.test(String(choice?.id ?? ""))) return null;
  const self = view.players.find((p) => p.playerId === seat), mine = view.players.flatMap((p) => zone(p, "Battlefield")).filter((c) => c.controller === seat);
  const led = [...zone(self, "Command"), ...mine].filter((c) => c.commander).map((c) => c.name);
  const names = [...new Set([...deck, ...zone(self, "Hand").map((c) => c.name), ...led])].filter(Boolean), options = choice.options ?? [];
  const colors = options.length > 0 && options.every((o) => COLORS[o.label]);
  const made = new Set(colors ? mine.flatMap((c) => facts(c.name)?.makes ?? []) : []);
  const score = (label) => names.reduce((n, name) => {
    const c = facts(name), weight = led.includes(name) ? 100 : 1;
    if (colors) return n + ((c?.colors ?? []).includes(COLORS[label]) ? weight * (made.has(COLORS[label]) ? 1 : 4) : 0);
    return n + (["Creature", "Planeswalker"].some((type) => (c?.types ?? []).includes(type)) && (c.subtypes ?? []).includes(label) ? weight : 0);
  }, 0);
  let best = null, most = 0;
  options.forEach((o, i) => {const v = score(o.label); if (v > most) {most = v; best = o.index ?? i;}});
  return best;
}
