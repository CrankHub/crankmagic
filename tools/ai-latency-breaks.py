# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# Run with: python3 game/tools/batch/breaks.py tools/ai-latency-breaks.py
# How long the AI provider took, logged on every call (ROB-618; cloud/ai.mjs, migration 0013): on an answer, a provider
# error and an unreachable provider; without the column until 0013 is applied; and no other database failure taken for it.
SUITES = ['tests/ai-latency.mjs']
AI = 'cloud/ai.mjs'
BREAKS = [
    ("an answer logged without its latency", AI,
     'micros: spend.micros, outcome, latency});',
     'micros: spend.micros, outcome});'),
    ("a provider error logged without its latency", AI,
     'outcome: "error", latency});',
     'outcome: "error"});'),
    ("an unreachable provider logged without its latency", AI,
     'outcome: "error", latency: took()});',
     'outcome: "error"});'),
    ("latency written to no column", AI,
     '.bind(...values, latency).run();',
     '.bind(...values, null).run();'),
    ("no way back without the column", AI,
     '        if (!/no column named latency_ms|no such column: latency_ms/.test(String(error?.message))) throw error;\n',
     '        throw error;\n'),
    ("any database failure taken for the missing column", AI,
     '        if (!/no column named latency_ms|no such column: latency_ms/.test(String(error?.message))) throw error;\n',
     ''),
]
