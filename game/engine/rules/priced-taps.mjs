/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* TAPPING FOR A COST WITH SOURCES THAT ASK SOMETHING (`pricedTaps`; ROB-730, the playtest of 2026-12-28).
 *
 * A player may activate any mana ability they could activate as they pay for a spell or an ability (CR 601.2g, 602.2b, 605.3a). The
 * planners took only the ones that ask nothing but {T}, so with a Caves of Koilos, a Talisman, a Treasure, a Selvala or an
 * Interplanar Beacon untapped, a spell only that source could pay for read as one that can't be cast.
 *
 * What a source asks beside {T} is its player's to agree to, so these are read only when nothing free pays (rules/actions.mjs,
 * fundingPlans), only as many as the cost needs, and every way says its price: life paid, damage to its player, a permanent
 * sacrificed. More than one way, and the player is asked which; one, and the offer names it before it is taken. A source that asks
 * for a choice of its own -- which creature to sacrifice, which card to discard -- is left to its player's hand.
 *
 * This file only plans: it is handed the sources and the solver, and reads nothing of the game.
 */
import {MANA_KEYS, poolSize, paymentOptions, paymentKey, splitsFor, canPay} from "./mana.mjs";

/** Mana as the planners name an output: "W", "C:2", "W:1+U:1". */
export const outputKey = (mana) => {
  const made = Object.entries(mana).filter(([, n]) => n > 0);
  return made.length === 1 && made[0][1] === 1 ? made[0][0] : made.map(([k, n]) => `${k}:${n}`).join("+");
};
const symbolsOf = (cost) => cost.symbols.filter((s) => s.kind !== "generic" && s.kind !== "variable");
/** How much mana a cost with no {X} takes. */
export const costSize = (cost) => cost.generic + symbolsOf(cost).length;
const classMost = (c) => (c.split ? c.split.total * c.split.times : Math.max(0, ...c.ways.map((w) => poolSize(w.mana)))) - (c.cost ? costSize(c.cost) : 0);
/** The most mana these sources could make, each tapped once, less what each takes first: a count, no payment. */
export const mostMana = (units) => units.reduce((n, u) => n + Math.max(0, u.split ? u.split.total * u.split.times : 0,
  ...Object.values(u.outputs).map(poolSize), ...(u.priced ?? []).map(classMost)), 0);
/** The most of each kind of mana they could make, each tapped once. */
export function mostOfEach(units) {
  const most = {};
  for (const u of units) for (const k of MANA_KEYS) {
    const split = (s) => (s?.colors.includes(k) ? s.total * s.times : 0);
    most[k] = (most[k] ?? 0) + Math.max(0, split(u.split), ...Object.values(u.outputs).map((m) => m[k] ?? 0),
      ...(u.priced ?? []).map((c) => Math.max(split(c.split), ...c.ways.map((w) => w.mana[k] ?? 0))));
  }
  return most;
}

/** Whether these sources and this pool are plainly short of a cost, told without a search: too little mana in all, or too little of a color
 * or of two together. Never true of a cost they pay; false says nothing. */
export function plainlyShort(units, pool, cost) {
  const phyrexian = cost.symbols.filter((s) => s.kind === "phyrexian").length;
  let made = poolSize(pool);
  for (const u of units) made += Math.max(0, ...Object.values(u.outputs).map(poolSize));
  if (made < costSize(cost) - phyrexian) return true;
  const asked = MANA_KEYS.map((k) => cost.symbols.filter((s) => s.kind === "colored" && s.color === k).length), needed = MANA_KEYS.filter((_, i) => asked[i] > 0);
  for (let i = 0; i < needed.length; i += 1) for (let j = i; j < needed.length; j += 1) {
    const either = i === j ? [needed[i]] : [needed[i], needed[j]], of = (m) => either.reduce((n, k) => n + (m[k] ?? 0), 0);
    if (either.reduce((n, k) => n + asked[MANA_KEYS.indexOf(k)], 0) > of(pool) + units.reduce((n, u) => n + Math.max(0, ...Object.values(u.outputs).map(of)), 0)) return true;
  }
  return false;
}

