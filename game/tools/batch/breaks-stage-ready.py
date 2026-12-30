# Deliberate faults for tests/board-babylon.mjs: the 3D stage says it is ready once its landscape stands, and not before.
#   GEOMETRY_REQUIRED=1 python3 -u game/tools/batch/breaks.py game/tools/batch/breaks-stage-ready.py
STAGE = "crankmagic-stage.js"
SUITES = ["tests/board-babylon.mjs"]
BREAKS = [
    ("ready is said while the landscape's script is still on its way", STAGE,
     "    if(land&&!pic&&!s.land)return;\n",
     ""),
    ("a landscape script that fails to load leaves the stage never ready", STAGE,
     "landBroken=true;if(current===s&&s.box){environment(s);place(s);}",
     "landBroken=true;"),
]
