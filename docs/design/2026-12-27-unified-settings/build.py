#!/usr/bin/env python3
"""Builds the approval page for the unified Settings proposal: plan, hierarchy and screens, one HTML file.
Usage: build_packet.py <out-dir> [--no-before]   (images are read by relative path from <out-dir>/shots)"""
import html, sys, os

out = sys.argv[1]
with_before = "--no-before" not in sys.argv
e = html.escape

# ---------------------------------------------------------------- the hierarchy (the one source for the tables)
ACC, DEV, NA = "Account", "This device", ""
BOTH, PLAY, APP = "App + Play", "Play only", "App only"

# (name, control, saved to, where, lives today)
SETTINGS = [
 ("Account", "account", "Who you are, your cloud copy, who you invited", [
  ("Signed in", [
   ("Email and sync state", "Read-only line", ACC, BOTH, "Menu › You; Settings page › Account"),
   ("Sync now", "Button", NA, BOTH, "Menu › You"),
   ("Sign out", "Button", NA, BOTH, "Menu › Sign out"),
  ]),
  ("Profile", [
   ("Name and picture", "Edit profile", ACC, BOTH, "Settings page › Profile (reached from Menu › Your Profile)"),
   ("Change email", "Button", ACC, BOTH, "Settings page › Account"),
   ("Invite someone ›", "Drill-in: name, email, Send. The owner also picks the group.", ACC, BOTH, "Invite someone window; for the owner, Admin window › Share"),
  ]),
  ("Danger zone", [
   ("Delete account…", "Button, asks first", ACC, BOTH, "Settings page › Data › Danger"),
  ]),
 ]),
 ("Appearance", "appearance", "How CrankMagic looks and reads, everywhere", [
  ("Theme", [
   ("Skin", "3 cards: Sapphire & Obsidian, Bronze & Basalt, Chalk & Coal", ACC, BOTH, "Menu › Skin, and again as 6 swatch cards on the Settings page"),
   ("Mode", "Dark · Light · System", ACC, BOTH, "Menu › Skin, and folded into the 6 swatch cards"),
  ]),
  ("Reading", [
   ("Default card size", "Slider", DEV, BOTH, "Settings page › Appearance"),
   ("Reduce motion", "Switch", ACC, BOTH, "Settings page › Appearance"),
   ("Term definitions on hover", "Switch", ACC, BOTH, "Menu › Help"),
  ]),
 ]),
 ("Gameplay", "gameplay", "How a game behaves for you. The same tab in a game and away from one.", [
  ("Your turn", [
   ("Stop at every step of my turn", "Switch", ACC, BOTH, "Settings page › Play only. Missing in a game."),
   ("Hold priority after I cast", "Switch", DEV, BOTH, "Play settings › Gameplay only. Missing in the app."),
   ("Skip my priority if no response is possible", "Switch", DEV, BOTH, "Play settings › Gameplay only. Missing in the app."),
  ]),
  ("On the battlefield", [
   ("Callouts over the battlefield", "Slider, 0 is off. In Play a Try button plays one.", ACC, BOTH, "Slider: Settings page › Play. Try button: Play settings › General, which only names the value."),
   ("Playmat", "Select: Felt, Forge, Cavern, Sea, Night and the art mats", DEV, BOTH, "Settings page › Play and Play settings › General, as Play mat"),
   ("Side drawer modules ›", "Drill-in: each module Left, Right or Hidden", ACC, BOTH, "Settings page › Play, Play settings › General and the drawer's ⚙: three doors to a separate window"),
   ("Confirmations ›", "Drill-in: which steps ask before they act", ACC, BOTH, "Settings page › Appearance › Confirmations… (a separate window)"),
  ]),
 ]),
 ("Video", "video", "What the Realm view draws", [
  ("Realm view", [
   ("Graphics resolution", "Slider", DEV, BOTH, "Settings page › Play and Play settings › Video"),
   ("Battlefield", "Select: the land you play on. Meadow, Goblin Badlands or Island Beach.", DEV, BOTH, "Table ▾ › Background, in Play only"),
   ("Landscape motion", "Switch", DEV, BOTH, "Settings page › Play and Play settings › Video"),
  ]),
  ("Combat", [
   ("Holograms in combat", "Switch", ACC, BOTH, "Settings page › Play only. Missing in a game."),
   ("Effects", "Slider, 0 is off", ACC, BOTH, "Settings page › Play only. Missing in a game."),
  ]),
 ]),
 ("Audio", "audio", "Sound. Today it can only be set during a game.", [
  ("Sound", [
   ("Effects", "Slider", DEV, BOTH, "Play settings › Audio only"),
   ("Music", "Slider", DEV, BOTH, "Play settings › Audio only"),
   ("Mute all", "Switch", DEV, BOTH, "Play settings › Audio only"),
  ]),
 ]),
 ("AI Coach", "ai-coach", "What the AI may suggest and see. A tab, not a window over a window.", [
  ("Deck advice", [
   ("Suggest cards I don't own", "Switch", ACC, BOTH, "AI Coach window, opened from the Settings page or Play settings › General"),
   ("Prefer what I own first", "Switch", ACC, BOTH, "AI Coach window"),
   ("Stay inside the deck's bracket", "Switch", ACC, BOTH, "AI Coach window"),
   ("Advice length", "Short · Detailed", ACC, BOTH, "AI Coach window"),
  ]),
  ("In a game", [
   ("What the Coach may see", "My board and hand · My board only", ACC, BOTH, "AI Coach window"),
  ]),
  ("Spending", [
   ("Last 24 hours", "Read-only meter", NA, BOTH, "AI Coach window"),
  ]),
 ]),
 ("Library & data", "library-data", "Budget, backups, history, and the things that erase", [
  ("Budget", [
   ("Account budget", "Dollar field", ACC, BOTH, "Settings page › Budget; the Prices card becomes its help line"),
   ("Per deck ›", "Drill-in: each deck's budget against its cost", ACC, BOTH, "Settings page › Budget (table on the page)"),
  ]),
  ("Backup and export", [
   ("Backup file", "Save backup · Restore…", NA, BOTH, "Settings page › Data"),
   ("Excel export", "Export · Email it…", NA, BOTH, "Settings page › Data"),
  ]),
  ("History", [
   ("Every change ›", "Drill-in: the history, with Undo last", NA, BOTH, "Settings page › Data › History"),
  ]),
  ("Maintenance", [
   ("Reload with newest files", "Button", NA, BOTH, "Settings page › Data"),
   ("Apply deck write-ups", "Preview…", NA, BOTH, "Settings page › Data"),
  ]),
  ("Danger zone", [
   ("Reset all…", "Button, asks first", NA, BOTH, "Settings page › Data › Danger"),
   ("Clear all data…", "Button, asks first", NA, BOTH, "Settings page › Data › Danger"),
  ]),
 ]),
 ("About", "about", "This copy, its data, help and the legal pages", [
  ("This copy", [
   ("Release, library revision, save state", "Read-only", NA, BOTH, "Settings page › About"),
   ("Card data ages", "Read-only: catalog, prices, popularity, graph", NA, BOTH, "Settings page › About"),
  ]),
  ("Help", [
   ("Help & glossary ›", "Opens the help page", NA, BOTH, "Menu › Help; Table ▾ › Help"),
   ("Keys and help for the battlefield ›", "Opens the help for a game", NA, PLAY, "Table ▾ › CrankMagic Pages flyout"),
   ("Send feedback ›", "Opens the feedback form", NA, BOTH, "✉ in each page header"),
  ]),
  ("Legal", [
   ("Privacy · Terms · Third-party notices · License", "Links", NA, BOTH, "Settings page › About"),
  ]),
 ]),
 ("Admin", "admin", "Yours only. Not drawn for anyone else, and the server refuses every Admin request that is not yours.", [
  ("People", [
   ("People and invites ›", "Drill-in: the table of who was invited and admitted", NA, BOTH, "Admin page › People and invites"),
   ("Invite to CrankMagic ›", "Shortcut to Account › Invite someone", NA, BOTH, "Admin window › Share"),
  ]),
  ("AI", [
   ("AI model ›", "Drill-in: pick the model, undo", NA, BOTH, "Admin page › AI model"),
   ("AI spend ›", "Drill-in: the last 24 hours against the cap", NA, BOTH, "Admin page › AI spend"),
   ("AI-only game ›", "Drill-in: seat two to four AIs", NA, BOTH, "Admin page › AI-only game"),
  ]),
  ("Operations", [
   ("Feature switches ›", "Drill-in: read-only list", NA, BOTH, "Admin page › Feature switches"),
   ("Release and health ›", "Drill-in: commit, profile, build date", NA, BOTH, "Admin page › Overview and Release and health"),
  ]),
 ]),
]

