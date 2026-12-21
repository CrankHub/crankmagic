/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* A CARD'S PICTURE FROM CRANKMAGIC.COM (ROB-670; Rob, 2026-12-21: "I'm again having an issue with Crank Magic in production
 * within the game with card images loading" … "it's also my hand and the cards in my deck"; and, opening two of them on
 * Scryfall's image host in a new tab, "Both eventually loaded, but initially Krenko failed").
 *
 * A player's own connection to Scryfall can fail a picture that loads a moment later. So the page asks this site instead, and
 * the Worker asks Scryfall: once, retrying what fails, and Cloudflare's cache keeps the answer for every later asker. The
 * player's browser talks to crankmagic.com alone, the same connection the page itself came over.
 *
 *   GET /pictures/front/<scryfall id>.jpg?<ts>    a printing's picture on cards.scryfall.io (normal size), its front
 *   GET /pictures/back/<scryfall id>.jpg?<ts>     ... its back face
 *   GET /pictures/named?exact=<name>[&face=back]  a card by its exact name, through Scryfall's API (format=image)
 *
 * Nothing else: an address that is not one of these is a 404 and is never fetched, so this is no open proxy -- only Scryfall's
 * card pictures, by a printing id or a name, ever leave through it. No sign-in (the pictures are public, and the page's own
 * shell shows them before anyone signs in), and not counted against a person's /api/* allowance: a full board asks for a
 * hundred at once, and the cache, not the person, answers nearly all of them.
 *
 * Scryfall asks every application to send a User-Agent and Accept header, to keep to about ten requests a second, and to
 * cache what it gets (https://scryfall.com/docs/api). The cache is that: a picture is asked of Scryfall once per data
 * center, not once per player. */

export const PICTURE_PREFIX = "/pictures/";
const IMAGE_HOST = "https://cards.scryfall.io/normal/";
const API = "https://api.scryfall.com/cards/named";
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const STAMP = /^\d{1,12}$/;
/* A printing's picture at a stamp never changes (Scryfall gives a changed picture a new stamp): keep it a year. A picture by
   name can move to another printing, so a week. */
const YEAR = 31536000, WEEK = 604800;
const HEADERS = {"User-Agent": "CrankMagic/1.0 (+https://crankmagic.com)", Accept: "image/*"};

/** Where a /pictures/ address is asked of Scryfall, and for how long its answer may be kept; null for any other address.
    `key` is the one address the cache keeps it under, so `?face=front` and no face, or a reordered query, are one entry. */
export function pictureRoute(href) {
  let url;
  try {url = new URL(href);} catch {return null;}
  if (!url.pathname.startsWith(PICTURE_PREFIX)) return null;
  const rest = url.pathname.slice(PICTURE_PREFIX.length);
  const printing = /^(front|back)\/([^/]+)\.jpg$/.exec(rest);
  if (printing) {
    const [, side, id] = printing, stamp = url.search.slice(1);
    if (!ID.test(id) || (stamp && !STAMP.test(stamp))) return null;
    const query = stamp ? `?${stamp}` : "";
    return {upstream: `${IMAGE_HOST}${side}/${id[0]}/${id[1]}/${id}.jpg${query}`, maxAge: stamp ? YEAR : WEEK,
      key: `${url.origin}${PICTURE_PREFIX}${side}/${id}.jpg${query}`};
  }
  if (rest === "named") {
    const name = url.searchParams.get("exact") || "", face = url.searchParams.get("face") || "front";
    if (!name.trim() || name.length > 200 || /[\u0000-\u001f]/.test(name) || !["front", "back"].includes(face)) return null;
    const back = face === "back" ? "&face=back" : "";
    return {upstream: `${API}?exact=${encodeURIComponent(name)}&format=image&version=normal${back}`, maxAge: WEEK,
      key: `${url.origin}${PICTURE_PREFIX}named?exact=${encodeURIComponent(name)}${back}`};
  }
  return null;
}

const plain = (status, text) => new Response(text, {status, headers: {"Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store"}});
/* Worth asking again: Scryfall's 429 and 5xx, and a connection that failed. A 404 is the answer. */
const transient = (status) => status === 429 || status >= 500;

/** The answer to one /pictures/ request. `fetch`, `cache`, `wait` (ctx.waitUntil) and `sleep` are passed in so the suite
    (tests/cloud-pictures.mjs) can stand in for Scryfall and for Cloudflare's cache. */
export async function servePicture(request, {fetch: get = globalThis.fetch, cache = globalThis.caches?.default ?? null,
  wait = (p) => p, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), tries = 3} = {}) {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Only GET.", {status: 405, headers: {Allow: "GET, HEAD", "Cache-Control": "no-store"}});
  const route = pictureRoute(request.url);
  if (!route) return plain(404, "No such picture.");
  const keyRequest = new Request(route.key, {method: "GET"});
  if (cache) {
    const kept = await cache.match(keyRequest).catch(() => null);
    if (kept) return request.method === "HEAD" ? new Response(null, {status: kept.status, headers: kept.headers}) : kept;
  }
  let last = null;
  for (let attempt = 0; attempt < tries; attempt += 1) {
    if (attempt) await sleep(attempt === 1 ? 250 : 1000);
    let answer;
    try {answer = await get(route.upstream, {headers: HEADERS, redirect: "follow", cf: {cacheTtl: route.maxAge, cacheEverything: true}});}
    catch (error) {last = {status: 0, error}; continue;}
    if (answer.ok && /^image\//i.test(answer.headers.get("Content-Type") || "")) {
      const body = await answer.arrayBuffer();
      const headers = {"Content-Type": answer.headers.get("Content-Type"), "Cache-Control": `public, max-age=${route.maxAge}, immutable`,
        "Access-Control-Allow-Origin": "*", "X-Content-Type-Options": "nosniff"};
      if (cache) wait(cache.put(keyRequest, new Response(body, {status: 200, headers})).catch(() => {}));
      return new Response(request.method === "HEAD" ? null : body, {status: 200, headers});
    }
    last = {status: answer.status};
    /* A 404 is the answer, and so is a page that is not a picture: neither is asked again. */
    if (!transient(answer.status)) break;
  }
  if (last && last.status === 404) return plain(404, "Scryfall has no such picture.");
  return plain(502, "Scryfall did not give the picture just now. Ask again in a moment.");
}