/* What is left of a bill once this mana pays what it can: a symbol of its own color first; a symbol it could pay another way, the
   generic mana, or left over, each its own remainder. */
function remainders(bill, mana) {
  let found = [bill];
  const without = (b, i) => ({...b, symbols: b.symbols.filter((_, j) => j !== i), colored: {...b.colored, ...(b.symbols[i].kind === "colored" ? {[b.symbols[i].color]: b.colored[b.symbols[i].color] - 1} : {})}});
  for (const k of MANA_KEYS) for (let n = 0; n < (mana[k] ?? 0); n += 1) {
    const next = [];
    for (const b of found) {
      const own = b.symbols.findIndex((s) => s.kind === "colored" && s.color === k);
      if (own >= 0) { next.push(without(b, own)); continue; }
      const seen = new Set();
      b.symbols.forEach((s, i) => {
        const pays = (s.kind === "hybrid" && s.either.includes(k)) || (["phyrexian", "monohybrid"].includes(s.kind) && s.color === k), name = JSON.stringify(s);
        if (pays && !seen.has(name)) { seen.add(name); next.push(without(b, i)); }
      });
      next.push(b.generic > 0 ? {...b, generic: b.generic - 1} : b);
    }
    found = [...new Map(next.map((b) => [JSON.stringify([b.symbols, b.generic]), b])).values()].slice(0, 6);
  }
  return found;
}
const plus = (a, b) => ({...a, symbols: [...a.symbols, ...b.symbols], generic: a.generic + b.generic,
  colored: Object.fromEntries(MANA_KEYS.map((k) => [k, (a.colored[k] ?? 0) + (b.colored[k] ?? 0)]))});

const add = (sum, mana, sign = 1) => Object.fromEntries(MANA_KEYS.map((k) => [k, (sum[k] ?? 0) + sign * (mana[k] ?? 0)]));
const priceOf = (c) => c.life + c.damage + 100 * (c.used ? 1 : 0);
/* How many times the solver is asked for one cost, and how many mana filters (a Signet, a filter land) one way uses: past them a way
   is left out, and its player taps by hand. */
const MOST_RUNS = 40, MOST_FILTERS = 2;

/**
 * The ways to pay `cost` that need a source with a price, the cheapest first, up to `limit`.
 *
 * @param {object} ask
 * @param {Array} ask.units     the sources (rules/actions.mjs, tapUnits): `outputs` what each makes for {T} alone, `limited` which of
 *   them may be spent only on some things, `priced` its other abilities
 * @param {object} ask.pool     what may be spent on this cost now (rules/restricted-mana.mjs, poolFor)
 * @param {object} ask.floating the whole pool, which pays a filter's own cost
 * @param {number} ask.life     the life there is to pay with
 * @param {number} ask.hurt     the life there is to lose, in all: never the last one
 * @param {Function} ask.run    (units, cost, life, limit) -> the plans the free solver finds
 * @returns {Array<{taps: Array, payment: object, key: string, price: {life: number, damage: number, used: number[]}}>}
 */