ACCOUNT_MENU = [
 ("Who", [
  ("Name, email, sync state", "Read-only header", NA, BOTH, "Menu › You"),
 ]),
 ("Go to", [
  ("⚙ Settings", "Opens the Settings window", NA, BOTH, "Not in the Menu today. Reached through Your Profile, a budget link, or Table ▾ › Pages."),
  ("🛡 Admin", "Opens Settings on the Admin tab. Owner only.", NA, BOTH, "Menu › Admin (opens the Admin window)"),
  ("Help & glossary", "Opens help", NA, BOTH, "Menu › Help"),
  ("Send feedback", "Opens the form", NA, BOTH, "✉ in the header"),
 ]),
 ("CrankMagic pages", [
  ("Decks · Library · Explore · Play lobby", "Four links that leave the game", NA, PLAY, "Table ▾ › CrankMagic Pages, a second menu that flies out sideways"),
 ]),
 ("Leave", [
  ("Sign out", "Button", NA, BOTH, "Menu › Sign out"),
 ]),
]

BATTLEFIELD_MENU = [
 ("View", [
  ("Maximize my board", "Action", NA, PLAY, "Table ▾"),
  ("History", "Opens the game's history", NA, PLAY, "Table ▾"),
 ]),
 ("This game", [
  ("Game rules", "Opens the rules for this game", NA, PLAY, "Table ▾ › Table rules"),
  ("Vitals", "Opens the vitals panel", NA, PLAY, "Play settings › General"),
  ("Recommended actions", "Opens the recommendations", NA, PLAY, "Play settings › General"),
  ("Keys and help", "Opens the help for a game", NA, PLAY, "Table ▾ › Help and the Pages flyout"),
 ]),
 ("Leave", [
  ("Concede", "Asks first", NA, PLAY, "Table ▾ and Play settings › Gameplay"),
  ("Leave game", "Action", NA, PLAY, "Table ▾ › Leave table"),
  ("End game for everyone", "Host only. Asks in place, inside the menu.", NA, PLAY, "Table ▾ and Play settings › Gameplay"),
 ]),
]

CAMERA_MENU = [
 ("View", [
  ("Realm · Playmat", "Two-way switch. Realm is the 3D landscape: first, and the default. Playmat is the flat view of your mats.", DEV, PLAY, "Camera ▾, as Focus · 3D"),
  ("View seats ◀ ▶", "Buttons", NA, PLAY, "Camera ▾"),
 ]),
 ("Camera", [
  ("Tilt", "Slider. Realm view only.", DEV, PLAY, "Camera ▾"),
  ("Zoom", "Slider", DEV, PLAY, "Camera ▾"),
 ]),
 ("Sizes", [
  ("Board cards", "Slider", DEV, PLAY, "Camera ▾ (Cards) and Play settings › Video (Card size)"),
  ("Hand cards", "Slider", DEV, PLAY, "Camera ▾"),
  ("HUD text", "Slider", DEV, PLAY, "Camera ▾ and Settings page › Play"),
 ]),
 ("Layout", [
  ("My side", "Slider. Realm view only.", DEV, PLAY, "Camera ▾ (Length of your side)"),
  ("Playable area", "Slider. Realm view only.", DEV, PLAY, "Camera ▾"),
  ("Mat width · Mat height", "Two sliders. Playmat view only.", DEV, PLAY, "Camera ▾"),
  ("Spacing", "Slider", DEV, PLAY, "Camera ▾"),
 ]),
 ("Footer", [
  ("Reset camera", "Link. Puts every slider above back.", NA, PLAY, "Camera ▾ › Reset"),
 ]),
]

TODAY = [
 ("CrankMagic app", [
  ("Menu (account chip)", ["You: Your Profile, Admin (owner)", "Skin: 3 skins, Dark · Light · System", "Help: Help & glossary, Term definitions on hover", "Sign in · Sync now · Sign out", "No Settings row"]),
  ("Settings page", ["Account", "Profile", "Appearance: 6 theme cards, Default card size, Reduce motion, Confirmations… → window", "Play: Stop at every step, Side Drawer Modules → window, Play mat, Graphics resolution, Landscape motion, Holograms, Effects, HUD text, Callouts, Restore defaults", "Prices", "Budget: account, per deck", "AI Coach → window with 5 controls and the meter", "Data: backup, restore, Excel, email, write-ups, reload, History, Undo, Danger zone", "About"]),
  ("Admin window", ["General, with buttons that jump to the Admin page", "Share: the invitation form"]),
  ("Admin page", ["Overview", "People and invites", "Feature switches", "AI spend", "Release and health", "AI model (owner)", "AI-only game (owner)"]),
 ]),
 ("CrankMagic Play", [
  ("Table ▾", ["Maximize, History", "End game for everyone (host)", "Table rules", "Play settings → window", "Background (a select inside the menu)", "Help, Concede, Leave table", "CrankMagic Pages → side flyout: Decks, Library, Explore, Play, Settings, Keys and help"]),
  ("Camera ▾", ["Focus · 3D, View seats, Reset", "HUD text, Tilt, Zoom, Cards, Hand cards", "Length of your side, Playable area, Mat width and height, Spacing"]),
  ("Play settings window", ["General: Side Drawer Modules → window, Play mat, Recommended actions, Table vitals, AI Coach settings… → window, Try the callouts", "Video: Card size, Graphics resolution, Landscape motion", "Audio: Effects, Music, Mute", "Gameplay: Skip to end, Hold priority, Skip my priority, End game, Concede"]),
  ("Header avatar", ["The app's Menu again: You, Skin, Help, Sign out"]),
  ("Drawer ⚙", ["Side Drawer Modules window"]),
 ]),
]

