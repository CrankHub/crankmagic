# Unified Settings (ROB-724): the design Rob approved on 2026-12-27

Rob, 2026-12-27: "I want one universal settings menu, and then my admin settings would be within it and only
visible to me within an admin tab in settings. […] This includes the table settings and the camera settings in
Play, as well as settings in Play. […] We need to streamline the settings and options in Play and in Crank Magic
and mirror them, except where there are distinct differences."

Approval, the same day, for the session that builds it: "All is approved for that session." That covers the
screens, the hierarchy and decisions D1 to D6 as recommended.

## What is here

| File | What it is |
| --- | --- |
| `index.html` | The approval page: the model, the six decisions, the hierarchy of every setting in each menu, the mockups, the plan. Open it in a browser. It is the specification. |
| `shots/after/` | The mockups, drawn inside the running app. Sample data only. |
| `build.py` | Builds `index.html` from one list of rows (`python3 build.py . --no-before`). Change a row there, not in the HTML. |
| `prototype/proposal.js`, `proposal.css` | The proposal as markup and styles over the app's own dialog and tabs. A picture of the controls: nothing in it saves. A starting point for the real components, not shipped code. |
| `prototype/capture.mjs` | Draws every mockup: `GEOMETRY_REQUIRED=1 node docs/design/2026-12-27-unified-settings/prototype/capture.mjs <out-folder>` from the repository root. |

Renders of today's pages are not committed (`docs/design/README.md`); `tools/render-routes.mjs` produces them.

## The model, in four lines

1. **Settings ⚙**: everything you set and leave. One window with nine tabs (Account, Appearance, Gameplay, Video,
   Audio, AI Coach, Library & data, About, and Admin for the owner), the same component in the app and at the table.
2. **Camera ▾** (Play): what you adjust by eye with the table in view. A live dropdown, grouped; every slider kept.
3. **Table ▾** (Play): actions for this game. Never a setting, one level deep, no side flyout.
4. **Account menu**: who you are, then shortcuts (Settings, Admin, Help, Feedback, Sign out).

A setting has one home. A nested thing drills into the pane with a way back; no window opens over a window.
The footer says Close until something changes, then "N changes not saved · Cancel · Save".

## Decisions, as approved

| | Decision |
| --- | --- |
| D1 | Settings is a window everywhere; the Settings page retires. `#settings` and `#admin` open the window on the right tab. |
| D2 | One save rule: Close until something changes, then Cancel and Save, with a live preview. |
| D3 | Skin and Term definitions leave the Menu for Settings › Appearance (this replaces the 2026-10-28 Menu decision). |
| D4 | Tab names and order as above; "General" retires. |
| D5 | In Play: Background moves to Settings › Video, the Pages flyout moves to the avatar menu, End game and Concede live only in Table ▾. |
| D6 | Card sizes and HUD text live only in Camera ▾. Merging the card-size sliders stays with ROB-20. |

## The plan

| Phase | What | Lane |
| --- | --- | --- |
| 1 | The Settings window (tab registry, drill-in pane, footer, phone sheet), the app's tabs, ⚙ in the rail, the slimmer account menu, `#settings` opens the window | Workshop |
| 2 | The Admin tab; the Admin window and the Admin page retire; `#admin` opens Settings › Admin. Server rules unchanged. Coordinate with ROB-338. | Workshop, Shared contract |
| 3 | Gameplay, Video and Audio from one definition used by the app and the table; the board's ⚙ opens the same window; the four-tab Play settings window is removed | Play |
| 4 | Table ▾ and Camera ▾ regrouped; the flyout removed; pages into the avatar menu; Background into Video | Play |
| 5 | Help and tour copy, visual acceptance at 390, 1136 and 1400 px in both views, old code paths deleted | Both |

Each phase is one pull request that stays in its lane and rewrites the suites that assert the old structure in
the same change. No suite is skipped or weakened. `index.html` lists the suites per phase, the risks, and the
acceptance bar.

## References (links only)

- Canva, web: a settings window with sections down the left. https://mobbin.com/screens/7a05a7ff-b971-4be8-8d11-0ed861afdbc2
- Spellbook: rows that drill in with a chevron. https://mobbin.com/screens/68fc8cc2-e396-42ad-bf11-82c3777c452b
- Discord, iOS: grouped sliders and switches with one line of help. https://mobbin.com/screens/36de31de-20b3-4f44-bba5-fc28136239b4
- Insight Timer: live sliders with Cancel and Save. https://mobbin.com/screens/9b8f7e2f-2498-458a-9aa5-84692126da66
