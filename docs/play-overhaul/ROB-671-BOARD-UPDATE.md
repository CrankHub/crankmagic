# ROB-671: the board update (execution plan)

**Asked by** Rob, December 21, 2026. His words are quoted in full on ROB-671. **Written** the same day by the planning
session, for the session that builds it. **Status:** plan only; the commit that adds this file changes no app code.
**Reviewed:** an independent pass checked every anchor and claim below against `main` at `8778ca627`; what it found is
folded in, and section 10 says what was and was not verified by running. **Changed December 22, 2026:** piece D is now
the open surface (section 6), it is built first, and the order of the pieces follows the objective below.

**The objective** (Rob, December 22, 2026): "Let's prioritize getting to the objective which is an enjoyable, open
play surface screenwide." Everything in this plan is ordered by how directly it gets him that. The surface itself is
piece D1; piece B gives it its look (short cards, the angle, no static labels). The default, the fallback for machines
without a graphics card and a motion switch (D2) come after he has played on it. Focus's handles (C) and the removal
of the Table view (A) do not serve the objective and go last.

Rob's first brief: "what will look like a significant update, but should not be as significant of a lift." Nine asks,
and a tenth that replaced the seventh:

| # | Ask (short) | Piece | Built |
|---|---|---|---|
| 10 | 3D has no table: the boards lie on a landscape that tilts with the camera, with a stream, trees and motion; an open play surface across the screen. | D1 (ROB-681) | first |
| 9 | A card on the battlefield is cut just below its type line: about a third less tall. | B (ROB-674) | second |
| 8 | 3D opens at the camera angle of his reference: nearer top-down. | B | |
| 4 | The History text on the mat is smaller. | B | |
| 6 | Static labels come off the mat and the hand. | B | |
| 10 | The landscape for every device: the default, a still where there is no graphics card, a motion switch. | D2 (ROB-682) | third |
| 2 | Focus: the selected mat is resized by any corner or side. | C (ROB-675) | fourth |
| 5 | Focus: the divider beside the piles and History drags. | C | |
| 3 | A maximize button: the selected mat fills the screen; a state of the view, not a pop-up. | C | |
| 1 | The Table view goes. | A (ROB-673) | last |
| 7 | 3D: the table is resized by its sides as well as its corners. | withdrawn (ROB-676, canceled) | |

**Ask 7 is withdrawn.** Asked on December 22, 2026 whether the landscape should be written in "in place of piece D
(resizing the table by its sides)", Rob said: "Write it in". With no table there are no table sides. If the rooms and
their tables stay as choices (open point 13) and he wants their sides to drag, ROB-676 is reopened as written; its
section is in this file's history at commit `a397b2ce6`.

**The honest size of it.** B is mostly stylesheet and C adds handles to geometry that already exists. **Two pieces are
not small.** D1 is new drawing code: about 330 lines ported from a trial that was built and measured (section 6), one
new served file, a new mode of `geometry()`, and a render loop where the stage has none today. Piece A is simple code
(deletion) but about 45 suites choose the Table view, most in a loop over the three views, so it touches about 55
files; the edits are mechanical (drop one entry from a list), not design. Both are stated here so nobody is surprised
by the PR.

**The reference.** Rob attached a screenshot of another card game's battlefield: a table seen from nearly overhead, each
card on it cut short (a name bar, the picture, power and toughness at the bottom right, no rules text), piles at the far
right. It is another company's screen. It is described here in words and is **never committed** to this public
repository, pasted into a PR, or used as a fixture (`AGENTS.md`, the Mobbin and Jam rules). We take two generic things
from it, the card cut and the camera angle, and nothing of its look.

---

## 1. How this runs

* **One loop per piece** (`.claude/skills/one-loop`): claim the sub-issue, branch, draft PR at the first commit, watch
  it, close the loop on the issue with Done / Proven by / Outstanding. The first piece built (D1) uses this branch,
  `claude/map-card-ui-redesign-ee8ac6` (the name the desktop app assigned; say so in the claim comment, since it is
  not `<agent>/<rob-key>-<topic>`), and its draft PR, CrankHub/crankmagic#1087: retitle the PR for ROB-681 when D1's
  first commit lands (it was opened for piece A, which is now last). Each later piece is cut from `main` after the
  one before it merges, as `claude/rob-<key>-<topic>`.
* **The repository is `CrankHub/crankmagic`** (moved November 2, 2026; `one-loop` and `AGENTS.md` still print the old
  path). In the desktop app there is no `subscribe_pr_activity`: the PR is bound and watched with the app's own PR
  tools.