DUPES = [
 ("Playmat (today: Play mat)", "2", "Settings page › Play · Play settings › General", "Settings › Gameplay"),
 ("Graphics resolution", "2", "Settings page › Play · Play settings › Video", "Settings › Video"),
 ("Landscape motion", "2", "Settings page › Play · Play settings › Video", "Settings › Video"),
 ("HUD text", "2", "Settings page › Play · Camera ▾", "Camera ▾ › Sizes"),
 ("Card size in a game", "2", "Camera ▾ (Cards) · Play settings › Video (Card size)", "Camera ▾ › Sizes"),
 ("Side drawer modules", "3", "Settings page › Play · Play settings › General · drawer ⚙", "Settings › Gameplay (the drawer ⚙ becomes a shortcut to it)"),
 ("AI Coach settings", "2", "Settings page · Play settings › General, both opening a window", "Settings › AI Coach"),
 ("Theme", "2", "Menu › Skin · Settings page › 6 swatch cards", "Settings › Appearance"),
 ("Concede · End game", "2", "Table ▾ · Play settings › Gameplay", "Battlefield ▾ › Leave"),
 ("Admin", "2", "Admin window · Admin page", "Settings › Admin"),
 ("Help", "3", "Menu › Help · Table ▾ › Help · Pages flyout › Keys and help", "Account menu, and Settings › About"),
 ("Callouts", "2 halves", "Slider on the Settings page · Try button in Play, which can only name the value", "Settings › Gameplay, slider and Try together"),
]
GAPS = [
 ("Stop at every step, Holograms, Effects", "Only on the Settings page", "Also in a game: same tabs"),
 ("Hold priority, Skip my priority, all sound", "Only in a game", "Also in the app: same tabs"),
 ("A way to open Settings", "No row in the Menu", "⚙ in the rail, ⚙ in the Play header, and a row in the account menu"),
 ("Battlefield (today: Background)", "Only inside Table ▾", "Settings › Video, in both places"),
]

DIFFS = [
 ("Settings window", "9 tabs for you, 8 for everyone else. Opened by ⚙ Settings in the rail.", "The same 9 tabs, the same order, the same rows. Opened by ⚙ in the header."),
 ("Callouts row", "Slider", "Slider and a Try button, because there is a battlefield to play it over"),
 ("About › Help", "Help & glossary, Send feedback", "The same, and Keys and help for the battlefield"),
 ("Playmat help line", "“Goes on your seat in your next game.”", "“Saved for this game and your next ones.”"),
 ("Account menu", "Settings, Admin, Help, Feedback, Sign out", "The same, and four links back to the app's pages"),
 ("Battlefield ▾", "Does not exist: there is no game", "Game actions only"),
 ("Camera ▾", "Does not exist: there is nothing to look at", "Everything you adjust while looking at the battlefield"),
 ("Saving", "Close, until something changes. Then Cancel and Save.", "The same. A change previews live on the battlefield behind the window."),
]

DECISIONS = [
 ("D1", "Settings becomes a window everywhere; the Settings page retires",
  "One component, opened over whatever you were doing, in the app and in a game. The addresses #settings and #admin keep working: they open the window on the right tab.",
  "Keep the page in the app and use the window only in Play. Costs: two layouts to keep in step, which is how today's drift started."),
 ("D2", "One save rule: Close until something changes, then Cancel and Save",
  "Keeps your Oct 25 decision (Save and Cancel, bottom right). A changed control previews live; the footer says “2 changes not saved” and the changed tab gets a dot. Buttons that do something now (Sync now, Save backup, Delete account…) are not part of Save.",
  "Save everything the moment it changes, as the Settings page does today. Simpler, but it drops Cancel, which you asked for in Play."),
 ("D3", "Skin and Term definitions leave the Menu for Settings › Appearance",
  "This reverses your Oct 28 decision (“The menu holds You, Skin, Help and Sign out”). The Menu becomes: who you are, Settings, Admin, Help, Feedback, Sign out. One home for theme instead of two that disagree (3 skins in the Menu, 6 cards on the page).",
  "Keep a Dark · Light · System row in the Menu as a shortcut, with the skin cards only in Settings."),
 ("D4", "Tab names and order; “General” retires",
  "Account · Appearance · Gameplay · Video · Audio · AI Coach · Library & data · About · Admin. Your Oct 26 names Video, Audio and Gameplay stay. “General” goes, because everything in it has a named home now.",
  "Keep “General” as the first tab in Play. Costs: a second catch-all to maintain."),
 ("D5", "In Play: Background moves to Settings › Video, the Pages flyout moves to the avatar menu, End game and Concede live only in Battlefield ▾",
  "The menu that was Table ▾ becomes actions only, one level deep, no side flyout. You moved Background into Table ▾ earlier (ROB-220); this moves it once more, next to the other Realm view settings, and names it Battlefield.",
  "Leave the land's picker in the menu as the one setting there."),
 ("D6", "Card sizes and HUD text live only in Camera ▾",
  "They are the things you set by eye with the battlefield in view, so they sit with Tilt and Zoom and leave the Settings window. Merging the three card-size sliders into fewer is left to ROB-20.",
  "Mirror them in Settings › Video as well. Costs: the duplicate this work is removing."),
 ("D7", "New names: Battlefield for Table, Realm for 3D, Playmat for Focus. Realm is the default; only the landscapes are offered",
  "Your words, Dec 27: “Table is no longer the right word. Something like battlefield or wargrounds.” The play surface is the battlefield, the word the rules already use for the zone every player shares; the session is the game (Leave game, Game rules). The word is one constant in the code. The 3D view is named Realm: short, and it says you step into a living place. The flat view is named Playmat, your word, because that is where the playmats show. Realm is listed first and is what a device opens in; a device that kept the old Focus view moves to Realm once, which you confirmed. The filmed rooms, their videos and the table designs stay gone: the picker offers Meadow, Goblin Badlands and Island Beach, and a test fails if anything else is ever offered.",
  "Each name is one constant, so any of them is one word to change: Wargrounds for Battlefield; Vista, Warfront or Overworld for Realm. Playmats are kept, as you confirmed."),
]

PHASES = [
 ("0", "Approval", "You", "This page. Nothing in the product changes until you approve the screens and the hierarchy, and answer D1 to D6.", "—"),
 ("1", "The Settings window and the app's tabs", "Workshop",
  "A tab registry, the drill-in pane, the Close ↔ Cancel/Save footer, and the phone sheet. Account, Appearance, AI Coach, Library & data and About move in. ⚙ Settings in the rail, the slimmer account menu, #settings opens the window.",
  "settings-r3, account-menu-r4, menu-help, invite-settings, a11y-app, feature-wiring, asset-versions"),
 ("2", "The Admin tab", "Workshop, with the Shared contract",
  "Admin's panes become drill-ins inside the tab. The Admin window and the Admin page retire; #admin opens Settings › Admin. The server rules do not change.",
  "admin-ui, admin-ui-browser, admin-window, admin-ai-ui, admin-ai-model, admin-ai-table"),
 ("3", "Gameplay, Video and Audio, from one source", "Play",
  "One definition of each row, used by the app and by Play. The board's ⚙ opens the same window with its live preview and restore. The four-tab Play settings window is removed. Restore Play defaults covers every key.",
  "board-settings-window, settings-play-defaults, board-table-menu-settings, a11y-board"),
 ("4", "Battlefield ▾ and Camera ▾", "Play",
  "Table ▾ becomes Battlefield ▾, regrouped into View, This game, Leave; the flyout removed; pages move to the avatar menu; Background moves to Video as Battlefield. Camera ▾ regrouped into View, Camera, Sizes, Layout, with every slider kept and Realm first. ROB-725: every “table” a player reads becomes “battlefield” or “game”; 3D becomes Realm and Focus becomes Playmat; Realm is the default; a test keeps rooms, videos and table designs from coming back.",
  "board-table-menu-settings, board-3d-camera, table-camera-layout, board-flat-views, a11y-board"),
 ("5", "Finish", "Both",
  "Help and tour copy that names the old menus, visual acceptance at 390, 1136 and 1400 px in both views, and the old code paths deleted.",
  "the full suite, tools/local-ci.sh"),
]

