/* TRIAL ONLY (ROB-671, the landscape idea): draws the ground the cards sit on, in the table plane's own pixels.
   Called by the patched stage whenever the ground element is made or its geometry changes. Original, procedural art:
   a meadow, a stream between the other players' boards and yours, trees along the sides that sway in gusts. */
globalThis.__trialAnims = [];
globalThis.__trialStep = (t) => {for (const a of globalThis.__trialAnims) a.currentTime = t;};
globalThis.__trialGround = (G) => {
  const geom = JSON.parse(G.dataset.geom), {w, ph, gx, gy, gy2, margin, sw, streamY, rear, front} = geom;
  const W = w + 2 * gx, H = ph + gy + gy2, LOOP = 4000;
  let seed = 20261221; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, R = (a, b) => a + (b - a) * rnd();
  const pick = (list) => list[Math.floor(rnd() * list.length)], n = (v) => Math.round(v * 10) / 10;
  /* plane (x, y) -> svg (x + gx, y + gy) */
  const X = (x) => n(x + gx), Y = (y) => n(y + gy);
  const inside = (x) => Math.max(0, Math.min(1, Math.min(x + 40, w + 40 - x) / 260));
  const streamAt = (x) => {const k = inside(x); return streamY + (7 + 40 * (1 - k)) * Math.sin(x / 240 + .6) + (1 - k) * 26 * Math.sin(x / 95);};
  const inRect = (x, y, r, pad = 0) => x > r[0] - pad && x < r[0] + r[2] + pad && y > r[1] - pad && y < r[1] + r[3] + pad;
  const onMat = (x, y, pad = 0) => inRect(x, y, front, pad) || rear.some((r) => inRect(x, y, r, pad));
  const nearStream = (x, y, pad) => Math.abs(y - streamAt(x)) < sw / 2 + pad;
  const line = (dy) => {let d = ""; for (let x = -gx; x <= w + gx; x += 20) d += `${d ? "L" : "M"}${X(x)} ${Y(streamAt(x) + dy)}`; return d;};

  const parts = [];
  parts.push(`<defs>
    <filter id="tg-dark" x="0" y="0" width="${W}" height="${H}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".0045 .006" numOctaves="4" seed="11"/><feColorMatrix type="matrix" values="0 0 0 0 .13  0 0 0 0 .27  0 0 0 0 .12  2.6 0 0 0 -1.05"/></filter>
    <filter id="tg-light" x="0" y="0" width="${W}" height="${H}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".007 .01" numOctaves="3" seed="29"/><feColorMatrix type="matrix" values="0 0 0 0 .52  0 0 0 0 .66  0 0 0 0 .27  0 2.4 0 0 -1.05"/></filter>
    <filter id="tg-grain" x="0" y="0" width="${W}" height="${H}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".55 .9" numOctaves="2" seed="5"/><feColorMatrix type="matrix" values="0 0 0 0 .08  0 0 0 0 .16  0 0 0 0 .07  0 0 1.5 0 -.52"/></filter>
    <filter id="tg-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>
  </defs>`);
  parts.push(`<rect width="${W}" height="${H}" fill="#3f6a30"/><rect width="${W}" height="${H}" filter="url(#tg-light)"/><rect width="${W}" height="${H}" filter="url(#tg-dark)"/><rect width="${W}" height="${H}" filter="url(#tg-grain)"/>`);

  /* flowers, in drifts, off the mats and off the water */
  const flowers = [];
  for (let c = 0; c < 70; c++) {
    const cx = R(-gx, w + gx), cy = R(-gy, ph + gy2), color = pick(["#f4f1de", "#f6d860", "#f6d860", "#e8a0bf", "#ffffff"]);
    for (let i = 0; i < 14; i++) {const x = cx + R(-46, 46), y = cy + R(-30, 30); if (!onMat(x, y, 6) && !nearStream(x, y, 22)) flowers.push(`<circle cx="${X(x)}" cy="${Y(y)}" r="${n(R(1.5, 2.6))}" fill="${color}" opacity=".85"/>`);}
  }
  parts.push(`<g>${flowers.join("")}</g>`);

  /* the stream: banks, water, and the light that runs along it */
  parts.push(`<g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="${line(0)}" stroke="#2c4a24" stroke-width="${sw + 34}" opacity=".55"/>
    <path d="${line(0)}" stroke="#b5a274" stroke-width="${sw + 22}"/>
    <path d="${line(0)}" stroke="#7d7252" stroke-width="${sw + 8}"/>
    <path d="${line(0)}" stroke="#58a9c2" stroke-width="${sw}"/>
    <path d="${line(0)}" stroke="#3585ad" stroke-width="${n(sw * .7)}"/>
    <path d="${line(2)}" stroke="#2b6f99" stroke-width="${n(sw * .36)}" opacity=".85"/>
  </g>`);
  const strands = [[-.3, 2.2, 34, 56, 1000, .55], [-.12, 3, 22, 48, 1000, .45], [.08, 2.4, 40, 80, 2000, .5], [.27, 2, 26, 64, 1000, .5], [0, sw * .22, 150, 250, 4000, .13], [-.2, sw * .14, 90, 310, 4000, .12]];
  parts.push(`<g fill="none" stroke-linecap="round" stroke-linejoin="round">${strands.map(([k, width, a, b, ms, o], i) => `<path class="tg-flow" data-period="${a + b}" data-ms="${ms}" d="${line(k * sw)}" stroke="#eefaff" stroke-opacity="${o}" stroke-width="${n(width)}" stroke-dasharray="${a} ${b}" stroke-dashoffset="${-i * 17}"/>`).join("")}</g>`);
  /* stones in the water, each with a wake that comes and goes */
  for (let i = 0; i < 9; i++) {
    const x = R(-gx + 80, w + gx - 80), y = streamAt(x) + R(-.26, .26) * sw, rx = R(7, 12), ry = rx * R(.6, .8);
    parts.push(`<g transform="translate(${X(x)} ${Y(y)})"><path class="tg-wake" data-delay="${Math.round(R(0, LOOP))}" d="M${n(rx * .4)} ${n(-ry)}q${n(rx * 2.4)} ${n(ry)} ${n(rx * .2)} ${n(ry * 2)}" fill="none" stroke="#f3fbff" stroke-width="2" stroke-linecap="round" opacity=".7"/><ellipse rx="${n(rx)}" ry="${n(ry)}" fill="#6f7278"/><ellipse cx="${n(-rx * .2)}" cy="${n(-ry * .25)}" rx="${n(rx * .62)}" ry="${n(ry * .55)}" fill="#a3a6ab"/></g>`);
  }
  /* reeds on both banks */
  const reeds = [];
  for (let x = -gx + 20; x < w + gx; x += R(34, 70)) for (const side of [-1, 1]) {
    if (rnd() < .35) continue;
    const y = streamAt(x) + side * (sw / 2 + R(7, 13)), h = R(11, 19);
    reeds.push(`<g transform="translate(${X(x)} ${Y(y)})"><g class="tg-sway" data-x="${Math.round(x)}" data-k=".8">${[-4, 0, 4].map((dx, i) => `<path d="M${dx} 0q${dx * .4} ${n(-h * .5)} ${n(dx * 1.6)} ${n(-h * (i === 1 ? 1 : .78))}" fill="none" stroke="${i === 1 ? "#6f9a3d" : "#476f2b"}" stroke-width="2.2" stroke-linecap="round"/>`).join("")}</g></g>`);
  }
  parts.push(`<g>${reeds.join("")}</g>`);

  /* trees and bushes: along the two sides and beyond the far boards, never on a mat or the water. Far ones first. */
  const palettes = [["#1d4f2a", "#2b6e36", "#327a3a", "#55a14d", "#84c56a"], ["#1d4f2a", "#2b6e36", "#327a3a", "#55a14d", "#84c56a"], ["#163d27", "#1f5633", "#27643a", "#3d8a52", "#63a56d"], ["#3a6b25", "#4f8a2e", "#5a9634", "#7fb648", "#a8d268"], ["#6b4a52", "#8f6673", "#a07684", "#c49aa6", "#e3c7cf"]];
  const plants = [], far = (x, y) => plants.every((p) => Math.hypot(p.x - x, p.y - y) > (p.r + 20));
  const strips = [[-gx + 30, margin - 62, -gy + 40, ph + gy2 - 40, 190], [w - margin + 62, w + gx - 30, -gy + 40, ph + gy2 - 40, 190], [margin - 60, w - margin + 60, -gy + 40, rear.length ? rear[0][1] - 52 : -30, 70], [margin, w - margin, ph + 70, ph + gy2 - 30, 26]];
  for (const [x0, x1, y0, y1, count] of strips) for (let i = 0, tries = 0; i < count && tries < count * 30; tries++) {
    const x = R(x0, x1), y = R(y0, y1), bush = rnd() < .22, r = bush ? R(11, 17) : R(20, 37);
    if (onMat(x, y, r + 10) || nearStream(x, y, r + 26) || !far(x, y)) continue;
    plants.push({x, y, r, bush, tone: rnd() < .03 ? palettes[4] : pick(palettes.slice(0, 4))}); i++;
  }
  plants.sort((a, b) => a.y - b.y);
  parts.push(`<g>${plants.map(({x, y, r, bush, tone}) => {
    const lift = bush ? r * .55 : r * 1.15, [c0, c1, c2, c3, c4] = tone;
    return `<g transform="translate(${X(x)} ${Y(y)})"><ellipse cx="${n(r * .62)}" cy="${n(r * .22)}" rx="${n(r * 1.1)}" ry="${n(r * .56)}" fill="#0a1c0e" opacity=".34"/>${bush ? "" : `<rect x="${n(-r * .1)}" y="${n(-lift)}" width="${n(r * .2)}" height="${n(lift)}" fill="#4b3420"/>`}<g class="tg-sway" data-x="${Math.round(x)}" data-k="${bush ? .5 : 1}"><circle cy="${n(-lift)}" r="${n(r)}" fill="${c0}"/><circle cx="${n(-r * .26)}" cy="${n(-lift - r * .16)}" r="${n(r * .76)}" fill="${c1}"/><circle cx="${n(r * .32)}" cy="${n(-lift + r * .12)}" r="${n(r * .58)}" fill="${c2}"/><circle cx="${n(-r * .34)}" cy="${n(-lift - r * .34)}" r="${n(r * .44)}" fill="${c3}"/><circle cx="${n(-r * .44)}" cy="${n(-lift - r * .46)}" r="${n(r * .19)}" fill="${c4}" opacity=".85"/></g></g>`;
  }).join("")}</g>`);

  G.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${parts.join("")}</svg>`;

  /* MOTION, all on one 4-second loop so a recording of it repeats without a seam. */
  const anims = globalThis.__trialAnims = [];
  for (const el of G.querySelectorAll(".tg-flow")) anims.push(el.animate([{strokeDashoffset: Number(el.getAttribute("stroke-dashoffset"))}, {strokeDashoffset: Number(el.getAttribute("stroke-dashoffset")) - Number(el.dataset.period)}], {duration: Number(el.dataset.ms), iterations: Infinity}));
  for (const el of G.querySelectorAll(".tg-wake")) anims.push(el.animate([{opacity: .15}, {opacity: .8}, {opacity: .15}], {duration: 2000, iterations: Infinity, delay: -Number(el.dataset.delay)}));
  /* a gust crosses from left to right once a loop: still, then a lean with two flutters, then still again */
  for (const el of G.querySelectorAll(".tg-sway")) {
    const k = Number(el.dataset.k), t = (dx, deg) => `translate(${n(dx * k)}px, ${n(-dx * .18 * k)}px) rotate(${n(deg * k)}deg)`;
    el.style.transformBox = "fill-box"; el.style.transformOrigin = "50% 100%";
    anims.push(el.animate([{transform: t(0, 0), offset: 0}, {transform: t(0, 0), offset: .3}, {transform: t(5, 3.2), offset: .42}, {transform: t(2, 1.2), offset: .52}, {transform: t(6, 3.8), offset: .62}, {transform: t(2.5, 1.4), offset: .74}, {transform: t(.6, .3), offset: .88}, {transform: t(0, 0), offset: 1}],
      {duration: LOOP, iterations: Infinity, easing: "ease-in-out", delay: -(LOOP - Math.round(((Number(el.dataset.x) + gx) / W) * 1400))}));
  }
  if (globalThis.__trialPaused) {for (const a of anims) a.pause(); globalThis.__trialStep(globalThis.__trialAt || 0);}
  return {plants: plants.length, animations: anims.length, size: [W, H]};
};

/* The first trial's ground element, made and placed at every layout (ground=page only). */
if (globalThis.__T?.mode === "page") globalThis.__trialPlace = (s, g) => {
  const F = s.host.querySelector(".cm-stage-front"); let G = s.host.querySelector(".cm-trial-ground");
  if (F && !G) {G = document.createElement("div"); G.className = "cm-trial-ground"; G.setAttribute("aria-hidden", "true"); F.parentNode.insertBefore(G, F);}
  if (!G) return;
  const r = g.ground, j = JSON.stringify(g.trial);
  Object.assign(G.style, {left: "0px", top: "0px", width: r.width + "px", height: r.height + "px", transformOrigin: "0 0", transform: "matrix3d(" + r.matrix.join(",") + ")"});
  if (G.dataset.geom !== j || !G.firstChild) {G.dataset.geom = j; globalThis.__trialGround(G);}
};
