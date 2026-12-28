# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-677: a page load asks /api/me once; the account's read is shared and Admin's menu row takes it. Each break undoes
# that, and tests/admin-ui-browser.mjs catches it:
#
#     python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-677-me.py
SUITES = ['tests/admin-ui-browser.mjs']
BREAKS = [
    ('Admin asks again on every load', 'crankmagic-admin.js',
     "asking||=(person?.error||!C.meRead?read('/api/me'):C.meRead).then(",
     "asking||=read('/api/me').then("),
    ('the account keeps its read to itself', 'crankmagic-account.js',
     'const me = await (C.meRead = api("GET", "/api/me"));',
     'const me = await api("GET", "/api/me");'),
]