* **One at a time, in the order D1, B, D2, C, A** (the objective, above). All five change `crankmagic-board.js` and
  `crankmagic-stage.css`, so none overlaps another.
  * **D1 first:** it is the objective, it touches only the 3D view, and with a room chosen it changes nothing, so no
    existing suite moves.
  * **B second:** it is the surface's look. Until it merges, cards on the landscape are whole cards.
  * **D2 third:** making the landscape the default moves every 3D suite that opens with nothing kept; that cost is
    paid once Rob has said the surface is right, not before.
  * **A last, and what that costs:** the Table view is still there while B and C are built, so B's rewritten
    assertions (the short card's shape) run in three views, not two, and A then deletes a third of them. B must keep
    the Table view's assertions true; C does not touch that view. The cost is accepted to reach the objective sooner.
* **Lanes.** The board's files are the Play lane's ("Codex · Play"); this is a Claude session Rob opened for the work,
  and each PR says so. Three kinds of file here belong to other lanes and are touched only as far as this ask needs,
  named in the PR: `crankmagic.css` (Workshop's; the board's own rules live in it: `.cm-board`, `.cm-bcard`, the Table
  view's styles), `.claude/skills/visual-acceptance/SKILL.md` (it names the three views), and `AGENTS.md` and
  `README.md`. Never `game/**` or `cloud/**`: nothing here needs a new view field.
* **The first thing Rob sees, inside 30 minutes of starting:** the landscape running in his own browser from the
  trial (section 6 says how to start it), with the two questions that are his to answer first: is his space wide and
  open enough (open point 14), and which 3D angle (open point 1). Building D1 goes on while he looks.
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
  2. **Asset versions:** bump the `?v=` of each changed served file on every page that names it, and in
     `crankmagic-sw.js` where it is listed, then the worker's own version in `crankmagic-app.js`; *then*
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

#### A as built (December 24, 2026)

Built on `claude/rob-673-table-view-goes`, stacked on piece C's branch (C and D2 were waiting for Rob's word when A
began). As the plan above says, with these differences and additions. Each is in the PR.

* **What Rob sees.** Camera's View group has two buttons, Focus and 3D. A device that kept Table opens Focus, and the
  kept view is rewritten to Focus at that load, so it is Focus from then on. Nothing else in Focus or 3D changes.
* **A board pressed again in the Boards list.** It used to give the focus back by returning to the Table view. There
  is no such view to return to, so it gives the focus back to your own board and leaves the view as it was, in Focus
  as it already did in 3D. The plan did not say; this is the nearest thing to what the press did.
* **The mana and land-drop reminder** ("0 mana open · land drop used", under your Lands) was drawn, on a desk, in the
  Table view alone: 3D and the boards behind Focus's hide it, and Focus's own mat is drawn without it. With Table gone
  the Resources module in the Stack drawer says it, and the phone still draws it. Focus and 3D are left as they were;
  whether Focus should show it is Rob's call (section 7).
* **Deleted.** `crankmagic-board.js`: the Table entry of `VIEWS`, `tableMax` and its button and action, the rows'
  share and its drag (pointer and keyboard), `gridSlots`, the corner fan (`CORNER`, `areaOf`, `fan`), the painted
  sea's start and stop, `fitTableCardRange`, `mat()`'s `focusButton` option. `crankmagic-stage.js`: `flatGeometry`'s
  `mode` parameter and its whole grid branch, the grid half of `placeFlat`, `grid` in `diagnostics()`.
  `crankmagic-stage.css` and `crankmagic.css`: 54 rules and 11 selectors for `[data-fit=table]`, `[data-view=table]`,
  `.cm-board-table`, `.cm-board-slot`, `.cm-stage-max`, `.cm-board-rowbar`, `.cm-board-fan`, `.cm-board-sea` and
  `.cm-stage-flat`. `.cm-board-tabletop` is 3D's and the older layout's class, not the Table view's: untouched.
* **Left in place, already dead before this piece:** the `.cm-board-pie` rules (the old center dial) and the
  `.cm-board-stage` rules; no script draws either. Removing them is a cleanup of its own. `identityFan` in
  `crankmagic-seat-art.js` and `crankmagic-sea.js` are not dead: `crankmagic-game.js` and `crankmagic-table.js` still
  use them. Only the Play board's use of them went.
* **Tools.** `tools/lag-probe.mjs` measures 3D and Focus. `tools/board-fixture.mjs` is deleted: it waited for an
  element the board stopped drawing long ago, and `tools/board-shots.mjs` does its job.
* **Tests.** About 55 suites chose the Table view. Each now reads Focus (or 3D) where the behavior is still there; an
  assertion about the grid itself is retired with it. Both lists are in the PR, by name. New, in
  `tests/board-flat-views.mjs`: the View group is exactly Focus and 3D; a kept `table` opens Focus and reads `focus`
  right after the load; nothing of the grid is in the document in either view; a Boards tile pressed twice gives the
  focus back and leaves the view, in Focus and in 3D. `game/tools/batch/breaks-rob-673.py` breaks each.
* **Found on the way, not fixed here.** With three seats at 1440 wide, a board behind Focus's has a card whose first
  row runs about 2px past the foot of its zone. The check that found it read the Table view's boards; it reads the
  board looked at now. `tests/uat/play-journeys.mjs` stops mid-game, before its views, on this branch as on main, so
  its edit for this piece has not been run.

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

#### B as built (December 23, 2026)

Built on `claude/rob-674-board-piece-b` as the plan above says, with these differences and additions. Each is in the PR.

* **Files.** `crankmagic-board.js`, `crankmagic-stage.css`, `crankmagic-stage.js`, `tools/board-shots.mjs`; the suite
  `tests/board-short-cards.mjs` and its breaks, `game/tools/batch/breaks-board-short-cards.py` (19, each watched red).
* **B1, the cut.** `--card-keep: .635` on the board, with `--card-tall` (a card's height in widths) and `--card-row` (a
  row of turned cards in widths: 1.27 cut, 1.72 whole) derived from it, and read by the stage and the fit pass, so the
  cut is one number. A battlefield card is 73 by 65 in Focus at 1920x1080 (it was 73 by 102) and 132 by 117 in 3D (132
  by 185). Card widths did not change in this piece.
* **B1, marks.** Side by side where both fit; where they do not, the marks stand on the power and toughness badge's
  top edge, measured (`fitCardMarks`). On a card too short even for that (50 by 44 in Focus at 1280x720) the badge is
  the one drawn on top.
* **B1, a turned card.** The plan did not say what a turned card does in a zone that scrolls. A zone clips nothing
  unless it scrolls (Rob, 2026-10-28), so a turned card's corners lie over a zone's edge as before. A lands row that
  scrolls now keeps a turn's air above its first row and shows at least as much of the next row, because a card cut
  short stands further past its cell when turned than a whole one did. One defect found while proving this, a row
  marked as scrolling before its zone had its height (it clipped its turned cards' corners in Focus at 1280x720), was
  fixed on `main` by ROB-672 with the same line, and this piece's suite holds it.
* **B1, the Table view** (until piece A removes it). Cut short, a Table board's cards are no longer held small by the
  board's height: they are as wide as their marks need (33px where they were 21px, in the game `board-r4-layout` plays). Camera's
  Cards did nothing below that size, so a card now grows with the slider above it, as a board off the stage already
  did.
* **B2.** As planned: 52, key `cm-board-tilt-v5`, a kept v4 angle dropped once, Reset clears both. Its proof is in
  `board-short-cards` (nothing kept, v4 kept, v5 kept, Reset, reload) rather than a suite of its own.
* **B3. Not built here: answered on `main` first.** ROB-672 merged while this piece was being built: the mat's
  History is now the 3D drawer's box, every line, scrolling, with its own text-size slider behind AA (8px to 20px, 13px
  until it is moved; Rob, 2026-12-23: "This history box should have the same interaction and functionality as the
  history box in 3D"). That is a later and fuller answer to "The history font is too big" than this plan's 11px, so
  this piece's smaller text, its twelve-line band and their checks were taken out at the merge.
  `tests/board-history-box.mjs` holds the box.
* **B4.** As planned. The words are in `.cm-sr-only` or in an `aria-label`: zone names on the zone (`role="group"`),
  row headings on the row's group, a pile's name on its figure with the count, "Your hand" on the tab. ROB-672 had
  hidden the mat's row headings and zone names by style; here they are out of the page and said by the zone's and the
  row's own names. A scrolling zone's "scroll to explore" name still replaces the zone's own while it scrolls and is
  put back after. An empty History box still says "Nothing yet.": it is ROB-672's box, the same one in the drawer.
* **Checks that moved, each named in the PR.** Rewritten to the new look with the same tolerance: the 5:7 checks in
  `table-board` and `board-r4-caption-fit` (a cut card is .889 of its width tall), "the complete card image is fitted"
  in `board-r3-zone-navigation` (cut from the top edge on a battlefield; a pile's whole card still fitted), the tilt
  expectations (40 to 52, a drag 32 to 44). Retargeted because what they read is gone: the label a Table row was held
  under, the hand's count read from "Your hand · n". **One ignore:**
  `board-r4-caption-fit`, 3D at 1440 wide with HUD 200% and the Actions drawer open: at Tilt 52 a far seat's header
  that already lies under the open drawer is 7px under the drawer's handle too.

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

#### C as built (December 24, 2026)

Built on `claude/rob-675-focus-mat`, stacked on piece D2's branch (D2 was waiting for Rob's word when C began, and
maximize in 3D builds on D2's layout). As the plan above says, with these differences and additions. Each is in the PR.

* **Files.** `crankmagic-stage.js`, `crankmagic-board.js`, `crankmagic-stage.css`, `tools/board-shots.mjs` (`--keep
  key=value` and `--press selector`, to photograph a kept rectangle and a pressed button); the suites
  `tests/board-mat-resize.mjs` and `tests/board-mat-maximize.mjs`, two passes added to `tests/a11y-board.mjs`, and the
  breaks `game/tools/batch/breaks-mat-resize.py` (26, each watched red).
* **C1, what is kept.** Four insets of the mat's room, each a share of it (`cm-board-focus-box-v1`, `{l, t, r, b}`),
  so a smaller window shrinks the mat with its room and nothing scrolls. With nothing kept the layout is the one it
  was, to the pixel; the nine suites that read Focus's mat pass unchanged.
* **C1, the room.** The plan said the mat never leaves its room and did not say what the room is. The fitted mat keeps
  clear of where the drawers open, which at most windows leaves it no room to be drawn out sideways at all. So a kept
  rectangle's room runs sideways to the drawers' tabs (or to a drawer that is open), from under the other boards to
  the hand. A drawer that opens narrows a mat drawn out under it, as it narrows a maximized one. Where the window is
  wide and low and the other boards stand in a column, a kept rectangle pins that column to the room's right.
* **C1, the smallest mat is 420 by 300**, or the room where the room is smaller. The plan said 200 tall. Under 300 the
  mat's two pairs of piles no longer stand a 60px card (Focus's smallest), every card on the mat shrinks, and the
  History between the piles is too narrow to read; 420 wide leaves the battlefield four cards to a line. Tried at 320
  by 240 first and seen: the History read one letter to a line.
* **C1, the cards.** A card's width was a share of the mat's width, so a mat drawn wide and low would have had cards
  too tall for it. A kept or maximized mat sizes its cards from the largest 16:9 inside it (`--mat-fit-w`): wider
  holds more cards on a line, taller more lines, and a card is never smaller than on the fitted mat of that size.
* **C1, the handles** are a mouse's (`aria-hidden`); the keyboard's way is Camera's Width and Height, which size the
  mat about its own middle. While anything else is pressed (a card carried, the board moved) the handles stand aside,
  so a card let go at the mat's edge lands on the mat; they come back once the release has been dealt with. A press on
  a handle is a press like any other to the rest of the board: History, Camera's menu and a card's menu shut on it.
  `tests/table-board.mjs` pressed the mat 3px inside its corner to shut History, with a locator's click; a corner
  handle lies there now, so the suite presses the same point with the mouse itself (an edit to that suite, named in
  the PR).
* **C2.** The drag kind is `matside`. The board sets each pile column's width on the mat's grid (`--side-col`); the
  piles stay a card wide in the middle of their columns and the History spans both. Kept as a share of the mat's
  width (`cm-board-mat-side-v1`), so it holds as the mat is drawn out. The grip is 8px wide, as the lands divider is
  8px tall, and takes the keyboard (Left, Right, Home). **The piles and History stay on the right**, where they are in
  the app; Rob's sentence puts them on the left (section 7).
* **C3, where the mat goes.** Focus: from the Actions tab to the Stack tab (a 40px gutter each side, or the drawer
  that is open), from 8px under the action pop-up to the hand's top. It does not run under the tabs to the window's
  edge. 3D: no other board is laid out, and your board runs from where they began to the foot; the stream is part of
  the landscape and then crosses your battlefield. A drawer that opens lies over 3D's board, as it always has; the
  button keeps left of an open Stack drawer and its tab. Where the turn box reaches down over the board's far left
  corner (its life list opened, or a low window), the board gives up that much of its left, as Focus's mat stands
  beside the box: `a11y-board` found a card under the open list at 1280 wide.
* **C3, the zoom and the life list.** In Focus the zoom and the view's place are 100% and the middle while it lasts,
  and what was kept comes back with Restore; a zoom changed meanwhile is not kept. The life list is shut while it
  lasts, without the kept choice being written.
* **C3, another player's mat.** The plan said a seat chosen while maximized is the one maximized, and not how it is
  chosen with the other boards not drawn. While a mat is maximized the life list's rows are buttons ("View Maya's
  board, 40 life"), the one shown pressed and underlined; the Boards list in the Stack drawer does the same.
* **C3, what points at a mat that is not drawn, as tried.** Nothing on the board draws a line from one mat to another,
  so there is no arrow with an end missing. Three questions point at another player's cards, and each was answered
  with one mat maximized: a spell's target (every legal target is a row of its pop-up, named with its player, "Hill
  Giant · Maya"), attackers (the player to attack is in the pop-up), blockers (the attacker stands in the blocks
  panel beside your creatures). So maximize never turns itself off, and no message for that was needed. A card of
  yours dragged onto another player's creature is the one thing that needs that creature's mat; its press does the
  same through the pop-up.
* **How "legible" was measured.** No text under 10px (History 8) may be smaller than the fitted mat draws it. A
  battlefield card's printed name stands in for a picture that has not loaded and is under 10px on the fitted mat
  already (12% of a 60px card); it is read like any other text, so a mat whose cards shrank fails on it.

#### C1 and C3 replaced: Standard and Max (ROB-697, December 25, 2026)

Rob, December 25, 2026: "The focus map resizing does not work well. First, I don't want a blue outline to always stay
there, only when the cursor goes to the edge. Second, there's some conflicts with existing code on the way that the
board is responsive to the drawers and the window size. I want to clean all that up and redo it clean, where there are
two modes, standard and max."

What C1 and C3 say above is history. C2 (the divider) stands. What Focus's mat is now:

* **Standard.** The mat is a rectangle in pixels (`cm-board-mat-rect-v1`, `{x, y, w, h, c}`: its left edge from the
  stage's middle, its top from the room under the others' row, its width and height, and the width its cards are sized
  from). No window size and no drawer sizes or moves it. The player sets it by any of four sides or four corners, with
  no proportion kept, from 420 by 300 out to twice the room each way (`MAT_MOST`), so past the window. With nothing
  kept it opens as the largest 16:9 of the room it first sees, and holds that for the visit; a double click on an edge,
  or Camera's Reset, fits it again. `cm-board-focus-box-v1` is removed from the device when the board loads.
* **Cards keep their size as the mat grows.** A mat drawn out holds more cards a line, at the size they had (`c`,
  `--mat-fit-w`); the zoom says how large they are seen. C1 grew the cards with the mat.
* **Zoom.** Focus zooms from 10% to 200% (`FLAT_ZOOM`; 3D still stops at 60%), and the view moves to the far edge of a
  mat larger than the window (`panMost`), by dragging the mat's cloth, the wheel, or Camera.
* **The outline.** One blue outline over the mat's rectangle, seen only with the pointer at an edge or an edge being
  dragged. Your mat's standing ring is not worn in Focus.
* **The others.** Always a row across the top, small. The column at the side is gone, with its switch.
* **Max.** The Table menu's first item, the window symbol and "Maximize" (then "Restore"). It asks the browser for
  its full screen; in Focus the mat is its whole room under the others' row at 100%, and follows the screen. Every
  board stays drawn, so C3's one-mat state, its button on the mat, the life rows as buttons and the rules for what
  points at a mat not drawn are gone. Nothing of Max is kept: the kept rectangle and zoom come back on Restore, when
  the browser leaves the full screen (Escape), and after a reload. In 3D it is the full screen and nothing else.
* **Proof.** `tests/board-mat-resize.mjs` and `tests/board-mat-maximize.mjs`, both rewritten; the breaks in
  `game/tools/batch/breaks-mat-resize.py`. `tests/board-browser-fullscreen.mjs` (ROB-696) asked that Focus's mat grow
  with the screen in the browser's full screen: it now asks that Standard's mat keep its size there, and the mat that
  follows the screen is Max's.

---

## 6. Piece D: the open surface (D1, ROB-681; D2, ROB-682)

Rob, December 21, 2026: "instead of a table on a canvas, there is no table, and the canvas is a landscape that all the
cards sit on, and the landscape, the entire landscape itself goes at this tilt"; "a stream that is running through
the canvas 80% up to the canvas, and on the top side, the 20% side of the canvas, are the other 3 players' boards, and
the active view is the bottom 80%. That stream has movement to it. Imagine little trees along the edges and the sides
on the canvas that blow slightly with the breeze periodically." December 22, 2026: "Write it in", and "Let's
prioritize getting to the objective which is an enjoyable, open play surface screenwide."

### What was tried and measured before this was written

Two trials were built on the live 3D view (recorded view 30, 1920x1080, Tilt 52) and timed. Neither is in the app.

| | With the graphics card (integrated Intel Arc, installed Chrome) | Without one (software drawing) |
|---|---|---|
| Today's board, at rest | 60 frames a second | 60 |
| The landscape as page elements (one large SVG, 578 animations) | 30 | 15 to 20 |
| The landscape drawn by the engine the board already loads (Babylon) | 60; the card busy 8.6 ms of each 16.7 ms frame | 3 |

So the engine draws it, and a machine without a graphics card needs something else (D2). The engine trial drew about
1,040 trees, 270 bushes, 630 reed tufts and 55 stones (540,000 triangles) in 14 draw calls with a 4096-pixel shadow
map, all from code: no picture or model file. At the 100% Graphics resolution the card's time was 6 to 7.6 ms.

**The headroom is thinner than the first day's number.** That table is December 21. On December 22 the same trial,
and the screen-wide layout of D1 below, were timed again on the same PC, fourteen runs of 300 frames: the median was
60 frames a second in every run, but the card was busy 9 to 16 ms of each frame (not 8.6), and in most runs one to a
few frames were skipped (the slowest frame 33 to 133 ms; on the first day none was over 18.3). Today's board, timed
between them, skipped none. The two layouts did not differ. Why the second day was slower was not found (other
programs were running on the PC). **Plan for 60 with little to spare on a built-in graphics chip**, and see the
speed proof below for what is given up first.

* **Where the trial is:** branch `claude/rob-671-landscape-trial` (commit `0bd9dd3c7`), folder
  `ui-prototypes/landscape-trial/`, with a README. It is not on `main`. D1's first commit brings the folder onto the
  piece's branch (`git checkout claude/rob-671-landscape-trial -- ui-prototypes/landscape-trial`), so the code being
  ported and the side-by-side tool travel with the PR.
* **To put it in front of Rob:** `node ui-prototypes/landscape-trial/serve.mjs`, then
  `http://crankmagic.localhost:4317/index.html?ground=engine#table?id=landscape01` in Chrome on the same computer. A
  box on the page shows frames a second and switches among today's board and the two trials.
* **It stops running once D1 edits the stage.** The trial's server patches `crankmagic-stage.js` by exact text and
  refuses to start when a line it patches has changed. From then on, start it with `--repo <a checkout of main>`.
  Delete the folder in D2, when the real thing has replaced it.
* **Not measured:** any other graphics card, battery use, the trial under any suite.

### D1 (ROB-681). The surface

**What Rob sees.** In 3D, Background has a new choice, "Meadow" (the name is open point 15). With it chosen:

* There is no table and no room behind it. The boards lie on a meadow that tilts, zooms and pans with the camera,
  because it is drawn by the same camera the table is drawn by today.
* A stream runs across, between the other players' boards and his, about a fifth of the way down the play area. Its
  water moves: light runs along it, foam gathers at the banks and behind stones.
* Trees and bushes stand along the far side and in the far corners. A gust crosses them every few seconds; their
  shadows lean with them and fall across the grass and the far edge of the boards. Cloud shadows drift.
* **His space is open and screen wide.** No table edge and no panel: a light shade with a thin line around it, the
  grass showing through. Its near edge is 96% of the screen's width and lies down under his hand; nothing stands
  between it and the sides of the screen.
* Cards, piles, the hand, the turn box and every control are what they are today, in the same places on his space.
* With reduced motion the land is there and nothing in it moves. While the tab is hidden nothing is drawn.
* With a room chosen, 3D is exactly as it is today.

**Two changes from the trial he saw, both for "open" and "screenwide":**

| At Tilt 52, zoom 100, three other seats | The trial (side margin 150) | D1 (side margin 22, near side at its longest) | Today's table (Tilt 40, nothing kept) |
|---|---|---|---|
| 1920-wide stage: his space's near edge | 83% of the width | **96%** (x 36 to 1884) | 94% |
| its far edge | 75% | 87% | 86% |
| top to bottom on screen | y 252 to 1002 | the same | y 315 to 749 |
| its size on the plane | 1620 x 913 | **1876 x 913** | 1876 x 628 |
| 1440-wide stage: near edge, size | 79%, 1140 x 720 | 96%, 1396 x 720 | |
| 1280-wide stage: near edge, size | 75%, 980 x 539 | 95%, 1236 x 539 | |

Computed with the stage's own `geometry()` carrying the trial's layout, for stage boxes of 1920x1026, 1440x846 and
1280x666 (the window less a top bar of about 54px: an assumption; measure the real boxes).

1. **The side margin goes from the trial's 150 back to 22.** The trees that stood beside his boards move out past the
   sides and into the far corners, where the perspective leaves room (the far edge is 87% of the width). His space
   gains 16% in width. Open point 14 shows him both.
2. **The near side is at its longest when nothing is kept.** The trial's renders were made with the near side
   lengthened (`cm-stage-reach-v1` at .5, which was already the most the camera allows). With nothing kept, `reach`
   is 0 and his space would end at y 712 of 1026, short of the hand. On the landscape a device that has kept no
   length starts at the longest. Ctrl + drag and the ↕ slider still shorten and lengthen it and keep the result.

His space is then 45% deeper than today's table top at rest. **His cards grow with it:** a card's width follows his
board's height (`--stage-card`, `crankmagic-stage.js:356`), so at the longest a card is 145px wide at 1920 where it
is 133 today, 145 against 104 at 1440, and 112 against 76 at 1280 (computed). Larger cards in a larger space is what
the renders show and what Rob saw; Camera's Cards slider still sets them. Say the sizes in the PR.

**Rendered December 22, 2026** (the trial with only the margin and the length changed, with the graphics card): at
Tilt 52 his space is on screen from x 36 to x 1884 and nothing of it is cut. **At Tilt 30 its near corners run past
the sides of the window and the right-hand pile is cut off.** A lower camera widens the near edge, and the longest
length is limited today only by the bottom of the screen (`reachMost`, `:31` to `:33`). On a landscape the longest
is also the length at which the near corners are 12px inside the stage's sides.

**D1 is built before piece B, so it opens at today's default angle, Tilt 40, not 52.** There the uncapped longest
puts the near corners exactly at the window's sides (computed: x 0.7 to 1919.3 at 1920; past them at 1440), so the
cap above is what D1 runs on from its first day, and the corner handles depend on it. Screens for Rob are made at
Tilt 40 (what he gets when D1 merges) and Tilt 52 (what he gets after B).

**Code.**

1. **A new served file, `crankmagic-stage-land.js` (`root.CrankLand`),** ported from the trial's `engine-ground.js`
   (331 lines). Loaded after `vendor/babylon.js` only when a landscape is chosen (`load()`, `crankmagic-stage.js:220`
   to `:224`, is the pattern: `script('crankmagic-stage-tables.js?v=4', ...)`).
   * The interface mirrors `CrankTables.build`:
     `CrankLand.build(B, scene, id, {width, depth, cy, streamY, streamWidth, quality})` returns
     `{time(seconds), info(), dispose()}`. `info()` gives counts (plants, triangles, draw calls, shadow map) for
     `diagnostics()` and the suite. `dispose()` puts back the two lights and the fog it changed (the trial does).
   * What comes across as measured: the ground as a `StandardMaterial` with a material plug-in that paints the meadow
     in the fragment shader; the plants as thin instances with wind in the vertex shader; `ShadowDepthWrapper` on the
     plant materials so shadows sway with them; one PCF shadow map; the stream as a `ShaderMaterial`; the motes as one
     `ParticleSystem`; linear fog to the region's haze color.
   * What does not come across: the trial's globals (`__T`, `__trialPaint`, `__trialStep`), its address switches
     and its readout. The layout numbers come from `geometry()`; one unit is 50 plane pixels, as in `paint()`.
   * **Placement changes** (item 1 above): no plant stands on the plane between its left and right edges on the near
     side of the stream. Bands: the far wood, the far corners, the strips outside the plane's sides, the banks
     (reeds, stones). Keep the trial's counts as the budget: **at most 20 draw calls and 600,000 triangles.**
   * It is registered where the stage's other files are: `tools/release-pages.mjs:71` and `:75` (Play's lists) and
     `tests/release-pages.mjs:180` to `:181` (release tooling: find its lane in `AGENTS.md`'s table and name the
     edit in the PR); `tools/feedback-triage.mjs:37`, which lists the Play lane's files by exact name (without the
     new name, feedback about it is routed to Workshop). `tests/asset-versions.mjs` follows a quoted
     `name.js?v=1` from a page through the scripts it names, so the literal in `load()` and `--update` are all it
     needs. `crankmagic-sw.js:27` does not precache the tables or paint files, so the land file needs no entry.
   * **The stage script's own version moves** (`crankmagic-stage.js?v=48`): in `index.html:89`,
     `crankmagic.html:89` and `crankmagic-sw.js:27`, and then the worker's own version in `crankmagic-app.js`
     (`AGENTS.md:90`, "Asset versions").
