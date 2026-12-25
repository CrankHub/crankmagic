/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   A CARD'S PICTURE FROM CRANKMAGIC.COM (ROB-670; cloud/pictures.mjs, routed by cloud/worker.mjs).

     1. Only Scryfall's card pictures leave through it: a printing id on cards.scryfall.io, or an exact name through the API.
        Any other address is a 404 and is never fetched.
     2. A picture Scryfall gives is answered with it, kept a year (by printing) or a week (by name), and put in the cache.
     3. A picture in the cache is answered from it; Scryfall is not asked.
     4. A picture Scryfall fails (a 503, a 429, a dropped connection) is asked for again, and answered when it comes.
     5. One Scryfall never gives is a 502 that says to ask again, and is not cached; a 404 is a 404, asked once.
     6. Through the Worker's front door: no sign-in, and the API's rate limit is not spent.

     node tests/cloud-pictures.mjs
*/
import assert from "node:assert/strict";
import {pictureRoute, servePicture} from "../cloud/pictures.mjs";
import {serve} from "../cloud/worker.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};

const SITE = "https://crankmagic.com";
const ID = "824b2d73-2151-4e5e-9f05-8f63e2bdcaa9";
const KRENKO = `https://cards.scryfall.io/normal/front/8/2/${ID}.jpg?1783909065`;
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

/* ---- 1: the routes ---- */
eq(pictureRoute(`${SITE}/pictures/front/${ID}.jpg?1783909065`)?.upstream, KRENKO, "a printing's front is its picture on the image host");
eq(pictureRoute(`${SITE}/pictures/back/${ID}.jpg?1783909065`)?.upstream, KRENKO.replace("/front/", "/back/"), "... and its back face");
eq(pictureRoute(`${SITE}/pictures/front/${ID}.jpg?1783909065`)?.maxAge, 31536000, "a printing at a stamp is kept a year");
eq(pictureRoute(`${SITE}/pictures/named?exact=Krenko%2C%20Mob%20Boss`)?.upstream,
  "https://api.scryfall.com/cards/named?exact=Krenko%2C%20Mob%20Boss&format=image&version=normal", "a name goes to the API's picture of that exact name");
eq(pictureRoute(`${SITE}/pictures/named?exact=Delver%20of%20Secrets&face=back`)?.upstream,
  "https://api.scryfall.com/cards/named?exact=Delver%20of%20Secrets&format=image&version=normal&face=back", "... its back face when asked");
eq(pictureRoute(`${SITE}/pictures/named?exact=Krenko%2C%20Mob%20Boss`)?.maxAge, 604800, "a picture by name is kept a week");
eq(pictureRoute(`${SITE}/pictures/named?face=front&exact=Sol%20Ring`)?.key, pictureRoute(`${SITE}/pictures/named?exact=Sol%20Ring`)?.key,
  "a front asked for by name is one cache entry, however the query is written");
for (const bad of [
  `${SITE}/pictures/front/not-an-id.jpg`, `${SITE}/pictures/front/${ID}.png`, `${SITE}/pictures/side/${ID}.jpg`,
  `${SITE}/pictures/front/${ID}.jpg?x=1`, `${SITE}/pictures/front/../${ID}.jpg`, `${SITE}/pictures/named`,
  `${SITE}/pictures/named?exact=`, `${SITE}/pictures/named?exact=${"a".repeat(201)}`, `${SITE}/pictures/named?exact=Sol%20Ring&face=left`,
  `${SITE}/pictures/https://evil.example/x.jpg`, `${SITE}/pictures/`, `${SITE}/api/me`,
]) ok(pictureRoute(bad) === null, `not a picture this site fetches: ${bad}`);

/* A stand-in for Scryfall and for Cloudflare's cache. */
function scryfall(answers) {
  const asked = [];
  const fetch = async (url, init) => {
    asked.push({url, init});
    const a = answers(url, asked.filter((x) => x.url === url).length);
    if (a === "drop") throw new TypeError("network connection lost");
    return a === 200 ? new Response(JPEG, {status: 200, headers: {"Content-Type": "image/jpeg"}}) : new Response("Offline for Maintenance", {status: a, headers: {"Content-Type": "text/html"}});
  };
  return {fetch, asked};
}
function memoryCache() {
  const kept = new Map();
  return {kept, match: async (r) => kept.get(r.url)?.clone() ?? undefined, put: async (r, res) => {kept.set(r.url, res.clone());}};
}
const noSleep = async () => {};
const pending = [];
const wait = (p) => pending.push(p);
const get = (path, method = "GET") => new Request(`${SITE}${path}`, {method});

