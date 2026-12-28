# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-741: an answer kept from anything smaller than the best it could take; the AI seats' reading of Reanimate; and the Veteran's second pilot told of `picks`, each taken out (breaks.py)."""
SUITES = ['tests/ai-playtest-1228.mjs', 'tests/engine-pilot-picks.mjs']
AGENT, SCORED, WINDOWS = 'game/engine/pilots/agent-pilot.mjs', 'game/engine/pilots/scored-pilot.mjs', 'game/engine/pilots/windows.mjs'
BREAKS = [
    ('the answer is shot at the blocker', SCORED, 'rules >= KEPT_RULES && L.waits && main', 'false && L.waits && main'),
    ('an older match keeps it too', SCORED, 'rules >= KEPT_RULES && L.waits && main', 'L.waits && main'),
    ('it is kept from the best it could take', SCORED, 'removalWorth(view, o, other, prey) > net;', 'removalWorth(view, o, other, prey) >= net - 100;'),
    ('what another card could take keeps it', SCORED, 'o !== a && o.objectId === a.objectId ? readOffer', 'o !== a ? readOffer'),
    ('a creature brought back is meant for an opponent', WINDOWS, 'if (r.regrows || r.gives !== undefined) return false;', 'if (r.gives !== undefined) return false;'),
    ('any creature in a graveyard is as good', SCORED, 'value += back ? worth(back) : 0;', 'value += 0;'),
    ('the Veteran of a new match is not told what a search is for', AGENT, 'seed, picks, disposition, pressured, ladder: true, rules}', 'seed, disposition, pressured, ladder: true, rules}'),
]
