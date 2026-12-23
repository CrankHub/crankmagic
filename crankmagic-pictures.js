/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* A CARD'S PICTURE, AND ASKING AGAIN UNTIL IT COMES (ROB-670; Rob, 2026-12-21: "I'm again having an issue with Crank Magic in
 * production within the game with card images loading" … "it's also my hand and the cards in my deck"; and, opening two of
 * them on Scryfall's image host in a new tab, "Both eventually loaded, but initially Krenko failed").
 *
 * Two things, for every screen that draws a card's picture (the board, the lobby's seats):
 *
 *   choose(...)    Where a picture is asked for first. A release with a Worker marks its pages
 *                  <meta name="crankmagic-pictures" content="on"> (tools/release-pages.mjs), and there a picture on Scryfall is
 *                  asked of this site's /pictures/ (cloud/pictures.mjs), which asks Scryfall itself and keeps the answer in
 *                  Cloudflare's cache: the player's browser talks to crankmagic.com alone. Without the mark (a local copy, the
 *                  suites) it is asked of Scryfall, as before. Every other address the picture has is remembered.
 *   askAgain(img)  A picture that did not come is asked for again -- a second, then two, five, ten, twenty, then every thirty
 *                  seconds, about three minutes in all -- the first time at the same address, then in turn at each other
 *                  address it has (this site, Scryfall's image host, Scryfall's API). Hidden while it waits, so the card's
 *                  own frame, which names it, shows rather than a broken-image icon. ROB-660 gave up after four seconds, and a
 *                  hand that is not drawn again kept its frames for the rest of the game.
 *
 * An <img data-picture-retry> anywhere is asked for again by this file's own listener; the board calls askAgain from its own. */
(function (root) {
  "use strict";
  const doc = root.document;
  const SCRYFALL = /^https:\/\/(api\.scryfall\.com|cards\.scryfall\.io)\//;
  const SITE = "/pictures/";
  const own = () => !!(doc && doc.querySelector('meta[name="crankmagic-pictures"][content="on"]'));

  /* A Scryfall picture's address on this site, or null for one /pictures/ does not answer. */
  function viaSite(src) {
    let url;
    try {url = new URL(String(src || ""));} catch {return null;}
    if (url.origin === "https://cards.scryfall.io") {
      const m = /^\/(?:normal|large|small|png|border_crop)\/(front|back)\/[0-9a-f]\/[0-9a-f]\/([0-9a-f-]{36})\.(?:jpg|png)$/.exec(url.pathname);
      const stamp = url.search.slice(1);
      return m && (!stamp || /^\d+$/.test(stamp)) ? `${SITE}${m[1]}/${m[2]}.jpg${stamp ? `?${stamp}` : ""}` : null;
    }
    if (url.origin === "https://api.scryfall.com" && url.pathname === "/cards/named" && url.searchParams.get("format") === "image") {
      const name = url.searchParams.get("exact");
      if (!name) return null;
      return `${SITE}named?exact=${encodeURIComponent(name)}${url.searchParams.get("face") === "back" ? "&face=back" : ""}`;
    }
    return null;
  }

  /* Every address a picture has, by the one it is drawn from first. */
  const others = new Map();
  /** The address to draw a picture from, given its addresses in order of preference (Scryfall's image host first, its API
      after); the rest are remembered for askAgain. A release with a Worker puts this site's address of the first in front. */
  function choose(...sources) {
    const list = sources.filter((s) => typeof s === "string" && s);
    if (!list.length) return "";
    const site = own() ? viaSite(list[0]) || viaSite(list.find((s) => viaSite(s))) : null;
    const all = [...new Set([site, ...list].filter(Boolean))];
    if (all.length > 1) others.set(all[0], all.slice(1));
    return all[0];
  }

  const DELAYS = [1000, 2000, 5000, 10000, 20000, 30000, 30000, 30000, 30000, 30000];
  const isPicture = (src) => SCRYFALL.test(src) || src.startsWith(SITE) || (root.location && src.startsWith(root.location.origin + SITE));
  /** Ask again for a picture that did not come; false once it has been asked for every time (or is not a card's picture). */
  function askAgain(img, {patient = true} = {}) {
    const src = img.getAttribute("src") || "";
    const first = img.dataset.pictureFirst || src;
    if (!isPicture(first)) return false;
    const tries = Number(img.dataset.pictureTries || 0);
    if (tries >= (patient ? DELAYS.length : 3)) return false;
    img.dataset.pictureFirst = first;
    img.dataset.pictureTries = String(tries + 1);
    img.style.visibility = "hidden";
    const pool = [first, ...(others.get(first) || [])];
    const next = tries === 0 ? first : pool[tries % pool.length];
    /* The same address set again asks again (the HTML standard's "update the image data"). */
    root.setTimeout(() => {if (img.isConnected && img.getAttribute("src") === src) img.src = next;}, DELAYS[tries]);
    return true;
  }

  if (doc) {
    doc.addEventListener("load", (event) => {const img = event.target; if (img && img.dataset && img.dataset.pictureTries) img.style.visibility = "";}, true);
    doc.addEventListener("error", (event) => {
      const img = event.target;
      if (!(img && img.matches && img.matches("img[data-picture-retry]"))) return;
      if (!askAgain(img)) img.style.visibility = "hidden";
    }, true);
  }

  root.CrankPictures = {choose, askAgain, viaSite, own};
})(typeof globalThis !== "undefined" ? globalThis : this);
