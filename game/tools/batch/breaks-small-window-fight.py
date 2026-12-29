# Deliberate faults for tests/board-small-window-fight.mjs (ROB-782): your library and graveyard in a small window during a fight. Each one takes a promise away; the suite must fail.
#   GEOMETRY_REQUIRED=1 python3 -u game/tools/batch/breaks.py game/tools/batch/breaks-small-window-fight.py
B, S = "crankmagic-board.js", "crankmagic-stage.js"
SUITES = ["tests/board-small-window-fight.mjs"]
BREAKS = [
    ('the layout is not told what your rows need', B,
     'opts.frontMin = onLand ? frontNeed(region) : 0;',
     'opts.frontMin = 0;'),
    ('the stream gives your rows nothing', S,
     '-18))/slack,0,1);',
     '-18))/slack,0,0);'),
    ('the stream always gives, room or not', S,
     '-18))/slack,0,1);',
     '-18))/slack,1,1);'),
    ('the opponents grow into what your rows need', S,
     'Math.min(frontRest*(1-OTHERS.keep),frontRest-(Number(frontMin)||0))',
     'frontRest*(1-OTHERS.keep)'),
    ('your board is not drawn smaller where the table is too short for it', S,
     'const short=frontH>0&&Number(frontMin)>frontH?Math.max(FRONT_LEAST,frontH/frontMin):1',
     'const short=1'),
    ('what your rows need ignores how wide the numbers are', B,
     'const least = Math.max(FRONT_CARD, parseFloat(mat.style.getPropertyValue("--caption-card-min")) || 0), {extra',
     'const least = FRONT_CARD, {extra'),
    ('a font that arrives does not fit the board again', B,
     'document.fonts?.addEventListener?.("loadingdone", () => {const host = document.getElementById("cm-board"); if (!fight.raf && view',
     'document.fonts?.addEventListener?.("loadingdone", () => {const host = document.getElementById("cm-board"); if (false && view'),
    ('every font that arrives fits the board again', B,
     'host && fontsNow(host) !== fontsAt) fit();',
     'host) fit();'),
    ('the stream is not in the middle of the room it has left', S,
     'const streamY=rearY+rearH+(bank+stream)/2;',
     'const streamY=rearY+rearH+11+streamFull/2;'),
]
