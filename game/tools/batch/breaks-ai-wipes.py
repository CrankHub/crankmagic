# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-704: each part of the AI seats' read of a wipe that pays its target, and of a hand that casts nothing, taken out one at a time (breaks.py)."""
SUITES = ['tests/ai-wipes-and-hands.mjs']
DEATHS, SCORED, ROOM = 'game/engine/pilots/deaths.mjs', 'game/engine/pilots/scored-pilot.mjs', 'game/room/room.mjs'
BREAKS = [
    ('a payout is never read', ROOM, ' ...deathFacts(c),', ''),
    ('the doubler is not read', DEATHS, 'times = 1 + theirs', 'times = 1 + 0 * theirs'),
    ('another counts itself', DEATHS, '!(d.other && x.cardId === c.cardId) && ', ''),
    ("anybody's deaths pay", DEATHS, '(d.whose === "any" || (d.whose === "you") === (x.controller === playerId))', 'true'),
    ('tokens pay where they do not', DEATHS, '(d.token === undefined || d.token === (x.token === true))', 'true'),
    ('exile pays too', DEATHS, 'use?.wipe === "move" ? []', 'false ? []'),
    ('the indestructible die', DEATHS, ' && !(["destroy", "damage"].includes(use?.wipe) && (c.keywords ?? []).some((k) => /^indestructible$/i.test(k)))', ''),
    ('its own death is no matter', DEATHS, 'fatal = kills || wins', 'fatal = wins'),
    ('nor the game handed over', DEATHS, 'fatal = kills || wins', 'fatal = kills'),
    ('what it takes is not counted', DEATHS, 'const net = paid - ', 'const net = paid - 0 * '),
    ('every wipe is cast', SCORED, 'if (rules >= WIPE_RULES) offered = spared(view, offered);', ''),
    ('a fatal one is cast', SCORED, '(!pays.fatal && (', '((pays.fatal || '),
    ('one that pays is cast', SCORED, 'pays.net <= 0 || dangers(view).size > 0', 'true'),
    ('a doomed seat keeps it', SCORED, 'pays.net <= 0 || dangers(view).size > 0', 'pays.net <= 0'),
    ('what pays is no better a target', SCORED, 'stops.has(card.cardId) ? PAYER : 0', '0'),
    ('the target of the moment is shot', SCORED, 'v > 0 && !betterLater(view, offered, a, v, prey)', 'v > 0'),
    ('anything better is waited for', SCORED, 'prey) >= PATIENCE * v', 'prey) > v'),
    ('Easy waits too', SCORED, 'if (rules < WIPE_RULES || setting === "easy" || endBeforeMine', 'if (rules < WIPE_RULES || endBeforeMine'),
    ('an older match waits', SCORED, 'if (rules < WIPE_RULES || setting === "easy" || endBeforeMine', 'if (setting === "easy" || endBeforeMine'),
    ('any hand is kept', SCORED, '!castsSomething(zone(me(view), "Hand"), known, {...HAND[setting], commander: zone(me(view), "Command")})', 'false'),
    ('a late play is a play', DEATHS, '(f.manaValue ?? 0) <= by && pays(f)', 'pays(f)'),
    ('its commander is no play', DEATHS, '[...spells.map((s) => s.f), ...leads].some', '[...spells.map((s) => s.f)].some'),
    ('its commander\'s colors are not asked', DEATHS, '.length <= missing', '.length <= 9'),
    ('cheap mana makes no color', DEATHS, '(s.f.manaValue ?? 0) <= 2 && pays(s.f)', 'false'),
    ('Easy sends it back', SCORED, 'if (rules >= WIPE_RULES && setting !== "easy" && id.startsWith("mulligan:")', 'if (rules >= WIPE_RULES && id.startsWith("mulligan:")'),
    ('a third hand is sent back', SCORED, 'Number(id.split(":")[2] ?? 0) < 2 && (choice', 'Number(id.split(":")[2] ?? 0) < 9 && (choice'),
    ('a fetch land makes nothing', DEATHS, ' && !(l.f.makes ?? []).length)) return true;', ' && false)) return true;'),
    ('a colorless spell needs a color', DEATHS, '(f.colors ?? []).every((k) => made.has(k))', '(f.colors ?? []).some((k) => made.has(k))'),
]
