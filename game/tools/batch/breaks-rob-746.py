# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-746: a permanent turned face up is tapped for by the way's own abilities -- a Treasure's, a pain land's, a Signet's mana is
no plain {T} output of its source. tests/engine-face-up-priced-taps.mjs.

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-746.py
"""
SUITES = ['tests/engine-face-up-priced-taps.mjs']
A = 'game/engine/rules/actions.mjs'
BREAKS = [
    ("a turn-up tapped for by its sources' plain outputs alone", A,
     '''events.push(...tapFor(state, player, tap, units));
    }
    /* Recomputed, as a cast's payment is: what pays it, now. */''',
     '''events.push(...perform(state, player, {kind: "activate-mana", objectId: tap.id, label: state.objects[tap.id].card, ...tapVia(units.get(tap.id), tap.color)}));
    }
    /* Recomputed, as a cast's payment is: what pays it, now. */'''),
]