RISKS = [
 ("ROB-338 (Admin pane, owner only) is in progress in another session", "Phase 2 touches the same files. I will read its branch first and build on it, or wait for it to land."),
 ("Two lanes, one feature", "Phases are split so each pull request stays inside one lane: 1 and 2 in Workshop, 3 and 4 in Play."),
 ("Tests that assert the old menus", "About 16 suites name the old structure. Each is rewritten to assert the new one in the same pull request. None is skipped or weakened."),
 ("Deep links and muscle memory", "#settings, #admin, the budget link and Your Profile all keep working and land on the right tab."),
 ("The game must never scroll", "The window is a dialog over the battlefield; it does not change the board's layout. Camera ▾ stays inside the viewport at every size and scrolls inside itself if it must."),
 ("Mid-game safety", "Opening Settings does not pause or pass anything. Concede and End game leave the window entirely, so a stray click in Settings cannot end a game."),
]

REFS = [
 ("Canva, web: a settings window with sections down the left and one primary button", "https://mobbin.com/screens/7a05a7ff-b971-4be8-8d11-0ed861afdbc2"),
 ("Spellbook: settings rows that drill in with a chevron, switches on the right", "https://mobbin.com/screens/68fc8cc2-e396-42ad-bf11-82c3777c452b"),
 ("Discord, iOS: grouped sliders and switches, each with one line of help", "https://mobbin.com/screens/36de31de-20b3-4f44-bba5-fc28136239b4"),
 ("Insight Timer: live sliders with Cancel and Save", "https://mobbin.com/screens/9b8f7e2f-2498-458a-9aa5-84692126da66"),
]

# ---------------------------------------------------------------- the screens
A, B = "shots/after/", "shots/before/"
def fig(src, title, cap, cls=""):
    return (f'<figure class="shot {cls}"><button type="button" class="zoom" data-src="{src}" data-cap="{e(title)}" aria-label="Enlarge: {e(title)}">'
            f'<img src="{src}" alt="{e(title)}" loading="lazy"></button><figcaption><b>{e(title)}</b>{e(cap)}</figcaption></figure>')
def grid(items, cls=""):
    return f'<div class="shots {cls}">' + "".join(fig(*i) for i in items) + "</div>"

APP_ENTRY = [
 (A+"app-10-rail-and-account-menu.webp", "Rail and account menu, owner", "⚙ Settings sits above your name in the rail. The menu is who you are, then where to go. Admin carries a lock and is drawn only for you."),
 (A+"app-25-account-menu-non-owner.webp", "Account menu, everyone else", "The same menu without the Admin row."),
]
APP_TABS = [
 (A+"app-11-settings-account.webp", "Account", "Sign-in, profile, invitations, and the one destructive action that belongs to the account."),
 (A+"app-12-settings-appearance.webp", "Appearance", "Three skins and a Dark · Light · System mode. Term definitions moved here from the Menu."),
 (A+"app-13-settings-gameplay.webp", "Gameplay", "The rows that were split between the Settings page and Play, together. “This device” marks what does not follow you to another device."),
 (A+"app-16-settings-video.webp", "Video", "The land you play on, now called Battlefield, joins the other Realm view settings. The note at the bottom says where sizes and zoom are: Camera."),
 (A+"app-17-settings-audio.webp", "Audio", "Sound can be set before a game for the first time."),
 (A+"app-18-settings-ai-coach-unsaved.webp", "AI Coach, with unsaved changes", "The save rule: the footer turns into “2 changes not saved · Cancel · Save” and the changed tab gets a dot."),
 (A+"app-19-settings-library-data.webp", "Library & data", "Budget, backup, export, history, maintenance, and the danger zone last."),
 (A+"app-20-settings-about.webp", "About", "Release, data ages, help and legal."),
 (A+"app-21-settings-admin.webp", "Admin, owner only", "Below a rule, with a lock. Each row drills into what is a section of the Admin page today."),
 (A+"app-24-settings-non-owner-no-admin-tab.webp", "The same window for everyone else", "No Admin tab, no gap where it would be."),
]
NESTED = [
 (A+"app-14-settings-gameplay-drill-modules.webp", "Gameplay › Side drawer modules", "The pane is replaced, the tabs stay. “‹ Gameplay” goes back. Today this is a second window over the first."),
 (A+"app-15-settings-gameplay-drill-confirmations.webp", "Gameplay › Confirmations", "The same pattern. What always asks is listed so nobody hunts for a switch that does not exist."),
 (A+"app-22-settings-admin-drill-ai-model.webp", "Admin › AI model", "An Admin page section, as a drill-in."),
 (A+"app-23-settings-admin-drill-people.webp", "Admin › People and invites", "A table fits the pane; the Invite button is a shortcut to the one invitation form."),
]
PLAY_HEAD = [
 (A+"play-10-header.webp", "The Play header", "Battlefield ▾ · Camera ▾ · ⚙ · ✉ · you. Three places, each with one job."),
 (A+"play-18-account-menu.webp", "Account menu in a game", "The app's menu, plus the four pages that used to hide in a flyout off Table ▾."),
]
PLAY_TABLE = [
 (A+"play-11-battlefield-menu.webp", "Battlefield ▾", "Actions only, in three groups: View, This game, Leave. One level deep. No settings, no flyout."),
 (A+"play-12-battlefield-menu-end-game-asks-in-place.webp", "Battlefield ▾, End game asks in place", "The confirmation opens inside the menu, where the click was."),
]
PLAY_CAMERA = [
 (A+"play-13-camera-realm.webp", "Camera ▾, Realm view", "Still a dropdown, still live, every slider kept. Realm, the 3D view, is first and is the default. Grouped: View, Camera, Sizes, Layout. Icon, name, slider, value on one line. The footer says the two things that are true of all of them."),
 (A+"play-14-camera-playmat.webp", "Camera ▾, Playmat view", "The same groups. Tilt, My side and Playable area give way to Mat width and Mat height; nothing else moves."),
]
PLAY_SETTINGS = [
 (A+"play-15-settings-gameplay.webp", "Settings in a game: Gameplay", "The same window and tabs as the app. The one difference on this tab: a Try button beside Callouts."),
 (A+"play-16-settings-video.webp", "Settings in a game: Video", "Changes preview on the battlefield behind the window."),
 (A+"play-17-settings-admin.webp", "Settings in a game: Admin", "Your Admin tab is here too, so there is one place to look."),
]
PHONE = [
 (A+"phone-10-settings-list.webp", "1. Settings", "On a phone the tabs are the first screen."),
 (A+"phone-11-settings-gameplay.webp", "2. A tab", "“‹ Settings” goes back. Sliders take the full width."),
 (A+"phone-12-settings-gameplay-drill-modules.webp", "3. A drill-in", "The same back pattern, one level deeper."),
 (A+"phone-13-settings-admin.webp", "Admin on a phone", "Owner only, as everywhere."),
]
BEFORE_APP = [
 (B+"app-01-menu.webp", "Menu", "You, Skin, Help, Sign out. No Settings row."),
 (B+"app-03-settings-page.webp", "Settings page", "Nine cards down one long page. Scroll inside the frame."),
 (B+"app-04-ai-coach-modal.webp", "AI Coach window", "Opened from a button on the Settings page."),
 (B+"app-05-confirmations-modal.webp", "Confirmations window", "Opened from Appearance."),
 (B+"app-02-admin-window.webp", "Admin window", "Two tabs, with buttons that jump to a page."),
 (B+"app-06-admin-page-overview.webp", "Admin page", "A separate page with its own sections."),
]
BEFORE_PLAY = [
 (B+"play-3d-01-table-menu.webp", "Table ▾", "Actions, a Background setting, and a door to Play settings, mixed."),
 (B+"play-3d-02-table-menu-pages-flyout.webp", "Table ▾ › CrankMagic Pages", "A second menu flies out sideways."),
 (B+"play-3d-03-camera-menu.webp", "Camera ▾", "One ungrouped column of sliders."),
 (B+"play-3d-04-settings-general.webp", "Play settings › General", "A catch-all, with two rows that open more windows."),
 (B+"play-3d-05-settings-video.webp", "Play settings › Video", "A third card-size slider."),
 (B+"play-3d-07-settings-gameplay.webp", "Play settings › Gameplay", "End game and Concede again."),
 (B+"play-3d-08-account-menu.webp", "Header avatar", "The app's Menu, with Skin."),
 (B+"play-focus-03-camera-menu.webp", "Camera ▾, Focus view", "The Focus view's sliders."),
]

