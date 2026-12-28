/* UNIFIED SETTINGS: THE PROPOSAL, DRAWN INSIDE THE RUNNING APP (design for approval, 2026-12-27; not shipped).
 *
 * capture.mjs loads the real app, hooks the app's own feature registry to borrow its dialog (C.modal), its tabs
 * (C.tabbed) and its buttons, then calls the functions below to draw what is proposed over the real pages and the
 * real board. Nothing here saves anything: every control is a picture of the control it will be.
 *
 * One Settings window, the same in the workshop and in Play:
 *   Account · Appearance · Gameplay · Video · Audio · AI Coach · Library & data · About · Admin (the owner's only)
 * Beside it in Play: Battlefield (actions, never settings) and Camera (what you adjust while looking at the battlefield).
 * The play surface is "the battlefield" and the session is "the game" (Rob, 2026-12-27: "Table is no longer the right word"; ROB-725).
 * The two views are named Realm (the 3D landscape, first and the default) and Playmat (the flat mats; "Focus" until now).
 */
(() => {
  const C = () => globalThis.__C;
  const e = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  const sw = (on, label) => `<button type="button" class="su-switch" role="switch" aria-checked="${on}" aria-label="${e(label)}"><i></i></button>`;
  const slider = (label, v, min, max, text) => `<label class="su-slider"><input type="range" min="${min}" max="${max}" value="${v}" aria-label="${e(label)}"><output>${e(text ?? v + "%")}</output></label>`;
  const seg = (label, options, at) => `<span class="su-seg" role="group" aria-label="${e(label)}">${options.map((o, i) => `<button type="button" aria-pressed="${i === at}">${e(o)}</button>`).join("")}</span>`;
  const select = (label, options, at = 0) => `<select class="su-select" aria-label="${e(label)}">${options.map((o, i) => `<option${i === at ? " selected" : ""}>${e(o)}</option>`).join("")}</select>`;
  const btn = (label, cls = "") => `<button type="button" class="v-button ${cls}">${e(label)}</button>`;
  const scope = s => s ? `<span class="su-scope">${e(s)}</span>` : "";
  const row = (title, help, ctl, {wide = false, dev = "", danger = false} = {}) => `<div class="su-row${wide ? " is-wide" : ""}${danger ? " su-danger" : ""}"><div class="su-text"><b>${e(title)}${scope(dev)}</b>${help ? `<small>${e(help)}</small>` : ""}</div><div class="su-ctl">${ctl}</div></div>`;
  const nav = (title, help, value = "") => `<button type="button" class="su-row" data-su-nav="${e(title)}"><div class="su-text"><b>${e(title)}</b>${help ? `<small>${e(help)}</small>` : ""}</div><div class="su-ctl">${value ? `<span class="su-val">${e(value)}</span>` : ""}<span class="su-chev" aria-hidden="true">›</span></div></button>`;
  const group = (title, rows) => `<div class="su-group">${title ? `<h3>${e(title)}</h3>` : ""}<div class="su-card">${rows.join("")}</div></div>`;
  const crumb = (tab, here) => `<div class="su-crumb"><button type="button" aria-label="Back to ${e(tab)}">‹ ${e(tab)}</button><span>›</span><b>${e(here)}</b></div>`;
  const DEV = "This device";

  /* ---------- the tabs ---------- */
  const themes = () => {
    const skins = [["sapphire-obsidian", "Sapphire & Obsidian", "Obsidian black, a sapphire button"], ["bronze-basalt", "Bronze & Basalt", "Warm basalt, bronze edges"], ["chalk-coal", "Chalk & Coal", "High contrast: for a TV across the room"]];
    return `<div class="su-themes cm-theme-cards" role="group" aria-label="Theme">${skins.map(([k, label, line], i) => `<button type="button" class="cm-theme-card" aria-pressed="${i === 0}"><span class="cm-theme-swatch" data-palette="${k}" data-theme="dark" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><b></b><strong>${e(label)}</strong></span><small>${e(line)}</small></button>`).join("")}</div>`;
  };
  const TABS = ({play, owner}) => [
    {id: "account", icon: "👤", label: "Account", html: () =>
      group("Signed in", [
        row("owner@example.test", "Synced just now. Your library has a cloud copy.", btn("Sync now") + btn("Sign out")),
      ]) + group("Profile", [
        `<div class="su-row"><div class="su-text"><div class="su-profile"><span class="su-avatar" aria-hidden="true">S</span><div class="su-text"><b>Sample Owner</b><small>The name and picture other players see</small></div></div></div><div class="su-ctl">${btn("Edit profile")}${btn("Change email")}</div></div>`,
        nav("Invite someone", "Up to five people may join CrankMagic on your invitation", "2 of 5 used"),
      ]) + group("Danger zone", [
        row("Delete account", "Removes your cloud copy and your sign-in. This device keeps its library.", btn("Delete account…", "su-danger-btn"), {danger: true}),
      ])},
    {id: "appearance", icon: "◐", label: "Appearance", html: () =>
      group("Theme", [themes(), row("Mode", "System follows your device's light or dark setting", seg("Mode", ["Dark", "Light", "System"], 0))])
      + group("Reading", [
        row("Default card size", "Cards everywhere a view has not set its own: the hover preview, the inspector", slider("Default card size", 100, 60, 160), {wide: true, dev: DEV}),
        row("Reduce motion", "Stills animated backgrounds and transitions", sw(false, "Reduce motion")),
        row("Term definitions on hover", "Underlines game terms in rules text; hover one to read it", sw(false, "Term definitions on hover")),
      ])},
    {id: "gameplay", icon: "⚔", label: "Gameplay", html: () =>
      group("Your turn", [
        row("Stop at every step of my turn", "Off: steps with nothing for you to do pass by themselves. Your turn never ends without you.", sw(false, "Stop at every step of my turn")),
        row("Hold priority after I cast", "Keep priority to respond to your own spell", sw(false, "Hold priority after I cast"), {dev: DEV}),
        row("Skip my priority if no response is possible", "Pass for me when I have nothing I could do", sw(true, "Skip my priority if no response is possible"), {dev: DEV}),
      ]) + group("On the battlefield", [
        row("Callouts over the battlefield", "An attack, a hit, a counter, your turn, in a word over the board. Off at the left.", slider("Callouts over the battlefield", 60, 0, 100) + (play ? btn("Try") : ""), {wide: true}),
        row("Playmat", play ? "Everyone in the game sees it. Saved for this game and your next ones." : "Everyone in the game sees it. Goes on your seat in your next game.", select("Playmat", ["Felt", "Forge", "Cavern", "Sea", "Night"]), {dev: DEV}),
        nav("Side drawer modules", "Which modules sit in the left and right drawers", "6 shown"),
        nav("Confirmations", "Steps that ask before they act", "All on"),
      ])},
    {id: "video", icon: "🖥", label: "Video", html: () =>
      group("Realm view", [
        row("Graphics resolution", "Share of the screen's pixels the Realm view draws. Higher is sharper and works the graphics card harder.", slider("Graphics resolution", 100, 50, 200), {wide: true, dev: DEV}),
        row("Battlefield", "The land you play on", select("Battlefield", ["Meadow", "Goblin Badlands", "Island Beach"]), {dev: DEV}),
        row("Landscape motion", "Water, wind and cloud shadows. Off, the land stands still.", sw(true, "Landscape motion"), {dev: DEV}),
      ]) + group("Combat", [
        row("Holograms in combat", "Attackers and blockers stand up from their cards in the Realm view", sw(true, "Holograms in combat")),
        row("Effects", "The glow under holograms and the smoke where they clash. Off at the left.", slider("Effects", 60, 0, 100), {wide: true}),
      ]) + `<p class="su-note">Card sizes, HUD text, tilt and zoom are set while you look at the battlefield: ${play ? "Camera, in the header." : "Camera, in a game's header."}</p>`},
    {id: "audio", icon: "🔊", label: "Audio", html: () =>
      group("Sound", [
        row("Effects", "Cards, combat and the game's signals", slider("Effects volume", 50, 0, 100), {wide: true, dev: DEV}),
        row("Music", "", slider("Music volume", 18, 0, 100), {wide: true, dev: DEV}),
        row("Mute all", "", sw(false, "Mute all"), {dev: DEV}),
      ])},
    {id: "ai", icon: "✦", label: "AI Coach", html: () =>
      group("Deck advice", [
        row("Suggest cards I don't own", "Each priced, within the deck's own cost cap", sw(false, "Suggest cards I don't own")),
        row("Prefer what I own first", "The bench, then To buy and Watching, before anything else", sw(true, "Prefer what I own first")),
        row("Stay inside the deck's bracket", "Keeps to the game changers your deck's bracket allows", sw(true, "Stay inside the deck's bracket")),
        row("Advice length", "", seg("Advice length", ["Short", "Detailed"], 0)),
      ]) + group("In a game", [
        row("What the Coach may see", "", seg("What the Coach may see", ["My board and hand", "My board only"], 0)),
      ]) + group("Spending", [
        row("Last 24 hours", "AI features are invite-only. Nothing here turns one on.", `<span class="su-val">12¢ of your 100¢</span>`),
      ])},
    {id: "data", icon: "▤", label: "Library & data", html: () =>
      group("Budget", [
        row("Account budget", "Only informs: nothing is refused for money. Prices are US dollars, from Scryfall's daily market prices.", `<input class="su-input" inputmode="numeric" value="$1,200" aria-label="Account budget in dollars">`),
        nav("Per deck", "Each deck's budget against its cost", "6 decks · $186.40 left"),
      ]) + group("Backup and export", [
        row("Backup file", "An extra copy of your library, in a file you keep", btn("Save backup") + btn("Restore…")),
        row("Excel export", "", btn("Export") + btn("Email it…")),
      ]) + group("History", [
        nav("Every change", "Step back through what changed in your library", "Undo last"),
      ]) + group("Maintenance", [
        row("Reload with newest files", "Fetches this release's files again", btn("Reload")),
        row("Apply deck write-ups", "Descriptions and How to play for the Oct 21 decks", btn("Preview…")),
      ]) + group("Danger zone", [
        row("Reset all", "Decks and library back to the shipped starting point", btn("Reset all…", "su-danger-btn"), {danger: true}),
        row("Clear all data", "Removes the library, decks, history and cached card data from this device", btn("Clear…", "su-danger-btn"), {danger: true}),
      ])},
    {id: "about", icon: "ⓘ", label: "About", html: () =>
      group("This copy", [
        row("CrankMagic", "Release Dec 26, 2026 · Library revision 41 · saved just now", ""),
      ]) + group("Card data", [`<div class="su-dates"><span>Card catalog</span><span>18 days old</span><span>Prices</span><span>18 days old</span><span>Popularity</span><span>18 days old</span><span>Relationship graph</span><span>not loaded yet</span></div>`])
      + group("Help", [
        nav("Help & glossary", "How each page works, and what the game's terms mean"),
        ...(play ? [nav("Keys and help for the battlefield", "Shortcuts, the steps of a turn, what each drawer holds")] : []),
        nav("Send feedback", "Tell us what broke or what you want"),
      ]) + group("Legal", [`<div class="su-links"><a href="#">Privacy</a><a href="#">Terms</a><a href="#">Third-party notices</a><a href="#">License</a></div>`])},
    ...(owner ? [{id: "admin", icon: "🛡", label: "Admin", lock: true, html: () =>
      `<div class="su-only"><span aria-hidden="true">🔒</span>Only you see this tab. The server checks every request; hiding it is a convenience.</div>`
      + group("People", [
        nav("People and invites", "Who was invited, who was admitted, whether the email arrived", "14 invited · 11 admitted"),
        nav("Invite to CrankMagic", "Send an invitation by email", ""),
      ]) + group("AI", [
        nav("AI model", "The model the next AI call uses", "Claude Haiku 5.5"),
        nav("AI spend", "The last 24 hours, against the overall cap", "$1.25 of $5.00 · 4 calls"),
        nav("AI-only game", "Seat two to four AIs and watch them play", ""),
      ]) + group("Operations", [
        nav("Feature switches", "Read-only: changed in the Worker's configuration", "3 on · 5 off"),
        nav("Release and health", "The commit, profile and build date in production", "production · Dec 26, 2026"),
      ])}] : []),
  ];

  /* ---------- nested: a pane drills in ---------- */
  const DRILL = {
    "gameplay/modules": () => crumb("Gameplay", "Side drawer modules")
      + `<p class="su-note">Choose where each module appears. Reorder them with the arrows in the drawers.</p>`
      + `<div class="su-card"><table class="su-table"><thead><tr><th>Module</th><th class="c">Left</th><th class="c">Right</th><th class="c">Hidden</th></tr></thead><tbody>`
      + [["Actions", "always", ""], ["Boards", 0], ["On the Stack", 1], ["Mana Pool", 1], ["Resources", 1], ["History", 1], ["Chat", 1], ["AI Coach", 2]].map(([name, at, _]) => at === "always"
        ? `<tr><th scope="row">${name}</th><td colspan="3"><small>Always in the left drawer, so your decision stays in reach</small></td></tr>`
        : `<tr><th scope="row">${name}</th>${[0, 1, 2].map(i => `<td class="c"><input type="radio" name="m-${name}"${i === at ? " checked" : ""} aria-label="${name}: ${["Left", "Right", "Hidden"][i]}"></td>`).join("")}</tr>`).join("")
      + `</tbody></table></div>`,
    "gameplay/confirmations": () => crumb("Gameplay", "Confirmations")
      + group("Ask before", [
        row("Archiving a deck", "", sw(true, "Ask before archiving a deck")),
        row("Deleting an archived deck permanently", "", sw(true, "Ask before deleting an archived deck")),
      ]) + group("Always asked", [
        row("Concede and end game", "Confirmed before the game ends", `<span class="su-val">Always</span>`),
        row("Choices, targets and costs", "Cancel before you submit; Back keeps the previous selection", `<span class="su-val">Always</span>`),
      ]),
    "admin/model": () => crumb("Admin", "AI model")
      + `<p class="su-note">In use: <strong>Claude Haiku 5.5</strong>, from the built-in default. A change is the model of the next AI call, and it is kept.</p>`
      + `<div class="su-card"><table class="su-table"><thead><tr><th>Model</th><th>Choice</th></tr></thead><tbody>`
      + `<tr><th scope="row">Claude Haiku 5.5<br><small>claude-haiku-5-5</small></th><td><strong>In use</strong></td></tr>`
      + `<tr><th scope="row">Claude Sonnet 5.6<br><small>claude-sonnet-5-6</small></th><td>${btn("Use this model")}</td></tr>`
      + `<tr><th scope="row">Claude Opus 5.6<br><small>claude-opus-5-6</small></th><td><small>Not used: it costs more than the models allowed</small></td></tr>`
      + `</tbody></table></div><p class="su-note">Nothing to undo yet: the model has not been changed here.</p>`,
    "admin/people": () => crumb("Admin", "People and invites")
      + `<div class="su-row" style="padding:0;border:0;min-height:0"><div class="su-text"><small>14 invited · 11 admitted · 1 email failed</small></div><div class="su-ctl">${btn("Invite to CrankMagic", "primary")}</div></div>`
      + `<div class="su-card"><table class="su-table"><thead><tr><th>Name</th><th>Email</th><th>Invited</th><th>Admission</th><th>Email</th></tr></thead><tbody>`
      + [["Test Player", "player@example.test", "Dec 20, 2026", "Admitted", "Sent"], ["Second Player", "second@example.test", "Dec 18, 2026", "Admitted", "Sent"], ["Third Player", "third@example.test", "Dec 12, 2026", "Invited", "Failed"], ["Fourth Player", "fourth@example.test", "Dec 2, 2026", "Admitted", "Sent"]].map(r => `<tr><th scope="row">${r[0]}</th><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td></tr>`).join("")
      + `</tbody></table></div>`,
  };

  /* ---------- the window ---------- */
  const SU = globalThis.SU = {};
  SU.settings = ({play = false, owner = true, tab = "account", drill = null, dirty = null, phone = null} = {}) => {
    const c = C(), tabs = TABS({play, owner});
    const html = c.tabbed({id: "su", label: "Settings sections", active: tab, tabs: tabs.map(t => ({id: t.id, icon: t.icon, label: t.label, html: t.id === tab ? (drill ? DRILL[drill]() : t.html()) : ""}))});
    const resettable = ["gameplay", "video", "audio"].includes(tab) && !drill;
    const foot = `<div class="su-foot">${resettable ? `<button type="button" class="su-link">Restore Play defaults</button>` : ""}<span class="su-spacer"></span>${dirty ? `<span class="su-changed">${e(dirty)}</span>${btn("Cancel")}${btn("Save", "primary")}` : btn("Close")}</div>`;
    const d = c.modal("Settings", html + foot);
    d.classList.add("cm-tabbed-dialog", "su-dialog");
    if (phone) d.classList.add(phone === "list" ? "su-phone-list" : "su-phone-pane");
    /* Admin sits apart, under a rule, with its lock; a changed tab carries a dot until it is saved. */
    const adminTab = d.querySelector('[data-tab="admin"]');
    if (adminTab) {adminTab.insertAdjacentHTML("beforebegin", "<hr>"); adminTab.insertAdjacentHTML("beforeend", '<span class="su-lock" title="Only you see this">🔒</span>');}
    if (dirty) d.querySelector(`[data-tab="${tab}"]`)?.insertAdjacentHTML("beforeend", '<span class="su-dot" title="Unsaved changes"></span>');
    if (phone === "pane") {
      const here = tabs.find(t => t.id === tab), panel = d.querySelector(`[data-tab-panel="${tab}"]`);
      if (!drill) panel.insertAdjacentHTML("afterbegin", `<div class="su-crumb"><button type="button" aria-label="Back to Settings">‹ Settings</button><span>›</span><b>${e(here.label)}</b></div>`);
    }
    d.querySelector(".cm-tabbed-panels").scrollTop = 0;
    return true;
  };
  SU.close = () => {const d = document.getElementById("cm-dialog"); if (d?.open) d.close();};

  /* ---------- the account menu: the same five rows in the workshop and in Play ---------- */
  SU.accountMenu = ({play = false, owner = true} = {}) => {
    const m = document.getElementById("cm-user-menu");
    m.classList.add("su-menu");
    m.innerHTML = `<div class="su-who"><span class="su-avatar" aria-hidden="true">S</span><div><b>Sample Owner</b><small>owner@example.test · synced just now</small></div></div><hr>`
      + `<button type="button" class="su-item"><span class="g" aria-hidden="true">⚙</span>Settings</button>`
      + (owner ? `<button type="button" class="su-item"><span class="g" aria-hidden="true">🛡</span>Admin<span class="su-lock" title="Only you see this">🔒</span></button>` : "")
      + `<button type="button" class="su-item"><span class="g" aria-hidden="true">?</span>Help &amp; glossary</button>`
      + `<button type="button" class="su-item"><span class="g" aria-hidden="true">✉</span>Send feedback</button>`
      + (play ? `<hr><p class="su-h">CrankMagic pages</p><div class="su-pages"><a href="#">Decks</a><a href="#">Library</a><a href="#">Explore</a><a href="#">Play lobby</a></div>` : "")
      + `<hr><button type="button" class="su-item is-danger"><span class="g" aria-hidden="true">⎋</span>Sign out</button>`;
  };
  /* The workshop's rail: Settings is a row of its own above the account chip, and the chip is who you are. */
  SU.rail = () => {
    const chip = document.getElementById("cm-user-functions");
    if (!chip || document.querySelector(".su-rail-settings")) return;
    chip.insertAdjacentHTML("beforebegin", `<button type="button" class="su-rail-settings"><span aria-hidden="true">⚙</span>Settings</button>`);
  };

  /* ---------- Play's header ---------- */
  SU.gear = (open = false) => {
    document.querySelector(".su-gear")?.remove();
    const opener = document.querySelector('#cm-board [data-action="board-table-menu"]'); if (opener) opener.textContent = "Battlefield ▾";
    const profile = document.querySelector("#cm-board .cm-stage-profile, #cm-board [data-action=send-feedback]");
    (profile?.closest(".cm-stage-profile") || profile)?.insertAdjacentHTML("beforebegin", `<button type="button" class="su-gear${open ? " is-open" : ""}" aria-label="Settings" title="Settings"><span aria-hidden="true">⚙</span></button>`);
  };
  /* BATTLEFIELD (the menu that was Table): what you do in this game. No settings, no pages, one level; End game asks in place. */
  SU.tableMenu = ({host = true, confirm = false} = {}) => {
    const m = document.getElementById("cm-table-menu");
    if (!m) return false;
    m.classList.add("su-tablemenu");
    const opener = document.querySelector('#cm-board [data-action="board-table-menu"]'); if (opener) opener.textContent = "Battlefield ▾";
    const act = (g, label, extra = "", cls = "") => `<button type="button" class="su-act ${cls}"><span class="g" aria-hidden="true">${g}</span>${e(label)}${extra}</button>`;
    m.innerHTML = `<p class="su-h">View</p>${act("⛶", "Maximize my board")}${act("⏱", "History")}`
      + `<p class="su-h">This game</p>${act("§", "Game rules")}${act("♥", "Vitals")}${act("✦", "Recommended actions")}${act("?", "Keys and help")}`
      + `<p class="su-h">Leave</p>${act("⚑", "Concede", "", "is-danger")}${act("⇦", "Leave game")}`
      + (host ? (confirm ? `<div class="su-confirm"><p>End the game for everyone? The record is kept.</p><div><button type="button">Keep playing</button><button type="button" class="go">End game</button></div></div>` : act("■", "End game for everyone", "", "is-danger")) : "");
    return true;
  };
  /* CAMERA: the same live sliders, in the dropdown where they are, in four named groups. */
  SU.cameraMenu = ({mode = "3d"} = {}) => {
    const box = document.querySelector("#cm-board .cm-stage-camera > div");
    if (!box) return false;
    box.classList.add("su-camera");
    const cam = (g, label, v, min, max, text) => `<label class="su-cam"><span class="g" aria-hidden="true">${g}</span><span>${e(label)}</span><input type="range" min="${min}" max="${max}" value="${v}" aria-label="${e(label)}"><output>${e(text ?? v + "%")}</output></label>`;
    box.innerHTML = `<p class="su-h">View</p><div class="su-views" role="group" aria-label="View"><button type="button" aria-pressed="${mode === "3d"}">⛶ Realm</button><button type="button" aria-pressed="${mode === "focus"}">◧ Playmat</button></div>`
      + `<div class="su-seats"><span>View seats</span><button type="button" aria-label="Previous seat">◀</button><button type="button" aria-label="Next seat">▶</button></div>`
      + `<p class="su-h">Camera</p>${mode === "3d" ? cam("◢", "Tilt", 52, 0, 70, "52°") : ""}${cam("⌕", "Zoom", 100, 60, 240)}`
      + `<p class="su-h">Sizes</p>${cam("▭", "Board cards", 100, 70, 240)}${cam("✋", "Hand cards", 100, 60, 160)}${cam("A", "HUD text", 100, 100, 200)}`
      + `<p class="su-h">Layout</p>${mode === "3d" ? cam("↕", "My side", 130, 100, 130) + cam("▣", "Playable area", 100, 60, 140) : cam("↔", "Mat width", 100, 40, 200) + cam("↕", "Mat height", 100, 40, 200)}${cam("⋯", "Spacing", 0, -70, 20)}`
      + `<div class="su-camfoot"><span>Live · this device</span><button type="button">Reset camera</button></div>`;
    return true;
  };
})();
