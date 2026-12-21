# ROB-671: the board update (execution plan)

**Asked by** Rob, December 21, 2026. His words are quoted in full on ROB-671. **Written** the same day by the planning
session, for the session that builds it. **Status:** plan only; the commit that adds this file changes no app code.
**Reviewed:** an independent pass checked every anchor and claim below against `main` at `8778ca627`; what it found is
folded in, and section 10 says what was and was not verified by running.

Rob's brief: "what will look like a significant update, but should not be as significant of a lift." Nine asks:

| # | Ask (short) | Piece |
|---|---|---|
| 1 | The Table view goes. | A (ROB-673) |
| 9 | A card on the battlefield is cut just below its type line: about a third less tall. | B (ROB-674) |
| 8 | 3D opens at the camera angle of his reference: nearer top-down. | B |
| 4 | The History text on the mat is smaller. | B |
| 6 | Static labels come off the mat and the hand. | B |
| 2 | Focus: the selected mat is resized by any corner or side. | C (ROB-675) |
| 5 | Focus: the divider beside the piles and History drags. | C |
| 3 | A maximize button: the selected mat fills the screen; a state of the view, not a pop-up. | C |
| 7 | 3D: the table is resized by its sides as well as its corners. | D (ROB-676) |

**The honest size of it.** Eight of the nine are small: B is mostly stylesheet, C and D add handles to geometry that
already exists. **Ask 1 is the exception.** Removing the Table view is simple code (deletion) but about 45 suites
choose that view, most in a loop over the three views, so piece A touches about 55 files. The edits are mechanical
(drop one entry from a list), not design. It is stated here so nobody is surprised by the PR.

**The reference.** Rob attached a screenshot of another card game's battlefield: a table seen from nearly overhead, each
card on it cut short (a name bar, the picture, power and toughness at the bottom right, no rules text), piles at the far
right. It is another company's screen. It is described here in words and is **never committed** to this public
repository, pasted into a PR, or used as a fixture (`AGENTS.md`, the Mobbin and Jam rules). We take two generic things
from it, the card cut and the camera angle, and nothing of its look.

---

## 1. How this runs

* **One loop per piece** (`.claude/skills/one-loop`): claim the sub-issue, branch, draft PR at the first commit, watch
  it, close the loop on the issue with Done / Proven by / Outstanding. Piece A uses this branch,
  `claude/map-card-ui-redesign-ee8ac6` (the name the desktop app assigned; say so in the claim comment, since it is
  not `<agent>/<rob-key>-<topic>`). Each later piece is cut from `main` after the one before it merges, as
  `claude/rob-<key>-<topic>`.
* **The repository is `CrankHub/crankmagic`** (moved November 2, 2026; `one-loop` and `AGENTS.md` still print the old
  path). In the desktop app there is no `subscribe_pr_activity`: the PR is bound and watched with the app's own PR
  tools.