# ---------------------------------------------------------------- html
def tag(s, kind):
    return f'<span class="tag {kind}">{e(s)}</span>' if s else '<span class="dash">—</span>'
def htable(groups):
    rows = []
    for g, items in groups:
        rows.append(f'<tr class="g"><th colspan="5" scope="colgroup">{e(g)}</th></tr>')
        for name, ctl, saved, where, today in items:
            drill = name.endswith("›")
            rows.append(f'<tr><th scope="row" class="{ "drill" if drill else "" }">{e(name)}</th><td>{e(ctl)}</td>'
                        f'<td>{tag(saved, "dev" if saved == DEV else "acc")}</td><td>{tag(where, "play" if where == PLAY else "both")}</td><td class="today">{e(today)}</td></tr>')
    return ('<div class="tw"><table class="h"><thead><tr><th scope="col">Setting</th><th scope="col">Control</th><th scope="col">Saved to</th>'
            '<th scope="col">Where</th><th scope="col">Lives today</th></tr></thead><tbody>' + "".join(rows) + '</tbody></table></div>')

def count(groups): return sum(len(i) for _, i in groups)
n_settings = sum(count(g) for _, _, _, g in SETTINGS)

tabs_html = "".join(
    f'<details class="menu" {"open" if i < 1 else ""}><summary><span class="n">{i+1}</span><span class="t">{e(name)}{" <span class=lock>owner only</span>" if name == "Admin" else ""}</span>'
    f'<span class="s">{e(line)}</span><span class="c">{count(groups)} rows</span></summary>{htable(groups)}</details>'
    for i, (name, _id, line, groups) in enumerate(SETTINGS))

def other(title, line, groups, where):
    return (f'<details class="menu"><summary><span class="n">{where}</span><span class="t">{e(title)}</span><span class="s">{e(line)}</span>'
            f'<span class="c">{count(groups)} rows</span></summary>{htable(groups)}</details>')

today_html = "".join(
    f'<div class="today-col"><h4>{e(app)}</h4>' + "".join(
        f'<div class="today-menu"><b>{e(m)}</b><ul>' + "".join(f"<li>{e(x)}</li>" for x in items) + "</ul></div>" for m, items in menus) + "</div>"
    for app, menus in TODAY)

tree = """
<div class="tree" role="img" aria-label="Three places: the Settings window, the Camera dropdown and the Battlefield dropdown, reached from the header; the account menu links to Settings">
  <div class="place p1"><span class="k">Settings ⚙</span><b>Set once</b><p>Everything you set and leave. One window, the same in the app and in a game. Nine tabs; nested things drill in.</p><span class="w">App + Play</span></div>
  <div class="place p2"><span class="k">Camera ▾</span><b>Adjust by eye</b><p>What you change while looking at the battlefield: view, tilt, zoom, sizes, layout. A live dropdown.</p><span class="w">Play only</span></div>
  <div class="place p3"><span class="k">Battlefield ▾</span><b>Do something</b><p>Actions for this game: history, rules, concede, leave. Never a setting.</p><span class="w">Play only</span></div>
  <div class="place p4"><span class="k">You (avatar)</span><b>Who and where</b><p>Your name and sync state, then shortcuts: Settings, Admin, Help, Feedback, Sign out.</p><span class="w">App + Play</span></div>
</div>"""

decisions_html = "".join(
    f'<article class="dec"><header><span class="id">{d}</span><h4>{e(t)}</h4></header><p>{e(rec)}</p><p class="alt"><b>Or:</b> {e(alt)}</p></article>'
    for d, t, rec, alt in DECISIONS)

def simple_table(head, rows, cls=""):
    return (f'<div class="tw"><table class="h {cls}"><thead><tr>' + "".join(f'<th scope="col">{e(h)}</th>' for h in head) + "</tr></thead><tbody>"
            + "".join("<tr>" + "".join((f'<th scope="row">{e(c)}</th>' if i == 0 else f"<td>{e(c)}</td>") for i, c in enumerate(r)) + "</tr>" for r in rows)
            + "</tbody></table></div>")

before_app = f'<details class="before"><summary>Today, for comparison: the app ({len(BEFORE_APP)} screens)</summary>{grid(BEFORE_APP, "three")}</details>' if with_before else ""
before_play = f'<details class="before"><summary>Today, for comparison: Play ({len(BEFORE_PLAY)} screens)</summary>{grid(BEFORE_PLAY, "three")}</details>' if with_before else ""

