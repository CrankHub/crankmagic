# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Rules wave RW-4 (ROB-614): replacements, statics and layers -- a layer-7c amount counted for each creature (ROB-605, Coat of
Arms), a card put onto the battlefield with an additional counter (ROB-589, Neoform), a card name chosen (ROB-586) and
"opponents can't cause you to discard or sacrifice" (ROB-587, Tamiyo, Collector of Tales), a prevention shield dealt back by
its source's type (ROB-606, Comeuppance), a draw replaced by a choice asked of the drawing player (ROB-602, Underrealm Lich).
One break for each engine change -- each guard, each branch -- and the suite that catches it:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rw-4.py
"""
SUITES = [
    'tests/engine-rules-rw-4.mjs',
    'tests/engine-vocabulary.mjs',
]

FILTER = 'game/engine/script/filter.mjs'
ASKING = 'game/engine/script/effects/asking.mjs'
ZONES = 'game/engine/script/effects/zones.mjs'
INDEX = 'game/engine/script/effects/index.mjs'
PERMANENTS = 'game/engine/script/effects/permanents.mjs'
RESOLUTION = 'game/engine/script/resolution.mjs'
BIND = 'game/engine/script/bind.mjs'
CHOSEN = 'game/engine/script/chosen.mjs'
SCHEMA = 'game/engine/script/schema.mjs'
STATICS = 'game/engine/rules/statics.mjs'
REPLACEMENT = 'game/engine/rules/replacement.mjs'
TURN = 'game/engine/rules/turn.mjs'
VOCAB = 'game/engine/vocabulary.mjs'

BREAKS = [
    # ---- ROB-605: Coat of Arms ----
    ('605: counted against the creature affected', FILTER,
     '      if (it === undefined || it === null || it === id || !state.objects[it]) return false;\n',
     '      if (it === undefined || it === null || !state.objects[it]) return false;\n'),
    ('605: none counted for, none shares', FILTER,
     '      if (it === undefined || it === null || it === id || !state.objects[it]) return false;\n',
     '      if (it === id) return false;\n'),
    ('605: sharing a creature type', FILTER,
     '      if (!shareCreatureType(state, [id, it])) return false;\n', ''),
    ('605: the selector key known', FILTER, '  "sharesCreatureTypeWithIt",\n', ''),
    ('605: only true', FILTER,
     '  if (selector.sharesCreatureTypeWithIt !== undefined && selector.sharesCreatureTypeWithIt !== true)\n',
     '  if (false)\n'),
    # ---- ROB-589: Neoform ----
    ('589: a destination\'s counters passed', ASKING,
     '        ...(where.to === "battlefield" && where.withCounters ? {counters: where.withCounters} : {})});',
     '        });'),
    ('589: put on as it enters', ZONES,
     '  if (Object.keys(alsoWith).length) events.push(...enteredWith(state, moved, {counters: alsoWith}));\n', ''),
    # ---- ROB-586: a card name chosen ----
    ('586: a primitive', VOCAB, '    "chooseCardName",\n', ''),
    ('586: a decision', ASKING, '  /* Rules wave RW-4: a card name chosen (CR 201.3; ROB-586, Tamiyo, Collector of Tales). */\n  chooseCardName});',
     '  });'),
    ('586: nonland filters', ASKING, ' && !(selector.nonTypes ?? []).some((t) => types.includes(t));', ';'),
    ('586: no name, no question', ASKING, '    if (!cardNamesAllowed(params.selector).length) return false;\n', ''),
    ('586: a letter, then the names', ASKING, '      state.awaiting = {...awaiting, letter};\n      return {events: [], again: true};',
     '      return {events: [], chosenName: letter};'),
    # Re-anchored by ROB-635: "Another letter" became "Back", one step up, from a letter's first step to the letters.
    ('586: back to the letters', ASKING,
     "      state.awaiting = (awaiting.ranges ?? []).length ? {...awaiting, ranges, rangeLabels} : {...awaiting, letter: null, ranges: [], rangeLabels: []};\n",
     "      state.awaiting = (awaiting.ranges ?? []).length ? {...awaiting, ranges, rangeLabels} : {...awaiting, ranges: [], rangeLabels: []};\n"),
    ('586: the name kept for the effects after', RESOLUTION,
     '  if (!Array.isArray(outcome) && typeof outcome.chosenName === "string") state.resolving.context.chosenName = outcome.chosenName;\n', ''),
    ('586: "$chosenName" bound', BIND, '  const bound = namesChosenName(effect) ? withChosenName(colored, context.chosenName) : colored;',
     '  const bound = colored;'),
    ('586: the chosen name substituted', CHOSEN, ' : v === "$chosenName" ? choice : v);', ' : v);'),
    ('586: the selector card types only', SCHEMA, '  return Object.entries(selector).every(([key, list]) => ["types", "nonTypes"].includes(key)',
     '  return Object.entries(selector).every(([key, list]) => true'),
    ('586: each a card type', SCHEMA, ' && list.length > 0 && list.every((t) => NAME_TYPES.includes(t)));', ');'),
    ('586: the schema asks', SCHEMA, '  if (name === "chooseCardName" && effect.selector !== undefined && !chooseNameSelector(effect.selector))\n',
     '  if (false)\n'),
    # ---- ROB-587: opponents can't cause you to discard or sacrifice ----
    ('587: only an opponent\'s', STATICS, '  if (by === undefined || by === null || by === player || !state.players[player]) return false;\n',
     '  if (by === undefined || by === null || !state.players[player]) return false;\n'),
    ('587: nothing resolving', STATICS, '  if (by === undefined || by === null || by === player || !state.players[player]) return false;\n',
     '  if (by === player || !state.players[player]) return false;\n'),
    ('587: the ways it names', STATICS, '.some(({ability}) => [].concat(ability.how ?? ["discard", "sacrifice"]).includes(how));',
     '.some(() => how === "discard");'),
    ('587: a discard not made', ASKING, '      .filter((player) => !opponentCantCause(state, player, "discard"));', ';'),
    ('587: a sacrifice not chosen', ASKING, '  if (opponentCantCause(state, player, "sacrifice")) return [];\n', ''),
    ('587: a sacrifice not made', ZONES, '  if (opponentCantCause(state, object.controller, "sacrifice")) return null;\n', ''),
    ('587: no unless payment', ASKING,
     '  if ((awaiting.sacrifice || awaiting.discard) && (!awaiting.sacrifice || opponentCantCause(state, player, "sacrifice"))\n',
     '  if (false && (!awaiting.sacrifice || opponentCantCause(state, player, "sacrifice"))\n'),
    ('587: a static rule', STATICS, '  "opponents-cant-cause": "script/effects/asking.mjs",\n', ''),
    # ---- ROB-606: Comeuppance ----
    ('606: sources you control not prevented', REPLACEMENT,
     '    if (effect.fromOthers === true && damageSourceController(state, proposal.sourceId) === effect.sourceController) return false;\n', ''),
    ('606: your planeswalkers shielded', REPLACEMENT,
     '    if (Array.isArray(effect.players) && effect.planeswalkers === true && shieldedPlaneswalker(state, proposal.toCard, effect.players)) return true;\n', ''),
    ('606: only your planeswalkers', REPLACEMENT,
     ' && players.includes(controllerOf(state, id));', ';'),
    ('606: only planeswalkers', REPLACEMENT,
     '  return characteristicsOf(state, id).types.includes("Planeswalker") && ', '  return '),
    ('606: a permanent\'s controller as it is', REPLACEMENT,
     '  return source.zone === "battlefield" ? controllerOf(state, id) : source.controller ?? source.owner ?? null;',
     '  return null;'),
    ('606: planeswalkers kept', PERMANENTS,
     '    ...(params.rule === "prevent-damage" && params.planeswalkers === true ? {planeswalkers: true} : {}),\n', ''),
    ('606: fromOthers kept', PERMANENTS,
     '    ...(params.rule === "prevent-damage" && params.fromOthers === true ? {fromOthers: true} : {}),\n', ''),
    ('606: what follows only if', INDEX,
     '      if (effect.if !== undefined && !conditionHolds(state, effect.if, context)) continue;\n', ''),
    # ---- ROB-602: Underrealm Lich ----
    ('602: a static rule', STATICS, '  "draw-replaced": "script/effects/zones.mjs",\n', ''),
    ('602: whose draws', STATICS,
     '      if (compileSelector({what: "player", ...ability.affects})(state, player, {controller: holder.controller, source: holderId}))\n        found.push({key: `${holderId}:${ability.id}`, source: holderId',
     '      found.push({key: `${holderId}:${ability.id}`, source: holderId'),
    ('602: no static, no way', ZONES, '  if (!statics.length) return [];\n', ''),
    ('602: a dredge among the ways', ZONES, '    ...dredgers(state, player).map((d) => ({kind: "dredge", id: d.id, amount: d.amount}))];', '];'),
    ('602: one that must apply asks at once', ZONES,
     '  if (ways.length === 1 && ways[0].kind === "instead" && !ways[0].optional) return replacedDrawInstead(state, player, ways[0], events);\n', ''),
    ('602: a may leaves the draw', ZONES,
     '      options: [...(plain ? [{index: 0, label: "Draw a card"}] : []),', '      options: [...([]),'),
    ('602: a must takes the draw away', ZONES,
     ' || index < (plain ? 0 : 1) || index > awaiting.ways.length) throw new Error("Invalid selection");',
     ' || index < 0 || index > awaiting.ways.length) throw new Error("Invalid selection");'),
    ('602: the draw declined', ZONES,
     '    if (index === 0) { events.push(...draw(state, {who: [awaiting.player], count: 1}, {controller: awaiting.player})); return null; }\n',
     '    if (index === 0) return null;\n'),
    ('602: a dredge chosen', ZONES,
     '      if (!dredgeInstead(state, awaiting.player, way.id, events)) throw new Error("That card can no longer dredge: choose another way");\n', ''),
    ('602: as many as it says', ZONES, '  if (picked.length !== put || ', '  if ('),
    ('602: one into the hand', ZONES, '  for (const id of toHand) if (there(id)) moveOne(state, id, "hand", events, {owner: awaiting.player});\n', ''),
    ('602: the rest where it says', ZONES,
     '  for (const id of awaiting.cards.filter((id) => !toHand.includes(id))) if (there(id)) moveOne(state, id, rest, events, {owner: awaiting.player});\n', ''),
    ('602: an effect\'s draw replaced', RESOLUTION,
     '    else if (effect?.effect === "draw" && singleDraws(state, effect, resolving.context).some((player) => drawReplacedWays(state, player).length))\n',
     '    else if (false)\n'),
    ('602: replaced one draw at a time', RESOLUTION,
     '      resolving.queue.splice(0, 1, ...singleDraws(state, effect, resolving.context).map((player) => ({effect: "replacedDraw", player})));\n',
     '      resolving.queue.splice(0, 1, {effect: "replacedDraw", player: singleDraws(state, effect, resolving.context)[0]});\n'),
    ('602: a decision', ASKING, '  replacedDraw,\n  /* Rules wave RW-4: a card name', '  /* Rules wave RW-4: a card name'),
    ('602: the effect asks again', ASKING,
     '    state.awaiting = {kind: "effect-choice", effect: "replacedDraw", ...next};\n    return {events, again: true};',
     '    return events;'),
    ('602: the draw step asks', TURN, '  if (stepDrawReplaced(state, player, events)) return null;\n', ''),
    ('602: the draw step, the way chosen first', TURN,
     '    if (drawReplacedWays(state, state.activePlayer).length) draw(state, state.activePlayer, events);\n    else\n', ''),
    ('602: the draw step answered', TURN, '    state.awaiting = next ? {kind: "replaced-draw", ...next} : null;\n', '    state.awaiting = null;\n'),
    ('602: priority after', TURN, '    if (!next) grantStepPriority(state, events);\n', ''),
    ('602: never canceled', TURN, '  "replaced-draw": "Your draw is replaced, and that can\'t be canceled: choose how.",\n', ''),
]
