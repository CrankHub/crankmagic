# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-636 lane b1 (deck D10): one break per part of the new rule, exploit (CR 702.110; Fell Stinger), each caught by Fell
# Stinger's scenarios in tests/engine-cards.mjs -- the keyword's "you may sacrifice a creature" as it enters (this creature
# included), the sacrifice marked as this creature's exploit, and "when this creature exploits a creature" triggered by that
# mark alone.
SUITES = ['tests/engine-cards.mjs']
I = 'game/engine/cards/index.mjs'
K = 'game/engine/script/effects/asking.mjs'
Z = 'game/engine/script/effects/zones.mjs'
T = 'game/engine/rules/trigger.mjs'
V = 'game/engine/vocabulary.mjs'
BREAKS = [
    ('exploit: a keyword the engine accepts', V,
     'BEYOND_TIER0.push("exploit");',
     ''),
    ('exploits: a trigger event the engine declares', V,
     '  "exploits",\n',
     ''),
    ('exploit: "you may" -- it may be declined', I,
     'effects: [{effect: "sacrifice", count: 1, optional: true, exploit: true, selector: {what: "permanent", types: ["Creature"]}}]});',
     'effects: [{effect: "sacrifice", count: 1, exploit: true, selector: {what: "permanent", types: ["Creature"]}}]});'),
    ('exploit: a creature, this one included', I,
     'effects: [{effect: "sacrifice", count: 1, optional: true, exploit: true, selector: {what: "permanent", types: ["Creature"]}}]});',
     'effects: [{effect: "sacrifice", count: 1, optional: true, exploit: true, selector: {what: "permanent", types: ["Creature"], another: true}}]});'),
    ('exploit: the sacrifice is marked as this creature\'s', I,
     'effects: [{effect: "sacrifice", count: 1, optional: true, exploit: true, selector: {what: "permanent", types: ["Creature"]}}]});',
     'effects: [{effect: "sacrifice", count: 1, optional: true, selector: {what: "permanent", types: ["Creature"]}}]});'),
    ('exploit: the ability\'s source is who exploits', K,
     '...(params.exploit === true && context.source !== null && context.source !== undefined ? {exploit: context.source} : {})};',
     '{}};'),
    ('exploit: the sacrifice made says so', K,
     'const moved = sacrificeOne(state, id, events, awaiting.exploit !== undefined ? {exploitedBy: awaiting.exploit} : {});',
     'const moved = sacrificeOne(state, id, events);'),
    ('exploit: sacrificeOne keeps the mark', Z,
     'Object.assign(events[events.length - 1].data.fields, {...mark, sacrificed: true, sacrificer});',
     'Object.assign(events[events.length - 1].data.fields, {sacrificed: true, sacrificer});'),
    ('exploits: the trigger watches for the mark', I,
     'exploits: (t) => ((t.who ?? "self") === "self" ? {on: "GameEventCardChangeZone", exploits: true, who: "self"} : null),',
     'exploits: (t) => ((t.who ?? "self") === "self" ? {on: "GameEventCardChangeZone", sacrificed: true, who: "self"} : null),'),
    ('exploits: only an exploit\'s sacrifice, not any (Viscera Seer)', T,
     'if (condition.exploits) return fields.sacrificed === true && fields.exploitedBy !== undefined && fields.exploitedBy === sourceId;',
     'if (condition.exploits) return fields.sacrificed === true;'),
    ('exploits: only this creature\'s own exploit, not another Stinger\'s', T,
     'if (condition.exploits) return fields.sacrificed === true && fields.exploitedBy !== undefined && fields.exploitedBy === sourceId;',
     'if (condition.exploits) return fields.sacrificed === true && fields.exploitedBy !== undefined;'),
]
