# ROB-99: removing the extracted feature must break the rendered Settings page.
SUITES = ['tests/settings-r3.mjs']
BREAKS = [
    ('Gameplay is not registered', 'crankmagic-settings-play.js',
     "C.settingsTab({id:'gameplay'", "(()=>{})({id:'gameplay'"),
    ('step preference is not saved', 'crankmagic-settings-play.js',
     "values.play={...(values.play||p.play),[name]:v};", "values.play={...(values.play||p.play),[name]:!v};"),
]