2. **`crankmagic-stage.js`.**
   * **The catalog** (`:147` to `:150`): a `LANDS` list declared **before** the `backdrops:begin` marker
     (`tools/stage-backdrops.mjs` rewrites what is between the markers), `[{id: "meadow", name: "Meadow", land:
     "meadow"}]`, and `backgrounds: [...BACKDROPS, ...LANDS]`. **After the rooms in D1**, so `backgrounds[0]`, which
     is the default (`:243`, `crankmagic-board.js:432`), does not change. **One existing assertion is edited:**
     `tests/board-graphics.mjs:32` matches the text `backdrops:end */` followed by
     `const appearances = Object.freeze({backgrounds: BACKDROPS,` literally; its pattern takes the new spelling,
     still proving the tool rewrites only between its markers. Name it in the PR as an assertion edit.
     `board-graphics` (`:109`, `:129`) reads `backgrounds[0].video` and `board-r5-visual:157` reads `floorTilt` of
     every background: both hold (checked).
   * **The floor** (`FLOOR_ELEVATION`, `:144`): `"meadow": 14`, the default room's number. A landscape has no filmed
     floor; this makes Tilt 52 the same camera (32 degrees from straight down) as in the renders Rob approved.
   * **`geometry()`** (`:24` to `:64`) takes `land` (null, or the layout's numbers). Five places read it: `screenY`
     (`:28`: .43 of the height today, .355 on a landscape, so the far boards sit in the top fifth); the side margin
     and the far boards' share of the length (`:59`: 22 and .24 today; 22 and .19); the stream's gap before the near
     board (`:61`: 22 today; 22 + 90). It returns `land: {streamY, streamWidth}` (plane pixels) for the builder.
     **With `land` absent every number it returns is what it returns today: that is the first assertion written.**
   * **The far boards stay on screen at every tilt.** With `screenY` at .355 their top edge is at y 48 at Tilt 52,
     19 at Tilt 62, and off the top at Tilt 72 (-4) and 90 (-27); today's table has 125, 96, 73 and 50. `screenY`
     slides the picture up and down, so on a landscape it is .355 of the height or as much lower as puts the far
     boards' top edge 8px inside the stage, whichever is lower on screen. **It also feeds the longest length**
     (`:31`), so it is worked out from the tilt alone, for the resting camera (zoom 100, no pan, no head look), before
     `:31`, as `reachMost` itself is: a zoom or a pan must never change it. The "8px inside" is a fact about the
     resting camera; zoomed in, that edge is off screen, as the table's is today. Expect the longest to shorten a
     little at steep tilts (at Tilt 90, from 30% of the base to 26%).
   * **`paint()`** (`:387` to `:413`). With a landscape no table is built: dispose one that stands, set `s.table`
     to null **and clear `s.tableKey`** (or a return to a room of the same design and size skips the build at `:395`
     and `:404` reads a table that is gone). The projection's offset (`:410`) becomes
     `2 * (.5 - g.screenY / g.height)`, which is today's `.14` at .43.
   * **The land's key is its whole layout:** its id, the plane's width and length, the stream's place (`streamY`
     moves when the far boards are made taller, `rearMin`, with no change of the plane's size) and the quality.
     **It is built again only when the layout has been at rest for 220 ms,** as the trial does. The plane's length
     changes at every step of the Tilt slider at the longest (1243, 1238, 1233 at Tilt 50, 51, 52), and
     `s.opts.live` covers only Ctrl + drag: without the wait, a Tilt drag builds a land at every step. Until the
     build, the land that stands is drawn under the new camera.
   * **Nothing may assume a table.** `diagnostics()` (`:515` to `:538`) reads `s.table.root`, `.parts`, `.design`,
     `.textures`, `.size`, `.painted` and `s.tableDepth`: with a landscape it returns `land: s.land.info()` and the
     plane's own quad instead, and `backdrop` (`:533`) reports the landscape, not the last room's id and video.
     `CrankTables.hold` (`:351`) is already guarded.
   * **The render loop, which the stage does not have today.** It draws once per change (`s.scene.render()` in
     `paint()`, and the head look's `tick`, `:468`). One function decides: the loop runs (`engine.runRenderLoop`)
     only while a landscape is drawn, motion is not reduced (`s.opts.reduced`, from `CrankMotion`,
     `crankmagic-app.js:290`), and the document is not hidden; otherwise it is stopped and the land is drawn once
     per change, still. It is called from `paint()`, from the `CrankMotion` listener (`:278`) and from a
     `visibilitychange` listener. **The one there today is added only when a room's video is made (`:252`): a
     landscape needs its own.** `unmount()` (`:539`) stops the loop and removes the new listener (it removes only
     `s.visibility` today, `:542`; keep the new one under its own name). **While the loop runs, `paint()` does not
     also render:** a camera drag would otherwise draw every frame twice. **The head look steps inside the loop's
     callback while the loop runs** (it has its own animation frame today, `:480`): if the engine draws first, the
     land trails the boards by a frame for the whole look. **Reduced motion holds everything:** the trial's motes
     advance on every render, so with motion reduced they are not started and `time()` is held.
   * The stage's engine is made with `alpha: true` (`:283`): the ground must be opaque and the page color behind
     the canvas the same as the fog's, or the land's far edge shows a seam.
   * **Software drawing, in D1:** where `softwareGL()` (`:185`) is true the landscape is not available.
     `CrankStage.landAvailable()` says so; a kept choice of it is drawn as the first room. One kept key,
     `cm-stage-land-draw` set to `engine`, draws it anyway: suites use it, because Actions' runners and Playwright's
     own browser draw in software. D2 replaces "not available" with the still.
   * **A lost graphics context** (`:295` to `:298`): after `restored`, the land stands again with its shadows.
   * The stage's host element carries `data-land="meadow"` while a landscape is drawn, for the stylesheet.
3. **`crankmagic-board.js`.**
   * `backdropId` and `cameraTilt` (`:432`, `:433`) work unchanged from the catalog.
   * `camera.reach` (`:437`) is read once at load as "kept, or 0". It becomes one function, used at load, when the
     background changes and by Reset: "the kept length; with nothing kept, the longest where a landscape is drawn
     (chosen **and** available), otherwise 0". Three traps, each found by the review: `appearance` is a `const`
     declared at `:449`, so the function cannot run at `:437` (it throws at load): define the default after it;
     "nothing kept" is `stored(REACH_KEY) === null`, not a falsy number, because Ctrl + double-click keeps `"0"`
     (`:5090`) and that choice must hold; and `board-camera-reset` (`:4837` to `:4839`) assigns `reach: 0` in memory
     as well as clearing the key, so it must assign the function's value instead.
   * The Table menu (`:1673` to `:1674`): "Meadow" appears in Background from the catalog, disabled with its reason
     where `landAvailable()` is false. The Table design chooser is not drawn while a landscape is chosen. The change
     handler (`:4372` to `:4376`) refuses a landscape that is not available. Settings › Play's Table design
     (`crankmagic-settings.js:43`) stays: it is kept for the rooms.
   * **The four corner handles** (`:1629`, placed at `:1920`, handled from `:4846`) are placed at the corners
     of the plane (`stageGeom.quad`), which on a landscape is open grass with nothing to see. On a landscape they
     sit at the corners of his space (`stageGeom.front.quad`), on its outline, and the handler anchors on the same
     quad. They do what they do today: the whole view larger or smaller about the opposite corner.
   * `fitStage`'s options (`:1887` to `:1888`) pass nothing new: the stage reads the landscape from `background`.
4. **`crankmagic-stage.css`**, every rule under the host's `[data-land]`: the region's ground is the haze color the
   land fades to (a token, not a raw hex); his board and the others' are a light shade with a thin line, the land
   showing through (the trial: 22% shade, a 1.5px light line, 18px corners); the panels that box the battlefield and
   the lands inside his board lose their fill, with a faint line between the two rows. **Every word and number on a
   board keeps a backing of its own** (a count, a name, a seat's label): text is never set straight on moving grass.
   `design-reference-and-critique` before this is drawn; `write-ui-copy` for "Meadow" and the disabled reason.

**Proof.** New `tests/board-landscape.mjs` (the name is free; `tests/board-land-identity.mjs` is another suite). It
sets `cm-stage-land-draw` to `engine`.

* **Unit, first:** `geometry()` without `land`, for a table of sizes, tilts, zooms and lengths, equals a snapshot
  taken before the change, every field. With `land`: the stream's center is 18% to 24% down the stage at the three
  sizes (computed: 20.5%, 21.7%, 23.4%); the far boards' top edge is at least 8px inside at every Tilt from 0 to 90;
  his space's near edge is at least 94% of the width at the longest at Tilt 52; at every Tilt from 0 to 90 its four
  corners are inside the stage's sides and nothing of it is below the stage.
* **The land is drawn, the table is not:** with Meadow chosen through the menu, `diagnostics().land` reports plants,
  no table part is in the scene, no room video element exists, the host has `data-land`; draw calls are at most 20
  and triangles at most 600,000.
* **The land is where the page says it is:** the stream's center line, projected by the engine, is within 1px of
  `geometry().project` of the same plane point, at rest and after a pan, a zoom and a tilt. (The table has this
  check today as `diagnostics().quad` against `domQuad`.)
* **The loop:** frames are counted while the page is visible and motion is allowed; none are counted with
  `data-motion="reduce"` on the document, and a zoom then draws exactly once; none while hidden; it resumes. During
  a camera drag, one render per animation frame, not two.
* **Back and forth:** a room chosen again builds the table and plays the video with the geometry of today; Meadow
  again builds one land. After three round trips the scene holds the same number of meshes and materials as after
  the first (nothing leaks).
* **Fit and reach:** the scroll numbers are 0 at 1920x1080, 1440x900 and 1280x720; a hand card is the element at its
  own center; **at Tilt 40 and at Tilt 52** each corner handle is inside the window, is the element at its own
  center, and 20px inside the corner is the card or zone there; with nothing kept his space runs to the longest; a
  kept length is honored, a kept `"0"` included; Reset returns to the longest.
* **One build per rest:** across a drag of the Tilt slider from 40 to 60 the land is built at most twice (count
  `info().builds`); a Ctrl + drag builds once, on release.
* **Readable:** `a11y-board` with Meadow on; every text on a board has at least 4.5:1 against its own backing.
* **Software:** without the key, the option is disabled and a kept `meadow` draws the first room, at the room's
  length, not the landscape's.
* **This suite is slow where it runs:** with the key, Actions draws the engine's land at about 3 frames a second.
  Assert on counts and on single frames stepped by hand (`time()` and one render), never on a number of frames in a
  span of time, and give its waits room.
* **A lost context:** lost and restored through `WEBGL_lose_context`, the land is drawn again.
* **Every existing suite stays green with two edits, both named in the PR:** `tests/board-graphics.mjs:32` (the
  catalog's spelling) and `tests/release-pages.mjs:180` to `:181` (the new file in Play's lists). Nothing else
  moves, since nothing changes with a room chosen. Run the 3D set:
  `board-3d-camera`, `board-babylon`, `board-graphics`, `board-hand-table`, `board-r5-visual`,
  `board-card-sharpness`, `table-camera-layout`, `table-tabletop`, `tests/uat/play-e2e`.
* **Speed is measured, not asserted:** no runner has a graphics card. `tools/board-shots.mjs` gains the trial's
  `--chrome` (the installed Chrome, with the graphics card) and `--perf` (300 frames, twice). On Personal-HP at
  1920x1080 with the motion running, with nothing else drawing on the PC: a median frame of 17 ms or less, and no
  more than 1 frame in 100 over 25 ms, beside the same run with a room chosen. The numbers and the graphics card's
  name go in the PR. The trial met the median on both days and missed the second part in some runs on the second.
  **If D1 does not meet both, that is told to Rob with the numbers before anything is cut.** What is given up
  first, in this order, each measured: the shadow map from 4096 to 2048; the land drawn at the 100% Graphics
  resolution while the boards stay at the kept one; fewer trees in the far wood.
* **Screens for Rob, every iteration:** stills at Tilt 30, 52 and 72 at the three sizes, one gust as a clip, and the
  trial beside it.
* **Breaks D1 moves.** Anchored on lines D1 edits: `breaks-play-adoption.py` (the table's turn at
  `crankmagic-stage.js:405`, the dispose at `:544`, `canvas.tabIndex` at `:285`, and `fitStage`'s options at
  `crankmagic-board.js:1887`), `breaks-play-tabletop.py` (`crankmagic-stage.js:59`), `breaks-play-ui.py` (the
  reviewer's finding for board `:1887`; confirm it). Listing an edited suite: `breaks-ai-staging-on.py` and
  `tools/ai-everyone-breaks.py` (`release-pages`). `breaks-board-fullscreen-notes.py` names the stage script and
  never uses it: not moved. Green baseline first; re-anchor.
* **Watched red by:** using .355 for a room; leaving the table built under the land; never stopping the loop for
  reduced motion; rendering in `paint()` while the loop runs; placing the corners on the plane's quad.

#### D1 as built (December 23, 2026)

Built on this branch as the plan above says, with these differences and additions. Each is in the PR.

* **Files.** `crankmagic-stage-land.js` (new, `CrankLand`, loaded by the stage the first time a landscape is drawn),
  `crankmagic-stage.js`, `crankmagic-board.js`, `crankmagic-stage.css`, `tools/board-shots.mjs`; the suite
  `tests/board-landscape.mjs` (309 checks) and its fixture `tests/fixtures/stage-geometry-rooms.json`: 80 room
  layouts recorded from `main` before the change, which the stage must still compute, field by field.
* **Names.** A still or a hand-stepped frame is `CrankStage.landFrame(seconds)` (null lets the land run again);
  the frame timers are turned on by `CrankStage.landMeasure()`; `diagnostics().frame` counts the scene's draws.
  The disabled choice reads "Meadow (needs a graphics card)".
* **The ground runs on under the camera.** At the lowest camera the trial's ground stopped short and bare haze
  showed under the hand. The ground's near extent is now the larger of 620 plane px and 1.4 times the camera's
  distance.
* **Reduced motion is asked at every frame, not only heard.** With the land's loop running in the suites' browser,
  `CrankMotion`'s listener did not hear a reduced-motion change that another listener on the same page heard, and
  the loop ran on for as long as it was watched. Why is not known: the first explanation written here (Chromium
  drops the event when the setting is read first) was tested in ROB-684 and did not hold in a room or in Chromium
  by itself, where the event arrived every time. The loop asks `CrankMotion` at each frame it would draw and stops
  itself. Motion allowed again starts the loop on
  the event where it is delivered, and on the next change of the camera where it is not.
* **Words on a board.** On a landscape the scrim every word stands on is 90% black (80% in a room): the red of a
  life total in danger measured 4.46:1 over the palest flower at 80%.
* **Readable, how it was proved.** The plan named `a11y-board` with Meadow on. What was built is a check in
  `board-landscape`: every word on a board has a backing of its own and at least 4.5:1 against it, laid over the
  darkest grass, the lightest grass and a pale flower. `a11y-board` itself is unchanged and green.
* **The game fits the window.** The board's scroll is 0 at the three sizes. The selected mat's own rows scroll by
  0px at 1920x1080 and 1440x900 and by 20px at 1280x720, where a room at 1920x1080 scrolls its rows by 18px today:
  cards are larger on a landscape (145px wide at 1920x1080 against 133px on a table).
* **Speed, measured on Personal-HP** (Intel Arc, Chrome, 1920x1080, motion running, 300 frames per run). At Tilt
  40, the default: 60 frames a second, median 16.7 ms, no frame over 25 ms in two runs, the same as a room. At Tilt
  52: the median holds, and in 5 of 8 runs 5 to 11 frames in 300 ran over 25 ms, which misses the second half of
  the bar. Measured remedies: a 2048 shadow map changes nothing (2, 0, 8 and 15 slow frames in four runs); the 100%
  Graphics resolution in place of the default 150% halves the graphics card's time per frame (about 5.8 ms
  against 10 to 16) and leaves 1 slow frame in 1,200. **Nothing was cut. Rob, December 23, 2026, shown the two
  resolutions side by side: "Keep 150%."** The land is drawn at the kept Graphics resolution, as the table is; the
  slow frames at Tilt 52 on this graphics card are accepted, and a person who wants them gone sets Graphics to 100%
  in Settings.

### D2 (ROB-682). The landscape for every device

After D1 and B, and after Rob has played on it and said yes to it as the default.

**What Rob sees.** A device that has chosen no background opens 3D on the landscape; a device that chose a room keeps
it. A machine without a graphics card shows a still picture of the same land under the boards: it tilts, zooms and
pans with the camera and nothing in it moves. Settings › Play has a switch for the landscape's motion.

* **The default.** Where a landscape is available it is the background of a device that has kept none
  (`crankmagic-stage.js:243`, `crankmagic-board.js:432`): an explicit default, not the list's order.
* **Every 3D suite that opens with nothing kept then runs on the landscape, and on Actions that is the still.** A
  suite that is about the table object (its parts, its skins, its quad against the page's: `board-babylon`,
  `board-graphics`, `board-hand-table`, parts of `board-3d-camera`, `table-tabletop` and `tests/uat/play-e2e`)
  chooses a room first. **That is a retarget, and each one is named in the PR as such**, with the reason: the thing
  it tests now exists only with a room. A suite that is about the boards, the cards or the camera runs on both.
* **The still.** A picture of the land from straight overhead, made by a new `tools/land-still.mjs` (the installed
  Chrome with the graphics card: an orthographic camera over the land's rectangle, the wind at rest, shadows in the
  picture). **Not in `assets/environments/`:** `tools/stage-backdrops.mjs:137` deletes every picture and video
  there that it did not make, so the still would go at its next run. Keep it in a folder of its own (or teach the
  tool to spare it), versioned as the posters are. It is a page element under the
  boards, set by `position()` from a rectangle `geometry()` returns (the plane and a margin of land around it), as
  the first trial set its ground. **Not measured: a still picture under the boards in software drawing. Measure it
  before building on it** (today's board is 60 there; the bar is 55). A flat picture has no standing trees: said to
  Rob with a render.
* **The switch.** Settings › Play and the table's Settings window, beside Graphics resolution
  (`[data-stage-resolution]` is the pattern): the landscape's motion, on or off, kept as `cm-stage-land-motion`.
  Off is the still engine picture, drawn once per change. Read what `settingsKeys` (`crankmagic-board.js:1239`)
  does with a key before adding this one to it.
* **Proof:** the default with nothing kept, and a kept room honored; in software the still is an element under the
  boards, its corners within 1px of `geometry().project` of the rectangle's, at rest and after pan, zoom and tilt;
  the switch stops and starts the frame count and is kept; the retargeted suites listed; the whole 3D set green.
  **Watched red by:** dropping the kept room; setting the still with a stale matrix; ignoring the switch.

#### D2 as built (December 24, 2026)

Built as planned, with these differences and findings:

* **The default is named.** `DEFAULT_BACKGROUND` is Meadow; `backgroundOf(id)` gives the kept background where it
  can be drawn and the default otherwise, and the board, the Table menu and the stage all read it.
* **The still is an integer-versioned picture in a folder of its own** (`assets/land/meadow-still.webp`, `?v=1`,
  made by `tools/land-still.mjs`, which raises the version when the bytes change). `tests/asset-versions.mjs`
  tracks it as it tracks every `.webp`. The service worker caches it at run time; it is not in the precache list.
* **The still sits in a box that clips it.** The picture is far larger than the stage. Laid straight in the stage it
  made the stage scrollable (by 530px at 1440x900), and a control taking the focus near the stage's foot scrolled
  the whole table up. It now lies in `.cm-stage-ground`, a box the stage's own size, and `tests/board-landscape.mjs`
  holds the stage to no scroll.
* **The other players' boards begin under the action pop-up, on every landscape (a change to D1's layout).** D1 put
  the picture's center at 35.5% of the stage's height, which laid the top of the other players' boards behind the
  pop-up (top center; 72px deep, 92px where it has a second line, as "Yield this turn" has): cards there could be
  neither seen nor pressed. Nothing ran the suites on the landscape until it became the default; then
  `tests/a11y-board.mjs` (a focused control covered) and `tests/table-board.mjs` (the turn controls over a board's
  first row) both found it. `LAND.top` is now 96, so in any stage under about 2,000px tall the boards begin 96px
  down. **The stream is then lower than the fifth Rob asked for:** at the opening camera it is 25% of the way down
  at 1920x1080, 28% at 1440x900 and 32% at 1280x720 (it was 20% to 24%), and your side begins that much lower; its
  near edge is 94% of the width or more. Moving the pop-up down onto the stream instead would have kept the fifth.
  It was not done: the decision panel hangs from the pop-up, a two-line pop-up fills the stream's gap, and D1
  promised every control where it is today. **Open for Rob: which of the two he wants.**
* **Your side lies under your hand, and so do the battlefield and lands divider and most of the lands, in a window
  shorter than about 1,000px or with a full hand.** That follows from D1 ("lies down under his hand", the near side
  at its longest) and is unchanged here; the hand's tab lowers the hand. What changed is the tests that pressed
  there: `board-r5-visual` lowers the hand before a press that would land on it and raises it again,
  `board-r4-layout` presses the divider at its first free stretch where 80% along it is covered, and
  `a11y-board` counts a control of your own side beneath the hand on a landscape as under a top layer, as it
  counts one beneath an open drawer. **Open for Rob: whether the near side should start shorter in small windows.**
* **Measured in the software browser (1920x1080):** at rest the still is 59.8 of 60 frames a second (a room: 60);
  while the Tilt is dragged the still is 13 and a room 8. The boards' own fit pass is the cost in both.
* **The switch** is in the table's Settings window and in Settings › Play, beside Graphics resolution. Where the
  landscape is a still, no switch is offered and a line says so.

### What this piece does not do

Cards and boards are page elements above the engine's picture: a tree is never in front of a card, and a card casts
no shadow on the grass. Placing a card anywhere in his space and having it stay there is not here (open point 17).
Focus and the phone board keep their flat ground. One landscape, drawn from code.

---

## 7. Open points for Rob

Each piece proceeds on the recommendation unless he says otherwise. Each is shown to him as a render, not as a
description (his standing ask: explain a choice by what he sees).

| # | Question | Recommendation |
|---|---|---|
| 1 | Which 3D angle is the reference's? | Tilt 52. Renders at 40 (today), 52 and 62 are ready. |
| 2 | Removing Table touches about 55 files (45 suites). When? | **Answered December 22, 2026 by the objective: last.** It does not serve the open surface. The cost of waiting is in section 1. |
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
| 13 | Do the six rooms and eight tables stay as choices beside the landscape? | Yes for now: nothing is deleted, and a room is what a machine without a graphics card draws until D2. Decide after he has played on the landscape. |
| 14 | His space across the screen (96% of the width, trees at the far side and corners), or as the trial had it (83%, trees down both sides)? | Across the screen: it is what "open" and "screenwide" ask for. Both renders are made (December 22, 2026). |
| 15 | The landscape's name in Background | "Meadow". |
| 16 | Who makes the art: drawn from code as in the trial, or painted and modeled? | From code for D1, so the surface is playable soonest. Art direction is its own issue once he has played on it; generated models cost Meshy credits and need his yes. |
| 17 | "cards can be moved around on within its given space": a card put anywhere in his space, staying there | Not in D1. Its own piece, right after B. It needs one answer from him first: do the other players see where he put it (then the game's view carries it), or is the arrangement his alone (then it is kept on the device)? |
| 18 | The landscape's motion and a laptop's battery (D2) | Full rate, with a switch in Settings to stop it. Not measured: battery use. |
| 19 | Focus and the phone board | Stay on their flat ground. A landscape under Focus is a new issue if he asks. |
| 20 | The mana and land-drop reminder under the Lands was shown, on a desk, only in the Table view (piece A). Show it in Focus? | Not in A: Focus and 3D stay as they were. The Resources module in the Stack drawer says it. A render of Focus with it goes to him if he asks. |
| 21 | A board pressed again in the Boards list returned to the Table view. Now? | It gives the focus back to your own board and leaves the view (built so in A). |

---

## 8. Risks, and what answers each

* **Piece A is the largest cost in files** (about 55). It is deletion and one-entry list edits, alone in its PR, and
  it is last (open point 2).
* **D1 puts the graphics card to work every frame**, where today it draws only when something changes. Measured: 60
  frames a second on a built-in graphics chip, with little to spare on the second day (section 6). The speed proof
  names the bar and what is given up first. A fan or a battery is the cost not measured (open point 18).
* **D1 on a machine without a graphics card** was 3 frames a second in the trial. D1 does not offer the landscape
  there; D2's still does, and its speed is itself not measured yet.
* **A render loop is new to the stage.** The three ways it goes wrong are each asserted in D1's suite: it keeps
  running when motion is reduced or the tab is hidden; `paint()` and the loop both draw a frame; a land is built
  again at every move of a drag.
* **Text on grass.** A see-through board puts words over a moving, mid-bright ground. Every word keeps its own
  backing, and `a11y-board` runs with the landscape on.
* **The far boards leave the screen at a steep tilt** with the landscape's layout (computed: off the top from about
  Tilt 70). `geometry()` holds them 8px inside; asserted at every tilt.
* **D2 moves every 3D suite that opens with nothing kept**, and on Actions they then run on the still, not the
  engine's land. The engine's land is covered by D1's suite through the kept key, and by the measured run; say in
  D2's PR that no runner draws it with a graphics card.
* **The look is placeholder art.** Rob has seen it and asked for it to be built; whether it is the final art is open
  point 16, not a reason to hold D1.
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
* **`geometry()` gains a mode.** It is guarded by "identical without `land`" before anything else is written.
* **Maximize hides what a question may point at.** C3 names the cases to try first and the fallback.

---

## 9. Not in this plan

Moving the piles to the left of the battlefield; a camera that flies in on maximize; frame-aware cutting of sagas and
planeswalkers; resize handles, the divider or maximize on the phone board; any change to the hand's cards, the stack,
the drawers' own text size, or to `game/**` and `cloud/**`. The 3D table resized by its sides (ask 7, withdrawn).
A card placed anywhere in his space (open point 17); a second landscape; painted or modeled art; a landscape under
Focus or on the phone; deleting the rooms and tables; cards as objects in the engine's scene (so that a tree could
stand in front of one, or a card cast a shadow). Each is a new issue if Rob asks for it.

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

**Section 6 and the new order, added December 22, 2026:**

* **By running:** both trials, timed (the tables of section 6; fourteen more runs on the second day); the layout
  numbers of D1, computed with the stage's own `geometry()` carrying the trial's five edits; the screen-wide layout
  (side margin 22, the near side at its longest) rendered with the graphics card at Tilt 52 and Tilt 30 and sent to
  Rob; `node tests/feature-wiring.mjs` and `node tools/data-inventory.mjs --check` with this file as it now stands.
* **By reading:** every `file:line` of section 6, by the planning session.
* **Independent review:** a second reader was given section 6 and the code, not the conclusions. It reproduced the
  layout numbers and found fourteen things, all folded in: the literal assertion at `tests/board-graphics.mjs:32`;
  the table's key surviving its disposal; three traps in the length's default (a `const` read before it is
  declared, a kept "0", Reset's own 0); `screenY` feeding the longest length; a land built at every step of a Tilt
  drag; the default angle still being 40 when D1 merges, which puts the near corners at the window's sides; the
  cards growing with his space; the feedback router's exact names; the version bumps; the breaks scripts' real
  anchors; the head look trailing the loop by a frame; motes moving under reduced motion; and the backdrop tool
  deleting a still kept beside the rooms. The planning session checked nine of them against the code before
  folding them in; the breaks anchors and the head-look ordering were taken as reported.
* **Not verified:** nothing of D1 or D2 is built in the app. The stage boxes behind the layout numbers are assumed
  (the window less 54px). The screen-wide render moved only the margin: the trees' new places in the far corners,
  the boards' open look inside (no panels), and the corner handles on his space have not been drawn. A still
  picture under the boards in software drawing has not been timed. Why the second day's timings were slower was not
  found.