export function pricedPlans({units, cost, pool, floating, life, hurt, limit, run}) {
  if (cost.variable > 0 || !units.some((u) => u.priced?.length)) return [];
  /* Not enough mana in all, or none of a color it needs: no way, without a search. */
  const phyrexian = cost.symbols.filter((s) => s.kind === "phyrexian").length, each = mostOfEach(units);
  if (poolSize(pool) + mostMana(units) < costSize(cost) - phyrexian) return [];
  for (const k of MANA_KEYS) if (cost.symbols.filter((s) => s.kind === "colored" && s.color === k).length > (pool[k] ?? 0) + (each[k] ?? 0)) return [];

  let runs = 0;
  const items = units.flatMap((u) => (u.priced ?? []).map((c) => ({unit: u, c,
    kind: JSON.stringify([Object.keys(u.outputs).sort(), u.limited ?? null, c.life, c.damage, c.used, c.limited, c.cost?.symbols ?? null, c.split ?? null, c.ways.map((w) => outputKey(w.mana))])})))
    .filter(({c}) => c.life <= life && c.life + c.damage <= hurt);
  const plain = items.filter((i) => !i.c.cost), filters = items.filter((i) => i.c.cost);

  /* The sources with only these priced abilities among their outputs. */
  const built = (chosen, bill, gone, open) => {
    const extra = new Map();
    for (const {unit, c} of chosen) extra.set(unit.id, [...(extra.get(unit.id) ?? []), c]);
    return units.filter((u) => !gone.has(u.id)).map((u) => {
      const outputs = {}, via = {}, by = {};
      for (const [key, mana] of Object.entries(u.outputs)) if (open || !u.limited?.[key]) { outputs[key] = mana; via[key] = u.via[key]; }
      if (u.split) for (const mana of splitsFor(u.split, bill)) { const key = outputKey(mana); if (!outputs[key]) { outputs[key] = mana; via[key] = splitVia(u.split, u.split.abilityId, mana); } }
      for (const c of [...(extra.get(u.id) ?? [])].sort((a, b) => priceOf(a) - priceOf(b))) if (open || !c.limited)
        for (const way of waysOf(c, bill)) { const key = outputKey(way.mana); if (!outputs[key]) { outputs[key] = way.mana; via[key] = way.via; by[key] = c; } }
      return {id: u.id, outputs, via, by, colors: Object.keys(outputs), limited: u.limited};
    }).filter((u) => u.colors.length);
  };
  const waysOf = (c, bill) => (c.split ? splitsFor(c.split, bill).map((mana) => ({mana, via: splitVia(c.split, c.abilityId, mana)})) : c.ways);

  /* Whether these do, asked of the solver only when it is not plain that they don't. */
  const pays1 = (chosen, bill, gone, open) => {
    const sources = built(chosen, bill, gone, open);
    return !plainlyShort(sources, pool, bill) && (runs += 1) <= MOST_RUNS && run(sources, bill, life, 1).length > 0;
  };

  /* THE FEWEST PRICED SOURCES THAT DO: each set of them that pays and pays no longer with any one left out, cheapest first. A way that
     spends one more than it needs is its player's to make by hand, never offered here. */
  const smallest = (from, bill, gone, open, most) => {
    const kinds = [...new Map(from.filter((i) => !gone.has(i.unit.id)).map((i) => [i.kind, i])).values()].sort((a, b) => priceOf(b.c) - priceOf(a.c));
    const alike = kinds.map((k) => from.filter((i) => i.kind === k.kind && !gone.has(i.unit.id)));
    const pick = (counts) => counts.flatMap((n, i) => alike[i].slice(0, n));
    const pays = (counts) => pays1(pick(counts), bill, gone, open);
    const found = new Map(), seen = new Set(), queue = [alike.map((a) => a.length)];
    while (queue.length && found.size < most && runs < MOST_RUNS) {
      const counts = queue.shift(), at = counts.join();
      if (seen.has(at)) continue;
      seen.add(at);
      if (!pays(counts)) continue;
      /* The dearest left out first, so what stays is the cheapest that does. */
      for (let i = 0; i < counts.length; i += 1) {
        let low = 0, high = counts[i];
        while (low < high) { const mid = (low + high) >> 1; counts[i] = mid; if (pays(counts)) high = mid; else low = mid + 1; }
        counts[i] = high;
      }
      if (runs > MOST_RUNS) break;
      const chosen = pick(counts), lost = chosen.reduce((n, i) => n + i.c.life + i.c.damage, 0);
      if (lost <= hurt && chosen.reduce((n, i) => n + i.c.life, 0) <= life) found.set(counts.join(), chosen);
      const caps = at.split(",").map(Number);
      counts.forEach((n, i) => { if (n > 0) queue.push(caps.map((v, j) => (j === i ? n - 1 : v))); });
    }
    return [...found.values()].map((chosen) => ({chosen, price: chosen.reduce((n, i) => n + priceOf(i.c), 0)}));
  };

  const candidates = [];
  /* One way asked for: the cheapest of a few, and through a filter only while that is cheaper, or the only one. */
  const most = limit > 2 ? 6 : limit > 1 ? 3 : 2, settledFor = () => limit === 1 && candidates.some((c) => c.price === 0 || c.filters.length);
  for (const set of smallest(plain, cost, new Set(), true, most)) candidates.push({...set, filters: [], bill: cost, gone: new Set(), open: true});
  /* THROUGH A FILTER ("{1}, {T}: Add {U}{R}"): what its mana leaves of the cost, and its own cost, paid by the rest. Not when a source
     that asks nothing more than {T} does it alone. */
  const through = (left, bill, chain, gone) => {
    for (const f of [...new Map(left.map((i) => [i.kind, i])).values()]) for (const way of waysOf(f.c, bill).slice(0, 6)) for (const rest of remainders(bill, way.mana)) {
      if (runs >= MOST_RUNS || settledFor()) return;
      const next = {filter: f, way}, used = new Set([...gone, f.unit.id]), owed = plus(rest, f.c.cost);
      const others = left.filter((i) => i.unit.id !== f.unit.id);
      if (chain.length + 1 < depth) { through(others, owed, [next, ...chain], used); continue; }
      const bare = pays1([], owed, used, true);
      const sets = bare ? [{chosen: [], price: 0}] : limit === 1 && candidates.length ? [] : smallest(plain, owed, used, true, limit === 1 ? 1 : 2);
      /* One whose priced sources pay without the filter is that way, not another. */
      const needless = (set) => candidates.some((d) => !d.filters.length && d.chosen.every((i) => d.chosen.filter((j) => j.kind === i.kind).length <= set.chosen.filter((j) => j.kind === i.kind).length));
      for (const set of sets) if (!needless(set)) candidates.push({chosen: set.chosen, price: set.price + [next, ...chain].reduce((n, s) => n + priceOf(s.filter.c), 0), filters: [next, ...chain], bill: owed, gone: used, open: true});
    }
  };
  let depth = 1;
  if (filters.length && !candidates.some((c) => c.price === 0)) for (; depth <= MOST_FILTERS && (depth === 1 || !candidates.length); depth += 1) through(filters, cost, [], new Set());

  const plans = new Map(), met = new Set();
  /* Through a filter for nothing: then no way with a price is asked, as when free sources pay (rules/actions.mjs, fundingPlans). */
  const asked = candidates.some((c) => c.price === 0) ? candidates.filter((c) => c.price === 0) : candidates;
  const sorted = asked.sort((a, b) => a.price - b.price || a.filters.length - b.filters.length || a.chosen.length - b.chosen.length);
  const each1 = Math.max(1, limit > 2 ? Math.ceil(limit / Math.max(1, Math.min(4, sorted.length))) : limit);
  for (const candidate of sorted) {
    if (plans.size >= limit) break;
    let kept = 0;
    /* Mana kept for some spells can't pay a filter: tried with it, then without. */
    for (const open of candidate.filters.length ? [true, false] : [true]) {
      if (kept) break;
      const sources = built(candidate.chosen, candidate.bill, candidate.gone, open), byId = new Map(sources.map((u) => [u.id, u]));
      for (const plan of run(sources, candidate.bill, life, candidate.filters.length ? Math.max(6, each1) : each1)) {
        if (kept >= each1 || plans.size >= limit) break;
        const taps = plan.taps.map((t) => ({id: t.id, color: t.color, via: byId.get(t.id).via[t.color], c: byId.get(t.id).by[t.color] ?? null, mana: byId.get(t.id).outputs[t.color], limited: Boolean(byId.get(t.id).limited?.[t.color] ?? byId.get(t.id).by[t.color]?.limited)}));
        const made = candidate.filters.length ? settled(candidate.filters, taps, plan.payment.life ?? 0) : {payment: plan.payment, filters: [], had: taps.reduce((sum, t) => add(sum, t.mana), add({}, pool))};
        if (!made) continue;
        /* One sacrificed goes last, after every source that may count what is on the battlefield; then the filters, in the order that pays. */
        const all = [...taps.filter((t) => !t.c?.used), ...taps.filter((t) => t.c?.used), ...made.filters];
        const price = {life: 0, damage: 0, used: []};
        for (const t of all) if (t.c) { price.life += t.c.life; price.damage += t.c.damage; if (t.c.used) price.used.push(t.id); }
        if (price.life + (made.payment.life ?? 0) > life || price.life + price.damage + (made.payment.life ?? 0) > hurt) continue;
        /* The mana all spent the same way out of the same sources, for the same price, is one way: what color paid the generic is nothing. */
        const alike = JSON.stringify([all.map((t) => t.id).sort((a, b) => a - b), price, made.payment.life ?? 0, MANA_KEYS.map((k) => made.had[k] - (made.payment.mana[k] ?? 0))]);
        const key = `priced:${all.map((t) => `${t.id}=${t.via.abilityId}:${t.color}`).join(";")}|${paymentKey(made.payment)}`;
        if (met.has(alike)) continue;
        met.add(alike);
        plans.set(key, {taps: all.map(({id, color, via, payWith, c}) => ({id, color, via, ...(payWith !== undefined ? {payWith} : {}), ...(c?.used ? {used: true} : {})})), payment: made.payment, key, price});
        kept += 1;
      }
    }
  }
  /* The same sources for a higher price are no choice worth asking. */
  const total = (p) => p.price.life + p.price.damage + (p.payment.life ?? 0) + 100 * p.price.used.length, whose = (p) => p.taps.map((t) => t.id).sort((a, b) => a - b).join();
  const all = [...plans.values()];
  return all.filter((p) => !all.some((q) => q !== p && whose(q) === whose(p) && total(q) < total(p)))
    .map((p, i) => [p, i]).sort(([a, i], [b, j]) => total(a) - total(b) || i - j).map(([p]) => p);

  /* Each filter paid from the pool as it then is, in the order they are tapped, and the cost from what is left: which mana each takes,
     found so that all of it is paid -- or null. */
  function settled(chain, taps, lifePaid) {
    let open = {...floating}, may = {...pool};
    for (const t of taps) { may = add(may, t.mana); if (!t.limited) open = add(open, t.mana); }
    const walk = (i, free, all, done) => {
      if (i === chain.length) {
        const payment = canPay(all, cost, {life: lifePaid}) ? paymentOptions(all, cost, {life: lifePaid}, 12).find((p) => (p.life ?? 0) === lifePaid) : null;
        return payment ? {payment, filters: done, had: all} : null;
      }
      const {filter: {unit, c}, way} = chain[i];
      for (const paid of paymentOptions(free, c.cost, {life: 0}, 12)) {
        const left = add(all, paid.mana, -1);
        if (MANA_KEYS.some((k) => left[k] < 0)) continue;
        const found = walk(i + 1, c.limited ? add(free, paid.mana, -1) : add(add(free, paid.mana, -1), way.mana), add(left, way.mana),
          [...done, {id: unit.id, color: outputKey(way.mana), via: way.via, c, payWith: paymentKey(paid)}]);
        if (found) return found;
      }
      return null;
    };
    return walk(0, open, may, []);
  }
}
const splitVia = (split, abilityId, mana) => ({abilityId, split: {total: split.total, colors: split.colors, times: split.times}, mana});
