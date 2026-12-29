/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* THE EIGHT MARKER COLORS CAN BE TOLD APART (Linear ROB-769; Rob, 2026-12-28: "8 or 12 different colors ... little dots").
 *
 * Read from the tokens the page draws (`--marker-<id>`, crankmagic-design.css), not from a copy: every pair is far enough apart for
 * typical sight and for protanopia, deuteranopia and tritanopia (Machado, Oliveira and Fernandes 2009, full severity; distance in OKLab,
 * times 100); each stands out from the board's darkest ground; and the page, its style sheet and the server know the same eight ids. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {MARKERS, markersFor} from "../game/room/markers.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

const tokens = Object.fromEntries([...read("crankmagic-design.css").matchAll(/--marker-([a-z]+):(#[0-9a-f]{6})(?![0-9a-f])/g)].map((m) => [m[1], m[2]]));
const page = /const MARKERS = (\{[^}]+\})/.exec(read("crankmagic-lounge.js"))[1];
const names = Object.fromEntries([...page.matchAll(/(\w+): "([^"]+)"/g)].map((m) => [m[1], m[2]]));
eq(Object.keys(tokens).sort(), [...MARKERS].sort(), "every color the server takes has its token, and no token is one it does not");
eq(Object.keys(names).sort(), [...MARKERS].sort(), "and its name in the picker");
eq(new Set(Object.values(names)).size, MARKERS.length, "no two colors share a name");
eq(MARKERS.length, 8, "eight colors");

const VISION = {
  typical: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};
const linear = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const seen = (rgb, m) => [0, 3, 6].map((i) => Math.min(1, Math.max(0, m[i] * rgb[0] + m[i + 1] * rgb[1] + m[i + 2] * rgb[2])));
const oklab = ([r, g, b]) => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const APART = 11, CONTRAST = 3;   /* the least distance between two of the eight, and the least contrast a graphic needs (WCAG 1.4.11) */
let closest = Infinity;
for (const [vision, m] of Object.entries(VISION)) {
  const at = MARKERS.map((id) => oklab(seen(linear(tokens[id]), m)));
  for (let i = 0; i < MARKERS.length; i += 1) for (let j = i + 1; j < MARKERS.length; j += 1) {
    const d = Math.hypot(...at[i].map((x, k) => x - at[j][k])) * 100;
    closest = Math.min(closest, d);
    ok(d >= APART, `${names[MARKERS[i]]} and ${names[MARKERS[j]]} are ${d.toFixed(1)} apart with ${vision} vision; at least ${APART} is needed`);
  }
}
const light = (hex) => {const [r, g, b] = linear(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b;};
for (const id of MARKERS) {
  const c = (light(tokens[id]) + 0.05) / (light("#091b1d") + 0.05);
  ok(c >= CONTRAST, `${names[id]} has ${c.toFixed(1)} to 1 contrast on the board's dark ground; at least ${CONTRAST} is needed`);
}

/* The seats of a table: nobody chose, no colors; one chose, every position has its own. */
const fail = (status, message) => {throw Object.assign(new Error(message), {status});};
eq(markersFor([undefined, null, undefined], fail), null, "where nobody chose there are none, and the board keeps the look it had");
for (const id of MARKERS) {
  const out = markersFor([undefined, id], fail);
  eq([out[1], new Set(Object.values(out)).size, Object.keys(out).length], [id, 4, 4], `with ${id} chosen for seat 2, four seats have four different colors`);
}
for (const bad of ["teal", "", 3, {}, ["blue"], "__proto__", "constructor", "blue;background:url(x)"]) {
  assert.throws(() => markersFor([bad], fail), (x) => x.status === 400 && /no such marker color/.test(x.message)); checks += 1;
}
assert.throws(() => markersFor(["red", undefined, "red"], fail), (x) => x.status === 409 && /Seats 1 and 3 have the same marker color\. Pick a different one/.test(x.message)); checks += 1;

console.log(`marker-colors: ${checks} checks passed — eight colors at least ${closest.toFixed(1)} apart in four kinds of color vision, each clear on the dark board, and the same eight on the page and the server`);
