# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The card load of 2026-11-28, Wave 2, path W2-S03: one break for each engine change, each caught by the path's suite."""

SUITES = ['tests/engine-card-load-1128-w2-s03.mjs']

ACTIONS = 'game/engine/rules/actions.mjs'
TRIGGER = 'game/engine/rules/trigger.mjs'
BIND = 'game/engine/script/bind.mjs'
SCENARIO = 'game/engine/cards/scenario.mjs'
LAYERS = 'game/engine/rules/layers.mjs'
INDEX = 'game/engine/cards/index.mjs'
ASKING = 'game/engine/script/effects/asking.mjs'
CONDITION = 'game/engine/script/condition.mjs'
FILTER = 'game/engine/script/filter.mjs'
PERMANENTS = 'game/engine/script/effects/permanents.mjs'

BREAKS = [
    # Multani: "return two lands" -- each set of `count` of them its own offer, not one land each.
    ('returnToHand sets', ACTIONS,
     ': back ? discardSets(sacrificeChoices(state, player, id, back.selector), back.count ?? 1).map((r) => ({returnToHand: r}))',
     ': back ? sacrificeChoices(state, player, id, back.selector).map((r) => ({returnToHand: r}))'),
    # The offer names every land of its set.
    ('returnToHand cost names', ACTIONS,
     '          : Array.isArray(costChoice.returnToHand) ? costChoice.returnToHand.map((c) => state.objects[c].card)\n',
     ''),
    # Each land of the set is returned as the cost is paid.
    ('returnToHand pays each', ACTIONS,
     'for (const back of [].concat(action.costChoice.returnToHand)) moveOne(state, back, "hand", events);',
     'moveOne(state, [].concat(action.costChoice.returnToHand)[0], "hand", events);'),
    # A count that is no whole number of one or more is refused.
    ('returnToHand count checked', ACTIONS,
     '    && (atom.count === undefined || (Number.isInteger(atom.count) && atom.count >= 1)))',
     ')'),
    # A scenario names the lands it returns.
    ('scenario returnToHand key', SCENARIO,
     'for (const key of ["sacrifice", "discard", "untap", "blight", "returnToHand"]) if',
     'for (const key of ["sacrifice", "discard", "untap", "blight"]) if'),
    # Dack Fayden's emblem: the permanents the cast spell targets, kept on what the trigger is about.
    ('spell cast aimed', TRIGGER,
     '...(condition.targets ? {aimed: aimedObjects()} : {})}];',
     '}];'),
    # "Those targets" names them.
    ('those targets bound', BIND,
     '  if (value === "those targets") return (context.about?.aimed ?? []).slice();\n',
     ''),
    # Nicol Bolas, Dragon-God: the static gathered as a grant of other planeswalkers' loyalty abilities.
    ('bolas grant gathered', LAYERS,
     "        : ability.apply?.loyaltyAbilitiesOf !== undefined ? loyaltyGrant(state, id, ability)\n",
     ''),
    # A permanent's abilities are derived while such a static is in play.
    ('bolas abilities change', LAYERS,
     'apply.graveyardAbilities || apply.loyaltyAbilitiesOf\n',
     'apply.graveyardAbilities\n'),
    # Other planeswalkers only, not Bolas's own again.
    ('bolas others only', LAYERS,
     'state.zones.battlefield.filter((id) => id !== holderId && (state.objects[id]?.types ?? []).includes("Planeswalker"))',
     'state.zones.battlefield.filter((id) => (state.objects[id]?.types ?? []).includes("Planeswalker"))'),
    # Loyalty abilities only.
    ('bolas loyalty only', LAYERS,
     '.filter((a) => a.kind === "activated" && a.loyalty !== undefined)',
     '.filter((a) => a.kind === "activated")'),
    # Each named by its planeswalker: two alike are two.
    ('bolas named per walker', LAYERS,
     '.map((a) => ({...a, id: `${id}:${a.id}`})))}};\n}\n\n/* "AS LONG AS A CARD EXILED',
     '.map((a) => ({...a})))}};\n}\n\n/* "AS LONG AS A CARD EXILED'),
    # The compiler holds it to layer 6, and to its source.
    ('bolas compile layer', INDEX,
     "    if (ability.kind === \"static\" && ability.apply?.loyaltyAbilitiesOf !== undefined) {\n      if (ability.layer !== 6) problems.push(`${ability.text}: abilities are given in layer 6 (CR 613.1f)`);\n",
     "    if (ability.kind === \"static\" && ability.apply?.loyaltyAbilitiesOf !== undefined) {\n"),
    ('bolas compile self', INDEX,
     'if (ability.apply.loyaltyAbilitiesOf !== true || ability.affects?.self !== true)',
     'if (ability.apply.loyaltyAbilitiesOf !== true)'),
    # His +1: a hand and the battlefield, no search -- a card must be chosen, and with none nobody is asked.
    ('choice of hand and battlefield', ASKING,
     'const faceUp = ownZones || among',
     'const faceUp = among'),
    # A permanent among them is said to be on the battlefield.
    ('on the battlefield label', ASKING,
     '        if (awaiting.zones && object?.zone === "battlefield") return {...option, label: `${option.label}, on the battlefield`};\n',
     ''),
    # His -8: "that player" in what a condition looks for is the opponent the repetition is about.
    ('present that player', CONDITION,
     '{controller, source, ...(about ? {about} : {})})) continue;',
     '{controller, source})) continue;'),
    # Halvar, God of Battle: the layers read "equipped" and "enchanted" ...
    ('layer equipped', LAYERS,
     '  if (rule.equipped === true && !attachedOfSubtype(state, current.id, "Equipment")) return false;\n', ''),
    ('layer enchanted', LAYERS,
     '  if (rule.enchanted === true && !attachedOfSubtype(state, current.id, "Aura")) return false;\n', ''),
    # ... and so does the selector grammar.
    ('selector enchanted', FILTER,
     '    if (selector.enchanted === true && !(object.attachments ?? []).some((other) => state.objects[other] && subtypesOf(state, other).includes("Aura"))) return false;\n', ''),
    ('selector enchanted checked', FILTER,
     '  if (selector.enchanted !== undefined && selector.enchanted !== true) throw new Error', '  if (false) throw new Error'),
    ('selector attachedTo a selector', FILTER,
     '        || !compileSelector({...selector.attachedTo, what: "permanent"})(state, host, context)) return false;',
     '        || false) return false;'),
    ('selector attachedTo checked', FILTER,
     '    if (!selector.attachedTo || typeof selector.attachedTo !== "object" || Array.isArray(selector.attachedTo))\n',
     '    if (false)\n'),
    ('selector attachedTo compiled', FILTER,
     '    compileSelector({...selector.attachedTo, what: "permanent"});\n  }', '  }'),
    # An Aura is never attached to what it can't enchant (CR 701.3b).
    ('aura attach legality', PERMANENTS,
     '  if (source.enchant && params.enchants !== true && !(', '  if (false && !('),
]
