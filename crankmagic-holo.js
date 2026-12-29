/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
 * THE HOLOGRAM STANDEES (ROB-369, H0; Rob, 2026-11-01: "A hologram ... that three-dimensionally rises up out of the card when
 * the card is tapped and stands on the card ... they would all run, fly, slither ... forward ... poof into smoke at their
 * collision point"; 2026-12-26: "Yes, H0 first").
 *
 * In the 3D view, each creature in the combat on the table (the view's own `state.combat`, which is public) raises a
 * standee: the card's own art, the picture the board already shows, cropped to its art window, standing upright on the
 * card as a plane in the art's own colors, marked as a hologram by its scanlines, a faint flicker and a rim of light. The attackers go forward toward the player or planeswalker they attack; a blocker steps out to
 * meet its attacker; at combat damage an attacker lunges into its blocker, or an unblocked one runs on to the board it
 * attacks; a creature that leaves the battlefield dissolves where its standee stands; at the end of combat the rest go
 * back to their cards and sink into them. A face-down creature's standee is the card back, never its art.
 *
 * The standees are page elements, not Babylon meshes: the cards are page elements laid over the engine's canvas, so a
 * mesh would be drawn under every card behind it, and on a machine without a graphics card the land is a still and the
 * engine draws nothing. Each standee is set on the table by the stage's own pinhole (CrankStage geometry, `stand` and
 * `lay`), the matrix the mats use, so it stays on its card whatever the camera does; and it is placed again at every
 * frame of a camera motion (crankmagic-stage.js, place).
 *
 * SMOKE AND GLOW are a style layer over them (Settings › Play, Effects, 0 to 100; Rob's R17 on ROB-357: never carrying a
 * fact a glyph does not): the soft glow on the ground under each standee and the puff of smoke at a clash, at an
 * unblocked attacker's arrival and where a creature dissolves. At 0 there is none. Reduce motion is a cut, never a half
 * animation: the standees stand on their cards with no rising, no travel and no flicker, and there is no smoke.
 *
 * Nothing here decides or says anything about the game: the standees are aria-hidden pictures of what the board's cards
 * and the combat strip already say. H1 (ROB-370, a figure by creature type) and H2 (ROB-535, the cut-out figure) would
 * take a standee's place where they have a figure: `face(st, p)` is the one place a standee's picture is chosen.
 */
(function (root) {
  "use strict";
  /* How long each motion takes, in ms. */
  const MS = Object.freeze({rise: 320, travel: 760, lunge: 260, dissolve: 700, sink: 340, puff: 900});
  /* The standee's picture: the middle of a normal card frame's art window, where its creature mostly stands, as shares of the whole
     card image (x 20% to 80%, y 11% to 57%). Rob, December 26, 2026, between the whole window in cyan and this crop in the art's own
     colors: "B: true color, narrow". */
  const CROP = Object.freeze({x: .2, y: .11, w: .6, h: .46});
  /* A standee is this many card heights tall (its width the art window's), its foot at the card's middle. */
  const TALL = 1;
  /* Never fewer plane pixels tall than this share of your own board's card: an attacker on a far board still reads. */
  const LEAST = .45;
  /* Painted at twice its size and drawn down by its matrix, as the mats are (crankmagic-stage.js, sharpness). */
  const K = 2;
  /* At most this many standees at once; past it the first declared keep theirs. */
  const MAX = 40;
  /* How far along the way to what it attacks an attacker stands: declared, and at combat damage when unblocked. */
  const APPROACH = .42, ARRIVE = .78;
  /* An attacker and its blocker meet this far along the way from the attacker to the blocker: the attacker comes most of the way. */
  const MEET = .7;
  /* A flier's standee floats this share of its height above the table, and arcs this share of the distance high as it travels. */
  const HOVER = .18, ARC = .18;
  /* Tipped back toward the camera this far (CrankStage geometry, stand): upright, a standee seen from above is a sliver. */
  const LEAN = .55;
  /* The highest a standee's top reaches: this far under the top of the stage. */
  const TOP = 6;
  const DAMAGE = new Set(["COMBAT_FIRST_STRIKE_DAMAGE", "COMBAT_DAMAGE"]);
  const ease = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const lerp = (a, b, t) => ({x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t});
  const clamp01 = (t) => Math.max(0, Math.min(1, t));
  /* The point `gap` short of `to` on the way from `from` (never behind `from`): two standees meeting stand apart, face to face. */
  const short = (from, to, gap) => {const d = Math.hypot(to.x - from.x, to.y - from.y); return d <= gap ? {...from} : lerp(from, to, (d - gap) / d);};
  /* A standee's width on the table, in plane pixels. */
  const wide = (st) => st.card * TALL * CROP.w / CROP.h * (5 / 7);

  let layer = null, host = null, geom = null, raf = 0, step = null, made = 0;
  let opts = {on: false, effects: 60, reduced: false};
  const standees = new Map();   /* cardId -> standee */
  const puffs = new Set();

  function ensureLayer(region) {
    if (!layer) {layer = document.createElement("div"); layer.className = "cm-holo-layer"; layer.setAttribute("aria-hidden", "true");}
    if (layer.parentNode !== region) region.append(layer);
    host = region;
    layer.dataset.reduced = opts.reduced ? "on" : "off";
    layer.style.setProperty("--holo-effects", String(opts.effects / 100));
  }

  /* Where each battlefield card lies on the table, in plane pixels: its drawn box's middle, sent back through the camera. */
  function places(region, g) {
    const out = new Map(), at = region.getBoundingClientRect();
    if (!g?.unproject) return out;
    const back = (x, y) => g.unproject(x - at.left, y - at.top);
    for (const el of region.querySelectorAll(".cm-stage-front .cm-bcard[data-card], .cm-stage-rear .cm-bcard[data-card]")) {
      const id = Number(el.dataset.card); if (!Number.isFinite(id) || out.has(id)) continue;
      const b = el.getBoundingClientRect(); if (b.width < 1 || b.height < 1) continue;
      const mid = back(b.left + b.width / 2, b.top + b.height / 2); if (!mid) continue;
      const l = back(b.left, b.top + b.height / 2), r = back(b.right, b.top + b.height / 2), t = back(b.left + b.width / 2, b.top), d = back(b.left + b.width / 2, b.bottom);
      const across = l && r ? Math.hypot(r.x - l.x, r.y - l.y) : 0, down = t && d ? Math.hypot(d.x - t.x, d.y - t.y) : 0;
      const img = el.querySelector("img");
      out.set(id, {x: mid.x, y: mid.y, card: Math.max(across, down), src: img && !el.classList.contains("is-back") ? img.currentSrc || img.src : null,
        front: !!el.closest(".cm-stage-front")});
    }
    return out;
  }
  /* The middle of a seat's board on the table. */
  function boardOf(region, g, seat) {
    const at = region.getBoundingClientRect();
    const el = region.querySelector(`.cm-stage-rear[data-seat="${seat}"] .cm-stage-mini`) || region.querySelector(`.cm-stage-front .cm-mat[data-seat="${seat}"]`);
    if (!el || !g?.unproject) return null;
    const b = el.getBoundingClientRect();
    return g.unproject(b.left + b.width / 2 - at.left, b.top + b.height / 2 - at.top);
  }

  /* THE PICTURE: the card's art window, or the back for a face-down card (and for a picture that does not load). */
  function face(st, p) {
    if (st.src === (p.src || null) && st.el.firstChild) return;
    st.src = p.src || null;
    st.el.replaceChildren();
    st.el.classList.toggle("is-back", !st.src);
    if (st.src) {
      const img = document.createElement("img");
      img.alt = ""; img.draggable = false; img.referrerPolicy = "no-referrer"; img.decoding = "async";
      img.style.cssText = `width:${100 / CROP.w}%;height:${100 / CROP.h}%;left:${-CROP.x / CROP.w * 100}%;top:${-CROP.y / CROP.h * 100}%`;
      img.addEventListener("error", () => {st.src = null; st.el.classList.add("is-back"); img.remove();}, {once: true});
      img.src = st.src;
      st.el.append(img);
    }
    st.el.append(Object.assign(document.createElement("i"), {className: "cm-holo-scan"}));
  }
  function make(id, p, role) {
    const el = document.createElement("div"), glow = document.createElement("div");
    el.className = "cm-holo"; el.dataset.card = String(id); el.dataset.role = role;
    glow.className = "cm-holo-glow";
    layer.append(glow, el);
    const now = performance.now(), home = {x: p.x, y: p.y};
    const st = {id, el, glow, role, home, at: home, move: null, life: opts.reduced ? null : {kind: "rise", t0: now}, src: undefined, card: p.card, flying: false, gone: false};
    face(st, p);
    standees.set(id, st); made++;
    return st;
  }
  function moveTo(st, to, {ms = MS.travel, lunge = false, now = performance.now()} = {}) {
    const from = where(st, now);
    if (!lunge && Math.hypot(to.x - st.at.x, to.y - st.at.y) < .5 && !st.move) return;
    if (opts.reduced) {st.move = null; st.at = lunge ? st.at : to; return;}
    st.move = {from, to, t0: now, ms, lunge, arc: st.flying ? ARC * Math.hypot(to.x - from.x, to.y - from.y) : 0};
    if (!lunge) st.at = to;
  }
  function end(st, kind, after = 0) {
    if (st.gone) return;
    st.gone = true;
    if (opts.reduced) {drop(st); return;}
    st.life = {kind, t0: performance.now() + after};
    if (kind === "dissolve") puff(where(st, performance.now()), st.size || 60, 1);
  }
  function drop(st) {st.el.remove(); st.glow.remove(); standees.delete(st.id);}

  /* Where a standee is at `now` on the table, and how high it floats. */
  function where(st, now) {
    const m = st.move;
    if (!m) return {...st.at, lift: 0};
    let u = clamp01((now - m.t0) / m.ms);
    if (u >= 1 && !m.lunge) {st.move = null; return {...st.at, lift: 0};}
    if (m.lunge) {
      if (u >= 1) {st.move = null; return {...st.at, lift: 0};}
      const k = ease(u < .5 ? u * 2 : 2 - u * 2);
      return {...lerp(m.from, m.to, k), lift: 0};
    }
    const k = ease(u);
    return {...lerp(m.from, m.to, k), lift: m.arc * 4 * k * (1 - k)};
  }

  /* SMOKE: a puff of soft blobs at a point on the table, as many as Effects allows. */
  function puff(p, size, strength) {
    if (opts.reduced || !(opts.effects > 0) || !layer) return;
    const n = Math.max(1, Math.round(6 * opts.effects / 100 * strength));
    const el = document.createElement("div");
    el.className = "cm-holo-puff";
    for (let i = 0; i < n; i++) {
      const b = document.createElement("i"), a = (i / n) * Math.PI * 2 + Math.random() * .6;
      b.style.cssText = `--dx:${(Math.cos(a) * 34).toFixed(1)}%;--dy:${(-Math.abs(Math.sin(a)) * 30 - 8).toFixed(1)}%;--s:${(.55 + Math.random() * .5).toFixed(2)};animation-delay:${Math.round(i * 25)}ms`;
      el.append(b);
    }
    layer.append(el);
    const it = {el, x: p.x, y: p.y, size: size * 1.15, t0: performance.now()};
    puffs.add(it);
  }

  /** The combat on the table, at each draw of the board. `on` is the 3D view with Holograms on; `effects` 0 to 100. */
  function update(view, region, o = {}) {
    opts = {on: !!o.on, effects: Math.max(0, Math.min(100, Number(o.effects ?? 60) || 0)), reduced: !!o.reduced};
    if (!opts.on || !region || !view?.state) {clear(); return;}
    ensureLayer(region);
    const g = geom = root.CrankStage?.geometryNow?.() || geom;
    if (!g) return;
    const now = performance.now(), pos = places(region, g), attacks = view.status === "finished" ? [] : (view.state.combat?.attacks || []);
    const phase = view.state.phase || "", entered = phase !== step;
    step = phase;
    const flier = new Map();
    for (const p of view.state.players || []) for (const c of p.zones?.Battlefield?.cards || []) flier.set(c.cardId, (c.keywords || []).some((k) => /^flying$/i.test(String(k))));
    /* Who fights, in the order declared, capped. */
    const fighting = new Map();
    for (const a of attacks) {
      if (fighting.size < MAX && !fighting.has(a.attacker)) fighting.set(a.attacker, {role: "attacker", a});
      (a.blockers || []).forEach((b, i) => {if (fighting.size < MAX && !fighting.has(b)) fighting.set(b, {role: "blocker", a, i});});
    }
    /* Gone from the fight: off the battlefield, it dissolves where it stands; still on it, it goes home and sinks. */
    for (const st of [...standees.values()]) {
      if (st.gone || fighting.has(st.id)) continue;
      if (!pos.has(st.id)) end(st, "dissolve");
      else {const p = pos.get(st.id); st.home = {x: p.x, y: p.y}; moveTo(st, st.home, {now}); end(st, "sink", st.move ? MS.travel : 0);}
    }
    const least = LEAST * Math.max(0, ...[...pos.values()].filter((p) => p.front).map((p) => p.card));
    /* Each fighter's standee and the spot it stands at. */
    for (const [id, f] of fighting) {
      const p = pos.get(id);
      if (!p) {const st = standees.get(id); if (st) end(st, "dissolve"); continue;}
      let st = standees.get(id);
      if (st?.gone) {drop(st); st = null;}
      if (!st) st = make(id, p, f.role);
      st.home = {x: p.x, y: p.y}; st.card = Math.max(p.card, least); st.flying = !!flier.get(id); st.role = f.role; st.el.dataset.role = f.role;
      face(st, p);
      if (opts.reduced) {st.at = st.home; st.move = null; continue;}
      const a = f.a;
      if (f.role === "attacker") {
        const blocker = (a.blockers || []).map((b) => pos.get(b)).find(Boolean);
        const target = a.planeswalker !== undefined ? pos.get(a.planeswalker) : boardOf(region, g, a.defender);
        if (blocker) {
          const meet = lerp(st.home, blocker, MEET), spot = short(st.home, meet, wide(st) * .6);
          moveTo(st, spot, {now});
          if (entered && DAMAGE.has(phase)) {moveTo(st, meet, {now, lunge: true, ms: MS.lunge * 2}); puff(meet, st.card * TALL, 1);}
        } else if (target) {
          if (DAMAGE.has(phase)) st.struck = true;   /* once it has run on to the board it attacks, it stays there until combat ends */
          const spot = lerp(st.home, target, st.struck ? ARRIVE : APPROACH);
          moveTo(st, spot, {now});
          if (entered && DAMAGE.has(phase)) st.arrive = {at: now + MS.travel, p: spot};
        }
      } else {
        const attacker = pos.get(a.attacker);
        if (attacker) {
          const meet = lerp(attacker, st.home, MEET), n = (a.blockers || []).length, side = n > 1 ? (f.i - (n - 1) / 2) * wide(st) * 1.1 : 0;
          const spot = short(st.home, meet, wide(st) * .6), dx = attacker.y - st.home.y, dy = st.home.x - attacker.x, len = Math.hypot(dx, dy) || 1;
          moveTo(st, {x: spot.x + dx / len * side, y: spot.y + dy / len * side}, {now});
        }
      }
    }
    place(region, g);
  }

  /** Set every standee, glow and puff on the table under the camera `g` (at every layout and camera frame). */
  function place(region, g) {
    if (g) geom = g;
    if (!layer || !geom || !standees.size && !puffs.size) {stop(); return;}
    if (region && layer.parentNode !== region) return;
    const now = performance.now();
    let busy = false;
    for (const st of [...standees.values()]) {
      const p = where(st, now), life = st.life;
      let h = st.card * TALL, w = h * CROP.w / CROP.h * (5 / 7);
      st.size = h;
      let rise = 1, fade = 1;
      if (life) {
        const u = clamp01((now - life.t0) / MS[life.kind]);
        if (life.kind === "rise") rise = ease(u);
        else if (life.kind === "sink") {rise = 1 - ease(u); if (u >= 1) {drop(st); continue;}}
        else if (life.kind === "dissolve") {fade = 1 - u; p.lift += h * .25 * u; if (u >= 1) {drop(st); continue;}}
        if (life.kind === "rise" && u >= 1) st.life = null;
        busy = true;
      }
      if (st.move) busy = true;
      if (st.arrive && now >= st.arrive.at) {puff(st.arrive.p, h, .8); st.arrive = null;}
      if (st.arrive) busy = true;
      const lift = p.lift + (st.flying ? h * HOVER : 0);
      let m = geom.stand(p.x, p.y, w, h * rise, lift, LEAN);
      /* A standee on a far board stands no higher than the top of the stage: shortened, never cut off. */
      const top = m.matrix[13] / m.matrix[15], foot = geom.stand(p.x, p.y, w, 0, lift, LEAN), footY = foot.matrix[13] / foot.matrix[15];
      if (top < TOP && footY - top > 1) {const k = Math.max(.2, (footY - TOP) / (footY - top)); h *= k; w *= k; m = geom.stand(p.x, p.y, w, h * rise, lift, LEAN);}
      Object.assign(st.el.style, {width: `${w * K}px`, height: `${h * K}px`, opacity: String(fade), zIndex: String(Math.round(5000 - m.depth * 2000)),
        transform: `matrix3d(${m.matrix.map((v, i) => i < 4 ? v / K : i < 8 ? v / K * rise || 0 : v).join(",")})`});
      st.drawn = {m: m.matrix, w, h: h * rise};
      /* The glow on the ground under it: Effects' alone. */
      st.glow.hidden = !(opts.effects > 0);
      const gw = w * 1.25, gh = w * .55, q = geom.lay({x: p.x - gw / 2, y: p.y - gh / 2, width: gw, height: gh});
      Object.assign(st.glow.style, {width: `${gw * K}px`, height: `${gh * K}px`, opacity: String(fade * rise), zIndex: String(Math.round(5000 - m.depth * 2000) - 1),
        transform: `matrix3d(${q.matrix.map((v, i) => i < 8 ? v / K : v).join(",")})`});
    }
    for (const it of [...puffs]) {
      const u = (now - it.t0) / MS.puff;
      if (u >= 1) {it.el.remove(); puffs.delete(it); continue;}
      const m = geom.stand(it.x, it.y, it.size, it.size, 0, LEAN);
      Object.assign(it.el.style, {width: `${it.size * K}px`, height: `${it.size * K}px`, zIndex: String(Math.round(5000 - m.depth * 2000) + 1),
        transform: `matrix3d(${m.matrix.map((v, i) => i < 8 ? v / K : v).join(",")})`});
      busy = true;
    }
    if (busy) {if (!raf) raf = requestAnimationFrame(frame);} else stop();
  }
  function frame() {raf = 0; if (layer?.isConnected) place(null, geom);}
  function stop() {if (raf) cancelAnimationFrame(raf); raf = 0;}
  /** Take every standee and puff away at once (Focus, Holograms off, a game left). */
  function clear() {
    stop();
    for (const st of standees.values()) {st.el.remove(); st.glow.remove();}
    standees.clear();
    for (const it of puffs) it.el.remove();
    puffs.clear();
    layer?.remove();
    step = null;
  }
  /** The card whose standee is drawn at a point of the window, the nearest one where two overlap; null with none. Read from the matrices they
      were last set by, so asking lays nothing out: the standees themselves take no pointer, and a press goes to what is under them. */
  function at(x, y) {
    if (!standees.size || !layer?.isConnected) return null;
    const r = host.getBoundingClientRect(), px = x - r.left, py = y - r.top;
    if (px < 0 || py < 0 || px > r.width || py > r.height) return null;
    let best = null, near = Infinity;
    for (const st of standees.values()) {
      if (st.gone || !st.drawn) continue;
      const {m, w, h} = st.drawn, on = (u, v) => {const k = m[3] * u + m[7] * v + m[15]; return [(m[0] * u + m[4] * v + m[12]) / k, (m[1] * u + m[5] * v + m[13]) / k];};
      const q = [on(0, 0), on(w, 0), on(w, h), on(0, h)];
      const inside = q.every(([ax, ay], i) => {const [bx, by] = q[(i + 1) % 4]; return (bx - ax) * (py - ay) - (by - ay) * (px - ax) >= 0;});
      if (inside && m[15] < near) {near = m[15]; best = st;}
    }
    return best ? {id: best.id, el: best.el} : null;
  }
  /** The middle of the fight on the table, in plane pixels: where the fighters stand and where they are going; null with none. */
  function center() {
    const pts = [...standees.values()].filter((st) => !st.gone).flatMap((st) => [st.home, st.at]);
    return pts.length ? {x: pts.reduce((n, p) => n + p.x, 0) / pts.length, y: pts.reduce((n, p) => n + p.y, 0) / pts.length} : null;
  }
  /** What is drawn now, for the suites: no card names, only ids, roles and where. */
  function diagnostics() {
    const now = performance.now();
    return {on: opts.on, effects: opts.effects, reduced: opts.reduced, layer: !!layer?.isConnected, made, animating: !!raf,
      standees: [...standees.values()].map((st) => {const p = where(st, now); return {card: st.id, role: st.role, back: !st.src, flying: st.flying, gone: st.gone, moving: !!st.move, life: st.life?.kind || null, home: {x: Math.round(st.home.x), y: Math.round(st.home.y)}, at: {x: Math.round(p.x), y: Math.round(p.y)}};}),
      puffs: puffs.size, glows: layer ? layer.querySelectorAll(".cm-holo-glow").length : 0};
  }
  root.CrankHolo = Object.freeze({update, place, clear, at, center, diagnostics, MS, CROP, MAX});
})(globalThis);
