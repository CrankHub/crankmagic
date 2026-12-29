# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-636 lane c12 (Tier C): one break per rule its cards needed, each caught by their scenarios in tests/engine-cards.mjs
# or by tests/engine-compile.mjs.
# Those Old Scientists: a line break inside reminder text breaks no paragraph (CR 113.2c, 207.2a; cards/compile.mjs linesOf).
# Shady Informant, Undercover Crocodelf: disguise's face-down cast (CR 702.168a) and turning a face-down permanent face up
# (CR 116.2b, 702.168d, 701.40b) tapped for from untapped sources, as a cast or an ability that taps for itself is.
# Mornsong Aria: "players can't draw cards" (cant-draw; CR 101.2, 121.1).
# Frozen in Ice: "can't become untapped" (cant-untap; CR 101.2, 701.26b), in an untap and as an untap cost (CR 118.3).
# Disturbing Conversion: a count of "its controller's" cards, the permanent a layer-7 amount is counted for (CR 613.4c).
# Reverberating Summons: "Discard your hand" as an activated ability's cost (CR 701.9a, 602.2b).
# The reminder-text break is caught by tests/engine-compile.mjs (every hand definition passes fidelity), not by the
# scenarios: Those Old Scientists' definition is what it was, only the check that reads it against the oracle changed.
SUITES = ['tests/engine-cards.mjs', 'tests/engine-compile.mjs']
COMPILE = 'game/engine/cards/compile.mjs'
A = 'game/engine/rules/actions.mjs'
S = 'game/engine/rules/statics.mjs'
R = 'game/engine/script/effects/resources.mjs'
F = 'game/engine/script/filter.mjs'
BREAKS = [
    ('reminder text: a line break inside it is no new paragraph', COMPILE,
     'String(text ?? "").replace(/\\([^()]*\\)/g, (m) => m.replace(/\\n/g, " ")).split("\\n");',
     'String(text ?? "").split("\\n");'),
    ('disguise: its face-down cast is tapped for', A,
     ' || w.graveyardToExile === true || w.disguise === true || w.tapped === true;',
     ' || w.graveyardToExile === true || w.tapped === true;'),
    ('disguise: tapped for {3}, not the mana cost', A,
     '    : action.disguise === true ? DISGUISE_WAY.mana : sneakWay(state, player, action)?.mana ?? null;',
     '    : sneakWay(state, player, action)?.mana ?? null;'),
    ('turn face up: offered from untapped sources', A,
     '      else if (faceUpTapPlans(state, player, base, 1).length) offers.push({...base, autoTap: true});\n',
     ''),
    ('turn face up: the sources tapped as it is taken', A,
     '    if (action.autoTap === true) {\n      const ways = faceUpTapPlans(',
     '    if (false) {\n      const ways = faceUpTapPlans('),
    ('cant-draw: no card drawn', S,
     '  if (count > 0 && playerRuleChanged(state, "cant-draw", player)) return true;\n',
     ''),
    ('cant-untap: it stays tapped', R,
     '  if (ruleChanged(state, "cant-untap", id)) return false;\n',
     ''),
    ('cant-untap: no untap cost paid with it', A,
     'state.objects[id].tapped && !ruleChanged(state, "cant-untap", id)\n',
     'state.objects[id].tapped\n'),
    ('its controller: the counted-for permanent\'s controller', F,
     '      if (selector.controller === "its controller") {',
     '      if (false) {'),
    ('discard your hand: every card in it, one offer', A,
     '      : toss?.all === true ? [{discard: cardsIn(state, "hand", player).filter((c) => c !== id)}]\n',
     ''),
]
