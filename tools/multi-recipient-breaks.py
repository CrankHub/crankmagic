# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# Run with: GEOMETRY_REQUIRED=1 python -u game/tools/batch/breaks.py tools/multi-recipient-breaks.py
# One action, several recipients (ROB-712): the way asked first only where one recipient may take every slot, straight to each
# where they must differ, recipients under each player's name with a caret, the counted pick's too. Each piece undone is caught.
SUITES = ['tests/board-multi-recipient.mjs']
BOARD, CSS = 'crankmagic-board.js', 'crankmagic-stage.css'
BREAKS = [
    ('the ways are never asked for one action', BOARD, 'if(asksWays && !mway){', 'if(false){'),
    ('the ways are asked even where the recipients must differ', BOARD, 'asksWays=!!multi && multi.first && multi.same.size>0;', 'asksWays=!!multi && multi.first;'),
    ('one action with several slots is not seen', BOARD, '    if (slots.size < 2) return null;\n', '    if (slots.size < 9) return null;\n'),
    ('the way chosen is not kept', BOARD, 'choiceFlow={...choiceFlow,way:el.dataset.path};', 'choiceFlow={...choiceFlow};'),
    ('Send all to one lists recipients that cannot take every slot', BOARD, ' : oneSlot ? step.choices.filter(c=>multi.same.has(JSON.stringify(c.value))) : ', ' : oneSlot ? step.choices : '),
    ('Send all to one fills only the first slot', BOARD, 'if(!c)break;f=CrankChoiceFlow.select(f,c.id);}', 'if(!c)break;f=CrankChoiceFlow.select(f,c.id);break;}'),
    ('Send all to one picks like Choose each', BOARD, "if(oneWay || oneSlot)return choiceButton(c,i,{grouped,action:'board-flow-one'});", "if(oneWay)return choiceButton(c,i,{grouped,action:'board-flow-one'});"),
    ('Send all to one says no count', BOARD, '<span aria-hidden="true">⇉</span> All to one <b>×${multi.count}</b>', '<span aria-hidden="true">⇉</span> All to one'),
    ('Choose each does not say which slot', BOARD, '<span aria-hidden="true">☰</span> Recipient <b>${multi.at}</b> of <b>${multi.count}</b>', '<span aria-hidden="true">☰</span> Recipient'),
    ('Back from the review undoes one slot', BOARD, "if(Number.isInteger(choiceFlow.oneAt) && choiceFlow.selections.length===choiceFlow.oneEnd){", 'if(false){'),
    ('Back from the first slot does not return to the ways', BOARD, "if(m?.first && m.same.size){const {way,...rest}=choiceFlow;choiceFlow=rest;draw();return;}", ''),
    ('one action\'s recipients are not grouped', BOARD, "const grouping=(!!multi || (!!trigKey(d)", "const grouping=((!!trigKey(d)"),
    ('a cast\'s recipients sit under the caster', BOARD, ': multi ? (findCard(c.value?.[1])?.controller ?? o?.controllerId) : ', ': multi ? (o?.controllerId ?? findCard(c.value?.[1])?.controller) : '),
    ('a cast\'s name rows do not fold', BOARD, "const groupKey = d => trigKey(d) ?? (view && d ? ", "const groupKey = d => trigKey(d) ?? (false ? "),
    ('a fold is forgotten from slot to slot', BOARD, "`${view.matchId}|${d.id}|${d.kind === 'priority' ? actionCard ?? '' : ''}`", "`${view.matchId}|${d.id}|${choiceFlow?.selections?.length}`"),
    ('the counted pick has no caret row', BOARD, '<h3>${groupHead(id,ss.reduce((n,s)=>n+s.length,0),shut)}</h3>', '<h3>${e(controllerName(id))}</h3>'),
    ('a folded counted section still shows its recipients', BOARD, '</h3>${shut?\'\':landGroup(ss)}</section>', '</h3>${landGroup(ss)}</section>'),
    ('the counted name row is covered', CSS, '#matrix-v2 .cm-board .cm-target-group>h3{display:block}', '#matrix-v2 .cm-board .cm-target-group>h3{display:block;position:relative}#matrix-v2 .cm-board .cm-target-group>h3::after{content:"";position:absolute;inset:0}'),
]
