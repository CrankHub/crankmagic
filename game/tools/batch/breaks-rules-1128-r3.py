# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The card load of 2026-11-28, rules path R3: one break for each engine change.

- Exert as it attacks (ROB-559; Glorybringer, Combat Celebrant; CR 701.43a-d): rules/statics.mjs names the static
  `exert-as-attacks`; rules/combat.mjs asks the attacking player which attackers to exert, keeps the answer through the attack
  tax's question, marks each exerted one with the land's term, counts it for "if it hasn't been exerted this turn" and says
  it; rules/turn.mjs asks and answers the question; cards/index.mjs, vocabulary.mjs and rules/trigger.mjs give "when you do".
- Becomes unattached (ROB-566; Grafted Exoskeleton; CR 701.3d, 603.10a): attach (script/effects/permanents.mjs), the unattach
  cost (rules/actions.mjs) and the state-based unattach (rules/sba.mjs) say what it was attached to; rules/trigger.mjs reads
  them, and the Equipment's own departure looking back; cards/index.mjs and vocabulary.mjs name the trigger;
  script/effects/zones.mjs keeps "sacrifice that permanent" to one its controller controls (CR 701.21a).

Run from the repository root, with nothing else editing the worktree:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rules-1128-r3.py
"""
SUITES = ['tests/engine-load-1128-r3.mjs']
CO = 'game/engine/rules/combat.mjs'
TU = 'game/engine/rules/turn.mjs'
ST = 'game/engine/rules/statics.mjs'
TR = 'game/engine/rules/trigger.mjs'
IX = 'game/engine/cards/index.mjs'
VO = 'game/engine/vocabulary.mjs'
AC = 'game/engine/rules/actions.mjs'
SB = 'game/engine/rules/sba.mjs'
PE = 'game/engine/script/effects/permanents.mjs'
ZO = 'game/engine/script/effects/zones.mjs'
BREAKS = [
    # Exert as it attacks: the static and the question
    ('exert-as-attacks is no rule a static may name', ST,
     '  "exert-as-attacks": "rules/combat.mjs",\n', ''),
    ('nobody is asked to exert', CO,
     '    if (picked.some((o) => o.exert === undefined && mayExert(state, o.cardId))) {',
     '    if (false) {'),
    ('any creature may be exerted', CO,
     '  return abilitiesOf(state, id).some((a) => a.kind === "static" && a.rule === "exert-as-attacks"',
     '  return true || abilitiesOf(state, id).some((a) => a.kind === "static" && a.rule === "exert-as-attacks"'),
    ('a Celebrant exerted this turn may be exerted again', CO,
     '    && !(a.notExertedThisTurn === true && usesThisTurn(state, id, "exerted") > 0));',
     '    && true);'),
    ('an exert is not counted for the turn', CO,
     '    recordUse(state, o.cardId, "exerted");\n', ''),
    ('a planeswalker attacked is forgotten by the exert question', CO,
     'const attackRecord = ({cardId, defenderId, planeswalkerId, battleId}) => ({cardId, defenderId, ...(planeswalkerId !== undefined ? {planeswalkerId} : {}),',
     'const attackRecord = ({cardId, defenderId, planeswalkerId, battleId}) => ({cardId, defenderId, ...({}),'),
    ('a battle attacked is forgotten by the exert question', CO,
     '  ...(battleId !== undefined ? {battleId} : {})});', '  ...({})});'),
    ('a malformed exert answer taken', CO,
     '    if (indices.some((i) => !choice.options[i]) || new Set(indices).size !== indices.length) throw new Error("Invalid selection");\n', ''),
    ('every attacker is exerted whatever the answer', CO,
     '    const picked = awaiting.picked.map((o) => ({...o, exert: chosen.has(o.cardId)}));',
     '    const picked = awaiting.picked.map((o) => ({...o, exert: true}));'),
    ('the attack tax forgets the exert', CO,
     '          ...(exert === true ? {exert: true} : {})}))};', '          }))};'),
    ('an exerted creature untaps as usual', CO,
     '    state.objects[o.cardId].exerted = player;\n', ''),
    ('an exert is not said', CO,
     '    events.push(event("GameEventCardExerted", state, {card: cardRef(state, o.cardId), player: {playerId: player}}));\n', ''),
    ('the exert question is not asked', TU,
     '  if (awaiting.kind === "exert-attackers") return attackers.exertChoice(state, awaiting);\n', ''),
    ('the exert answer is not taken', TU,
     '    const events = attackers.exert(state, awaiting, indices);', '    const events = [];'),
    # Exert: "when you do"
    ('"exerted" is no trigger a card may name', IX,
     '  exerted: (t) => ((t.who ?? "self") === "self" ? {on: "GameEventCardExerted", who: "self"} : null),', '  exerted: () => null,'),
    ('"exerted" is no trigger event', VO, '  "exerted",\n', ''),
    ('one creature\'s exert triggers another\'s "when you do"', TR,
     '  if (condition.on === "GameEventCardExerted") return fields.card?.cardId === sourceId ?',
     '  if (condition.on === "GameEventCardExerted") return true ?'),
    # Becomes unattached
    ('"becomes unattached" is no trigger a card may name', IX,
     '  "becomes unattached": (t) => ((t.who ?? "self") === "self" ? {on: "GameEventCardAttachment", unattached: true, who: "self"} : null),',
     '  "becomes unattached": () => null,'),
    ('"becomes unattached" is no trigger event', VO, '  "becomes unattached",\n', ''),
    ('another Equipment moving triggers this one', TR,
     '    return fields.card?.cardId === sourceId && fields.from?.cardId !== undefined ? [{card: fields.from.cardId}] : [];',
     '    return fields.from?.cardId !== undefined ? [{card: fields.from.cardId}] : [];'),
    ('attaching to nothing before is becoming unattached', TR,
     '    return fields.card?.cardId === sourceId && fields.from?.cardId !== undefined ? [{card: fields.from.cardId}] : [];',
     '    return fields.card?.cardId === sourceId ? [{card: fields.from?.cardId}] : [];'),
    ('the Equipment leaving is not becoming unattached', TR,
     '        const unattachedByLeaving = ability.trigger.unattached === true && event.data.fields.leftBehind?.cardId === gone.cardId',
     '        const unattachedByLeaving = false && event.data.fields.leftBehind?.cardId === gone.cardId'),
    ('the Equipment leaving with others becomes unattached once for each', TR,
     ' && event.data.fields.leftBehind?.cardId === gone.cardId\n', '\n'),
    ('the Equipment leaving attached to nothing becomes unattached', TR,
     '          && gone.attachedTo !== null && gone.attachedTo !== undefined;', '          ;'),
    ('the Equipment leaving: about nothing it was attached to', TR,
     '        const about = unattachedByLeaving ? {card: gone.attachedTo}', '        const about = unattachedByLeaving ? {}'),
    ('equipped elsewhere: what it was attached to not said', PE,
     ', ...(before ? {from: cardRef(state, before.id)} : {})}));', '}));'),
    ('the unattach cost: what it was attached to not said', AC,
     '        if (host) events[events.length - 1].data.fields.from = cardRef(state, host.id);\n', ''),
    ('the state-based unattach not said', SB,
     '      events.push(event("GameEventCardAttachment", state, {card: cardRef(state, id), attachedTo: null, from: host ? cardRef(state, object.attachedTo) : {cardId: object.attachedTo}}));\n', ''),
    ('a permanent another player controls is sacrificed for you', ZO,
     '    if (params.sacrifice === true && params.by === "you" && state.objects[id]?.zone === "battlefield" && controllerOf(state, id) !== context.controller) continue;\n', ''),
]