* **One at a time, in the order A, B, C, D.** All four change `crankmagic-board.js` and `crankmagic-stage.css`. A goes
  first so that B, C and D are proven in two views, not three, and no assertion is rewritten for a view that is then
  deleted. (If Rob wants the new look merged before the cleanup, B can go first; B then also has to keep the Table
  view's assertions true.)
* **Lanes.** The board's files are the Play lane's ("Codex · Play"); this is a Claude session Rob opened for the work,
  and each PR says so. Three kinds of file here belong to other lanes and are touched only as far as this ask needs,
  named in the PR: `crankmagic.css` (Workshop's; the board's own rules live in it: `.cm-board`, `.cm-bcard`, the Table
  view's styles), `.claude/skills/visual-acceptance/SKILL.md` (it names the three views), and `AGENTS.md` and
  `README.md`. Never `game/**` or `cloud/**`: nothing here needs a new view field.
* **The first thing Rob sees, inside 30 minutes of starting:** the trial renders of section 2 (they exist already) sent
  to him with the one question that is his to answer first: which 3D angle. Building A goes on while he looks.
* **Skills at their moments** (`AGENTS.md`, "Which skill, when"): `design-reference-and-critique` before C's handles
  and button are drawn, `write-ui-copy` for every new name and tooltip, `prove-a-change` when choosing a proof,
  `visual-acceptance` before a PR leaves draft, `review-before-ready` last.
* **Standing rules that bite here:** the game fits the window and never scrolls (a pane inside may); every size a
  person picks is a continuous slider with its smallest and largest both legible and fitting (`AGENTS.md:350`); no text
  under 10px; symbols first, words last; an accessible name stays whole; a test that cannot fail is a comment (break
  it, watch it go red, restore); a test is never weakened or skipped.
* **Before each push:**
  1. The suites the piece touches, then `node tests/feature-wiring.mjs`, `node tests/design-tokens.mjs` (any
     stylesheet edit: tokens, no raw hex; the count only goes down), `node tests/a11y-board.mjs`,
     `node tests/board-flat-views.mjs`.
  2. **Asset versions:** bump the `?v=` of each changed served file on every page that names it, *then*
     `node tests/asset-versions.mjs --update` (it records; it refuses a changed file whose version has not moved).
  3. **A new suite** gets its README entry and the README's suite count moves (758 today, `README.md:964`);
     `node tests/data-integrity.mjs` holds both.
  4. **Breaks.** `python -u game/tools/batch/breaks.py <file>` (the `-u` is Python's) for every breaks script that
     (a) anchors on a line the piece moved, or (b) lists an edited suite in its `SUITES`. Green baseline first.
     Re-anchor; a break whose target is deleted is removed and named in the PR. Each piece's list is in its section.
     Five breaks scripts live outside `game/tools/batch/`: `tools/breaks-play-r2.py`, `tools/breaks-play-r3-*.py`,
     `tools/feedback-breaks.py`, `tools/table-away-breaks.py`, `tools/lag-probe-breaks.py`.
  5. `tools/local-ci.sh <ref> 0`. GitHub Actions is the gate; a draft PR is not run, so mark it ready to get the run.
* **Screens for Rob, every iteration:**
  `node tools/board-shots.mjs --out <dir outside the repo> --view focus|full [--size WxH] [--tilt n] [--css file]`
  (added with this plan). Sizes to send: 1920x1080, 1440x900, 1280x720, and the phone board at 390x844. It prints the
  measurements quoted in this plan: card sizes, `words` (the static words a person can see on the mats and hand), and
  `scroll.board` and `scroll.mat`, called "the scroll numbers" below.
* **A click proves no reach.** Playwright scrolls and clicks through clipping. Every new control (handles, divider,
  maximize) is hit-tested by hand in its suite: `document.elementFromPoint` at the control's center is the control, at
  real window sizes.

---

## 2. What the planning session measured

On `main` at `8778ca627`, recorded view 30 of `docs/reference/replit-sample-views.json`, 1920x1080, drawers shut.

| | Today | With the trial stylesheet |
|---|---|---|
| Focus: the selected mat | 935 x 526, centered; about half the window's width unused | the same |
| Focus: an upright battlefield card (layout box) | 73 x 102 | 73 x 65 |
| 3D: an upright battlefield card (layout box) | 132 x 185 | 132 x 117 |
| Piles (both views) | whole card, 5:7 | the same |
| Focus: History on the mat | lines 13px, heading 15px, pane 156px wide; six lines, most cut off, half the pane empty | not trialed |
| The board's scroll (the measure `board-flat-views` uses) | 0 | 0 |
| 3D: the selected mat's own scroll | 18px | 18px (not caused by the cut; see Risks) |
| Static words on screen (`words`) | Focus: "Creatures · 1", "Artifacts & enchantments · 4", "Exile", "History", "Your hand · 3". 3D: "Exile", "Library", "Graveyard", "Your hand · 3". Phone: the two headings, "Battlefield", "Lands · 7" | the same |

**The card cut, as trialed:**

```css
#matrix-v2 .cm-board .cm-stage-region .cm-mat [data-card-section] .cm-bcard{aspect-ratio:1000 / 889}
#matrix-v2 .cm-board .cm-stage-region .cm-mat [data-card-section] .cm-bcard img{object-fit:cover;object-position:50% 0}
```

A card picture is 488 x 680 and the type line of the usual frame ends about 63.5% of the way down, so the cut keeps the
top 63.5%: 36.5% less tall, inside Rob's "30 to 40%". With only these two rules the rows of single cards re-fit
themselves, because `fitCardRows` (`crankmagic-board.js:4424`) measures real heights. **That is a proof that the idea
works, not the whole change:** the trial view has no stack of identical lands, the phone board is outside that
selector, and several row constants still assume a full-height card. Section 4 lists them.

**The angle.** Camera's Tilt slider runs 0 to 90 (90 is straight down); its default is 40 (`TILT_DEFAULT`,
`crankmagic-board.js:426`), about 42 degrees from straight down on the default backdrop. In the reference a whole card
lying on the far side of the table is about as tall as it is wide (measured 0.93 to 1.13 on a small image). Ours:
0.89 at Tilt 40, 1.05 at Tilt 52, 1.17 at Tilt 62. **Tilt 52 (about 32 degrees from straight down) is the match; the
measurement is good to about 6 degrees either way**, so Rob chooses from the renders.

---

## 3. Piece A (ROB-673): the Table view goes

**What Rob sees:** Camera's View group has two buttons, Focus and 3D. Nothing else about Focus or 3D changes. A device
that had Table kept opens Focus.

### Code

`crankmagic-board.js`
* `:139` `VIEWS` loses `["table", "⊞", "Table"]`.
* `:141` the kept view: `"table"` is read as `"focus"` **and written back at load** (today an unknown value falls to
  `"full"`, which would move a Table user into 3D).
* Table's Max is **deleted, not renamed**: `tableMax` (`:360`), `board-table-max` (`:4324`), the `.cm-stage-max`
  button in the turn caption (`stageView`, `:1628`), `maxed` (`:1902` to `:1903`), `:5156`. `handHidden` and
  `board-hand-toggle` (`:4325`) stay. Piece C's maximize is new state with new names (`matMax`, `board-mat-max`,
  class `cm-mat-max`) and its own tests.
* `gridSlots` (`:1584`) and what only it uses: `areaOf` (`:1539`), `fan` (`:1543`), `fitTableCardRange` (`:1391`),
  `mat(p, {size: "table"})`, and `mat()`'s `focusButton` option (`:1508`, `:1524`) if no caller is left.
* **Code that is already dead and goes with it** (confirm by reading before deleting): `:3628` looks up
  `.cm-board-table:not(.cm-stage-flat)`, which never exists (`gridSlots` emits both classes), so `:3629` to `:3685`,
  `:3735` (`if (tbl) sea(tbl); else stopSea();`) and `sea` / `stopSea` (`:3807` to `:3825`) never run. The Table-only
  `rows` drag kind: `:5576` to `:5581`, `:5597`, `:5620` to `:5623`, `:5631`, `setRows` (`:3849`), `rowShare`
  (`:318`), `ROWS_KEY` (`:315`); nothing emits `grip('rows'`. The `tbl` lookup at `:5566`.
* The `mode === "table"` branches: `:1571` (`fullView`), `:1626` to `:1627` (`stageView`: `data-layout`, the slot
  choice), `:1863`, `:1887` (`grid:`), `:1889` (mats order), `:1907` (`youArea`, `youScale`) in `fitStage`; `:4171`,
  `:4330`, `:4333` (`board-focus`: pressing a board's tile selects that seat and stays in the view; "pressed again
  returns to Table" goes).
* `:5154` `setMode`. Comments that describe Table: `:17` to `:22`, `:1327`, `:1550` to `:1556`, `:1579` to `:1581`,
  `:4328`, `:4835`.

`crankmagic-stage.js`
* `flatGeometry` (`:73`): the grid branch (`:110` to `:135`) and the options only it reads (`gapX`, `gapY`, `youArea`,
  `youScale`, `edge`) go; `mode` defaults to `"focus"` or is dropped. The Focus branch (`:86` to `:109`) is untouched
  here (piece C changes it).
* `placeFlat` (`:360`): the `g.grid` branch (`:378` to `:380`). `diagnostics` (`:516`): `grid` goes.

`crankmagic-stage.css`, `crankmagic.css` (about 40 and 35 selector hits): rules for `[data-fit="table"]`,
`.cm-board-table`, `.cm-board-slot`, `[data-area]`, `.cm-stage-max`, `.cm-board-rowbar`, `.cm-board-fan`,
`.cm-board-sea`, and the properties `--table-card-growth`, `--table-top-h`, `--table-bot-h`. Read each one:
* Where a selector lists Table beside Focus (`:is([data-fit="table"],[data-fit="focus"])`, `crankmagic-stage.css:680`)
  Focus stays.
* **`.cm-board-tabletop` is the 3D view's** (seven rules, read at `crankmagic-board.js:3742`): a sweep for
  `cm-board-table` must not take it.
* The header's "Table ▾" menu (`tableMenu`, `:1672`) is the table's options, not the view: it stays.

Tools: `tools/lag-probe.mjs` (`:179` `VIEWS = ["full", "table", "focus"]`, `:184`) and `tools/lag-probe-breaks.py`
lose the Table run. `tools/board-fixture.mjs` cannot run today (it waits for `.cm-board-strip`, which the board no
longer has) and names `.cm-board-table`: retire it in this PR in favor of `tools/board-shots.mjs`, named in the PR.

No help, tour or Settings text names Play's Table view. The Library has its own "Table" view (`#cm-roster-table`,
`README.md:40` "three views", `tests/uat/first-look.mjs:109`): **not this, do not touch.**

### Tests

**The rule, per suite:** where a suite loops the views or chooses Table, drop the Table entry and keep the Focus and 3D
ones. An assertion that also covers Focus is never deleted. An assertion about the grid itself (its areas, its equal
16:9 boards, its Max, "pressed again returns to Table") is **retired with the view**, and the PR body lists each one
under that heading (Rob's glossary: that is not a fix).

* **A rewritten expectation, not a retarget:** `tests/board-r2-actions-inspection.mjs:30` to `:32` and `:220` assert
  that a kept `table` survives. It now opens Focus and the key reads `focus`.
* **Grid-specific, most work:** `board-flat-views` (the three-view loop at `:198`, the Max section, double-click to
  Focus from Table), `table-board`, `table-camera-layout`, `table-tabletop` (`flatGeometry` grid cases, `:28` to
  `:43`), `table-shared-shell`, `a11y-board` (its view list, `.cm-stage-max`, the `.cm-board-table` case of its
  `where` classifier at `:303`), `board-r4-views`, `board-r4-caption-fit`, `board-r4-shell`, `board-r4-layout`.
* **Choose Table or loop it (drop the entry):** `board-3d-camera` (`:454`), `board-attack-all`,
  `board-block-none-all`, `board-callouts-place`, `board-card-art`, `board-card-no-native-tooltip`,
  `board-choice-flow`, `board-choice-stacks`, `board-choices`, `board-combat-display`, `board-commander-hand`,
  `board-control`, `board-counter-from-actions`, `board-direct-blocking`, `board-elked-why`, `board-emblem`,
  `board-flow-art`, `board-fullscreen-notes`, `board-hand-drag`, `board-hand-table`, `board-history-full`,
  `board-hover-during-choice`, `board-hover-every-picture`, `board-library-top`, `board-mandatory-popup`,
  `board-modal-face`, `board-monarch`, `board-oko-elk-art`, `board-order-attached`, `board-r3-zone-navigation`,
  `board-r4-combat`, `board-r4-decisions` (`:30`), `board-r4-folded-slot`, `board-r4-input`,
  `board-settings-window`, `board-spree-flow`, `board-stack-targets`, `board-step-back`,
  `board-table-menu-settings`, `board-token-art`, `coach` (`:317`).
* **Outside `tests/*.mjs`:** `tests/uat/play-journeys.mjs` (`:227`), `tests/uat/r4-play-clearance.mjs` (a helper two
  suites import), `tests/lag-probe.mjs`.
* This list came from two independent searches that agree on about 45 files. Run one more before the PR and read
  every hit: `grep -l -E "['\"]table['\"]|cm-board-table" tests/*.mjs tests/uat/*.mjs tools/*.mjs tools/*.py`
  (many hits are the lobby's "table", not the view).
* **Breaks that anchor on lines A moves:** `breaks-table-camera.py` (both `gridSlots` anchors die),
  `breaks-play-shared-shell.py` (`:1625`), `breaks-focus-lands.py` (the Table-and-Focus lands rule),
  `breaks-monarch-board.py` (`:1583`), `breaks-play-adoption.py` and `breaks-play-ui.py` (`:1887`),
  `breaks-turn-flow-board.py` (`:1628`), `tools/feedback-breaks.py` (`:14`, the `VIEWS.find` line),
  `tools/lag-probe-breaks.py`. Plus rule (b) of section 1: about 50 breaks scripts list a suite edited here.

**New assertions** (in `board-flat-views`): the View group has exactly Focus and 3D; a device with `cm-board-view`
= `table` opens Focus and the key reads `focus` right after load; no `.cm-board-table` and no `[data-layout=grid]` in
the document; a Boards tile pressed twice leaves the view as it was. **Watched red by:** putting the Table entry back
in `VIEWS`; removing the kept-view line.

### Docs

Living documents that state the Table view: `AGENTS.md` (`:320` and "Every Play view (Table, Focus and 3D...)"),
`.claude/skills/visual-acceptance/SKILL.md:39`, `docs/ui-lane/token-art-contract.md:53`,
`docs/playtest-harness.md:111` and `:146` to `:148`, `docs/card-states.md:137`,
`docs/play-overhaul/INSTRUCTIONS.md:48`, and the suite descriptions at `README.md:1249`, `:1298`, `:1308`. Dated
plans and `docs/ACTIVE.md` are archives: not edited.

---

## 4. Piece B (ROB-674): the look

Four changes, one PR.

### B1. Short cards on the battlefield (ask 9)

**What Rob sees:** every card on a battlefield or in a lands row, on every mat, in Focus, 3D and on the phone, ends just
under its type line: the name, the picture, the type line, with power and toughness over the bottom right corner.
Rows are about a third shorter. Pressing or hovering a card still shows the whole card. Piles, the hand, the stack,
the inspector and pop-ups keep the whole card.

**One number, in one place:** `--card-keep: .635` on `.cm-board` (the share of a card's height kept), and from it a
battlefield card's height per width, `1.4 * .635 = .889`. A tapped card is turned 30 degrees, so a row of them needs
`0.5 + 0.866 * (height per width)` card widths: **1.72 today, 1.27 with the cut.**

| Where | Today | Becomes |
|---|---|---|
| `crankmagic-stage.css` (new rules) | the trial's two rules | the same, written from `--card-keep`, for `.cm-mat [data-card-section] .cm-bcard` in the stage **and on the phone board** (`.cm-phone-battlefield`; it has no `.cm-stage-region`, so the trial did not cover it) |
| `crankmagic.css:3456` `.cm-bcard` | `aspect-ratio:5 / 7; border-radius:6% / 4.3%` | stays the default everywhere else; the short card needs its own corner radius (4.3% of a short height is too flat: about `6% / 6.8%`) |
| `crankmagic-stage.css:996` `.cm-land-stack` | `height:calc(var(--bc)*1.4)` | the short height. **Without this a row with a stack of identical lands stays tall**, because `fitCardRows` takes the tallest child. Check `.cm-land-count` (`:1000`) still sits clear of the cards |
| `crankmagic-stage.css:696` `--land-turn` | `calc(var(--bc)*.35)` | re-derive for the short card (a tapped short card needs about .38 of a width beyond its height) |
| `crankmagic-board.js:1412` `zoneMetrics` | `row = Math.ceil(bc * 1.72 + 4)` | 1.27 |
| `crankmagic-stage.js:371` | `rows = ... / 3.44` (two rows of 1.72); the `84` beside it allows for two labels | 2.54; the label allowance goes with B4. `piles = ... / 1.4` beside it **stays**: a pile is a whole card |
| `crankmagic-stage.js:367` `--rear-card` (Focus's small boards) | `(height - 16) / 3.6` | re-derive (two short rows and the divider) |
| `crankmagic-stage.js:354` `--rear-card` (3D), `:356` `--stage-card` (3D) | `(height - 28) / 4.8`, `(height - 64) / 5.5` | **read what each divisor encodes first.** Default for this PR: leave 3D card widths as they are, show the freed space in the screenshots, and let Rob say whether 3D cards should grow into it |
| `crankmagic-stage.css:841` to `:844`, `:672`, `:1018`, `:680` | `--bc * 1.72`, `--bc * 1.4`, label allowances of 100px and 48px | each read and decided by what it sizes: a battlefield row takes the new number, a pile or the hand does not |
| phone field and lands | `min-height:130px` / `120px` (`crankmagic-stage.css:682` to `:683`, `:799`) | re-derive, or the phone's rows keep their old height |

There are about 22 `1.4` or `7 / 5` patterns in `crankmagic-stage.css`, 16 in `crankmagic.css`, 6 in
`crankmagic-board.js`: the table above is the ones found; grep and read the rest. `--pile-row`
(`crankmagic-stage.css:1869`) stays `7 / 5`.

* **Marks never sit on power and toughness.** `.cm-bcard-pt` is at the bottom right and `.cm-bcard-marks` at the
  bottom left; on a 73px card a counter's mark ("0 stun") already runs under the "2/2" today. With less height it
  shows more. The marks get a width limit (the card less the P/T badge) and stack upward when they do not fit.
* **Dragging.** A hand card being dragged keeps the whole card. A battlefield card being rearranged uses the
  browser's own drag image, which is the element as drawn: it will be the short card. Accepted.
* **Frames that are not the usual one** (sagas, planeswalkers, battles, split cards, full-art lands and tokens) are cut
  at the same line and will look cut. Accepted: the whole card is one press away. Do not special-case frames.
* **A card is no smaller than today anywhere.** In Focus the height cap on a card's width (`--bc-cap`,
  `crankmagic-stage.js:374`) rises where rows, not piles, were the limit: report card width before and after at the
  four sizes.

**Suites that assert 5:7 on battlefield cards and are rewritten to the new shape (not loosened: the new number, the
same tolerance):** `tests/table-board.mjs:1317` ("every card is 5:7"), `:1950`, `:447`;
`tests/board-r4-caption-fit.mjs:56`.

**Proof:** new `tests/board-short-cards.mjs`, in Focus and 3D at 1920x1080 and 1280x720, and on the phone board at
390x844: every battlefield and lands card's layout box is 0.889 tall per width (within 0.01) and its picture is
anchored to the top; a stack of identical lands is the same height as a single land; every pile and hand card is 1.4;
a card with marks and power and toughness has the two not overlapping; no card crosses its zone's edge; the scroll
numbers are no higher than before the change; pressing a short card opens the whole card. `board-card-sharpness` stays
green (the picture is drawn at the same width). **Watched red by:** `--card-keep: 1`; the land stack at 1.4.

### B2. The 3D default angle (ask 8)

**What Rob sees:** 3D opens looking more nearly straight down, as in his reference; Camera's Reset returns to it.

* `crankmagic-board.js:426`: `TILT_DEFAULT` 40 becomes **52** (or Rob's pick from the renders at 40, 52 and 62), and
  `TILT_KEY` becomes `"cm-board-tilt-v5"`. The key changes because every device that ever moved the slider, Rob's
  included, has an angle kept under v4 and would never see a new default. A kept v4 angle is dropped once; say so in
  the PR. `board-camera-reset` (`:4837`) also removes `"cm-board-tilt-v4"`.
* The key is also written by the drag on empty ground (`:4672` to `:4689`) and the slider (`:4697`): both follow
  `TILT_KEY`, so nothing more to change there; check it.
* The slider's value is not the camera's angle: `cameraTilt()` scales it by the backdrop's floor
  (`CrankStage.floorTilt`, `crankmagic-stage.js:146`), so 52 is about 32 degrees on the default backdrop and a little
  more or less on the others. Check the hand's fan and the near edge of the table on every backdrop at 1280x720.
* `geometry()`'s own default (`tilt = 40`, `crankmagic-stage.js:24`) is in camera degrees and is what unit tests pass
  explicitly: leave it.

**Proof:** **every 3D suite that opens with nothing kept now runs at the new angle, so the whole 3D set is run, not a
handful.** Suites that set the v4 key (`board-3d-camera`, `board-babylon`, `board-card-sharpness`,
`board-hand-table`) must set v5, or they silently stop steering the camera and still pass. `tests/table-tabletop.mjs:406`
expects `'40'`. Add to `board-3d-camera`: nothing kept shows the slider at the default; only a v4 angle kept shows the
default; Reset returns to it. **Watched red by:** restoring 40; restoring the v4 key.

### B3. History text on the mat (ask 4)

**What Rob sees:** the History on the Focus mat reads smaller and shows more of each line and more lines.

* `crankmagic-stage.css:1824` (the list rule; `:1823` is the heading's): lines from
  `clamp(10px, calc(var(--bc) * .2), 13px)` to a top of **11px**, never under 10px. (The heading word goes in B4.)
* `historyBand(6)` (`crankmagic-board.js:1531`) renders six lines into a pane with room for about twice that at
  1920x1080. Render **up to 12** (a cap, not a fit to the pane); the list scrolls inside its pane, which the standing
  rule allows. `tests/table-board.mjs:362` reads these rows: check it.
* The History module in the side drawer (`crankmagic-stage.css:1091`, 15px times the text-size setting) is **not**
  changed: his message is about the mat. See Open points.

**Proof:** in `board-short-cards` or `board-history-full`: the mat's History lines compute to 11px at 1920x1080 and to
no less than 10px at 1280x720; `a11y-board`'s contrast and size checks stay green. **Watched red by:** 9px.

### B4. Static labels (ask 6)

**The rule:** a word is static when it never changes with the game: a zone's name, a heading, an empty-state sentence.
Static words leave the screen and stay in the accessible name. A number or a name that changes with the game stays.

| On screen today | Where | After |
|---|---|---|
| "No permanents yet." | `.cm-board-empty`, `mat()` `:1526` | not seen, still read (the visually-hidden pattern `crankmagic-stage.css:1887` already uses for the small boards) |
| "Out of the game." | the same element | **stays seen**: it is the seat's state, not a label |
| "Creatures · n", "Artifacts & enchantments · n", "... with other players" | `.cm-board-group > h3`, `:1519` | the `h3` goes; the words become the group's `aria-label` (`role="group"`) |
| "Battlefield", "Lands · n" | `.cm-mat-label`, `:1526`, `:1528` | hidden in the stage today by `display:none` (`crankmagic-stage.css:203`), **which also removes them for screen readers**: the two zones get an `aria-label` and the `i` goes; hidden on the phone board too |
| "Your hand · n", "<name>'s hand · n" | `.cm-stage-hand-label`, `stageHand()` `:1851` | the button stays (it hides and shows the hand) and shows a chevron and the count; `aria-label` "Hide your hand, n cards" / "Show your hand, n cards" |
| "No cards in hand" | `.cm-stage-hand-empty`, `:1858` | not seen; the tab's 0 says it; still read |
| "Command", "Exile", "Library", "Graveyard" | `pile()` `figcaption em`, `:1376` | not seen; the count stays; the figure keeps its `aria-label` and `title` |
| "History" | `historyBand()` `h3`, `:2071` | the word is not seen; the clock button stays, named "Open the history" |
| "Nothing yet." | the History's empty line, `:2078` | not seen, still read |

**Stays, because it changes with the game:** board names and life, the land-stack count ("×5 · 0 untapped"), the mana
chip, pile counts, counters, power and toughness, the turn caption.

Code that measures what B4 removes, to re-check: `zoneMetrics` (`:1413` to `:1414`, the label and heading heights),
`fitFan` (`:1935`, the hand tab's height), `fitPileCaptions` (`:1397`), and the label allowances in the B1 table. A
zone must not keep a blank strip where its heading stood.

**Proof:** `tools/board-shots.mjs` prints `words`: the letters-bearing text a person can see in those places, leaving
out "Out of the game." and a button's own glyph. **It must be an empty list** in Focus, 3D and on the phone (today's
lists are in section 2). Assert the same in `board-short-cards`, and in `a11y-board` that each zone, group, pile and
the hand tab has its whole accessible name. Suites that read these words on screen and move to the accessible name:
`a11y-board`, `board-ending-rematch`, `board-flat-views`, `board-hand-table`, `board-r4-caption-fit`,
`board-r4-shell`, `board-r4-views`, `table-board`, `table-tabletop`, `tests/uat/play-journeys.mjs`,
`tests/uat/r4-play-clearance.mjs`. (`board-seat-lifecycle` reads only "Out of the game.": unaffected.)
**Watched red by:** showing one heading again; dropping one `aria-label`.

**Breaks B moves:** `breaks-callouts-keep-up.py` (`:1526`, "No permanents yet."), `breaks-a11y-tabletop.py` (the
figcaption rule), `breaks-focus-lands.py` (`7 / 5`), `breaks-play-tabletop.py` (its text at `:41` uses
`TILT_DEFAULT`).

---

## 5. Piece C (ROB-675): Focus

### C1. The mat by any corner or side (ask 2)

**What Rob sees:** in Focus, the selected mat has a handle on each corner and along each side. Dragging one moves that
edge (or those two edges) and the opposite edge stays put. The cards reflow: a wider mat holds more cards in a row, a
taller one more rows. The size is kept on this device. A double-click on a handle returns the fitted size.

* **The model:** the mat's rectangle is kept as four insets, **each a fraction of its room** (not pixels, not
  fractions of the window), under `cm-board-focus-box-v1`. Nothing kept means today's largest 16:9 that fits, to the
  pixel. Because they are fractions, a smaller window shrinks the mat with its room and the game never scrolls.
  Smallest: 320 wide and 200 tall (under 200 a mat is `data-tight`, `crankmagic-stage.js:373`), or the room itself
  where the room is smaller than that.
* **The room** is what `flatGeometry`'s Focus branch already computes (`crankmagic-stage.js:86` to `:109`): between
  the gutters, under the others' strip (or left of their column) and above the hand. Refactor that branch to name the
  room once for both layouts, then: no box, the 16:9 fit as today; a box, the room inset by its fractions. Whether the
  others sit in a strip or a column is decided as today, from the window, before the box is applied.
* **Handles:** eight `aria-hidden` spans in the stage region, placed in `fitStage` from `stageGeom.front.quad` the
  way the 3D corners are placed today (`crankmagic-board.js:1920`; today they exist only when `stageEnabled()`,
  `:1629`): four corners (22px, as `.cm-stage-corner`, `crankmagic-stage.css:1209`) and four strips 10px thick along
  the sides. Do not call the new class `cm-stage-side`: that is the right drawer.
* **The drag:** model it on the corner handler (`:4846`): capture phase, `preventDefault`, and
  **`stopImmediatePropagation`**, because the reach drag (`:5057`) also listens in capture and Ctrl + press on a
  handle would start it. `is-resizing` on the region, `fitStage(host)` on each move (not `draw()`), `keep()` on
  release. Pointer pixels are divided by the flat stage's zoom before they become fractions. A corner in Focus moves
  two edges freely (no fixed proportion); the 3D corners keep theirs.
* **The strips lie over the mat's edge.** A hand card dropped on the battlefield is found with `elementFromPoint`
  (`:4559`); a strip under the pointer would be found instead. Either the strips ignore the pointer while a card is
  being dragged, or the drop reads `elementsFromPoint`. Assert a hand card dropped 5px inside each edge lands.
* **The keyboard's way (every size is a slider):** two ranges in Camera while in Focus, "Mat width" and "Mat height"
  (30 to 100 percent of the room), driving the same box (`stageSliders()` is at `:1685`).
* **Camera's Reset** ("every Camera setting back to its default", `:4837`) also clears `cm-board-focus-box-v1` and
  `cm-board-mat-side-v1` (C2).

### C2. The divider beside the piles and History (ask 5)

**What Rob sees:** a line between the battlefield and lands on one side and the four piles and History on the other.
Dragging it gives History more width (its lines stop being cut off) or gives it back to the battlefield.

* Today the Focus mat's columns are `minmax(0,1fr) var(--bc) var(--bc)` (`crankmagic-stage.css:1869`): the two pile
  columns are exactly a card wide and History spans them (`grid-column:2 / -1`, `:1822`), 156px at 1920x1080.
* New, on the selected Focus mat: the two pile columns are each `max(var(--bc), var(--side-w) / 2)`; a pile stays a
  card wide, centered in its column; History fills the width. `--side-w` comes from a fraction of the mat's width kept
  under `cm-board-mat-side-v1`: nothing kept is today's width; the most is half the mat.
* **The control is a new drag kind named `matside`. The name `side` is taken:** `crankmagic-board.js:5573` handles
  `kind === "panel" || kind === "side"` as the drawer's split, vertically, and an unknown kind falls through to
  resizing the hand (`:5582` to `:5585`, `:5598`). So `grip('matside', ..., 'vertical')` (`grip` is at `:1361`) needs
  its **own branch in each of five places**: pointer down (`:5563`), pointer move, release (`keep`), key down
  (`:5607`: Left, Right, Home) and double-click (the reset at `:5601` answers `zones` only).
* **Pointer travel goes through the mat's matrix**, as the lands divider's does (`zonePoint`, `:1434`): a mat is laid
  out larger and scaled back, so screen pixels are not layout pixels at any zoom but 100.
* The grip sits on the boundary between column 1 and column 2, the full height of the grid, 8px wide,
  `cursor:col-resize`, above the cards in the stacking order as the lands divider is (`crankmagic-stage.css:1075`).
* **Rob's sentence puts the piles and History to the left of the battlefield; in the app they are on its right.** This
  plan leaves them on the right and puts the divider on that boundary. See Open points.

### C3. Maximize (ask 3)

**What Rob sees:** a small button at the top right of the selected mat, in Focus and in 3D. Pressed, that mat takes the
whole screen under the top bar and above the hand; the other players' mats are not drawn. The hand, the drawers, the
stack, the wheel and the card inspector work as they did. The same button, now lit, is in the same corner; pressing it
puts everything back exactly. No pop-up, no veil, no Close.

* **State:** `matMax`, in memory, cleared by `setMode`. Action `board-mat-max`, class `cm-mat-max`. A real `<button>`
  with `aria-pressed` and `aria-label` "Maximize this mat" / "Restore this mat"; the symbol and words through
  `write-ui-copy`.
* **Where:** on the line that carries the board's name above the mat (`boardName`, `:1583`; `flatGeometry` already
  reserves `labelH` for it), at the right end, so it covers nothing on the mat. In 3D it is placed from the front
  mat's top right corner in `fitStage`, like a handle.
* **Focus:** the others' strip is not laid out and its elements are not displayed; the room is the whole stage (left
  to the open left drawer or the edge, right to the open right drawer or inspector, top under the action pop-up,
  bottom at the hand's tray); the kept box is ignored and the eight handles are hidden; the two dividers still work.
  The stage's zoom and pan are set to 100 and 0 while maximized and put back after, and are not kept while maximized.
* **The turn box** (top left) would lie over the mat's corner. The existing rule already handles it: where the mat
  starts above the box's foot, the mat starts to its right (`bigPad`, `crankmagic-stage.js:91`). Recommended on top:
  maximizing shows the box's life list shut and restoring shows it as it was. **`lifeShut` is kept on the device**
  (`cm-board-life-shut`, `:144`, `:4238`): maximize must not write it. Use an override that lasts while maximized.
* **3D:** the others' mats leave the table and the selected mat takes all of it: `geometry()` gets a `solo` option
  (`rear: []`, the front surface from the top margin to the foot; `crankmagic-stage.js:59` to `:61`). The camera stays
  where the player had it. `place()` skips a missing `g.rear[i]` and would leave the old transform on screen, so the
  rear elements are not displayed; the `rearMin` pass (`crankmagic-board.js:1913` to `:1919`) is skipped.
* **Choosing another seat while maximized** (the Boards drawer, Rotate, "My board") maximizes that seat's mat.
* **What points at a mat that is not drawn.** Targets, combat arrows and callouts can end on another seat's mat.
  Settle this before building, by trying it: (1) a question that offers a card on another seat's mat must still be
  answerable while maximized, from the question's own list in the pop-up or the Actions drawer; (2) an arrow or callout
  whose other end is not drawn is not drawn. If any question can be answered **only** on another seat's mat, maximize
  turns itself off for that question and says so (a live region), and that is told to Rob. "Everything works as it
  did" is proven by these named cases, not claimed.

### Proof

New `tests/board-mat-resize.mjs` and `tests/board-mat-maximize.mjs` (both names are free). Every test here starts from
clean storage.

* Resize: with nothing kept the mat's rectangle equals the number recorded before the change (935 x 526 at 1920x1080);
  each of the eight handles moves only its own edges, by the pointer's travel (within 2px at zoom 100, and in
  proportion at zoom 150); dragged far past the room, the mat stops at the room and the scroll numbers are 0; the mat
  never overlaps the hand's tray or the others' boards; a wider mat holds more cards per row; kept across a reload; a
  double-click restores; **Reset restores the 16:9 fit**; by hand, `elementFromPoint` at each handle's center is the
  handle and 20px inside the edge is the card or zone there; a hand card dropped 5px inside each edge lands.
* **Sizes are sliders:** each of the two Camera sliders dragged to its smallest and its largest at 1400 wide: the mat
  is legible (no text under 10px, no card under the size at which its badges stand down) and inside its room. Not on
  the phone: these controls are desktop only.
* Divider: at zoom 100, 120px of drag is 120px of History width (within 2px) and the same off the battlefield column;
  it stops at both limits; arrows and Home; a double-click resets; kept; the piles stay a card wide; the drawer's
  split (the existing `side` kind) still works.
* Maximize: the button's name and pressed state; maximized, the mat's edges are within 10px of the stage's bounds
  above; the others' mats are not displayed; a hand card is hit-testable and its offer opens; a drawer opened over it
  narrows the mat to the drawer; another seat chosen is the one maximized; the named cases of "what points at a mat
  that is not drawn"; pressed again, the mat's rectangle, zoom and pan equal what they were and `cm-board-life-shut`
  is unchanged; a change of view clears it; the scroll numbers are no higher than before; `a11y-board` runs with it
  on.
* **Nine suites were found reading the shape of Focus's mat** (`board-flat-views`, `board-graphics`,
  `board-r4-input`, `board-r4-shell`, `board-r4-views`, `table-board`, `table-lobby`, `table-tabletop`,
  `wireframe-conformance`; the reviewer's list, and two of them hold no literal 16 / 9, so read how each pins it).
  They stay true with nothing kept. Run them all.
* **Breaks C moves:** `breaks-monarch-board.py`, `breaks-phone-upright.py` (`:1676`), `breaks-play-shared-shell.py`
  (`:1677`), `breaks-play-adoption.py`, `breaks-play-ui.py`.
* **Watched red by:** ignoring the box in `flatGeometry`; removing the clamp to the room; laying the strip out while
  maximized; keeping zoom while maximized; writing `lifeShut` from maximize.

---

## 6. Piece D (ROB-676): the 3D table by its sides

**What Rob sees:** the 3D table has a handle along each side, beside its four corners. The left and right sides make
the table wider or narrower; the near and far sides make it longer or shorter; the side opposite the one held stays
where it is. Corners still make the whole table larger or smaller.

* **Length exists:** `camera.reach` (Ctrl + drag, the ↕ slider; `crankmagic-board.js:5040` to `:5135`, kept under
  `cm-stage-reach-v1`). The near side's handle is the same measure without the Ctrl key. The far side changes the same
  measure and then pans so the near edge stays under the same screen point (the corner handler does this with
  `CrankStage.pick` and `panBy`, `:4853` to `:4861`).
* **Width is new:** a `span` option of `geometry()` (`crankmagic-stage.js:24`), 0.5 to 2, default 1. The plane is
  `w * span` wide and centered; the screen's center stays `w / 2`. Return `planeWidth`. **Read
  `crankmagic-stage-tables.js` first** (it builds the table's mesh from `width: g.width / unit`; neither the planning
  session nor its reviewer read it).
  * Readers of the plane's width that change: `world`, `quad`, the rear and front rectangles (`:58` to `:61`), the pan
    limit (`:35`), `unproject`; in `paint`, the table mesh and its cache key (`:387` to `:412`); `aim()` (`:448`, the
    head look, divides by `g.width / 2`); `planeOf` (`:513`); `diagnostics` (`:521`, `:531`); `panBy`
    (`crankmagic-board.js:4710` to `:4713`).
  * Readers that are the **screen's** width and must not change: `crankmagic-stage.js:391` (the engine's size) and
    `:409` (the projection's aspect).
  * While a width drag is live, scale the mesh (as depth is scaled by `root.scaling.z` today) and rebuild it on
    release, as length does.
  * Kept under `cm-stage-span-v1`; a "↔" slider beside "↕" in Camera; `board-camera-reset` clears it; a double-click
    on a side returns that side's measure.
* **At `span` 1 and `reach` as kept, every number `geometry()` returns is what it returns today.** That is the first
  assertion written, before any handle.
* **Handles:** four strips along the edges of `stageGeom.quad`, each rotated to its edge (the left and right edges
  slant), 10px thick, under the HUD's overlays, beside the four corner spans (`stageView`, `:1629`; placed at
  `:1920`). `stopImmediatePropagation`, as in C1. The near edge runs behind the hand's fan in the middle: the strip
  must be reachable at both ends; hit-test it.
* Maximize in 3D (piece C) and these handles: the handles are hidden while maximized.

**Proof:** new `tests/board-table-sides.mjs` (the name is free), and unit cases in `table-tabletop`: `span` 1 is
identical to today (every field); `span` 1.2 widens the quad's near edge by 20% (within 1px) and leaves its depth;
dragging the right side moves the right edge with the pointer and the left edge's midpoint by under 2px; the near side
equals the Ctrl + drag; the far side leaves the near edge's midpoint under 2px; limits hold; kept; **each slider at
its smallest and largest at 1400 wide: the table and its cards are inside the window and legible**; Reset;
double-click; by hand, each strip is the element at its own midpoint and a card near the edge is still the card.
Stay green (they compare the drawn quad to the DOM's): `board-3d-camera`, `board-babylon`, `board-graphics`,
`board-hand-table`, `board-r5-visual` (it reads the corners), `table-camera-layout`, `table-tabletop`,
`tests/uat/play-e2e`. **Breaks D moves:** `breaks-play-tabletop.py` (`crankmagic-stage.js:59`),
`breaks-play-adoption.py` (`crankmagic-stage.js:405`). **Watched red by:** ignoring `span` in `quad`; dropping the pan
that holds the opposite side.

---

## 7. Open points for Rob

Each piece proceeds on the recommendation unless he says otherwise. Each is shown to him as a render, not as a
description (his standing ask: explain a choice by what he sees).

| # | Question | Recommendation |
|---|---|---|
| 1 | Which 3D angle is the reference's? | Tilt 52. Renders at 40 (today), 52 and 62 are ready. |
| 2 | Removing Table touches about 55 files (45 suites). Do it first, or merge the new look first? | First: everything after is then proven in two views. |
| 3 | A device that kept Table: Focus or 3D? | Focus (the other flat view). |
| 4 | Do pile names ("Exile", "Library") count as static labels? | Yes: counts only, names on hover and for screen readers. |
| 5 | "Out of the game." on a mat | Stays: it tells you something. |
| 6 | The hand's tab with its words gone | A chevron and the count; it still hides and shows the hand. |
| 7 | "The history font is too big": the mat only, or the drawer's History too? | The mat only (13px to 11px); the drawer follows the text-size setting. One render of the drawer at 13px goes with B's screenshots so he can say. |
| 8 | With shorter cards, should 3D cards grow into the freed space? | Not in B: same width, show him the space, then decide. |
| 9 | His sentence puts the piles and History left of the battlefield; they are on the right. Move them? | No: leave them right, put the divider on that boundary. |
| 10 | Maximize in 3D: the mat takes the whole table (camera as it was), or the camera also flies in to frame it? | The whole table, camera as it was: simpler, and the wheel still zooms. |
| 11 | Maximize and the hand | The hand stays; its tab hides it for more room, as today. |
| 12 | The phone board | Short cards and no static labels there too. Resize handles, the divider and maximize are desktop only. |

---

## 8. Risks, and what answers each

* **Piece A is the largest cost** (about 55 files). It is deletion and one-entry list edits, alone in its PR, and
  said to Rob up front (open point 2).
* **The cut shows more of an old defect:** marks under power and toughness on small cards. B1 fixes it and asserts it.
* **A constant missed** leaves a row too tall (wasted space) or too short (a tapped card clipped). B1's table is the
  ones found; the suite asserts no card crosses its zone and that a land stack is a single land's height; look at a
  tapped row and a stacked-lands row in every screenshot.
* **Odd frames look cut.** Accepted and stated.
* **3D: the selected mat scrolls 18px inside itself today**, before any change. Find out in B whether that is a real
  overflow against the standing rule or an artifact of measuring a tilted mat; fix it if it is cheap, otherwise file
  it and say so. Do not let B make it larger.
* **Seen while measuring, not part of this ask:** the document under the fixed board is taller than the window (190px
  at 1920x1080, `scroll.page`), and the phone board scrolls by design (`scroll.board` 461 at 390x844, "scroll to
  explore"). The board itself does not move. Mentioned so the numbers are not mistaken for a regression.
* **Every 3D suite runs at a new angle** after B2. Run the whole 3D set; expect pixel and position expectations to
  move in suites that never mention tilt.
* **A kept camera angle is dropped once** (the tilt key moves to v5). Intended; stated in B's PR.
* **The 3D width (`span`) is the one piece of new geometry.** It is guarded by "identical at 1" before anything else
  is written. If it proves stubborn, D ships length on both ends first and width as a follow-up issue; say so rather
  than widening the PR.
* **Maximize hides what a question may point at.** C3 names the cases to try first and the fallback.

---

## 9. Not in this plan

Moving the piles to the left of the battlefield; a camera that flies in on maximize; frame-aware cutting of sagas and
planeswalkers; resize handles, the divider or maximize on the phone board; any change to the hand's cards, the stack,
the drawers' own text size, or to `game/**` and `cloud/**`. Each is a new issue if Rob asks for it.

---

## 10. What was verified, and how

* **By running:** the measurements of section 2 (`tools/board-shots.mjs`, and the trial stylesheet) in Focus, 3D and on
  the phone board; `node tests/feature-wiring.mjs` (129 checks) and `node tools/data-inventory.mjs --check` with this
  file and the tool in place.
* **By reading, twice** (the planning session, then an independent reviewer that was given the plan and the code, not
  the conclusions): every `file:line` above, the arithmetic (1.72, 3.44, 1.27; Tilt 40 and 52 in degrees), the list of
  `mode === "table"` sites (none missed), the suites that choose the Table view, the breaks scripts per piece, the
  drag kinds, the docs.
* **Not verified:** nothing in sections 3 to 6 has been built. `crankmagic-stage-tables.js` was not read. The "about
  50" breaks scripts that list an edited suite is an estimate. The reference's angle is measured from a small image.
