/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT A WIPE PAYS THE PLAYER IT IS AIMED AT (Linear ROB-704; docs/ai-players/GUIDANCE-2026-12-25.md, 4.6). A seat wiped a board that held a
 * death-trigger doubler, a death drain and a Treasure maker: the deaths cost each opponent 12 life, gained their owner 12 and made ten
 * Treasures, and the owner won two turns later. So before a wipe the deaths are counted, off public card facts: `deaths`, what a permanent
 * does when creatures die, and `deathsAgain`, that it has those happen once more (`deathFacts`, for room.mjs).
 *
 * Rob, December 26, 2026: a seat with no other way back may still wipe into such a board, but not when what it pays would kill the seat or
 * hand that player the game. For matches from `pilotRules` 7.
 */
export const WIPE_RULES = 7;

const DIES = (t) => t?.on === "GameEventCardChangeZone" && t.from === "Battlefield" && t.to === "Graveyard" && t.sacrificed !== true;
const number = (n) => (Number.isInteger(n) ? n : 1);
/** What a card does as creatures die: one entry a trigger, `whose` creatures, and for each death the life each opponent loses (`drain`), or one
    player (`aimed`), the life gained, Treasures and cards. */
export function deathFacts(card) {
  const all = card?.abilities ?? [], out = [];
  for (const a of all) {
    if (a.kind !== "triggered" || !DIES(a.trigger) || !["any", "another"].includes(a.trigger.who)) continue;
    const f = a.trigger.filter ?? {};
    if (f.types && !f.types.includes("Creature")) continue;
    const pays = {drain: 0, aimed: 0, gain: 0, treasure: 0, cards: 0};
    for (const e of a.effects ?? []) {
      if (e.effect === "loseLife" || e.effect === "dealDamage") {
        if (e.who === "opponent") pays.drain += number(e.amount);
        else if (typeof e.who === "object" || e.targets !== undefined) pays.aimed += number(e.amount);
      } else if (e.effect === "gainLife") pays.gain += number(e.amount);
      else if (e.effect === "draw") pays.cards += number(e.count);
      else if (e.effect === "createToken" && e.token?.predefined === "Treasure") pays.treasure += number(e.count);
    }
    if (Object.values(pays).some((n) => n > 0))
      out.push({whose: f.controller ?? "any", other: a.trigger.who === "another", ...(typeof f.token === "boolean" ? {token: f.token} : {}), ...(f.subtypes ? {subtypes: f.subtypes} : {}), ...pays});
  }
  const again = all.some((a) => a.kind === "static" && a.rule === "triggers-again" && a.cause?.event === "dies");
  return {...(out.length ? {deaths: out} : {}), ...(again ? {deathsAgain: true} : {})};
}

const isCreature = (c) => (c?.types ?? []).includes("Creature"), board = (view) => (view.players ?? []).flatMap((p) => p.zones?.Battlefield?.cards ?? []);
/** The creatures a wipe puts into a graveyard: none for one that exiles or returns them, and not what it cannot destroy. */
export const dyingTo = (view, use) => (use?.wipe === "move" ? []
  : board(view).filter((c) => isCreature(c) && !(["destroy", "damage"].includes(use?.wipe) && (c.keywords ?? []).some((k) => /^indestructible$/i.test(k)))));

/** What those deaths pay a player: life each opponent loses (`drain`), more at one of them (`aimed`), and the rest; `from`, the cards that pay. */
export function payoutTo(view, playerId, dying, facts) {
  const theirs = board(view).filter((c) => c.controller === playerId), times = 1 + theirs.filter((c) => facts(c.name)?.deathsAgain).length;
  const out = {drain: 0, aimed: 0, gain: 0, treasure: 0, cards: 0, from: []};
  for (const c of theirs) for (const d of facts(c.name)?.deaths ?? []) {
    const n = dying.filter((x) => !(d.other && x.cardId === c.cardId) && (d.whose === "any" || (d.whose === "you") === (x.controller === playerId))
      && (d.token === undefined || d.token === (x.token === true)) && (!d.subtypes || d.subtypes.some((s) => (x.subtypes ?? []).includes(s)))).length * times;
    if (!n) continue;
    for (const k of ["drain", "aimed", "gain", "treasure", "cards"]) out[k] += n * d[k];
    out.from.push(c.cardId);
  }
  if (out.from.length) for (const c of theirs) if (facts(c.name)?.deathsAgain) out.from.push(c.cardId);
  return out;
}

/* A player this low after it is as good as dead to the one it paid; what a Treasure, a card and a life are worth beside a board. */
export const NEARLY = 5, PAY = Object.freeze({treasure: 1.5, cards: 2, life: 0.35});
/**
 * What a wipe does for the one it pays most: null when it pays nobody; else `fatal`, it kills this seat or leaves that player the game, and
 * `net`, what it pays them less what it takes from them, in worth (`worth` prices a permanent).
 */
export function wipePays(view, seat, use, facts, worth) {
  const dying = dyingTo(view, use);
  let most = null;
  for (const p of view.players) {
    if (p.playerId === seat || p.health?.status !== "active") continue;
    const pays = payoutTo(view, p.playerId, dying, facts);
    if (!pays.from.length) continue;
    const foes = view.players.filter((x) => x.playerId !== p.playerId && x.health?.status === "active");
    const kills = pays.drain + pays.aimed >= view.players[seat].life, wins = foes.every((x) => x.life - pays.drain <= NEARLY);
    const paid = PAY.life * (pays.drain * foes.length + pays.aimed + pays.gain) + PAY.treasure * pays.treasure + PAY.cards * pays.cards;
    const net = paid - dying.filter((c) => c.controller === p.playerId).reduce((n, c) => n + worth(c), 0), fatal = kills || wins;
    if (!most || (fatal && !most.fatal) || (fatal === most.fatal && net > most.net)) most = {playerId: p.playerId, fatal, net, from: pays.from};
  }
  return most;
}
/* What each level asks of a hand (guidance, section 5): Normal a play by turn three, Hard that and its commander's colors but for one, which
   the draws before it can find. Easy keeps two to five lands, whatever they make. */
export const HAND = Object.freeze({normal: Object.freeze({by: 3}), hard: Object.freeze({by: 3, missing: 1})});
/** Whether a hand could cast one of its spells (costing up to `by`) off its own lands' colors: a land that fetches another is any color, as is
    a hybrid cost. `missing`: how many of the commander's colors (`commander`, its cards) its lands and cheap mana may lack. */
export function castsSomething(hand, facts, {by = Infinity, missing = Infinity, commander = []} = {}) {
  const cards = hand.map((c) => ({land: (c.types ?? []).includes("Land"), f: facts(c.name)})), lands = cards.filter((c) => c.land), spells = cards.filter((c) => !c.land);
  if (!spells.length || cards.some((c) => !c.f) || lands.some((l) => !(l.f.makes ?? []).some((m) => "WUBRG".includes(m)) && !(l.f.makes ?? []).length)) return true;
  const made = new Set(lands.flatMap((l) => l.f.makes ?? []));
  const leads = commander.map((c) => facts(c.name)).filter(Boolean), pays = (f) => f.hybrid || (f.colors ?? []).every((k) => made.has(k));
  if (![...spells.map((s) => s.f), ...leads].some((f) => (f.manaValue ?? 0) <= by && pays(f))) return false;
  const rocks = new Set([...made, ...spells.filter((s) => (s.f.manaValue ?? 0) <= 2 && pays(s.f)).flatMap((s) => s.f.makes ?? [])]);
  return leads.every((f) => f.hybrid || (f.colors ?? []).filter((k) => !rocks.has(k)).length <= missing);
}
