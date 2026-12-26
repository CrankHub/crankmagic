# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-704: each part of what a game's record says of its AI seats, taken out one at a time (breaks.py)."""
SUITES = ['tests/ai-seat-record.mjs']
BEHAVIOR, DEEDS, SCORED, ROOM, REPORT, TOOL = ('game/engine/pilots/behavior.mjs', 'game/engine/pilots/deeds.mjs', 'game/engine/pilots/scored-pilot.mjs',
    'game/room/room.mjs', 'tools/game-log-report.mjs', 'tools/pressure-calibration.mjs')
BREAKS = [
    ('a hand sent back is its opening', BEHAVIOR, 'if ((answer?.indices ?? [])[0] === 0) out.push({note: "opening"', 'out.push({note: "opening"'),
    ('no mulligans counted', BEHAVIOR, 'took = Number(id.split(":")[2] ?? 0)', 'took = 0'),
    ('no land drop', BEHAVIOR, "if (stood.lands) t.lands", "if (false) t.lands"),
    ('the lands it held are not said', BEHAVIOR, "held = (self.zones?.Hand?.cards ?? []).filter(isLand).length", "held = 0"),
    ('a turn that ends twice is two', BEHAVIOR, "(t.lands ?? []).filter((x) => x.turn < stood.turn)", "(t.lands ?? [])"),
    ('no attack when none is sent', BEHAVIOR, 'if (able) out.push({note: "swing"', 'if (able && picked.length) out.push({note: "swing"'),
    ('attackers counted once a seat', BEHAVIOR, 'const able = new Set(options.map((o) => o.cardId)).size;\n    if (able) out.push({note: "swing"', 'const able = options.length;\n    if (able) out.push({note: "swing"'),
    ('no better target named', BEHAVIOR, '.find((o) => o.worth > it.worth)', '.find(() => false)'),
    ('any other target is better', BEHAVIOR, '.find((o) => o.worth > it.worth)', '[0]'),
    ('no better spell named', BEHAVIOR, 'it && on.find((c) => c !== it && c.value > it.value)', 'null'),
    ('no reason', SCORED, 'aim: whyOf});},', '});},'),
    ('danger is no reason', SCORED, 'kills >= 1 ? "it kills this seat next turn"', 'false ? "it kills this seat next turn"'),
    ('deeds are no reason', SCORED, "view.pilotDeeds?.did?.[card.cardId] : null;\n      return", "null : null;\n      return"),
    ('no leader said', BEHAVIOR, "if (stood.leads) t.leaders", "if (false) t.leaders"),
    ('a leader in a match from before', BEHAVIOR, "...(reads(view) ? {leads: leaderRead(view, facts)} : {})", "leads: leaderRead(view, facts)"),
    ('its engines are not said', DEEDS, "said.engines += 3 * links;", ""),
    ('nor its deeds', DEEDS, "said.deeds += Math.min(12, deedWorth(view, c) / 2);", ""),
    ('no hand at the end', ROOM, "atEnd: state.players[at].lost ? null : projectFor(state, at).players[at].zones.Hand.cards.map((c) => c.name)", ""),
    ('a land taken back is not said', ROOM, "      landGoesBack(seat, original);\n", ""),
    ('said in a match from before', ROOM, "if (pilotRules >= 5 && state.objects[id]) write", "if (state.objects[id]) write"),
    ('the report counts it twice', REPORT, 'if (e.k === "GameEventLandTakenBack") {', 'if (false) {'),
    ('the report counts it seen twice', REPORT, "enterHand(p, name); c.seen -= 1;", "enterHand(p, name);"),
    ('a seat that could not attack stayed home', TOOL, "(s) => (list(\"swings\")(s).length ? 1 : 0));", "() => 1);"),
    ('a mean over every persona', TOOL, "g.seats.filter((s) => s.persona === name)", "g.seats"),
]
