/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* MARKER COLORS (Linear ROB-769; Rob, 2026-12-28: "a player color, and that could be like the outline of your picture and with
 * the outline of your board when seen from other players' views"). The table keeps a color's id, never its value: the page draws
 * each id from its own token (`--marker-<id>`, crankmagic-design.css), and the names a person reads are the page's.
 *
 * A table where nobody chose has none, and the board looks as it always did. Once one seat has a color, every seat position has
 * its own: the chosen ones as chosen, the rest (the AI seats among them) from the colors left, in the order below. They are
 * settled when the table is made, by position, so a seat removed, refilled or invited later never changes anyone else's. */

/** Every id, in the order the seats without a choice take them: the first four are the easiest set to tell apart. */
export const MARKERS = ["blue", "yellow", "red", "white", "green", "purple", "orange", "pink"];

/**
 * The colors of a new table's seats, by position 0 to 3.
 * @param {Array<unknown>} asked  what each seat asked for, by position; undefined or null where it asked for nothing
 * @param {(status: number, message: string) => never} fail
 * @returns {Record<number, string> | null} null where nobody chose
 */
export function markersFor(asked, fail) {
  const out = {}, seats = 4;
  for (let i = 0; i < seats; i += 1) {
    const id = asked[i];
    if (id === undefined || id === null) continue;
    if (typeof id !== "string" || !MARKERS.includes(id)) fail(400, "There is no such marker color.");
    const twin = Object.keys(out).find((k) => out[k] === id);
    if (twin !== undefined) fail(409, `Seats ${Number(twin) + 1} and ${i + 1} have the same marker color. Pick a different one for either seat.`);
    out[i] = id;
  }
  if (!Object.keys(out).length) return null;
  const left = MARKERS.filter((id) => !Object.values(out).includes(id));
  for (let i = 0; i < seats; i += 1) out[i] ??= left.shift();
  return out;
}
