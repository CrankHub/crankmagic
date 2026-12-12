# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# Run with: UAT_CHROME=<chromium> GEOMETRY_REQUIRED=1 python3 game/tools/batch/breaks.py tools/lag-probe-breaks.py
# The lag probe (ROB-619): each phase it reports, and each rule that pairs an action with its frames, held by
# tests/lag-probe.mjs. A phase that goes missing, or a frame taken for another's, must turn the suite red.
SUITES = ['tests/lag-probe.mjs']
P = 'tools/lag-probe.mjs'
BREAKS = [
    ("the paint never written down", P,
     'channel.port1.onmessage = () => {r.painted = now(); ',
     'channel.port1.onmessage = () => {'),
    ("the watch not installed on the board's page", P,
     '    await page.addInitScript(instrument);\n',
     ''),
    ("the alarm's view taken for the action's", P,
     'after[k + 1]?.type === "view" && after[k + 1].t?.by === "message"',
     'after[k + 1]?.type === "view"'),
    ("another socket's frames read as this one's", P,
     '(r) => r.e === "recv" && r.socket === s.socket',
     '(r) => r.e === "recv"'),
    ("a refusal paired as an action", P,
     'if (receipt.type === "refused") {refused++; return;}',
     'if (false) {refused++; return;}'),
    ("the receipt's draw read off the view", P,
     'receiptDraw: ms(receipt.handled - receipt.at)',
     'receiptDraw: ms(view.handled - view.at)'),
    ("the ping's wire not less the room's time", P,
     'pingWire: ms(pong.at - s.at - pong.t.held)',
     'pingWire: ms(pong.at - s.at)'),
    ("nested tasks counted twice", P,
     '.filter((e) => {if (e.ts < reach) return false; reach = e.ts + (e.dur || 0); return true;});',
     ';'),
]
