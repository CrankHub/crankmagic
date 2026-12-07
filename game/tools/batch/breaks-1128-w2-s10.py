# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# Card load 2026-11-28, W2-S10: one break per engine change -- a search's selector counted with what the spell's cost sacrificed
# (Eldritch Evolution; script/effects/asking.mjs), and a counted selector's controller a counted target of players, each chosen
# and still legal counted once (Call the Coppercoats; script/amount.mjs).
SUITES = ['tests/engine-load-1128-w2-s10.mjs']
A = 'game/engine/script/effects/asking.mjs'
M = 'game/engine/script/amount.mjs'
BREAKS = [
    ('a search counted with what the cost sacrificed', A,
     '...(context.sacrificed ? {sacrificed: context.sacrificed} : {}), ',
     ''),
    ('a counted target of players, each counted', M,
     '  if (Array.isArray(chosen))\n    return chosen.filter(',
     '  if (false)\n    return chosen.filter('),
    ('only the players still legal among them', M,
     'chosen.filter((t) => t?.kind === "player").flatMap(',
     'chosen.flatMap('),
]