CSS = r"""
:root{--bg:#f6f4ef;--panel:#fffdf8;--ink:#1b2230;--muted:#5d6676;--line:#dcd6c8;--soft:#eeeae0;--accent:#2f5fd0;--accent-ink:#fff;--play:#1f7a55;--play-bg:#e2f1e9;--dev:#8a5a12;--dev-bg:#f6ead2;--acc:#3b4a8c;--acc-bg:#e6e9f7;--warn:#a23a2a;--warn-bg:#f8e6e1;--shadow:0 1px 2px #0000000f,0 8px 24px #0000000d;--font:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#0f1218;--panel:#171c26;--ink:#eef1f6;--muted:#9aa5b8;--line:#2b3342;--soft:#1e2532;--accent:#7ea2ff;--accent-ink:#0c1220;--play:#7fd3ab;--play-bg:#15302a;--dev:#e7c078;--dev-bg:#33290f;--acc:#b3c0ff;--acc-bg:#1f2747;--warn:#ff9c8a;--warn-bg:#3a1c17;--shadow:0 1px 2px #0006,0 8px 24px #0005}}
:root[data-theme="dark"]{--bg:#0f1218;--panel:#171c26;--ink:#eef1f6;--muted:#9aa5b8;--line:#2b3342;--soft:#1e2532;--accent:#7ea2ff;--accent-ink:#0c1220;--play:#7fd3ab;--play-bg:#15302a;--dev:#e7c078;--dev-bg:#33290f;--acc:#b3c0ff;--acc-bg:#1f2747;--warn:#ff9c8a;--warn-bg:#3a1c17;--shadow:0 1px 2px #0006,0 8px 24px #0005}
*{box-sizing:border-box}
html{scroll-behavior:smooth;scroll-padding-top:64px}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 var(--font);-webkit-text-size-adjust:100%}
a{color:var(--accent)}
.wrap{max-width:1180px;margin:0 auto;padding:0 20px}
nav.top{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
nav.top .wrap{display:flex;gap:4px;align-items:center;overflow-x:auto;padding-top:8px;padding-bottom:8px}
nav.top a{flex:none;padding:6px 10px;border-radius:8px;color:var(--muted);text-decoration:none;font-weight:600;font-size:14px;white-space:nowrap}
nav.top a:hover{background:var(--soft);color:var(--ink)}
nav.top .brand{color:var(--ink);margin-right:8px}
header.hero{padding:48px 0 28px}
.eyebrow{font:700 12px/1 var(--font);letter-spacing:.12em;text-transform:uppercase;color:var(--accent)}
h1{margin:10px 0 12px;font-size:clamp(30px,4.6vw,46px);line-height:1.08;letter-spacing:-.02em;text-wrap:balance}
.lede{max-width:66ch;margin:0;font-size:18px;color:var(--muted)}
.status{display:inline-flex;align-items:center;gap:8px;margin-top:18px;padding:8px 12px;border:1px solid var(--line);border-radius:999px;background:var(--panel);font-size:14px;font-weight:600}
.status i{width:8px;height:8px;border-radius:50%;background:#d9902b}
.stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:28px 0 0}
.stat{padding:16px;border:1px solid var(--line);border-radius:14px;background:var(--panel)}
.stat b{display:block;font-size:30px;line-height:1.1;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.stat span{color:var(--muted);font-size:14px}
section{padding:40px 0;border-top:1px solid var(--line)}
h2{margin:0 0 6px;font-size:28px;letter-spacing:-.01em}
h2+p.sub{margin:0 0 22px;max-width:72ch;color:var(--muted)}
h3{margin:30px 0 4px;font-size:20px}
h3+p{margin:0 0 14px;max-width:72ch;color:var(--muted)}
h4{margin:0;font-size:16px}
.tree{display:grid;grid-template-columns:1.25fr 1fr 1fr 1fr;gap:12px}
.place{position:relative;padding:16px;border:1px solid var(--line);border-radius:14px;background:var(--panel);box-shadow:var(--shadow)}
.place .k{display:inline-block;padding:3px 9px;border-radius:8px;background:var(--ink);color:var(--bg);font:700 13px/1.4 var(--font)}
.place b{display:block;margin-top:10px;font-size:18px}
.place p{margin:4px 0 12px;color:var(--muted);font-size:14.5px}
.place .w{font:700 11px/1 var(--font);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.place.p1{border-color:var(--accent)}
.rules{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 28px;margin:22px 0 0;padding:0;list-style:none;counter-reset:r}
.rules li{counter-increment:r;position:relative;padding-left:38px;font-size:15.5px}
.rules li::before{content:counter(r);position:absolute;left:0;top:1px;width:26px;height:26px;border-radius:50%;background:var(--soft);border:1px solid var(--line);font:700 13px/24px var(--font);text-align:center}
.rules b{display:block}
.rules span{color:var(--muted)}
.decs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.dec{padding:16px;border:1px solid var(--line);border-radius:14px;background:var(--panel)}
.dec header{display:flex;gap:10px;align-items:baseline}
.dec .id{flex:none;padding:2px 8px;border-radius:6px;background:var(--accent);color:var(--accent-ink);font:700 13px/1.5 var(--font)}
.dec p{margin:8px 0 0;font-size:14.5px}
.dec .alt{color:var(--muted)}
details.menu{border:1px solid var(--line);border-radius:14px;background:var(--panel);margin:0 0 10px;overflow:hidden}
details.menu>summary{display:grid;grid-template-columns:auto minmax(120px,190px) minmax(0,1fr) auto;gap:12px;align-items:center;padding:12px 16px;cursor:pointer;list-style:none}
details.menu>summary::-webkit-details-marker{display:none}
details.menu>summary .n{min-width:28px;height:28px;padding:0 8px;border-radius:999px;background:var(--soft);border:1px solid var(--line);font:700 12px/26px var(--font);text-align:center;white-space:nowrap}
details.menu>summary .t{font-weight:700;font-size:17px}
details.menu>summary .s{color:var(--muted);font-size:14px}
details.menu>summary .c{color:var(--muted);font-size:13px;font-variant-numeric:tabular-nums;white-space:nowrap}
details.menu>summary .c::after{content:" ▸"}
details.menu[open]>summary .c::after{content:" ▾"}
details.menu[open]>summary{border-bottom:1px solid var(--line)}
.lock{margin-left:6px;padding:1px 7px;border-radius:999px;background:var(--warn-bg);color:var(--warn);font:700 11px/1.6 var(--font);vertical-align:2px}
.tw{overflow-x:auto}
table.h{width:100%;border-collapse:collapse;font-size:14px;min-width:760px}
table.h th,table.h td{padding:8px 12px;text-align:left;vertical-align:top;border-top:1px solid var(--line)}
table.h thead th{border-top:0;font:700 11px/1.3 var(--font);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
table.h tbody th{font-weight:600;width:24%}
table.h tbody th.drill{color:var(--accent)}
table.h tr.g th{background:var(--soft);font:700 12px/1.3 var(--font);letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
table.h td.today{color:var(--muted);width:32%}
table.h.plain{min-width:640px}
.tag{display:inline-block;padding:1px 8px;border-radius:999px;font:600 12px/1.6 var(--font);white-space:nowrap}
.tag.acc{background:var(--acc-bg);color:var(--acc)}.tag.dev{background:var(--dev-bg);color:var(--dev)}.tag.both{background:var(--soft);color:var(--muted)}.tag.play{background:var(--play-bg);color:var(--play)}
.dash{color:var(--muted)}
.legend{display:flex;flex-wrap:wrap;gap:8px 18px;margin:0 0 16px;font-size:14px;color:var(--muted)}
.today-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.today-col{padding:16px;border:1px solid var(--line);border-radius:14px;background:var(--panel)}
.today-menu{margin-top:12px}
.today-menu ul{margin:4px 0 0;padding-left:18px;color:var(--muted);font-size:14px}
.shots{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.shots.three{grid-template-columns:repeat(3,minmax(0,1fr))}
.shots.four{grid-template-columns:repeat(4,minmax(0,1fr))}
figure.shot{margin:0;min-width:0}
.zoom{display:block;width:100%;padding:0;border:1px solid var(--line);border-radius:12px;background:#0b0e14;overflow:hidden;cursor:zoom-in;max-height:520px}
.shots.four .zoom{max-height:none}
.zoom img{display:block;width:100%;height:auto}
.zoom:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
figcaption{margin-top:8px;font-size:14px;color:var(--muted)}
figcaption b{display:block;color:var(--ink);font-size:15px}
details.before{margin-top:18px;border:1px dashed var(--line);border-radius:14px;padding:0 16px}
details.before>summary{padding:12px 0;cursor:pointer;font-weight:600;color:var(--muted)}
details.before[open]{padding-bottom:16px}
details.before .zoom{max-height:300px;overflow:auto;cursor:zoom-in}
.callout{margin:18px 0 0;padding:14px 16px;border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:10px;background:var(--panel);font-size:15px}
ul.refs{padding-left:18px;font-size:15px}
footer{padding:28px 0 60px;border-top:1px solid var(--line);color:var(--muted);font-size:14px}
dialog.lb{width:min(1500px,96vw);max-width:96vw;max-height:94vh;padding:0;border:1px solid var(--line);border-radius:14px;background:#0b0e14;color:#eef1f6;overflow:hidden}
dialog.lb::backdrop{background:#000c}
dialog.lb .bar{display:flex;align-items:center;gap:12px;padding:8px 12px;border-bottom:1px solid #2b3342;font-size:14px}
dialog.lb .bar b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
dialog.lb button{min-height:34px;padding:4px 12px;border:1px solid #3a4558;border-radius:8px;background:#171c26;color:inherit;font:600 14px/1 var(--font);cursor:pointer}
dialog.lb .img{overflow:auto;max-height:calc(94vh - 52px)}
dialog.lb img{display:block;max-width:100%;height:auto;margin:0 auto}
@media (max-width:900px){.tree,.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.decs,.today-grid,.rules{grid-template-columns:minmax(0,1fr)}.shots,.shots.three{grid-template-columns:minmax(0,1fr)}.shots.four{grid-template-columns:repeat(2,minmax(0,1fr))}details.menu>summary{grid-template-columns:auto minmax(0,1fr) auto}details.menu>summary .s{display:none}}
@media (max-width:480px){.tree,.stats{grid-template-columns:minmax(0,1fr)}}
"""

