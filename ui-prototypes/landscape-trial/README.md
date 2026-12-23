# Landscape trial (ROB-671)

A trial of one idea for the Play board's 3D view, not a feature: no table and no room video; the cards sit on a
landscape that tilts with the camera, with a stream between the other players' boards and yours, and trees along the
sides that lean in gusts. It exists to answer two questions with pictures and numbers: how it looks, and how fast it
runs. Nothing here is loaded by the app, and no file of the app is changed: the trial's server patches
`crankmagic-stage.js` as it serves it, and every patch is gated on a global that today's board never sets.

Lane: `ui-prototypes/**` is Codex · Play. This folder was added on Rob's request of December 21, 2026 ("Build the engine
trial"), recorded on ROB-671.

## Run

From the repository root, with Node 22+:

```powershell
node ui-prototypes/landscape-trial/serve.mjs
```

Then open one of these in a browser on the same computer (Chrome or Edge resolve `*.localhost` to this machine):

| Address | What draws the land |
|---|---|
| `http://crankmagic.localhost:4317/index.html?ground=engine#table?id=landscape01` | the 3D engine the board already loads (Babylon): this trial |
| `http://crankmagic.localhost:4317/index.html?ground=page#table?id=landscape01` | page elements (one large SVG): the first trial |
| `http://crankmagic.localhost:4317/index.html?ground=today#table?id=landscape01` | today's board: the table object and the room video |

The box at the bottom right shows frames a second and what is drawing the canvas, and switches among the three. The
game is one still position from `docs/reference/replit-sample-views.json` (view 30): nothing answers a move. The Camera
menu works, so the tilt, the zoom and the pan can be tried.

More of the address: `&tilt=52` (the Tilt slider's value at load), `&reach=.5`, `&res=100` (the Graphics resolution
setting; unset is the board's default, 150% on a graphics card), `&shadow=2048` (the shadow map's size), `&shadows=0`,
`&motes=0`, `&hud=0`, `&paused=1`.

## Files

- `serve.mjs`: the server. The repository's files, the stage script patched, the table's API and socket answered with
  the sample position.
- `boot.js`: runs first on the page. Reads the address, sets the view, draws the speed readout, and defines
  `__trialPerf()`.
- `engine-ground.js`: the engine landscape. A ground, a stream, six kinds of plant and stone as instanced meshes, one
  shadow map, a particle system. All of it procedural: no picture or model file.
- `page-ground.js`, `trial.css`: the first trial's SVG ground, and the styles both trials share (the mats as
  see-through territories, the short cards of the plan's piece B).
- `shots.mjs`: screenshots, frame sequences and timings through Playwright. `--chrome` uses the installed Google
  Chrome with the graphics card; without it, the headless shell draws in software. Screens go to a folder outside the
  repository.

## What was measured

December 21, 2026, one Windows PC, 1920x1080, Tilt 52, the same position, 300 frames a run, two runs each.

| | With the graphics card (integrated Intel Arc, installed Chrome) | Without one (software drawing) |
|---|---|---|
| Today's board, at rest | 60 frames a second | 60 |
| Page-element landscape, motion running | 30 | 15 to 20 |
| Engine landscape, motion running | 60; the card busy 8.6 ms of each 16.7 ms frame | 3 |

The engine landscape draws about 1,040 trees, 270 bushes, 630 reed tufts and 55 stones (540,000 triangles) in 14 draw
calls, with a 4096-pixel shadow map. At the 100% Graphics resolution the card's time falls to 6 to 7.6 ms; without
shadows it is about 8 ms at 150%.

Not measured: other graphics cards, a phone, battery use, any of the repository's suites against the trial.

## What the trial shows, and does not

- The engine gives what page elements could not at speed: trees that stand up and shift as the camera tilts, shadows
  that lean with them and fall across the edge of a board, water with glints that answer the camera, cloud shadows.
- The mats and cards are still page elements, drawn above the canvas. A tree can never stand in front of a card, and a
  card casts no shadow on the grass.
- Without a graphics card the engine landscape is unusable (3 frames a second): such a machine, and a person who asks
  for reduced motion, would need a still picture of the land.
- The engine now draws every frame, where today it draws only when something changes. A real version must stop for
  reduced motion, and needs a choice about frame rate on battery (a hidden tab is already given no frames by the browser).