try {
  /* ---- 2: Scryfall gives it ---- */
  {
    const s = scryfall(() => 200), cache = memoryCache();
    const r = await servePicture(get(`/pictures/front/${ID}.jpg?1783909065`), {fetch: s.fetch, cache, wait, sleep: noSleep});
    eq(r.status, 200, "the picture is answered");
    eq(r.headers.get("Content-Type"), "image/jpeg", "as the image Scryfall gave");
    eq(new Uint8Array(await r.arrayBuffer()), JPEG, "byte for byte");
    ok(/max-age=31536000/.test(r.headers.get("Cache-Control")), "and the browser may keep it a year");
    eq(s.asked.map((a) => a.url), [KRENKO], "Scryfall was asked once, at the image host");
    ok(s.asked[0].init.headers["User-Agent"].startsWith("CrankMagic/"), "with the User-Agent Scryfall asks every application for");
    await Promise.all(pending.splice(0));
    eq(cache.kept.size, 1, "and the picture is in the cache");

    /* ---- 3: from the cache ---- */
    const again = await servePicture(get(`/pictures/front/${ID}.jpg?1783909065`), {fetch: s.fetch, cache, wait, sleep: noSleep});
    eq([again.status, s.asked.length], [200, 1], "asked again, it comes from the cache, and Scryfall is not asked");
    const head = await servePicture(get(`/pictures/front/${ID}.jpg?1783909065`, "HEAD"), {fetch: s.fetch, cache, wait, sleep: noSleep});
    eq([head.status, s.asked.length], [200, 1], "a HEAD is answered from the cache too");
  }

  /* ---- 4: Scryfall fails, then gives ---- */
  for (const failure of [503, 429, "drop"]) {
    const s = scryfall((url, n) => (n === 1 ? failure : 200));
    const r = await servePicture(get(`/pictures/front/${ID}.jpg?1783909065`), {fetch: s.fetch, cache: memoryCache(), wait, sleep: noSleep});
    eq([r.status, s.asked.length], [200, 2], `a ${failure} from Scryfall is asked for again, and the picture answered`);
  }

  /* ---- 5: never, and no such picture ---- */
  {
    const s = scryfall(() => 503), cache = memoryCache();
    const r = await servePicture(get(`/pictures/front/${ID}.jpg?1783909065`), {fetch: s.fetch, cache, wait, sleep: noSleep});
    eq([r.status, s.asked.length], [502, 3], "a picture Scryfall fails three times is a 502, after three askings");
    eq(r.headers.get("Cache-Control"), "no-store", "... that nothing keeps");
    ok(/again/i.test(await r.text()), "... saying to ask again");
    await Promise.all(pending.splice(0));
    eq(cache.kept.size, 0, "... and the cache holds nothing");
    const html = scryfall(() => 200);
    const notImage = await servePicture(get(`/pictures/named?exact=Sol%20Ring`), {fetch: async (url, init) => {html.asked.push(url); return new Response("<html>", {status: 200, headers: {"Content-Type": "text/html"}});}, cache, wait, sleep: noSleep});
    eq([notImage.status, html.asked.length], [502, 1], "an answer that is not an image is never passed on as a picture");
    const gone = scryfall(() => 404);
    const missing = await servePicture(get(`/pictures/named?exact=No%20Such%20Card`), {fetch: gone.fetch, cache, wait, sleep: noSleep});
    eq([missing.status, gone.asked.length], [404, 1], "a name Scryfall does not know is a 404, asked once");
    const nothing = scryfall(() => 200);
    const refused = await servePicture(get(`/pictures/front/nope.jpg`), {fetch: nothing.fetch, cache, wait, sleep: noSleep});
    eq([refused.status, nothing.asked.length], [404, 0], "an address that is not a picture is a 404, and nothing is fetched");
    const post = await servePicture(get(`/pictures/front/${ID}.jpg`, "POST"), {fetch: nothing.fetch, cache, wait, sleep: noSleep});
    eq([post.status, nothing.asked.length], [405, 0], "only GET and HEAD");
  }

  /* ---- 6: through the Worker's front door ---- */
  {
    const s = scryfall(() => 200), realFetch = globalThis.fetch, realCaches = globalThis.caches;
    globalThis.fetch = s.fetch;
    Object.defineProperty(globalThis, "caches", {value: {default: memoryCache()}, configurable: true, writable: true});
    let limited = 0, assets = 0;
    const env = {LIMIT_IP: {limit: async () => {limited += 1; return {success: false};}}, LIMIT_PERSON: {limit: async () => {limited += 1; return {success: false};}},
      ASSETS: {fetch: async () => {assets += 1; return new Response("file");}}};
    try {
      const r = await serve(get(`/pictures/front/${ID}.jpg?1783909065`), env, {wait}, {log() {}, error() {}});
      eq(r.status, 200, "the Worker answers /pictures/ with the picture, with no sign-in");
      eq([limited, assets], [0, 0], "and neither spends the API's rate limit nor falls through to the files");
      const page = await serve(get(`/index.html`), env, {}, {log() {}, error() {}});
      eq([await page.text(), assets], ["file", 1], "every other path is still a file");
    } finally {
      globalThis.fetch = realFetch;
      Object.defineProperty(globalThis, "caches", {value: realCaches, configurable: true, writable: true});
    }
  }
  console.log(`cloud-pictures: ${checks} checks passed`);
} catch (error) {
  console.error(error);
  process.exit(1);
}
