/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT A CREATURE DOES IN COMBAT, AS EVERY PILOT READS IT (Linear ROB-704; docs/ai-players/GUIDANCE-2026-12-25.md, 4.1): one place, so
 * an attack, a block, the swing back and the threat table cannot disagree. A seat at 20 life with a creature to block with took a 2/5
 * and a 14/17 beside Felothar the Steadfast for sixteen, and died to twenty-two.
 *
 * The rules engine works both out and says them in the seat's view where they are not what the card shows (projection.mjs, `combatOf`):
 *   `assigns`  the damage it assigns, when that is not its power (CR 510.1a)
 *   `swings`   whether it can attack, when that is not what defender says (CR 508.1c, 702.3b)
 * A view without them (a match launched before) reads as it did. Pure.
 */

/** The combat damage this creature assigns. */
export const dealt = (card) => Math.max(0, card?.assigns ?? card?.power ?? 0);

/** Whether it cannot attack: defender, unless the view says otherwise. */
export const staysHome = (card) => (card?.swings === undefined ? (card?.keywords ?? []).includes("Defender") : !card.swings);

/** This creature with a pump on it: what it assigns grows with its toughness when that is what it assigns, with its power otherwise. */
export function pumped(card, {power = 0, toughness = 0, keywords = []}) {
  const grown = {...card, power: (card.power ?? 0) + power, toughness: (card.toughness ?? 0) + toughness, keywords: [...(card.keywords ?? []), ...keywords]};
  if (card.assigns !== undefined) grown.assigns = card.assigns + (card.assigns === card.toughness ? toughness : power);
  return grown;
}
