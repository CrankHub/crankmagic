# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The card load of 2026-11-28, rules path R2 (Linear ROB-560): split cards (CR 709), Expansion // Explosion.

One break for each engine change, each caught by the path's suite, which also runs the card's scenarios."""

SUITES = ['tests/engine-split-cards.mjs']

INDEX = 'game/engine/cards/index.mjs'
COMPILE = 'game/engine/cards/compile.mjs'
SCHEMA = 'game/engine/script/schema.mjs'
STATE = 'game/engine/state/index.mjs'
ACTIONS = 'game/engine/rules/actions.mjs'
ASKING = 'game/engine/script/effects/asking.mjs'
DECISION = 'game/room/decision-path.mjs'
CENSUS = 'game/tools/interaction-census.mjs'

BREAKS = [
    # cards/index.mjs: the whole of a split card is an instant with no spell of its own, and that is no problem.
    ('split whole without a spell', INDEX,
     'if (!spell && script.split === undefined && types.some(',
     'if (!spell && types.some('),
    # Its halves are its two names, in order.
    ('split names', INDEX,
     'problems.push("a split card is named \\"Left // Right\\", its halves the two names");',
     'void 0;'),
    # A half's own problems refuse the card.
    ('split half problems', INDEX,
     '    halves.forEach((half, i) => { for (const problem of half.problems) problems.push(`${["left", "right"][i]} half: ${problem}`); });\n',
     ''),
    # A half is an instant or a sorcery whose spell is all it has.
    ('split half instant or sorcery', INDEX,
     '      problems.push("a split card\'s half is an instant or a sorcery whose spell is all it has; any other half is not built");',
     '      void 0;'),
    # The whole has no spell of its own.
    ('split whole has no spell', INDEX,
     '    if (spell || abilities.length) problems.push("a split card\'s whole has no spell or ability of its own: each is a half\'s");\n',
     ''),
    # The whole's mana cost is the halves' added together (CR 709.4).
    ('split combined cost', INDEX,
     '      definition.manaCost = `${left.manaCost ?? ""}${right.manaCost ?? ""}`;\n',
     ''),
    # The halves and the whole go with the card.
    ('split kept on the definition', INDEX,
     '      definition.split = {whole: faceOfDefinition(definition, identity.name), left, right};\n',
     ''),

    # compile.mjs: each half held to its own text.
    ('split fidelity', COMPILE,
     '  if (script.split !== undefined) return [script.split.left, script.split.right].map(faceFidelity)',
     '  if (false) return [script.split.left, script.split.right].map(faceFidelity)'),
    # The smoke game casts the left half, by its name.
    ('split smoke cast as a half', COMPILE,
     '  if (script.split !== undefined) return smokeScenario({...script, identity:',
     '  if (false) return smokeScenario({...script, identity:'),

    # The whole's printed facts off the oracle data: both halves' types (CR 709.4).
    ('split identity types', COMPILE,
     '  const halves = card.layout === "split" ?',
     '  const halves = false ?'),

    # script/schema.mjs: a half is an identity and a list of abilities.
    ('split schema half shape', SCHEMA,
     'if (!half || typeof half !== "object" || !Array.isArray(half.abilities)) { errors.push({path: `split.${side}`, message: "A split card\'s half is an identity and a list of abilities"}); continue; }',
     'if (!half) continue;'),
    # Its identity checked, under the half's path.
    ('split schema half identity path', SCHEMA,
     '      for (const e of errors.slice(before)) e.path = `split.${side}.${e.path}`;\n',
     ''),
    # One layout per card.
    ('split schema one layout', SCHEMA,
     '    if (script.back !== undefined || script.adventure !== undefined || script.prepare !== undefined)\n      errors.push({path: "split"',
     '    if (false)\n      errors.push({path: "split"'),

    # state/index.mjs: a split card exiled face down keeps its halves (CR 406.3a).
    ('split card key', STATE,
     'const CARD_KEYS = ["split", "card",',
     'const CARD_KEYS = ["card",'),
    # Shown as a half, then as its whole again: absent what the side lacks.
    ('split shown, present only', STATE,
     '  for (const [key, value] of Object.entries(splitSide(object.split, half))) {\n    if (value === undefined || (PRESENT_ONLY.includes(key) && Array.isArray(value) && !value.length)) delete object[key];',
     '  for (const [key, value] of Object.entries(splitSide(object.split, half))) {\n    if (value === undefined) delete object[key];'),
    ('split shown, half mark dropped', STATE,
     '  if (SPLIT_HALVES.includes(half)) object.half = half; else delete object.half;',
     '  object.half = half;'),
    # An object arrives with the half it was cast as on the stack (CR 709.3b), and its whole elsewhere (709.4).
    ('split arrives as its side', STATE,
     '  if (object.split) object = {...object, ...splitSide(object.split, half), split: object.split};\n',
     ''),
    ('split arrives as the half cast', STATE,
     '  const half = object.split && SPLIT_HALVES.includes(object.half) ? object.half : null;',
     '  const half = null;'),
    ('split kept on the object', STATE,
     '    ...(object.split ? {split: structuredClone(object.split)} : {}),\n',
     ''),
    ('split half onto the stack', STATE,
     '{split: from.split, half: from.half}',
     '{split: from.split}'),

    # rules/actions.mjs: the cast is weighed, and made, as the half offered.
    ('split cast as its half', ACTIONS,
     '  : action?.kind === "cast" && SPLIT_HALVES.includes(action?.half) ? withHalf(state, action.objectId, action.half, fn)\n',
     ''),
    ('split shown once', ACTIONS,
     '  if (!object?.split || object.half !== undefined) return fn();',
     '  if (!object?.split) return fn();'),
    ('split put back after a look', ACTIONS,
     '  finally { if (state.objects[id]?.half !== undefined && state.objects[id].zone !== "stack") showHalf(state, id, null); }',
     '  finally { }'),
    ('split whole never cast', ACTIONS,
     '  if (object.split && object.half === undefined) return actions;\n',
     ''),
    ('split half on the offer', ACTIONS,
     '        ...(half ? {half} : {}),\n',
     ''),
    ('split halves offered', ACTIONS,
     '    if (!state.objects[id]?.split) return [];\n    const from = state.objects[id].zone;',
     '    if (true) return [];\n    const from = state.objects[id].zone;'),
    ('split halves offered from a permission', ACTIONS,
     ': playPermission(state, player, id, "spell") !== null ? permissionWays(state, player, id, "spell") : [])\n      .flatMap((via) => castOffers(state, player, {id, from, via, half}, tappable))));',
     ': [])\n      .flatMap((via) => castOffers(state, player, {id, from, via, half}, tappable))));'),
    ('split halves cast by an effect', ACTIONS,
     '  if (object?.split && object.half === undefined) return SPLIT_HALVES.flatMap(',
     '  if (false) return SPLIT_HALVES.flatMap('),
    ('split halves something to do', ACTIONS,
     '    || (Boolean(state.objects[id]?.split) && state.objects[id].half === undefined && SPLIT_HALVES.some((half) => withHalf(state, id, half, () => castableNow(id))))));',
     '));'),
    ('split half another action', ACTIONS,
     '  && (a.half ?? null) === (b.half ?? null)\n',
     ''),
    ('split why not, each half', ACTIONS,
     '    if (object.split && object.half === undefined)\n      return SPLIT_HALVES.map(',
     '    if (false)\n      return SPLIT_HALVES.map('),

    # script/effects/asking.mjs: a mana value limit weighs the half cast (CR 709.3a).
    ('split half considered', ASKING,
     '      || (Boolean(state.objects[id].split) && ["left", "right"].some((half) => valueOf(id, false, half) <= most)) ? castChoicesNow',
     ' ? castChoicesNow'),
    ('split half value', ASKING,
     '.filter((action) => valueOf(id, action.adventure === true, action.half ?? null) <= most)',
     '.filter((action) => valueOf(id, action.adventure === true) <= most)'),
    ('split half cost paid', ASKING,
     '          const cost = manaCostOf(state, id, action.adventure === true, action.half ?? null);',
     '          const cost = manaCostOf(state, id, action.adventure === true);'),
    ('split half owed', ASKING,
     '        const pay = owed(id, action.adventure === true, action.half ?? null);',
     '        const pay = owed(id, action.adventure === true);'),
    ('split half cost read', ASKING,
     '  : half ? state.objects[id].split?.[half]?.manaCost : state.objects[id].manaCost) ?? "";',
     '  : state.objects[id].manaCost) ?? "";'),

    # game/room/decision-path.mjs: the half chosen is a fact of the decision.
    ('split decision fact', DECISION,
     "for(const field of ['adventure','face','half','disguise',",
     "for(const field of ['adventure','face','disguise',"),

    # The census reads each half, and probes each half's cast.
    ('split census reads halves', CENSUS,
     '  if (def.split) return [def.split.left, def.split.right].flatMap((half) => extractionFindings(half, tally));\n',
     ''),
    ('split census probes halves', CENSUS,
     '  if (def.split) for (const half of [def.split.left, def.split.right]) out.push(',
     '  if (false) for (const half of [def.split.left, def.split.right]) out.push('),
]
