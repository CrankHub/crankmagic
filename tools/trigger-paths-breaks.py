# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# Run with: GEOMETRY_REQUIRED=1 python -u game/tools/batch/breaks.py tools/trigger-paths-breaks.py
# Send all to one or Choose each, asked first; recipients under each player's name with a caret (ROB-711): each piece undone is caught.
SUITES = ['tests/engine-one-recipient.mjs', 'tests/board-trigger-paths.mjs']
TRIGGER, BOARD, CSS = 'game/engine/rules/trigger.mjs', 'crankmagic-board.js', 'crankmagic-stage.css'
BREAKS = [
    ('one answer aims only the first copy', TRIGGER, 'const alike = all ? stillToAim(state, entry) : [];', 'const alike = [];'),
    ('a copy does not check its own target as it resolves', 'game/engine/rules/stack.mjs', '  if (fizzles) return finishTop(state, entry, events, entry.mutating !== true);', '  if (fizzles && entry.kind !== "trigger") return finishTop(state, entry, events, entry.mutating !== true);'),
    ('the two ways are never asked', BOARD, "if(batch && !way && step.status==='choose' && !choiceFlow.selections.length){", "if(false){"),
    ('Send all to one says no count', BOARD, '<span>Send all to one</span><b>×${d.remaining}</b>', '<span>Send all to one</span>'),
    ('the way chosen is not kept', BOARD, "trigPath={key:trigKey(d),path:el.dataset.path};", "trigPath=null;"),
    ('the way is kept past its copies', BOARD, 'if (trigPath && trigPath.key !== k) trigPath=null;', ''),
    ('Send all to one lists recipients not every copy can take', BOARD, 'const shown=oneWay ? step.choices.filter(allFor) : ', 'const shown=false ? step.choices.filter(allFor) : '),
    ('Send all to one still shows All remaining on its rows', BOARD, "if(oneWay || oneSlot)return choiceButton(c,i,{grouped,action:'board-flow-one'});", "if((oneWay && !allFor(c)) || oneSlot)return choiceButton(c,i,{grouped,action:'board-flow-one'});"),
    ('Send all to one asks are-you-sure', BOARD, "if(allChosen(view.decision,CrankChoiceFlow.step(choiceFlow))?.direct){send(Object.assign({},answer,{allRemaining:true}));return;}", ''),
    ('Send all to one sends only one copy', BOARD, "send(Object.assign({},answer,{allRemaining:true}));return;", "send(answer);return;"),
    ('Send all to one picks without all', BOARD, "label:node.label,direct:true};", "label:node.label,direct:true};allAt=null;"),
    ('recipients are not grouped', BOARD, 'const choices=grouping ? groupedChoices(shown) : withLands(shown);', 'const choices=withLands(shown);'),
    ('your section is not first', BOARD, '(isYou(b)-isYou(a)) || (a??99)-(b??99)', '(isYou(a)-isYou(b)) || (a??99)-(b??99)'),
    ('a card sits under the wrong player', BOARD, "?.controller ?? o?.controllerId) : (o?.controllerId ?? findCard(c.value?.[1])?.controller)", "?.controller ?? o?.controllerId) : view.seat"),
    ('the player is not first in their section', BOARD, "for(const c of [...nodes.filter(c=>c.value?.[0]==='player'),...nodes.filter(c=>c.value?.[0]!=='player')])", 'for(const c of nodes)'),
    ('the name row does not fold', BOARD, 'if(trigShut.ids.has(id))trigShut.ids.delete(id);else trigShut.ids.add(id);', ''),
    ('folding forgets itself on the next copy', BOARD, 'if (trigShut && trigShut.key !== k) trigShut=null;', 'trigShut=null;'),
    ('the caret never turns', BOARD, "<span class=\"cm-flow-caret\" aria-hidden=\"true\">${shut ? '▸' : '▾'}</span>", "<span class=\"cm-flow-caret\" aria-hidden=\"true\">▾</span>"),
    ('cards keep their owner in their name', BOARD, '<span>${label(grouped?shortLabel(c):c)}</span>', '<span>${label(c)}</span>'),
    ('Back does not return to the two ways', BOARD, 'trigPath=null;allAt=null;allAsk=false;\n    draw();', 'allAt=null;allAsk=false;\n    draw();'),
    ('the name row is covered', CSS, '.cm-flow-group{display:grid;gap:6px;min-width:0}', '.cm-flow-group{display:grid;gap:6px;min-width:0;position:relative}.cm-flow-group::after{content:"";position:absolute;inset:0}'),
]
