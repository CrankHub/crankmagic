# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# Run with: GEOMETRY_REQUIRED=1 python -u game/tools/batch/breaks.py tools/all-remaining-breaks.py
# All remaining (stacked triggers' targets), All mine and All theirs (proliferate), ROB-702: each piece undone is caught.
SUITES = ['tests/engine-all-remaining-targets.mjs', 'tests/board-all-remaining.mjs']
TRIGGER, TURN, BOARD, CSS = 'game/engine/rules/trigger.mjs', 'game/engine/rules/turn.mjs', 'crankmagic-board.js', 'crankmagic-stage.css'
BREAKS = [
    ('the other triggers are not aimed', TRIGGER, 'const alike = all ? stillToAim(state, entry) : [];', 'const alike = [];'),
    ('a target that cannot take them all is not refused', TRIGGER, 'if (all && option.allRemaining !== true)', 'if (false)'),
    ('the count leaves this trigger out', TRIGGER, '{remaining: others.length + 1}', '{remaining: others.length}'),
    ('triggers already aimed are aimed again', TRIGGER, 'e !== entry && e.stage === "targeting" && askedAlike(e, entry)', 'e !== entry && e.stage !== "dividing" && askedAlike(e, entry)'),
    ('the room never hands the engine the answer\'s "all"', TURN, 'resolveTriggerTargets(state, awaiting, indices, rng, extra)', 'resolveTriggerTargets(state, awaiting, indices, rng)'),
    ('the button is not at the right end of its row', CSS, '.cm-flow-all{position:absolute;right:8px;', '.cm-flow-all{position:absolute;right:60px;'),
    ('Confirm sends without asking', BOARD, 'if(allChosen(view.decision,CrankChoiceFlow.step(choiceFlow))){allAsk=true;', 'if(false){allAsk=true;'),
    ('Cancel on the are-you-sure sends anyway', BOARD, 'allAt=null;allAsk=false;flowAim=null;choiceFlow=null;draw();', 'allAsk=false;send({...CrankChoiceFlow.answer(choiceFlow,flowContext()),allRemaining:true});'),
    ('the answer does not say all remaining', BOARD, 'send({...answer,allRemaining:true});', 'send(answer);'),
    ('All mine picks everyone\'s permanents', BOARD, "d.options.filter((o) => o.cardId !== undefined && isYou(ownerOf(o)))", "d.options.filter((o) => o.cardId !== undefined)"),
    ('All mine picks your poison too', BOARD, "d.options.filter((o) => o.cardId !== undefined && isYou(ownerOf(o)))", "d.options.filter((o) => isYou(ownerOf(o)))"),
    ('your section is not first', BOARD, '(isYou(b) - isYou(a))', '(isYou(a) - isYou(b))'),
    ('no All theirs in an opponent\'s section', BOARD, '${isYou(id) ? allMine : allTheirs(id)}', '${isYou(id) ? allMine : ""}'),
    ('All theirs picks everyone\'s permanents', BOARD, 'o.cardId !== undefined && !isYou(id) && String(ownerOf(o)) === String(id)', 'o.cardId !== undefined'),
    ('All theirs picks their poison too', BOARD, 'o.cardId !== undefined && !isYou(id) && String(ownerOf(o)) === String(id)', '!isYou(id) && String(ownerOf(o)) === String(id)'),
    ('All theirs ignores whose section it is', BOARD, 'const theirs = theirsToPick(d, el?.dataset?.owner);', 'const theirs = d.options.filter((o) => o.cardId !== undefined && !isYou(ownerOf(o))).map((o) => o.index);'),
    ('All theirs pressed again does not take back', BOARD, 'picked = theirs.every((i) => picked.includes(i)) ? picked.filter((i) => !theirs.includes(i)) : ', 'picked = '),
    ('All theirs never shows pressed', BOARD, 'aria-pressed="${all}"', 'aria-pressed="false"'),
]
