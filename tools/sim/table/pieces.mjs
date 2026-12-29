/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A DECK'S NAMED PIECES (ROB-738): the cards its guide mentions by name, found by the whole name or by the name before its
   comma. The deck reports and the seated-player comparison count the same ones. */
const BASICS = ["Forest", "Island", "Swamp", "Mountain", "Plains"];

export function piecesOf(deck, guide) {
  const text = guide ? [guide.how_it_works, guide.how_it_wins, guide.notes].filter(Boolean).join(" ") : "";
  const said = (name) => new RegExp(`(^|[^A-Za-z])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^A-Za-z])`).test(text);
  return [...new Set(deck.cards)].filter((c) => c !== deck.commander && !BASICS.includes(c))
    .filter((c) => {const front = c.split(" // ")[0]; return said(front) || (front.includes(",") && said(front.split(",")[0]));});
}