JS = r"""
const lb=document.querySelector('dialog.lb'),im=lb.querySelector('img'),cap=lb.querySelector('.bar b');
const all=[...document.querySelectorAll('.zoom')];let at=0;
const show=i=>{at=(i+all.length)%all.length;im.src=all[at].dataset.src;im.alt=all[at].dataset.cap;cap.textContent=all[at].dataset.cap;lb.querySelector('.img').scrollTop=0};
all.forEach((b,i)=>b.addEventListener('click',()=>{show(i);lb.showModal()}));
lb.querySelector('[data-prev]').addEventListener('click',()=>show(at-1));
lb.querySelector('[data-next]').addEventListener('click',()=>show(at+1));
lb.querySelector('[data-close]').addEventListener('click',()=>lb.close());
lb.addEventListener('click',e=>{if(e.target===lb)lb.close()});
lb.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')show(at-1);if(e.key==='ArrowRight')show(at+1)});
document.querySelector('[data-open-all]').addEventListener('click',e=>{const ds=[...document.querySelectorAll('details.menu')],open=ds.some(d=>!d.open);ds.forEach(d=>d.open=open);e.target.textContent=open?'Collapse all':'Expand all'});
"""

page = f"""<!DOCTYPE html>
<html lang="en-US">
<head>
<meta charset="utf-8">
<title>CrankMagic unified Settings: the approved design</title>
<meta name="claude:search" content="A design proposal for one Settings window shared by the CrankMagic app and its in-game board, with an owner-only Admin tab. The page holds the hierarchy of every setting in each menu, mockup screenshots of each menu, nested drill-ins, the camera dropdown and phone layouts, six decisions to approve, and a phased execution plan. A long document with tables and an image gallery; also called a settings redesign approval packet or information architecture review.">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>{CSS}</style>
</head>
<body>
<nav class="top" aria-label="Sections"><div class="wrap">
<a class="brand" href="#top">Unified Settings</a>
<a href="#model">Model</a><a href="#decisions">Decisions</a><a href="#hierarchy">Hierarchy</a><a href="#app-screens">App screens</a><a href="#play-screens">Play screens</a><a href="#nested">Nested</a><a href="#camera">Camera</a><a href="#phone">Phone</a><a href="#plan">Plan</a>
</div></nav>

<header class="hero" id="top"><div class="wrap">
<div class="eyebrow">CrankMagic · approved design · Dec 27, 2026</div>
<h1>One Settings window, the same in the app and in a game</h1>
<p class="lede">Today a setting can live in any of ten menus, pages and windows, and a dozen live in two or three at once. This proposal gives every setting one home, puts Admin inside Settings as a tab only you see, and leaves Play with three places that each do one job. The play surface is now called the battlefield; its two views are Realm (3D, the default) and Playmat.</p>
<div class="status"><i></i>Approved Dec 27, 2026. Being built as ROB-724 and ROB-725.</div>
<div class="stats">
<div class="stat"><b>10 → 4</b><span>places to look: Settings, Camera, Battlefield, and your account menu</span></div>
<div class="stat"><b>{len(DUPES)}</b><span>settings that exist in two or three places today, each given one home</span></div>
<div class="stat"><b>0</b><span>windows that open over another window. Nested things drill in.</span></div>
<div class="stat"><b>{n_settings}</b><span>rows in the Settings window, across 9 tabs (8 for everyone but you)</span></div>
</div>
</div></header>

<section id="model"><div class="wrap">
<h2>The model</h2>
<p class="sub">Four places, sorted by what you are doing when you reach for them. If you know what you want to do, you know where it is.</p>
{tree}
<ol class="rules">
<li><b>One home per setting.</b><span>A control exists once. Anywhere else gets, at most, a shortcut that opens its home.</span></li>
<li><b>Mirrored, not copied.</b><span>The app and Play open the same window, built from the same list of rows. They cannot drift apart again.</span></li>
<li><b>Nested means drill in.</b><span>A row with › replaces the pane and shows “‹ Back”. Never a window over a window, never a menu that flies out sideways.</span></li>
<li><b>Dropdowns are one level deep.</b><span>Battlefield ▾ and Camera ▾ group their rows under small headings instead of opening further menus.</span></li>
<li><b>“This device” is said out loud.</b><span>A setting that does not follow your account to another device carries a small tag saying so.</span></li>
<li><b>One save rule.</b><span>The footer says Close until something changes, then “N changes not saved · Cancel · Save”. Changes preview live.</span></li>
</ol>
<h3>Where the app and Play differ, and only there</h3>
<p>Everything not in this table is identical in both.</p>
{simple_table(["", "CrankMagic app", "CrankMagic Play"], DIFFS, "plain")}
</div></section>

<section id="decisions"><div class="wrap">
<h2>Seven decisions, as approved</h2>
<p class="sub">You approved D1 to D6 as recommended on Dec 27. D7 is what you added afterward. Each shows what was chosen first and the alternative second; D3 and D5 replace something you decided before.</p>
<div class="decs">{decisions_html}</div>
</div></section>

<section id="hierarchy"><div class="wrap">
<h2>Hierarchy: what lives in which menu</h2>
<p class="sub">Every row of every menu as proposed, with the control it uses, where its value is saved, whether Play or the app shows it, and where it lives today. A name ending in › drills in.</p>
<div class="legend"><span>{tag(ACC,"acc")} follows you to any device</span><span>{tag(DEV,"dev")} stays on this browser</span><span>{tag(BOTH,"both")} identical in both</span><span>{tag(PLAY,"play")} only in a game</span><button type="button" data-open-all style="margin-left:auto;padding:4px 12px;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--ink);font:600 13px/1.4 var(--font);cursor:pointer">Expand all</button></div>
<h3>Settings ⚙ window</h3>
<p>Nine tabs, in this order. App and Play.</p>
{tabs_html}
<h3>Account menu</h3>
<p>Your avatar in the Play header, your name chip in the app's rail. Identity and shortcuts; no settings.</p>
{other("Account menu", "Who you are, then where to go", ACCOUNT_MENU, "Both")}
<h3>Play only</h3>
<p>The two dropdowns in the game's header. Battlefield ▾ is the menu that is called Table ▾ today.</p>
{other("Battlefield ▾", "Game actions. Never a setting.", BATTLEFIELD_MENU, "Play")}
{other("Camera ▾", "What you adjust while looking at the battlefield. Live, no Save.", CAMERA_MENU, "Play")}
<h3>What was in two places, and where it lands</h3>
<p>The reconciliation, row by row.</p>
{simple_table(["Setting", "Copies today", "Where they are", "One home"], DUPES, "plain")}
<h3>What was missing on one side</h3>
<p>Settings you could reach in the app but not in a game, or the other way round.</p>
{simple_table(["Setting", "Today", "Proposed"], GAPS, "plain")}
<h3>Today's structure, for reference</h3>
<p>Ten surfaces across the app and Play.</p>
<div class="today-grid">{today_html}</div>
</div></section>

<section id="app-screens"><div class="wrap">
<h2>CrankMagic app: the screens</h2>
<p class="sub">Mockups drawn inside the running app with its real dialog, tabs, theme and type, so what you approve is what gets built. Sample data only. Select any screen to enlarge it.</p>
<h3>Getting there</h3>
<p>Settings has a visible door for the first time.</p>
{grid(APP_ENTRY)}
<h3>The nine tabs</h3>
<p>One window. Tabs down the left, rows on the right, the footer always in the same place.</p>
{grid(APP_TABS)}
{before_app}
</div></section>

<section id="nested"><div class="wrap">
<h2>How nested menus work</h2>
<p class="sub">A row with › replaces the pane, keeps the tabs where they are, and puts “‹ Tab › Here” at the top. One pattern for a module picker, a list of confirmations, and an Admin table.</p>
{grid(NESTED)}
<div class="callout"><b>What this replaces:</b> today Side Drawer Modules, AI Coach settings and Confirmations each open a second window on top of Settings, and in Play they close Settings first, so you lose your place and any unsaved change.</div>
</div></section>

<section id="play-screens"><div class="wrap">
<h2>CrankMagic Play: the screens</h2>
<p class="sub">The header keeps its two dropdowns, now Battlefield ▾ and Camera ▾, gains a ⚙, and each of the three gets one job.</p>
<h3>Header and account menu</h3>
<p>Battlefield for actions, Camera for the view, ⚙ for settings, your avatar for you.</p>
{grid(PLAY_HEAD)}
<h3>Battlefield ▾</h3>
<p>No settings left in it, and nothing that opens sideways.</p>
{grid(PLAY_TABLE)}
<h3>Settings in a game</h3>
<p>The same window as the app, over the game.</p>
{grid(PLAY_SETTINGS)}
{before_play}
</div></section>

<section id="camera"><div class="wrap">
<h2>Camera ▾: the sliders stay, in order</h2>
<p class="sub">As you asked, the camera controls stay in their dropdown and stay live. What changes: they are grouped, each row reads icon · name · slider · value, the duplicates elsewhere are gone, and the footer says what is true of all of them.</p>
{grid(PLAY_CAMERA)}
<div class="callout"><b>Reconciled with Settings:</b> Card size (Play settings › Video) and HUD text (Settings page › Play) are removed there and live only here. Settings › Video ends with a line that points to Camera, so nobody looks for sizes in the wrong place.</div>
</div></section>

<section id="phone"><div class="wrap">
<h2>On a phone</h2>
<p class="sub">The same window as a full-screen sheet. The tab list is the first screen; a tab is the second; a drill-in is the third. Back is always top left.</p>
{grid(PHONE, "four")}
</div></section>

<section id="plan"><div class="wrap">
<h2>Execution plan</h2>
<p class="sub">Five phases after your approval, each a pull request that stays inside one lane and ships with its tests rewritten to the new structure.</p>
{simple_table(["Phase", "What", "Lane", "Scope", "Suites it rewrites or runs"], PHASES, "plain")}
<h3>Risks and how each is handled</h3>
<p>What could go wrong, and what I will do about it.</p>
{simple_table(["Risk", "Handling"], RISKS, "plain")}
<h3>How each phase is accepted</h3>
<p>The same bar for every pull request.</p>
<ul class="refs">
<li>Every row in the hierarchy above exists exactly once in the product, checked by a test that walks the tab registry.</li>
<li>The app and Play render the same rows from the same definitions; a test compares them.</li>
<li>Admin: no tab, no markup and no request for anyone who is not the owner, and the server still refuses every Admin route for them.</li>
<li>Visual acceptance at 390, 1136 and 1400 px, in the Realm and Playmat views, with before and after screens in the pull request.</li>
<li>Keyboard: every tab, row, drill-in and Back is reachable; focus returns to the row that opened a drill-in.</li>
</ul>
<h3>References</h3>
<p>Patterns this borrows, by link.</p>
<ul class="refs">{"".join(f'<li><a href="{u}">{e(t)}</a></li>' for t, u in REFS)}</ul>
</div></section>

<footer><div class="wrap">Design for approval, Dec 27, 2026. All names, emails and figures in the screens are sample data.</div></footer>

<dialog class="lb" aria-label="Enlarged screen"><div class="bar"><b></b><button type="button" data-prev aria-label="Previous screen">‹</button><button type="button" data-next aria-label="Next screen">›</button><button type="button" data-close>Close</button></div><div class="img"><img alt=""></div></dialog>
<script>{JS}</script>
</body>
</html>
"""
os.makedirs(out, exist_ok=True)
open(os.path.join(out, "index.html"), "w").write(page)
missing = [s for lst in (APP_ENTRY, APP_TABS, NESTED, PLAY_HEAD, PLAY_TABLE, PLAY_CAMERA, PLAY_SETTINGS, PHONE) + ((BEFORE_APP, BEFORE_PLAY) if with_before else ()) for s, *_ in lst if not os.path.exists(os.path.join(out, s))]
print("rows in Settings:", n_settings, "| bytes:", len(page), "| missing images:", missing)
