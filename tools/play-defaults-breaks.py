# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# Run with: GEOMETRY_REQUIRED=1 python -u game/tools/batch/breaks.py tools/play-defaults-breaks.py
# Restore Play defaults (ROB-699): every Play setting back to its default, decks and data untouched, an open board at once.
SUITES = ['tests/settings-play-defaults.mjs']
CARD, BOARD = 'crankmagic-settings-play.js', 'crankmagic-board.js'
BREAKS = [
    ('the button is not drawn', CARD,
     '<button type="button" class="cm-set-link" data-action="restore-play-defaults">Restore Play defaults</button>', ''),
    ('it acts without asking', CARD,
     "actions['restore-play-defaults']=()=>C.form(",
     "actions['restore-play-defaults']=()=>{C.restorePlayDefaults();C.go('settings');};const unasked=()=>C.form("),
    ('a Play key is left out of the reset', CARD,
     "'cm-stage-background',", ''),
    ('the zone splits are left out', CARD,
     "const PLAY_PREFIXES=['cm-board-zone-split:',", "const PLAY_PREFIXES=["),
    ('the Play preferences are not emptied', CARD,
     "values:{play:{},reduceMotion:false}", "values:{reduceMotion:false}"),
    ('the reset forgets keys that are not Play', CARD,
     "if(PLAY_KEYS.includes(k)||PLAY_PREFIXES.some(p=>k.startsWith(p)))gone.push(k);", "if(k.startsWith('cm-')||k.startsWith('crankmagic-'))gone.push(k);"),
    ('the open board is not told', CARD,
     '  C.playDefaultsLive?.();\n', ''),
    ('the sound writes its values back and they stay', CARD,
     '  C.playDefaultsLive?.();\n  forgetPlayKeys();\n', '  C.playDefaultsLive?.();\n'),
    ('the open board keeps its view', BOARD,
     '    mode = "full"; if (view) focus = view.seat;\n', ''),
    ('the open board keeps its sound', BOARD,
     '    if (audio && globalThis.CrankAudio?.DEFAULTS) {', '    if (false) {'),
    ('Reduce motion is left on', CARD,
     "values:{play:{},reduceMotion:false}", "values:{play:{}}"),
    ('the default card size is left out', CARD,
     "  'cm-card-scale','cm-tabletop-size'];", "  'cm-tabletop-size'];"),
    ('cards moved by hand are left out', CARD,
     "'cm-card-rows:','cm-card-spots:'];", "];"),
    ('the open board keeps the cards placed by hand', BOARD,
     "    cardRows.clear(); cardSpots.clear();\n", ""),
]
